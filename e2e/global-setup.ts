import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, openSync, readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { parseEnv } from 'node:util'
import { E2E } from '../playwright.config'

/**
 * Levanta API y worker del backend local aislados del entorno de desarrollo:
 *  - Redis: base 13 (distinta de la 0 del dev y la 15 de los tests del backend).
 *  - Mongo: replica set desechable en memoria (mongodb-memory-server del backend), nunca la base de
 *    desarrollo: el worker `maintenance` (necesario para cerrar períodos) barre y purga TODOS los negocios.
 *  - Puertos, subidas y exports propios; secretos solo en el entorno de los procesos hijos.
 */
const BACKEND = path.resolve(import.meta.dirname, '../../CuadreFlow_Backend')
export const RUN_DIR = path.resolve(import.meta.dirname, '.run')
const REDIS_DB = '13'
const TSX = path.join(BACKEND, 'node_modules/.bin/tsx')

const children: ChildProcess[] = []

interface MemoryReplSet {
  getUri(db?: string): string
  stop(): Promise<unknown>
}
let mongo: MemoryReplSet | undefined

/** Mongo en memoria con autenticación: el backend exige usuario y contraseña en MONGO_URI. */
async function startMongo(): Promise<string> {
  const { MongoMemoryReplSet } = createRequire(path.join(BACKEND, 'package.json'))('mongodb-memory-server') as {
    MongoMemoryReplSet: { create(opts: object): Promise<MemoryReplSet> }
  }
  const user = 'e2e'
  const pwd = randomBytes(18).toString('hex')
  mongo = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger', auth: { enable: true, customRootName: user, customRootPwd: pwd } },
  })
  const uri = new URL(mongo.getUri('cuadreflow_e2e'))
  uri.username = user
  uri.password = pwd
  uri.searchParams.set('authSource', 'admin')
  return uri.toString()
}

function run(cmd: string, args: string[], env: NodeJS.ProcessEnv, input?: string) {
  const r = spawnSync(cmd, args, { cwd: BACKEND, env, encoding: 'utf8', input })
  if (r.status !== 0) throw new Error(`Falló ${path.basename(cmd)} ${args.slice(0, 2).join(' ')}: ${(r.stderr || r.stdout).slice(-500)}`)
  return r.stdout
}

function start(name: string, script: string, env: NodeJS.ProcessEnv) {
  const log = openSync(path.join(RUN_DIR, `${name}.log`), 'w')
  const child = spawn(TSX, ['--env-file-if-exists=.env', script], { cwd: BACKEND, env, stdio: ['ignore', log, log], detached: true })
  children.push(child)
  return child
}

async function waitFor(url: string, what: string) {
  const deadline = Date.now() + 60_000
  while (Date.now() < deadline) {
    try {
      if ((await fetch(url)).ok) return
    } catch {
      /* aún no escucha */
    }
    await new Promise((r) => setTimeout(r, 300))
  }
  throw new Error(`${what} no respondió a tiempo (ver e2e/.run/*.log)`)
}

async function stop() {
  await stopChildren()
  await mongo?.stop()
  mongo = undefined
}

async function stopChildren() {
  for (const c of children) {
    if (c.pid && c.exitCode === null) {
      try {
        process.kill(-c.pid, 'SIGTERM')
      } catch {
        /* ya terminó */
      }
    }
  }
  const deadline = Date.now() + 10_000
  while (children.some((c) => c.exitCode === null && c.signalCode === null) && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 200))
  }
  for (const c of children) {
    if (c.pid && c.exitCode === null && c.signalCode === null) {
      try {
        process.kill(-c.pid, 'SIGKILL')
      } catch {
        /* ya terminó */
      }
    }
  }
}

export default async function globalSetup() {
  const fileEnv = parseEnv(readFileSync(path.join(BACKEND, '.env'), 'utf8'))
  const redis = new URL(fileEnv.REDIS_URL ?? '')
  redis.pathname = `/${REDIS_DB}`

  rmSync(RUN_DIR, { recursive: true, force: true })
  mkdirSync(path.join(RUN_DIR, 'uploads'), { recursive: true })
  mkdirSync(path.join(RUN_DIR, 'exports'), { recursive: true })
  const demoDir = path.join(RUN_DIR, 'demo')

  const businessId = randomBytes(12).toString('hex')
  const tag = randomBytes(4).toString('hex')
  const password = randomBytes(18).toString('base64url')
  const ownerEmail = `owner-${tag}@e2e.example.com`
  const reviewerEmail = `reviewer-${tag}@e2e.example.com`

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    MONGO_URI: await startMongo(),
    PORT: String(E2E.api),
    WORKER_HEALTH_PORT: String(E2E.workerHealth),
    CORS_ORIGINS: `http://localhost:${E2E.web}`,
    REDIS_URL: redis.toString(),
    UPLOAD_DIR: path.join(RUN_DIR, 'uploads'),
    EXPORT_DIR: path.join(RUN_DIR, 'exports'),
    LOG_LEVEL: 'warn',
    RATE_LIMIT_MAX: '100000',
    LOGIN_RATE_LIMIT_MAX: '1000',
    UPLOAD_RATE_LIMIT_MAX: '1000',
  }

  try {
    // Redis 13 es solo del E2E: se parte siempre de cero para no mezclar colas entre corridas.
    run(process.execPath, ['-e', FLUSH_REDIS_DB], { ...env, FLUSH_URL: redis.toString() })

    run('npm', ['run', '--silent', 'demo:generate', '--', '--seed', '42', '--sales', '400', '--period', '2026-11', '--out', demoDir], env)
    for (const [email, name, role] of [
      [ownerEmail, 'Dueño E2E', 'owner'],
      [reviewerEmail, 'Revisor E2E', 'reviewer'],
    ] as const) {
      run('npm', ['run', '--silent', 'user:create', '--', '--email', email, '--name', name, '--role', role, '--business', businessId], {
        ...env,
        CF_NEW_PASSWORD: password,
      })
    }

    start('api', 'src/server.ts', env)
    start('worker', 'src/worker.ts', env)
    await waitFor(`http://localhost:${E2E.api}/health`, 'La API')
    await waitFor(`http://localhost:${E2E.workerHealth}/health`, 'El worker')
  } catch (e) {
    await stop()
    throw e
  }

  Object.assign(process.env, {
    E2E_OWNER_EMAIL: ownerEmail,
    E2E_REVIEWER_EMAIL: reviewerEmail,
    E2E_PASSWORD: password,
    E2E_DEMO_DIR: demoDir,
  })
  if (!existsSync(path.join(demoDir, 'banco.csv'))) throw new Error('El generador demo no produjo banco.csv')

  return async () => {
    await stop()
    try {
      run(process.execPath, ['-e', FLUSH_REDIS_DB], { ...env, FLUSH_URL: redis.toString() })
    } catch {
      /* mejor esfuerzo */
    }
  }
}

// Script que corre con cwd = backend para resolver sus dependencias.
const FLUSH_REDIS_DB = `
const Redis = require('ioredis');
const r = new Redis(process.env.FLUSH_URL);
r.flushdb().then(() => r.quit()).then(() => process.exit(0), (e) => { console.error(e.message); process.exit(1); });
`

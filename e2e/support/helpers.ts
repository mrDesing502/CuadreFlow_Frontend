import { expect, type APIRequestContext, type Browser, type Page } from '@playwright/test'
import { E2E } from '../../playwright.config'

export const PERIOD = '2026-11'

export function creds(role: 'owner' | 'reviewer') {
  const email = process.env[role === 'owner' ? 'E2E_OWNER_EMAIL' : 'E2E_REVIEWER_EMAIL']
  const password = process.env.E2E_PASSWORD
  const demoDir = process.env.E2E_DEMO_DIR
  if (!email || !password || !demoDir) throw new Error('Falta el entorno E2E (¿corrió el globalSetup?)')
  return { email, password, demoDir }
}

export async function login(page: Page, role: 'owner' | 'reviewer') {
  const { email, password } = creds(role)
  await page.goto('/login')
  await page.getByLabel('Correo').fill(email)
  await page.getByLabel('Contraseña').fill(password)
  await page.getByRole('button', { name: 'Entrar' }).click()
  // En móvil la barra lateral va oculta: la señal de sesión iniciada es salir de /login.
  await expect(page).not.toHaveURL(/\/login/)
}

/**
 * Errores de consola/página y respuestas HTTP >= 400. Se ignora el 401 de `GET /auth/me` que la app
 * hace sin sesión (es la señal normal de "no autenticado") y el mensaje genérico del navegador que lo acompaña.
 */
export function trackConsole(page: Page) {
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (r.status() < 400) return
    if (r.status() === 401 && new URL(r.url()).pathname.endsWith('/auth/me')) return
    errors.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`)
  })
  return errors
}

/**
 * Contexto de API autenticado (cookie de sesión). El backend exige un Origin permitido en métodos que mutan,
 * y el request context de Playwright no lo manda solo: se fija a mano.
 */
export async function apiAs(browser: Browser, role: 'owner' | 'reviewer') {
  const { email, password } = creds(role)
  const origin = `http://localhost:${E2E.web}`
  const ctx = await browser.newContext({ baseURL: origin, extraHTTPHeaders: { Origin: origin } })
  const res = await ctx.request.post('/api/v1/auth/login', { data: { email, password } })
  expect(res.ok(), 'login por API').toBeTruthy()
  return { request: ctx.request as APIRequestContext, close: () => ctx.close() }
}

/** '2026-11' -> 'Noviembre de 2026' (como el selector de mes). */
export function periodLabel(key: string) {
  const [y = 0, m = 1] = key.split('-').map(Number)
  const month = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('es-GT', { month: 'long', timeZone: 'UTC' })
  return `${month.charAt(0).toUpperCase()}${month.slice(1)} de ${y}`
}

/** Tras cerrar un período aparece el siguiente (más reciente): elige uno concreto en el selector. */
export async function selectPeriod(page: Page, key: string) {
  const select = page.getByLabel('Mes', { exact: true })
  const value = await select.locator('option', { hasText: periodLabel(key) }).getAttribute('value')
  expect(value, `período ${key} en el selector`).toBeTruthy()
  await select.selectOption(value!)
}

interface ApiTemplate {
  scope: string
  source: string
  fileType: string
  headerRow: number
  columns: unknown
  parse: unknown
  defaultCurrency: string
}

/** Crea una plantilla del negocio copiando la de sistema «banco CSV» (el formulario de alta exige un archivo). */
export async function createBusinessTemplate(request: APIRequestContext, name: string) {
  const list = await request.get('/api/v1/templates')
  const base = ((await list.json()).data as ApiTemplate[]).find((t) => t.scope === 'system' && t.source === 'bank' && t.fileType === 'csv')
  expect(base, 'plantilla de sistema de banco CSV').toBeTruthy()
  const { source, fileType, headerRow, columns, parse, defaultCurrency } = base!
  const res = await request.post('/api/v1/templates', { data: { name, source, fileType, headerRow, columns, parse, defaultCurrency } })
  expect(res.status(), await res.text()).toBe(201)
}

export interface PeriodCounts {
  alerts: Record<string, number>
  alertsBySeverity: Record<string, number>
  reconciledCents: Record<string, number>
}

/** Contadores del período (mismo endpoint que usa Inicio), leídos por API como owner. */
export async function periodCounts(request: APIRequestContext, key: string): Promise<PeriodCounts> {
  const list = await request.get('/api/v1/periods')
  const items = (await list.json()).data.items as { id: string; key?: string; period?: string }[]
  const found = items.find((p) => (p.key ?? p.period) === key)
  expect(found, `período ${key} en la API`).toBeTruthy()
  const res = await request.get(`/api/v1/periods/${found!.id}`)
  const { counters } = (await res.json()).data
  return { alerts: counters.alerts ?? {}, alertsBySeverity: counters.alertsBySeverity ?? {}, reconciledCents: counters.reconciledCents ?? {} }
}

export const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0)

import { describe, expect, it } from 'vitest'
import type { PeriodCounters, PeriodDetail } from '@/lib/api-types'
import { failedImports, getNextStep, isWorking, needsRun } from './next-step'

const READY = { id: 'r1', activeRunId: 'run1', activeRunStatus: 'done', runInProgress: false, stale: false, staleReason: null }

function mk(c: Partial<PeriodCounters> = {}, status: PeriodDetail['status'] = 'open'): PeriodDetail {
  return {
    id: 'p1', key: '2026-11', startsAt: '', endsAt: '', status, version: 0,
    counters: {
      imports: { bank: { done: 1 }, sales: { done: 1 } },
      reconciliation: READY as PeriodCounters['reconciliation'],
      alerts: {}, alertsBySeverity: {}, matches: {}, reconciledCents: {},
      ...c,
    },
  } as PeriodDetail
}
const id = (p: PeriodDetail, role: 'owner' | 'reviewer' | undefined = 'owner') => getNextStep(p, role).id

describe('getNextStep', () => {
  it('closed y closing', () => {
    expect(getNextStep(mk({}, 'closed'), 'owner')).toMatchObject({ id: 'closed', tone: 'neutral', action: { to: '/periodos' } })
    expect(id(mk({}, 'closing'))).toBe('closing')
    expect(id(mk({}, 'purging'))).toBe('closing')
  })
  it('running tiene prioridad sobre upload', () => {
    const rec = { ...READY, runInProgress: true } as PeriodCounters['reconciliation']
    expect(id(mk({ reconciliation: rec, imports: {} }))).toBe('running')
  })
  it('upload sin importaciones', () => {
    expect(id(mk({ imports: {} }))).toBe('upload')
  })
  it('fix: failed sin done', () => {
    const s = getNextStep(mk({ imports: { bank: { failed: 1 }, sales: { done: 1 } } }), 'owner')
    expect(s).toMatchObject({ id: 'fix', tone: 'danger' })
    expect(s.title).toContain('banco')
  })
  it('failed con done NO bloquea', () => {
    expect(id(mk({ imports: { bank: { done: 1, failed: 2 }, sales: { done: 1 } } }))).toBe('close')
  })
  it('missing', () => {
    const s = getNextStep(mk({ imports: { bank: { done: 1 } } }), 'owner')
    expect(s).toMatchObject({ id: 'missing', tone: 'warning' })
    expect(s.action?.label).toBe('Subir archivo de ventas')
  })
  it('processing', () => {
    expect(id(mk({ imports: { bank: { done: 1 }, sales: { processing: 1 } } }))).toBe('processing')
  })
  it('run: primera vez y desactualizado', () => {
    const first = getNextStep(mk({ reconciliation: null }), 'owner')
    expect(first).toMatchObject({ id: 'run', action: null })
    const stale = getNextStep(mk({ reconciliation: { ...READY, stale: true } as PeriodCounters['reconciliation'] }), 'owner')
    expect(stale.id).toBe('run')
    expect(stale.title).not.toBe(first.title)
  })
  it('review solo para propietario, con plural', () => {
    const p = mk({ matches: { suggested: 3 } })
    const s = getNextStep(p, 'owner')
    expect(s).toMatchObject({ id: 'review', action: { to: '/conciliaciones?status=suggested' } })
    expect(s.title).toContain('3 cruces')
    expect(getNextStep(mk({ matches: { suggested: 1 } }), 'owner').title).toContain('1 cruce por')
  })
  it('alerts con tono por severidad', () => {
    const s = getNextStep(mk({ alertsBySeverity: { low: 1, critical: 2 } }), 'owner')
    expect(s).toMatchObject({ id: 'alerts', tone: 'danger', action: { to: '/alertas' } })
    expect(s.title).toContain('3')
  })
  it('close para propietario', () => {
    expect(getNextStep(mk(), 'owner')).toMatchObject({ id: 'close', tone: 'success', action: { label: 'Cerrar el mes' } })
  })
  it('revisor: done sin sugeridos', () => {
    for (const r of ['reviewer', undefined] as const) {
      expect(getNextStep(mk(), r)).toMatchObject({ id: 'done', tone: 'success', action: null })
    }
  })
  it('revisor con sugeridos: no dice que todo está en orden', () => {
    const s = getNextStep(mk({ matches: { suggested: 2 } }), 'reviewer')
    expect(s).toMatchObject({ id: 'done', tone: 'warning', action: { label: 'Ver cruces' } })
    expect(s.title).toContain('2')
  })
  it('revisor ve alertas antes que done', () => {
    expect(id(mk({ alertsBySeverity: { medium: 1 } }), 'reviewer')).toBe('alerts')
  })
})

describe('helpers', () => {
  it('needsRun, failedImports, isWorking', () => {
    expect(needsRun(mk().counters)).toBe(false)
    expect(needsRun(mk({ reconciliation: null }).counters)).toBe(true)
    expect(failedImports(mk({ imports: { bank: { failed: 1 }, sales: { failed: 2 } } }).counters)).toBe(3)
    expect(isWorking(mk())).toBe(false)
    expect(isWorking(mk({}, 'closing'))).toBe(true)
    expect(isWorking(mk({ imports: { bank: { queued: 1 } } }))).toBe(true)
  })
})

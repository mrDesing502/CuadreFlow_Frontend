import { describe, expect, it } from 'vitest'
import { makeBusinessSettings } from '@/test/settings-fixture'
import {
  centsToQ,
  fractionToPct,
  parseScaled,
  pctToFraction,
  qToCents,
  serverPathToField,
  settingsSchema,
  toFormValues,
  toUpdateInput,
} from './settings-schema'

describe('conversión de unidades', () => {
  it('centavos <-> quetzales sin error de coma flotante', () => {
    expect(centsToQ(2500)).toBe('25.00')
    expect(centsToQ(5)).toBe('0.05')
    expect(qToCents('25.00')).toBe(2500)
    expect(qToCents('0.07')).toBe(7)
    expect(qToCents('19.99')).toBe(1999)
    expect(qToCents('1.005')).toBeNull()
    expect(qToCents('-1')).toBeNull()
    expect(qToCents('abc')).toBeNull()
  })
  it('fracción <-> porcentaje', () => {
    expect(fractionToPct(0.002)).toBe('0.2')
    expect(fractionToPct(0.07)).toBe('7')
    expect(fractionToPct(0.12)).toBe('12')
    expect(fractionToPct(0.0125)).toBe('1.25')
    expect(pctToFraction('0.2')).toBe(0.002)
    expect(pctToFraction('7')).toBe(0.07)
    expect(pctToFraction('1.2345')).toBe(0.012345)
    expect(pctToFraction('1.23456')).toBeNull()
  })
  it('parseScaled limita decimales', () => {
    expect(parseScaled('3', 2)).toBe(300)
    expect(parseScaled('3.456', 2)).toBeNull()
  })
})

describe('validación', () => {
  const valid = () => toFormValues(makeBusinessSettings())
  const issues = (v: ReturnType<typeof valid>) => {
    const r = settingsSchema.safeParse(v)
    return r.success ? [] : r.error.issues.map((i) => i.path.join('.'))
  }

  it('acepta los valores por defecto', () => {
    expect(issues(valid())).toEqual([])
  })
  it('suggested no puede superar auto', () => {
    const v = valid()
    v.thresholds.suggested = '90'
    expect(issues(v)).toEqual(['thresholds.suggested'])
  })
  it('severidad ordenada medio <= alto <= crítico', () => {
    const v = valid()
    v.severity.medium = '9999.00'
    expect(issues(v)).toContain('severity.medium')
    const w = valid()
    w.severity.high = '99999.00'
    expect(issues(w)).toContain('severity.high')
  })
  it('daysMax >= daysMin, enteros y rangos', () => {
    const v = valid()
    v.processors[0]!.daysMax = '0'
    v.lagMaxDays = '32'
    v.retentionMonths = '0'
    expect(issues(v).sort()).toEqual(['lagMaxDays', 'processors.0.daysMax', 'retentionMonths'])
  })
  it('rechaza decimales de más y vacíos', () => {
    const v = valid()
    v.tolerance.abs = '1.234'
    v.tolerance.pct = ''
    v.processors[1]!.vatRate = '101'
    expect(issues(v).sort()).toEqual(['processors.1.vatRate', 'tolerance.abs', 'tolerance.pct'])
  })
})

describe('toUpdateInput', () => {
  it('sin cambios devuelve un objeto idéntico (y no el mismo)', () => {
    const s = makeBusinessSettings()
    const out = toUpdateInput(s, toFormValues(s))
    expect(out).toEqual(s)
    expect(out).not.toBe(s)
  })
  it('conserva lo oculto aunque tenga más precisión que la mostrada', () => {
    const s = makeBusinessSettings()
    s.matching.tolerance.pct = 0.00123456789
    const v = toFormValues(s)
    v.lagMaxDays = '5'
    const out = toUpdateInput(s, v)
    expect(out.matching.tolerance.pct).toBe(0.00123456789)
    expect(out.matching.window.lagMaxDays).toBe(5)
    expect(out.matching.weights).toEqual(s.matching.weights)
    expect(out.version).toBe(s.version)
  })
  it('convierte unidades y toca solo lo cambiado', () => {
    const s = makeBusinessSettings()
    const v = toFormValues(s)
    v.tolerance.abs = '2.50'
    v.tolerance.pct = '0.3'
    v.thresholds.auto = '90'
    v.retentionMonths = '12'
    v.processors[0]!.daysMax = '4'
    v.processors[0]!.debit!.pct = '1.5'
    v.processors[0]!.debit!.fixed = '0.25'
    v.processors[1]!.vatEnabled = false
    v.processors[2]!.vatRate = '10'
    const out = toUpdateInput(s, v)
    expect(out.matching.tolerance).toMatchObject({ absCents: 250, pct: 0.003, capCents: 2500 })
    expect(out.matching.thresholds).toEqual({ auto: 90, suggested: 60, ambiguityGap: 3 })
    expect(out.retention.months).toBe(12)
    const p = out.matching.commissions.processors
    expect(p[0]!.settlement.daysMax).toBe(4)
    expect(p[0]!.fees[0]).toMatchObject({ cardType: 'debit', pct: 0.015, fixedCents: 25 })
    expect(p[0]!.fees[1]).toMatchObject({ cardType: 'credit', pct: 0, fixedCents: 0 })
    expect(p[1]!.vatOnFee.enabled).toBe(false)
    expect(p[2]!.vatOnFee.rate).toBe(0.1)
    expect(s.matching.tolerance.absCents).toBe(100)
  })
  it('muestra solo las reglas que existen', () => {
    const s = makeBusinessSettings()
    s.matching.commissions.processors[0]!.fees = [s.matching.commissions.processors[0]!.fees[0]!]
    const v = toFormValues(s)
    expect(v.processors[0]!.debit).toBeDefined()
    expect(v.processors[0]!.credit).toBeUndefined()
  })
})

describe('serverPathToField', () => {
  const s = makeBusinessSettings()
  it('mapea campos simples y de procesador', () => {
    expect(serverPathToField(s, 'matching.thresholds.suggested')).toBe('thresholds.suggested')
    expect(serverPathToField(s, 'retention.months')).toBe('retentionMonths')
    expect(serverPathToField(s, 'matching.commissions.processors.1.settlement.daysMax')).toBe('processors.1.daysMax')
    expect(serverPathToField(s, 'matching.commissions.processors.0.fees.1.fixedCents')).toBe('processors.0.credit.fixed')
  })
  it('devuelve null si no es un campo expuesto', () => {
    expect(serverPathToField(s, 'matching.weights.amount')).toBeNull()
    expect(serverPathToField(s, 'matching.commissions.processors.9.settlement.daysMax')).toBeNull()
  })
})

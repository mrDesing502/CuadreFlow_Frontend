import { z } from 'zod'
import type { BusinessSettings, FeeRule, ProcessorSettings } from '@/lib/api-types'

/**
 * Formulario de configuración del negocio. Unidades humanas en pantalla (Q, %, días) como texto;
 * el backend usa centavos y fracciones. La conversión es con enteros (sin coma flotante).
 */

// ---- Conversión decimal exacta ----

const DECIMAL = /^\d{1,12}(\.\d+)?$/

/** "25.5" con dec=2 -> 2550. null si no es decimal válido o tiene más decimales de los permitidos. */
export function parseScaled(text: string, dec: number): number | null {
  const s = text.trim()
  if (!DECIMAL.test(s)) return null
  const [int = '', frac = ''] = s.split('.')
  if (frac.length > dec) return null
  return Number(int + frac.padEnd(dec, '0'))
}

/** 2550, dec=2 -> "25.50" (fijo) o "25.5" (trim). */
export function formatScaled(n: number, dec: number, trim = false): string {
  const base = 10 ** dec
  const int = Math.floor(n / base)
  let frac = String(n % base).padStart(dec, '0')
  if (trim) frac = frac.replace(/0+$/, '')
  return frac ? `${int}.${frac}` : String(int)
}

export const centsToQ = (c: number) => formatScaled(c, 2)
export const qToCents = (s: string) => parseScaled(s, 2)
/** 0.002 -> "0.2" (hasta 4 decimales en %, redondeo explícito). */
export const fractionToPct = (f: number) => formatScaled(Math.round(f * 1e6), 4, true)
/** "0.2" -> 0.002. */
export function pctToFraction(s: string): number | null {
  const n = parseScaled(s, 4)
  return n === null ? null : n / 1e6
}
const numToText = (v: number) => formatScaled(Math.round(v * 100), 2, true)
const textToNum = (s: string) => {
  const n = parseScaled(s, 2)
  return n === null ? null : n / 100
}

// ---- Valores del formulario ----

export interface FeeValues {
  pct: string
  fixed: string
}
export interface ProcessorValues {
  code: string
  /** Solo lectura: se usa para validar daysMax >= daysMin. */
  daysMin: number
  daysMax: string
  debit?: FeeValues
  credit?: FeeValues
  defaultFee: FeeValues
  vatEnabled: boolean
  vatRate: string
}
export interface SettingsValues {
  tolerance: { abs: string; pct: string; cap: string }
  thresholds: { auto: string; suggested: string }
  lagMaxDays: string
  severity: { medium: string; high: string; critical: string }
  retentionMonths: string
  processors: ProcessorValues[]
}

type CardKey = 'debit' | 'credit'
const findFee = (p: ProcessorSettings, card: CardKey): FeeRule | undefined =>
  p.fees.find((f) => f.cardType === card && f.installments === 1)

const feeValues = (f: { pct: number; fixedCents: number }): FeeValues => ({
  pct: fractionToPct(f.pct),
  fixed: centsToQ(f.fixedCents),
})

export function toFormValues(s: BusinessSettings): SettingsValues {
  const m = s.matching
  return {
    tolerance: { abs: centsToQ(m.tolerance.absCents), pct: fractionToPct(m.tolerance.pct), cap: centsToQ(m.tolerance.capCents) },
    thresholds: { auto: numToText(m.thresholds.auto), suggested: numToText(m.thresholds.suggested) },
    lagMaxDays: String(m.window.lagMaxDays),
    severity: {
      medium: centsToQ(m.severity.mediumFromCents),
      high: centsToQ(m.severity.highFromCents),
      critical: centsToQ(m.severity.criticalFromCents),
    },
    retentionMonths: String(s.retention.months),
    processors: m.commissions.processors.map((p) => {
      const debit = findFee(p, 'debit')
      const credit = findFee(p, 'credit')
      return {
        code: p.code,
        daysMin: p.settlement.daysMin,
        daysMax: String(p.settlement.daysMax),
        ...(debit ? { debit: feeValues(debit) } : {}),
        ...(credit ? { credit: feeValues(credit) } : {}),
        defaultFee: feeValues(p.defaultFee),
        vatEnabled: p.vatOnFee.enabled,
        vatRate: fractionToPct(p.vatOnFee.rate),
      }
    }),
  }
}

// ---- Validación ----

type Kind = 'money' | 'pct' | 'thr' | 'days' | 'months'
const MAX_CENTS = 1_000_000_000

function parseKind(text: string, kind: Kind): { value: number } | { error: string } {
  const t = text.trim()
  if (t === '') return { error: 'Obligatorio.' }
  switch (kind) {
    case 'money': {
      const c = qToCents(t)
      if (c === null) return { error: 'Usa un monto en Q con hasta 2 decimales (ej. 25.00).' }
      if (c > MAX_CENTS) return { error: 'El monto es demasiado grande.' }
      return { value: c }
    }
    case 'pct': {
      const f = pctToFraction(t)
      if (f === null) return { error: 'Usa un porcentaje con hasta 4 decimales (ej. 0.2).' }
      if (f > 1) return { error: 'Debe estar entre 0 y 100 %.' }
      return { value: f }
    }
    case 'thr': {
      const n = textToNum(t)
      if (n === null) return { error: 'Usa un número con hasta 2 decimales.' }
      if (n > 100) return { error: 'Debe estar entre 0 y 100.' }
      return { value: n }
    }
    case 'days':
    case 'months': {
      const lo = kind === 'days' ? 0 : 1
      const hi = kind === 'days' ? 31 : 120
      if (!/^\d{1,4}$/.test(t)) return { error: 'Debe ser un número entero.' }
      const n = Number(t)
      if (n < lo || n > hi) return { error: `Debe estar entre ${lo} y ${hi}.` }
      return { value: n }
    }
  }
}

const text = z.string()

const feeShape = z.object({ pct: text, fixed: text })

export const settingsSchema = z
  .object({
    tolerance: z.object({ abs: text, pct: text, cap: text }),
    thresholds: z.object({ auto: text, suggested: text }),
    lagMaxDays: text,
    severity: z.object({ medium: text, high: text, critical: text }),
    retentionMonths: text,
    processors: z.array(
      z.object({
        code: z.string(),
        daysMin: z.number(),
        daysMax: text,
        debit: feeShape.optional(),
        credit: feeShape.optional(),
        defaultFee: feeShape,
        vatEnabled: z.boolean(),
        vatRate: text,
      }),
    ),
  })
  .superRefine((v, ctx) => {
    const check = (path: (string | number)[], value: string, kind: Kind) => {
      const r = parseKind(value, kind)
      if ('error' in r) ctx.addIssue({ code: 'custom', path, message: r.error })
      return 'value' in r ? r.value : undefined
    }
    const bad = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message })

    check(['tolerance', 'abs'], v.tolerance.abs, 'money')
    check(['tolerance', 'pct'], v.tolerance.pct, 'pct')
    check(['tolerance', 'cap'], v.tolerance.cap, 'money')
    const auto = check(['thresholds', 'auto'], v.thresholds.auto, 'thr')
    const sug = check(['thresholds', 'suggested'], v.thresholds.suggested, 'thr')
    if (auto !== undefined && sug !== undefined && sug > auto) {
      bad(['thresholds', 'suggested'], 'Debe ser menor o igual que el puntaje para aprobar solo.')
    }
    check(['lagMaxDays'], v.lagMaxDays, 'days')
    const med = check(['severity', 'medium'], v.severity.medium, 'money')
    const high = check(['severity', 'high'], v.severity.high, 'money')
    const crit = check(['severity', 'critical'], v.severity.critical, 'money')
    if (med !== undefined && high !== undefined && med > high) {
      bad(['severity', 'medium'], 'Debe ser menor o igual que el monto de gravedad alta.')
    }
    if (high !== undefined && crit !== undefined && high > crit) {
      bad(['severity', 'high'], 'Debe ser menor o igual que el monto de gravedad crítica.')
    }
    check(['retentionMonths'], v.retentionMonths, 'months')
    v.processors.forEach((p, i) => {
      const max = check(['processors', i, 'daysMax'], p.daysMax, 'days')
      if (max !== undefined && max < p.daysMin) {
        bad(['processors', i, 'daysMax'], `Debe ser mayor o igual que el mínimo de días (${p.daysMin}).`)
      }
      for (const card of ['debit', 'credit'] as const) {
        const f = p[card]
        if (!f) continue
        check(['processors', i, card, 'pct'], f.pct, 'pct')
        check(['processors', i, card, 'fixed'], f.fixed, 'money')
      }
      check(['processors', i, 'defaultFee', 'pct'], p.defaultFee.pct, 'pct')
      check(['processors', i, 'defaultFee', 'fixed'], p.defaultFee.fixed, 'money')
      check(['processors', i, 'vatRate'], p.vatRate, 'pct')
    })
  })

// ---- Conversión a la entrada del PUT ----

/**
 * Clona `original` y sobrescribe solo los campos expuestos cuyo texto cambió respecto a lo que se
 * mostró; lo oculto y `version` se conservan. Sin cambios devuelve un objeto idéntico.
 * Espera valores ya validados por `settingsSchema`; un texto inválido deja el campo original.
 */
export function toUpdateInput(original: BusinessSettings, values: SettingsValues): BusinessSettings {
  const out = structuredClone(original)
  const base = toFormValues(original)
  const m = out.matching

  const apply = (a: string, b: string, kind: Kind, set: (n: number) => void) => {
    if (a === b) return
    const r = parseKind(a, kind)
    if ('value' in r) set(r.value)
  }

  apply(values.tolerance.abs, base.tolerance.abs, 'money', (n) => (m.tolerance.absCents = n))
  apply(values.tolerance.pct, base.tolerance.pct, 'pct', (n) => (m.tolerance.pct = n))
  apply(values.tolerance.cap, base.tolerance.cap, 'money', (n) => (m.tolerance.capCents = n))
  apply(values.thresholds.auto, base.thresholds.auto, 'thr', (n) => (m.thresholds.auto = n))
  apply(values.thresholds.suggested, base.thresholds.suggested, 'thr', (n) => (m.thresholds.suggested = n))
  apply(values.lagMaxDays, base.lagMaxDays, 'days', (n) => (m.window.lagMaxDays = n))
  apply(values.severity.medium, base.severity.medium, 'money', (n) => (m.severity.mediumFromCents = n))
  apply(values.severity.high, base.severity.high, 'money', (n) => (m.severity.highFromCents = n))
  apply(values.severity.critical, base.severity.critical, 'money', (n) => (m.severity.criticalFromCents = n))
  apply(values.retentionMonths, base.retentionMonths, 'months', (n) => (out.retention.months = n))

  for (const pv of values.processors) {
    const idx = base.processors.findIndex((b) => b.code === pv.code)
    const pb = base.processors[idx]
    const p = m.commissions.processors[idx]
    if (!pb || !p) continue
    apply(pv.daysMax, pb.daysMax, 'days', (n) => (p.settlement.daysMax = n))
    for (const card of ['debit', 'credit'] as const) {
      const fv = pv[card]
      const fb = pb[card]
      const rule = findFee(p, card)
      if (!fv || !fb || !rule) continue
      apply(fv.pct, fb.pct, 'pct', (n) => (rule.pct = n))
      apply(fv.fixed, fb.fixed, 'money', (n) => (rule.fixedCents = n))
    }
    apply(pv.defaultFee.pct, pb.defaultFee.pct, 'pct', (n) => (p.defaultFee.pct = n))
    apply(pv.defaultFee.fixed, pb.defaultFee.fixed, 'money', (n) => (p.defaultFee.fixedCents = n))
    if (pv.vatEnabled !== pb.vatEnabled) p.vatOnFee.enabled = pv.vatEnabled
    apply(pv.vatRate, pb.vatRate, 'pct', (n) => (p.vatOnFee.rate = n))
  }
  return out
}

// ---- Errores del servidor -> campo del formulario ----

const SIMPLE_PATHS: Record<string, string> = {
  'matching.tolerance.absCents': 'tolerance.abs',
  'matching.tolerance.pct': 'tolerance.pct',
  'matching.tolerance.capCents': 'tolerance.cap',
  'matching.thresholds.auto': 'thresholds.auto',
  'matching.thresholds.suggested': 'thresholds.suggested',
  'matching.window.lagMaxDays': 'lagMaxDays',
  'matching.severity.mediumFromCents': 'severity.medium',
  'matching.severity.highFromCents': 'severity.high',
  'matching.severity.criticalFromCents': 'severity.critical',
  'retention.months': 'retentionMonths',
}

/** Traduce `details[].path` del backend (ej. `matching.thresholds.suggested`) a un campo del formulario, o null. */
export function serverPathToField(original: BusinessSettings, path: string): string | null {
  const simple = SIMPLE_PATHS[path]
  if (simple) return simple
  const m = /^matching\.commissions\.processors\.(\d+)\.(.+)$/.exec(path)
  if (!m) return null
  const i = Number(m[1])
  const p = original.matching.commissions.processors[i]
  if (!p) return null
  const rest = m[2] ?? ''
  const base = `processors.${i}`
  if (rest === 'settlement.daysMax') return `${base}.daysMax`
  if (rest === 'defaultFee.pct') return `${base}.defaultFee.pct`
  if (rest === 'defaultFee.fixedCents') return `${base}.defaultFee.fixed`
  if (rest === 'vatOnFee.rate') return `${base}.vatRate`
  if (rest === 'vatOnFee.enabled') return `${base}.vatEnabled`
  const fee = /^fees\.(\d+)\.(pct|fixedCents)$/.exec(rest)
  if (fee) {
    const rule = p.fees[Number(fee[1])]
    if (rule && rule.installments === 1) {
      return `${base}.${rule.cardType}.${fee[2] === 'pct' ? 'pct' : 'fixed'}`
    }
  }
  return null
}

import { z } from 'zod'
import type { PublicTransaction } from '@/lib/api-types'

export const MAX_PER_SIDE = 5
export const NOTE_MAX = 300

const MSG = {
  empty: 'Elige al menos un movimiento de banco y uno de ventas.',
  max: `Máximo ${MAX_PER_SIDE} movimientos por lado.`,
  shape: 'Solo se permite 1 a 1, 1 a varios o varios a 1; no varios de banco con varios de ventas.',
  currency: 'Todos los movimientos deben tener la misma moneda.',
  same: 'Es el mismo conjunto que ya tiene el cruce; cambia algún movimiento.',
} as const

/** Texto del aviso «mismo conjunto» (no es un error de la selección, solo falta cambiar algo). */
export const SAME_SET_MESSAGE: string = MSG.same

const txSchema = z.object({ id: z.string(), currency: z.string() })

/** Reglas del backend: 1-5 por lado, solo 1:1, 1:N o N:1, y una sola moneda. */
export const selectionSchema = z
  .object({
    bank: z.array(txSchema).min(1, MSG.empty).max(MAX_PER_SIDE, MSG.max),
    sales: z.array(txSchema).min(1, MSG.empty).max(MAX_PER_SIDE, MSG.max),
  })
  .superRefine((v, ctx) => {
    if (v.bank.length > 1 && v.sales.length > 1) ctx.addIssue({ code: 'custom', message: MSG.shape })
    if (new Set([...v.bank, ...v.sales].map((t) => t.currency)).size > 1)
      ctx.addIssue({ code: 'custom', message: MSG.currency })
  })

export const noteSchema = z.string().trim().max(NOTE_MAX, `Máximo ${NOTE_MAX} caracteres.`)

/** Devuelve el primer problema de la selección o `null` si es válida. */
export function validateSelection(
  bank: PublicTransaction[],
  sales: PublicTransaction[],
  current?: { bankTxIds: string[]; salesTxIds: string[] },
): string | null {
  const parsed = selectionSchema.safeParse({ bank, sales })
  if (!parsed.success) return parsed.error.issues[0]?.message ?? MSG.empty
  if (current && sameSet(bank.map((t) => t.id), current.bankTxIds) && sameSet(sales.map((t) => t.id), current.salesTxIds))
    return MSG.same
  return null
}

function sameSet(a: string[], b: string[]): boolean {
  return a.length === b.length && new Set(a).size === a.length && a.every((x) => b.includes(x))
}

export function selectionTotals(bank: PublicTransaction[], sales: PublicTransaction[]) {
  const sum = (l: PublicTransaction[]) => l.reduce((s, t) => s + t.amountCents, 0)
  const currencies = new Set([...bank, ...sales].map((t) => t.currency))
  const currency = currencies.size === 1 ? [...currencies][0] : null
  const bankCents = sum(bank)
  const salesCents = sum(sales)
  return { bankCents, salesCents, diffCents: bankCents - salesCents, currency }
}

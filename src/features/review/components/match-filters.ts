import { z } from 'zod'
import type { MatchPass, MatchStatus } from '@/lib/api-types'
import type { MatchFilters as Filters } from '../api'

export const PASSES = ['manual', 'P1', 'P2', 'P3a', 'P3b', 'P4', 'P5'] as const satisfies readonly MatchPass[]

export const STATUS_LABELS: Record<MatchStatus, string> = {
  auto: 'Automático',
  suggested: 'Sugerido',
  confirmed: 'Confirmado',
  rejected: 'Rechazado',
}

/** Cómo se encontró el cruce, en palabras de todos los días. */
export const PASS_LABELS: Record<MatchPass, string> = {
  manual: 'A mano',
  P1: 'Monto exacto',
  P2: 'Monto casi igual',
  P3a: 'Con comisión de tarjeta',
  P3b: 'Lote diario de tarjeta',
  P4: 'Referencia parecida',
  P5: 'Varios que suman',
}

export const score = z.coerce.number().int().min(0).max(100)

/** Valida los filtros; los valores inválidos se descartan (también los de la URL). */
export const filtersSchema = z.object({
  status: z.enum(['auto', 'suggested', 'confirmed', 'rejected']).optional().catch(undefined),
  pass: z.enum(PASSES).optional().catch(undefined),
  minScore: score.optional().catch(undefined),
  maxScore: score.optional().catch(undefined),
  sort: z.enum(['score', '-score']).optional().catch(undefined),
})

export function filtersFromParams(params: URLSearchParams): Filters {
  const raw: Record<string, string | undefined> = {}
  for (const key of ['status', 'pass', 'minScore', 'maxScore', 'sort']) {
    const v = params.get(key)
    if (v !== null && v !== '') raw[key] = v
  }
  const parsed = filtersSchema.parse(raw)
  return Object.fromEntries(Object.entries(parsed).filter(([, v]) => v !== undefined)) as Filters
}

export function filtersToParams(filters: Filters): URLSearchParams {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(filters)) if (v !== undefined) p.set(k, String(v))
  return p
}


export type { Filters, MatchStatus }

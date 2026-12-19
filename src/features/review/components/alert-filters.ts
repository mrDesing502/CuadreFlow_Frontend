import { z } from 'zod'
import type { AlertSeverity, AlertType } from '@/lib/api-types'
import type { AlertFilters } from '../api'
import { SEVERITIES } from '../period-utils'

export const ALERT_TYPES = [
  'pago_no_reportado',
  'venta_sin_cobro',
  'monto_alterado',
  'fecha_fuera_de_rango',
  'duplicado',
  'pendiente_acreditacion',
] as const satisfies readonly AlertType[]

const schema = z.object({
  type: z.enum(ALERT_TYPES).optional().catch(undefined),
  severity: z.enum(SEVERITIES).optional().catch(undefined),
})

/** Los valores inválidos de la URL se descartan. */
export function alertFiltersFromParams(params: URLSearchParams): AlertFilters {
  const raw: Record<string, string> = {}
  for (const key of ['type', 'severity']) {
    const v = params.get(key)
    if (v) raw[key] = v
  }
  const parsed = schema.parse(raw)
  const out: AlertFilters = {}
  if (parsed.type) out.type = parsed.type
  if (parsed.severity) out.severity = parsed.severity as AlertSeverity
  return out
}

export function alertFiltersToParams(filters: AlertFilters): URLSearchParams {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(filters)) if (v !== undefined) p.set(k, String(v))
  return p
}

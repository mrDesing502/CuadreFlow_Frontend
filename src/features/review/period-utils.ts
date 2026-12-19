import type { AlertSeverity, AlertType, MatchStatus, Period, PeriodCounters, PeriodStatus } from '@/lib/api-types'

export const PERIOD_STATUS_LABELS: Record<PeriodStatus, string> = {
  open: 'Abierto',
  closing: 'Cerrando',
  closed: 'Cerrado',
  purging: 'Depurando',
}

/** Más reciente primero (la clave YYYY-MM ordena lexicográficamente). */
export function sortPeriods(periods: Period[]): Period[] {
  return [...periods].sort((a, b) => b.key.localeCompare(a.key))
}

/**
 * % conciliado = (auto + confirmed) / total, con total = suma de TODOS los status
 * (incluye sugeridos y rechazados). Sin matches devuelve null.
 */
export function reconciledRatio(matches: PeriodCounters['matches']): number | null {
  const n = (s: MatchStatus) => matches[s] ?? 0
  const total = n('auto') + n('suggested') + n('confirmed') + n('rejected')
  return total === 0 ? null : (n('auto') + n('confirmed')) / total
}

export const ALERT_LABELS: Record<AlertType, string> = {
  pago_no_reportado: 'Pago no reportado',
  venta_sin_cobro: 'Venta sin cobro',
  monto_alterado: 'Monto alterado',
  fecha_fuera_de_rango: 'Fecha fuera de rango',
  duplicado: 'Duplicado',
  pendiente_acreditacion: 'Pendiente de acreditación',
}

export const SEVERITIES = ['critical', 'high', 'medium', 'low'] as const satisfies readonly AlertSeverity[]

export const SEVERITY_LABELS: Record<AlertSeverity, string> = {
  critical: 'Crítica',
  high: 'Alta',
  medium: 'Media',
  low: 'Baja',
}

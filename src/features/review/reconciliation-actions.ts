import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import type { CreateReconciliationResult } from '@/lib/api-types'
import { reviewKeys } from './api'

export type RunReconciliationInput =
  | { mode: 'create'; periodId: string }
  | { mode: 'rerun'; reconciliationId: string }

/** Refresca período, lista de períodos, matches, alertas y pendientes (contadores y tabla dependen de la corrida). */
export function useInvalidateReconciliation() {
  const qc = useQueryClient()
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: reviewKeys.periodRoot }),
      qc.invalidateQueries({ queryKey: reviewKeys.periodsRoot }),
      qc.invalidateQueries({ queryKey: reviewKeys.matchesRoot }),
      qc.invalidateQueries({ queryKey: reviewKeys.matchRoot }),
      qc.invalidateQueries({ queryKey: reviewKeys.alertsRoot }),
      qc.invalidateQueries({ queryKey: reviewKeys.freeTransactionsRoot }),
    ])
}

/**
 * POST /reconciliations (crear) o POST /reconciliations/:id/rerun. Cualquier rol puede lanzarlo.
 * Responde 202 con `jobId`; el seguimiento se hace con `useJob`.
 */
export function useRunReconciliation() {
  const invalidate = useInvalidateReconciliation()
  return useMutation({
    mutationFn: (input: RunReconciliationInput) =>
      input.mode === 'create'
        ? api.post<CreateReconciliationResult>('/reconciliations', { periodId: input.periodId })
        : api.post<CreateReconciliationResult>(`/reconciliations/${input.reconciliationId}/rerun`),
    onSettled: () => void invalidate(),
  })
}

const MESSAGES: Record<string, string> = {
  PERIOD_CLOSED: 'El período está cerrado: no se puede conciliar.',
  INVALID_STATE: 'Hace falta al menos un archivo de banco y uno de ventas ya procesados en el período.',
  CONFLICT: 'Ya hay una conciliación en curso para este período.',
  NOT_FOUND: 'No se encontró el período o la conciliación.',
  SERVICE_UNAVAILABLE: 'El servicio de conciliación no está disponible por ahora. Inténtalo más tarde.',
  VALIDATION_ERROR: 'La solicitud no es válida.',
  UNAUTHORIZED: 'Tu sesión expiró. Inicia sesión de nuevo.',
  FORBIDDEN: 'No tienes permiso para esta acción.',
  NETWORK_ERROR: 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.',
  RATE_LIMITED: 'Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.',
}

export function runErrorMessage(err: unknown): string {
  const code = (err as { code?: unknown } | null)?.code
  if (typeof code === 'string' && MESSAGES[code]) return MESSAGES[code]
  return 'No se pudo lanzar la conciliación. Inténtalo de nuevo.'
}

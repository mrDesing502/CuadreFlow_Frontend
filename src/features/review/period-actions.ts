import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import type { ClosePeriodInput, ClosePeriodResult, Period, ReopenPeriodInput } from '@/lib/api-types'
import { reviewKeys } from './api'

function useInvalidatePeriods() {
  const qc = useQueryClient()
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: reviewKeys.periodsRoot }),
      qc.invalidateQueries({ queryKey: reviewKeys.periodRoot }),
      qc.invalidateQueries({ queryKey: reviewKeys.matchesRoot }),
    ])
}

/** Cierre (solo owner): 202 con `{period (closing), jobId}`; el cierre real lo hace el job `close-<id>-v<n>`. */
export function useClosePeriod() {
  const invalidate = useInvalidatePeriods()
  return useMutation({
    mutationFn: ({ id, version }: { id: string } & ClosePeriodInput) =>
      api.post<ClosePeriodResult>(`/periods/${id}/close`, { version }),
    onSettled: invalidate,
  })
}

/** Reapertura (solo owner): 200 con el Period reabierto. */
export function useReopenPeriod() {
  const invalidate = useInvalidatePeriods()
  return useMutation({
    mutationFn: ({ id, version, reason }: { id: string } & ReopenPeriodInput) =>
      api.post<Period>(`/periods/${id}/reopen`, { version, reason }),
    onSettled: invalidate,
  })
}

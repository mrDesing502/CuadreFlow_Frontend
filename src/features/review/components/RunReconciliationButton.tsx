import { useEffect, useRef, useState } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { useJob } from '@/features/imports/api'
import { usePeriod } from '../api'
import { runErrorMessage, useInvalidateReconciliation, useRunReconciliation } from '../reconciliation-actions'

/** Motivo por el que no se puede lanzar, o null si se puede. */
function disabledReason(
  period: NonNullable<ReturnType<typeof usePeriod>['data']>,
  busy: boolean,
): string | null {
  if (period.status !== 'open') return 'El período no está abierto.'
  const bank = period.counters.imports.bank?.done ?? 0
  const sales = period.counters.imports.sales?.done ?? 0
  if (bank === 0 && sales === 0) return 'Faltan importaciones de banco y de ventas procesadas.'
  if (bank === 0) return 'Falta una importación de banco procesada.'
  if (sales === 0) return 'Falta una importación de ventas procesada.'
  if (busy) return 'Hay una conciliación en curso.'
  return null
}

export function RunReconciliationButton({ periodId }: { periodId: string }) {
  const period = usePeriod(periodId)
  const run = useRunReconciliation()
  const invalidate = useInvalidateReconciliation()
  const [jobId, setJobId] = useState<string | null>(null)
  const job = useJob(jobId)
  const jobState = job.data?.state
  const finished = jobState === 'completed' || jobState === 'failed'
  const handled = useRef<string | null>(null)

  useEffect(() => {
    if (jobId && finished && handled.current !== jobId) {
      handled.current = jobId
      void invalidate()
    }
  })

  if (!period.data) return null
  const rec = period.data.counters.reconciliation
  const tracking = jobId !== null && !finished && !job.isError
  const busy = run.isPending || tracking || Boolean(rec?.runInProgress)
  const reason = disabledReason(period.data, busy)
  const exists = Boolean(rec)
  const label = exists ? 'Volver a conciliar' : 'Conciliar'
  const stale = Boolean(rec?.stale)

  const start = () => {
    setJobId(null)
    run.reset()
    run.mutate(
      rec ? { mode: 'rerun', reconciliationId: rec.id } : { mode: 'create', periodId },
      { onSuccess: (r) => setJobId(r.jobId) },
    )
  }

  const progress = job.data?.progress
  const pct =
    progress?.processed != null && progress.total ? ` (${Math.round((progress.processed / progress.total) * 100)}%)` : ''
  const status = busy
    ? `Conciliando…${pct}`
    : jobState === 'completed'
      ? 'Conciliación terminada.'
      : ''

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant={exists && !stale ? 'outline' : 'default'}
          onClick={start}
          disabled={reason !== null}
          aria-describedby={reason ? `run-reason-${periodId}` : undefined}
        >
          {busy ? 'Conciliando…' : label}
        </Button>
        {stale && !busy && (
          <span className="text-sm text-muted-foreground">
            Desactualizada: vuelve a conciliar para incluir los datos nuevos.
          </span>
        )}
        {reason && !run.isPending && (
          <span id={`run-reason-${periodId}`} className="text-sm text-muted-foreground">
            {reason}
          </span>
        )}
      </div>
      <span className="sr-only" role="status" aria-live="polite">
        {status}
      </span>
      {run.isError && (
        <Alert variant="destructive" role="alert">
          <AlertTitle>No se pudo lanzar la conciliación</AlertTitle>
          <AlertDescription>{runErrorMessage(run.error)}</AlertDescription>
        </Alert>
      )}
      {jobState === 'failed' && (
        <Alert variant="destructive" role="alert">
          <AlertTitle>La conciliación falló</AlertTitle>
          <AlertDescription>{job.data?.failedReason ?? 'Inténtalo de nuevo.'}</AlertDescription>
        </Alert>
      )}
    </div>
  )
}

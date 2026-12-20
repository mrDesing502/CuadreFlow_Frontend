import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { TriangleAlert } from 'lucide-react'
import { cn } from 'cn'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button, buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusBadge } from '@/components/StatusBadge'
import { IMPORT_STATUS } from '@/components/status'
import { TONE_ICON, TONE_TEXT } from '@/components/tone-classes'
import type { ImportStats, ImportStatus, JobState } from '@/lib/api-types'
import { reviewKeys } from '@/features/review/api'
import { useReviewStore } from '@/features/review/store'
import { failedReasonSolution, importErrorHelp } from '../errors'
import { useImport, useJob } from '../api'

const STATE_STATUS: Record<JobState, ImportStatus> = {
  waiting: 'queued',
  delayed: 'queued',
  active: 'processing',
  completed: 'done',
  failed: 'failed',
}

const STATUS_LABEL: Record<ImportStatus, string> = {
  queued: 'En cola',
  processing: 'Procesando',
  done: 'Completado',
  failed: 'Falló',
}

const STAT_LABELS: { key: keyof ImportStats; label: string; attention?: boolean }[] = [
  { key: 'rows', label: 'Filas leídas' },
  { key: 'inserted', label: 'Agregadas' },
  { key: 'dupInFile', label: 'Repetidas en el archivo', attention: true },
  { key: 'dupCrossImport', label: 'Ya estaban en otro archivo', attention: true },
  { key: 'outOfPeriod', label: 'De otro mes', attention: true },
  { key: 'rejected', label: 'Con error', attention: true },
]

const fmt = new Intl.NumberFormat('es-GT')
const SAMPLE_LIMIT = 20

export function JobStatus({
  jobId,
  importId,
  onReset,
}: {
  jobId: string
  importId: string
  onReset: () => void
}) {
  const titleRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    titleRef.current?.focus()
  }, [])
  const qc = useQueryClient()
  const job = useJob(jobId)
  const state = job.data?.state
  const done = state === 'completed'
  const failed = state === 'failed'
  const finished = done || failed
  const imp = useImport(finished ? importId : null)
  const progress = job.data?.progress
  const processed = typeof progress?.processed === 'number' ? progress.processed : null
  const total = typeof progress?.total === 'number' ? progress.total : null
  const pct = processed !== null && total !== null && total > 0 ? Math.min(100, Math.round((processed / total) * 100)) : null

  const invalidated = useRef(false)
  useEffect(() => {
    if (finished && !invalidated.current) {
      invalidated.current = true
      void qc.invalidateQueries({ queryKey: reviewKeys.periodsRoot })
      void qc.invalidateQueries({ queryKey: reviewKeys.periodRoot })
    }
  }, [finished, qc])
  const periodId = imp.data?.periodId
  useEffect(() => {
    if (done && periodId) useReviewStore.getState().setSelectedPeriodId(periodId)
  }, [done, periodId])

  const status = state ? STATE_STATUS[state] : null
  const style = status ? IMPORT_STATUS[status] : null
  const data = imp.data
  const fileName = data?.fileName ?? null
  const stats = data?.stats
  const errors = data?.errors ?? []
  const shownErrors = errors.slice(0, SAMPLE_LIMIT)

  const queryError = job.isError ? job.error : done && imp.isError ? imp.error : null
  const retry = () => void (job.isError ? job.refetch() : imp.refetch())

  return (
    <section aria-labelledby="job-title" className="flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-card md:p-6">
      <h2 ref={titleRef} tabIndex={-1} id="job-title" className="font-heading text-lg leading-tight font-semibold outline-none">
        Estado de la importación
      </h2>
      <div className="flex flex-col gap-3">
        {queryError ? (
          <Alert variant="destructive">
            <AlertTitle>{importErrorHelp(queryError).title}</AlertTitle>
            <AlertDescription>
              <p>{importErrorHelp(queryError).solution}</p>
              <Button type="button" variant="outline" size="sm" className="mt-2" onClick={retry}>
                Intentar de nuevo
              </Button>
            </AlertDescription>
          </Alert>
        ) : !state || !style || !status ? (
          <div role="status">
            <span className="sr-only">Cargando…</span>
            <Skeleton className="h-6 w-40" />
          </div>
        ) : (
          <p aria-live="polite" className="flex flex-wrap items-center gap-2 text-sm">
            Estado:{' '}
            <StatusBadge tone={style.tone} icon={style.icon} className={status === 'processing' ? '[&>svg]:motion-safe:animate-spin' : undefined}>
              {STATUS_LABEL[status]}
            </StatusBadge>
          </p>
        )}

        {state && !finished && (
          <div className="flex flex-col gap-1">
            <p className="text-sm">Estamos leyendo tu archivo. Puedes salir de esta página: seguirá en marcha.</p>
            {pct !== null && (
              <progress className="h-2 w-full" value={pct} max={100} aria-label="Progreso de la importación">
                {pct}%
              </progress>
            )}
            {pct !== null && processed !== null && total !== null ? (
              <p className="text-xs text-muted-foreground">
                {fmt.format(processed)} de {fmt.format(total)} filas ({pct}%)
              </p>
            ) : processed !== null && processed > 0 ? (
              <p className="text-xs text-muted-foreground">{fmt.format(processed)} filas leídas</p>
            ) : null}
          </div>
        )}

        {failed && (
          <Alert variant="destructive">
            <AlertTitle>No pudimos importar el archivo</AlertTitle>
            <AlertDescription>
              {fileName && <p>Archivo: {fileName}</p>}
              <p>{data?.failedReason ?? job.data?.failedReason ?? 'No conocemos el motivo.'}</p>
              <p className="mt-1 font-medium">
                {failedReasonSolution(data?.failedReason ?? job.data?.failedReason)}
              </p>
            </AlertDescription>
          </Alert>
        )}

        {done && !queryError && imp.isPending && (
          <div role="status">
            <span className="sr-only">Cargando…</span>
            <Skeleton className="h-16 w-full" />
          </div>
        )}

        {done && stats && (
          <>
            <p className="text-base font-medium">
              {stats.inserted === 0
                ? 'No se agregó ningún movimiento.'
                : `Se ${stats.inserted === 1 ? 'agregó 1 movimiento' : `agregaron ${fmt.format(stats.inserted)} movimientos`}${fileName ? ` de ${fileName}` : ''}.`}
            </p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-3 text-sm sm:grid-cols-3">
              {STAT_LABELS.map(({ key, label, attention }) => {
                const warn = attention && stats[key] > 0
                return (
                  <div key={key}>
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className={cn('flex items-center gap-1 text-lg font-semibold tabular-nums', warn && TONE_TEXT.warning)}>
                      {warn && <TriangleAlert aria-hidden="true" className={cn('size-4 shrink-0', TONE_ICON.warning)} />}
                      {fmt.format(stats[key])}
                    </dd>
                  </div>
                )
              })}
            </dl>
            {stats.dupInFile + stats.dupCrossImport > 0 && (
              <p className="text-sm">
                Las filas repetidas también se agregaron, marcadas como posibles duplicados para que las revises.
              </p>
            )}
            {stats.outOfPeriod > 0 && (
              <p className="text-sm">
                Las filas de otro mes también se agregaron, marcadas como tales. Si son muchas, comprueba que elegiste el mes
                correcto.
              </p>
            )}
            {(stats.rejected > 0 || errors.length > 0) && (
              <details className="border-t pt-3 text-sm">
                <summary className="min-h-11 cursor-pointer content-center font-medium">Ver filas con error ({fmt.format(stats.rejected)})</summary>
                <div className="mt-2 flex flex-col gap-2">
                  <p className="text-xs text-muted-foreground">
                    No se agregaron. Corrígelas y súbelas en un archivo nuevo solo con esas filas, para no repetir las demás.
                    {shownErrors.length < stats.rejected && ` Mostramos las primeras ${shownErrors.length}.`}
                  </p>
                  <div
                    tabIndex={0}
                    role="region"
                    aria-label="Filas con error"
                    className="max-h-60 overflow-auto rounded-lg border focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <table className="w-full text-left text-sm">
                      <thead className="bg-muted">
                        <tr>
                          <th scope="col" className="px-2 py-1">Fila</th>
                          <th scope="col" className="px-2 py-1">Qué pasó</th>
                        </tr>
                      </thead>
                      <tbody>
                        {shownErrors.map((e, i) => (
                          <tr key={`${e.row}-${i}`} className="border-t">
                            <td className="px-2 py-1 tabular-nums">{e.row}</td>
                            <td className="px-2 py-1">{e.message}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </details>
            )}
          </>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {done && (
          <Link to="/" className={buttonVariants()}>
            Ver tu siguiente paso
          </Link>
        )}
        <Button type="button" variant={done ? 'outline' : failed ? 'default' : 'outline'} onClick={onReset}>
          Subir otro archivo
        </Button>
      </div>
    </section>
  )
}

import { useEffect, useRef } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { JobState } from '@/lib/api-types'
import { importErrorMessage } from '../errors'
import { useImport, useJob } from '../api'

const STATE_LABEL: Record<JobState, string> = {
  waiting: 'En cola',
  delayed: 'En cola',
  active: 'Procesando',
  completed: 'Completado',
  failed: 'Falló',
}

const STAT_LABELS: [keyof import('@/lib/api-types').ImportStats, string][] = [
  ['rows', 'Filas leídas'],
  ['inserted', 'Insertadas'],
  ['dupInFile', 'Duplicadas en el archivo'],
  ['dupCrossImport', 'Duplicadas de otras cargas'],
  ['outOfPeriod', 'Fuera del período'],
  ['rejected', 'Rechazadas'],
]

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
  const job = useJob(jobId)
  const state = job.data?.state
  const done = state === 'completed'
  const failed = state === 'failed'
  const imp = useImport(done || failed ? importId : null)
  const progress = job.data?.progress
  const pct =
    progress && typeof progress.processed === 'number' && typeof progress.total === 'number' && progress.total > 0
      ? Math.min(100, Math.round((progress.processed / progress.total) * 100))
      : null

  return (
    <section aria-labelledby="job-title" className="flex flex-col gap-4 rounded-xl border p-4">
      <h2 ref={titleRef} tabIndex={-1} id="job-title" className="text-base font-semibold outline-none">
        Estado de la importación
      </h2>
      <div className="flex flex-col gap-3">
        {job.isError ? (
          <Alert variant="destructive">
            <AlertTitle>No se pudo consultar el estado</AlertTitle>
            <AlertDescription>{importErrorMessage(job.error)}</AlertDescription>
          </Alert>
        ) : !state ? (
          <div role="status">
            <span className="sr-only">Cargando…</span>
            <Skeleton className="h-6 w-40" />
          </div>
        ) : (
          <p aria-live="polite" className="text-sm">
            Estado: <strong>{STATE_LABEL[state]}</strong>
          </p>
        )}
        {state && !done && !failed && progress && (
          <div className="flex flex-col gap-1">
            {progress.phase && <p className="text-xs text-muted-foreground">Fase: {progress.phase}</p>}
            {pct !== null && (
              <progress className="h-2 w-full" value={pct} max={100} aria-label="Progreso de la importación">
                {pct}%
              </progress>
            )}
            {pct !== null && (
              <p className="text-xs text-muted-foreground">
                {progress.processed} de {progress.total} filas ({pct}%)
              </p>
            )}
          </div>
        )}
        {failed && (
          <Alert variant="destructive">
            <AlertTitle>La importación falló</AlertTitle>
            <AlertDescription>
              {job.data?.failedReason ?? imp.data?.failedReason ?? 'Motivo desconocido.'}
            </AlertDescription>
          </Alert>
        )}
        {done && imp.isPending && (
          <div role="status">
            <span className="sr-only">Cargando…</span>
            <Skeleton className="h-16 w-full" />
          </div>
        )}
        {done && imp.isError && (
          <Alert variant="destructive">
            <AlertDescription>{importErrorMessage(imp.error)}</AlertDescription>
          </Alert>
        )}
        {done && imp.data && (
          <>
            <p className="text-sm">
              Importación de <strong>{imp.data.fileName ?? 'archivo'}</strong> terminada.
            </p>
            <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
              {STAT_LABELS.map(([key, label]) => (
                <div key={key} className="rounded-lg border p-2">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="text-lg font-semibold tabular-nums">{imp.data.stats[key]}</dd>
                </div>
              ))}
            </dl>
            {imp.data.errors.length > 0 && (
              <div className="flex flex-col gap-1">
                <h3 className="text-sm font-medium">Errores de filas ({imp.data.errors.length})</h3>
                <div className="max-h-60 overflow-auto rounded-lg border">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-muted">
                      <tr>
                        <th scope="col" className="px-2 py-1">Fila</th>
                        <th scope="col" className="px-2 py-1">Código</th>
                        <th scope="col" className="px-2 py-1">Mensaje</th>
                      </tr>
                    </thead>
                    <tbody>
                      {imp.data.errors.slice(0, 20).map((e, i) => (
                        <tr key={`${e.row}-${i}`} className="border-t">
                          <td className="px-2 py-1 tabular-nums">{e.row}</td>
                          <td className="px-2 py-1">{e.code}</td>
                          <td className="px-2 py-1">{e.message}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </div>
      <div>
        <Button type="button" variant="outline" onClick={onReset}>
          Cargar otro archivo
        </Button>
      </div>
    </section>
  )
}

import { Link } from 'react-router-dom'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatCents } from './components/format'
import type { AlertType, ImportSource, ImportStatus, MatchStatus, PeriodCounters } from '@/lib/api-types'
import { usePeriod, usePeriods } from './api'
import { RunReconciliationButton } from './components/RunReconciliationButton'
import { PeriodSelector } from './components/PeriodSelector'
import { reviewErrorMessage } from './errors'
import { ALERT_LABELS, SEVERITIES, SEVERITY_LABELS, reconciledRatio } from './period-utils'
import { useReviewStore } from './store'

const MATCH_LABELS: Record<MatchStatus, string> = {
  auto: 'Automáticos',
  suggested: 'Sugeridos',
  confirmed: 'Confirmados',
  rejected: 'Rechazados',
}
const SOURCE_LABELS: Record<ImportSource, string> = { bank: 'Banco', sales: 'Ventas' }
const IMPORT_STATUS_LABELS: Record<ImportStatus, string> = {
  queued: 'En cola',
  processing: 'Procesando',
  done: 'Listos',
  failed: 'Con error',
}

const percent = new Intl.NumberFormat('es-GT', { style: 'percent', maximumFractionDigits: 1 })
const integer = new Intl.NumberFormat('es-GT')

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border p-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
    </div>
  )
}

function ReconciliationState({ counters }: { counters: PeriodCounters }) {
  const rec = counters.reconciliation
  let text = 'Lista'
  let detail: string | null = null
  if (!rec) {
    text = 'Sin conciliación'
    detail = 'Aún no se ha ejecutado una conciliación para este período.'
  } else if (rec.runInProgress) {
    text = 'Corrida en curso'
    detail = 'Los números pueden cambiar cuando termine.'
  } else if (rec.stale) {
    text = 'Desactualizada'
    detail = rec.staleReason ?? 'Hay datos nuevos desde la última corrida.'
  }
  const sources = (Object.keys(SOURCE_LABELS) as ImportSource[]).map((src) => {
    const byStatus = counters.imports[src] ?? {}
    const parts = (Object.keys(IMPORT_STATUS_LABELS) as ImportStatus[])
      .filter((st) => (byStatus[st] ?? 0) > 0)
      .map((st) => {
        const n = byStatus[st] ?? 0
        const label = st === 'done' && n === 1 ? 'listo' : IMPORT_STATUS_LABELS[st].toLowerCase()
        return `${integer.format(n)} ${label}`
      })
    return { src, text: parts.length ? parts.join(', ') : 'Sin archivos' }
  })
  return (
    <Card>
      <CardHeader>
        <CardTitle>Estado de la conciliación</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-lg font-medium">{text}</p>
        {detail && <p className="text-sm text-muted-foreground">{detail}</p>}
        <dl className="mt-3 grid gap-2 sm:grid-cols-2">
          {sources.map((s) => (
            <div key={s.src}>
              <dt className="text-sm text-muted-foreground">Importaciones de {SOURCE_LABELS[s.src].toLowerCase()}</dt>
              <dd>{s.text}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  )
}

function PeriodSummary({ id }: { id: string }) {
  const q = usePeriod(id)
  if (q.isPending) {
    return (
      <div role="status" aria-live="polite" className="space-y-3">
        <span className="sr-only">Cargando el período…</span>
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    )
  }
  if (q.isError) {
    return (
      <Alert variant="destructive">
        <AlertTitle>No se pudo cargar el período</AlertTitle>
        <AlertDescription>{reviewErrorMessage(q.error)}</AlertDescription>
      </Alert>
    )
  }
  const { counters } = q.data
  const ratio = reconciledRatio(counters.matches)
  const currencies = Object.entries(counters.reconciledCents).sort(([a], [b]) => a.localeCompare(b))
  const alertTypes = Object.keys(ALERT_LABELS) as AlertType[]
  const totalAlerts = alertTypes.reduce((sum, t) => sum + (counters.alerts[t] ?? 0), 0)
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Conciliación</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="% conciliado" value={ratio === null ? '—' : percent.format(ratio)} />
            {(Object.keys(MATCH_LABELS) as MatchStatus[]).map((s) => (
              <Stat key={s} label={MATCH_LABELS[s]} value={integer.format(counters.matches[s] ?? 0)} />
            ))}
          </dl>
          <p className="mt-2 text-xs text-muted-foreground">
            % conciliado = (automáticos + confirmados) / total de emparejamientos (incluye sugeridos y rechazados).
          </p>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border p-3">
              <dt className="text-sm text-muted-foreground">Monto conciliado</dt>
              {currencies.length === 0 ? (
                <dd className="text-2xl font-semibold tabular-nums">{formatCents(0)}</dd>
              ) : (
                currencies.map(([cur, cents]) => (
                  <dd key={cur} className="text-2xl font-semibold tabular-nums">
                    {formatCents(cents ?? 0, cur)}
                  </dd>
                ))
              )}
            </div>
            <div className="rounded-lg border p-3">
              <dt className="text-sm text-muted-foreground">Severidad de alertas</dt>
              <dd>
                <ul className="mt-1 grid grid-cols-2 gap-2">
                  {SEVERITIES.map((sev) => (
                    <li key={sev}>
                      <Link
                        to={`/alertas?severity=${sev}`}
                        className="flex items-center justify-between rounded-md border px-2 py-1 text-sm hover:bg-muted/50"
                      >
                        <span>{SEVERITY_LABELS[sev]}</span>
                        <span className="font-semibold tabular-nums">{integer.format(counters.alertsBySeverity[sev] ?? 0)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Alertas abiertas</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <Stat label="Total de alertas" value={integer.format(totalAlerts)} />
            {alertTypes.map((t) => (
              <Stat key={t} label={ALERT_LABELS[t]} value={integer.format(counters.alerts[t] ?? 0)} />
            ))}
          </dl>
        </CardContent>
      </Card>
      <ReconciliationState counters={counters} />
    </div>
  )
}

export function DashboardPage() {
  const periods = usePeriods()
  const selectedId = useReviewStore((s) => s.selectedPeriodId)
  const items = periods.data?.items ?? []

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold">Tablero</h1>
        <Link to="/conciliaciones" className={buttonVariants({ variant: 'outline' })}>
          Revisar conciliaciones
        </Link>
      </div>
      {periods.isPending ? (
        <div role="status" aria-live="polite">
          <span className="sr-only">Cargando períodos…</span>
          <Skeleton className="h-16 w-full" />
        </div>
      ) : periods.isError ? (
        <Alert variant="destructive">
          <AlertTitle>No se pudieron cargar los períodos</AlertTitle>
          <AlertDescription>{reviewErrorMessage(periods.error)}</AlertDescription>
        </Alert>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="space-y-2">
            <p>Aún no hay períodos. Carga tus primeros archivos para empezar.</p>
            <Link to="/cargar" className={buttonVariants()}>
              Ir a cargar archivos
            </Link>
          </CardContent>
        </Card>
      ) : (
        <>
          <PeriodSelector periods={items} className="max-w-xs" />
          {selectedId && items.some((p) => p.id === selectedId) && (
            <>
              <RunReconciliationButton periodId={selectedId} />
              <PeriodSummary id={selectedId} />
            </>
          )}
        </>
      )}
    </div>
  )
}

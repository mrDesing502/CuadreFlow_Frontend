import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button, buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/EmptyState'
import { StatusNote } from '@/components/StatusNote'
import { ALERT_SEVERITY } from '@/components/status'
import type { AlertSeverity, AlertType } from '@/lib/api-types'
import { CalendarX, CircleCheck, FilterX, GitCompareArrows, SearchX, Upload } from 'lucide-react'
import { useAlerts, usePeriod, usePeriods } from './api'
import { AlertFilters } from './components/AlertFilters'
import { AlertSeverityFilter } from './components/AlertSeverityFilter'
import { AlertsTable } from './components/AlertsTable'
import { alertFiltersFromParams, alertFiltersToParams } from './components/alert-filters'
import { MatchDetailSheet } from './components/MatchDetailSheet'
import { PeriodSelector } from './components/PeriodSelector'
import { reviewErrorMessage } from './errors'
import { ALERT_LABELS, SEVERITIES } from './period-utils'
import { useReviewStore } from './store'

export function AlertsPage() {
  const periodId = useReviewStore((s) => s.selectedPeriodId)
  const periods = usePeriods()
  const openMatchId = useReviewStore((s) => s.openMatchId)
  const setOpenMatchId = useReviewStore((s) => s.setOpenMatchId)
  const [params, setParams] = useSearchParams()
  const filters = alertFiltersFromParams(params)
  const periodItems = periods.data?.items ?? []
  const period = usePeriod(periodId)
  const rec = period.data?.counters.reconciliation ?? null
  const reconciliationId = rec?.activeRunId ? rec.id : null
  const alertsQuery = useAlerts(reconciliationId, filters)
  const items = alertsQuery.data?.pages.flatMap((p) => p.items) ?? []

  // No dejar el detalle abierto al salir de la página.
  useEffect(() => () => setOpenMatchId(null), [setOpenMatchId])

  const types = Object.keys(ALERT_LABELS) as AlertType[]

  const setFilters = (f: typeof filters) => setParams(alertFiltersToParams(f), { replace: true })
  const link = (to: string, label: string, Icon: typeof Upload) => (
    <Link to={to} className={buttonVariants()}>
      <Icon aria-hidden="true" className="size-4" />
      {label}
    </Link>
  )

  let body: React.ReactNode
  if (periods.isError) {
    body = (
      <Alert variant="destructive">
        <AlertTitle>No se pudieron cargar los meses</AlertTitle>
        <AlertDescription className="grid gap-2">
          {reviewErrorMessage(periods.error)}
          <Button variant="outline" size="sm" className="w-fit" onClick={() => void periods.refetch()}>
            Reintentar
          </Button>
        </AlertDescription>
      </Alert>
    )
  } else if (!periods.isPending && periodItems.length === 0) {
    body = (
      <EmptyState title="Aún no hay meses." icon={CalendarX} action={link('/cargar', 'Subir archivos', Upload)}>
        Sube tus archivos para ver las alertas del mes.
      </EmptyState>
    )
  } else if (!periodId) {
    body = (
      <EmptyState title="Aún no eliges un mes." icon={CalendarX} action={link('/', 'Ir a Inicio', CalendarX)}>
        Elige un mes en Inicio para ver sus alertas.
      </EmptyState>
    )
  } else if (period.isPending) {
    body = (
      <div className="grid gap-6" aria-label="Cargando mes">
        <Skeleton className="h-20 w-full rounded-xl" />
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 rounded-lg" />
          ))}
        </div>
      </div>
    )
  } else if (period.isError) {
    body = (
      <Alert variant="destructive">
        <AlertTitle>No se pudo cargar el mes</AlertTitle>
        <AlertDescription className="grid gap-2">
          {reviewErrorMessage(period.error)}
          <Button variant="outline" size="sm" className="w-fit" onClick={() => void period.refetch()}>
            Reintentar
          </Button>
        </AlertDescription>
      </Alert>
    )
  } else {
    const alerts = period.data.counters.alerts
    const bySeverity = period.data.counters.alertsBySeverity
    const total = types.reduce((sum, t) => sum + (alerts[t] ?? 0), 0)
    const worst = SEVERITIES.find((s: AlertSeverity) => (bySeverity[s] ?? 0) > 0)
    const hasFilters = Object.keys(filters).length > 0
    body = (
      <div className="grid gap-6">
        {total === 0 ? (
          <StatusNote style={{ tone: 'success', icon: CircleCheck }} title="No hay alertas abiertas">
            Este mes no tiene nada por revisar aquí.
          </StatusNote>
        ) : (
          <StatusNote
            style={worst ? ALERT_SEVERITY[worst] : { tone: 'neutral', icon: ALERT_SEVERITY.low.icon }}
            title={total === 1 ? 'Tienes 1 alerta abierta' : `Tienes ${total} alertas abiertas`}
          >
            {worst === 'critical'
              ? 'Empieza por las críticas: son las que más pesan en tu cuadre.'
              : 'Empieza por las más graves y baja hacia las demás.'}
          </StatusNote>
        )}
        <AlertSeverityFilter
          counts={bySeverity}
          active={filters.severity}
          onToggle={(severity) => setFilters({ ...filters, severity })}
        />
        <details className="rounded-xl border px-4 py-3">
          <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">Alertas por tipo</summary>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3" aria-label="Alertas por tipo">
            {types.map((t) => (
              <li key={t} className="flex items-center justify-between gap-2 rounded-lg border p-3">
                <span>{ALERT_LABELS[t]}</span>
                <span className="text-xl font-semibold tabular-nums">{alerts[t] ?? 0}</span>
              </li>
            ))}
          </ul>
        </details>
        {!rec || !rec.activeRunId ? (
          <EmptyState
            title="Este mes aún no tiene una conciliación activa."
            icon={GitCompareArrows}
            action={link('/conciliaciones', 'Ir a Revisar cruces', GitCompareArrows)}
          >
            {rec?.runInProgress
              ? 'Hay una conciliación en curso; el detalle aparecerá cuando termine.'
              : 'Ejecuta la conciliación para ver el detalle de las alertas.'}
          </EmptyState>
        ) : (
          <>
            {(total > 0 || hasFilters) && <AlertFilters filters={filters} onChange={setFilters} />}
            {alertsQuery.isPending ? (
              <div className="grid gap-2" aria-label="Cargando alertas">
                {[0, 1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : alertsQuery.isError ? (
              <Alert variant="destructive">
                <AlertTitle>No se pudieron cargar las alertas</AlertTitle>
                <AlertDescription className="grid gap-2">
                  {reviewErrorMessage(alertsQuery.error)}
                  <Button variant="outline" size="sm" className="w-fit" onClick={() => void alertsQuery.refetch()}>
                    Reintentar
                  </Button>
                </AlertDescription>
              </Alert>
            ) : items.length === 0 ? (
              hasFilters ? (
                <EmptyState
                  title="No hay alertas que coincidan."
                  icon={SearchX}
                  action={
                    <Button variant="outline" onClick={() => setFilters({})}>
                      <FilterX aria-hidden="true" className="size-4" />
                      Quitar filtros
                    </Button>
                  }
                >
                  Prueba con otros filtros.
                </EmptyState>
              ) : (
                <EmptyState
                  title="Todo en orden por aquí."
                  icon={CircleCheck}
                  action={link('/conciliaciones', 'Ir a Revisar cruces', GitCompareArrows)}
                >
                  Puedes seguir con los cruces del mes.
                </EmptyState>
              )
            ) : (
              <AlertsTable
                items={items}
                hasNextPage={Boolean(alertsQuery.hasNextPage)}
                isFetchingNextPage={alertsQuery.isFetchingNextPage}
                onLoadMore={() => void alertsQuery.fetchNextPage()}
                onOpenMatch={setOpenMatchId}
              />
            )}
          </>
        )}
      </div>
    )
  }

  return (
    <section className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold">Alertas</h1>
        {periodItems.length > 0 && <PeriodSelector periods={periodItems} className="w-full sm:w-64" />}
      </div>
      {body}
      <MatchDetailSheet
        matchId={openMatchId}
        periodStatus={period.data?.status}
        onClose={() => setOpenMatchId(null)}
      />
    </section>
  )
}

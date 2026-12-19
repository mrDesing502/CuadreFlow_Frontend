import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { AlertType } from '@/lib/api-types'
import { useAlerts, usePeriod, usePeriods } from './api'
import { AlertFilters } from './components/AlertFilters'
import { AlertsTable } from './components/AlertsTable'
import { alertFiltersFromParams, alertFiltersToParams } from './components/alert-filters'
import { MatchDetailSheet } from './components/MatchDetailSheet'
import { PeriodSelector } from './components/PeriodSelector'
import { reviewErrorMessage } from './errors'
import { ALERT_LABELS } from './period-utils'
import { useReviewStore } from './store'

function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="grid gap-2 rounded-lg border border-dashed p-8 text-center">
      <p className="font-medium">{title}</p>
      {children && <p className="text-sm text-muted-foreground">{children}</p>}
    </div>
  )
}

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

  let body: React.ReactNode
  if (periods.isError) {
    body = (
      <Alert variant="destructive">
        <AlertTitle>No se pudieron cargar los períodos</AlertTitle>
        <AlertDescription>{reviewErrorMessage(periods.error)}</AlertDescription>
      </Alert>
    )
  } else if (!periods.isPending && periodItems.length === 0) {
    body = <Empty title="Aún no hay períodos.">Crea o carga un período para ver sus alertas.</Empty>
  } else if (!periodId) {
    body = (
      <Empty title="Aún no hay un período seleccionado.">
        Elige un período en el <Link to="/" className="underline">Tablero</Link> para ver sus alertas.
      </Empty>
    )
  } else if (period.isPending) {
    body = <Skeleton className="h-48 w-full" aria-label="Cargando período" />
  } else if (period.isError) {
    body = (
      <Alert variant="destructive">
        <AlertTitle>No se pudo cargar el período</AlertTitle>
        <AlertDescription>{reviewErrorMessage(period.error)}</AlertDescription>
      </Alert>
    )
  } else {
    const alerts = period.data.counters.alerts
    const total = types.reduce((sum, t) => sum + (alerts[t] ?? 0), 0)
    body = (
      <div className="grid gap-4">
        <p className="text-sm text-muted-foreground">
          Total de alertas: <strong className="text-foreground">{total}</strong>
        </p>
        {total === 0 && <Empty title="Este período no tiene alertas." />}
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Alertas por tipo">
          {types.map((t) => (
            <li key={t} className="flex items-center justify-between rounded-lg border p-4">
              <span>{ALERT_LABELS[t]}</span>
              <span className="text-2xl font-semibold tabular-nums">{alerts[t] ?? 0}</span>
            </li>
          ))}
        </ul>
        {!rec || !rec.activeRunId ? (
          <Empty title="Este período aún no tiene una conciliación activa.">
            {rec?.runInProgress
              ? 'Hay una corrida en curso; el detalle aparecerá cuando termine.'
              : 'Ejecuta la conciliación para ver el detalle de las alertas.'}{' '}
            <Link to="/conciliaciones" className="underline">Ir a conciliaciones</Link>
          </Empty>
        ) : (
          <>
            <AlertFilters filters={filters} onChange={(f) => setParams(alertFiltersToParams(f), { replace: true })} />
            {alertsQuery.isPending ? (
              <Skeleton className="h-48 w-full" aria-label="Cargando alertas" />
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
              Object.keys(filters).length > 0 ? (
                <Empty title="No hay alertas que coincidan.">Prueba con otros filtros.</Empty>
              ) : (
                <Empty title="No hay alertas abiertas." />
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
    <section className="grid gap-4">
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

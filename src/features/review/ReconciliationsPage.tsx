import { useCallback } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useMatches, usePeriod, usePeriods } from './api'
import { PeriodSelector } from './components/PeriodSelector'
import { reviewErrorMessage } from './errors'
import { useReviewStore } from './store'
import { MatchesTable } from './components/MatchesTable'
import { MatchDetailSheet } from './components/MatchDetailSheet'
import { ExportButtons } from '@/features/exports/components/ExportButtons'
import { RunReconciliationButton } from './components/RunReconciliationButton'
import { MatchFilters } from './components/MatchFilters'
import { filtersFromParams, filtersToParams } from './components/match-filters'

function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="grid gap-2 rounded-lg border border-dashed p-8 text-center">
      <p className="font-medium">{title}</p>
      {children && <p className="text-sm text-muted-foreground">{children}</p>}
    </div>
  )
}

export function ReconciliationsPage() {
  const periodId = useReviewStore((s) => s.selectedPeriodId)
  const openMatchId = useReviewStore((s) => s.openMatchId)
  const setOpenMatchId = useReviewStore((s) => s.setOpenMatchId)
  const [params, setParams] = useSearchParams()
  const filters = filtersFromParams(params)

  const periods = usePeriods()
  const periodItems = periods.data?.items ?? []
  const period = usePeriod(periodId)
  const rec = period.data?.counters.reconciliation ?? null
  const reconciliationId = rec?.activeRunId ? rec.id : null
  const matches = useMatches(reconciliationId, filters)
  const { fetchNextPage } = matches
  const loadMore = useCallback(() => void fetchNextPage(), [fetchNextPage])

  const items = matches.data?.pages.flatMap((p) => p.items) ?? []

  let body: React.ReactNode
  if (!periodId) {
    body = (
      <Empty title="Aún no hay un período seleccionado.">
        Elige un período en el <Link to="/" className="underline">Tablero</Link> para ver sus conciliaciones.
      </Empty>
    )
  } else if (period.isPending) {
    body = <Skeleton className="h-64 w-full" aria-label="Cargando período" />
  } else if (period.isError) {
    body = (
      <Alert variant="destructive">
        <AlertTitle>No se pudo cargar el período</AlertTitle>
        <AlertDescription>{reviewErrorMessage(period.error)}</AlertDescription>
      </Alert>
    )
  } else if (!rec || !rec.activeRunId) {
    body = (
      <Empty title="Este período aún no tiene una conciliación.">
        {rec?.runInProgress
          ? 'Hay una corrida en curso; los resultados aparecerán cuando termine.'
          : 'Carga los archivos de banco y ventas y ejecuta la conciliación para ver los emparejamientos.'}{' '}
        <Link to="/cargar" className="underline">Ir a cargar archivos</Link>
      </Empty>
    )
  } else {
    body = (
      <>
        <MatchFilters filters={filters} onChange={(f) => setParams(filtersToParams(f), { replace: true })} />
        {matches.isPending ? (
          <Skeleton className="h-64 w-full" aria-label="Cargando conciliaciones" />
        ) : matches.isError ? (
          <Alert variant="destructive">
            <AlertTitle>No se pudieron cargar las conciliaciones</AlertTitle>
            <AlertDescription className="grid gap-2">
              {reviewErrorMessage(matches.error)}
              <Button variant="outline" size="sm" className="w-fit" onClick={() => void matches.refetch()}>
                Reintentar
              </Button>
            </AlertDescription>
          </Alert>
        ) : items.length === 0 ? (
          <Empty title="No hay conciliaciones que coincidan.">Prueba con otros filtros.</Empty>
        ) : (
          <MatchesTable
            items={items}
            hasNextPage={Boolean(matches.hasNextPage)}
            isFetchingNextPage={matches.isFetchingNextPage}
            onLoadMore={loadMore}
            onOpen={setOpenMatchId}
            selectedId={openMatchId}
          />
        )}
      </>
    )
  }

  return (
    <section className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold">Conciliaciones</h1>
        {periodItems.length > 0 && <PeriodSelector periods={periodItems} className="w-full sm:w-64" />}
      </div>
      {periodId && <RunReconciliationButton periodId={periodId} />}
      {reconciliationId && (
        <ExportButtons reconciliationId={reconciliationId} runDone={rec?.activeRunStatus === 'done'} />
      )}
      {body}
      <MatchDetailSheet
        matchId={openMatchId}
        periodStatus={period.data?.status}
        onClose={() => setOpenMatchId(null)}
      />
    </section>
  )
}

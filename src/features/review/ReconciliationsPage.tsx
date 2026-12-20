import { useCallback } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FileUp, Home, SearchX } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button, buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/EmptyState'
import { StatusNote } from '@/components/StatusNote'
import { MATCH_STATUS } from '@/components/status'
import { useMe } from '@/features/auth/hooks'
import { canEdit } from '@/features/auth/permissions'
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

export function ReconciliationsPage() {
  const periodId = useReviewStore((s) => s.selectedPeriodId)
  const openMatchId = useReviewStore((s) => s.openMatchId)
  const setOpenMatchId = useReviewStore((s) => s.setOpenMatchId)
  const [params, setParams] = useSearchParams()
  const filters = filtersFromParams(params)
  const setFilters = (f: typeof filters) => setParams(filtersToParams(f), { replace: true })

  const me = useMe()
  const periods = usePeriods()
  const periodItems = periods.data?.items ?? []
  const period = usePeriod(periodId)
  const rec = period.data?.counters.reconciliation ?? null
  const reconciliationId = rec?.activeRunId ? rec.id : null
  const matches = useMatches(reconciliationId, filters)
  const { fetchNextPage } = matches
  const loadMore = useCallback(() => void fetchNextPage(), [fetchNextPage])

  const items = matches.data?.pages.flatMap((p) => p.items) ?? []

  // «Cómo va»: cuántos cruces faltan por revisar.
  const counts = period.data?.counters.matches ?? {}
  const pending = counts.suggested ?? 0
  const total = Object.values(counts).reduce((sum, n) => sum + (n ?? 0), 0)
  const owner = canEdit(me.data?.role)
  // Solo hay un botón azul: si «Conciliar» va relleno, el de la nota va con borde.
  const runIsPrimary = !rec || Boolean(rec.stale)

  let note: React.ReactNode = null
  if (reconciliationId && pending > 0) {
    note = (
      <StatusNote
        style={MATCH_STATUS.suggested}
        title={pending === 1 ? 'Te falta 1 cruce por revisar' : `Te faltan ${pending} cruces por revisar`}
        action={
          filters.status !== 'suggested' ? (
            <Button
              variant={runIsPrimary ? 'outline' : 'default'}
              onClick={() => setFilters({ ...filters, status: 'suggested' })}
              className="w-full sm:w-auto"
            >
              Ver los que faltan
            </Button>
          ) : undefined
        }
      >
        {owner
          ? 'Ábrelos uno por uno para confirmarlos o rechazarlos.'
          : 'Puedes verlos, pero los confirma el propietario.'}
      </StatusNote>
    )
  } else if (reconciliationId && total > 0) {
    note = <StatusNote style={MATCH_STATUS.confirmed} title="No te queda nada por revisar" />
  }

  let body: React.ReactNode
  if (!periodId) {
    body = (
      <EmptyState
        icon={Home}
        title="Aún no elegiste un mes."
        action={
          <Link to="/" className={buttonVariants()}>
            Ir a Inicio
          </Link>
        }
      >
        Elige un mes en Inicio para ver sus cruces.
      </EmptyState>
    )
  } else if (period.isPending) {
    body = <Skeleton className="h-64 w-full" aria-label="Cargando mes" />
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
  } else if (!rec || !rec.activeRunId) {
    body = (
      <EmptyState
        icon={FileUp}
        title="Este mes aún no está conciliado."
        action={
          <Link to="/cargar" className={buttonVariants({ variant: 'outline' })}>
            Subir archivos
          </Link>
        }
      >
        {rec?.runInProgress
          ? 'Estamos conciliando; los cruces aparecerán cuando termine.'
          : 'Sube los archivos de banco y ventas y concilia el mes para ver los cruces.'}
      </EmptyState>
    )
  } else {
    body = (
      <>
        <MatchFilters filters={filters} onChange={setFilters} />
        {matches.isPending ? (
          <Skeleton className="h-64 w-full" aria-label="Cargando cruces" />
        ) : matches.isError ? (
          <Alert variant="destructive">
            <AlertTitle>No se pudieron cargar los cruces</AlertTitle>
            <AlertDescription className="grid gap-2">
              {reviewErrorMessage(matches.error)}
              <Button variant="outline" size="sm" className="w-fit" onClick={() => void matches.refetch()}>
                Reintentar
              </Button>
            </AlertDescription>
          </Alert>
        ) : items.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No hay cruces con estos filtros."
            action={
              <Button variant="outline" onClick={() => setFilters({})}>
                Quitar filtros
              </Button>
            }
          >
            Prueba con otros filtros.
          </EmptyState>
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
    <section className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold">Revisar cruces</h1>
        {periodItems.length > 0 && <PeriodSelector periods={periodItems} className="w-full sm:w-64" />}
      </div>
      {note}
      {periodId && <RunReconciliationButton periodId={periodId} />}
      {body}
      {reconciliationId && (
        <ExportButtons reconciliationId={reconciliationId} runDone={rec?.activeRunStatus === 'done'} />
      )}
      <MatchDetailSheet
        matchId={openMatchId}
        periodStatus={period.data?.status}
        onClose={() => setOpenMatchId(null)}
      />
    </section>
  )
}

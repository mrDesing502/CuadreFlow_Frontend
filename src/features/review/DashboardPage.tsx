import { Link } from 'react-router-dom'
import { FileUp } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { usePeriod, usePeriods } from './api'
import { PeriodOverview } from './components/PeriodOverview'
import { PeriodSelector } from './components/PeriodSelector'
import { reviewErrorMessage } from './errors'
import { useReviewStore } from './store'

function OverviewSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-6">
      <span className="sr-only">Cargando el mes…</span>
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-72 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
      <Skeleton className="h-64 w-full rounded-xl" />
      <Skeleton className="h-11 w-full rounded-xl" />
    </div>
  )
}

function SelectedMonth({ id }: { id: string }) {
  const q = usePeriod(id, { poll: true })
  if (q.isPending) return <OverviewSkeleton />
  if (q.isError) {
    return (
      <Alert variant="destructive">
        <AlertTitle>No se pudo cargar el mes</AlertTitle>
        <AlertDescription>{reviewErrorMessage(q.error)}</AlertDescription>
      </Alert>
    )
  }
  return <PeriodOverview period={q.data} />
}

export function DashboardPage() {
  const periods = usePeriods()
  const selectedId = useReviewStore((s) => s.selectedPeriodId)
  const items = periods.data?.items ?? []

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold">Inicio</h1>
        {items.length > 0 && <PeriodSelector periods={items} className="w-full sm:w-64" />}
      </div>
      {periods.isPending ? (
        <OverviewSkeleton />
      ) : periods.isError ? (
        <Alert variant="destructive">
          <AlertTitle>No se pudieron cargar tus meses</AlertTitle>
          <AlertDescription>{reviewErrorMessage(periods.error)}</AlertDescription>
        </Alert>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border bg-card p-8 text-center shadow-card">
          <FileUp aria-hidden="true" className="size-8 text-muted-foreground" />
          <p className="max-w-[70ch]">Todavía no hay datos. Sube los archivos del banco y de ventas para empezar.</p>
          <Link to="/cargar" className={buttonVariants()}>
            Subir archivos
          </Link>
        </div>
      ) : (
        selectedId && items.some((p) => p.id === selectedId) && <SelectedMonth id={selectedId} />
      )}
    </div>
  )
}

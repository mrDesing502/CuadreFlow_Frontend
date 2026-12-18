import { Link } from 'react-router-dom'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import type { AlertType } from '@/lib/api-types'
import { usePeriod, usePeriods } from './api'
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
  const periodItems = periods.data?.items ?? []
  const period = usePeriod(periodId)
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
        <Alert>
          <AlertTitle>Detalle no disponible</AlertTitle>
          <AlertDescription>
            El detalle de cada alerta requiere un endpoint de backend que aún no existe. Por ahora solo se muestran los
            conteos por tipo.
          </AlertDescription>
        </Alert>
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
    </section>
  )
}

import { ChevronDown } from 'lucide-react'
import { IMPORT_STATUS } from '@/components/status'
import { StatusBadge } from '@/components/StatusBadge'
import type { AlertType, ImportSource, ImportStatus, PeriodCounters } from '@/lib/api-types'
import { ALERT_LABELS } from '../period-utils'

const SOURCE_LABELS: Record<ImportSource, string> = { bank: 'Banco', sales: 'Ventas' }
const IMPORT_LABELS: Record<ImportStatus, string> = {
  queued: 'en cola',
  processing: 'procesando',
  done: 'listos',
  failed: 'con error',
}
const integer = new Intl.NumberFormat('es-GT')

function reconciliationText(counters: PeriodCounters): { text: string; detail: string | null } {
  const rec = counters.reconciliation
  if (!rec) return { text: 'Sin conciliar', detail: 'Aún no se han cruzado los datos de este mes.' }
  if (rec.runInProgress) return { text: 'Conciliando', detail: 'Las cifras pueden cambiar cuando termine.' }
  if (rec.stale)
    return { text: 'Desactualizada', detail: rec.staleReason ?? 'Hay datos nuevos desde la última conciliación.' }
  return { text: 'Al día', detail: null }
}

export function Breakdown({ counters }: { counters: PeriodCounters }) {
  const alertTypes = Object.keys(ALERT_LABELS) as AlertType[]
  const totalAlerts = alertTypes.reduce((sum, t) => sum + (counters.alerts[t] ?? 0), 0)
  const state = reconciliationText(counters)
  return (
    <details className="group rounded-xl border bg-card shadow-card">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-4 py-2 font-medium focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none md:px-6 [&::-webkit-details-marker]:hidden">
        Ver desglose
        <ChevronDown aria-hidden="true" className="size-5 transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-6 border-t px-4 py-4 md:px-6">
        <section>
          <h3 className="mb-2 font-semibold">Alertas por tipo</h3>
          <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt className="text-sm text-muted-foreground">Total de alertas</dt>
              <dd className="font-semibold tabular-nums">{integer.format(totalAlerts)}</dd>
            </div>
            {alertTypes.map((t) => (
              <div key={t}>
                <dt className="text-sm text-muted-foreground">{ALERT_LABELS[t]}</dt>
                <dd className="font-semibold tabular-nums">{integer.format(counters.alerts[t] ?? 0)}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section>
          <h3 className="mb-2 font-semibold">Archivos por fuente</h3>
          <dl className="grid gap-2 sm:grid-cols-2">
            {(Object.keys(SOURCE_LABELS) as ImportSource[]).map((src) => {
              const byStatus = counters.imports[src] ?? {}
              const present = (Object.keys(IMPORT_LABELS) as ImportStatus[]).filter((st) => (byStatus[st] ?? 0) > 0)
              return (
                <div key={src}>
                  <dt className="text-sm text-muted-foreground">{SOURCE_LABELS[src]}</dt>
                  <dd className="flex flex-wrap gap-1.5">
                    {present.length === 0 ? (
                      <span>Sin archivos</span>
                    ) : (
                      present.map((st) => (
                        <StatusBadge key={st} tone={IMPORT_STATUS[st].tone} icon={IMPORT_STATUS[st].icon}>
                          {integer.format(byStatus[st] ?? 0)} {st === 'done' && byStatus[st] === 1 ? 'listo' : IMPORT_LABELS[st]}
                        </StatusBadge>
                      ))
                    )}
                  </dd>
                </div>
              )
            })}
          </dl>
        </section>
        <section>
          <h3 className="mb-1 font-semibold">Estado de la conciliación</h3>
          <p>{state.text}</p>
          {state.detail && <p className="text-sm text-muted-foreground">{state.detail}</p>}
        </section>
        <p className="max-w-[70ch] text-sm text-muted-foreground">
          El % conciliado es la suma de cruces automáticos y confirmados entre el total de cruces, incluidos los
          sugeridos y los rechazados.
        </p>
      </div>
    </details>
  )
}

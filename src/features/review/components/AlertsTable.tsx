import { History } from 'lucide-react'
import type { AlertListItem } from '@/lib/api-types'
import { Button } from '@/components/ui/button'
import { StatusBadge } from '@/components/StatusBadge'
import { ALERT_SEVERITY } from '@/components/status'
import { useTableAsCards } from '@/lib/use-media-query'
import { ALERT_LABELS, SEVERITY_LABELS } from '../period-utils'
import { formatCents, formatDay } from './format'

function references(a: AlertListItem): string {
  const refs = a.transactions.map((t) => t.refRaw ?? `Fila ${t.rowNo}`)
  return refs.length ? refs.join(', ') : '—'
}

function SeverityBadge({ a }: { a: AlertListItem }) {
  const style = ALERT_SEVERITY[a.severity]
  return (
    <StatusBadge tone={style.tone} icon={style.icon}>
      {SEVERITY_LABELS[a.severity]}
    </StatusBadge>
  )
}

function CarriedBadge() {
  return (
    <StatusBadge tone="neutral" icon={History}>
      Del mes anterior
    </StatusBadge>
  )
}

function ViewMatch({ a, onOpen, className }: { a: AlertListItem; onOpen: (id: string) => void; className?: string }) {
  if (!a.matchId) return null
  const id = a.matchId
  return (
    <Button
      variant="secondary"
      size="sm"
      className={className}
      aria-label={`Ver cruce: ${ALERT_LABELS[a.type]}, ${formatDay(a.day)}`}
      onClick={() => onOpen(id)}
    >
      Ver cruce
    </Button>
  )
}

interface Props {
  items: AlertListItem[]
  hasNextPage: boolean
  isFetchingNextPage: boolean
  onLoadMore: () => void
  onOpenMatch: (matchId: string) => void
}

export function AlertsTable({ items, hasNextPage, isFetchingNextPage, onLoadMore, onOpenMatch }: Props) {
  const asCards = useTableAsCards()
  return (
    <div className="grid gap-2">
      {asCards ? (
        <ul className="grid gap-3" aria-label="Alertas abiertas">
          {items.map((a) => (
            <li key={a.id} className="grid gap-2 rounded-xl border bg-card p-4 break-words">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SeverityBadge a={a} />
                <span className="font-semibold tabular-nums">{formatCents(a.amountCents, a.currency)}</span>
              </div>
              <p className="text-sm text-muted-foreground">
                {ALERT_LABELS[a.type]} · <span className="tabular-nums">{formatDay(a.day)}</span>
              </p>
              {a.carried && <CarriedBadge />}
              <p className="text-sm">{a.reason.message}</p>
              <p className="text-sm text-muted-foreground">Referencia: {references(a)}</p>
              <ViewMatch a={a} onOpen={onOpenMatch} className="h-11 w-full" />
            </li>
          ))}
        </ul>
      ) : (
        <div className="max-h-[70vh] overflow-auto rounded-xl border" tabIndex={0} aria-label="Lista de alertas">
          <table className="w-full text-sm">
            <caption className="sr-only">Alertas abiertas</caption>
            <thead className="sticky top-0 z-10 bg-muted text-left text-xs font-medium text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2">Severidad</th>
                <th scope="col" className="px-3 py-2">Tipo</th>
                <th scope="col" className="px-3 py-2">Motivo</th>
                <th scope="col" className="px-3 py-2">Fecha</th>
                <th scope="col" className="px-3 py-2 text-right">Monto</th>
                <th scope="col" className="px-3 py-2">Referencia</th>
                <th scope="col" className="px-3 py-2">Cruce</th>
              </tr>
            </thead>
            <tbody>
              {items.map((a) => (
                <tr key={a.id} className="border-t align-top">
                  <td className="px-3 py-2">
                    <SeverityBadge a={a} />
                  </td>
                  <td className="px-3 py-2">
                    <div className="grid justify-items-start gap-1">
                      {ALERT_LABELS[a.type]}
                      {a.carried && <CarriedBadge />}
                    </div>
                  </td>
                  <td className="px-3 py-2 break-words">{a.reason.message}</td>
                  <td className="px-3 py-2 whitespace-nowrap tabular-nums">{formatDay(a.day)}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">{formatCents(a.amountCents, a.currency)}</td>
                  <td className="px-3 py-2 break-words">{references(a)}</td>
                  <td className="px-3 py-2">{a.matchId ? <ViewMatch a={a} onOpen={onOpenMatch} /> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <span aria-live="polite">
          {items.length} {items.length === 1 ? 'alerta cargada' : 'alertas cargadas'}
          {hasNextPage ? '' : ' (todas)'}
        </span>
        {hasNextPage && (
          <Button variant="outline" size="sm" onClick={onLoadMore} disabled={isFetchingNextPage}>
            {isFetchingNextPage ? 'Cargando…' : 'Cargar más'}
          </Button>
        )}
      </div>
    </div>
  )
}

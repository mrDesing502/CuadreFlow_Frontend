import type { AlertListItem, AlertSeverity } from '@/lib/api-types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ALERT_LABELS, SEVERITY_LABELS } from '../period-utils'
import { formatCents, formatDay } from './format'

const SEVERITY_VARIANT: Record<AlertSeverity, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  critical: 'destructive',
  high: 'default',
  medium: 'secondary',
  low: 'outline',
}

function references(a: AlertListItem): string {
  const refs = a.transactions.map((t) => t.refRaw ?? `Fila ${t.rowNo}`)
  return refs.length ? refs.join(', ') : '—'
}

interface Props {
  items: AlertListItem[]
  hasNextPage: boolean
  isFetchingNextPage: boolean
  onLoadMore: () => void
  onOpenMatch: (matchId: string) => void
}

export function AlertsTable({ items, hasNextPage, isFetchingNextPage, onLoadMore, onOpenMatch }: Props) {
  return (
    <div className="grid gap-2">
      <div className="overflow-x-auto rounded-lg border" tabIndex={0} aria-label="Lista de alertas">
        <table className="w-full min-w-[820px] text-sm">
          <caption className="sr-only">Alertas abiertas</caption>
          <thead className="bg-muted text-left text-xs font-medium text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2">Severidad</th>
              <th scope="col" className="px-3 py-2">Tipo</th>
              <th scope="col" className="px-3 py-2">Motivo</th>
              <th scope="col" className="px-3 py-2">Fecha</th>
              <th scope="col" className="px-3 py-2 text-right">Monto</th>
              <th scope="col" className="px-3 py-2">Referencia</th>
              <th scope="col" className="px-3 py-2">Emparejamiento</th>
            </tr>
          </thead>
          <tbody>
            {items.map((a) => (
              <tr key={a.id} className="border-t align-top">
                <td className="px-3 py-2">
                  <Badge variant={SEVERITY_VARIANT[a.severity]}>{SEVERITY_LABELS[a.severity]}</Badge>
                </td>
                <td className="px-3 py-2">
                  {ALERT_LABELS[a.type]}
                  {a.carried && (
                    <Badge variant="outline" className="ml-2">
                      Arrastrada
                    </Badge>
                  )}
                </td>
                <td className="px-3 py-2">{a.reason.message}</td>
                <td className="px-3 py-2 tabular-nums">{formatDay(a.day)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{formatCents(a.amountCents, a.currency)}</td>
                <td className="px-3 py-2 break-words">{references(a)}</td>
                <td className="px-3 py-2">
                  {a.matchId ? (
                    <Button variant="outline" size="sm" onClick={() => onOpenMatch(a.matchId as string)}>
                      Ver emparejamiento
                    </Button>
                  ) : (
                    '—'
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between text-sm text-muted-foreground">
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

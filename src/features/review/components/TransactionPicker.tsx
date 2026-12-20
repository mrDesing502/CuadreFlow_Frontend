import { useEffect, useId, useState, type ReactNode } from 'react'
import { CircleCheck, CircleX, Info, Search, TriangleAlert } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/EmptyState'
import { StatusBadge } from '@/components/StatusBadge'
import type { StatusTone } from '@/components/status'
import type { ImportSource, PublicTransaction } from '@/lib/api-types'
import { useFreeTransactions } from '../api'
import { reviewErrorMessage } from '../errors'
import { formatCents, formatDay } from './format'
import { MAX_PER_SIDE, SAME_SET_MESSAGE, selectionTotals, validateSelection } from './transaction-selection'

export interface PickerValue {
  bank: PublicTransaction[]
  sales: PublicTransaction[]
}

interface Props {
  reconciliationId: string
  value: PickerValue
  onChange: (value: PickerValue) => void
  /** Movimientos que se ofrecen aunque no estén libres (los del cruce que se cambia). */
  pinned?: PickerValue
  /** Conjunto actual del cruce: elegir exactamente el mismo se bloquea. */
  current?: { bankTxIds: string[]; salesTxIds: string[] }
  /** `stacked` apila Banco y Ventas (panel lateral). */
  layout?: 'columns' | 'stacked'
  disabled?: boolean
  /** Contenido entre las listas y el resumen (p. ej. la nota). */
  extra?: ReactNode
  /** Acción pegada al resumen (p. ej. «Emparejar»). */
  action?: ReactNode
}

const SOURCE_TEXT: Record<ImportSource, { title: string; plural: string }> = {
  bank: { title: 'Movimientos de banco', plural: 'banco' },
  sales: { title: 'Movimientos de ventas', plural: 'ventas' },
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

function describe(tx: PublicTransaction) {
  return tx.refRaw ? `Ref. ${tx.refRaw}` : (tx.description ?? `Fila ${tx.rowNo}`)
}

function TxInfo({ tx }: { tx: PublicTransaction }) {
  return (
    <span className="grid min-w-0 flex-1 gap-0.5 text-sm">
      <span className="flex justify-between gap-2">
        <strong className="tabular-nums">{formatCents(tx.amountCents, tx.currency)}</strong>
        <span className="tabular-nums text-muted-foreground">{formatDay(tx.day)}</span>
      </span>
      <span className="break-words text-muted-foreground">
        {describe(tx)}
        {tx.refRaw && tx.description ? ` · ${tx.description}` : ''}
        {` · Fila ${tx.rowNo}`}
      </span>
    </span>
  )
}

function Column({
  reconciliationId,
  source,
  selected,
  pinned,
  onChange,
  disabled,
}: {
  reconciliationId: string
  source: ImportSource
  selected: PublicTransaction[]
  pinned: PublicTransaction[]
  onChange: (next: PublicTransaction[]) => void
  disabled?: boolean
}) {
  const searchId = useId()
  const titleId = useId()
  const { title, plural } = SOURCE_TEXT[source]
  const [text, setText] = useState('')
  const q = useDebounced(text.trim(), 300)
  const query = useFreeTransactions(reconciliationId, { source, q: q || undefined })
  const fetched = query.data?.pages.flatMap((p) => p.items) ?? []
  const needle = q.toLowerCase()
  const pinnedShown = pinned.filter(
    (t) => !needle || `${t.refRaw ?? ''} ${t.description ?? ''}`.toLowerCase().includes(needle),
  )
  const pinnedIds = new Set(pinnedShown.map((t) => t.id))
  const items = [...pinnedShown, ...fetched.filter((t) => !pinnedIds.has(t.id))]
  const selectedIds = new Set(selected.map((t) => t.id))
  const loaded = query.isPending && items.length === 0 ? null : items.length

  const toggle = (tx: PublicTransaction) =>
    onChange(selectedIds.has(tx.id) ? selected.filter((t) => t.id !== tx.id) : [...selected, tx])

  // La API no da el total: solo se dice «en total» cuando no hay más páginas ni búsqueda.
  const countText =
    loaded === null
      ? null
      : q
        ? `${loaded} ${loaded === 1 ? 'resultado' : 'resultados'}${query.hasNextPage ? ' cargados' : ''}`
        : query.hasNextPage
          ? `${loaded} cargados`
          : `${loaded} en total`

  return (
    <section
      className="grid min-w-0 content-start gap-3 rounded-xl border bg-card p-4"
      aria-labelledby={titleId}
    >
      <div className="grid gap-0.5">
        <h3 id={titleId} className="text-base font-semibold">
          {title}
        </h3>
        <p className="text-sm text-muted-foreground">
          {countText ? `${countText} · ` : ''}Elegidos {selected.length} de {MAX_PER_SIDE}
        </p>
      </div>
      {selected.length > 0 && (
        <ul className="grid gap-2" aria-label={`Elegidos de ${plural}`}>
          {selected.map((tx) => (
            <li key={tx.id} className="flex items-center gap-2 rounded-lg border border-primary bg-accent p-2">
              <TxInfo tx={tx} />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                aria-label={`Quitar ${plural} ${describe(tx)} fila ${tx.rowNo}`}
                onClick={() => toggle(tx)}
              >
                Quitar
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-1">
        <label htmlFor={searchId} className="text-sm font-medium">
          Buscar en {plural}
        </label>
        <Input
          id={searchId}
          type="search"
          placeholder="Referencia, descripción o monto"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </div>
      {query.isPending && items.length === 0 ? (
        <Skeleton className="h-32 w-full" aria-label={`Cargando ${plural}`} />
      ) : query.isError && items.length === 0 ? (
        <Alert variant="destructive">
          <AlertTitle>No se pudieron cargar los movimientos</AlertTitle>
          <AlertDescription className="grid gap-2">
            {reviewErrorMessage(query.error)}
            <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => void query.refetch()}>
              Reintentar
            </Button>
          </AlertDescription>
        </Alert>
      ) : items.length === 0 ? (
        q ? (
          <EmptyState
            icon={Search}
            title="Sin resultados para la búsqueda."
            action={
              <Button type="button" variant="outline" size="sm" onClick={() => setText('')}>
                Borrar búsqueda
              </Button>
            }
          >
            Prueba con otra referencia, descripción o monto.
          </EmptyState>
        ) : (
          <EmptyState icon={CircleCheck} title={`No quedan movimientos de ${plural} sin pareja.`}>
            Todo lo de {plural} ya está emparejado.
          </EmptyState>
        )
      ) : (
        <ul className="grid max-h-80 gap-2 overflow-y-auto p-0.5" aria-label={`Disponibles de ${plural}`}>
          {items.map((tx) => (
            <li key={tx.id}>
              <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border bg-card p-3 transition-colors hover:bg-accent/50 has-[:checked]:border-primary has-[:checked]:bg-accent has-[:disabled]:cursor-not-allowed has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
                <input
                  type="checkbox"
                  className="mt-0.5 size-5 shrink-0 accent-primary outline-none"
                  checked={selectedIds.has(tx.id)}
                  disabled={disabled}
                  onChange={() => toggle(tx)}
                />
                <TxInfo tx={tx} />
              </label>
            </li>
          ))}
        </ul>
      )}
      {query.isError && items.length > 0 && (
        <p role="alert" className="text-sm text-danger-foreground">
          {reviewErrorMessage(query.error)}
        </p>
      )}
      {query.hasNextPage && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-fit"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? 'Cargando…' : `Cargar más ${plural}`}
        </Button>
      )}
    </section>
  )
}

export function TransactionPicker({
  reconciliationId,
  value,
  onChange,
  pinned,
  current,
  layout = 'columns',
  disabled,
  extra,
  action,
}: Props) {
  const problem = validateSelection(value.bank, value.sales, current)
  const t = selectionTotals(value.bank, value.sales)
  const count = value.bank.length + value.sales.length
  const showTotals = t.currency !== null && count > 0
  const fmt = (c: number) => formatCents(c, t.currency ?? 'GTQ')

  let tone: StatusTone = 'neutral'
  let Icon = Info
  let message: string
  if (problem) {
    message = problem
    if (count > 0 && problem !== SAME_SET_MESSAGE) {
      tone = 'danger'
      Icon = CircleX
    }
  } else if (t.diffCents !== 0) {
    tone = 'warning'
    Icon = TriangleAlert
    message = `Atención: la diferencia entre banco y ventas no es 0 (${fmt(t.diffCents)}). Puedes emparejar igualmente.`
  } else {
    tone = 'success'
    Icon = CircleCheck
    message = 'La selección cuadra y es válida.'
  }

  return (
    <div className="grid gap-4">
      <div className={layout === 'columns' ? 'grid gap-4 lg:grid-cols-2' : 'grid gap-4'}>
        <Column
          reconciliationId={reconciliationId}
          source="bank"
          selected={value.bank}
          pinned={pinned?.bank ?? []}
          disabled={disabled}
          onChange={(bank) => onChange({ ...value, bank })}
        />
        <Column
          reconciliationId={reconciliationId}
          source="sales"
          selected={value.sales}
          pinned={pinned?.sales ?? []}
          disabled={disabled}
          onChange={(sales) => onChange({ ...value, sales })}
        />
      </div>
      {extra}
      <div
        role="group"
        aria-label="Resumen de la selección"
        className="sticky bottom-0 z-10 grid gap-2 rounded-xl border bg-card p-3 shadow-lg"
      >
        <div aria-live="polite" className="grid gap-2 text-sm">
          <StatusBadge tone={tone} icon={Icon} className="h-auto max-w-full whitespace-normal py-1">
            {message}
          </StatusBadge>
          {showTotals && (
            <dl className="grid grid-cols-3 gap-2">
              <div>
                <dt className="text-muted-foreground">Total banco</dt>
                <dd className="font-medium tabular-nums">{fmt(t.bankCents)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Total ventas</dt>
                <dd className="font-medium tabular-nums">{fmt(t.salesCents)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Diferencia</dt>
                <dd className="font-semibold tabular-nums">{fmt(t.diffCents)}</dd>
              </div>
            </dl>
          )}
        </div>
        {action}
      </div>
    </div>
  )
}

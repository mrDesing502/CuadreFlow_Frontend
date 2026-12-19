import { useEffect, useId, useState } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import type { ImportSource, PublicTransaction } from '@/lib/api-types'
import { useFreeTransactions } from '../api'
import { reviewErrorMessage } from '../errors'
import { formatCents, formatDay } from './format'
import { MAX_PER_SIDE, selectionTotals, validateSelection } from './transaction-selection'

export interface PickerValue {
  bank: PublicTransaction[]
  sales: PublicTransaction[]
}

interface Props {
  reconciliationId: string
  value: PickerValue
  onChange: (value: PickerValue) => void
  /** Transacciones que se ofrecen aunque no estén libres (las del match que se re-empareja). */
  pinned?: PickerValue
  /** Conjunto actual del match: elegir exactamente el mismo se bloquea. */
  current?: { bankTxIds: string[]; salesTxIds: string[] }
  /** `stacked` apila Banco y Ventas (panel lateral). */
  layout?: 'columns' | 'stacked'
  disabled?: boolean
}

const SOURCE_TEXT: Record<ImportSource, { title: string; plural: string }> = {
  bank: { title: 'Banco', plural: 'banco' },
  sales: { title: 'Ventas', plural: 'ventas' },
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
        <strong>{formatCents(tx.amountCents, tx.currency)}</strong>
        <span className="text-muted-foreground">{formatDay(tx.day)}</span>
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

  const toggle = (tx: PublicTransaction) =>
    onChange(selectedIds.has(tx.id) ? selected.filter((t) => t.id !== tx.id) : [...selected, tx])

  return (
    <section className="grid min-w-0 content-start gap-2" aria-label={`Transacciones de ${plural}`}>
      <h3 className="text-sm font-semibold">
        {title} ({selected.length}/{MAX_PER_SIDE})
      </h3>
      {selected.length > 0 && (
        <ul className="grid gap-1" aria-label={`Seleccionadas de ${plural}`}>
          {selected.map((tx) => (
            <li key={tx.id} className="flex items-center gap-2 rounded-md border border-primary/40 bg-primary/5 p-2">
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
      <div>
        <label htmlFor={searchId} className="mb-1 block text-sm font-medium">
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
          <AlertTitle>No se pudieron cargar las transacciones</AlertTitle>
          <AlertDescription className="grid gap-2">
            {reviewErrorMessage(query.error)}
            <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => void query.refetch()}>
              Reintentar
            </Button>
          </AlertDescription>
        </Alert>
      ) : items.length === 0 ? (
        <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
          {q ? 'Sin resultados para la búsqueda.' : `No hay movimientos de ${plural} sin emparejar.`}
        </p>
      ) : (
        <ul className="grid max-h-72 gap-1 overflow-y-auto" aria-label={`Disponibles de ${plural}`}>
          {items.map((tx) => (
            <li key={tx.id}>
              <label className="flex cursor-pointer items-start gap-2 rounded-md border p-2 has-[:checked]:border-primary/60">
                <input
                  type="checkbox"
                  className="mt-1 size-4 shrink-0"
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
        <p role="alert" className="text-sm text-destructive">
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
}: Props) {
  const problem = validateSelection(value.bank, value.sales, current)
  const t = selectionTotals(value.bank, value.sales)
  const both = value.bank.length > 0 && value.sales.length > 0
  const showTotals = t.currency !== null && (value.bank.length > 0 || value.sales.length > 0)
  const fmt = (c: number) => formatCents(c, t.currency ?? 'GTQ')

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
      <div aria-live="polite" aria-label="Resumen de la selección" className="grid gap-1 rounded-lg border p-3 text-sm">
        {showTotals && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3">
            <dt className="text-muted-foreground">Total banco</dt>
            <dd className="text-right tabular-nums">{fmt(t.bankCents)}</dd>
            <dt className="text-muted-foreground">Total ventas</dt>
            <dd className="text-right tabular-nums">{fmt(t.salesCents)}</dd>
            <dt className="text-muted-foreground">Diferencia</dt>
            <dd className="text-right font-semibold tabular-nums">{fmt(t.diffCents)}</dd>
          </dl>
        )}
        {problem && (
          <p className={both || value.bank.length + value.sales.length > 0 ? 'text-destructive' : 'text-muted-foreground'}>
            {problem}
          </p>
        )}
        {!problem && t.diffCents !== 0 && (
          <p className="font-medium text-amber-700 dark:text-amber-400">
            Atención: la diferencia entre banco y ventas no es 0 ({fmt(t.diffCents)}). Puedes emparejar igualmente.
          </p>
        )}
        {!problem && t.diffCents === 0 && <p className="text-muted-foreground">La selección cuadra y es válida.</p>}
      </div>
    </div>
  )
}

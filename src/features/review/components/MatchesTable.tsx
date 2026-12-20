import { useEffect, useRef } from 'react'
import { createColumnHelper, flexRender, tableFeatures, useTable } from '@tanstack/react-table'
import { useVirtualizer } from '@tanstack/react-virtual'
import type { MatchListItem } from '@/lib/api-types'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { StatusBadge } from '@/components/StatusBadge'
import { MATCH_STATUS } from '@/components/status'
import { useMediaQuery, useTableAsCards } from '@/lib/use-media-query'
import { PASS_LABELS, STATUS_LABELS } from './match-filters'
import { formatCents } from './format'

const ROW_HEIGHT = 48
const CARD_HEIGHT = 132
const GRID_WIDE =
  'grid grid-cols-[150px_minmax(120px,1fr)_minmax(120px,1fr)_minmax(110px,1fr)_64px_130px_minmax(170px,1.3fr)_minmax(140px,1.2fr)]'
// Por debajo de 1280 px se ocultan Días y Referencia banco; lo oculto está en el detalle del cruce.
const GRID_MEDIUM = 'grid grid-cols-[150px_120px_120px_110px_130px_minmax(170px,1fr)]'
const COLS = 8
const MEDIUM_HIDDEN = new Set(['days', 'ref'])
const RIGHT = new Set(['bank', 'sales', 'diff', 'days'])

const features = tableFeatures({})
const col = createColumnHelper<typeof features, MatchListItem>()

function StatusCell({ status }: { status: MatchListItem['status'] }) {
  const s = MATCH_STATUS[status]
  return (
    <StatusBadge tone={s.tone} icon={s.icon}>
      {STATUS_LABELS[status]}
    </StatusBadge>
  )
}

const columns = [
  col.display({ id: 'status', header: 'Estado', cell: ({ row }) => <StatusCell status={row.original.status} /> }),
  col.display({ id: 'bank', header: 'Monto banco', cell: ({ row }) => formatCents(row.original.bankAmountCents) }),
  col.display({ id: 'sales', header: 'Monto ventas', cell: ({ row }) => formatCents(row.original.salesAmountCents) }),
  col.display({ id: 'diff', header: 'Diferencia', cell: ({ row }) => formatCents(row.original.diffCents) }),
  col.display({ id: 'days', header: 'Días', cell: ({ row }) => row.original.dayDiff }),
  col.display({ id: 'score', header: 'Coincidencia', cell: ({ row }) => `${row.original.score} de 100` }),
  col.display({ id: 'pass', header: 'Cómo se encontró', cell: ({ row }) => PASS_LABELS[row.original.pass] }),
  col.display({ id: 'ref', header: 'Referencia banco', cell: ({ row }) => row.original.refBank ?? '—' }),
]

interface Props {
  items: MatchListItem[]
  hasNextPage: boolean
  isFetchingNextPage: boolean
  onLoadMore: () => void
  onOpen: (id: string) => void
  selectedId?: string | null
}

function MatchCard({ item, selected, onOpen }: { item: MatchListItem; selected: boolean; onOpen: (id: string) => void }) {
  const days = item.dayDiff === 1 ? '1 día' : `${item.dayDiff} días`
  return (
    <button
      type="button"
      data-testid="match-row"
      data-selected={selected || undefined}
      onClick={() => onOpen(item.id)}
      className={cn(
        'grid h-full w-full content-center gap-1 rounded-lg border bg-card px-3 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        selected && 'bg-accent',
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="truncate text-lg font-semibold tabular-nums">{formatCents(item.bankAmountCents)}</span>
        <StatusCell status={item.status} />
      </span>
      <span className="truncate text-sm tabular-nums text-muted-foreground">
        Ventas {formatCents(item.salesAmountCents)} · Diferencia {formatCents(item.diffCents)}
      </span>
      <span className="truncate text-sm text-muted-foreground">
        {PASS_LABELS[item.pass]} · {item.score} de 100 · {days}
      </span>
      <span className="truncate text-sm text-muted-foreground">Referencia: {item.refBank ?? '—'}</span>
    </button>
  )
}

export function MatchesTable({ items, hasNextPage, isFetchingNextPage, onLoadMore, onOpen, selectedId }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const asCards = useTableAsCards()
  const wide = useMediaQuery('(min-width: 1280px)')
  const GRID = wide ? GRID_WIDE : GRID_MEDIUM
  const show = (id: string) => wide || !MEDIUM_HIDDEN.has(id)
  const table = useTable<typeof features, MatchListItem>({ features, columns, data: items, getRowId: (r) => r.id })
  const rows = table.getRowModel().rows

  // useVirtualizer devuelve funciones no memoizables (incompatibilidad conocida de TanStack Virtual con
  // React Compiler); el proyecto no usa el compilador y la tabla se re-renderiza con cada scroll.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => (asCards ? CARD_HEIGHT : ROW_HEIGHT),
    overscan: 8,
    initialRect: { width: 800, height: 480 },
  })
  const virtualRows = virtualizer.getVirtualItems()
  const lastIndex = virtualRows.length ? (virtualRows[virtualRows.length - 1]?.index ?? -1) : -1

  // Al cambiar entre tabla y tarjetas la altura de cada elemento cambia: hay que medir de nuevo.
  const { measure } = virtualizer
  useEffect(() => {
    measure()
  }, [asCards, measure])

  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && lastIndex >= rows.length - 5) onLoadMore()
  }, [hasNextPage, isFetchingNextPage, lastIndex, rows.length, onLoadMore])

  return (
    <div className="grid gap-2">
      <div ref={scrollRef} className="max-h-[60vh] overflow-auto rounded-lg border" tabIndex={0} aria-label="Lista de cruces">
        {asCards ? (
          <div role="list" aria-label="Cruces" className="relative" style={{ height: virtualizer.getTotalSize() }}>
            {virtualRows.map((vr) => {
              const row = rows[vr.index]
              if (!row) return null
              return (
                <div
                  key={row.id}
                  role="listitem"
                  className="absolute left-0 w-full p-1"
                  style={{ top: 0, height: CARD_HEIGHT, transform: `translateY(${vr.start}px)` }}
                >
                  <MatchCard item={row.original} selected={row.original.id === selectedId} onOpen={onOpen} />
                </div>
              )
            })}
          </div>
        ) : (
          <div role="table" aria-label="Cruces" aria-rowcount={rows.length + 1} className={wide ? 'min-w-[1000px]' : 'min-w-[700px]'}>
            <div role="rowgroup" className="sticky top-0 z-10 bg-muted">
              {table.getHeaderGroups().map((hg) => (
                <div key={hg.id} role="row" aria-rowindex={1} className={`${GRID} text-left text-xs font-medium text-muted-foreground`}>
                  {hg.headers.filter((h) => show(h.column.id)).map((h) => (
                    <div key={h.id} role="columnheader" className={cn('px-3 py-2', RIGHT.has(h.column.id) && 'text-right')}>
                      {flexRender(h.column.columnDef.header, h.getContext())}
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <div role="rowgroup" className="relative" style={{ height: virtualizer.getTotalSize() }}>
              {virtualRows.map((vr) => {
                const row = rows[vr.index]
                if (!row) return null
                const selected = row.original.id === selectedId
                return (
                  <div
                    key={row.id}
                    role="row"
                    aria-rowindex={vr.index + 2}
                    tabIndex={0}
                    data-testid="match-row"
                    data-selected={selected || undefined}
                    onClick={() => onOpen(row.original.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onOpen(row.original.id)
                      }
                    }}
                    className={cn(
                      GRID,
                      'absolute left-0 w-full cursor-pointer items-center border-t text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                      selected && 'bg-accent',
                    )}
                    style={{ top: 0, height: ROW_HEIGHT, transform: `translateY(${vr.start}px)` }}
                  >
                    {row.getAllCells().filter((cell) => show(cell.column.id)).map((cell) => (
                      <div key={cell.id} role="cell" className={cn('truncate px-3 tabular-nums', RIGHT.has(cell.column.id) && 'text-right')}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </div>
                    ))}
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span aria-live="polite">
          {rows.length} {rows.length === 1 ? 'cruce cargado' : 'cruces cargados'}
          {hasNextPage ? '' : ' (todos)'}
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

export { COLS }

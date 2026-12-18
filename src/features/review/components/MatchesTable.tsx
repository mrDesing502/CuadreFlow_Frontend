import { useEffect, useRef } from 'react'
import { createColumnHelper, flexRender, tableFeatures, useTable } from '@tanstack/react-table'
import { useVirtualizer } from '@tanstack/react-virtual'
import type { MatchListItem, MatchStatus } from '@/lib/api-types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { STATUS_LABELS } from './match-filters'
import { formatCents } from './format'

const ROW_HEIGHT = 44
const GRID = 'grid grid-cols-[110px_70px_70px_130px_130px_130px_80px_minmax(140px,1fr)]'
const COLS = 8

const features = tableFeatures({})
const col = createColumnHelper<typeof features, MatchListItem>()

const STATUS_VARIANT: Record<MatchStatus, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  auto: 'secondary',
  suggested: 'outline',
  confirmed: 'default',
  rejected: 'destructive',
}

const columns = [
  col.display({
    id: 'status',
    header: 'Estado',
    cell: ({ row }) => <Badge variant={STATUS_VARIANT[row.original.status]}>{STATUS_LABELS[row.original.status]}</Badge>,
  }),
  col.display({ id: 'pass', header: 'Pase', cell: ({ row }) => row.original.pass }),
  col.display({ id: 'score', header: 'Score', cell: ({ row }) => row.original.score }),
  col.display({ id: 'bank', header: 'Monto banco', cell: ({ row }) => formatCents(row.original.bankAmountCents) }),
  col.display({ id: 'sales', header: 'Monto ventas', cell: ({ row }) => formatCents(row.original.salesAmountCents) }),
  col.display({ id: 'diff', header: 'Diferencia', cell: ({ row }) => formatCents(row.original.diffCents) }),
  col.display({ id: 'days', header: 'Días', cell: ({ row }) => row.original.dayDiff }),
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

export function MatchesTable({ items, hasNextPage, isFetchingNextPage, onLoadMore, onOpen, selectedId }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const table = useTable<typeof features, MatchListItem>({ features, columns, data: items, getRowId: (r) => r.id })
  const rows = table.getRowModel().rows

  // useVirtualizer devuelve funciones no memoizables (incompatibilidad conocida de TanStack Virtual con
  // React Compiler); el proyecto no usa el compilador y la tabla se re-renderiza con cada scroll.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 8,
    initialRect: { width: 800, height: 480 },
  })
  const virtualRows = virtualizer.getVirtualItems()
  const lastIndex = virtualRows.length ? (virtualRows[virtualRows.length - 1]?.index ?? -1) : -1

  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && lastIndex >= rows.length - 5) onLoadMore()
  }, [hasNextPage, isFetchingNextPage, lastIndex, rows.length, onLoadMore])

  return (
    <div className="grid gap-2">
      <div ref={scrollRef} className="max-h-[60vh] overflow-auto rounded-lg border" tabIndex={0} aria-label="Lista de conciliaciones">
        <div role="table" aria-label="Conciliaciones" aria-rowcount={rows.length + 1} className="min-w-[860px]">
          <div role="rowgroup" className="sticky top-0 z-10 bg-muted">
            {table.getHeaderGroups().map((hg) => (
              <div key={hg.id} role="row" aria-rowindex={1} className={`${GRID} text-left text-xs font-medium text-muted-foreground`}>
                {hg.headers.map((h) => (
                  <div key={h.id} role="columnheader" className="px-3 py-2">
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
                  aria-selected={selected}
                  tabIndex={0}
                  data-testid="match-row"
                  onClick={() => onOpen(row.original.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      onOpen(row.original.id)
                    }
                  }}
                  className={`${GRID} absolute left-0 w-full cursor-pointer items-center border-t text-sm hover:bg-muted/50 focus-visible:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring ${selected ? 'bg-muted' : ''}`}
                  style={{ top: 0, height: ROW_HEIGHT, transform: `translateY(${vr.start}px)` }}
                >
                  {row.getAllCells().map((cell) => (
                    <div key={cell.id} role="cell" className="truncate px-3 tabular-nums">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </div>
                  ))}
                </div>
              )
            })}
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span aria-live="polite">
          {rows.length} {rows.length === 1 ? 'conciliación cargada' : 'conciliaciones cargadas'}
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

export { COLS }

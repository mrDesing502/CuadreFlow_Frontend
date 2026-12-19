import type { AlertSeverity, AlertType } from '@/lib/api-types'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import type { AlertFilters as Filters } from '../api'
import { ALERT_LABELS, SEVERITIES, SEVERITY_LABELS } from '../period-utils'
import { ALERT_TYPES } from './alert-filters'

const selectClass =
  'h-8 rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50'

interface Props {
  filters: Filters
  onChange: (next: Filters) => void
}

export function AlertFilters({ filters, onChange }: Props) {
  const patch = (changes: Partial<Filters>) => {
    const next = { ...filters, ...changes }
    for (const k of Object.keys(next) as (keyof Filters)[]) if (next[k] === undefined) delete next[k]
    onChange(next)
  }
  return (
    <form aria-label="Filtros de alertas" className="flex flex-wrap items-end gap-3" onSubmit={(e) => e.preventDefault()}>
      <div className="grid gap-1">
        <Label htmlFor="a-type">Tipo</Label>
        <select
          id="a-type"
          className={selectClass}
          value={filters.type ?? ''}
          onChange={(e) => patch({ type: (e.target.value || undefined) as AlertType | undefined })}
        >
          <option value="">Todos</option>
          {ALERT_TYPES.map((t) => (
            <option key={t} value={t}>
              {ALERT_LABELS[t]}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-1">
        <Label htmlFor="a-severity">Severidad</Label>
        <select
          id="a-severity"
          className={selectClass}
          value={filters.severity ?? ''}
          onChange={(e) => patch({ severity: (e.target.value || undefined) as AlertSeverity | undefined })}
        >
          <option value="">Todas</option>
          {SEVERITIES.map((s) => (
            <option key={s} value={s}>
              {SEVERITY_LABELS[s]}
            </option>
          ))}
        </select>
      </div>
      <Button type="button" variant="ghost" size="sm" onClick={() => onChange({})}>
        Limpiar
      </Button>
    </form>
  )
}

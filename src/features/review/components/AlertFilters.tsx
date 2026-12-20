import type { AlertSeverity, AlertType } from '@/lib/api-types'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import type { AlertFilters as Filters } from '../api'
import { ALERT_LABELS, SEVERITIES, SEVERITY_LABELS } from '../period-utils'
import { ALERT_TYPES } from './alert-filters'
import { NativeSelect } from '@/components/ui/native-select'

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
    <form aria-label="Filtros de alertas" className="grid grid-cols-2 items-end gap-3 sm:flex sm:flex-wrap" onSubmit={(e) => e.preventDefault()}>
      <div className="grid min-w-0 gap-1">
        <Label htmlFor="a-type">Tipo</Label>
        <NativeSelect
          id="a-type"
          value={filters.type ?? ''}
          onChange={(e) => patch({ type: (e.target.value || undefined) as AlertType | undefined })}
        >
          <option value="">Todos</option>
          {ALERT_TYPES.map((t) => (
            <option key={t} value={t}>
              {ALERT_LABELS[t]}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="grid min-w-0 gap-1">
        <Label htmlFor="a-severity">Severidad</Label>
        <NativeSelect
          id="a-severity"
          value={filters.severity ?? ''}
          onChange={(e) => patch({ severity: (e.target.value || undefined) as AlertSeverity | undefined })}
        >
          <option value="">Todas</option>
          {SEVERITIES.map((s) => (
            <option key={s} value={s}>
              {SEVERITY_LABELS[s]}
            </option>
          ))}
        </NativeSelect>
      </div>
      {Object.keys(filters).length > 0 && (
        <Button type="button" variant="ghost" className="col-span-2 sm:col-span-1" onClick={() => onChange({})}>
          Limpiar
        </Button>
      )}
    </form>
  )
}

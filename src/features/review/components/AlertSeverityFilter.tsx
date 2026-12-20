import type { AlertSeverity } from '@/lib/api-types'
import { cn } from 'cn'
import { ALERT_SEVERITY } from '@/components/status'
import { TONE_ICON, TONE_TEXT } from '@/components/tone-classes'
import { SEVERITIES, SEVERITY_LABELS } from '../period-utils'

const integer = new Intl.NumberFormat('es-GT')

interface Props {
  counts: Partial<Record<AlertSeverity, number>>
  active?: AlertSeverity
  onToggle: (severity: AlertSeverity | undefined) => void
}

/** Cifras por severidad que también filtran la lista (pulsar la activa quita el filtro). */
export function AlertSeverityFilter({ counts, active, onToggle }: Props) {
  return (
    <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4" aria-label="Alertas por severidad">
      {SEVERITIES.map((sev) => {
        const value = counts[sev] ?? 0
        const zero = value === 0
        const style = ALERT_SEVERITY[sev]
        const Icon = style.icon
        const selected = active === sev
        return (
          <li key={sev}>
            <button
              type="button"
              aria-pressed={selected}
              onClick={() => onToggle(selected ? undefined : sev)}
              className={cn(
                'grid min-h-11 w-full grid-cols-[auto_1fr] items-center gap-x-2 rounded-lg border px-3 py-2 text-left hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none',
                selected && 'border-2 border-primary bg-accent font-semibold',
              )}
            >
              <Icon aria-hidden="true" className={cn('size-5 shrink-0', zero ? 'text-muted-foreground' : TONE_ICON[style.tone])} />
              <span className="text-sm">{SEVERITY_LABELS[sev]}</span>
              <span
                className={cn(
                  'col-start-2 text-xl font-semibold tabular-nums',
                  zero ? 'text-muted-foreground' : TONE_TEXT[style.tone],
                )}
              >
                {integer.format(value)}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

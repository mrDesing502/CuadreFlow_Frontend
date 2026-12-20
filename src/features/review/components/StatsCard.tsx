import { Link } from 'react-router-dom'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ALERT_SEVERITY, MATCH_STATUS, type StatusStyle } from '@/components/status'
import type { AlertSeverity, MatchStatus, PeriodCounters } from '@/lib/api-types'
import { cn } from 'cn'
import { SEVERITIES, SEVERITY_LABELS } from '../period-utils'
import { TONE_ICON, TONE_TEXT } from '@/components/tone-classes'

const MATCH_LABELS: Record<MatchStatus, string> = {
  auto: 'Automáticos',
  suggested: 'Sugeridos',
  confirmed: 'Confirmados',
  rejected: 'Rechazados',
}
const integer = new Intl.NumberFormat('es-GT')

function Figure({ label, value, style }: { label: string; value: number; style: StatusStyle }) {
  const zero = value === 0
  const Icon = style.icon
  return (
    <>
      <Icon aria-hidden="true" className={cn('size-5 shrink-0', zero ? 'text-muted-foreground' : TONE_ICON[style.tone])} />
      <span className="text-sm">{label}</span>
      <span className={cn('col-start-2 text-xl font-semibold tabular-nums sm:col-start-auto', zero ? 'text-muted-foreground' : TONE_TEXT[style.tone])}>
        {integer.format(value)}
      </span>
    </>
  )
}

export function StatsCard({ counters, children }: { counters: PeriodCounters; children?: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Cifras del mes</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <h3 className="mb-2 text-sm font-medium text-muted-foreground">Cruces por estado</h3>
          <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {(Object.keys(MATCH_LABELS) as MatchStatus[]).map((s) => (
              <li key={s} className="grid min-h-11 grid-cols-[auto_1fr] items-center gap-x-2 rounded-lg border px-3 py-2 sm:grid-cols-[auto_1fr_auto]">
                <Figure label={MATCH_LABELS[s]} value={counters.matches[s] ?? 0} style={MATCH_STATUS[s]} />
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-2 text-sm font-medium text-muted-foreground">Gravedad de las alertas</h3>
          <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {SEVERITIES.map((sev: AlertSeverity) => (
              <li key={sev}>
                <Link
                  to={`/alertas?severity=${sev}`}
                  className="grid min-h-11 grid-cols-[auto_1fr] items-center gap-x-2 rounded-lg border px-3 py-2 sm:grid-cols-[auto_1fr_auto] hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <Figure label={SEVERITY_LABELS[sev]} value={counters.alertsBySeverity[sev] ?? 0} style={ALERT_SEVERITY[sev]} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
        {children}
      </CardContent>
    </Card>
  )
}

import { CircleCheck, CircleHelp, CircleX } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { PeriodCounters } from '@/lib/api-types'
import { formatCents } from './format'
import { reconciledRatio } from '../period-utils'

const percent = new Intl.NumberFormat('es-GT', { style: 'percent', maximumFractionDigits: 1 })
const integer = new Intl.NumberFormat('es-GT')

const plural = (n: number, one: string, many: string) => `${integer.format(n)} ${n === 1 ? one : many}`

export function ProgressCard({ counters }: { counters: PeriodCounters }) {
  const n = (s: keyof PeriodCounters['matches']) => counters.matches[s] ?? 0
  const ready = n('auto') + n('confirmed')
  const review = n('suggested')
  const rejected = n('rejected')
  const total = ready + review + rejected
  const ratio = reconciledRatio(counters.matches)
  const currencies = Object.entries(counters.reconciledCents).sort(([a], [b]) => a.localeCompare(b))
  const pct = (v: number) => (total === 0 ? 0 : (v / total) * 100)
  const label =
    total === 0
      ? 'Aún no hay cruces'
      : `${plural(ready, 'listo', 'listos')}, ${integer.format(review)} por revisar y ${plural(rejected, 'rechazado', 'rechazados')}, de ${plural(total, 'cruce', 'cruces')}`
  const legend = [
    { key: 'ready', icon: CircleCheck, color: 'text-success-solid', text: plural(ready, 'listo', 'listos') },
    { key: 'review', icon: CircleHelp, color: 'text-warning-solid', text: `${integer.format(review)} por revisar` },
    { key: 'rejected', icon: CircleX, color: 'text-neutral-solid', text: plural(rejected, 'rechazado', 'rechazados') },
  ]
  return (
    <Card>
      <CardHeader>
        <CardTitle>Avance del mes</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <p className="text-[32px] leading-[1.2] font-semibold tabular-nums">
            {ratio === null ? '—' : percent.format(ratio)}{' '}
            <span className="text-sm font-normal text-muted-foreground">conciliado</span>
          </p>
          <p className="text-sm text-muted-foreground">
            {total === 0 ? 'Sin cruces todavía' : `${integer.format(ready)} de ${plural(total, 'cruce listo', 'cruces listos')}`}
          </p>
        </div>
        <div role="img" aria-label={label} className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
          <div className="bg-success-solid" style={{ width: `${pct(ready)}%` }} />
          <div className="bg-warning-solid" style={{ width: `${pct(review)}%` }} />
          <div className="bg-neutral-solid" style={{ width: `${pct(rejected)}%` }} />
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {legend.map(({ key, icon: Icon, color, text }) => (
            <li key={key} className="flex items-center gap-1.5">
              <Icon aria-hidden="true" className={`size-4 shrink-0 ${color}`} />
              <span className="tabular-nums">{text}</span>
            </li>
          ))}
        </ul>
        <dl>
          <dt className="text-sm text-muted-foreground">Monto conciliado</dt>
          {currencies.length === 0 ? (
            <dd className="text-2xl font-semibold tabular-nums">{formatCents(0)}</dd>
          ) : (
            currencies.map(([cur, cents]) => (
              <dd key={cur} className="text-2xl font-semibold tabular-nums">
                {formatCents(cents ?? 0, cur)}
              </dd>
            ))
          )}
        </dl>
      </CardContent>
    </Card>
  )
}

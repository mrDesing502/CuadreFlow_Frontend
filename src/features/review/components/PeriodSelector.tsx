import { useEffect, useId } from 'react'
import type { Period } from '@/lib/api-types'
import { PERIOD_STATUS_LABELS, sortPeriods } from '../period-utils'
import { useReviewStore } from '../store'

const selectClass =
  'h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2 py-1 text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30'

interface Props {
  periods: Period[]
  className?: string
}

/** Selector de período; escribe en el store y preselecciona el más reciente si no hay uno válido. */
export function PeriodSelector({ periods, className }: Props) {
  const id = useId()
  const selectedId = useReviewStore((s) => s.selectedPeriodId)
  const setSelectedPeriodId = useReviewStore((s) => s.setSelectedPeriodId)
  const sorted = sortPeriods(periods)
  const valid = sorted.some((p) => p.id === selectedId)

  useEffect(() => {
    if (!valid && sorted[0]) setSelectedPeriodId(sorted[0].id)
  }, [valid, sorted, setSelectedPeriodId])

  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        Período
      </label>
      <select
        id={id}
        className={selectClass}
        value={valid ? (selectedId ?? '') : (sorted[0]?.id ?? '')}
        onChange={(e) => setSelectedPeriodId(e.target.value)}
      >
        {sorted.map((p) => (
          <option key={p.id} value={p.id}>
            {p.key} · {PERIOD_STATUS_LABELS[p.status] ?? p.status}
          </option>
        ))}
      </select>
    </div>
  )
}

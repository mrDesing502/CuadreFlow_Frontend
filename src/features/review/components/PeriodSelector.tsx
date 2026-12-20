import { useEffect, useId } from 'react'
import type { Period } from '@/lib/api-types'
import { formatPeriodKey, PERIOD_STATUS_LABELS, sortPeriods } from '../period-utils'
import { useReviewStore } from '../store'
import { NativeSelect } from '@/components/ui/native-select'

interface Props {
  periods: Period[]
  className?: string
}

/** Selector de mes; escribe en el store y preselecciona el más reciente si no hay uno válido. */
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
        Mes
      </label>
      <NativeSelect
        id={id}
        value={valid ? (selectedId ?? '') : (sorted[0]?.id ?? '')}
        onChange={(e) => setSelectedPeriodId(e.target.value)}
      >
        {sorted.map((p) => (
          <option key={p.id} value={p.id}>
            {formatPeriodKey(p.key)} · {PERIOD_STATUS_LABELS[p.status] ?? p.status}
          </option>
        ))}
      </NativeSelect>
    </div>
  )
}

import { Link } from 'react-router-dom'
import { TriangleAlert } from 'lucide-react'
import type { PeriodDetail } from '@/lib/api-types'
import { useMe } from '@/features/auth/hooks'
import { failedImports, getNextStep, needsRun } from '../next-step'
import { Breakdown } from './Breakdown'
import { NextStepCard } from './NextStepCard'
import { ProgressCard } from './ProgressCard'
import { RunReconciliationButton } from './RunReconciliationButton'
import { StatsCard } from './StatsCard'

/** Contenido de Inicio para un mes ya cargado. */
export function PeriodOverview({ period }: { period: PeriodDetail }) {
  const me = useMe()
  const step = getNextStep(period, me.data?.role)
  const rerun = !needsRun(period.counters) && period.status === 'open'
  const failed = failedImports(period.counters)
  return (
    <div className="space-y-6">
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <ProgressCard counters={period.counters} />
        <NextStepCard period={period} step={step} needsRun={needsRun(period.counters)} />
      </div>
      {failed > 0 && step.id !== 'fix' && (
        <p className="flex items-start gap-2 text-sm">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-danger-solid" />
          <span>
            {failed === 1 ? '1 archivo no se pudo leer.' : `${failed} archivos no se pudieron leer.`}{' '}
            <Link to="/cargar" className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-2 hover:underline">
              Ir a subir archivos
            </Link>
          </span>
        </p>
      )}
      <StatsCard counters={period.counters}>{rerun && <RunReconciliationButton periodId={period.id} />}</StatsCard>
      <Breakdown counters={period.counters} />
    </div>
  )
}

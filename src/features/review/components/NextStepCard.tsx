import { Link } from 'react-router-dom'
import { CircleCheck, CircleHelp, Info, LoaderCircle, OctagonAlert, TriangleAlert, type LucideIcon } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import type { StatusTone } from '@/components/status'
import type { PeriodDetail } from '@/lib/api-types'
import { cn } from 'cn'
import type { NextStep } from '../next-step'
import { RunReconciliationButton } from './RunReconciliationButton'
import { TONE_BOX, TONE_ICON } from '@/components/tone-classes'

const TONE_ICONS: Record<StatusTone, LucideIcon> = {
  success: CircleCheck,
  warning: CircleHelp,
  attention: TriangleAlert,
  danger: OctagonAlert,
  info: Info,
  neutral: Info,
}

// Pasos que no son «la» acción principal: el enlace se muestra como botón secundario.
const SECONDARY = new Set(['closed', 'done', 'closing', 'running', 'processing'])

interface Props {
  period: PeriodDetail
  step: NextStep
  /** true si falta conciliar o está desactualizado (no cambia mientras corre). */
  needsRun: boolean
}

export function NextStepCard({ period, step, needsRun }: Props) {
  const Icon = step.id === 'running' || step.id === 'processing' || step.id === 'closing' ? LoaderCircle : TONE_ICONS[step.tone]
  const spin = Icon === LoaderCircle
  return (
    <section
      aria-labelledby="next-step-heading"
      className={cn('flex flex-col gap-4 rounded-xl border p-4 md:p-6', TONE_BOX[step.tone])}
    >
      <p className="text-sm font-medium">Tu siguiente paso</p>
      <div className="flex items-start gap-3">
        <Icon aria-hidden="true" className={cn('mt-0.5 size-6 shrink-0', TONE_ICON[step.tone], spin && 'motion-safe:animate-spin')} />
        <div className="space-y-1">
          <h2 id="next-step-heading" aria-live="polite" className="font-heading text-lg leading-tight font-semibold">
            {step.title}
          </h2>
          <p className="max-w-[70ch] text-sm">{step.description}</p>
        </div>
      </div>
      {/* Misma posición en el árbol en «run» y «running»: así el botón no se desmonta al conciliar. */}
      {needsRun && (step.id === 'run' || step.id === 'running') ? (
        <RunReconciliationButton periodId={period.id} />
      ) : step.action ? (
        <Link
          to={step.action.to}
          className={cn(
            buttonVariants({ variant: SECONDARY.has(step.id) ? 'outline' : 'default' }),
            'w-fit',
            SECONDARY.has(step.id) && 'bg-card',
          )}
        >
          {step.action.label}
        </Link>
      ) : null}
    </section>
  )
}

import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

const STEPS = ['Qué archivo es', 'Súbelo', 'Revisa e importa'] as const

/** Indicador de los tres pasos: el estado nunca va solo en color (número, check y texto oculto). */
export function UploadSteps({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol aria-label="Pasos" className="grid grid-cols-3 gap-2">
      {STEPS.map((label, i) => {
        const n = i + 1
        const done = n < current
        const active = n === current
        return (
          <li
            key={label}
            aria-current={active ? 'step' : undefined}
            className="flex min-w-0 flex-col items-center gap-1.5 text-center sm:flex-row sm:text-left"
          >
            <span
              aria-hidden="true"
              className={cn(
                'flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-semibold',
                done && 'border-success-solid bg-success text-success-foreground',
                active && 'border-primary bg-primary text-primary-foreground',
                !done && !active && 'border-border bg-card text-muted-foreground',
              )}
            >
              {done ? <Check className="size-4" /> : n}
            </span>
            <span
              className={cn(
                'min-w-0 text-sm leading-snug break-words',
                active ? 'font-semibold text-foreground' : 'text-muted-foreground',
              )}
            >
              {label}
              {done && <span className="sr-only"> terminado</span>}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

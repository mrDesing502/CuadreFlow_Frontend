import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from 'cn'
import type { StatusTone } from '@/components/status'

const TONE_CLASS: Record<StatusTone, string> = {
  success: 'bg-success text-success-foreground',
  warning: 'bg-warning text-warning-foreground',
  attention: 'bg-attention text-attention-foreground',
  danger: 'bg-danger text-danger-foreground',
  info: 'bg-info text-info-foreground',
  neutral: 'bg-neutral text-neutral-foreground',
}

interface Props {
  tone: StatusTone
  icon: LucideIcon
  children: ReactNode
  className?: string
}

/** Etiqueta de estado: color + icono + texto (nunca solo color). */
export function StatusBadge({ tone, icon: Icon, children, className }: Props) {
  return (
    <span
      data-slot="status-badge"
      data-tone={tone}
      className={cn(
        'inline-flex min-h-6 w-fit items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] leading-snug font-medium whitespace-nowrap',
        TONE_CLASS[tone],
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3.5 shrink-0" />
      {children}
    </span>
  )
}

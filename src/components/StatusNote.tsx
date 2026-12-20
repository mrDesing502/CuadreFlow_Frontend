import type { ReactNode } from 'react'
import { cn } from 'cn'
import type { StatusStyle } from '@/components/status'
import { TONE_BOX, TONE_ICON } from '@/components/tone-classes'

/** Aviso «cómo va» al principio de una pantalla: color + icono + frase y, si hace falta, una acción. */
export function StatusNote({ style, title, children, action }: { style: StatusStyle; title: string; children?: ReactNode; action?: ReactNode }) {
  const Icon = style.icon
  return (
    <div className={cn('flex flex-wrap items-center gap-3 rounded-xl border p-4', TONE_BOX[style.tone])}>
      <Icon aria-hidden="true" className={cn('size-6 shrink-0', TONE_ICON[style.tone])} />
      <div className="min-w-0 flex-1 basis-56">
        <p className="font-semibold">{title}</p>
        {children && <p className="max-w-[70ch] text-sm">{children}</p>}
      </div>
      {action}
    </div>
  )
}

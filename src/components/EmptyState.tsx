import type { ReactNode } from 'react'
import { Inbox, type LucideIcon } from 'lucide-react'

interface Props {
  /** Frase corta que explica por qué está vacío. */
  title: string
  icon?: LucideIcon
  children?: ReactNode
  /** Botón o enlace con el siguiente paso. */
  action?: ReactNode
}

/** Estado vacío de DESIGN.md: icono, una frase y el siguiente paso. */
export function EmptyState({ title, icon: Icon = Inbox, children, action }: Props) {
  return (
    <div className="grid justify-items-center gap-2 rounded-xl border border-dashed bg-card p-8 text-center">
      <Icon aria-hidden="true" className="size-8 text-muted-foreground" />
      <p className="font-medium">{title}</p>
      {children && <p className="max-w-[70ch] text-sm text-muted-foreground">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

import { cn } from '@/lib/utils'

interface LogoProps {
  /** `light` para fondo claro; `dark` para el menú oscuro. */
  variant?: 'light' | 'dark'
  className?: string
}

/** Baldosa con dos barras iguales desplazadas en sentidos opuestos (dos movimientos que cuadran) y el nombre. */
export function Logo({ variant = 'light', className }: LogoProps) {
  const dark = variant === 'dark'
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2.5', className)}>
      <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false" className="size-8 shrink-0">
        <rect width="32" height="32" rx="8" className={dark ? 'fill-sidebar-primary-foreground' : 'fill-primary'} />
        <rect x="5" y="9" width="16" height="5" rx="2.5" className={dark ? 'fill-sidebar-primary' : 'fill-primary-foreground'} />
        <rect x="11" y="18" width="16" height="5" rx="2.5" className={dark ? 'fill-sidebar-primary' : 'fill-primary-foreground'} />
      </svg>
      <span
        className={cn(
          'truncate text-lg font-semibold leading-tight',
          dark ? 'text-sidebar-primary-foreground' : 'text-foreground',
        )}
      >
        CuadreFlow
      </span>
    </span>
  )
}

import { BellIcon, CalendarIcon, GitCompareIcon, UnlinkIcon, LayoutDashboardIcon, SettingsIcon, UploadIcon, type LucideIcon } from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Inicio', icon: LayoutDashboardIcon },
  { to: '/cargar', label: 'Subir archivos', icon: UploadIcon },
  { to: '/conciliaciones', label: 'Revisar cruces', icon: GitCompareIcon },
  { to: '/alertas', label: 'Alertas', icon: BellIcon },
  { to: '/pendientes', label: 'Sin pareja', icon: UnlinkIcon },
  { to: '/periodos', label: 'Meses', icon: CalendarIcon },
  { to: '/ajustes', label: 'Ajustes', icon: SettingsIcon },
]

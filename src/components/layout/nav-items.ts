import { BellIcon, CalendarIcon, GitCompareIcon, ListChecksIcon, LayoutDashboardIcon, SettingsIcon, UploadIcon, type LucideIcon } from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Tablero', icon: LayoutDashboardIcon },
  { to: '/cargar', label: 'Cargar', icon: UploadIcon },
  { to: '/conciliaciones', label: 'Conciliaciones', icon: GitCompareIcon },
  { to: '/alertas', label: 'Alertas', icon: BellIcon },
  { to: '/pendientes', label: 'Pendientes', icon: ListChecksIcon },
  { to: '/periodos', label: 'Períodos', icon: CalendarIcon },
  { to: '/ajustes', label: 'Ajustes', icon: SettingsIcon },
]

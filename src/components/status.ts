import {
  CircleAlert,
  CircleCheck,
  CircleHelp,
  CircleX,
  Clock,
  Info,
  LoaderCircle,
  Lock,
  LockOpen,
  OctagonAlert,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react'
import type { AlertSeverity, ImportStatus, MatchStatus, PeriodStatus } from '@/lib/api-types'

export type StatusTone = 'success' | 'warning' | 'attention' | 'danger' | 'info' | 'neutral'

export interface StatusStyle {
  tone: StatusTone
  icon: LucideIcon
}

// Tabla «Qué color e icono lleva cada dato» de DESIGN.md.
export const MATCH_STATUS: Record<MatchStatus, StatusStyle> = {
  auto: { tone: 'success', icon: CircleCheck },
  confirmed: { tone: 'success', icon: CircleCheck },
  suggested: { tone: 'warning', icon: CircleHelp },
  rejected: { tone: 'neutral', icon: CircleX },
}

export const ALERT_SEVERITY: Record<AlertSeverity, StatusStyle> = {
  critical: { tone: 'danger', icon: OctagonAlert },
  high: { tone: 'attention', icon: TriangleAlert },
  medium: { tone: 'warning', icon: CircleAlert },
  low: { tone: 'neutral', icon: Info },
}

export const IMPORT_STATUS: Record<ImportStatus, StatusStyle> = {
  queued: { tone: 'neutral', icon: Clock },
  processing: { tone: 'info', icon: LoaderCircle },
  done: { tone: 'success', icon: CircleCheck },
  failed: { tone: 'danger', icon: CircleX },
}

export const PERIOD_STATUS: Record<PeriodStatus, StatusStyle> = {
  open: { tone: 'info', icon: LockOpen },
  closing: { tone: 'warning', icon: LoaderCircle },
  purging: { tone: 'warning', icon: LoaderCircle },
  closed: { tone: 'neutral', icon: Lock },
}

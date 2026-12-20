import type { AlertSeverity, ImportSource, ImportStatus, PeriodCounters, PeriodDetail, Role } from '@/lib/api-types'
import { canEdit } from '@/features/auth/permissions'
import { ALERT_SEVERITY, type StatusTone } from '@/components/status'
import { SEVERITIES } from './period-utils'

export type NextStepId =
  | 'closed'
  | 'closing'
  | 'running'
  | 'upload'
  | 'fix'
  | 'missing'
  | 'processing'
  | 'run'
  | 'review'
  | 'alerts'
  | 'close'
  | 'done'

export interface NextStep {
  id: NextStepId
  tone: StatusTone
  title: string
  description: string
  /** null: sin enlace ('run' lo resuelve la UI con RunReconciliationButton). */
  action: { label: string; to: string } | null
}

const SOURCES: ImportSource[] = ['bank', 'sales']
const SOURCE_NAMES: Record<string, string> = { bank: 'banco', sales: 'ventas' }
const sourceName = (s: ImportSource) => SOURCE_NAMES[s] ?? s

const count = (c: PeriodCounters, s: ImportSource, st: ImportStatus) => c.imports[s]?.[st] ?? 0
const sourceTotal = (c: PeriodCounters, s: ImportSource) =>
  (['queued', 'processing', 'done', 'failed'] as const).reduce((n, st) => n + count(c, s, st), 0)
const inFlight = (c: PeriodCounters, s: ImportSource) => count(c, s, 'queued') + count(c, s, 'processing')

export function needsRun(counters: PeriodCounters): boolean {
  const r = counters.reconciliation
  return !r || !r.activeRunId || r.stale
}

export function failedImports(counters: PeriodCounters): number {
  return Object.values(counters.imports).reduce(
    (n, byStatus) => n + (byStatus?.failed ?? 0),
    0,
  )
}

export function isWorking(period: PeriodDetail): boolean {
  if (period.status === 'closing' || period.status === 'purging') return true
  const c = period.counters
  if (c.reconciliation?.runInProgress) return true
  return Object.keys(c.imports).some((s) => inFlight(c, s as ImportSource) > 0)
}

export function getNextStep(period: PeriodDetail, role: Role | undefined): NextStep {
  const c = period.counters
  const owner = canEdit(role)

  if (period.status === 'closed') {
    return {
      id: 'closed',
      tone: 'neutral',
      title: 'Este mes está cerrado',
      description: 'Ya no se puede cambiar nada. Puedes consultar los datos o elegir otro mes.',
      action: { label: 'Ver meses', to: '/periodos' },
    }
  }
  if (period.status === 'closing' || period.status === 'purging') {
    return {
      id: 'closing',
      tone: 'info',
      title: 'Estamos cerrando el mes',
      description: 'Esto toma un momento. La pantalla se actualiza sola.',
      action: null,
    }
  }
  if (c.reconciliation?.runInProgress) {
    return {
      id: 'running',
      tone: 'info',
      title: 'Estamos conciliando el mes',
      description: 'Esto toma un momento. La pantalla se actualiza sola.',
      action: null,
    }
  }

  const present = SOURCES.filter((s) => sourceTotal(c, s) > 0)
  const anyImport = Object.keys(c.imports).some((s) => sourceTotal(c, s as ImportSource) > 0)
  if (!anyImport) {
    return {
      id: 'upload',
      tone: 'info',
      title: 'Sube los archivos del mes',
      description: 'Necesitas el archivo del banco y el de ventas para empezar a cruzarlos.',
      action: { label: 'Subir archivos', to: '/cargar' },
    }
  }

  const failedSrc = SOURCES.find(
    (s) => count(c, s, 'failed') > 0 && count(c, s, 'done') === 0 && inFlight(c, s) === 0,
  )
  if (failedSrc) {
    return {
      id: 'fix',
      tone: 'danger',
      title: `No pudimos leer el archivo de ${sourceName(failedSrc)}`,
      description: 'Revisa que sea el archivo correcto y vuelve a subirlo.',
      action: { label: 'Subir de nuevo', to: '/cargar' },
    }
  }

  const missing = SOURCES.find((s) => count(c, s, 'done') === 0 && inFlight(c, s) === 0)
  if (missing) {
    const label = missing === 'bank' ? 'Subir archivo de banco' : 'Subir archivo de ventas'
    return {
      id: 'missing',
      tone: 'warning',
      title: `Falta el archivo de ${sourceName(missing)}`,
      description: 'Sin los dos archivos no podemos cruzar los datos del mes.',
      action: { label, to: '/cargar' },
    }
  }

  if (SOURCES.some((s) => inFlight(c, s) > 0) || present.length === 0) {
    return {
      id: 'processing',
      tone: 'info',
      title: 'Estamos leyendo tus archivos',
      description: 'Esto toma un momento. La pantalla se actualiza sola.',
      action: null,
    }
  }

  if (needsRun(c)) {
    const first = !c.reconciliation?.activeRunId
    return {
      id: 'run',
      tone: 'info',
      title: first ? 'Ya puedes conciliar el mes' : 'Hay que volver a conciliar',
      description: first
        ? 'Tus archivos están listos. Compararemos el banco con las ventas para ver qué cuadra.'
        : 'Hay cambios desde la última vez. Vuelve a conciliar para actualizar el resultado.',
      action: null,
    }
  }

  const suggested = c.matches.suggested ?? 0
  if (suggested > 0 && owner) {
    return {
      id: 'review',
      tone: 'warning',
      title: suggested === 1 ? 'Hay 1 cruce por revisar' : `Hay ${suggested} cruces por revisar`,
      description: 'Son cruces dudosos: confirma los correctos y rechaza los que no.',
      action: { label: 'Revisar cruces', to: '/conciliaciones?status=suggested' },
    }
  }

  const openAlerts = Object.values(c.alertsBySeverity).reduce((n, v) => n + (v ?? 0), 0)
  if (openAlerts > 0) {
    const top: AlertSeverity = SEVERITIES.find((s) => (c.alertsBySeverity[s] ?? 0) > 0) ?? 'low'
    return {
      id: 'alerts',
      tone: ALERT_SEVERITY[top].tone,
      title: openAlerts === 1 ? 'Hay 1 alerta abierta' : `Hay ${openAlerts} alertas abiertas`,
      description: 'Revísalas antes de cerrar el mes.',
      action: { label: 'Ver alertas', to: '/alertas' },
    }
  }

  if (owner) {
    return {
      id: 'close',
      tone: 'success',
      title: 'Todo está en orden',
      description: 'No queda nada por revisar. Ya puedes cerrar el mes.',
      action: { label: 'Cerrar el mes', to: '/periodos' },
    }
  }

  if (suggested > 0) {
    return {
      id: 'done',
      tone: 'warning',
      title: suggested === 1 ? 'Queda 1 cruce por revisar' : `Quedan ${suggested} cruces por revisar`,
      description: 'Lo confirma el propietario del negocio. Tú puedes consultarlos.',
      action: { label: 'Ver cruces', to: '/conciliaciones?status=suggested' },
    }
  }
  return {
    id: 'done',
    tone: 'success',
    title: 'Todo listo',
    description: 'No queda nada por revisar. El propietario puede cerrar el mes.',
    action: null,
  }
}

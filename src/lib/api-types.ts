// Contrato del backend CuadreFlow (/api/v1). Fuente de verdad de los tipos de la API.

export type Role = 'owner' | 'reviewer'

export interface User {
  id: string
  businessId: string
  email: string
  name: string
  role: Role
}

export interface LoginInput {
  email: string
  password: string
}

export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'PAYLOAD_TOO_LARGE'
  | 'FILE_TOO_LARGE'
  | 'UNSUPPORTED_FILE'
  | 'DUPLICATE_FILE'
  | 'PERIOD_CLOSED'
  | 'INVALID_STATE'
  | 'GONE'
  | 'TEMPLATE_MISMATCH'
  | 'RATE_LIMITED'
  | 'SERVICE_UNAVAILABLE'
  | 'NOT_READY'
  | 'INTERNAL_ERROR'

export interface ApiErrorDetail {
  path?: string
  message: string
}

export interface ApiErrorBody {
  error: {
    code: ApiErrorCode
    message: string
    details?: ApiErrorDetail[]
    requestId?: string
  }
}

export interface Envelope<T> {
  data: T
}

export interface Page<T> {
  items: T[]
  nextCursor: string | null
}

export interface PageParams {
  limit?: number
  cursor?: string
}

// ---- Plantillas ----
export type ImportSource = 'bank' | 'sales'
export type FileType = 'csv' | 'xlsx'

// El contrato no detalla los campos de plantilla; se tipan los conocidos y se permite el resto.
export interface Template {
  id: string
  source: ImportSource
  fileType: FileType
  name?: string
  version?: number
  [key: string]: unknown
}

export interface TemplateListParams {
  source?: ImportSource
  fileType?: FileType
}

// ---- Importaciones ----
export interface ImportPreview {
  fileType: FileType
  headers: string[]
  sampleRows: unknown[]
  detectedTemplateId: string | null
  templateId: string | null
  mappingIssues: unknown[]
  suggestedDateFormat: string | null
}

export interface CreateImportInput {
  file: File
  source: ImportSource
  templateId: string
  periodId?: string
  periodKey?: string // YYYY-MM
}

export interface CreateImportResult {
  importId: string
  jobId: string
}

export interface Import {
  id: string
  [key: string]: unknown
}

// ---- Jobs ----
export type JobState = 'waiting' | 'active' | 'completed' | 'failed' | 'delayed'

export interface Job {
  id: string
  queue: string
  state: JobState
  progress: number | Record<string, unknown> | null
  resourceId: string | null
  runId?: string | null
  failedReason: string | null
  attemptsMade: number
  finishedAt: string | null
}

// ---- Conciliaciones ----
export interface Reconciliation {
  id: string
  periodId: string
  activeRunId: string | null
  stale: boolean
  staleReason: string | null
  activeRun: Record<string, unknown> | null
  latestRun: Record<string, unknown> | null
  runTtlDays: number
}

export interface CreateReconciliationInput {
  periodId: string
  bankImportIds?: string[]
  salesImportIds?: string[]
}

export interface CreateReconciliationResult {
  reconciliationId: string
  runId: string
  jobId: string
}

// ---- Matches ----
export type MatchStatus = 'auto' | 'suggested' | 'confirmed' | 'rejected'
export type MatchPass = 'manual' | 'P1' | 'P2' | 'P3a' | 'P3b' | 'P4' | 'P5'

export interface MatchListParams extends PageParams {
  status?: MatchStatus
  pass?: MatchPass
  minScore?: number
  maxScore?: number
  sort?: 'score' | '-score'
}

export interface MatchListItem {
  id: string
  status: MatchStatus
  pass: MatchPass
  score: number
  version: number
  [key: string]: unknown
}

export interface CreateManualMatchInput {
  bankTxIds: string[] // 1-5
  salesTxIds: string[] // 1-5
  note?: string
}

export interface CreateManualMatchResult extends MatchListItem {
  aliasLearned?: boolean
}

export interface Transaction {
  id: string
  [key: string]: unknown
}

export interface BreakdownComponent {
  weight: number
  s: number
  points: number
}

export interface MatchBreakdown {
  amount: BreakdownComponent
  date: BreakdownComponent
  reference: BreakdownComponent
  commission: BreakdownComponent & { detail?: unknown }
  adjustments: { points: number; reason: string }[]
}

export interface MatchDetail extends MatchListItem {
  bank: Transaction[]
  sales: Transaction[]
  breakdown: MatchBreakdown
}

export type MatchAction =
  | { action: 'confirm'; version: number }
  | { action: 'reject'; version: number; reason?: string }
  | { action: 'rematch'; version: number; bankTxIds: string[]; salesTxIds: string[] }

// ---- Períodos ----
export type PeriodStatus = 'open' | 'closing' | 'closed' | 'purging'

export type AlertType =
  | 'pago_no_reportado'
  | 'venta_sin_cobro'
  | 'monto_alterado'
  | 'fecha_fuera_de_rango'
  | 'duplicado'
  | 'pendiente_acreditacion'

export type AlertSeverity = 'low' | 'medium' | 'high' | 'critical'

export interface Period {
  id: string
  key: string // YYYY-MM
  status: PeriodStatus
  version: number
  [key: string]: unknown
}

// Contadores por tipo de alerta (único dato de alertas disponible hoy).
export interface PeriodDetail extends Period {
  counters?: Partial<Record<AlertType, number>> & Record<string, unknown>
}

export interface PeriodListParams extends PageParams {
  status?: PeriodStatus
}

export interface ClosePeriodResult {
  period: Period
  jobId: string
}

export interface ReopenPeriodInput {
  version: number
  reason: string // 10-500
}

// ---- Ajustes ----
export interface Settings {
  matching: Record<string, unknown>
  retention: { months: number } // 1-120
  version: number
}

export type UpdateSettingsInput = Settings

// ---- Alias ----
export interface Alias {
  id: string
  bankRef: string
  salesRef: string
  [key: string]: unknown
}

export interface AliasListParams extends PageParams {
  q?: string
}

export interface CreateAliasInput {
  bankRef: string
  salesRef: string
}

// ---- Exportaciones ----
export type ExportFormat = 'xlsx' | 'pdf'

export interface CreateExportResult {
  exportId: string
  jobId: string
}

export interface ExportRecord {
  id: string
  [key: string]: unknown
}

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
export const SOURCES = ['bank', 'sales'] as const
export type ImportSource = (typeof SOURCES)[number]
export const FILE_TYPES = ['csv', 'xlsx'] as const
export type FileType = (typeof FILE_TYPES)[number]
export const SIGN_MODES = ['signed', 'debitCredit', 'typeColumn'] as const
export type SignMode = (typeof SIGN_MODES)[number]
export const DATE_FORMATS = ['dd/MM/yyyy', 'MM/dd/yyyy', 'yyyy-MM-dd'] as const
export type DateFormat = (typeof DATE_FORMATS)[number]
export const CURRENCIES = ['GTQ', 'USD'] as const
export type Currency = (typeof CURRENCIES)[number]
export const COLUMN_KEYS = [
  'date',
  'amount',
  'debit',
  'credit',
  'type',
  'reference',
  'description',
  'currency',
  'counterparty',
] as const
export type ColumnKey = (typeof COLUMN_KEYS)[number]
export const DECIMAL_SEPS = ['.', ','] as const
export const THOUSANDS_SEPS = [',', '.', ' ', ''] as const
export const DELIMITERS = [',', ';', '\t', '|'] as const
export const ENCODINGS = ['utf8', 'latin1'] as const

/** Nombre de encabezado o índice (0-based, 0-49) de columna. */
export type ColumnRef = string | number

/** `date` siempre; el resto según `parse.signMode` (ver checkTemplateRules del backend). */
export type TemplateColumns = { date: ColumnRef } & Partial<Record<Exclude<ColumnKey, 'date'>, ColumnRef>>

export interface TemplateParse {
  dateFormat: DateFormat
  decimalSep: (typeof DECIMAL_SEPS)[number]
  thousandsSep: (typeof THOUSANDS_SEPS)[number]
  signMode: SignMode
  /** Solo CSV; sin valor = autodetectar. */
  delimiter?: (typeof DELIMITERS)[number]
  /** Solo CSV; sin valor = autodetectar. */
  encoding?: (typeof ENCODINGS)[number]
}

/** Respuesta de GET /templates y POST /templates (toPublicTemplate). `columns`/`parse` pueden traer claves nulas/ausentes. */
export interface Template {
  id: string
  scope: 'system' | 'business'
  name: string
  source: ImportSource
  bankCode: string | null
  fileType: FileType
  /** Solo xlsx: nombre o índice de hoja; null = primera. */
  sheet: string | number | null
  headerRow: number
  hasFingerprint: boolean
  columns: TemplateColumns
  parse: TemplateParse
  defaultCurrency: Currency
  version: number
  createdAt: string
  updatedAt: string
}

/** Cuerpo de POST /templates (createTemplateBody). Solo owner. */
export interface TemplateInput {
  name: string // 1-80
  source: ImportSource
  bankCode?: string // /^[A-Z0-9_]{1,20}$/
  fileType: FileType
  sheet?: string | number // solo xlsx
  headerRow: number // 0-50
  columns: TemplateColumns
  parse: TemplateParse
  defaultCurrency?: Currency // por defecto GTQ
  /** Encabezados reales de la vista previa: el servidor calcula la huella de autodetección. */
  headers?: string[]
}

export interface TemplateListParams {
  source?: ImportSource
  fileType?: FileType
}

// ---- Importaciones ----
/** POST /imports/preview. Las celdas ya vienen como texto (fechas xlsx en ISO). */
export interface ImportPreview {
  fileType: FileType
  headers: string[]
  /** Hasta 20 filas, tras la fila de encabezado de la plantilla elegida (o la primera). */
  sampleRows: string[][]
  /** Solo si no se envió templateId; id de la plantilla detectada por huella. */
  detectedTemplateId: string | null
  /** Plantilla aplicada (la indicada o la detectada). */
  templateId: string | null
  mappingIssues: ApiErrorDetail[]
  suggestedDateFormat: DateFormat | null
}

export interface CreateImportInput {
  file: File
  source: ImportSource
  templateId: string
  periodId?: string
  periodKey?: string // YYYY-MM; exactamente uno de periodId/periodKey
}

export interface CreateImportResult {
  importId: string
  jobId: string
}

export type ImportStatus = 'queued' | 'processing' | 'done' | 'failed'

export interface ImportStats {
  rows: number
  inserted: number
  dupInFile: number
  dupCrossImport: number
  outOfPeriod: number
  rejected: number
}

export interface ImportRowError {
  row: number
  code: string
  message: string
}

/** GET /imports/:id (toPublicImport). */
export interface Import {
  id: string
  periodId: string
  kind: 'file' | 'carryover'
  source: ImportSource
  templateId: string | null
  fileName: string | null
  fileType: FileType | null
  sizeBytes: number | null
  status: ImportStatus
  jobId: string | null
  stats: ImportStats
  /** Máximo 50 errores de muestra. */
  errors: ImportRowError[]
  /** Días desde 1970-01-01. */
  dateRange: { minDay: number; maxDay: number } | null
  currencies: string[]
  failedReason: string | null
  durationMs: number | null
  createdAt: string
  finishedAt: string | null
}

// ---- Jobs ----
export type JobState = 'waiting' | 'active' | 'completed' | 'failed' | 'delayed'

/** Progreso de los jobs observados en el backend (normalize/match/export/close); `processed`/`total` pueden ser null. */
export interface JobProgress {
  phase?: string
  processed?: number | null
  total?: number | null
  [key: string]: unknown
}

export interface Job {
  id: string
  queue: string
  state: JobState
  progress: JobProgress | null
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

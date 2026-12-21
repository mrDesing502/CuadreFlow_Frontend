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
  /** Subida directa no disponible (backend con disco): usar el multipart. */
  | 'DIRECT_UPLOAD_DISABLED'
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

/** POST /imports/direct/token (solo owner). Exactamente uno de periodId/periodKey. */
export interface DirectUploadTokenBody {
  source: ImportSource
  templateId: string
  periodId?: string
  periodKey?: string
  fileName: string
  contentType: string
  size: number
}

export interface DirectUploadToken {
  pathname: string
  /** URL firmada de Blob: el archivo se envía con PUT y exactamente estas cabeceras. */
  uploadUrl: string
  method: 'PUT'
  headers: Record<string, string>
  validUntil: number
}

/** POST /imports/direct: registra lo subido; responde como POST /imports. */
export interface RegisterDirectImportBody {
  source: ImportSource
  templateId: string
  periodId?: string
  periodKey?: string
  fileName: string
  pathname: string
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

export type MatchKind = '1:1' | '1:N' | 'N:1'

/** toListItem del backend. Montos en centavos; `dayDiff` = peor desfase banco - venta (días). */
export interface MatchListItem {
  id: string
  kind: MatchKind
  pass: MatchPass
  status: MatchStatus
  score: number // 0-100
  bankTxIds: string[]
  salesTxIds: string[]
  bankAmountCents: number
  salesAmountCents: number
  /** banco - esperado. */
  diffCents: number
  dayDiff: number
  refBank: string | null
  refSales: string | null
  version: number
}

export interface CreateManualMatchInput {
  bankTxIds: string[] // 1-5
  salesTxIds: string[] // 1-5
  note?: string
}

export interface CreateManualMatchResult extends MatchListItem {
  reviewedAt: string | null
  aliasLearned?: boolean
}

export type Channel = 'cash' | 'card' | 'transfer' | 'check' | 'unknown'

/** toPublicTx del backend (sin hashes ni contraparte). `day` = días desde 1970-01-01. */
export interface PublicTransaction {
  id: string
  source: ImportSource
  rowNo: number
  day: number
  amountCents: number
  currency: string
  refRaw: string | null
  description: string | null
  channel: Channel | null
  processor: string | null
}

export interface BreakdownComponent {
  weight: number
  /** Similitud 0-1. */
  s: number
  points: number
  detail?: string
}

export interface AutoMatchBreakdown {
  amount: BreakdownComponent
  date: BreakdownComponent
  reference: BreakdownComponent
  commission: BreakdownComponent
  adjustments: { points: number; reason: string }[]
}

/** Matches manuales (pass 'manual'): el breakdown no trae componentes. */
export interface ManualMatchBreakdown {
  manual: true
  note?: string
  replaces?: string
}

export type MatchBreakdown = AutoMatchBreakdown | ManualMatchBreakdown

export function isManualBreakdown(b: MatchBreakdown): b is ManualMatchBreakdown {
  return 'manual' in b
}

/** GET /matches/:id. */
export interface MatchDetail extends MatchListItem {
  reconciliationId: string
  expectedCents: number
  currency: string
  interchangeable: boolean
  alternatives: number
  reviewedAt: string | null
  breakdown: MatchBreakdown
  bank: PublicTransaction[]
  sales: PublicTransaction[]
}

/** Respuesta de PATCH /matches/:id (view): lista + reviewedAt; rematch añade `replacedMatchId`. */
export interface PatchMatchResult extends MatchListItem {
  reviewedAt: string | null
  aliasLearned?: boolean
  replacedMatchId?: string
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

/** Elemento de GET /reconciliations/:id/alerts (solo abiertas; orden: severidad desc). */
export interface AlertListItem {
  id: string
  type: AlertType
  severity: AlertSeverity
  amountCents: number
  currency: string
  /** Días desde 1970-01-01 (UTC). */
  day: number
  reason: { code: string; message: string }
  carried: boolean
  matchId: string | null
  transactions: PublicTransaction[]
}

export interface AlertListParams extends PageParams {
  type?: AlertType
  severity?: AlertSeverity
}

/** GET /reconciliations/:id/transactions: transacciones libres (en ningún match activo). */
export interface FreeTransactionsParams extends PageParams {
  source: ImportSource
  q?: string
}

export interface PeriodCarry {
  importIds: string[]
  count: number
  toPeriodId?: string
  fromPeriodId?: string
}

/** toPublicPeriod del backend. */
export interface Period {
  id: string
  key: string // YYYY-MM
  startsAt: string
  endsAt: string
  status: PeriodStatus
  version: number
  closedAt?: string
  reopenedAt?: string
  reopenReason?: string | null
  carryover?: PeriodCarry
  carriedIn?: PeriodCarry
}

export type RunStatus = 'queued' | 'running' | 'done' | 'failed' | 'canceled' | (string & {})

/** periodCounters del backend: solo aparecen los tipos/estados con al menos un registro. */
export interface PeriodCounters {
  /** Por origen y estado de import: `imports.bank.done`. */
  imports: Partial<Record<ImportSource, Partial<Record<ImportStatus, number>>>>
  reconciliation: {
    id: string
    activeRunId: string | null
    activeRunStatus: RunStatus | null
    runInProgress: boolean
    stale: boolean
    staleReason: string | null
  } | null
  /** Alertas abiertas de la corrida activa. */
  alerts: Partial<Record<AlertType, number>>
  /** Alertas abiertas por severidad (solo las que tienen al menos una). */
  alertsBySeverity: Partial<Record<AlertSeverity, number>>
  matches: Partial<Record<MatchStatus, number>>
  /** Centavos conciliados por moneda (`GTQ`, `USD`); `{}` si no hay. */
  reconciledCents: Partial<Record<string, number>>
}

/** GET /periods/:id. */
export interface PeriodDetail extends Period {
  counters: PeriodCounters
}

export interface PeriodListParams extends PageParams {
  status?: PeriodStatus
}

export interface ClosePeriodResult {
  period: Period
  jobId: string
}

/** POST /periods/:id/close (202, solo owner): body `{version}` (entero >= 1). El período queda `closing` hasta que el job `close-<id>-v<version>` termine. */
export interface ClosePeriodInput {
  version: number
}

/** POST /periods/:id/reopen (200, solo owner): responde el Period reabierto (sin envoltorio). */
export interface ReopenPeriodInput {
  version: number // entero >= 0
  reason: string // 10-500 tras trim
}

// ---- Exportaciones ----
export type ExportFormat = 'xlsx' | 'pdf'

export interface CreateExportResult {
  exportId: string
  jobId: string
}

export type ExportStatus = 'queued' | 'processing' | 'done' | 'failed' | 'expired'
export const EXPORT_FORMATS: ExportFormat[] = ['xlsx', 'pdf']

/** POST /reconciliations/:id/exports (202, cualquier rol): body `{format}` estricto. */
export interface CreateExportInput {
  format: ExportFormat
}

/** toPublicExport del backend (GET /exports/:id). `sizeBytes`/`expiresAt` solo cuando está `done`. */
export interface ExportRecord {
  id: string
  status: ExportStatus
  format: ExportFormat
  sizeBytes?: number
  expiresAt?: string
  reconciliationId: string
  createdAt: string
}

// ---- Ajustes del negocio (GET/PUT /settings) ----
export type CardType = 'debit' | 'credit'

export interface FeeRule {
  cardType: CardType
  /** 1 = contado; 3, 6, … = cuotas. */
  installments: number
  /** Fracción (0.035 = 3.5 %). */
  pct: number
  fixedCents: number
}

export interface Withholding {
  name: string
  /** `gross`: sobre la venta; `sale_vat`: sobre el IVA incluido en la venta. */
  base: 'gross' | 'sale_vat'
  rate: number
  enabled: boolean
}

export interface ProcessorSettings {
  code: string // /^[A-Z0-9_]{2,20}$/
  aliases: string[]
  settlement: { mode: 'daily_batch' | 'per_transaction'; daysMin: number; daysMax: number }
  fees: FeeRule[]
  defaultFee: { pct: number; fixedCents: number }
  vatOnFee: { enabled: boolean; rate: number }
  withholdings: Withholding[]
  rounding: 'per_transaction'
}

export interface CommissionSettings {
  processors: ProcessorSettings[]
  feeInferenceRange: { minPct: number; maxPct: number }
}

/** Parámetros del motor (EngineSettings del backend); en PUT se envía completo. */
export interface EngineSettings {
  weights: { amount: number; date: number; reference: number; commission: number }
  thresholds: { auto: number; suggested: number; ambiguityGap: number }
  tolerance: { absCents: number; pct: number; capCents: number; perItemCents: number }
  window: {
    lagMin: number
    lagMaxDays: number
    fuzzyExtraDays: number
    strongNumDays: number
    strongNumMinDigits: number
    /** Días desde 1970-01-01. */
    holidays: number[]
  }
  fuzzy: {
    commonTokenRatio: number
    commonTokenMinCount: number
    rareTokenMaxDf: number
    minTextSimilarity: number
    affinity: number
    contradiction: number
    genericTokens: string[]
  }
  subsetSum: {
    maxItems: number
    maxCandidates: number
    daysBefore: number
    daysAfter: number
    nodeBudget: number
    globalNodeBudget: number
    wallClockMs: number
  }
  cashRuns: { enabled: boolean; maxGap: number }
  severity: { mediumFromCents: number; highFromCents: number; criticalFromCents: number }
  nonBankChannels: string[]
  commissions: CommissionSettings
}

export interface BusinessSettings {
  matching: EngineSettings
  retention: { months: number }
  version: number
}

/** Cuerpo de PUT /settings (estricto y completo). Solo owner; 409 si `version` no coincide. */
export type UpdateSettingsInput = BusinessSettings

// ---- Alias ----
export interface Alias {
  id: string
  bankRef: string
  salesRef: string
  hits: number
  rejects: number
  usable: boolean
  source: 'learned' | 'manual'
  lastUsedAt: string | null
}

/** Cuerpo de POST /aliases (1-120 caracteres cada uno, con trim). */
export interface CreateAliasInput {
  bankRef: string
  salesRef: string
}

/** Cuerpo de PATCH /templates/:id: campos de TemplateInput opcionales + `version` (y al menos otro campo). */
export type UpdateTemplateInput = Partial<TemplateInput> & { version: number }

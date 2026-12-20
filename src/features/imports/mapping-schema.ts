import { z } from 'zod'
import {
  COLUMN_KEYS,
  CURRENCIES,
  DATE_FORMATS,
  DECIMAL_SEPS,
  DELIMITERS,
  ENCODINGS,
  FILE_TYPES,
  SIGN_MODES,
  SOURCES,
  THOUSANDS_SEPS,
  type ColumnKey,
  type ColumnRef,
  type Template,
  type TemplateColumns,
  type TemplateInput,
  type UpdateTemplateInput,
} from '@/lib/api-types'

/** Espejo de `templates.schemas.ts` del backend (mismas regex y límites). */
export const COLUMN_NAME_RE = /^[\p{L}\p{N} ._()#/°-]+$/u
export const TEMPLATE_NAME_RE = /^[\p{L}\p{N} ._()#/&,—–-]+$/u
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

export function isValidColumnName(v: string): boolean {
  const t = v.trim()
  return t.length >= 1 && t.length <= 64 && COLUMN_NAME_RE.test(t) && !FORBIDDEN_KEYS.has(t)
}

/** Etiquetas en español de cada columna del mapeo. */
export const COLUMN_LABELS: Record<ColumnKey, string> = {
  date: 'Fecha',
  amount: 'Monto',
  debit: 'Débito',
  credit: 'Crédito',
  type: 'Tipo de movimiento',
  reference: 'Referencia',
  description: 'Descripción',
  currency: 'Moneda',
  counterparty: 'Quién paga o recibe',
}

/**
 * En pantalla se cuenta desde 1; la API cuenta desde 0. Toda la conversión vive en este archivo.
 * Texto de 1 a 50 = número de columna u hoja (API 0-49); «0» no es un número válido.
 */
const isOneBasedText = (v: string) => /^\d{1,2}$/.test(v) && Number(v) >= 1 && Number(v) <= 50
const isZeroIndexText = (v: string) => /^\d{1,2}$/.test(v) && Number(v) === 0

/** Cómo se muestra una referencia guardada: número = índice + 1; texto, tal cual. */
const refToText = (ref: ColumnRef): string => (typeof ref === 'number' ? String(ref + 1) : String(ref))

const columnValue = z.string()
const optionalEnum = <T extends readonly [string, ...string[]]>(values: T) => z.union([z.enum(values), z.literal('')])

export const mappingSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Indica un nombre.')
      .max(80, 'Máximo 80 caracteres.')
      .regex(TEMPLATE_NAME_RE, 'Nombre no permitido: usa letras, números y . _ ( ) # / & , -'),
    source: z.enum(SOURCES),
    fileType: z.enum(FILE_TYPES),
    /** Solo xlsx; vacío = primera hoja. Número de hoja contando desde 1 (en la API, desde 0). */
    sheet: z.string().trim().max(31, 'Máximo 31 caracteres.'),
    headerRow: z
      .number({ error: 'Indica un número.' })
      .int('Debe ser un entero.')
      .min(1, 'Indica la fila donde están los títulos (1 o más).')
      .max(51, 'Máximo 51.'),
    columns: z.object({
      date: columnValue.min(1, 'La columna de fecha es obligatoria.'),
      amount: columnValue,
      debit: columnValue,
      credit: columnValue,
      type: columnValue,
      reference: columnValue,
      description: columnValue,
      currency: columnValue,
      counterparty: columnValue,
    }),
    parse: z.object({
      dateFormat: z.enum(DATE_FORMATS, { error: 'Elige un formato de fecha.' }),
      decimalSep: z.enum(DECIMAL_SEPS),
      thousandsSep: z.enum(THOUSANDS_SEPS),
      signMode: z.enum(SIGN_MODES),
      /** Solo csv; vacío = autodetectar. */
      delimiter: optionalEnum(DELIMITERS),
      encoding: optionalEnum(ENCODINGS),
    }),
    defaultCurrency: z.enum(CURRENCIES),
  })
  .superRefine((t, ctx) => {
    const need: ColumnKey[] =
      t.parse.signMode === 'debitCredit'
        ? ['debit', 'credit']
        : t.parse.signMode === 'typeColumn'
          ? ['amount', 'type']
          : ['amount']
    const why =
      t.parse.signMode === 'debitCredit'
        ? 'Con débito/crédito en columnas separadas'
        : t.parse.signMode === 'typeColumn'
          ? 'Con columna de tipo'
          : 'Con monto con signo'
    for (const k of need) {
      if (t.columns[k] === '') {
        ctx.addIssue({
          code: 'custom',
          path: ['columns', k],
          message: `${why}, la columna «${COLUMN_LABELS[k]}» es obligatoria.`,
        })
      }
    }
    if (t.parse.decimalSep === t.parse.thousandsSep) {
      ctx.addIssue({
        code: 'custom',
        path: ['parse', 'thousandsSep'],
        message: 'Debe ser distinto del separador decimal.',
      })
    }
    if (t.fileType === 'xlsx' && isZeroIndexText(t.sheet.trim())) {
      ctx.addIssue({
        code: 'custom',
        path: ['sheet'],
        message: 'La primera hoja es la 1; el 0 no existe. Escribe un número del 1 al 50 o el nombre de la hoja.',
      })
    }
    if (t.fileType === 'csv' && t.sheet !== '') {
      ctx.addIssue({ code: 'custom', path: ['sheet'], message: 'La hoja solo aplica a archivos de Excel.' })
    }
    if (t.fileType === 'xlsx' && t.parse.delimiter !== '') {
      ctx.addIssue({ code: 'custom', path: ['parse', 'delimiter'], message: 'Esta opción solo aplica a archivos CSV.' })
    }
    if (t.fileType === 'xlsx' && t.parse.encoding !== '') {
      ctx.addIssue({ code: 'custom', path: ['parse', 'encoding'], message: 'Esta opción solo aplica a archivos CSV.' })
    }
  })

export type MappingValues = z.infer<typeof mappingSchema>

export const DEFAULT_MAPPING_PARSE: MappingValues['parse'] = {
  dateFormat: 'dd/MM/yyyy',
  decimalSep: '.',
  thousandsSep: ',',
  signMode: 'signed',
  delimiter: '',
  encoding: '',
}

/**
 * Referencia de columna para la API: el nombre del encabezado si es válido y único; si no,
 * su índice (0-49). Devuelve `undefined` si no se puede referenciar.
 */
function toColumnRef(header: string, headers: string[]): ColumnRef | undefined {
  const idx = headers.indexOf(header)
  const unique = idx >= 0 && headers.indexOf(header, idx + 1) === -1
  if (unique && isValidColumnName(header)) return header.trim()
  if (idx >= 0 && idx <= 49) return idx
  return isValidColumnName(header) ? header.trim() : undefined
}

/** Arma el cuerpo de POST /templates omitiendo columnas sin asignar y opciones vacías. */
export function toTemplateInput(values: MappingValues, headers: string[]): TemplateInput {
  const columns: Partial<Record<ColumnKey, ColumnRef>> = {}
  for (const key of COLUMN_KEYS) {
    const v = values.columns[key]
    if (v === '') continue
    const ref = toColumnRef(v, headers)
    if (ref !== undefined) columns[key] = ref
  }

  const parse: TemplateInput['parse'] = {
    dateFormat: values.parse.dateFormat,
    decimalSep: values.parse.decimalSep,
    thousandsSep: values.parse.thousandsSep,
    signMode: values.parse.signMode,
  }
  if (values.fileType === 'csv') {
    if (values.parse.delimiter !== '') parse.delimiter = values.parse.delimiter
    if (values.parse.encoding !== '') parse.encoding = values.parse.encoding
  }

  const input: TemplateInput = {
    name: values.name.trim(),
    source: values.source,
    fileType: values.fileType,
    headerRow: values.headerRow - 1,
    columns: columns as TemplateColumns,
    parse,
    defaultCurrency: values.defaultCurrency,
    headers: headers.slice(0, 50).map((h) => h.slice(0, 128)),
  }
  if (values.fileType === 'xlsx' && values.sheet !== '') {
    const sheet = values.sheet.trim()
    input.sheet = isOneBasedText(sheet) ? Number(sheet) - 1 : sheet
  }
  return input
}

/** Valores iniciales del formulario al editar una plantilla (nulos = vacío). */
export function templateToValues(t: Template): MappingValues {
  const columns = { date: '', amount: '', debit: '', credit: '', type: '', reference: '', description: '', currency: '', counterparty: '' }
  for (const key of COLUMN_KEYS) {
    const ref = t.columns?.[key]
    if (ref !== undefined && ref !== null) columns[key] = refToText(ref)
  }
  return {
    name: t.name,
    source: t.source,
    fileType: t.fileType,
    sheet: t.sheet === null || t.sheet === undefined ? '' : refToText(t.sheet),
    headerRow: t.headerRow + 1,
    columns,
    parse: {
      dateFormat: t.parse?.dateFormat ?? DEFAULT_MAPPING_PARSE.dateFormat,
      decimalSep: t.parse?.decimalSep ?? DEFAULT_MAPPING_PARSE.decimalSep,
      thousandsSep: t.parse?.thousandsSep ?? DEFAULT_MAPPING_PARSE.thousandsSep,
      signMode: t.parse?.signMode ?? DEFAULT_MAPPING_PARSE.signMode,
      delimiter: t.parse?.delimiter ?? '',
      encoding: t.parse?.encoding ?? '',
    },
    defaultCurrency: t.defaultCurrency,
  }
}

/** Referencia de columna escrita como texto; un valor sin cambios conserva la original (y su tipo). */
function textToColumnRef(text: string, original: ColumnRef | undefined | null): ColumnRef | undefined {
  const v = text.trim()
  if (v === '') return undefined
  if (original !== undefined && original !== null && refToText(original) === v) return original
  return isOneBasedText(v) ? Number(v) - 1 : v
}

/** Errores (en español) de las columnas escritas como texto al editar; clave = columna. */
export function columnTextIssues(values: MappingValues, original: Template): Partial<Record<ColumnKey, string>> {
  const out: Partial<Record<ColumnKey, string>> = {}
  for (const key of COLUMN_KEYS) {
    const v = values.columns[key].trim()
    if (v === '' || isOneBasedText(v)) continue
    const orig = original.columns?.[key]
    if (orig !== undefined && orig !== null && refToText(orig) === v) continue
    if (isZeroIndexText(v)) {
      out[key] = 'La primera columna es la 1; el 0 no existe. Escribe un número del 1 al 50 o el título de la columna.'
    } else if (!isValidColumnName(v)) {
      out[key] = 'Título no válido: usa letras, números y . _ ( ) # / ° - (máx. 64), o un número de columna del 1 al 50.'
    }
  }
  return out
}

/**
 * Cuerpo de PATCH /templates/:id. El servidor mezcla en superficie: `columns` y `parse` se mandan
 * completos; no se manda `headers` (recalcularía la huella) ni `bankCode`; `defaultCurrency` siempre.
 */
export function toTemplateUpdate(values: MappingValues, original: Template): UpdateTemplateInput {
  const columns: Partial<Record<ColumnKey, ColumnRef>> = {}
  for (const key of COLUMN_KEYS) {
    const ref = textToColumnRef(values.columns[key], original.columns?.[key])
    if (ref !== undefined) columns[key] = ref
  }
  const parse: TemplateInput['parse'] = {
    dateFormat: values.parse.dateFormat,
    decimalSep: values.parse.decimalSep,
    thousandsSep: values.parse.thousandsSep,
    signMode: values.parse.signMode,
  }
  if (original.fileType === 'csv') {
    if (values.parse.delimiter !== '') parse.delimiter = values.parse.delimiter
    if (values.parse.encoding !== '') parse.encoding = values.parse.encoding
  }
  const update: UpdateTemplateInput = {
    version: original.version,
    name: values.name.trim(),
    headerRow: values.headerRow - 1,
    columns: columns as TemplateColumns,
    parse,
    defaultCurrency: values.defaultCurrency,
  }
  if (original.fileType === 'xlsx') {
    const sheet = values.sheet.trim()
    if (sheet !== '') {
      update.sheet =
        original.sheet !== null && original.sheet !== undefined && refToText(original.sheet) === sheet
          ? original.sheet
          : isOneBasedText(sheet)
            ? Number(sheet) - 1
            : sheet
    } else if (original.sheet !== null && original.sheet !== undefined) {
      // El servidor no permite borrar la hoja omitiéndola: 0 = primera hoja.
      update.sheet = 0
    }
  }
  return update
}

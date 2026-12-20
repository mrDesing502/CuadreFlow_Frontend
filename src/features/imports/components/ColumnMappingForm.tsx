import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { CircleAlert, TriangleAlert } from 'lucide-react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch, type FieldPath, type UseFormRegisterReturn } from 'react-hook-form'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ApiError } from '@/lib/api'
import {
  COLUMN_KEYS,
  CURRENCIES,
  DATE_FORMATS,
  DECIMAL_SEPS,
  DELIMITERS,
  ENCODINGS,
  SIGN_MODES,
  THOUSANDS_SEPS,
  type ApiErrorDetail,
  type ColumnKey,
  type FileType,
  type ImportSource,
  type Template,
} from '@/lib/api-types'
import { cn } from '@/lib/utils'
import { canEdit } from '@/features/auth/permissions'
import { useMe } from '@/features/auth/hooks'
import { useCreateTemplate, useUpdateTemplate } from '../api'
import {
  COLUMN_LABELS,
  DEFAULT_MAPPING_PARSE,
  columnTextIssues,
  mappingSchema,
  templateToValues,
  toTemplateInput,
  toTemplateUpdate,
  type MappingValues,
} from '../mapping-schema'
import { NativeSelect } from '@/components/ui/native-select'

export interface ColumnMappingFormProps {
  source: ImportSource
  fileType: FileType
  headers: string[]
  sampleRows: string[][]
  mappingIssues?: { path?: string; message: string }[]
  onSaved: (t: Template) => void
  onCancel?: () => void
  /** Si se pasa, el formulario edita esa plantilla (sin archivo: columnas como texto). */
  template?: Template
  /** Edición: el servidor rechazó la versión por desactualizada. */
  onStale?: (err: ApiError) => void
}

const SIGN_LABELS: Record<(typeof SIGN_MODES)[number], string> = {
  signed: 'Una columna: positivo entra, negativo sale',
  debitCredit: 'Dos columnas: una para lo que sale y otra para lo que entra',
  typeColumn: 'Una columna de monto y otra que dice si entra o sale',
}
const SIGN_HINTS: Record<(typeof SIGN_MODES)[number], string> = {
  signed: 'Ejemplo: 150.00 es una entrada y -150.00 es una salida.',
  debitCredit: 'Débito es lo que sale de la cuenta y crédito es lo que entra. Cada fila usa solo una de las dos.',
  typeColumn: 'La columna de tipo debe traer palabras como Cargo, Retiro o D (sale) y Abono, Depósito o C (entra).',
}
const DATE_LABELS: Record<(typeof DATE_FORMATS)[number], string> = {
  'dd/MM/yyyy': 'Día/mes/año (25/12/2026)',
  'MM/dd/yyyy': 'Mes/día/año (12/25/2026)',
  'yyyy-MM-dd': 'Año-mes-día (2026-12-25)',
}
const DECIMAL_LABELS: Record<string, string> = { '.': 'Punto (12.50)', ',': 'Coma (12,50)' }
const THOUSANDS_LABELS: Record<string, string> = { ',': 'Coma (1,234)', '.': 'Punto (1.234)', ' ': 'Espacio (1 234)', '': 'Ninguno (1234)' }
const DELIMITER_LABELS: Record<string, string> = { ',': 'Coma (,)', ';': 'Punto y coma (;)', '\t': 'Tabulador', '|': 'Barra (|)' }
const ENCODING_LABELS: Record<string, string> = { utf8: 'UTF-8 (lo más común)', latin1: 'Latin-1 (archivos antiguos)' }

const COLUMN_HINTS: Record<ColumnKey, string> = {
  date: 'Cuándo ocurrió el movimiento.',
  amount: 'Cuánto dinero, en una sola columna.',
  debit: 'Lo que sale de la cuenta.',
  credit: 'Lo que entra a la cuenta.',
  type: 'Dice si el movimiento entra o sale (por ejemplo D o C, Cargo o Abono).',
  reference: 'Número de boleta, cheque o autorización, si lo hay.',
  description: 'El texto que explica el movimiento.',
  currency: 'Solo si el archivo indica la moneda en cada fila.',
  counterparty: 'El nombre de quien paga o recibe, si aparece.',
}

/** Nombre en español de un dato, para avisos del servidor que traen la ruta técnica. */
function fieldLabel(path: string): string {
  const [root, sub] = path.split('.')
  if (root === 'columns' && sub && sub in COLUMN_LABELS) return COLUMN_LABELS[sub as ColumnKey]
  const map: Record<string, string> = {
    name: 'Nombre de la plantilla',
    headerRow: 'Fila de los títulos',
    sheet: 'Hoja',
    defaultCurrency: 'Moneda',
    'parse.dateFormat': 'Formato de fecha',
    'parse.signMode': 'Cómo viene el monto',
    'parse.decimalSep': 'Separador de centavos',
    'parse.thousandsSep': 'Separador de miles',
    'parse.delimiter': 'Cómo se separan las columnas',
    'parse.encoding': 'Codificación del texto',
  }
  return map[path] ?? map[root ?? ''] ?? path
}

function requiredColumns(signMode: MappingValues['parse']['signMode']): ColumnKey[] {
  const need: ColumnKey[] =
    signMode === 'debitCredit' ? ['debit', 'credit'] : signMode === 'typeColumn' ? ['amount', 'type'] : ['amount']
  return ['date', ...need]
}

function Field({
  id,
  label,
  error,
  hint,
  example,
  children,
}: {
  id: string
  label: ReactNode
  error?: string
  hint?: string
  example?: string
  children: ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="break-words text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {example && (
        <p id={`${id}-example`} className="break-words text-sm text-muted-foreground">
          {example}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="flex items-start gap-1.5 break-words text-sm text-destructive">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  )
}

const describedBy = (id: string, o: { error?: string; hint?: string | boolean; example?: string }) =>
  [o.hint ? `${id}-hint` : null, o.example ? `${id}-example` : null, o.error ? `${id}-error` : null]
    .filter(Boolean)
    .join(' ') || undefined

export function ColumnMappingForm({
  source,
  fileType,
  headers,
  sampleRows,
  mappingIssues,
  onSaved,
  onCancel,
  template,
  onStale,
}: ColumnMappingFormProps) {
  const uid = useId()
  const me = useMe()
  const mayEdit = canEdit(me.data?.role)
  const showReadOnlyNotice = !me.isPending && !mayEdit
  const createMut = useCreateTemplate()
  const updateMut = useUpdateTemplate()
  const create = template ? updateMut : createMut
  const isEdit = !!template

  const form = useForm<MappingValues>({
    resolver: zodResolver(mappingSchema),
    shouldFocusError: false,
    defaultValues: template ? templateToValues(template) : {
      name: '',
      source,
      fileType,
      sheet: '',
      headerRow: 1,
      columns: {
        date: '', amount: '', debit: '', credit: '', type: '', reference: '', description: '', currency: '', counterparty: '',
      },
      parse: { ...DEFAULT_MAPPING_PARSE },
      defaultCurrency: 'GTQ',
    },
  })
  const { register, handleSubmit, control, setError, formState } = form
  const { errors } = formState

  const signMode = useWatch({ control, name: 'parse.signMode' })
  const columnValues = useWatch({ control, name: 'columns' })
  const required = requiredColumns(signMode)
  const formRef = useRef<HTMLFormElement>(null)
  const [focusTick, setFocusTick] = useState(0)
  const [advOpen, setAdvOpen] = useState(false)
  const advancedHasError = Boolean(
    errors.sheet ||
      errors.headerRow ||
      errors.parse?.decimalSep ||
      errors.parse?.thousandsSep ||
      errors.parse?.delimiter ||
      errors.parse?.encoding,
  )
  const advancedOpen = advOpen || advancedHasError

  // Al fallar el envío, el foco va al primer campo con error (con las opciones avanzadas ya abiertas).
  useEffect(() => {
    if (focusTick === 0) return
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [focusTick])

  const apiErr = create.error
  const formError =
    apiErr && !(apiErr instanceof ApiError && apiErr.code === 'VALIDATION_ERROR' && mappedAll(apiErr.details))
      ? apiErr
      : null

  const onSubmit = handleSubmit(async (values) => {
    create.reset()
    try {
      let saved: Template
      if (template) {
        const issues = columnTextIssues(values, template)
        const keys = Object.keys(issues) as ColumnKey[]
        if (keys.length > 0) {
          for (const k of keys) setError(`columns.${k}`, { type: 'validate', message: issues[k] })
          setFocusTick((n) => n + 1)
          return
        }
        saved = await updateMut.mutateAsync({ id: template.id, input: toTemplateUpdate(values, template) })
      } else {
        saved = await createMut.mutateAsync(toTemplateInput(values, headers))
      }
      onSaved(saved)
    } catch (e) {
      if (e instanceof ApiError && e.code === 'CONFLICT' && e.details.some((d) => d.path === 'version')) {
        onStale?.(e)
        return
      }
      if (e instanceof ApiError && e.code === 'VALIDATION_ERROR') {
        for (const d of e.details) {
          if (d.path && isKnownPath(d.path)) {
            setError(d.path as FieldPath<MappingValues>, { type: 'server', message: d.message })
          }
        }
        setFocusTick((n) => n + 1)
      }
    }
  }, () => setFocusTick((n) => n + 1))

  const id = (s: string) => `${uid}-${s}`
  const nameId = id('name')
  const err = {
    name: errors.name?.message,
    headerRow: errors.headerRow?.message,
    sheet: errors.sheet?.message,
  }

  const sampleFor = (key: ColumnKey): string | undefined => {
    const v = columnValues?.[key]
    if (!v) return undefined
    const idx = headers.indexOf(v)
    const cell = idx >= 0 ? sampleRows[0]?.[idx] : undefined
    return cell ? `Ejemplo: ${cell}` : undefined
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="flex flex-col gap-5" aria-label={isEdit ? 'Editar plantilla' : 'Columnas de la plantilla'}>
      {mappingIssues && mappingIssues.length > 0 && (
        <Alert>
          <TriangleAlert aria-hidden="true" />
          <AlertTitle>El archivo no coincide con la plantilla</AlertTitle>
          <AlertDescription>
            <ul className="list-disc pl-4">
              {mappingIssues.map((m, i) => (
                <li key={i}>
                  {m.path ? `${fieldLabel(m.path)}: ` : ''}
                  {m.message}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      {showReadOnlyNotice && (
        <Alert id={`${uid}-readonly`}>
          <AlertTitle>Solo lectura</AlertTitle>
          <AlertDescription>{isEdit ? 'Solo el propietario puede editar plantillas de columnas.' : 'Solo el propietario puede crear plantillas de columnas.'}</AlertDescription>
        </Alert>
      )}

      {formError && (
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>No se pudo guardar la plantilla</AlertTitle>
          <AlertDescription>{formError.message}</AlertDescription>
        </Alert>
      )}

      <Field id={nameId} label="Nombre de la plantilla" error={err.name} hint="Con este nombre la reconocerás al subir archivos.">
        <Input
          id={nameId}
          autoComplete="off"
          aria-invalid={!!err.name}
          aria-required="true"
          aria-describedby={describedBy(nameId, { error: err.name, hint: true })}
          {...register('name')}
        />
      </Field>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-base font-semibold">Columnas</legend>
        <p className="max-w-[70ch] text-sm text-muted-foreground">
          {isEdit
            ? 'En cada dato escribe el título de la columna tal como está en el archivo, o su número (1 = primera). Los marcados con * son obligatorios.'
            : 'Elige la columna del archivo donde está cada dato. Los marcados con * son obligatorios.'}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {COLUMN_KEYS.map((key) => {
            const fid = id(`col-${key}`)
            const e = errors.columns?.[key]?.message
            const example = sampleFor(key)
            const hint = COLUMN_HINTS[key]
            const isReq = required.includes(key)
            const dby = describedBy(fid, { error: e, hint, example })
            return (
              <Field key={key} id={fid} label={
                <>
                  {COLUMN_LABELS[key]}
                  {isReq && <span aria-hidden="true"> *</span>}
                </>
              } error={e} hint={hint} example={example}>
                {isEdit ? (
                  <Input
                    id={fid}
                    autoComplete="off"
                    aria-invalid={!!e}
                    aria-required={isReq}
                    aria-describedby={dby}
                    {...register(`columns.${key}`)}
                  />
                ) : (
                  <NativeSelect
                    id={fid}
                    aria-invalid={!!e}
                    aria-required={isReq}
                    aria-describedby={dby}
                    {...register(`columns.${key}`)}
                  >
                    <option value="">{isReq ? 'Elige una columna' : 'No está en mi archivo'}</option>
                    {headers.map((h, i) =>
                      h.trim() === '' ? null : (
                        <option key={`${i}-${h}`} value={h}>
                          {h}
                        </option>
                      ),
                    )}
                  </NativeSelect>
                )}
              </Field>
            )
          })}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-base font-semibold">Cómo vienen los datos</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField id={id('dateFormat')} label="Formato de fecha" error={errors.parse?.dateFormat?.message}
            hint="Cómo está escrita la fecha en tu archivo."
            reg={register('parse.dateFormat')} options={DATE_FORMATS.map((v) => [v, DATE_LABELS[v]])} />
          <SelectField id={id('signMode')} label="Cómo viene el monto" error={errors.parse?.signMode?.message}
            hint={SIGN_HINTS[signMode]}
            reg={register('parse.signMode')} options={SIGN_MODES.map((v) => [v, SIGN_LABELS[v]])} />
          <SelectField id={id('currency')} label="Moneda si el archivo no la indica" error={errors.defaultCurrency?.message}
            hint="Se usa cuando una fila no trae su propia moneda."
            reg={register('defaultCurrency')} options={CURRENCIES.map((v) => [v, v])} />
        </div>
      </fieldset>

      <details
        className="rounded-xl border bg-card p-4"
        open={advancedOpen}
        onToggle={(e) => {
          const el = e.currentTarget
          if (!el.open && advancedHasError) el.open = true
          else setAdvOpen(el.open)
        }}
      >
        <summary className="flex min-h-11 cursor-pointer items-center text-base font-semibold">Opciones avanzadas</summary>
        <div className="mt-3 flex flex-col gap-3">
          <p className="max-w-[70ch] text-sm text-muted-foreground">
            Casi nunca hace falta cambiarlas. Revísalas si los montos o los acentos salen mal.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField id={id('decimalSep')} label="Separador de centavos" error={errors.parse?.decimalSep?.message}
              hint="El signo que separa los centavos. En 12.50 es el punto."
              reg={register('parse.decimalSep')} options={DECIMAL_SEPS.map((v) => [v, DECIMAL_LABELS[v] ?? v])} />
            <SelectField id={id('thousandsSep')} label="Separador de miles" error={errors.parse?.thousandsSep?.message}
              hint="El signo que separa los miles. Si tu archivo no los usa, elige Ninguno."
              reg={register('parse.thousandsSep')} options={THOUSANDS_SEPS.map((v) => [v, THOUSANDS_LABELS[v] ?? v])} />
            {fileType === 'csv' && (
              <>
                <SelectField id={id('delimiter')} label="Cómo se separan las columnas" error={errors.parse?.delimiter?.message}
                  hint="Solo para archivos CSV. Déjalo en automático salvo que los datos salgan mezclados."
                  reg={register('parse.delimiter')} empty="Detectar automáticamente (recomendado)" options={DELIMITERS.map((v) => [v, DELIMITER_LABELS[v] ?? v])} />
                <SelectField id={id('encoding')} label="Codificación del texto" error={errors.parse?.encoding?.message}
                  hint="Si ves letras raras en los acentos, prueba la otra opción."
                  reg={register('parse.encoding')} empty="Detectar automáticamente (recomendado)" options={ENCODINGS.map((v) => [v, ENCODING_LABELS[v] ?? v])} />
              </>
            )}
            {fileType === 'xlsx' && (
              <Field id={id('sheet')} label="Hoja de Excel (número o nombre)" error={err.sheet}
                hint="Déjalo vacío para usar la primera hoja. Ejemplo: 2 es la segunda hoja.">
                <Input
                  id={id('sheet')}
                  autoComplete="off"
                  aria-invalid={!!err.sheet}
                  aria-describedby={describedBy(id('sheet'), { error: err.sheet, hint: true })}
                  {...register('sheet')}
                />
              </Field>
            )}
            <Field id={id('headerRow')} label="Fila de los títulos" error={err.headerRow} hint="Normalmente es la 1.">
              <Input
                id={id('headerRow')}
                type="number"
                inputMode="numeric"
                min={1}
                max={51}
                aria-invalid={!!err.headerRow}
                aria-describedby={describedBy(id('headerRow'), { error: err.headerRow, hint: true })}
                {...register('headerRow', { valueAsNumber: true })}
              />
            </Field>
          </div>
        </div>
      </details>

      <div className={cn('flex flex-col-reverse gap-2 sm:flex-row sm:justify-end')}>
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <Button
          type="submit"
          disabled={!mayEdit || create.isPending}
          aria-describedby={showReadOnlyNotice ? `${uid}-readonly` : undefined}
        >
          {create.isPending ? 'Guardando…' : isEdit ? 'Guardar cambios' : 'Guardar plantilla'}
        </Button>
      </div>
    </form>
  )
}

function SelectField({
  id,
  label,
  error,
  hint,
  reg,
  options,
  empty,
}: {
  id: string
  label: string
  error?: string
  hint?: string
  reg: UseFormRegisterReturn
  options: (readonly [string, string])[]
  empty?: string
}) {
  return (
    <Field id={id} label={label} error={error} hint={hint}>
      <NativeSelect id={id} aria-invalid={!!error} aria-describedby={describedBy(id, { error, hint })} {...reg}>
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </NativeSelect>
    </Field>
  )
}

const FIELD_ROOTS = ['name', 'sheet', 'headerRow', 'defaultCurrency', 'columns', 'parse']
function isKnownPath(path: string): boolean {
  const root = path.split('.')[0] ?? ''
  if (!FIELD_ROOTS.includes(root)) return false
  if (root === 'columns') return (COLUMN_KEYS as readonly string[]).includes(path.split('.')[1] ?? '')
  if (root === 'parse') return ['dateFormat', 'decimalSep', 'thousandsSep', 'signMode', 'delimiter', 'encoding'].includes(path.split('.')[1] ?? '')
  return path.split('.').length === 1
}
function mappedAll(details: ApiErrorDetail[]): boolean {
  return details.length > 0 && details.every((d) => d.path && isKnownPath(d.path))
}

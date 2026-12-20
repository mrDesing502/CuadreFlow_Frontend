import { useId, type ReactNode } from 'react'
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
  signed: 'Monto con signo (+/−)',
  debitCredit: 'Débito y crédito en columnas separadas',
  typeColumn: 'Monto y columna de tipo',
}
const DECIMAL_LABELS: Record<string, string> = { '.': 'Punto (.)', ',': 'Coma (,)' }
const THOUSANDS_LABELS: Record<string, string> = { ',': 'Coma (,)', '.': 'Punto (.)', ' ': 'Espacio', '': 'Ninguno' }
const DELIMITER_LABELS: Record<string, string> = { ',': 'Coma (,)', ';': 'Punto y coma (;)', '\t': 'Tabulador', '|': 'Barra (|)' }
const ENCODING_LABELS: Record<string, string> = { utf8: 'UTF-8', latin1: 'Latin-1 (ISO-8859-1)' }

const selectClass =
  'h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2 py-1 text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30'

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
  children,
}: {
  id: string
  label: ReactNode
  error?: string
  hint?: string
  children: ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="break-words text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

const describedBy = (id: string, error?: string, hint?: string) =>
  [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ') || undefined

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
    defaultValues: template ? templateToValues(template) : {
      name: '',
      source,
      fileType,
      sheet: '',
      headerRow: 0,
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
      }
    }
  })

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
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5" aria-label={isEdit ? 'Editar plantilla' : 'Mapeo de columnas'}>
      {mappingIssues && mappingIssues.length > 0 && (
        <Alert>
          <AlertTitle>El archivo no coincide con la plantilla</AlertTitle>
          <AlertDescription>
            <ul className="list-disc pl-4">
              {mappingIssues.map((m, i) => (
                <li key={i}>
                  {m.path ? `${m.path}: ` : ''}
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
          <AlertDescription>{isEdit ? 'Solo el propietario puede editar plantillas de mapeo.' : 'Solo el propietario puede crear plantillas de mapeo.'}</AlertDescription>
        </Alert>
      )}

      {formError && (
        <Alert variant="destructive">
          <AlertTitle>No se pudo guardar la plantilla</AlertTitle>
          <AlertDescription>{formError.message}</AlertDescription>
        </Alert>
      )}

      <Field id={nameId} label="Nombre de la plantilla" error={err.name}>
        <Input
          id={nameId}
          autoComplete="off"
          aria-invalid={!!err.name}
          aria-required="true"
          aria-describedby={describedBy(nameId, err.name)}
          {...register('name')}
        />
      </Field>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-medium">Columnas</legend>
        <p className="text-xs text-muted-foreground">
          {isEdit
            ? 'Escribe el nombre del encabezado de cada columna, o su número de columna contando desde 0 (0 = primera). Los marcados con * son obligatorios.'
            : 'Elige qué encabezado del archivo corresponde a cada dato. Los marcados con * son obligatorios.'}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {COLUMN_KEYS.map((key) => {
            const fid = id(`col-${key}`)
            const e = errors.columns?.[key]?.message
            const hint = sampleFor(key)
            const isReq = required.includes(key)
            return (
              <Field key={key} id={fid} label={
                <>
                  {COLUMN_LABELS[key]}
                  {isReq && <span aria-hidden="true"> *</span>}
                </>
              } error={e} hint={hint}>
                {isEdit ? (
                  <Input
                    id={fid}
                    autoComplete="off"
                    aria-invalid={!!e}
                    aria-required={isReq}
                    aria-describedby={describedBy(fid, e, hint)}
                    {...register(`columns.${key}`)}
                  />
                ) : (
                  <select
                    id={fid}
                    className={selectClass}
                    aria-invalid={!!e}
                    aria-required={isReq}
                    aria-describedby={describedBy(fid, e, hint)}
                    {...register(`columns.${key}`)}
                  >
                    <option value="">— sin asignar —</option>
                    {headers.map((h, i) =>
                      h.trim() === '' ? null : (
                        <option key={`${i}-${h}`} value={h}>
                          {h}
                        </option>
                      ),
                    )}
                  </select>
                )}
              </Field>
            )
          })}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-sm font-medium">Formato de los datos</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField id={id('dateFormat')} label="Formato de fecha" error={errors.parse?.dateFormat?.message}
            reg={register('parse.dateFormat')} options={DATE_FORMATS.map((v) => [v, v])} />
          <SelectField id={id('signMode')} label="Signo del monto" error={errors.parse?.signMode?.message}
            reg={register('parse.signMode')} options={SIGN_MODES.map((v) => [v, SIGN_LABELS[v]])} />
          <SelectField id={id('decimalSep')} label="Separador decimal" error={errors.parse?.decimalSep?.message}
            reg={register('parse.decimalSep')} options={DECIMAL_SEPS.map((v) => [v, DECIMAL_LABELS[v] ?? v])} />
          <SelectField id={id('thousandsSep')} label="Separador de miles" error={errors.parse?.thousandsSep?.message}
            reg={register('parse.thousandsSep')} options={THOUSANDS_SEPS.map((v) => [v, THOUSANDS_LABELS[v] ?? v])} />
          {fileType === 'csv' && (
            <>
              <SelectField id={id('delimiter')} label="Delimitador" error={errors.parse?.delimiter?.message}
                reg={register('parse.delimiter')} empty="Autodetectar" options={DELIMITERS.map((v) => [v, DELIMITER_LABELS[v] ?? v])} />
              <SelectField id={id('encoding')} label="Codificación" error={errors.parse?.encoding?.message}
                reg={register('parse.encoding')} empty="Autodetectar" options={ENCODINGS.map((v) => [v, ENCODING_LABELS[v] ?? v])} />
            </>
          )}
          {fileType === 'xlsx' && (
            <Field id={id('sheet')} label="Hoja (nombre o número)" error={err.sheet} hint="Vacío = primera hoja">
              <Input
                id={id('sheet')}
                autoComplete="off"
                aria-invalid={!!err.sheet}
                aria-describedby={describedBy(id('sheet'), err.sheet, 'hint')}
                {...register('sheet')}
              />
            </Field>
          )}
          <Field id={id('headerRow')} label="Fila de encabezados (desde 0)" error={err.headerRow}>
            <Input
              id={id('headerRow')}
              type="number"
              inputMode="numeric"
              min={0}
              max={50}
              aria-invalid={!!err.headerRow}
              aria-describedby={describedBy(id('headerRow'), err.headerRow)}
              {...register('headerRow', { valueAsNumber: true })}
            />
          </Field>
          <SelectField id={id('currency')} label="Moneda por defecto" error={errors.defaultCurrency?.message}
            reg={register('defaultCurrency')} options={CURRENCIES.map((v) => [v, v])} />
        </div>
      </fieldset>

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
  reg,
  options,
  empty,
}: {
  id: string
  label: string
  error?: string
  reg: UseFormRegisterReturn
  options: (readonly [string, string])[]
  empty?: string
}) {
  return (
    <Field id={id} label={label} error={error}>
      <select id={id} className={selectClass} aria-invalid={!!error} aria-describedby={describedBy(id, error)} {...reg}>
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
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

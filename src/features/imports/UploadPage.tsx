import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react'
import { CircleAlert, CircleCheck, TriangleAlert } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusBadge } from '@/components/StatusBadge'
import { TONE_BOX, TONE_ICON } from '@/components/tone-classes'
import { useMe } from '@/features/auth/hooks'
import { canEdit } from '@/features/auth/permissions'
import { ApiError } from '@/lib/api'
import type { ImportPreview, ImportSource, Template } from '@/lib/api-types'
import { cn } from '@/lib/utils'
import { useCreateImport, usePreviewImport, useTemplates } from './api'
import { ColumnMappingForm } from './components/ColumnMappingForm'
import { FileDropzone } from './components/FileDropzone'
import { JobStatus } from './components/JobStatus'
import { UploadSteps } from './components/UploadSteps'
import { importErrorHelp } from './errors'
import { COLUMN_LABELS } from './mapping-schema'

const SOURCE_LABEL: Record<ImportSource, string> = { bank: 'Banco', sales: 'Ventas' }
const SOURCE_HELP: Record<ImportSource, string> = {
  bank: 'El estado de cuenta que descargas de tu banco',
  sales: 'El reporte de tu punto de venta o procesador de tarjetas',
}
const PREVIEW_ROWS = 10

function currentMonth() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** `columns.date` -> «Fecha: …» (etiquetas en español de mapping-schema). */
function issueText(i: { path?: string; message: string }): string {
  const key = /^columns\.(\w+)/.exec(i.path ?? '')?.[1]
  const label = key ? COLUMN_LABELS[key as keyof typeof COLUMN_LABELS] : undefined
  return label ? `${label}: ${i.message}` : i.message
}

export function UploadPage() {
  const [resetKey, setResetKey] = useState(0)
  return <UploadFlow key={resetKey} focusHeading={resetKey > 0} onReset={() => setResetKey((k) => k + 1)} />
}

function UploadFlow({ onReset, focusHeading }: { onReset: () => void; focusHeading: boolean }) {
  const uid = useId()
  const [source, setSource] = useState<ImportSource | ''>('')
  const [periodKey, setPeriodKey] = useState(currentMonth())
  const [file, setFile] = useState<File | null>(null)
  const [data, setData] = useState<ImportPreview | null>(null)
  /** undefined = sin elección: se usa la plantilla detectada si encaja con la fuente. */
  const [chosen, setChosen] = useState<string | undefined>(undefined)
  const [showMapping, setShowMapping] = useState(false)
  const [started, setStarted] = useState<{ importId: string; jobId: string } | null>(null)
  const h1Ref = useRef<HTMLHeadingElement>(null)
  const mapRef = useRef<HTMLElement>(null)
  const tplRef = useRef<HTMLSelectElement>(null)
  const createBtnRef = useRef<HTMLButtonElement>(null)
  const pendingFocus = useRef<'map' | 'tpl' | 'btn' | null>(null)
  const readToken = useRef(0)

  useEffect(() => {
    if (focusHeading) h1Ref.current?.focus()
  }, [focusHeading])

  const me = useMe()
  const mayEdit = canEdit(me.data?.role)
  const preview = usePreviewImport()
  const create = useCreateImport()
  const fileType = data?.fileType
  const templates = useTemplates({ fileType })

  useEffect(() => {
    const target = pendingFocus.current
    const el = target === 'map' ? mapRef.current : target === 'tpl' ? tplRef.current : target === 'btn' ? createBtnRef.current : null
    if (el) {
      pendingFocus.current = null
      el.focus()
    }
  })

  const read = (f: File, templateId?: string) => {
    const token = ++readToken.current
    preview.mutate(
      { file: f, templateId },
      {
        onSuccess: (p) => {
          if (token === readToken.current) setData(p)
        },
      },
    )
  }

  const onSelectFile = (f: File) => {
    setFile(f)
    setData(null)
    setChosen(undefined)
    setShowMapping(false)
    create.reset()
    read(f)
  }

  const onSource = (s: ImportSource) => {
    setSource(s)
    setChosen(undefined)
    // El formulario de plantilla se crea con la fuente anterior: se cierra para no guardarla mal.
    setShowMapping(false)
    create.reset()
    // Si se leyó con una plantilla elegida (o falló), se repite la detección automática.
    if (file && (chosen !== undefined || !data)) read(file)
  }

  const onTemplate = (e: ChangeEvent<HTMLSelectElement>) => {
    setChosen(e.target.value)
    create.reset()
    if (file && e.target.value) read(file, e.target.value)
  }

  const onSaved = (t: Template) => {
    setChosen(t.id)
    pendingFocus.current = 'tpl'
    setShowMapping(false)
    create.reset()
    if (file) read(file, t.id)
  }

  const periodValid = /^\d{4}-(0[1-9]|1[0-2])$/.test(periodKey)
  const step1Done = Boolean(source) && periodValid
  const step: 1 | 2 | 3 = !step1Done ? 1 : !data ? 2 : 3

  const allTemplates = templates.data ?? []
  const options = source ? allTemplates.filter((t) => t.source === source && (!fileType || t.fileType === fileType)) : []
  const detected = data?.detectedTemplateId ? allTemplates.find((t) => t.id === data.detectedTemplateId) : undefined
  const otherSource: ImportSource | null = detected && source && detected.source !== source ? detected.source : null
  const autoId = detected && detected.source === source ? detected.id : ''
  const templateId = chosen ?? autoId
  const recognized = Boolean(templateId) && templateId === autoId
  const issues = data && (!data.templateId || data.templateId === templateId) ? data.mappingIssues : []
  const reading = preview.isPending
  const sending = create.isPending
  // En saltos de 10 para no saturar al lector de pantalla.
  const uploadStatus =
    !sending || create.progress === null
      ? ''
      : create.progress < 100
        ? `Subiendo tu archivo… ${Math.floor(create.progress / 10) * 10} %`
        : 'Registrando tu archivo…'

  const switchSource = () => {
    if (!otherSource) return
    onSource(otherSource)
  }

  const duplicated = create.error instanceof ApiError && create.error.code === 'DUPLICATE_FILE'
  const reason = showMapping
    ? 'Termina de crear la plantilla o cancélala para poder importar.'
    : !step1Done
      ? 'Elige qué archivo es y el mes.'
      : !file || !data
        ? 'Sube un archivo.'
        : reading
          ? 'Espera a que termine de leerse el archivo.'
          : preview.isError
            ? 'Resuelve el error de lectura para poder importar.'
            : !templateId
              ? 'Elige una plantilla.'
              : issues.length > 0
                ? 'La plantilla no encaja con el archivo. Elige otra o crea una nueva.'
                : duplicated
                  ? 'Elige otro archivo para importar.'
                  : null
  const canImport = reason === null && !create.isPending

  const submit = () => {
    if (!file || !templateId || !source) return
    create.mutate({ file, source, templateId, periodKey }, { onSuccess: (r) => setStarted(r) })
  }

  if (started) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
        <h1 ref={h1Ref} tabIndex={-1} className="text-2xl font-semibold outline-none">Subir archivos</h1>
        <JobStatus jobId={started.jobId} importId={started.importId} onReset={onReset} />
      </div>
    )
  }

  const previewError = preview.isError ? importErrorHelp(preview.error) : null
  const createError = create.isError ? importErrorHelp(create.error) : null

  return (
    <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 ref={h1Ref} tabIndex={-1} className="text-2xl font-semibold outline-none">Subir archivos</h1>
        <p className="text-muted-foreground">
          Sube el archivo de tu banco o de tus ventas del mes para que CuadreFlow lo cruce.
        </p>
      </div>

      <UploadSteps current={step} />
      <p role="status" className="sr-only">
        {data && !reading ? 'Archivo leído. Revisa la vista previa e importa.' : ''}
      </p>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Qué archivo es</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-base font-medium">¿Qué archivo vas a subir?</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {(Object.keys(SOURCE_LABEL) as ImportSource[]).map((s) => (
                <div
                  key={s}
                  className={cn(
                    'relative flex min-h-11 items-start gap-3 rounded-xl border bg-card p-3 transition-colors duration-150 has-checked:border-primary has-checked:bg-accent has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-background',
                  )}
                >
                  <input
                    type="radio"
                    name={`${uid}-source`}
                    id={`${uid}-source-${s}`}
                    value={s}
                    checked={source === s}
                    onChange={() => onSource(s)}
                    disabled={sending}
                    aria-describedby={`${uid}-source-${s}-help`}
                    className="relative z-10 mt-0.5 size-5 shrink-0 accent-primary outline-none"
                  />
                  <div className="min-w-0">
                    <label htmlFor={`${uid}-source-${s}`} className="font-medium after:absolute after:inset-0">
                      {SOURCE_LABEL[s]}
                    </label>
                    <p id={`${uid}-source-${s}-help`} className="text-sm text-muted-foreground">
                      {SOURCE_HELP[s]}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </fieldset>

          <div className="flex max-w-xs flex-col gap-1.5">
            <Label htmlFor={`${uid}-period`}>Mes</Label>
            <Input
              id={`${uid}-period`}
              type="month"
              value={periodKey}
              disabled={sending}
              onChange={(e) => {
                setPeriodKey(e.target.value)
                create.reset()
              }}
              aria-invalid={!periodValid}
              aria-describedby={`${uid}-period-help${!periodValid ? ` ${uid}-period-error` : ''}`}
            />
            <p id={`${uid}-period-help`} className="text-sm text-muted-foreground">
              El mes de los movimientos que trae el archivo.
            </p>
            {!periodValid && (
              <p id={`${uid}-period-error`} className="flex items-center gap-1.5 text-sm text-destructive">
                <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
                Indica un mes válido, por ejemplo 2025-03.
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Súbelo</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <FileDropzone
            file={file}
            disabled={!step1Done || sending}
            disabledHint={sending ? 'Estamos enviando tu archivo' : 'Primero elige qué archivo es y el mes'}
            onSelect={onSelectFile}
          />
          {reading && !data && (
            <div className="flex flex-col gap-3">
              <p role="status" className="text-sm text-muted-foreground">Leyendo tu archivo…</p>
              <Skeleton aria-hidden="true" className="h-64 w-full" />
            </div>
          )}
          {reading && data && (
            <p role="status" className="text-sm text-muted-foreground">Leyendo tu archivo…</p>
          )}
          {previewError && (
            <div className="flex flex-col items-start gap-3">
              <Alert variant="destructive">
                <CircleAlert aria-hidden="true" />
                <AlertTitle>{previewError.title}</AlertTitle>
                <AlertDescription>{previewError.solution}</AlertDescription>
              </Alert>
              <Button
                type="button"
                variant="outline"
                onClick={() => file && read(file, chosen || undefined)}
              >
                Intentar de nuevo
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {data && (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Revisa e importa</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <div
                role="region"
                aria-label="Vista previa"
                tabIndex={0}
                className="max-h-[28rem] overflow-auto rounded-lg border outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-muted">
                    <tr>
                      {data.headers.map((h, i) => (
                        <th key={i} scope="col" className="px-3 py-2 font-medium whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.sampleRows.slice(0, PREVIEW_ROWS).map((row, r) => (
                      <tr key={r} className="border-t">
                        {row.map((c, i) => (
                          <td key={i} className="px-3 py-2 whitespace-nowrap">
                            {c}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-sm text-muted-foreground">
                {data.sampleRows.length === 1
                  ? 'Mostramos la primera fila.'
                  : `Mostramos las primeras ${Math.min(PREVIEW_ROWS, data.sampleRows.length)} filas.`}{' '}
                Si no caben todas las columnas, desplaza la tabla hacia los lados.
              </p>
            </div>

            {otherSource && (
              <div className={cn('flex flex-col items-start gap-3 rounded-lg border p-3', TONE_BOX.warning)}>
                <p className="flex items-start gap-2 font-medium">
                  <TriangleAlert aria-hidden="true" className={cn('mt-0.5 size-4 shrink-0', TONE_ICON.warning)} />
                  Este archivo parece de {SOURCE_LABEL[otherSource]}
                </p>
                <Button type="button" variant="outline" onClick={switchSource}>
                  Cambiar a {SOURCE_LABEL[otherSource]}
                </Button>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${uid}-tpl`}>Plantilla</Label>
              <NativeSelect
                ref={tplRef}
                id={`${uid}-tpl`}
                value={templateId}
                onChange={onTemplate}
                disabled={sending}
                aria-describedby={`${uid}-tpl-help`}
              >
                <option value="">Selecciona una plantilla…</option>
                {options.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </NativeSelect>
              <p id={`${uid}-tpl-help`} className="text-sm text-muted-foreground">
                La plantilla le dice a CuadreFlow qué columna del archivo es la fecha, el monto y los demás datos.
              </p>
              {recognized && (
                <StatusBadge tone="success" icon={CircleCheck}>
                  Reconocimos el formato
                </StatusBadge>
              )}
              {templates.isSuccess && options.length === 0 && (
                <p className="text-sm text-muted-foreground">No hay plantillas para esta fuente y tipo de archivo.</p>
              )}
            </div>

            {templates.isError && (
              <div className="flex flex-col items-start gap-3">
                <Alert variant="destructive">
                  <CircleAlert aria-hidden="true" />
                  <AlertTitle>No se pudieron cargar las plantillas</AlertTitle>
                  <AlertDescription>{importErrorHelp(templates.error).solution}</AlertDescription>
                </Alert>
                <Button type="button" variant="outline" onClick={() => void templates.refetch()}>
                  Cargar plantillas de nuevo
                </Button>
              </div>
            )}

            {issues.length > 0 && (
              <Alert variant="destructive">
                <CircleAlert aria-hidden="true" />
                <AlertTitle>La plantilla no encaja con el archivo</AlertTitle>
                <AlertDescription>
                  <ul className="list-disc pl-4">
                    {issues.map((i, n) => (
                      <li key={n}>{issueText(i)}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}

            {(options.length === 0 || issues.length > 0) && !showMapping && templates.isSuccess && (
              <div>
                {mayEdit ? (
                  <Button
                    ref={createBtnRef}
                    type="button"
                    variant="outline"
                    onClick={() => {
                      pendingFocus.current = 'map'
                      setShowMapping(true)
                    }}
                  >
                    Crear plantilla
                  </Button>
                ) : (
                  !me.isPending && (
                    <p className="text-sm text-muted-foreground">
                      Solo el propietario puede crear plantillas. Pídele que la cree en Ajustes.
                    </p>
                  )
                )}
              </div>
            )}

            {showMapping && (
              <section
                ref={mapRef}
                tabIndex={-1}
                aria-labelledby={`${uid}-map`}
                className="flex flex-col gap-2 border-t pt-4 outline-none"
              >
                <h3 id={`${uid}-map`} className="text-base font-semibold">
                  Nueva plantilla
                </h3>
                <ColumnMappingForm
                  source={source || 'bank'}
                  fileType={data.fileType}
                  headers={data.headers}
                  sampleRows={data.sampleRows}
                  onSaved={onSaved}
                  onCancel={() => {
                    pendingFocus.current = 'btn'
                    setShowMapping(false)
                  }}
                />
              </section>
            )}

            <div className="flex flex-col items-start gap-2">
              {createError && (
                <Alert variant="destructive">
                  <CircleAlert aria-hidden="true" />
                  <AlertTitle>{createError.title}</AlertTitle>
                  <AlertDescription>{createError.solution}</AlertDescription>
                </Alert>
              )}
              <Button
                type="button"
                onClick={submit}
                disabled={!canImport}
                aria-describedby={reason ? `${uid}-import-hint` : undefined}
              >
                {create.isPending ? 'Importando…' : 'Importar'}
              </Button>
              <p aria-live="polite" className="text-sm text-muted-foreground empty:sr-only">
                {uploadStatus}
              </p>
              {reason && (
                <p id={`${uid}-import-hint`} className="text-sm text-muted-foreground">
                  {reason}
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

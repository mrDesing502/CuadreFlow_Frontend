import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { FileType, ImportSource, Template } from '@/lib/api-types'
import { useCreateImport, usePreviewImport, useTemplates } from './api'
import { ColumnMappingForm } from './components/ColumnMappingForm'
import { JobStatus } from './components/JobStatus'
import { importErrorMessage } from './errors'

const selectClass =
  'h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2 py-1 text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 md:text-sm dark:bg-input/30'

const SOURCE_LABEL: Record<ImportSource, string> = { bank: 'Banco', sales: 'Ventas' }

function currentMonth() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function UploadPage() {
  const [resetKey, setResetKey] = useState(0)
  return <UploadFlow key={resetKey} focusHeading={resetKey > 0} onReset={() => setResetKey((k) => k + 1)} />
}

function UploadFlow({ onReset, focusHeading }: { onReset: () => void; focusHeading: boolean }) {
  const uid = useId()
  const [source, setSource] = useState<ImportSource>('bank')
  const [periodKey, setPeriodKey] = useState(currentMonth())
  const [file, setFile] = useState<File | null>(null)
  const [templateId, setTemplateId] = useState('')
  const [showMapping, setShowMapping] = useState(false)
  const [started, setStarted] = useState<{ importId: string; jobId: string } | null>(null)
  const h1Ref = useRef<HTMLHeadingElement>(null)
  const mapRef = useRef<HTMLElement>(null)
  const tplRef = useRef<HTMLSelectElement>(null)
  const createBtnRef = useRef<HTMLButtonElement>(null)
  const pendingFocus = useRef<'map' | 'tpl' | 'btn' | null>(null)

  useEffect(() => {
    if (focusHeading) h1Ref.current?.focus()
  }, [focusHeading])


  const preview = usePreviewImport()
  const create = useCreateImport()
  const data = preview.data
  const fileType: FileType | undefined = data?.fileType
  const templates = useTemplates({ source, fileType })

  useEffect(() => {
    const target = pendingFocus.current
    const el = target === 'map' ? mapRef.current : target === 'tpl' ? tplRef.current : target === 'btn' ? createBtnRef.current : null
    if (el) {
      pendingFocus.current = null
      el.focus()
    }
  }, [showMapping, data])

  const runPreview = (f: File, tid?: string) =>
    preview.mutate({ file: f, templateId: tid || undefined })

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null
    setFile(f)
    setTemplateId('')
    setShowMapping(false)
    create.reset()
    if (f) {
      preview.mutate(
        { file: f },
        { onSuccess: (p) => setTemplateId(p.detectedTemplateId ?? p.templateId ?? '') },
      )
    } else {
      preview.reset()
    }
  }

  const onTemplate = (e: ChangeEvent<HTMLSelectElement>) => {
    setTemplateId(e.target.value)
    create.reset()
    if (file && e.target.value) runPreview(file, e.target.value)
  }

  const onSaved = (t: Template) => {
    setTemplateId(t.id)
    pendingFocus.current = 'tpl'
    setShowMapping(false)
    if (file) runPreview(file, t.id)
  }

  const issues = data?.mappingIssues ?? []
  const options = (templates.data ?? []).filter((t) => t.source === source && (!fileType || t.fileType === fileType))
  const periodValid = /^\d{4}-(0[1-9]|1[0-2])$/.test(periodKey)
  const canImport = Boolean(file && data && templateId && periodValid && !create.isPending)

  const missing = !file
    ? 'Elige un archivo y una plantilla'
    : !templateId
      ? 'Elige una plantilla'
      : !periodValid
        ? 'Indica un período válido'
        : null

  const submit = () => {
    if (!file || !templateId) return
    create.mutate(
      { file, source, templateId, periodKey },
      { onSuccess: (r) => setStarted(r) },
    )
  }

  if (started) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
        <h1 ref={h1Ref} tabIndex={-1} className="text-xl font-semibold outline-none">Cargar</h1>
        <JobStatus jobId={started.jobId} importId={started.importId} onReset={onReset} />
      </div>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-5">
      <h1 ref={h1Ref} tabIndex={-1} className="text-xl font-semibold outline-none">Cargar</h1>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${uid}-source`}>Fuente</Label>
          <select
            id={`${uid}-source`}
            className={selectClass}
            value={source}
            onChange={(e) => {
              setSource(e.target.value as ImportSource)
              setTemplateId('')
            }}
          >
            {(Object.keys(SOURCE_LABEL) as ImportSource[]).map((s) => (
              <option key={s} value={s}>
                {SOURCE_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${uid}-period`}>Período</Label>
          <Input
            id={`${uid}-period`}
            type="month"
            value={periodKey}
            onChange={(e) => setPeriodKey(e.target.value)}
            aria-invalid={!periodValid}
            aria-describedby={!periodValid ? `${uid}-period-error` : undefined}
          />
          {!periodValid && <p id={`${uid}-period-error`} className="text-xs text-destructive">Indica un período válido (AAAA-MM).</p>}
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor={`${uid}-file`}>Archivo (.csv o .xlsx)</Label>
          <Input id={`${uid}-file`} type="file" accept=".csv,.xlsx" onChange={onFile} />
        </div>
      </div>

      <div aria-live="polite" className="flex flex-col gap-4">
        {preview.isPending && <p className="text-sm text-muted-foreground">Leyendo archivo…</p>}
        {preview.isError && (
          <Alert variant="destructive">
            <AlertTitle>No se pudo leer el archivo</AlertTitle>
            <AlertDescription>{importErrorMessage(preview.error)}</AlertDescription>
          </Alert>
        )}

        {data && (
          <>
            <section aria-labelledby={`${uid}-prev`} className="flex flex-col gap-2">
              <h2 id={`${uid}-prev`} className="text-base font-semibold">
                Vista previa
              </h2>
              <div className="max-h-72 overflow-auto rounded-lg border">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted">
                    <tr>
                      {data.headers.map((h, i) => (
                        <th key={i} scope="col" className="whitespace-nowrap px-2 py-1">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.sampleRows.slice(0, 10).map((row, r) => (
                      <tr key={r} className="border-t">
                        {row.map((c, i) => (
                          <td key={i} className="whitespace-nowrap px-2 py-1">
                            {c}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="flex flex-col gap-2">
              <Label htmlFor={`${uid}-tpl`}>Plantilla</Label>
              <select ref={tplRef} id={`${uid}-tpl`} className={selectClass} value={templateId} onChange={onTemplate}>
                <option value="">Selecciona una plantilla…</option>
                {options.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              {options.length === 0 && !templates.isPending && (
                <p className="text-sm text-muted-foreground">No hay plantillas para esta fuente y tipo de archivo.</p>
              )}
              {issues.length > 0 && (
                <Alert variant="destructive">
                  <AlertTitle>La plantilla no encaja con el archivo</AlertTitle>
                  <AlertDescription>
                    <ul className="list-disc pl-4">
                      {issues.map((i, n) => (
                        <li key={n}>{i.path ? `${i.path}: ${i.message}` : i.message}</li>
                      ))}
                    </ul>
                  </AlertDescription>
                </Alert>
              )}
              {(options.length === 0 || issues.length > 0) && !showMapping && (
                <div>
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
                </div>
              )}
            </section>

            {showMapping && (
              <section
                ref={mapRef}
                tabIndex={-1}
                aria-labelledby={`${uid}-map`}
                className="flex flex-col gap-2 rounded-xl border p-3 outline-none"
              >
                <h2 id={`${uid}-map`} className="text-base font-semibold">
                  Nueva plantilla
                </h2>
                <ColumnMappingForm
                  source={source}
                  fileType={data.fileType}
                  headers={data.headers}
                  sampleRows={data.sampleRows}
                  mappingIssues={issues}
                  onSaved={onSaved}
                  onCancel={() => {
                    pendingFocus.current = 'btn'
                    setShowMapping(false)
                  }}
                />
              </section>
            )}
          </>
        )}

        {create.isError && (
          <Alert variant="destructive">
            <AlertTitle>No se pudo importar</AlertTitle>
            <AlertDescription>{importErrorMessage(create.error)}</AlertDescription>
          </Alert>
        )}
      </div>

      <div className="flex flex-col items-start gap-1.5">
        <Button
          type="button"
          onClick={submit}
          disabled={!canImport}
          aria-describedby={!canImport && missing ? `${uid}-import-hint` : undefined}
        >
          {create.isPending ? 'Importando…' : 'Importar'}
        </Button>
        {!canImport && missing && (
          <p id={`${uid}-import-hint`} className="text-xs text-muted-foreground">
            {missing}
          </p>
        )}
      </div>
    </div>
  )
}

import { useEffect, useId, useState, type ReactNode } from 'react'
import { ChevronDown, CircleAlert, CircleCheck, Lightbulb, Lock } from 'lucide-react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch, type FieldPath } from 'react-hook-form'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { StatusBadge } from '@/components/StatusBadge'
import { StatusNote } from '@/components/StatusNote'
import { TONE_ICON, TONE_TEXT } from '@/components/tone-classes'
import { ApiError } from '@/lib/api'
import type { BusinessSettings } from '@/lib/api-types'
import { useMe } from '@/features/auth/hooks'
import { canEdit } from '@/features/auth/permissions'
import { useUpdateSettings } from '../api'
import { settingsErrorMessage } from '../errors'
import { thresholdsExample, toleranceExample } from '../settings-examples'
import { serverPathToField, settingsSchema, toFormValues, toUpdateInput, type SettingsValues } from '../settings-schema'

type Name = FieldPath<SettingsValues>

function errorAt(errors: unknown, name: string): string | undefined {
  let cur: unknown = errors
  for (const part of name.split('.')) {
    if (cur == null || typeof cur !== 'object') return undefined
    cur = (cur as Record<string, unknown>)[part]
  }
  const msg = (cur as { message?: unknown } | undefined)?.message
  return typeof msg === 'string' ? msg : undefined
}

function countErrors(node: unknown): number {
  if (node == null || typeof node !== 'object') return 0
  if (typeof (node as { message?: unknown }).message === 'string') return 1
  return Object.values(node as Record<string, unknown>).reduce<number>((n, v) => n + countErrors(v), 0)
}

function Group({ legend, hint, example, children }: { legend: string; hint?: string; example?: string | null; children: ReactNode }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-3 rounded-xl border p-4">
      <legend className="px-1 text-base font-semibold">{legend}</legend>
      {hint && <p className="max-w-[70ch] break-words text-sm text-muted-foreground">{hint}</p>}
      <div className={`grid min-w-0 gap-x-4 sm:grid-cols-2 lg:grid-cols-3 ${example ? '' : '-mb-4'}`}>
        {children}
        {example && <Example>{example}</Example>}
      </div>
    </fieldset>
  )
}

function Example({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-sm tabular-nums sm:col-span-full">
      <Lightbulb aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 break-words">
        <span className="font-medium">Ejemplo: </span>
        {children}
      </span>
    </p>
  )
}

const pct = (v: string) => (v.trim() === '' ? '—' : `${v.trim()} %`)

export function BusinessSettingsForm({ settings }: { settings: BusinessSettings }) {
  const uid = useId()
  const me = useMe()
  const mayEdit = canEdit(me.data?.role)
  const showReadOnlyNotice = !me.isPending && !mayEdit
  const update = useUpdateSettings()

  const form = useForm<SettingsValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: toFormValues(settings),
  })
  const { register, handleSubmit, control, reset, setError, formState } = form
  const { errors, isDirty } = formState

  const [ack, setAck] = useState(false)
  const [saved, setSaved] = useState(false)
  const [reloaded, setReloaded] = useState(false)
  const [formError, setFormError] = useState<unknown>(null)
  const [applied] = useState(() => ({ version: settings.version }))

  // Datos nuevos del servidor (tras un 409 o un cambio ajeno): se recargan y se avisa si había ediciones.
  // Un refetch con la misma versión no toca lo que se está escribiendo.
  useEffect(() => {
    if (settings.version === applied.version) return
    // eslint-disable-next-line react-hooks/immutability -- marca de versión aplicada, no es estado de render
    applied.version = settings.version
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sincroniza con datos nuevos del servidor
    if (isDirty) setReloaded(true)
    reset(toFormValues(settings))
    setAck(false)
  }, [settings, reset, applied, isDirty])

  const tolerance = useWatch({ control, name: 'tolerance' })
  const thresholds = useWatch({ control, name: 'thresholds' })
  const processors = useWatch({ control, name: 'processors' })
  const months = useWatch({ control, name: 'retentionMonths' })
  const parsedMonths = /^\d{1,4}$/.test(months ?? '') ? Number(months) : null
  const reducing = parsedMonths !== null && parsedMonths < settings.retention.months
  const disabled = !mayEdit

  /** Lo plegado no puede esconder errores: se abre cada procesador con errores (el foco al primero lo da RHF). */
  const openProcessor = (i: number) => {
    const el = document.getElementById(`${uid}-proc-${i}`)
    if (el instanceof HTMLDetailsElement) el.open = true
  }
  const revealProcessors = (errs: unknown) => {
    const list = (errs as { processors?: unknown[] } | undefined)?.processors
    list?.forEach((e, i) => {
      if (countErrors(e) > 0) openProcessor(i)
    })
  }

  const onSubmit = handleSubmit(async (values) => {
    setSaved(false)
    setReloaded(false)
    setFormError(null)
    update.reset()
    try {
      const view = await update.mutateAsync(toUpdateInput(settings, values))
      // eslint-disable-next-line react-hooks/immutability -- evita tratar el guardado propio como cambio ajeno
      applied.version = view.version
      reset(toFormValues(view))
      setAck(false)
      setSaved(true)
    } catch (e) {
      if (e instanceof ApiError && e.code === 'VALIDATION_ERROR') {
        let unmapped = e.details.length === 0
        let first = true
        for (const d of e.details) {
          const field = d.path ? serverPathToField(settings, d.path) : null
          if (field) {
            const m = /^processors\.(\d+)\./.exec(field)
            if (m) openProcessor(Number(m[1]))
            setError(field as Name, { type: 'server', message: d.message }, { shouldFocus: first })
            first = false
          } else unmapped = true
        }
        if (unmapped) setFormError(e)
      } else {
        setFormError(e)
      }
    }
  }, (errs) => revealProcessors(errs))

  const hasCard = toFormValues(settings).processors
  const id = (n: string) => `${uid}-${n.replace(/\./g, '-')}`

  const field = (name: Name, label: string, hint?: string) => {
    const fid = id(name)
    const error = errorAt(errors, name)
    const described = [hint ? `${fid}-hint` : null, error ? `${fid}-error` : null].filter(Boolean).join(' ')
    return (
      <div className="row-span-3 grid min-w-0 grid-rows-subgrid gap-y-1.5 pb-4">
        <Label htmlFor={fid} className="self-end leading-snug">
          {label}
        </Label>
        <Input
          id={fid}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          className="tabular-nums"
          aria-invalid={error ? true : undefined}
          aria-describedby={described || undefined}
          {...register(name, { onChange: () => setSaved(false) })}
        />
        <div className="grid content-start gap-1.5">
          {hint && (
            <p id={`${fid}-hint`} className="break-words text-sm text-muted-foreground">
              {hint}
            </p>
          )}
          {error && (
            <p id={`${fid}-error`} className="flex items-start gap-1.5 text-sm text-destructive">
              <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </p>
          )}
        </div>
      </div>
    )
  }

  const checkbox = (name: Name, label: string, hint?: string) => {
    const fid = id(name)
    return (
      <div className="row-span-3 grid min-w-0 grid-rows-subgrid gap-y-1.5 pb-4">
        <label htmlFor={fid} className="row-start-2 flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium">
          <input
            id={fid}
            type="checkbox"
            className="size-5 shrink-0 accent-primary"
            aria-describedby={hint ? `${fid}-hint` : undefined}
            {...register(name, { onChange: () => setSaved(false) })}
          />
          {label}
        </label>
        {hint && (
          <p id={`${fid}-hint`} className="row-start-3 text-sm text-muted-foreground">
            {hint}
          </p>
        )}
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5" aria-label="Configuración del negocio">
      {showReadOnlyNotice && (
        <StatusNote style={{ tone: 'info', icon: Lock }} title="Solo lectura">
          Solo el propietario puede cambiar la configuración.
        </StatusNote>
      )}
      {reloaded && (
        <Alert role="alert">
          <AlertTitle>La configuración se recargó</AlertTitle>
          <AlertDescription>
            Alguien guardó cambios mientras editabas. Se mostraron los valores actuales y se descartó lo que habías escrito; vuelve a aplicarlo si hace falta.
          </AlertDescription>
        </Alert>
      )}
      {formError != null && (
        <Alert variant="destructive" role="alert">
          <AlertTitle>No se pudo guardar</AlertTitle>
          <AlertDescription>{settingsErrorMessage(formError)}</AlertDescription>
        </Alert>
      )}

      <fieldset disabled={disabled} className="flex min-w-0 flex-col gap-5 border-0 p-0">
        <Group
          legend="Diferencia de monto permitida"
          hint="Cuánto pueden diferir el monto del banco y el de ventas para formar un cruce. Se acepta la mayor entre la tolerancia fija y el porcentaje de la venta, sin pasar el tope."
          example={toleranceExample(tolerance ?? { abs: '', pct: '', cap: '' })}
        >
          {field('tolerance.abs', 'Tolerancia fija (Q)', 'Diferencia fija que se acepta siempre.')}
          {field('tolerance.pct', 'Tolerancia porcentual (%)', 'Porcentaje del monto de la venta.')}
          {field('tolerance.cap', 'Tope de tolerancia (Q)', 'Lo máximo que se acepta, aunque el porcentaje dé más.')}
        </Group>

        <Group
          legend="Cuándo aprobar un cruce"
          hint="Cada cruce recibe un puntaje de 0 a 100 según qué tanto se parecen el banco y las ventas."
          example={thresholdsExample(thresholds ?? { auto: '', suggested: '' })}
        >
          {field('thresholds.auto', 'Aprobar solo desde (puntaje)', 'Con este puntaje o más, el cruce se aprueba solo, salvo que haya otra pareja igual de probable.')}
          {field(
            'thresholds.suggested',
            'Proponer para revisar desde (puntaje)',
            'Entre este puntaje y el anterior va a «Por revisar». Debajo, no se propone. No puede superar al anterior.',
          )}
        </Group>

        <Group legend="Cuánto tarda el banco">
          {field(
            'lagMaxDays',
            'Plazo máximo (días hábiles)',
            'Días hábiles que puede tardar el banco en acreditar una venta (por defecto 3). Las ventas con tarjeta usan los días de su procesador.',
          )}
        </Group>

        <Group
          legend="Gravedad de las alertas"
          hint="La gravedad depende del monto de la diferencia. Por debajo de «media» es baja. Debe cumplirse media ≤ alta ≤ crítica."
        >
          {field('severity.medium', 'Gravedad media desde (Q)')}
          {field('severity.high', 'Gravedad alta desde (Q)')}
          {field('severity.critical', 'Gravedad crítica desde (Q)')}
        </Group>

        <section className="flex min-w-0 flex-col gap-3" aria-labelledby={id('fees')}>
          <div className="grid gap-1">
            <h3 id={id('fees')} className="text-base font-semibold">
              Comisiones de tarjetas
            </h3>
            <p className="max-w-[70ch] text-sm text-muted-foreground">
              Una por procesador de pago: débito y crédito a 1 cuota. La comisión general se usa cuando no hay regla para esa tarjeta o
              esas cuotas. El IVA se calcula sobre la comisión.
            </p>
          </div>
          {settings.matching.commissions.processors.map((p, i) => {
            const cur = processors?.[i]
            const nErr = countErrors((errors.processors as unknown[] | undefined)?.[i])
            return (
              <details
                key={p.code}
                id={`${uid}-proc-${i}`}
                className="group rounded-xl border bg-card"
              >
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-2 focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                  <span className="flex min-w-0 flex-1 flex-col items-start gap-x-3 gap-y-1 lg:flex-row lg:flex-wrap lg:items-center">
                    <span className="font-semibold">{p.code}</span>
                    <span className="min-w-0 text-sm tabular-nums text-muted-foreground">
                      Acredita en {cur?.daysMax?.trim() || '—'} días como máximo · comisión general {pct(cur?.defaultFee.pct ?? '')}
                      {cur?.vatEnabled ? ' + IVA' : ''}
                    </span>
                    {nErr > 0 && (
                      <StatusBadge tone="danger" icon={CircleAlert}>
                        {nErr === 1 ? '1 campo por corregir' : `${nErr} campos por corregir`}
                      </StatusBadge>
                    )}
                  </span>
                  <ChevronDown aria-hidden="true" className="size-5 shrink-0 transition-transform group-open:rotate-180" />
                </summary>
                <div className="grid min-w-0 gap-x-4 border-t p-4 sm:grid-cols-2 lg:grid-cols-3">
                  {field(
                    `processors.${i}.daysMax` as Name,
                    'Días máximos de acreditación',
                    `Mínimo configurado: ${p.settlement.daysMin}. El máximo no puede ser menor.`,
                  )}
                  {hasCard[i]?.debit && (
                    <>
                      {field(`processors.${i}.debit.pct` as Name, 'Comisión débito (%)')}
                      {field(`processors.${i}.debit.fixed` as Name, 'Cargo fijo débito (Q)')}
                    </>
                  )}
                  {hasCard[i]?.credit && (
                    <>
                      {field(`processors.${i}.credit.pct` as Name, 'Comisión crédito (%)')}
                      {field(`processors.${i}.credit.fixed` as Name, 'Cargo fijo crédito (Q)')}
                    </>
                  )}
                  {field(`processors.${i}.defaultFee.pct` as Name, 'Comisión general (%)', 'Se usa cuando no hay regla para esa tarjeta o cuotas.')}
                  {field(`processors.${i}.defaultFee.fixed` as Name, 'Cargo fijo general (Q)')}
                  {checkbox(`processors.${i}.vatEnabled` as Name, 'Cobra IVA sobre la comisión')}
                  {field(`processors.${i}.vatRate` as Name, 'IVA sobre la comisión (%)')}
                </div>
              </details>
            )
          })}
        </section>

        <Group legend="Cuánto tiempo guardar los datos">
          {field(
            'retentionMonths',
            'Meses de conservación',
            'Se borran los meses cerrados hace más tiempo que este (entre 1 y 120). Los meses abiertos no se tocan.',
          )}
        </Group>
        {reducing && (
          <Alert role="alert">
            <AlertTitle>Reducir la conservación borra datos</AlertTitle>
            <AlertDescription>
              <p>
                La limpieza automática borra definitivamente, con todos sus datos, los meses cerrados hace más de {parsedMonths}{' '}
                {parsedMonths === 1 ? 'mes' : 'meses'} (hoy: {settings.retention.months}). Los meses abiertos no se tocan.
              </p>
              <label htmlFor={id('ack')} className="mt-2 flex min-h-11 cursor-pointer items-start gap-3 text-sm font-medium">
                <input
                  id={id('ack')}
                  type="checkbox"
                  className="mt-3 size-5 shrink-0 accent-primary"
                  checked={ack}
                  onChange={(e) => setAck(e.target.checked)}
                />
                <span className="py-3">Entiendo que los meses cerrados más antiguos se podrán borrar.</span>
              </label>
            </AlertDescription>
          </Alert>
        )}
      </fieldset>

      {mayEdit && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">
            Los cambios se aplican en la próxima conciliación; las ya hechas no cambian.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={!isDirty || update.isPending || (reducing && !ack)}>
              {update.isPending ? 'Guardando…' : 'Guardar cambios'}
            </Button>
            {saved && (
              <p role="status" className={`flex items-center gap-1.5 text-sm font-medium ${TONE_TEXT.success}`}>
                <CircleCheck aria-hidden="true" className={`size-5 ${TONE_ICON.success}`} />
                Configuración guardada.
              </p>
            )}
          </div>
        </div>
      )}
    </form>
  )
}

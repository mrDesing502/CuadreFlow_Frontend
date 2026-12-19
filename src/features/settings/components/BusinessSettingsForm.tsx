import { useEffect, useId, useState, type ReactNode } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch, type FieldPath } from 'react-hook-form'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ApiError } from '@/lib/api'
import type { BusinessSettings } from '@/lib/api-types'
import { useMe } from '@/features/auth/hooks'
import { canEdit } from '@/features/auth/permissions'
import { useUpdateSettings } from '../api'
import { settingsErrorMessage } from '../errors'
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

function Group({ legend, hint, children }: { legend: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-3 rounded-lg border p-3 sm:p-4">
      <legend className="px-1 text-sm font-medium">{legend}</legend>
      {hint && <p className="break-words text-xs text-muted-foreground">{hint}</p>}
      <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </fieldset>
  )
}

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

  const months = useWatch({ control, name: 'retentionMonths' })
  const parsedMonths = /^\d{1,4}$/.test(months ?? '') ? Number(months) : null
  const reducing = parsedMonths !== null && parsedMonths < settings.retention.months
  const disabled = !mayEdit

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
        for (const d of e.details) {
          const field = d.path ? serverPathToField(settings, d.path) : null
          if (field) setError(field as Name, { type: 'server', message: d.message })
          else unmapped = true
        }
        if (unmapped) setFormError(e)
      } else {
        setFormError(e)
      }
    }
  })

  const hasCard = toFormValues(settings).processors
  const id = (n: string) => `${uid}-${n.replace(/\./g, '-')}`

  const field = (name: Name, label: string, hint?: string) => {
    const fid = id(name)
    const error = errorAt(errors, name)
    const described = [hint ? `${fid}-hint` : null, error ? `${fid}-error` : null].filter(Boolean).join(' ')
    return (
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={fid}>{label}</Label>
        <Input
          id={fid}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={described || undefined}
          {...register(name, { onChange: () => setSaved(false) })}
        />
        {hint && (
          <p id={`${fid}-hint`} className="break-words text-xs text-muted-foreground">
            {hint}
          </p>
        )}
        {error && (
          <p id={`${fid}-error`} className="text-xs text-destructive">
            {error}
          </p>
        )}
      </div>
    )
  }

  const checkbox = (name: Name, label: string) => {
    const fid = id(name)
    return (
      <div className="flex items-center gap-2 pt-6">
        <input
          id={fid}
          type="checkbox"
          className="size-4 accent-primary"
          {...register(name, { onChange: () => setSaved(false) })}
        />
        <Label htmlFor={fid}>{label}</Label>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5" aria-label="Configuración del negocio">
      {showReadOnlyNotice && (
        <Alert>
          <AlertTitle>Solo lectura</AlertTitle>
          <AlertDescription>Solo el propietario puede cambiar la configuración.</AlertDescription>
        </Alert>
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
        <Group legend="Tolerancia de monto" hint="Diferencia máxima aceptada entre el monto del banco y el de ventas para emparejarlos.">
          {field('tolerance.abs', 'Tolerancia fija (Q)', 'Diferencia absoluta aceptada.')}
          {field('tolerance.pct', 'Tolerancia porcentual (%)', 'Se aplica sobre el monto de la venta.')}
          {field('tolerance.cap', 'Tope de tolerancia (Q)', 'La tolerancia nunca supera este monto.')}
        </Group>

        <Group legend="Umbrales de coincidencia" hint="Puntaje de 0 a 100 que decide qué hace el sistema con cada par.">
          {field('thresholds.auto', 'Umbral automático', 'Desde este puntaje el par se aprueba solo.')}
          {field('thresholds.suggested', 'Umbral sugerido', 'Desde aquí se propone para revisión. No puede superar el automático.')}
        </Group>

        <Group legend="Plazo de acreditación">
          {field('lagMaxDays', 'Plazo máximo (días hábiles)', 'Días hábiles que puede tardar el banco en acreditar una venta.')}
        </Group>

        <Group legend="Severidad de diferencias" hint="Monto desde el cual una diferencia pasa a cada nivel. Debe cumplirse medio ≤ alto ≤ crítico.">
          {field('severity.medium', 'Media desde (Q)')}
          {field('severity.high', 'Alta desde (Q)')}
          {field('severity.critical', 'Crítica desde (Q)')}
        </Group>

        <div className="flex min-w-0 flex-col gap-3">
          <h3 className="text-sm font-medium">Procesadores de pago</h3>
          {settings.matching.commissions.processors.map((p, i) => (
            <Group key={p.code} legend={p.code}>
              {field(
                `processors.${i}.daysMax` as Name,
                'Días máximos de liquidación',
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
              {field(`processors.${i}.defaultFee.pct` as Name, 'Comisión general (%)', 'Se usa cuando no hay regla específica.')}
              {field(`processors.${i}.defaultFee.fixed` as Name, 'Cargo fijo general (Q)')}
              {checkbox(`processors.${i}.vatEnabled` as Name, 'Cobra IVA sobre la comisión')}
              {field(`processors.${i}.vatRate` as Name, 'IVA sobre la comisión (%)')}
            </Group>
          ))}
        </div>

        <Group legend="Retención de datos">
          {field('retentionMonths', 'Meses de retención', 'Entre 1 y 120 meses.')}
        </Group>
        {reducing && (
          <Alert role="alert">
            <AlertTitle>Reducir la retención borra datos</AlertTitle>
            <AlertDescription>
              <p>
                La purga automática borra definitivamente, con todos sus datos, los períodos cerrados hace más de {parsedMonths}{' '}
                {parsedMonths === 1 ? 'mes' : 'meses'} (hoy: {settings.retention.months}). Los períodos abiertos no se tocan.
              </p>
              <div className="mt-2 flex items-start gap-2">
                <input
                  id={id('ack')}
                  type="checkbox"
                  className="mt-0.5 size-4 accent-primary"
                  checked={ack}
                  onChange={(e) => setAck(e.target.checked)}
                />
                <Label htmlFor={id('ack')}>Entiendo que los períodos cerrados más antiguos se podrán borrar.</Label>
              </div>
            </AlertDescription>
          </Alert>
        )}
      </fieldset>

      {mayEdit && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-muted-foreground">
            Los cambios se aplican en la próxima conciliación; las ya hechas no cambian.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={!isDirty || update.isPending || (reducing && !ack)}>
              {update.isPending ? 'Guardando…' : 'Guardar cambios'}
            </Button>
            {saved && (
              <p role="status" className="text-sm text-muted-foreground">
                Configuración guardada.
              </p>
            )}
          </div>
        </div>
      )}
    </form>
  )
}

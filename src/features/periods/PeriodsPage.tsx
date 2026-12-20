import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { CalendarX, CircleAlert, FileSpreadsheet, Upload } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { EmptyState } from '@/components/EmptyState'
import { StatusBadge } from '@/components/StatusBadge'
import { StatusNote } from '@/components/StatusNote'
import { PERIOD_STATUS, type StatusStyle } from '@/components/status'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button, buttonVariants } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useMe } from '@/features/auth/hooks'
import { canEdit } from '@/features/auth/permissions'
import { reviewKeys, usePeriods } from '@/features/review/api'
import { periodErrorMessage } from '@/features/review/errors'
import { useClosePeriod, useReopenPeriod } from '@/features/review/period-actions'
import { PERIOD_STATUS_LABELS, formatPeriodKey, sortPeriods } from '@/features/review/period-utils'
import { useReviewStore } from '@/features/review/store'
import { useJob } from '@/features/imports/api'
import type { Period } from '@/lib/api-types'

const REASON_MIN = 10
const REASON_MAX = 500
const reopenSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(REASON_MIN, `El motivo debe tener al menos ${REASON_MIN} caracteres.`)
    .max(REASON_MAX, `El motivo admite como máximo ${REASON_MAX} caracteres.`),
})
type ReopenForm = z.infer<typeof reopenSchema>

const dateFmt = new Intl.DateTimeFormat('es-GT', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })
const fmt = (iso?: string) => (iso ? dateFmt.format(new Date(iso)) : null)

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function CloseProgress({ jobId }: { jobId: string }) {
  const qc = useQueryClient()
  const job = useJob(jobId)
  const state = job.data?.state
  const finished = state === 'completed' || state === 'failed'
  useEffect(() => {
    if (finished) {
      void qc.invalidateQueries({ queryKey: reviewKeys.periodsRoot })
      void qc.invalidateQueries({ queryKey: reviewKeys.periodRoot })
    }
  }, [finished, qc])
  const p = job.data?.progress
  let text = 'Cerrando el mes. Puede tardar un momento; esta pantalla se actualiza sola.'
  if (state === 'completed') text = 'Listo, el mes quedó cerrado.'
  else if (state === 'failed') text = 'No se pudo cerrar el mes. Espera unos minutos e inténtalo de nuevo.'
  else if (typeof p?.processed === 'number' && typeof p.total === 'number' && p.total > 0)
    text = `Cerrando el mes: ${p.processed} de ${p.total}.`
  return (
    <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
      {text}
    </p>
  )
}

function CloseConfirm({ period, onDone, onCancel }: { period: Period; onDone: (jobId: string) => void; onCancel: () => void }) {
  const close = useClosePeriod()
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => ref.current?.focus(), [])
  const name = formatPeriodKey(period.key)
  return (
    <div role="group" aria-labelledby={`close-${period.id}`} className="grid gap-3 rounded-lg border bg-muted/40 p-4">
      <h4 id={`close-${period.id}`} ref={ref} tabIndex={-1} className="font-semibold outline-none">
        ¿Cerrar {name}?
      </h4>
      <ul className="grid max-w-[70ch] list-disc gap-1 pl-5 text-sm text-muted-foreground">
        <li>No se podrán cambiar cruces ni subir archivos de este mes.</li>
        <li>Lo que quedó sin pareja pasa al mes siguiente.</li>
        <li>Puedes reabrirlo después, dando un motivo.</li>
      </ul>
      {close.isError && (
        <Alert variant="destructive">
          <AlertDescription>{periodErrorMessage(close.error, 'close')}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={close.isPending}
          onClick={() => close.mutate({ id: period.id, version: period.version }, { onSuccess: (r) => onDone(r.jobId) })}
        >
          {close.isPending ? 'Cerrando…' : 'Sí, cerrar el mes'}
        </Button>
        <Button variant="outline" onClick={onCancel} disabled={close.isPending}>
          Cancelar
        </Button>
      </div>
    </div>
  )
}

function ReopenFormPanel({ period, onDone, onCancel }: { period: Period; onDone: () => void; onCancel: () => void }) {
  const reopen = useReopenPeriod()
  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors },
  } = useForm<ReopenForm>({ resolver: zodResolver(reopenSchema), defaultValues: { reason: '' } })
  useEffect(() => setFocus('reason'), [setFocus])
  const id = `reason-${period.id}`
  const describedBy = errors.reason ? `${id}-help ${id}-err` : `${id}-help`
  return (
    <form
      noValidate
      onSubmit={handleSubmit((v) =>
        reopen.mutate({ id: period.id, version: period.version, reason: v.reason }, { onSuccess: onDone }),
      )}
      className="grid gap-3 rounded-lg border bg-muted/40 p-4"
    >
      <div className="grid gap-1.5">
        <Label htmlFor={id}>Motivo de la reapertura de {formatPeriodKey(period.key)}</Label>
        <Textarea id={id} rows={3} aria-invalid={Boolean(errors.reason)} aria-describedby={describedBy} {...register('reason')} />
        <p id={`${id}-help`} className="max-w-[70ch] text-sm text-muted-foreground">
          Escribe al menos {REASON_MIN} caracteres. Sirve para dejar constancia de por qué se vuelve a abrir. Al reabrirlo,
          habrá que volver a conciliar el mes siguiente.
        </p>
        {errors.reason && (
          <p id={`${id}-err`} role="alert" className="flex items-start gap-1.5 text-sm text-destructive">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {errors.reason.message}
          </p>
        )}
      </div>
      {reopen.isError && (
        <Alert variant="destructive">
          <AlertDescription>{periodErrorMessage(reopen.error, 'reopen')}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={reopen.isPending}>
          {reopen.isPending ? 'Reabriendo…' : 'Reabrir mes'}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel} disabled={reopen.isPending}>
          Cancelar
        </Button>
      </div>
    </form>
  )
}

function PeriodCard({ period, editable }: { period: Period; editable: boolean }) {
  const [mode, setMode] = useState<'idle' | 'close' | 'reopen'>('idle')
  const [jobId, setJobId] = useState<string | null>(null)
  const refocus = useRef(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const setSelectedPeriodId = useReviewStore((s) => s.setSelectedPeriodId)
  const closedAt = fmt(period.closedAt)
  const reopenedAt = fmt(period.reopenedAt)
  const carry = period.carryover
  const style = PERIOD_STATUS[period.status]
  const name = formatPeriodKey(period.key)

  useEffect(() => {
    if (refocus.current && mode === 'idle') {
      refocus.current = false
      triggerRef.current?.focus()
    }
  }, [mode])

  const cancel = () => {
    setMode('idle')
    refocus.current = true
  }
  const trigger = (label: string, to: 'close' | 'reopen') => (
    <Button ref={triggerRef} variant="outline" onClick={() => setMode(to)}>
      {label}
    </Button>
  )

  return (
    <li className="grid gap-3 rounded-xl border bg-card p-4 shadow-card md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">{name}</h3>
        <StatusBadge tone={style.tone} icon={style.icon}>
          {PERIOD_STATUS_LABELS[period.status]}
        </StatusBadge>
      </div>
      <dl className="grid gap-1 text-sm text-muted-foreground">
        {closedAt && (
          <div>
            <dt className="inline">Cerrado el </dt>
            <dd className="inline tabular-nums">{closedAt}</dd>
          </div>
        )}
        {reopenedAt && (
          <div>
            <dt className="inline">Reabierto el </dt>
            <dd className="inline tabular-nums">{reopenedAt}</dd>
          </div>
        )}
        {period.reopenReason && (
          <div>
            <dt className="inline">Motivo de la reapertura: </dt>
            <dd className="inline">{period.reopenReason}</dd>
          </div>
        )}
        {carry && carry.count > 0 && (
          <div>
            <dt className="sr-only">Movimientos al mes siguiente</dt>
            <dd className="tabular-nums">
              {carry.count === 1
                ? '1 movimiento pasó al mes siguiente.'
                : `${carry.count} movimientos pasaron al mes siguiente.`}
            </dd>
          </div>
        )}
      </dl>
      {jobId && <CloseProgress jobId={jobId} />}
      {!jobId && period.status === 'closing' && (
        <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
          Se está cerrando este mes. Puede tardar un momento; esta pantalla se actualiza sola.
        </p>
      )}
      {!jobId && period.status === 'purging' && (
        <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
          Se están borrando los datos de este mes porque ya pasó el tiempo de conservación elegido en Ajustes.
        </p>
      )}
      {editable && mode === 'idle' && period.status === 'open' && <div>{trigger('Cerrar mes', 'close')}</div>}
      {editable && mode === 'idle' && period.status === 'closed' && <div>{trigger('Reabrir', 'reopen')}</div>}
      {editable && mode === 'close' && (
        <CloseConfirm
          period={period}
          onCancel={cancel}
          onDone={(id) => {
            setJobId(id)
            setMode('idle')
          }}
        />
      )}
      {editable && mode === 'reopen' && (
        <ReopenFormPanel period={period} onCancel={cancel} onDone={() => {
          setJobId(null) // el aviso del cierre anterior ya no aplica
          setMode('idle')
        }} />
      )}
      <div>
        <Link
          to="/conciliaciones"
          className={buttonVariants({ variant: 'ghost', className: '-ml-3' })}
          aria-label={`Ver cruces y exportar de ${name}`}
          onClick={() => setSelectedPeriodId(period.id)}
        >
          <FileSpreadsheet aria-hidden="true" className="size-4" />
          Ver cruces y exportar
        </Link>
      </div>
    </li>
  )
}

function Summary({ items }: { items: Period[] }) {
  const open = items.filter((p) => p.status === 'open').length
  const closed = items.filter((p) => p.status === 'closed').length
  const busy = items.length - open - closed
  const style: StatusStyle = busy > 0 ? PERIOD_STATUS.closing : open > 0 ? PERIOD_STATUS.open : PERIOD_STATUS.closed
  const parts = [plural(open, 'mes abierto', 'meses abiertos'), plural(closed, 'cerrado', 'cerrados')]
  if (busy > 0) parts.push(plural(busy, 'en proceso', 'en proceso'))
  return (
    <StatusNote style={style} title={parts.join(', ')}>
      {busy > 0 ? 'Hay un mes en proceso; esta pantalla se actualiza sola.' : 'Revisa cada mes y ciérralo cuando todo esté en orden.'}
    </StatusNote>
  )
}

export function PeriodsPage() {
  const periods = usePeriods()
  const me = useMe()
  const editable = canEdit(me.data?.role)
  const items = sortPeriods(periods.data?.items ?? [])

  let body: React.ReactNode
  if (periods.isError) {
    body = (
      <Alert variant="destructive">
        <AlertTitle>No se pudieron cargar los meses</AlertTitle>
        <AlertDescription className="grid gap-2">
          {periodErrorMessage(periods.error)}
          <Button variant="outline" size="sm" className="w-fit" onClick={() => void periods.refetch()}>
            Reintentar
          </Button>
        </AlertDescription>
      </Alert>
    )
  } else if (periods.isPending) {
    body = (
      <div role="status" aria-busy="true" aria-label="Cargando meses" className="grid gap-4">
        <Skeleton className="h-[72px] w-full rounded-xl" />
        <Skeleton className="h-44 w-full rounded-xl" />
        <Skeleton className="h-44 w-full rounded-xl" />
      </div>
    )
  } else if (items.length === 0) {
    body = (
      <EmptyState
        title="Aún no hay meses."
        icon={CalendarX}
        action={
          <Link to="/cargar" className={buttonVariants()}>
            <Upload aria-hidden="true" className="size-4" />
            Subir archivos
          </Link>
        }
      >
        Los meses aparecen solos cuando subes tus archivos.
      </EmptyState>
    )
  } else {
    body = (
      <>
        <Summary items={items} />
        <ul className="grid gap-4">
          {items.map((p) => (
            <PeriodCard key={p.id} period={p} editable={editable} />
          ))}
        </ul>
      </>
    )
  }

  return (
    <section className="grid gap-4">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold">Meses</h1>
        <p className="max-w-[70ch] text-muted-foreground">
          Cuando un mes está cuadrado, ciérralo: queda protegido y lo que no tuvo pareja pasa al mes siguiente.
        </p>
      </div>
      {!editable && me.data && (
        <StatusNote style={PERIOD_STATUS.closed} title="Solo el propietario puede cerrar o reabrir meses." />
      )}
      {body}
    </section>
  )
}

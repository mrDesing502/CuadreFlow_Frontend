import { useEffect, useRef, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useMe } from '@/features/auth/hooks'
import { canEdit } from '@/features/auth/permissions'
import { reviewKeys, usePeriods } from '@/features/review/api'
import { periodErrorMessage } from '@/features/review/errors'
import { useClosePeriod, useReopenPeriod } from '@/features/review/period-actions'
import { PERIOD_STATUS_LABELS, sortPeriods } from '@/features/review/period-utils'
import { useJob } from '@/features/imports/api'
import type { Period, PeriodStatus } from '@/lib/api-types'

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

const STATUS_VARIANT: Record<PeriodStatus, 'default' | 'secondary' | 'outline'> = {
  open: 'default',
  closing: 'secondary',
  closed: 'outline',
  purging: 'secondary',
}

const dateFmt = new Intl.DateTimeFormat('es-GT', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })
const fmt = (iso?: string) => (iso ? dateFmt.format(new Date(iso)) : null)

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
  let text = 'Cierre en curso…'
  if (state === 'completed') text = 'Cierre completado.'
  else if (state === 'failed') text = `El cierre falló${job.data?.failedReason ? `: ${job.data.failedReason}` : '.'}`
  else if (p) text = `Cierre en curso: ${p.phase} (${p.processed}/${p.total})`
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
  return (
    <div role="group" aria-labelledby={`close-${period.id}`} className="grid gap-3 rounded-lg border bg-muted/40 p-3">
      <h4 id={`close-${period.id}`} ref={ref} tabIndex={-1} className="font-medium outline-none">
        ¿Cerrar el período {period.key}?
      </h4>
      <p className="text-sm text-muted-foreground">
        Se calculará el arrastre al siguiente período y no se admitirán cambios hasta reabrirlo.
      </p>
      {close.isError && (
        <Alert variant="destructive">
          <AlertDescription>{periodErrorMessage(close.error)}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={close.isPending}
          onClick={() => close.mutate({ id: period.id, version: period.version }, { onSuccess: (r) => onDone(r.jobId) })}
        >
          {close.isPending ? 'Cerrando…' : 'Confirmar cierre'}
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
  return (
    <form
      noValidate
      onSubmit={handleSubmit((v) =>
        reopen.mutate({ id: period.id, version: period.version, reason: v.reason }, { onSuccess: onDone }),
      )}
      className="grid gap-3 rounded-lg border bg-muted/40 p-3"
    >
      <div className="grid gap-1.5">
        <Label htmlFor={id}>Motivo de la reapertura de {period.key}</Label>
        <textarea
          id={id}
          rows={3}
          aria-invalid={Boolean(errors.reason)}
          aria-describedby={errors.reason ? `${id}-err` : undefined}
          className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          {...register('reason')}
        />
        {errors.reason && (
          <p id={`${id}-err`} role="alert" className="text-sm text-destructive">
            {errors.reason.message}
          </p>
        )}
      </div>
      {reopen.isError && (
        <Alert variant="destructive">
          <AlertDescription>{periodErrorMessage(reopen.error)}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={reopen.isPending}>
          {reopen.isPending ? 'Reabriendo…' : 'Reabrir período'}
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
  const closedAt = fmt(period.closedAt)
  const reopenedAt = fmt(period.reopenedAt)
  const carry = period.carryover
  return (
    <li className="grid gap-3 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold tabular-nums">{period.key}</h3>
        <Badge variant={STATUS_VARIANT[period.status]}>{PERIOD_STATUS_LABELS[period.status]}</Badge>
      </div>
      <dl className="grid gap-1 text-sm text-muted-foreground">
        {closedAt && (
          <div>
            <dt className="inline">Cerrado el </dt>
            <dd className="inline">{closedAt}</dd>
          </div>
        )}
        {reopenedAt && (
          <div>
            <dt className="inline">Reabierto el </dt>
            <dd className="inline">{reopenedAt}</dd>
          </div>
        )}
        {period.reopenReason && (
          <div>
            <dt className="inline">Motivo de reapertura: </dt>
            <dd className="inline">{period.reopenReason}</dd>
          </div>
        )}
        {carry && carry.count > 0 && (
          <div>
            <dt className="inline">Arrastre al siguiente período: </dt>
            <dd className="inline">{carry.count} registro(s)</dd>
          </div>
        )}
      </dl>
      {jobId && <CloseProgress jobId={jobId} />}
      {!jobId && period.status === 'closing' && (
        <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
          Cierre en curso…
        </p>
      )}
      {editable && mode === 'idle' && period.status === 'open' && (
        <div>
          <Button variant="outline" onClick={() => setMode('close')}>
            Cerrar período
          </Button>
        </div>
      )}
      {editable && mode === 'idle' && period.status === 'closed' && (
        <div>
          <Button variant="outline" onClick={() => setMode('reopen')}>
            Reabrir
          </Button>
        </div>
      )}
      {editable && mode === 'close' && (
        <CloseConfirm
          period={period}
          onCancel={() => setMode('idle')}
          onDone={(id) => {
            setJobId(id)
            setMode('idle')
          }}
        />
      )}
      {editable && mode === 'reopen' && (
        <ReopenFormPanel period={period} onCancel={() => setMode('idle')} onDone={() => setMode('idle')} />
      )}
    </li>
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
        <AlertTitle>No se pudieron cargar los períodos</AlertTitle>
        <AlertDescription>{periodErrorMessage(periods.error)}</AlertDescription>
      </Alert>
    )
  } else if (periods.isPending) {
    body = (
      <div role="status" aria-busy="true" aria-label="Cargando períodos" className="grid gap-3">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
    )
  } else if (items.length === 0) {
    body = (
      <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
        Aún no hay períodos. Se crean al cargar archivos.
      </div>
    )
  } else {
    body = (
      <ul className="grid gap-3">
        {items.map((p) => (
          <PeriodCard key={p.id} period={p} editable={editable} />
        ))}
      </ul>
    )
  }

  return (
    <section className="grid gap-4">
      <h1 className="text-2xl font-semibold">Períodos</h1>
      {!editable && me.data && (
        <p className="text-sm text-muted-foreground">Solo el propietario puede cerrar o reabrir períodos.</p>
      )}
      {body}
    </section>
  )
}

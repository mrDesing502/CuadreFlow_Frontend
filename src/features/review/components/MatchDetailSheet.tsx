import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Eye, TriangleAlert } from 'lucide-react'
import { StatusBadge } from '@/components/StatusBadge'
import { StatusNote } from '@/components/StatusNote'
import { MATCH_STATUS, PERIOD_STATUS } from '@/components/status'
import { TONE_TEXT } from '@/components/tone-classes'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { canEdit } from '@/features/auth/permissions'
import { useMe } from '@/features/auth/hooks'
import {
  isManualBreakdown,
  type Channel,
  type MatchDetail,
  type MatchKind,
  type MatchStatus,
  type PeriodStatus,
  type PublicTransaction,
} from '@/lib/api-types'
import { useMatch, usePatchMatch } from '../api'
import { pickerErrorMessage, reviewErrorMessage } from '../errors'
import { useReviewStore } from '../store'
import { formatCents, formatDay } from './format'
import { PASS_LABELS, STATUS_LABELS } from './match-filters'
import { TransactionPicker, type PickerValue } from './TransactionPicker'
import { validateSelection } from './transaction-selection'
import { Textarea } from '@/components/ui/textarea'

const REASON_MAX = 300
const reasonSchema = z.object({
  reason: z.string().trim().max(REASON_MAX, `Máximo ${REASON_MAX} caracteres.`),
})
type ReasonForm = z.infer<typeof reasonSchema>


/** Confirmar/rechazar solo tienen sentido sobre un match auto o sugerido. */
function canAct(status: MatchStatus) {
  return status === 'auto' || status === 'suggested'
}

/** Medio de pago como lo dice la gente; `unknown` no aporta nada y no se muestra. */
const CHANNEL_LABELS: Partial<Record<Channel, string>> = { cash: 'Efectivo', card: 'Tarjeta', transfer: 'Transferencia', check: 'Cheque' }

function Tx({ tx }: { tx: PublicTransaction }) {
  return (
    <li className="grid gap-0.5 rounded-lg border bg-card p-3 text-sm">
      <div className="flex justify-between gap-2">
        <span className="font-medium tabular-nums">{formatCents(tx.amountCents, tx.currency)}</span>
        <span className="tabular-nums text-muted-foreground">{formatDay(tx.day)}</span>
      </div>
      <span className="break-words text-muted-foreground">
        Fila {tx.rowNo}
        {tx.refRaw ? ` · Ref. ${tx.refRaw}` : ''}
        {tx.channel && CHANNEL_LABELS[tx.channel] ? ` · ${CHANNEL_LABELS[tx.channel]}` : ''}
        {tx.processor ? ` · ${tx.processor}` : ''}
      </span>
      {tx.description && <span className="break-words">{tx.description}</span>}
    </li>
  )
}

function TxList({ title, items }: { title: string; items: PublicTransaction[] }) {
  return (
    <section className="grid gap-2">
      <h3 className="text-sm font-semibold">
        {title} ({items.length})
      </h3>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sin movimientos.</p>
      ) : (
        <ul className="grid gap-2">{items.map((t) => <Tx key={t.id} tx={t} />)}</ul>
      )}
    </section>
  )
}

const KIND_LABELS: Record<MatchKind, string> = {
  '1:1': 'Uno de banco con uno de ventas',
  '1:N': 'Uno de banco con varios de ventas',
  'N:1': 'Varios de banco con uno de ventas',
}

const COMPONENTS = [
  ['amount', 'Monto'],
  ['date', 'Fecha'],
  ['reference', 'Referencia'],
  ['commission', 'Comisión'],
] as const

function Breakdown({ match }: { match: MatchDetail }) {
  const b = match.breakdown
  return (
    <details className="rounded-lg border bg-card p-3">
      <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring">
        Por qué se emparejaron
      </summary>
      {isManualBreakdown(b) ? (
        <p className="mt-2 text-sm text-muted-foreground">
          Cruce manual: lo hizo una persona, por eso no tiene puntos de coincidencia.{b.note ? ` Nota: ${b.note}` : ''}
        </p>
      ) : (
        <div className="mt-2 grid gap-2">
          <dl className="grid gap-1 text-sm">
            {COMPONENTS.map(([key, label]) => {
              const c = b[key]
              return (
                <div key={key} className="flex flex-wrap justify-between gap-2 rounded-md border px-2 py-1">
                  <dt>{label}</dt>
                  <dd className="text-muted-foreground tabular-nums">
                    Similitud {Math.round(c.s * 100)}% · peso {c.weight} · {c.points} puntos{c.detail ? ` · ${c.detail}` : ''}
                  </dd>
                </div>
              )
            })}
          </dl>
          {b.adjustments.length > 0 && (
            <ul className="text-sm text-muted-foreground">
              {b.adjustments.map((a, i) => (
                <li key={i}>
                  Ajuste {a.points > 0 ? '+' : ''}
                  {a.points}: {a.reason}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </details>
  )
}

function Actions({ match, onRematch }: { match: MatchDetail; onRematch?: () => void }) {
  const patch = usePatchMatch()
  const [rejecting, setRejecting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const form = useForm<ReasonForm>({ resolver: zodResolver(reasonSchema), defaultValues: { reason: '' } })
  const enabled = canAct(match.status)
  const busy = patch.isPending

  const onError = (err: unknown) => setError(reviewErrorMessage(err))

  const confirm = () => {
    setError(null)
    patch.mutate({ id: match.id, action: 'confirm', version: match.version }, { onError })
  }
  const reject = form.handleSubmit(({ reason }) => {
    setError(null)
    patch.mutate(
      { id: match.id, action: 'reject', version: match.version, ...(reason ? { reason } : {}) },
      { onError, onSuccess: () => setRejecting(false) },
    )
  })

  return (
    <section className="grid gap-3" aria-label="Acciones de revisión">
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertTitle>No se pudo completar la acción</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {!enabled && (
        <p className="text-sm text-muted-foreground">
          Este cruce ya está {STATUS_LABELS[match.status].toLowerCase()}; no admite más acciones.
        </p>
      )}
      {rejecting ? (
        <form onSubmit={reject} className="grid gap-2" noValidate>
          <p className="rounded-lg border bg-warning p-3 text-sm text-warning-foreground">
            Si lo rechazas, el cruce queda descartado y ya no admite cambios. Sus movimientos vuelven a «Sin pareja» para
            que los emparejes de otra forma, y sus alertas pueden volver a aparecer. Si el sistema había aprendido esta
            referencia, la olvida.
          </p>
          <Label htmlFor="reject-reason">Motivo del rechazo (opcional)</Label>
          <Textarea
            id="reject-reason"
            rows={3}
            maxLength={REASON_MAX}
            aria-invalid={Boolean(form.formState.errors.reason)}
            {...form.register('reason')}
          />
          {form.formState.errors.reason && (
            <p role="alert" className="text-sm text-danger-foreground">
              {form.formState.errors.reason.message}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="destructive" disabled={busy || !enabled}>
              Confirmar rechazo
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setRejecting(false)}>
              Cancelar
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button onClick={confirm} disabled={!enabled || busy}>
            Confirmar
          </Button>
          <Button
            variant="outline"
            className={TONE_TEXT.danger}
            onClick={() => setRejecting(true)}
            disabled={!enabled || busy}
          >
            Rechazar
          </Button>
          {onRematch && (
            <Button variant="ghost" onClick={onRematch} disabled={busy}>
              Cambiar movimientos
            </Button>
          )}
        </div>
      )}
    </section>
  )
}

/** Cambiar movimientos admite auto, sugerido y confirmado (no rechazado). */
function canRematch(status: MatchStatus) {
  return status !== 'rejected'
}

function Rematch({ match, onCancel }: { match: MatchDetail; onCancel: () => void }) {
  const patch = usePatchMatch()
  const setOpenMatchId = useReviewStore((s) => s.setOpenMatchId)
  const [value, setValue] = useState<PickerValue>({ bank: match.bank, sales: match.sales })
  const [error, setError] = useState<string | null>(null)
  const problem = validateSelection(value.bank, value.sales, match)

  const save = () => {
    if (problem) return
    setError(null)
    patch.mutate(
      {
        id: match.id,
        action: 'rematch',
        version: match.version,
        bankTxIds: value.bank.map((t) => t.id),
        salesTxIds: value.sales.map((t) => t.id),
      },
      {
        onSuccess: (m) => {
          onCancel()
          setOpenMatchId(m.id)
        },
        onError: (err) => setError(pickerErrorMessage(err)),
      },
    )
  }

  return (
    <section className="grid gap-4" aria-label="Cambiar movimientos">
      <h3 className="text-sm font-semibold">Cambiar movimientos</h3>
      <p className="text-sm text-muted-foreground">
        Elige otros movimientos para este cruce. Se crea un cruce nuevo, confirmado y hecho a mano; el actual queda rechazado y sus movimientos que no uses vuelven a «Sin pareja».
      </p>
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertTitle>No se pudieron cambiar los movimientos</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <TransactionPicker
        reconciliationId={match.reconciliationId}
        value={value}
        onChange={setValue}
        pinned={{ bank: match.bank, sales: match.sales }}
        current={match}
        layout="stacked"
        disabled={patch.isPending}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={save} disabled={problem !== null || patch.isPending}>
          {patch.isPending ? 'Guardando…' : 'Guardar cambios'}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel} disabled={patch.isPending}>
          Cancelar
        </Button>
      </div>
    </section>
  )
}

function Body({ id, periodStatus }: { id: string; periodStatus?: PeriodStatus }) {
  const match = useMatch(id)
  const me = useMe()
  const [rematching, setRematching] = useState(false)

  if (match.isPending) return <Skeleton className="h-64 w-full" aria-label="Cargando detalle" />
  if (match.isError)
    return (
      <Alert variant="destructive">
        <AlertTitle>No se pudo cargar el detalle</AlertTitle>
        <AlertDescription className="grid gap-2">
          {reviewErrorMessage(match.error)}
          <Button variant="outline" size="sm" className="w-fit" onClick={() => void match.refetch()}>
            Reintentar
          </Button>
        </AlertDescription>
      </Alert>
    )

  const m = match.data
  if (rematching) return <Rematch key={`${m.id}`} match={m} onCancel={() => setRematching(false)} />
  const editable = (!periodStatus || periodStatus === 'open') && canEdit(me.data?.role)
  const style = MATCH_STATUS[m.status]
  const noDiff = m.diffCents === 0
  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <StatusBadge tone={style.tone} icon={style.icon}>
            {STATUS_LABELS[m.status]}
          </StatusBadge>
          <span className="font-medium tabular-nums">Coincidencia: {m.score} de 100</span>
        </div>
        <p className="text-sm text-muted-foreground">
          Cómo se encontró: {PASS_LABELS[m.pass]}. {KIND_LABELS[m.kind]}.
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-2 rounded-lg border bg-card p-3 text-sm">
        <dt className="text-muted-foreground">Banco</dt>
        <dd className="text-right tabular-nums">{formatCents(m.bankAmountCents, m.currency)}</dd>
        <dt className="text-muted-foreground">Ventas</dt>
        <dd className="text-right tabular-nums">{formatCents(m.salesAmountCents, m.currency)}</dd>
        <dt className="text-muted-foreground">Esperado</dt>
        <dd className="text-right tabular-nums">{formatCents(m.expectedCents, m.currency)}</dd>
        <dt className="text-muted-foreground">Diferencia</dt>
        <dd className={`text-right tabular-nums ${noDiff ? '' : `font-semibold ${TONE_TEXT.warning}`}`}>
          {!noDiff && <TriangleAlert aria-hidden="true" className="mr-1 inline size-4 align-text-bottom" />}
          {formatCents(m.diffCents, m.currency)}
          {!noDiff && ' · no cuadra'}
        </dd>
      </dl>
      <TxList title="Movimientos de banco" items={m.bank} />
      <TxList title="Movimientos de ventas" items={m.sales} />
      <Breakdown match={m} />
      <div className="sticky -bottom-4 z-10 -mx-4 -mb-4 border-t bg-background p-4">
        {periodStatus && periodStatus !== 'open' ? (
          <StatusNote style={PERIOD_STATUS.closed} title="Mes cerrado">
            El mes no está abierto; no se puede confirmar ni rechazar.
          </StatusNote>
        ) : canEdit(me.data?.role) ? (
          <Actions
            key={`${m.id}-${m.version}`}
            match={m}
            onRematch={editable && canRematch(m.status) ? () => setRematching(true) : undefined}
          />
        ) : (
          <StatusNote style={{ tone: 'neutral', icon: Eye }} title="Puedes consultar, no cambiar">
            Solo lectura: tu rol no permite confirmar ni rechazar.
          </StatusNote>
        )}
      </div>
    </div>
  )
}

export function MatchDetailSheet({
  matchId,
  onClose,
  periodStatus,
}: {
  matchId: string | null
  onClose: () => void
  periodStatus?: PeriodStatus
}) {
  return (
    <Sheet open={matchId !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-lg overflow-y-auto scroll-pb-40 p-4">
        <SheetHeader className="p-0">
          <SheetTitle>Detalle del cruce</SheetTitle>
          <SheetDescription>Revisa la coincidencia y los movimientos antes de confirmar o rechazar.</SheetDescription>
        </SheetHeader>
        {matchId && <Body id={matchId} periodStatus={periodStatus} />}
      </SheetContent>
    </Sheet>
  )
}

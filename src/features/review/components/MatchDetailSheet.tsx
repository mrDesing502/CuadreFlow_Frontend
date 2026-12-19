import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { canEdit } from '@/features/auth/permissions'
import { useMe } from '@/features/auth/hooks'
import {
  isManualBreakdown,
  type MatchDetail,
  type MatchStatus,
  type PeriodStatus,
  type PublicTransaction,
} from '@/lib/api-types'
import { useMatch, usePatchMatch } from '../api'
import { isVersionConflict, pickerErrorMessage, reviewErrorMessage } from '../errors'
import { useReviewStore } from '../store'
import { formatCents, formatDay } from './format'
import { PASS_LABELS, STATUS_LABELS } from './match-filters'
import { TransactionPicker, type PickerValue } from './TransactionPicker'
import { validateSelection } from './transaction-selection'

const REASON_MAX = 300
const reasonSchema = z.object({
  reason: z.string().trim().max(REASON_MAX, `Máximo ${REASON_MAX} caracteres.`),
})
type ReasonForm = z.infer<typeof reasonSchema>


/** Confirmar/rechazar solo tienen sentido sobre un match auto o sugerido. */
function canAct(status: MatchStatus) {
  return status === 'auto' || status === 'suggested'
}

function Tx({ tx }: { tx: PublicTransaction }) {
  return (
    <li className="grid gap-0.5 rounded-md border p-2 text-sm">
      <div className="flex justify-between gap-2">
        <span className="font-medium">{formatCents(tx.amountCents, tx.currency)}</span>
        <span className="text-muted-foreground">{formatDay(tx.day)}</span>
      </div>
      <span className="text-muted-foreground">
        Fila {tx.rowNo}
        {tx.refRaw ? ` · Ref. ${tx.refRaw}` : ''}
        {tx.channel ? ` · ${tx.channel}` : ''}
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
        <p className="text-sm text-muted-foreground">Sin transacciones.</p>
      ) : (
        <ul className="grid gap-2">{items.map((t) => <Tx key={t.id} tx={t} />)}</ul>
      )}
    </section>
  )
}

const COMPONENTS = [
  ['amount', 'Monto'],
  ['date', 'Fecha'],
  ['reference', 'Referencia'],
  ['commission', 'Comisión'],
] as const

function Breakdown({ match }: { match: MatchDetail }) {
  const b = match.breakdown
  if (isManualBreakdown(b)) {
    return (
      <section className="grid gap-1">
        <h3 className="text-sm font-semibold">Desglose del puntaje</h3>
        <p className="text-sm text-muted-foreground">
          Emparejamiento manual: no tiene componentes de puntaje.{b.note ? ` Nota: ${b.note}` : ''}
        </p>
      </section>
    )
  }
  return (
    <section className="grid gap-2">
      <h3 className="text-sm font-semibold">Desglose del puntaje</h3>
      <dl className="grid gap-1 text-sm">
        {COMPONENTS.map(([key, label]) => {
          const c = b[key]
          return (
            <div key={key} className="flex flex-wrap justify-between gap-2 rounded-md border px-2 py-1">
              <dt>{label}</dt>
              <dd className="text-muted-foreground">
                Similitud {Math.round(c.s * 100)}% · peso {c.weight} · {c.points} pts{c.detail ? ` · ${c.detail}` : ''}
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
    </section>
  )
}

function Actions({ match }: { match: MatchDetail }) {
  const patch = usePatchMatch()
  const [rejecting, setRejecting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const form = useForm<ReasonForm>({ resolver: zodResolver(reasonSchema), defaultValues: { reason: '' } })
  const enabled = canAct(match.status)
  const busy = patch.isPending

  const onError = (err: unknown) =>
    setError(
      isVersionConflict(err)
        ? 'Otro usuario cambió este emparejamiento; se recargó. Revisa los datos e inténtalo de nuevo.'
        : reviewErrorMessage(err),
    )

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
          Este emparejamiento ya está {STATUS_LABELS[match.status].toLowerCase()}; no admite más acciones.
        </p>
      )}
      {rejecting ? (
        <form onSubmit={reject} className="grid gap-2" noValidate>
          <Label htmlFor="reject-reason">Motivo del rechazo (opcional)</Label>
          <textarea
            id="reject-reason"
            rows={3}
            maxLength={REASON_MAX}
            aria-invalid={Boolean(form.formState.errors.reason)}
            className="w-full rounded-lg border bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            {...form.register('reason')}
          />
          {form.formState.errors.reason && (
            <p role="alert" className="text-sm text-destructive">
              {form.formState.errors.reason.message}
            </p>
          )}
          <div className="flex gap-2">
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
          <Button variant="destructive" onClick={() => setRejecting(true)} disabled={!enabled || busy}>
            Rechazar
          </Button>
        </div>
      )}
    </section>
  )
}

/** Rematch admite auto, sugerido y confirmado (no rechazado). */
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
    <section className="grid gap-4" aria-label="Re-emparejar">
      <h3 className="text-sm font-semibold">Re-emparejar</h3>
      <p className="text-sm text-muted-foreground">
        Cambia las transacciones de este emparejamiento. Se creará uno nuevo y el actual quedará reemplazado.
      </p>
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertTitle>No se pudo re-emparejar</AlertTitle>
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
          {patch.isPending ? 'Guardando…' : 'Guardar re-emparejado'}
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
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge>{STATUS_LABELS[m.status]}</Badge>
        <span>Puntaje: {m.score}</span>
        <span>Pasada: {PASS_LABELS[m.pass]}</span>
        <span className="text-muted-foreground">Tipo {m.kind}</span>
      </div>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <dt className="text-muted-foreground">Banco</dt>
        <dd className="text-right">{formatCents(m.bankAmountCents, m.currency)}</dd>
        <dt className="text-muted-foreground">Ventas</dt>
        <dd className="text-right">{formatCents(m.salesAmountCents, m.currency)}</dd>
        <dt className="text-muted-foreground">Esperado</dt>
        <dd className="text-right">{formatCents(m.expectedCents, m.currency)}</dd>
        <dt className="text-muted-foreground">Diferencia</dt>
        <dd className="text-right">{formatCents(m.diffCents, m.currency)}</dd>
      </dl>
      <Breakdown match={m} />
      <TxList title="Transacciones de banco" items={m.bank} />
      <TxList title="Transacciones de ventas" items={m.sales} />
      {periodStatus && periodStatus !== 'open' ? (
        <Alert role="status">
          <AlertTitle>Período cerrado</AlertTitle>
          <AlertDescription>El período no está abierto; no se puede confirmar ni rechazar.</AlertDescription>
        </Alert>
      ) : canEdit(me.data?.role) ? (
        <Actions key={`${m.id}-${m.version}`} match={m} />
      ) : (
        <p className="text-sm text-muted-foreground">Solo lectura: tu rol no permite confirmar ni rechazar.</p>
      )}
      {editable && canRematch(m.status) && (
        <Button variant="outline" className="w-fit" onClick={() => setRematching(true)}>
          Re-emparejar
        </Button>
      )}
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
      <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-lg overflow-y-auto p-4">
        <SheetHeader className="p-0">
          <SheetTitle>Detalle del emparejamiento</SheetTitle>
          <SheetDescription>Revisa el puntaje y las transacciones antes de confirmar o rechazar.</SheetDescription>
        </SheetHeader>
        {matchId && <Body id={matchId} periodStatus={periodStatus} />}
      </SheetContent>
    </Sheet>
  )
}

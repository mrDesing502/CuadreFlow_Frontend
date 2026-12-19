import { useEffect, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useMe } from '@/features/auth/hooks'
import { canEdit } from '@/features/auth/permissions'
import { useCreateManualMatch, usePeriod, usePeriods } from './api'
import { MatchDetailSheet } from './components/MatchDetailSheet'
import { PeriodSelector } from './components/PeriodSelector'
import { TransactionPicker, type PickerValue } from './components/TransactionPicker'
import { NOTE_MAX, noteSchema, validateSelection } from './components/transaction-selection'
import { pickerErrorMessage, reviewErrorMessage } from './errors'
import { useReviewStore } from './store'

const EMPTY: PickerValue = { bank: [], sales: [] }

function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="grid gap-2 rounded-lg border border-dashed p-8 text-center">
      <p className="font-medium">{title}</p>
      {children && <p className="text-sm text-muted-foreground">{children}</p>}
    </div>
  )
}

function ManualMatch({ reconciliationId, canSave }: { reconciliationId: string; canSave: boolean }) {
  const noteId = useId()
  const setOpenMatchId = useReviewStore((s) => s.setOpenMatchId)
  const create = useCreateManualMatch(reconciliationId)
  const [value, setValue] = useState<PickerValue>(EMPTY)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [createdId, setCreatedId] = useState<string | null>(null)

  const problem = validateSelection(value.bank, value.sales)
  const noteCheck = noteSchema.safeParse(note)
  const valid = problem === null && noteCheck.success

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!valid || !canSave) return
    setError(null)
    setCreatedId(null)
    const text = noteCheck.data
    create.mutate(
      {
        bankTxIds: value.bank.map((t) => t.id),
        salesTxIds: value.sales.map((t) => t.id),
        ...(text ? { note: text } : {}),
      },
      {
        onSuccess: (m) => {
          setValue(EMPTY)
          setNote('')
          setCreatedId(m.id)
        },
        onError: (err) => setError(pickerErrorMessage(err)),
      },
    )
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      {createdId && (
        <Alert role="status">
          <AlertTitle>Emparejamiento creado</AlertTitle>
          <AlertDescription className="grid gap-2">
            Las transacciones quedaron emparejadas y salieron de esta lista.
            <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => setOpenMatchId(createdId)}>
              Ver emparejamiento
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertTitle>No se pudo emparejar</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <TransactionPicker reconciliationId={reconciliationId} value={value} onChange={setValue} disabled={!canSave} />
      {canSave && (
        <div className="grid gap-2">
          <Label htmlFor={noteId}>Nota (opcional)</Label>
          <textarea
            id={noteId}
            rows={2}
            maxLength={NOTE_MAX}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            aria-invalid={!noteCheck.success}
            className="w-full rounded-lg border bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          />
          {!noteCheck.success && (
            <p role="alert" className="text-sm text-destructive">
              {noteCheck.error.issues[0]?.message}
            </p>
          )}
          <Button type="submit" className="w-full sm:w-fit" disabled={!valid || create.isPending}>
            {create.isPending ? 'Emparejando…' : 'Emparejar'}
          </Button>
        </div>
      )}
    </form>
  )
}

export function PendingPage() {
  const periodId = useReviewStore((s) => s.selectedPeriodId)
  const periods = usePeriods()
  const openMatchId = useReviewStore((s) => s.openMatchId)
  const setOpenMatchId = useReviewStore((s) => s.setOpenMatchId)
  const me = useMe()
  const periodItems = periods.data?.items ?? []
  const period = usePeriod(periodId)
  const rec = period.data?.counters.reconciliation ?? null
  const reconciliationId = rec?.activeRunId ? rec.id : null
  const isOpen = period.data?.status === 'open'
  const allowed = canEdit(me.data?.role)

  useEffect(() => () => setOpenMatchId(null), [setOpenMatchId])

  let body: React.ReactNode
  if (periods.isError) {
    body = (
      <Alert variant="destructive">
        <AlertTitle>No se pudieron cargar los períodos</AlertTitle>
        <AlertDescription>{reviewErrorMessage(periods.error)}</AlertDescription>
      </Alert>
    )
  } else if (!periods.isPending && periodItems.length === 0) {
    body = <Empty title="Aún no hay períodos.">Crea o carga un período para emparejar movimientos.</Empty>
  } else if (!periodId) {
    body = (
      <Empty title="Aún no hay un período seleccionado.">
        Elige un período en el <Link to="/" className="underline">Tablero</Link>.
      </Empty>
    )
  } else if (period.isPending) {
    body = <Skeleton className="h-48 w-full" aria-label="Cargando período" />
  } else if (period.isError) {
    body = (
      <Alert variant="destructive">
        <AlertTitle>No se pudo cargar el período</AlertTitle>
        <AlertDescription>{reviewErrorMessage(period.error)}</AlertDescription>
      </Alert>
    )
  } else if (!rec) {
    body = (
      <Empty title="Este período aún no tiene una conciliación.">
        Carga los archivos y ejecuta la conciliación.{' '}
        <Link to="/conciliaciones" className="underline">Ir a conciliaciones</Link>
      </Empty>
    )
  } else if (!reconciliationId) {
    body = (
      <Empty title="La conciliación aún no tiene una corrida activa.">
        {rec.runInProgress ? 'Hay una corrida en curso; los pendientes aparecerán cuando termine.' : 'Ejecuta la conciliación para ver los pendientes.'}{' '}
        <Link to="/conciliaciones" className="underline">Ir a conciliaciones</Link>
      </Empty>
    )
  } else {
    body = (
      <div className="grid gap-4">
        <p className="text-sm text-muted-foreground">
          Aquí aparecen todos los movimientos sin emparejar, incluidos cargos bancarios que no generan alerta. Elige de uno a cinco
          de banco y de ventas (1 a 1, 1 a varias o varias a 1) con la misma moneda.
        </p>
        {!isOpen ? (
          <Alert role="status">
            <AlertTitle>Período cerrado</AlertTitle>
            <AlertDescription>El período no está abierto; solo puedes consultar los pendientes.</AlertDescription>
          </Alert>
        ) : !allowed ? (
          <p className="text-sm text-muted-foreground">Solo lectura: tu rol no permite emparejar.</p>
        ) : null}
        <ManualMatch key={reconciliationId} reconciliationId={reconciliationId} canSave={isOpen && allowed} />
      </div>
    )
  }

  return (
    <section className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold">Pendientes</h1>
        {periodItems.length > 0 && <PeriodSelector periods={periodItems} className="w-full sm:w-64" />}
      </div>
      {body}
      <MatchDetailSheet matchId={openMatchId} periodStatus={period.data?.status} onClose={() => setOpenMatchId(null)} />
    </section>
  )
}

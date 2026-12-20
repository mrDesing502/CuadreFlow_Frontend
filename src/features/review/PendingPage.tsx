import { useEffect, useId, useState } from 'react'
import { CalendarDays, CalendarX, CircleCheck, Eye, FileSearch, Hourglass } from 'lucide-react'
import { Link } from 'react-router-dom'
import { EmptyState } from '@/components/EmptyState'
import { StatusNote } from '@/components/StatusNote'
import { PERIOD_STATUS } from '@/components/status'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button, buttonVariants } from '@/components/ui/button'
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
import { Textarea } from '@/components/ui/textarea'

const EMPTY: PickerValue = { bank: [], sales: [] }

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
        <div role="status">
          <StatusNote
            style={{ tone: 'success', icon: CircleCheck }}
            title="Cruce creado"
            action={
              <Button type="button" variant="outline" size="sm" onClick={() => setOpenMatchId(createdId)}>
                Ver cruce
              </Button>
            }
          >
            Los movimientos quedaron emparejados y salieron de esta lista.
          </StatusNote>
        </div>
      )}
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertTitle>No se pudo emparejar</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <TransactionPicker
        reconciliationId={reconciliationId}
        value={value}
        onChange={setValue}
        disabled={!canSave}
        extra={
          canSave && (
            <div className="grid gap-2">
              <Label htmlFor={noteId}>Nota (opcional)</Label>
              <Textarea
                id={noteId}
                rows={2}
                maxLength={NOTE_MAX}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                aria-invalid={!noteCheck.success}
              />
              {!noteCheck.success && (
                <p role="alert" className="text-sm text-danger-foreground">
                  {noteCheck.error.issues[0]?.message}
                </p>
              )}
            </div>
          )
        }
        action={
          canSave && (
            <Button type="submit" className="w-full sm:w-fit" disabled={!valid || create.isPending}>
              {create.isPending ? 'Emparejando…' : 'Emparejar'}
            </Button>
          )
        }
      />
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

  const link = (to: string, label: string) => (
    <Link to={to} className={buttonVariants()}>
      {label}
    </Link>
  )

  let body: React.ReactNode
  if (periods.isError) {
    body = (
      <Alert variant="destructive">
        <AlertTitle>No se pudieron cargar los meses</AlertTitle>
        <AlertDescription>{reviewErrorMessage(periods.error)}</AlertDescription>
      </Alert>
    )
  } else if (!periods.isPending && periodItems.length === 0) {
    body = (
      <EmptyState icon={CalendarX} title="Aún no hay meses." action={link('/cargar', 'Subir archivos')}>
        Sube los archivos de banco y ventas para empezar a emparejar.
      </EmptyState>
    )
  } else if (!periodId) {
    body = (
      <EmptyState icon={CalendarDays} title="Aún no hay un mes seleccionado." action={link('/', 'Ir a Inicio')}>
        Elige un mes arriba o en Inicio.
      </EmptyState>
    )
  } else if (period.isPending) {
    body = <Skeleton className="h-48 w-full" aria-label="Cargando mes" />
  } else if (period.isError) {
    body = (
      <Alert variant="destructive">
        <AlertTitle>No se pudo cargar el mes</AlertTitle>
        <AlertDescription>{reviewErrorMessage(period.error)}</AlertDescription>
      </Alert>
    )
  } else if (!rec) {
    body = (
      <EmptyState icon={FileSearch} title="Este mes aún no tiene una conciliación." action={link('/conciliaciones', 'Revisar cruces')}>
        Sube los archivos y ejecuta la conciliación.
      </EmptyState>
    )
  } else if (!reconciliationId) {
    body = (
      <EmptyState icon={Hourglass} title="La conciliación aún no tiene un resultado listo." action={link('/conciliaciones', 'Revisar cruces')}>
        {rec.runInProgress
          ? 'Hay una conciliación en curso; los movimientos aparecerán cuando termine.'
          : 'Ejecuta la conciliación para ver los movimientos sin pareja.'}
      </EmptyState>
    )
  } else {
    body = (
      <div className="grid gap-4">
        <div className="grid gap-2">
          <p className="max-w-[70ch] text-sm text-muted-foreground">
            Aquí están todos los movimientos sin pareja, incluidos cargos bancarios que no generan alerta. Elige los de banco
            y los de ventas que se corresponden y pulsa «Emparejar».
          </p>
          <details className="max-w-[70ch] rounded-lg border bg-card p-3 text-sm">
            <summary className="min-h-11 cursor-pointer content-center font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring">
              ¿Cómo se empareja?
            </summary>
            <ul className="mt-2 grid list-disc gap-1 pl-5 text-muted-foreground">
              <li>Elige de 1 a 5 movimientos de banco y de 1 a 5 de ventas.</li>
              <li>Todos deben tener la misma moneda.</li>
              <li>Se puede 1 a 1, 1 de banco con varios de ventas, o varios de banco con 1 de ventas.</li>
              <li>No se pueden juntar varios de banco con varios de ventas.</li>
            </ul>
          </details>
        </div>
        {!isOpen ? (
          <StatusNote style={PERIOD_STATUS.closed} title="Mes cerrado">
            El mes no está abierto; solo puedes consultar los movimientos sin pareja.
          </StatusNote>
        ) : !allowed ? (
          <StatusNote style={{ tone: 'neutral', icon: Eye }} title="Puedes consultar, no emparejar">
            Solo lectura: tu rol no permite emparejar.
          </StatusNote>
        ) : null}
        <ManualMatch key={reconciliationId} reconciliationId={reconciliationId} canSave={isOpen && allowed} />
      </div>
    )
  }

  return (
    <section className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold">Sin pareja</h1>
        {periodItems.length > 0 && <PeriodSelector periods={periodItems} className="w-full sm:w-64" />}
      </div>
      {body}
      <MatchDetailSheet matchId={openMatchId} periodStatus={period.data?.status} onClose={() => setOpenMatchId(null)} />
    </section>
  )
}

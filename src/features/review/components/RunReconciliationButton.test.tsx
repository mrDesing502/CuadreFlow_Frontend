import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { server } from '@/test/server'
import { RunReconciliationButton } from './RunReconciliationButton'

const rec = { id: 'r1', activeRunId: 'run1', activeRunStatus: 'done', runInProgress: false, stale: false, staleReason: null }
const detail = (over: { status?: string; imports?: unknown; reconciliation?: unknown } = {}) => ({
  id: 'p1',
  key: '2026-11',
  status: over.status ?? 'open',
  version: 0,
  startsAt: '',
  endsAt: '',
  counters: {
    imports: over.imports ?? { bank: { done: 1 }, sales: { done: 2 } },
    reconciliation: over.reconciliation ?? null,
    alerts: {},
    alertsBySeverity: {},
    reconciledCents: {},
    matches: {},
  },
})
const mockPeriod = (over?: Parameters<typeof detail>[0]) =>
  server.use(http.get('*/api/v1/periods/p1', () => HttpResponse.json({ data: detail(over) })))
const err = (status: number, code: string) =>
  HttpResponse.json({ error: { code, message: 'x', details: [], requestId: 'r' } }, { status })

function setup() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RunReconciliationButton periodId="p1" />
    </QueryClientProvider>,
  )
}

describe('RunReconciliationButton', () => {
  it('crea la conciliación con el periodId', async () => {
    mockPeriod()
    let body: unknown
    server.use(
      http.post('*/api/v1/reconciliations', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ data: { reconciliationId: 'r1', runId: 'run1', jobId: 'j1' } }, { status: 202 })
      }),
      http.get('*/api/v1/jobs/j1', () =>
        HttpResponse.json({
          data: { id: 'j1', queue: 'match', state: 'active', progress: null, resourceId: 'r1', failedReason: null, attemptsMade: 0, finishedAt: null },
        }),
      ),
    )
    setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Conciliar' }))
    await waitFor(() => expect(body).toEqual({ periodId: 'p1' }))
    expect(await screen.findByRole('button', { name: 'Conciliando…' })).toBeDisabled()
  })

  it('reejecuta cuando ya existe y destaca si está desactualizada', async () => {
    mockPeriod({ reconciliation: { ...rec, stale: true, staleReason: 'Importación nueva' } })
    let hit = false
    server.use(
      http.post('*/api/v1/reconciliations/r1/rerun', () => {
        hit = true
        return HttpResponse.json({ data: { reconciliationId: 'r1', runId: 'run2', jobId: 'j2' } }, { status: 202 })
      }),
    )
    setup()
    const btn = await screen.findByRole('button', { name: 'Volver a conciliar' })
    expect(screen.getByText(/Desactualizada: vuelve a conciliar/)).toBeInTheDocument()
    await userEvent.click(btn)
    await waitFor(() => expect(hit).toBe(true))
  })

  it('deshabilitado con motivo si falta banco o ventas', async () => {
    mockPeriod({ imports: { sales: { done: 1 } } })
    setup()
    expect(await screen.findByRole('button', { name: 'Conciliar' })).toBeDisabled()
    expect(screen.getByText('Falta una importación de banco procesada.')).toBeInTheDocument()
  })

  it('deshabilitado si hay corrida en curso o período cerrado', async () => {
    mockPeriod({ reconciliation: { ...rec, runInProgress: true } })
    setup()
    expect(await screen.findByRole('button', { name: 'Conciliando…' })).toBeDisabled()
  })

  it('deshabilitado si el período no está abierto', async () => {
    mockPeriod({ status: 'closed' })
    setup()
    expect(await screen.findByRole('button', { name: 'Conciliar' })).toBeDisabled()
    expect(screen.getByText('El período no está abierto.')).toBeInTheDocument()
  })

  it('muestra el error por code en español', async () => {
    mockPeriod()
    server.use(http.post('*/api/v1/reconciliations', () => err(409, 'CONFLICT')))
    setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Conciliar' }))
    expect(await screen.findByText('Ya hay una conciliación en curso para este período.')).toBeInTheDocument()
  })
})

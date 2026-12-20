import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Period, PublicTransaction } from '@/lib/api-types'
import { server } from '@/test/server'
import { PendingPage } from './PendingPage'
import { useReviewStore } from './store'

const period: Period = { id: 'p1', key: '2026-11', startsAt: '', endsAt: '', status: 'open', version: 0 }
const rec = { id: 'r1', activeRunId: 'run1', activeRunStatus: 'done', runInProgress: false, stale: false, staleReason: null }

const tx = (id: string, source: 'bank' | 'sales', amountCents: number, over: Partial<PublicTransaction> = {}): PublicTransaction => ({
  id,
  source,
  rowNo: 3,
  day: 20_000,
  amountCents,
  currency: 'GTQ',
  refRaw: `REF-${id}`,
  description: null,
  channel: null,
  processor: null,
  ...over,
})

interface Opts {
  role?: 'owner' | 'reviewer'
  status?: Period['status']
  reconciliation?: unknown
  free?: PublicTransaction[]
}

function mock({ role = 'owner', status = 'open', reconciliation = rec, free = [] }: Opts = {}) {
  server.use(
    http.get('*/api/v1/auth/me', () => HttpResponse.json({ data: { id: 'u1', email: 'a@b.c', name: 'A', role } })),
    http.get('*/api/v1/periods', () => HttpResponse.json({ data: { items: [{ ...period, status }], nextCursor: null } })),
    http.get('*/api/v1/periods/:id', () =>
      HttpResponse.json({
        data: {
          ...period,
          status,
          counters: { imports: {}, reconciliation, alerts: {}, alertsBySeverity: {}, matches: {}, reconciledCents: {} },
        },
      }),
    ),
    http.get('*/api/v1/reconciliations/r1/transactions', ({ request }) => {
      const u = new URL(request.url)
      const source = u.searchParams.get('source')
      const q = (u.searchParams.get('q') ?? '').toLowerCase()
      const items = free.filter((t) => t.source === source && (!q || (t.refRaw ?? '').toLowerCase().includes(q)))
      return HttpResponse.json({ data: { items, nextCursor: null } })
    }),
    http.get('*/api/v1/matches/:id', () => HttpResponse.json({ error: { code: 'NOT_FOUND', message: 'x', requestId: 'r' } }, { status: 404 })),
  )
}

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <PendingPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const FREE = [
  tx('b1', 'bank', 10000),
  tx('b2', 'bank', 4000),
  tx('b3', 'bank', 6000),
  tx('s1', 'sales', 10000),
  tx('s2', 'sales', 7000),
]

const pick = async (name: RegExp) => userEvent.click(await screen.findByRole('checkbox', { name }))
const emparejar = () => screen.getByRole('button', { name: 'Emparejar' })

function mockCreate(status = 201, code?: string) {
  const state: { body?: unknown } = {}
  server.use(
    http.post('*/api/v1/reconciliations/r1/matches', async ({ request }) => {
      state.body = await request.json()
      if (code) return HttpResponse.json({ error: { code, message: 'x', requestId: 'r' } }, { status })
      return HttpResponse.json({ data: { id: 'new1' } }, { status })
    }),
  )
  return state
}

beforeEach(() => {
  useReviewStore.setState({ selectedPeriodId: 'p1', openMatchId: null })
})

describe('PendingPage', () => {
  it('empareja 1:1 con el cuerpo exacto, limpia la selección y ofrece ver el cruce', async () => {
    mock({ free: FREE })
    const sent = mockCreate()
    renderPage()
    expect(await screen.findByText(/cargos bancarios que no generan alerta/)).toBeInTheDocument()
    await pick(/REF-b1/)
    await pick(/REF-s1/)
    expect(screen.getByText(/La selección cuadra/)).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText(/Nota/), 'revisado')
    await userEvent.click(emparejar())
    await waitFor(() => expect(sent.body).toEqual({ bankTxIds: ['b1'], salesTxIds: ['s1'], note: 'revisado' }))
    expect(await screen.findByText('Cruce creado')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: /Elegidos/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Ver cruce' }))
    expect(useReviewStore.getState().openMatchId).toBe('new1')
  })

  it('empareja 1:N sin nota y avisa de la diferencia', async () => {
    mock({ free: FREE })
    const sent = mockCreate()
    renderPage()
    await pick(/REF-b1/)
    await pick(/REF-s1/)
    await pick(/REF-s2/)
    expect(screen.getByText(/la diferencia entre banco y ventas no es 0/)).toBeInTheDocument()
    await userEvent.click(emparejar())
    await waitFor(() => expect(sent.body).toEqual({ bankTxIds: ['b1'], salesTxIds: ['s1', 's2'] }))
  })

  it('bloquea N:N', async () => {
    mock({ free: FREE })
    renderPage()
    await pick(/REF-b1/)
    await pick(/REF-b2/)
    await pick(/REF-s1/)
    await pick(/REF-s2/)
    expect(screen.getByText(/no varios de banco con varios de ventas/)).toBeInTheDocument()
    expect(emparejar()).toBeDisabled()
  })

  it('bloquea monedas distintas', async () => {
    mock({ free: [tx('b1', 'bank', 100), tx('s1', 'sales', 100, { currency: 'USD' })] })
    renderPage()
    await pick(/REF-b1/)
    await pick(/REF-s1/)
    expect(screen.getByText(/Todos los movimientos deben tener la misma moneda/)).toBeInTheDocument()
    expect(emparejar()).toBeDisabled()
  })

  it('bloquea más de 5 por lado', async () => {
    const bank = Array.from({ length: 6 }, (_, i) => tx(`b${i}`, 'bank', 100))
    mock({ free: [...bank, tx('s1', 'sales', 600)] })
    renderPage()
    for (let i = 0; i < 6; i++) await pick(new RegExp(`REF-b${i} · Fila`))
    await pick(/REF-s1/)
    expect(screen.getByText(/Máximo 5 movimientos por lado/)).toBeInTheDocument()
    expect(emparejar()).toBeDisabled()
  })

  it('conserva la selección al buscar y quita con el botón', async () => {
    mock({ free: FREE })
    renderPage()
    await pick(/REF-b1/)
    await userEvent.type(screen.getByLabelText('Buscar en banco'), 'b3')
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: /REF-b2/ })).not.toBeInTheDocument())
    const sel = screen.getByRole('list', { name: 'Elegidos de banco' })
    expect(within(sel).getByText(/REF-b1/)).toBeInTheDocument()
    await userEvent.click(within(sel).getByRole('button', { name: /Quitar banco/ }))
    expect(screen.queryByRole('list', { name: 'Elegidos de banco' })).not.toBeInTheDocument()
  })

  it('muestra sin resultados al buscar algo inexistente', async () => {
    mock({ free: FREE })
    renderPage()
    await screen.findByRole('checkbox', { name: /REF-b1/ })
    await userEvent.type(screen.getByLabelText('Buscar en banco'), 'zzz')
    expect(await screen.findByText('Sin resultados para la búsqueda.')).toBeInTheDocument()
  })

  it('el resumen cambia de estado: sin elegir, cuadra, diferencia y no válido', async () => {
    mock({ free: FREE })
    renderPage()
    await screen.findByRole('checkbox', { name: /REF-b1/ })
    const resumen = () => screen.getByRole('group', { name: 'Resumen de la selección' })
    expect(resumen()).toHaveTextContent('Elige al menos un movimiento')
    expect(resumen().querySelector('[data-tone="neutral"]')).not.toBeNull()
    await pick(/REF-b1/)
    await pick(/REF-s1/)
    expect(resumen().querySelector('[data-tone="success"]')).not.toBeNull()
    await pick(/REF-s2/)
    expect(resumen().querySelector('[data-tone="warning"]')).not.toBeNull()
    await pick(/REF-b2/)
    expect(resumen().querySelector('[data-tone="danger"]')).not.toBeNull()
  })

  it('cuenta lo cargado y explica cómo se empareja', async () => {
    mock({ free: FREE })
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Movimientos de banco' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Movimientos de ventas' })).toBeInTheDocument()
    expect(await screen.findByText('3 en total · Elegidos 0 de 5')).toBeInTheDocument()
    expect(screen.getByText('¿Cómo se empareja?')).toBeInTheDocument()
  })

  it('estado vacío sin pendientes', async () => {
    mock({ free: [] })
    renderPage()
    expect(await screen.findByText('No quedan movimientos de banco sin pareja.')).toBeInTheDocument()
    expect(screen.getByText('No quedan movimientos de ventas sin pareja.')).toBeInTheDocument()
  })

  it('error de carga permite reintentar', async () => {
    mock({ free: FREE })
    server.use(
      http.get('*/api/v1/reconciliations/r1/transactions', () =>
        HttpResponse.json({ error: { code: 'SERVICE_UNAVAILABLE', message: 'x', requestId: 'r' } }, { status: 503 }),
      ),
    )
    renderPage()
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Reintentar' })).toHaveLength(2))
  })

  it.each([
    ['INVALID_STATE', 409, /ya pertenece a otro cruce activo/],
    ['PERIOD_CLOSED', 409, /mes está cerrado/],
  ])('error %s muestra mensaje y conserva la selección', async (code, status, text) => {
    mock({ free: FREE })
    mockCreate(status, code)
    renderPage()
    await pick(/REF-b1/)
    await pick(/REF-s1/)
    await userEvent.click(emparejar())
    expect(await screen.findByText(text)).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Elegidos de banco' })).toBeInTheDocument()
  })

  it('reviewer ve las listas pero no puede guardar', async () => {
    mock({ role: 'reviewer', free: FREE })
    renderPage()
    expect(await screen.findByText(/Solo lectura/)).toBeInTheDocument()
    expect(await screen.findByRole('checkbox', { name: /REF-b1/ })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Emparejar' })).not.toBeInTheDocument()
  })

  it('período cerrado no ofrece acciones', async () => {
    mock({ status: 'closed', free: FREE })
    renderPage()
    expect(await screen.findByText('Mes cerrado')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Emparejar' })).not.toBeInTheDocument()
  })

  it('sin conciliación o sin corrida activa', async () => {
    mock({ reconciliation: null })
    renderPage()
    expect(await screen.findByText('Este mes aún no tiene una conciliación.')).toBeInTheDocument()
  })

  it('sin corrida activa', async () => {
    mock({ reconciliation: { ...rec, activeRunId: null, runInProgress: false } })
    renderPage()
    expect(await screen.findByText('La conciliación aún no tiene un resultado listo.')).toBeInTheDocument()
  })

  it('sin períodos', async () => {
    server.use(http.get('*/api/v1/periods', () => HttpResponse.json({ data: { items: [], nextCursor: null } })))
    renderPage()
    expect(await screen.findByText('Aún no hay meses.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Subir archivos' })).toHaveAttribute('href', '/cargar')
  })
})

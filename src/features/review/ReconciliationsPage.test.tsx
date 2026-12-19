import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { MatchListItem } from '@/lib/api-types'
import { server } from '@/test/server'
import { ReconciliationsPage } from './ReconciliationsPage'
import { useReviewStore } from './store'

beforeAll(() => {
  // jsdom no mide: el virtualizador necesita altura/anchura del contenedor.
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 600 })
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 1000 })
  HTMLElement.prototype.getBoundingClientRect = () =>
    ({ width: 1000, height: 600, top: 0, left: 0, right: 1000, bottom: 600, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect
})

const item = (id: string, over: Partial<MatchListItem> = {}): MatchListItem => ({
  id,
  kind: '1:1',
  pass: 'P2',
  status: 'suggested',
  score: 80,
  bankTxIds: ['b'],
  salesTxIds: ['s'],
  bankAmountCents: 123456,
  salesAmountCents: 123400,
  diffCents: 56,
  dayDiff: 1,
  refBank: `REF-${id}`,
  refSales: null,
  version: 1,
  ...over,
})

const period = (reconciliation: unknown) => ({
  id: 'p1',
  key: '2026-11',
  status: 'open',
  version: 0,
  startsAt: '',
  endsAt: '',
  counters: { imports: {}, reconciliation, alerts: {}, alertsBySeverity: {}, matches: {}, reconciledCents: {} },
})
const rec = { id: 'r1', activeRunId: 'run1', activeRunStatus: 'done', runInProgress: false, stale: false, staleReason: null }

function Loc() {
  return <output data-testid="loc">{useLocation().search}</output>
}

function setup(path = '/conciliaciones') {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <ReconciliationsPage />
        <Loc />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const periodItem = (id: string, key: string) => ({ ...period(null), id, key })

function mockPeriods(ids: [string, string][] = [['p1', '2026-11']]) {
  server.use(
    http.get('*/api/v1/periods', () =>
      HttpResponse.json({ data: { items: ids.map(([id, key]) => periodItem(id, key)), nextCursor: null } }),
    ),
  )
}

function mockPeriod(reconciliation: unknown = rec) {
  server.use(http.get('*/api/v1/periods/p1', () => HttpResponse.json({ data: period(reconciliation) })))
}

beforeEach(() => {
  useReviewStore.setState({ selectedPeriodId: 'p1', openMatchId: null })
  mockPeriods()
})
afterEach(() => sessionStorage.clear())

describe('ReconciliationsPage', () => {
  it('sin período seleccionado enlaza al Tablero', () => {
    useReviewStore.setState({ selectedPeriodId: null })
    mockPeriods([])
    setup()
    expect(screen.getByRole('heading', { name: 'Conciliaciones' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Tablero' })).toHaveAttribute('href', '/')
  })

  it('sin conciliación muestra estado vacío', async () => {
    mockPeriod(null)
    setup()
    expect(await screen.findByText(/aún no tiene una conciliación/i)).toBeInTheDocument()
  })

  it('sin corrida activa muestra estado vacío', async () => {
    mockPeriod({ ...rec, activeRunId: null, activeRunStatus: null })
    setup()
    expect(await screen.findByText(/aún no tiene una conciliación/i)).toBeInTheDocument()
  })

  it('renderiza filas con montos y estado en español', async () => {
    mockPeriod()
    server.use(
      http.get('*/api/v1/reconciliations/r1/matches', () =>
        HttpResponse.json({ data: { items: [item('m1'), item('m2', { status: 'confirmed' })], nextCursor: null } }),
      ),
    )
    setup()
    expect(await screen.findAllByTestId('match-row')).toHaveLength(2)
    const table = screen.getByRole('table')
    expect(within(table).getByText('Sugerido')).toBeInTheDocument()
    expect(within(table).getByText('Confirmado')).toBeInTheDocument()
    expect(within(table).getAllByText(/1,234\.56/).length).toBeGreaterThan(0)
    expect(table).toHaveAttribute('aria-rowcount', '3')
  })

  it('estado vacío de filtros y error con reintento', async () => {
    mockPeriod()
    server.use(http.get('*/api/v1/reconciliations/r1/matches', () => HttpResponse.json({ data: { items: [], nextCursor: null } })))
    setup()
    expect(await screen.findByText(/no hay conciliaciones que coincidan/i)).toBeInTheDocument()
  })

  it('muestra error de carga', async () => {
    mockPeriod()
    server.use(
      http.get('*/api/v1/reconciliations/r1/matches', () =>
        HttpResponse.json({ error: { code: 'NOT_FOUND', message: 'x' } }, { status: 404 }),
      ),
    )
    setup()
    expect(await screen.findByText(/no se pudieron cargar/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
  })

  it('los filtros cambian la query string y se envían al servidor', async () => {
    mockPeriod()
    const seen: URL[] = []
    server.use(
      http.get('*/api/v1/reconciliations/r1/matches', ({ request }) => {
        seen.push(new URL(request.url))
        return HttpResponse.json({ data: { items: [item('m1')], nextCursor: null } })
      }),
    )
    setup()
    await screen.findAllByTestId('match-row')
    const user = userEvent.setup()
    await user.selectOptions(screen.getByLabelText('Estado'), 'confirmed')
    await waitFor(() => expect(screen.getByTestId('loc')).toHaveTextContent('status=confirmed'))
    await user.type(screen.getByLabelText('Score mínimo'), '70')
    await user.click(screen.getByRole('button', { name: 'Aplicar score' }))
    await user.selectOptions(screen.getByLabelText('Orden'), '-score')
    await waitFor(() => expect(screen.getByTestId('loc')).toHaveTextContent('sort=-score'))
    const last = seen[seen.length - 1]!
    expect(last.searchParams.get('status')).toBe('confirmed')
    expect(last.searchParams.get('minScore')).toBe('70')
    expect(last.searchParams.get('sort')).toBe('-score')
  })

  it('valida el rango de score', async () => {
    mockPeriod()
    server.use(http.get('*/api/v1/reconciliations/r1/matches', () => HttpResponse.json({ data: { items: [item('m1')], nextCursor: null } })))
    setup()
    await screen.findAllByTestId('match-row')
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Score máximo'), '150')
    await user.click(screen.getByRole('button', { name: 'Aplicar score' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/entre 0 y 100/)
    expect(screen.getByTestId('loc')).not.toHaveTextContent('maxScore')
  })

  it('lee filtros iniciales de la URL', async () => {
    mockPeriod()
    let url: URL | undefined
    server.use(
      http.get('*/api/v1/reconciliations/r1/matches', ({ request }) => {
        url = new URL(request.url)
        return HttpResponse.json({ data: { items: [item('m1')], nextCursor: null } })
      }),
    )
    setup('/conciliaciones?pass=P1&minScore=abc')
    await screen.findAllByTestId('match-row')
    expect(url?.searchParams.get('pass')).toBe('P1')
    expect(url?.searchParams.has('minScore')).toBe(false)
  })

  it('carga más por cursor', async () => {
    mockPeriod()
    const cursors: (string | null)[] = []
    server.use(
      http.get('*/api/v1/reconciliations/r1/matches', ({ request }) => {
        const c = new URL(request.url).searchParams.get('cursor')
        cursors.push(c)
        return HttpResponse.json({
          data: c ? { items: [item('m3')], nextCursor: null } : { items: [item('m1'), item('m2')], nextCursor: 'c2' },
        })
      }),
    )
    setup()
    await waitFor(() => expect(screen.getAllByTestId('match-row').length).toBe(3))
    expect(cursors).toContain('c2')
    expect(screen.queryByRole('button', { name: 'Cargar más' })).not.toBeInTheDocument()
  })

  it('clic y Enter en una fila actualizan el store', async () => {
    mockPeriod()
    server.use(
      http.get('*/api/v1/reconciliations/r1/matches', () =>
        HttpResponse.json({ data: { items: [item('m1'), item('m2')], nextCursor: null } }),
      ),
      // El panel de detalle se abre al fijar openMatchId.
      http.get('*/api/v1/matches/:id', () => HttpResponse.json({ error: { code: 'NOT_FOUND', message: 'x', requestId: 'r' } }, { status: 404 })),
      http.get('*/api/v1/auth/me', () => HttpResponse.json({ data: { id: 'u', email: 'a@b.c', name: 'A', role: 'reviewer' } })),
    )
    setup()
    const rows = await screen.findAllByTestId('match-row')
    const user = userEvent.setup()
    await user.click(rows[0]!)
    expect(useReviewStore.getState().openMatchId).toBe('m1')
    rows[1]!.focus()
    await user.keyboard('{Enter}')
    expect(useReviewStore.getState().openMatchId).toBe('m2')
  })

  it('cambiar de período recarga los matches del nuevo período', async () => {
    mockPeriods([['p1', '2026-11'], ['p2', '2026-10']])
    mockPeriod()
    server.use(
      http.get('*/api/v1/periods/p2', () =>
        HttpResponse.json({ data: { ...period({ ...rec, id: 'r2' }), id: 'p2', key: '2026-10' } }),
      ),
      http.get('*/api/v1/reconciliations/r1/matches', () => HttpResponse.json({ data: { items: [item('m1')], nextCursor: null } })),
      http.get('*/api/v1/reconciliations/r2/matches', () =>
        HttpResponse.json({ data: { items: [item('n1'), item('n2')], nextCursor: null } }),
      ),
    )
    setup()
    expect(await screen.findAllByTestId('match-row')).toHaveLength(1)
    await userEvent.setup().selectOptions(screen.getByLabelText('Período'), 'p2')
    await waitFor(() => expect(screen.getAllByTestId('match-row')).toHaveLength(2))
    expect(useReviewStore.getState().selectedPeriodId).toBe('p2')
  })
})

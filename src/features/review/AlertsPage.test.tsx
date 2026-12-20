import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import type { AlertListItem, Period } from '@/lib/api-types'
import { server } from '@/test/server'
import { AlertsPage } from './AlertsPage'
import { useReviewStore } from './store'

const period: Period = { id: 'p1', key: '2026-11', startsAt: '', endsAt: '', status: 'open', version: 0 }
const rec = { id: 'r1', activeRunId: 'run1', activeRunStatus: 'done', runInProgress: false, stale: false, staleReason: null }

function mock(periods: Period[], alerts: Record<string, number>, reconciliation: unknown = null, bySeverity: Record<string, number> = {}) {
  server.use(
    http.get('*/api/v1/periods', () => HttpResponse.json({ data: { items: periods, nextCursor: null } })),
    http.get('*/api/v1/periods/:id', () =>
      HttpResponse.json({
        data: {
          ...period,
          counters: { imports: {}, reconciliation, alerts, alertsBySeverity: bySeverity, matches: {}, reconciledCents: {} },
        },
      }),
    ),
  )
}

const alert = (id: string, over: Partial<AlertListItem> = {}): AlertListItem => ({
  id,
  type: 'duplicado',
  severity: 'critical',
  amountCents: 150000,
  currency: 'GTQ',
  day: 20_000, // 04/10/2024
  reason: { code: 'DUP', message: `Motivo ${id}` },
  carried: false,
  matchId: null,
  transactions: [
    {
      id: `t-${id}`,
      source: 'bank',
      rowNo: 4,
      day: 20_000,
      amountCents: 150000,
      currency: 'GTQ',
      refRaw: `REF-${id}`,
      description: null,
      channel: null,
      processor: null,
    },
  ],
  ...over,
})

function Loc() {
  return <output data-testid="loc">{useLocation().search}</output>
}

function renderPage(path = '/alertas') {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <AlertsPage />
        <Loc />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const count = (label: string) =>
  within(screen.getByRole('list', { name: 'Alertas por tipo' }))
    .getByText(label, { selector: 'span' })
    .closest('li')
    ?.querySelectorAll('span')[1]?.textContent

beforeEach(() => {
  useReviewStore.setState({ selectedPeriodId: null, openMatchId: null })
  sessionStorage.clear()
})

describe('AlertsPage', () => {
  it('muestra conteos por tipo y ausentes en 0', async () => {
    mock([period], { duplicado: 2, venta_sin_cobro: 1 })
    useReviewStore.setState({ selectedPeriodId: 'p1' })
    renderPage()
    await screen.findByRole('list', { name: 'Alertas por tipo', hidden: true })
    expect(count('Duplicado')).toBe('2')
    expect(count('Venta sin cobro')).toBe('1')
    expect(count('Monto alterado')).toBe('0')
    expect(screen.getByText('Tienes 3 alertas abiertas')).toBeInTheDocument()
    expect(await screen.findByText(/aún no tiene una conciliación activa/)).toBeInTheDocument()
  })

  it('sin meses muestra estado vacío', async () => {
    mock([], {})
    renderPage()
    expect(await screen.findByText('Aún no hay meses.')).toBeInTheDocument()
  })

  it('sin corrida activa muestra estado vacío', async () => {
    mock([period], {}, { ...rec, activeRunId: null, activeRunStatus: null })
    useReviewStore.setState({ selectedPeriodId: 'p1' })
    renderPage()
    expect(await screen.findByText(/aún no tiene una conciliación activa/)).toBeInTheDocument()
  })

  it('renderiza filas con severidad, motivo, fecha, monto, referencia y Del mes anterior', async () => {
    mock([period], { duplicado: 2 }, rec)
    server.use(
      http.get('*/api/v1/reconciliations/r1/alerts', () =>
        HttpResponse.json({
          data: { items: [alert('a1'), alert('a2', { severity: 'low', carried: true })], nextCursor: null },
        }),
      ),
    )
    useReviewStore.setState({ selectedPeriodId: 'p1' })
    renderPage()
    const table = await screen.findByRole('table')
    const rows = within(table).getAllByRole('row')
    expect(rows).toHaveLength(3)
    const first = within(rows[1] as HTMLElement)
    expect(first.getByText('Crítica')).toBeInTheDocument()
    expect(first.getByText('Motivo a1')).toBeInTheDocument()
    expect(first.getByText('04/10/2024')).toBeInTheDocument()
    expect(first.getByText(/1.?500[.,]00/)).toBeInTheDocument()
    expect(first.getByText('REF-a1')).toBeInTheDocument()
    expect(first.queryByText('Del mes anterior')).toBeNull()
    expect(within(rows[2] as HTMLElement).getByText('Del mes anterior')).toBeInTheDocument()
    expect(within(rows[2] as HTMLElement).getByText('Baja')).toBeInTheDocument()
  })

  it('filtros: cambian la URL y la petición; los inválidos se descartan', async () => {
    mock([period], { duplicado: 1 }, rec)
    const seen: URL[] = []
    server.use(
      http.get('*/api/v1/reconciliations/r1/alerts', ({ request }) => {
        seen.push(new URL(request.url))
        return HttpResponse.json({ data: { items: [alert('a1')], nextCursor: null } })
      }),
    )
    useReviewStore.setState({ selectedPeriodId: 'p1' })
    renderPage('/alertas?type=nada&severity=high')
    await screen.findByRole('table')
    expect(screen.getByLabelText('Severidad')).toHaveValue('high')
    expect(screen.getByLabelText('Tipo')).toHaveValue('')
    expect(seen[0]?.searchParams.get('type')).toBeNull()
    expect(seen[0]?.searchParams.get('severity')).toBe('high')

    await userEvent.selectOptions(screen.getByLabelText('Tipo'), 'duplicado')
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('?severity=high&type=duplicado'))
    await waitFor(() => expect(seen.at(-1)?.searchParams.get('type')).toBe('duplicado'))
    expect(seen.at(-1)?.searchParams.get('severity')).toBe('high')
  })

  it('sin resultados con filtros', async () => {
    mock([period], { duplicado: 1 }, rec)
    server.use(
      http.get('*/api/v1/reconciliations/r1/alerts', () =>
        HttpResponse.json({ data: { items: [], nextCursor: null } }),
      ),
    )
    useReviewStore.setState({ selectedPeriodId: 'p1' })
    renderPage('/alertas?severity=low')
    expect(await screen.findByText('No hay alertas que coincidan.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Quitar filtros' }))
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe(''))
  })

  it('sin alertas abiertas', async () => {
    mock([period], {}, rec)
    server.use(
      http.get('*/api/v1/reconciliations/r1/alerts', () =>
        HttpResponse.json({ data: { items: [], nextCursor: null } }),
      ),
    )
    useReviewStore.setState({ selectedPeriodId: 'p1' })
    renderPage()
    expect(await screen.findByText('Todo en orden por aquí.')).toBeInTheDocument()
    expect(screen.getByText('No hay alertas abiertas')).toBeInTheDocument()
  })

  it('Cargar más usa el cursor', async () => {
    mock([period], { duplicado: 3 }, rec)
    const cursors: (string | null)[] = []
    server.use(
      http.get('*/api/v1/reconciliations/r1/alerts', ({ request }) => {
        const c = new URL(request.url).searchParams.get('cursor')
        cursors.push(c)
        return HttpResponse.json({
          data: c
            ? { items: [alert('a3')], nextCursor: null }
            : { items: [alert('a1'), alert('a2')], nextCursor: 'next' },
        })
      }),
    )
    useReviewStore.setState({ selectedPeriodId: 'p1' })
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Cargar más' }))
    await screen.findByText('Motivo a3')
    expect(cursors).toEqual([null, 'next'])
    expect(screen.queryByRole('button', { name: 'Cargar más' })).toBeNull()
  })

  it('error con Reintentar', async () => {
    mock([period], { duplicado: 1 }, rec)
    let fail = true
    server.use(
      http.get('*/api/v1/reconciliations/r1/alerts', () =>
        fail
          ? HttpResponse.json({ error: { code: 'FORBIDDEN', message: 'x' } }, { status: 403 })
          : HttpResponse.json({ data: { items: [alert('a1')], nextCursor: null } }),
      ),
    )
    useReviewStore.setState({ selectedPeriodId: 'p1' })
    renderPage()
    expect(await screen.findByText('No se pudieron cargar las alertas')).toBeInTheDocument()
    fail = false
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Motivo a1')).toBeInTheDocument()
  })

  it('Ver cruce abre el detalle del cruce', async () => {
    mock([period], { duplicado: 1 }, rec)
    server.use(
      http.get('*/api/v1/reconciliations/r1/alerts', () =>
        HttpResponse.json({ data: { items: [alert('a1', { matchId: 'm7' }), alert('a2')], nextCursor: null } }),
      ),
      http.get('*/api/v1/matches/m7', () => HttpResponse.json({ error: { code: 'NOT_FOUND', message: 'x' } }, { status: 404 })),
    )
    useReviewStore.setState({ selectedPeriodId: 'p1' })
    renderPage()
    const buttons = await screen.findAllByRole('button', { name: /Ver cruce/ })
    expect(buttons).toHaveLength(1)
    await userEvent.click(buttons[0] as HTMLElement)
    expect(useReviewStore.getState().openMatchId).toBe('m7')
    expect(await screen.findByRole('dialog', { name: 'Detalle del cruce' })).toBeInTheDocument()
  })

  it('la nota nombra la severidad más grave y las cifras filtran', async () => {
    mock([period], { duplicado: 1 }, rec, { critical: 1, low: 2 })
    const seen: URL[] = []
    server.use(
      http.get('*/api/v1/reconciliations/r1/alerts', ({ request }) => {
        seen.push(new URL(request.url))
        return HttpResponse.json({ data: { items: [alert('a1')], nextCursor: null } })
      }),
    )
    useReviewStore.setState({ selectedPeriodId: 'p1' })
    renderPage()
    expect(await screen.findByText('Tienes 1 alerta abierta')).toBeInTheDocument()
    expect(screen.getByText(/Empieza por las críticas/)).toBeInTheDocument()
    const low = await screen.findByRole('button', { name: /Baja/ })
    expect(low).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(low)
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe('?severity=low'))
    expect(screen.getByRole('button', { name: /Baja/ })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(seen.at(-1)?.searchParams.get('severity')).toBe('low'))
    await userEvent.click(screen.getByRole('button', { name: /Baja/ }))
    await waitFor(() => expect(screen.getByTestId('loc').textContent).toBe(''))
  })

  it('en móvil muestra tarjetas en lugar de tabla', async () => {
    const original = window.matchMedia
    window.matchMedia = ((q: string) => ({
      matches: true,
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia
    try {
      mock([period], { duplicado: 1 }, rec)
      server.use(
        http.get('*/api/v1/reconciliations/r1/alerts', () =>
          HttpResponse.json({ data: { items: [alert('a1', { matchId: 'm1' })], nextCursor: null } }),
        ),
      )
      useReviewStore.setState({ selectedPeriodId: 'p1' })
      renderPage()
      const list = await screen.findByRole('list', { name: 'Alertas abiertas' })
      expect(screen.queryByRole('table')).toBeNull()
      expect(within(list).getByText('Motivo a1')).toBeInTheDocument()
      expect(within(list).getByRole('button', { name: /Ver cruce/ })).toBeInTheDocument()
    } finally {
      window.matchMedia = original
    }
  })
})

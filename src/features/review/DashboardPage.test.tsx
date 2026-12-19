import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { createQueryClient } from '@/lib/query-client'
import type { Period, PeriodCounters, PeriodDetail } from '@/lib/api-types'
import { server } from '@/test/server'
import { DashboardPage } from './DashboardPage'
import { useReviewStore } from './store'

const period = (id: string, key: string): Period => ({
  id,
  key,
  startsAt: '',
  endsAt: '',
  status: 'open',
  version: 0,
})
const counters = (over: Partial<PeriodCounters> = {}): PeriodCounters => ({
  imports: {},
  reconciliation: null,
  alerts: {},
  alertsBySeverity: {},
  reconciledCents: {},
  matches: {},
  ...over,
})
const rec = (over: Partial<NonNullable<PeriodCounters['reconciliation']>> = {}) => ({
  id: 'r1',
  activeRunId: 'run1',
  activeRunStatus: 'done',
  runInProgress: false,
  stale: false,
  staleReason: null,
  ...over,
})

function mock(periods: Period[], byId: Record<string, PeriodCounters | undefined>) {
  server.use(
    http.get('*/api/v1/periods', () => HttpResponse.json({ data: { items: periods, nextCursor: null } })),
    http.get('*/api/v1/periods/:id', ({ params }) => {
      const id = params.id as string
      const p = periods.find((x) => x.id === id)
      return HttpResponse.json({ data: { ...(p as Period), counters: byId[id] ?? counters() } satisfies PeriodDetail })
    }),
  )
}

function renderPage() {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const stat = (label: string) => screen.getByText(label).closest('div')?.querySelector('dd')?.textContent

beforeEach(() => {
  useReviewStore.setState({ selectedPeriodId: null, openMatchId: null })
  sessionStorage.clear()
})

describe('DashboardPage', () => {
  it('calcula KPIs y trata contadores ausentes como 0', async () => {
    mock([period('p1', '2026-11')], {
      p1: counters({
        reconciliation: rec(),
        matches: { auto: 6, confirmed: 2, suggested: 1, rejected: 1 },
        alerts: { duplicado: 2, venta_sin_cobro: 1 },
        alertsBySeverity: { critical: 1, high: 2 },
        reconciledCents: { GTQ: 123450, USD: 5000 },
      }),
    })
    renderPage()
    await screen.findByText('Estado de la conciliación')
    expect(stat('% conciliado')).toBe('80%')
    expect(stat('Sugeridos')).toBe('1')
    expect(stat('Duplicado')).toBe('2')
    expect(stat('Monto alterado')).toBe('0')
    expect(stat('Total de alertas')).toBe('3')
    const money = screen.getByText('Monto conciliado').closest('div') as HTMLElement
    expect(money.textContent).toMatch(/1.?234[.,]50/)
    expect(money.textContent).toMatch(/50[.,]00/)
    const sev = (name: string) => screen.getByRole('link', { name: new RegExp(`^${name}`) })
    expect(sev('Crítica')).toHaveAttribute('href', '/alertas?severity=critical')
    expect(sev('Crítica').textContent).toContain('1')
    expect(sev('Alta')).toHaveAttribute('href', '/alertas?severity=high')
    expect(sev('Alta').textContent).toContain('2')
    expect(sev('Media')).toHaveAttribute('href', '/alertas?severity=medium')
    expect(sev('Media').textContent).toContain('0')
    expect(sev('Baja')).toHaveAttribute('href', '/alertas?severity=low')
    expect(screen.getByText('Lista')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Revisar conciliaciones' })).toHaveAttribute('href', '/conciliaciones')
  })

  it('sin matches muestra — y sin conciliación', async () => {
    mock([period('p1', '2026-11')], { p1: counters() })
    renderPage()
    await screen.findByText('Sin conciliación')
    expect(stat('% conciliado')).toBe('—')
    expect(stat('Automáticos')).toBe('0')
    expect(stat('Monto conciliado')).toMatch(/^Q.?0[.,]00$/)
  })

  it('muestra conciliación desactualizada con su motivo e imports', async () => {
    mock([period('p1', '2026-11')], {
      p1: counters({
        reconciliation: rec({ stale: true, staleReason: 'Nuevo import de banco' }),
        imports: { bank: { done: 2, failed: 1 } },
      }),
    })
    renderPage()
    expect(await screen.findByText('Desactualizada')).toBeInTheDocument()
    expect(screen.getByText('Nuevo import de banco')).toBeInTheDocument()
    expect(screen.getByText('2 listos, 1 con error')).toBeInTheDocument()
    expect(screen.getByText('Sin archivos')).toBeInTheDocument()
  })

  it('muestra corrida en curso', async () => {
    mock([period('p1', '2026-11')], { p1: counters({ reconciliation: rec({ runInProgress: true }) }) })
    renderPage()
    expect(await screen.findByText('Corrida en curso')).toBeInTheDocument()
  })

  it('sin períodos enlaza a /cargar', async () => {
    mock([], {})
    renderPage()
    expect(await screen.findByRole('link', { name: 'Ir a cargar archivos' })).toHaveAttribute('href', '/cargar')
  })

  it('error de API muestra el mensaje', async () => {
    server.use(
      http.get('*/api/v1/periods', () =>
        HttpResponse.json({ error: { code: 'FORBIDDEN', message: 'x' } }, { status: 403 }),
      ),
    )
    renderPage()
    expect(await screen.findByText('No tienes permiso para esta acción.')).toBeInTheDocument()
  })

  it('preselecciona el más reciente y cambia de período', async () => {
    mock([period('p1', '2026-10'), period('p2', '2026-11')], {
      p1: counters({ matches: { auto: 1 } }),
      p2: counters({ matches: { auto: 1, rejected: 1 } }),
    })
    renderPage()
    const select = await screen.findByLabelText('Período')
    await waitFor(() => expect(select).toHaveValue('p2'))
    await waitFor(() => expect(stat('% conciliado')).toBe('50%'))
    await userEvent.selectOptions(select, 'p1')
    await waitFor(() => expect(stat('% conciliado')).toBe('100%'))
    expect(useReviewStore.getState().selectedPeriodId).toBe('p1')
  })
})

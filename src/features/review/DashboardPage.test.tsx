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

const period = (id: string, key: string, status: Period['status'] = 'open'): Period => ({
  id,
  key,
  startsAt: '',
  endsAt: '',
  status,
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

function mock(periods: Period[], byId: Record<string, PeriodCounters | undefined>, role: 'owner' | 'reviewer' = 'owner') {
  server.use(
    http.get('*/api/v1/auth/me', () =>
      HttpResponse.json({ data: { id: 'u1', businessId: 'b1', email: 'a@b.co', name: 'Ana', role } }),
    ),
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

const done = { bank: { done: 1 }, sales: { done: 1 } }
const mainLinks = (prefix: string) =>
  screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith(prefix))

beforeEach(() => {
  useReviewStore.setState({ selectedPeriodId: null, openMatchId: null })
  sessionStorage.clear()
})

describe('DashboardPage', () => {
  it('muestra avance, monto por moneda y la barra con alternativa accesible', async () => {
    mock([period('p1', '2026-11')], {
      p1: counters({
        imports: done,
        reconciliation: rec(),
        matches: { auto: 6, confirmed: 2, suggested: 1, rejected: 1 },
        reconciledCents: { GTQ: 123450, USD: 5000 },
      }),
    })
    renderPage()
    expect(await screen.findByText('80%')).toBeInTheDocument()
    expect(screen.getByText('8 de 10 cruces listos')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /8 listos, 1 por revisar y 1 rechazado, de 10 cruces/ })).toBeInTheDocument()
    const dt = screen.getByText('Monto conciliado')
    expect(dt.tagName).toBe('DT')
    expect(dt.nextElementSibling?.tagName).toBe('DD')
    const money = dt.closest('dl') as HTMLElement
    expect(money.textContent).toMatch(/1.?234[.,]50/)
    expect(money.textContent).toMatch(/50[.,]00/)
  })

  it('sin cruces muestra — y monto en cero', async () => {
    mock([period('p1', '2026-11')], { p1: counters() })
    renderPage()
    expect(await screen.findByText('Sin cruces todavía')).toBeInTheDocument()
    expect(screen.getByText('—')).toBeInTheDocument()
    expect(screen.getByText('Monto conciliado').nextElementSibling?.textContent).toMatch(/^Q.?0[.,]00$/)
  })

  it('no tiene el botón antiguo «Revisar conciliaciones»', async () => {
    mock([period('p1', '2026-11')], { p1: counters() })
    renderPage()
    await screen.findByText('Tu siguiente paso')
    expect(screen.queryByRole('link', { name: 'Revisar conciliaciones' })).toBeNull()
  })

  it('cuenta cruces por estado y tiene exactamente 4 enlaces de severidad', async () => {
    mock([period('p1', '2026-11')], {
      p1: counters({
        imports: done,
        reconciliation: rec(),
        matches: { auto: 6, suggested: 1 },
        alertsBySeverity: { critical: 1, high: 2 },
      }),
    })
    renderPage()
    await screen.findByText('Cruces por estado')
    expect(screen.getByText('Automáticos').nextElementSibling?.textContent).toBe('6')
    expect(screen.getByText('Rechazados').nextElementSibling?.textContent).toBe('0')
    expect(mainLinks('/alertas?severity=')).toHaveLength(4)
    const sev = (name: string) => screen.getByRole('link', { name: new RegExp(`^${name}`) })
    expect(sev('Crítica')).toHaveAttribute('href', '/alertas?severity=critical')
    expect(sev('Crítica').textContent).toContain('1')
    expect(sev('Alta').textContent).toContain('2')
    expect(sev('Baja')).toHaveAttribute('href', '/alertas?severity=low')
  })

  describe('siguiente paso', () => {
    it('sin archivos: subirlos', async () => {
      mock([period('p1', '2026-11')], { p1: counters() })
      renderPage()
      expect(await screen.findByText('Sube los archivos del mes')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Subir archivos' })).toHaveAttribute('href', '/cargar')
    })

    it('archivos listos y sin conciliar: botón Conciliar', async () => {
      mock([period('p1', '2026-11')], { p1: counters({ imports: done }) })
      renderPage()
      expect(await screen.findByText('Ya puedes conciliar el mes')).toBeInTheDocument()
      expect(screen.getAllByRole('button', { name: 'Conciliar' })).toHaveLength(1)
    })

    it('sugeridos como propietario: revisar cruces', async () => {
      mock([period('p1', '2026-11')], {
        p1: counters({ imports: done, reconciliation: rec(), matches: { auto: 1, suggested: 2 } }),
      })
      renderPage()
      expect(await screen.findByText('Hay 2 cruces por revisar')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Revisar cruces' })).toHaveAttribute(
        'href',
        '/conciliaciones?status=suggested',
      )
    })

    it('revisor: no ve acción de revisar ni de cerrar', async () => {
      mock(
        [period('p1', '2026-11')],
        { p1: counters({ imports: done, reconciliation: rec(), matches: { auto: 1, suggested: 2 } }) },
        'reviewer',
      )
      renderPage()
      expect(await screen.findByText('Quedan 2 cruces por revisar')).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Revisar cruces' })).toBeNull()
      expect(screen.queryByRole('link', { name: 'Cerrar el mes' })).toBeNull()
    })

    it('mes cerrado: aviso neutro', async () => {
      mock([period('p1', '2026-11', 'closed')], { p1: counters({ imports: done, reconciliation: rec() }) })
      renderPage()
      expect(await screen.findByText('Este mes está cerrado')).toBeInTheDocument()
    })
  })

  it('con archivos fallidos avisa sin bloquear y enlaza a /cargar', async () => {
    mock([period('p1', '2026-11')], {
      p1: counters({ imports: { bank: { done: 1, failed: 1 }, sales: { done: 1 } }, reconciliation: rec() }),
    })
    renderPage()
    const link = await screen.findByRole('link', { name: 'Ir a subir archivos' })
    expect(link).toHaveAttribute('href', '/cargar')
    expect(screen.getByText('1 archivo no se pudo leer.')).toBeInTheDocument()
    expect(screen.getByText('Tu siguiente paso')).toBeInTheDocument()
  })

  it('el desglose está cerrado por defecto y muestra alertas, archivos y estado', async () => {
    mock([period('p1', '2026-11')], {
      p1: counters({
        imports: { bank: { done: 2, failed: 1 } },
        reconciliation: rec({ stale: true, staleReason: 'Nuevo archivo de banco' }),
        alerts: { duplicado: 2, venta_sin_cobro: 1 },
      }),
    })
    renderPage()
    const summary = await screen.findByText('Ver desglose')
    const details = summary.closest('details') as HTMLDetailsElement
    expect(details.open).toBe(false)
    await userEvent.click(summary)
    expect(details.open).toBe(true)
    expect(screen.getByText('Total de alertas').nextElementSibling?.textContent).toBe('3')
    expect(screen.getByText('Duplicado').nextElementSibling?.textContent).toBe('2')
    expect(screen.getByText('2 listos')).toBeInTheDocument()
    expect(screen.getByText('1 con error')).toBeInTheDocument()
    expect(screen.getByText('Sin archivos')).toBeInTheDocument()
    expect(screen.getByText('Desactualizada')).toBeInTheDocument()
    expect(screen.getByText('Nuevo archivo de banco')).toBeInTheDocument()
  })

  it('«Volver a conciliar» queda fuera del desglose', async () => {
    mock([period('p1', '2026-11')], {
      p1: counters({ imports: done, reconciliation: rec(), matches: { auto: 1 } }),
    })
    renderPage()
    const btn = await screen.findByRole('button', { name: 'Volver a conciliar' })
    expect(btn.closest('details')).toBeNull()
  })

  it('sin meses muestra estado vacío con botón a /cargar', async () => {
    mock([], {})
    renderPage()
    expect(await screen.findByRole('link', { name: 'Subir archivos' })).toHaveAttribute('href', '/cargar')
    expect(screen.getByText(/Todavía no hay datos/)).toBeInTheDocument()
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

  it('preselecciona el más reciente y cambia de mes', async () => {
    mock([period('p1', '2026-10'), period('p2', '2026-11')], {
      p1: counters({ matches: { auto: 1 } }),
      p2: counters({ matches: { auto: 1, rejected: 1 } }),
    })
    renderPage()
    const select = await screen.findByLabelText('Mes')
    await waitFor(() => expect(select).toHaveValue('p2'))
    expect(await screen.findByText('50%')).toBeInTheDocument()
    await userEvent.selectOptions(select, 'p1')
    expect(await screen.findByText('100%')).toBeInTheDocument()
    expect(useReviewStore.getState().selectedPeriodId).toBe('p1')
  })
})

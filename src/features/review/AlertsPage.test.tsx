import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { createQueryClient } from '@/lib/query-client'
import type { Period, PeriodCounters } from '@/lib/api-types'
import { server } from '@/test/server'
import { AlertsPage } from './AlertsPage'
import { useReviewStore } from './store'

const period: Period = { id: 'p1', key: '2026-11', startsAt: '', endsAt: '', status: 'open', version: 0 }

function mock(periods: Period[], alerts: PeriodCounters['alerts']) {
  server.use(
    http.get('*/api/v1/periods', () => HttpResponse.json({ data: { items: periods, nextCursor: null } })),
    http.get('*/api/v1/periods/:id', () =>
      HttpResponse.json({ data: { ...period, counters: { imports: {}, reconciliation: null, alerts, matches: {} } } }),
    ),
  )
}

function renderPage() {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter>
        <AlertsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const count = (label: string) => within(screen.getByText(label).closest('li') as HTMLElement).getAllByText(/^\d+$/)[0]?.textContent

beforeEach(() => {
  useReviewStore.setState({ selectedPeriodId: null, openMatchId: null })
  sessionStorage.clear()
})

describe('AlertsPage', () => {
  it('muestra conteos por tipo, ausentes en 0 y el aviso', async () => {
    mock([period], { duplicado: 2, venta_sin_cobro: 1 })
    useReviewStore.setState({ selectedPeriodId: 'p1' })
    renderPage()
    await screen.findByText('Duplicado')
    expect(count('Duplicado')).toBe('2')
    expect(count('Venta sin cobro')).toBe('1')
    expect(count('Monto alterado')).toBe('0')
    expect(screen.getByText(/Total de alertas/).textContent).toContain('3')
    expect(screen.getByText(/endpoint de backend que aún no existe/)).toBeInTheDocument()
  })

  it('sin períodos muestra estado vacío', async () => {
    mock([], {})
    renderPage()
    expect(await screen.findByText('Aún no hay períodos.')).toBeInTheDocument()
  })
})

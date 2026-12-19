import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import type { MatchDetail, PublicTransaction } from '@/lib/api-types'
import { server } from '@/test/server'
import { useReviewStore } from '../store'
import { MatchDetailSheet } from './MatchDetailSheet'

const tx = (id: string, source: 'bank' | 'sales', amountCents: number): PublicTransaction => ({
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
})

const comp = { weight: 40, s: 1, points: 40 }
const detail = (over: Partial<MatchDetail> = {}): MatchDetail => ({
  id: 'm1',
  kind: '1:1',
  pass: 'P2',
  status: 'suggested',
  score: 82,
  bankTxIds: ['b1'],
  salesTxIds: ['s1'],
  bankAmountCents: 150000,
  salesAmountCents: 150000,
  diffCents: 0,
  dayDiff: 0,
  refBank: null,
  refSales: null,
  version: 3,
  reconciliationId: 'r1',
  expectedCents: 150000,
  currency: 'GTQ',
  interchangeable: false,
  alternatives: 0,
  reviewedAt: null,
  breakdown: {
    amount: comp,
    date: { ...comp, weight: 20, points: 15, s: 0.75 },
    reference: comp,
    commission: comp,
    adjustments: [],
  },
  bank: [tx('b1', 'bank', 150000)],
  sales: [tx('s1', 'sales', 150000)],
  ...over,
})

const user = (role: 'owner' | 'reviewer') => ({ id: 'u1', email: 'a@b.c', name: 'A', role })

function mockMe(role: 'owner' | 'reviewer') {
  server.use(http.get('*/api/v1/auth/me', () => HttpResponse.json({ data: user(role) })))
}
function mockMatch(m: MatchDetail) {
  server.use(http.get('*/api/v1/matches/m1', () => HttpResponse.json({ data: m })))
}

function setup(periodStatus?: 'open' | 'closed' | 'closing' | 'purging') {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MatchDetailSheet matchId="m1" periodStatus={periodStatus} onClose={() => useReviewStore.getState().setOpenMatchId(null)} />
    </QueryClientProvider>,
  )
}

beforeEach(() => useReviewStore.setState({ openMatchId: 'm1' }))

describe('MatchDetailSheet', () => {
  it('período cerrado oculta Confirmar/Rechazar y avisa', async () => {
    mockMe('owner')
    mockMatch(detail())
    setup('closed')
    expect(await screen.findByText('Período cerrado')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Confirmar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Rechazar' })).not.toBeInTheDocument()
  })

  it('período abierto mantiene las acciones', async () => {
    mockMe('owner')
    mockMatch(detail())
    setup('open')
    expect(await screen.findByRole('button', { name: 'Confirmar' })).toBeEnabled()
  })

  it('muestra estado, puntaje, desglose automático y transacciones', async () => {
    mockMe('owner')
    mockMatch(detail())
    setup()
    expect(await screen.findByText('Puntaje: 82')).toBeInTheDocument()
    expect(screen.getByText('Sugerido')).toBeInTheDocument()
    expect(screen.getByText('Fecha')).toBeInTheDocument()
    expect(screen.getByText(/Similitud 75%/)).toBeInTheDocument()
    expect(screen.getByText('Transacciones de banco (1)')).toBeInTheDocument()
    expect(screen.getByText('Transacciones de ventas (1)')).toBeInTheDocument()
    expect(screen.getByText(/Ref\. REF-b1/)).toBeInTheDocument()
    expect(screen.getByText(/Re-emparejar no está disponible/)).toBeInTheDocument()
  })

  it('breakdown manual indica que no tiene componentes', async () => {
    mockMe('owner')
    mockMatch(detail({ pass: 'manual', breakdown: { manual: true, note: 'hecho a mano' } }))
    setup()
    expect(await screen.findByText(/Emparejamiento manual/)).toBeInTheDocument()
    expect(screen.queryByText('Comisión')).not.toBeInTheDocument()
  })

  it('confirma enviando la versión', async () => {
    mockMe('owner')
    mockMatch(detail())
    let body: unknown
    server.use(
      http.patch('*/api/v1/matches/m1', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ data: { ...detail(), status: 'confirmed' } })
      }),
    )
    setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Confirmar' }))
    await waitFor(() => expect(body).toEqual({ action: 'confirm', version: 3 }))
  })

  it('rechaza con motivo', async () => {
    mockMe('owner')
    mockMatch(detail())
    let body: unknown
    server.use(
      http.patch('*/api/v1/matches/m1', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ data: { ...detail(), status: 'rejected' } })
      }),
    )
    setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Rechazar' }))
    await userEvent.type(screen.getByLabelText(/Motivo del rechazo/), 'Monto distinto')
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar rechazo' }))
    await waitFor(() => expect(body).toEqual({ action: 'reject', version: 3, reason: 'Monto distinto' }))
  })

  it('409 CONFLICT muestra aviso de recarga', async () => {
    mockMe('owner')
    mockMatch(detail())
    server.use(
      http.patch('*/api/v1/matches/m1', () =>
        HttpResponse.json({ error: { code: 'CONFLICT', message: 'x', requestId: 'r' } }, { status: 409 }),
      ),
    )
    setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Confirmar' }))
    expect(await screen.findByText(/Otro usuario cambió este emparejamiento; se recargó/)).toBeInTheDocument()
  })

  it('reviewer ve solo lectura', async () => {
    mockMe('reviewer')
    mockMatch(detail())
    setup()
    expect(await screen.findByText(/Solo lectura/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Confirmar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Rechazar' })).not.toBeInTheDocument()
  })

  it('acciones deshabilitadas si el match ya está confirmado', async () => {
    mockMe('owner')
    mockMatch(detail({ status: 'confirmed' }))
    setup()
    expect(await screen.findByRole('button', { name: 'Confirmar' })).toBeDisabled()
  })

  it('error de carga muestra alerta', async () => {
    mockMe('owner')
    server.use(http.get('*/api/v1/matches/m1', () => HttpResponse.json({ error: { code: 'NOT_FOUND', message: 'x', requestId: 'r' } }, { status: 404 })))
    setup()
    expect(await screen.findByText('No se pudo cargar el detalle')).toBeInTheDocument()
  })
})

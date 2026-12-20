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
    expect(await screen.findByText('Mes cerrado')).toBeInTheDocument()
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
    expect(await screen.findByText('Coincidencia: 82 de 100')).toBeInTheDocument()
    expect(screen.getByText('Sugerido').closest('[data-slot="status-badge"]')).toHaveAttribute('data-tone', 'warning')
    expect(screen.getByText('Fecha')).toBeInTheDocument()
    expect(screen.getByText(/Similitud 75%/)).toBeInTheDocument()
    expect(screen.getByText('Movimientos de banco (1)')).toBeInTheDocument()
    expect(screen.getByText('Movimientos de ventas (1)')).toBeInTheDocument()
    expect(screen.getByText(/Ref\. REF-b1/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cambiar movimientos' })).toBeInTheDocument()
  })

  it('el medio de pago sale en español y «unknown» no se muestra', async () => {
    mockMe('owner')
    mockMatch(detail({
      bank: [{ ...tx('b1', 'bank', 150000), channel: 'transfer' }],
      sales: [{ ...tx('s1', 'sales', 150000), channel: 'unknown' }],
    }))
    setup()
    expect(await screen.findByText(/Ref\. REF-b1 · Transferencia$/)).toBeInTheDocument()
    expect(screen.getByText(/Ref\. REF-s1$/)).toBeInTheDocument()
  })

  it('al rechazar explica la consecuencia antes de confirmar', async () => {
    mockMe('owner')
    mockMatch(detail())
    setup()
    expect(screen.queryByText(/vuelven a «Sin pareja»/)).not.toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: 'Rechazar' }))
    expect(screen.getByText(/vuelven a «Sin pareja»/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirmar rechazo' })).toBeInTheDocument()
  })

  it('muestra la diferencia con aviso solo si no es 0', async () => {
    mockMe('owner')
    mockMatch(detail({ diffCents: 500 }))
    setup()
    expect(await screen.findByText(/no cuadra/)).toBeInTheDocument()
  })

  it('breakdown manual indica que no tiene componentes', async () => {
    mockMe('owner')
    mockMatch(detail({ pass: 'manual', breakdown: { manual: true, note: 'hecho a mano' } }))
    setup()
    expect(await screen.findByText(/Cruce manual/)).toBeInTheDocument()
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
    expect(await screen.findByText(/Otra persona modificó este cruce; se recargó/)).toBeInTheDocument()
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

  describe('cambiar movimientos', () => {
    const free = [tx('b9', 'bank', 150000), tx('s9', 'sales', 150000)]
    function mockFree(items: PublicTransaction[] = free) {
      server.use(
        http.get('*/api/v1/reconciliations/r1/transactions', ({ request }) => {
          const source = new URL(request.url).searchParams.get('source')
          return HttpResponse.json({ data: { items: items.filter((t) => t.source === source), nextCursor: null } })
        }),
      )
    }
    function mockPatch(status = 200, code?: string) {
      const state: { body?: unknown } = {}
      server.use(
        http.patch('*/api/v1/matches/m1', async ({ request }) => {
          state.body = await request.json()
          if (code) return HttpResponse.json({ error: { code, message: 'x', requestId: 'r' } }, { status })
          return HttpResponse.json({ data: { ...detail({ id: 'm2' }), replacedMatchId: 'm1' } })
        }),
      )
      return state
    }
    const openRematch = async () => {
      await userEvent.click(await screen.findByRole('button', { name: 'Cambiar movimientos' }))
      await screen.findByRole('checkbox', { name: /REF-b1/ })
    }

    it('precarga las actuales, envía el cuerpo y abre el match nuevo', async () => {
      mockMe('owner')
      mockMatch(detail())
      mockFree()
      const sent = mockPatch()
      setup()
      await openRematch()
      expect(screen.getByRole('checkbox', { name: /REF-b1/ })).toBeChecked()
      expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled() // mismo conjunto
      expect(screen.getByText(/mismo conjunto/)).toBeInTheDocument()
      await userEvent.click(screen.getByRole('checkbox', { name: /REF-b1/ })) // quitar
      await userEvent.click(screen.getByRole('checkbox', { name: /REF-b9/ }))
      await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
      await waitFor(() =>
        expect(sent.body).toEqual({ action: 'rematch', version: 3, bankTxIds: ['b9'], salesTxIds: ['s1'] }),
      )
      await waitFor(() => expect(useReviewStore.getState().openMatchId).toBe('m2'))
    })

    it('Cancelar vuelve al detalle', async () => {
      mockMe('owner')
      mockMatch(detail())
      mockFree()
      setup()
      await openRematch()
      await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
      expect(await screen.findByText('Coincidencia: 82 de 100')).toBeInTheDocument()
    })

    it.each([
      ['CONFLICT', 409, /Otro usuario cambió este cruce/],
      ['INVALID_STATE', 409, /ya pertenece a otro cruce activo/],
      ['PERIOD_CLOSED', 409, /mes está cerrado/],
    ])('error %s muestra mensaje', async (code, status, text) => {
      mockMe('owner')
      mockMatch(detail())
      mockFree()
      mockPatch(status, code)
      setup()
      await openRematch()
      await userEvent.click(screen.getByRole('checkbox', { name: /REF-b1/ }))
      await userEvent.click(screen.getByRole('checkbox', { name: /REF-b9/ }))
      await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
      expect(await screen.findByText(text)).toBeInTheDocument()
    })

    it('reviewer y período cerrado no ven el botón', async () => {
      mockMe('reviewer')
      mockMatch(detail())
      setup()
      await screen.findByText(/Solo lectura/)
      expect(screen.queryByRole('button', { name: 'Cambiar movimientos' })).not.toBeInTheDocument()
    })

    it('período cerrado no ve el botón', async () => {
      mockMe('owner')
      mockMatch(detail())
      setup('closed')
      await screen.findByText('Mes cerrado')
      expect(screen.queryByRole('button', { name: 'Cambiar movimientos' })).not.toBeInTheDocument()
    })
  })

  it('el motivo de rechazo admite máximo 300 caracteres', async () => {
    mockMe('owner')
    mockMatch(detail())
    setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Rechazar' }))
    expect(screen.getByLabelText(/Motivo del rechazo/)).toHaveAttribute('maxlength', '300')
  })
})

import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Period, Role } from '@/lib/api-types'
import { renderApp } from '@/test/render-app'
import { server } from '@/test/server'

const open: Period = { id: 'p2', key: '2026-11', startsAt: '', endsAt: '', status: 'open', version: 4 }
const closed: Period = {
  id: 'p1',
  key: '2026-10',
  startsAt: '',
  endsAt: '',
  status: 'closed',
  version: 7,
  closedAt: '2026-11-02T10:00:00Z',
  reopenReason: 'Corrección de montos',
}
const err = (status: number, code: string) =>
  HttpResponse.json({ error: { code, message: 'x', details: [], requestId: 'r' } }, { status })

function mock(role: Role, periods: Period[] = [closed, open]) {
  server.use(
    http.get('*/api/v1/auth/me', () => HttpResponse.json({ data: { id: 'u', businessId: 'b', email: 'a@b.c', name: 'A', role } })),
    http.get('*/api/v1/periods', () => HttpResponse.json({ data: { items: periods, nextCursor: null } })),
  )
}

beforeEach(() => sessionStorage.clear())

describe('PeriodsPage', () => {
  it('reviewer ve la lista sin acciones', async () => {
    mock('reviewer')
    renderApp('/periodos')
    expect(await screen.findByText('2026-11')).toBeInTheDocument()
    expect(screen.getByText('Abierto')).toBeInTheDocument()
    expect(screen.getByText('Cerrado')).toBeInTheDocument()
    expect(screen.getByText('Corrección de montos')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /cerrar período|reabrir/i })).not.toBeInTheDocument()
  })

  it('owner cierra y ve el estado cerrando', async () => {
    mock('owner')
    let body: unknown
    server.use(
      http.post('*/api/v1/periods/p2/close', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ data: { period: { ...open, status: 'closing' }, jobId: 'close-p2-v4' } }, { status: 202 })
      }),
      http.get('*/api/v1/jobs/:id', () =>
        HttpResponse.json({
          data: { id: 'close-p2-v4', queue: 'q', state: 'active', progress: null, resourceId: null, failedReason: null, attemptsMade: 1, finishedAt: null },
        }),
      ),
    )
    renderApp('/periodos')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Cerrar período' }))
    await user.click(screen.getByRole('button', { name: 'Confirmar cierre' }))
    await waitFor(() => expect(body).toEqual({ version: 4 }))
    expect(await screen.findByText('Cierre en curso…')).toBeInTheDocument()
  })

  it('INVALID_STATE al cerrar muestra el mensaje', async () => {
    mock('owner')
    server.use(http.post('*/api/v1/periods/p2/close', () => err(409, 'INVALID_STATE')))
    renderApp('/periodos')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Cerrar período' }))
    await user.click(screen.getByRole('button', { name: 'Confirmar cierre' }))
    expect(await screen.findByText(/conciliación terminada/)).toBeInTheDocument()
  })

  it('409 CONFLICT al cerrar pide recargar', async () => {
    mock('owner')
    server.use(http.post('*/api/v1/periods/p2/close', () => err(409, 'CONFLICT')))
    renderApp('/periodos')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Cerrar período' }))
    await user.click(screen.getByRole('button', { name: 'Confirmar cierre' }))
    expect(await screen.findByText(/cambió desde que lo cargaste/)).toBeInTheDocument()
  })

  it('reabrir: motivo corto da error Zod y válido envía', async () => {
    mock('owner')
    let body: unknown
    server.use(
      http.post('*/api/v1/periods/p1/reopen', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ data: { ...closed, status: 'open' } })
      }),
    )
    renderApp('/periodos')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Reabrir' }))
    const box = screen.getByLabelText(/Motivo de la reapertura/)
    expect(box).toHaveFocus()
    await user.type(box, 'corto')
    await user.click(screen.getByRole('button', { name: 'Reabrir período' }))
    expect(await screen.findByText(/al menos 10 caracteres/)).toBeInTheDocument()
    expect(body).toBeUndefined()
    await user.clear(box)
    await user.type(box, 'Motivo suficientemente largo')
    await user.click(screen.getByRole('button', { name: 'Reabrir período' }))
    await waitFor(() => expect(body).toEqual({ version: 7, reason: 'Motivo suficientemente largo' }))
    await waitFor(() =>
      expect(within(document.body).queryByLabelText(/Motivo de la reapertura/)).not.toBeInTheDocument(),
    )
  })
})

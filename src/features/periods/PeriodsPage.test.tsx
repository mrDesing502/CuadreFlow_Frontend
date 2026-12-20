import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { useReviewStore } from '@/features/review/store'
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

beforeEach(() => {
  sessionStorage.clear()
  useReviewStore.getState().setSelectedPeriodId(null)
})

describe('PeriodsPage', () => {
  it('reviewer ve la lista sin acciones', async () => {
    mock('reviewer')
    renderApp('/periodos')
    expect(await screen.findByText('Noviembre de 2026')).toBeInTheDocument()
    expect(screen.getByText('Abierto')).toBeInTheDocument()
    expect(screen.getByText('Cerrado')).toBeInTheDocument()
    expect(screen.getByText('Corrección de montos')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /cerrar mes|reabrir/i })).not.toBeInTheDocument()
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
    await user.click(await screen.findByRole('button', { name: 'Cerrar mes' }))
    await user.click(screen.getByRole('button', { name: 'Sí, cerrar el mes' }))
    await waitFor(() => expect(body).toEqual({ version: 4 }))
    expect(await screen.findByText(/Cerrando el mes/)).toBeInTheDocument()
  })

  it('INVALID_STATE al cerrar muestra el mensaje', async () => {
    mock('owner')
    server.use(http.post('*/api/v1/periods/p2/close', () => err(409, 'INVALID_STATE')))
    renderApp('/periodos')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Cerrar mes' }))
    await user.click(screen.getByRole('button', { name: 'Sí, cerrar el mes' }))
    expect(await screen.findByText(/Primero termina de conciliar/)).toBeInTheDocument()
  })

  it('409 CONFLICT al cerrar pide recargar', async () => {
    mock('owner')
    server.use(http.post('*/api/v1/periods/p2/close', () => err(409, 'CONFLICT')))
    renderApp('/periodos')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Cerrar mes' }))
    await user.click(screen.getByRole('button', { name: 'Sí, cerrar el mes' }))
    expect(await screen.findByText(/cambió este mes/)).toBeInTheDocument()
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
    await user.click(screen.getByRole('button', { name: 'Reabrir mes' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/debe tener al menos 10 caracteres/)
    expect(body).toBeUndefined()
    await user.clear(box)
    await user.type(box, 'Motivo suficientemente largo')
    await user.click(screen.getByRole('button', { name: 'Reabrir mes' }))
    await waitFor(() => expect(body).toEqual({ version: 7, reason: 'Motivo suficientemente largo' }))
    await waitFor(() =>
      expect(within(document.body).queryByLabelText(/Motivo de la reapertura/)).not.toBeInTheDocument(),
    )
  })

  it('la tarjeta lleva el nombre del mes, la etiqueta y el arrastre', async () => {
    mock('owner', [{ ...closed, carryover: { importIds: [], count: 3 } }, open])
    renderApp('/periodos')
    expect(await screen.findByRole('heading', { name: 'Octubre de 2026' })).toBeInTheDocument()
    expect(screen.getByText('3 movimientos pasaron al mes siguiente.')).toBeInTheDocument()
    expect(screen.getByText('1 mes abierto, 1 cerrado')).toBeInTheDocument()
  })

  it('«Ver cruces y exportar» selecciona ese mes y abre /conciliaciones', async () => {
    mock('reviewer')
    renderApp('/periodos')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('link', { name: /Ver cruces y exportar de Octubre de 2026/ }))
    expect(useReviewStore.getState().selectedPeriodId).toBe('p1')
    expect(await screen.findByRole('heading', { name: 'Revisar cruces' })).toBeInTheDocument()
  })

  it('reviewer ve el aviso de solo propietario', async () => {
    mock('reviewer')
    renderApp('/periodos')
    expect(await screen.findByText('Solo el propietario puede cerrar o reabrir meses.')).toBeInTheDocument()
  })

  it('cancelar devuelve el foco al botón «Cerrar mes»', async () => {
    mock('owner')
    renderApp('/periodos')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Cerrar mes' }))
    expect(screen.getByText(/No se podrán cambiar cruces ni subir archivos/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cerrar mes' })).toHaveFocus())
  })

  it('reabrir muestra la ayuda enlazada al campo', async () => {
    mock('owner')
    renderApp('/periodos')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Reabrir' }))
    const box = screen.getByLabelText(/Motivo de la reapertura/)
    expect(box).toHaveAccessibleDescription(/al menos 10 caracteres.*volver a conciliar/)
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Reabrir' })).toHaveFocus())
  })

  it('sin meses: estado vacío con enlace a Subir archivos', async () => {
    mock('owner', [])
    renderApp('/periodos')
    expect(await screen.findByText('Aún no hay meses.')).toBeInTheDocument()
    expect(within(screen.getByRole('main')).getByRole('link', { name: /Subir archivos/ })).toHaveAttribute('href', '/cargar')
  })

  it('error al cargar ofrece Reintentar', async () => {
    mock('owner')
    server.use(http.get('*/api/v1/periods', () => err(500, 'INTERNAL')))
    renderApp('/periodos')
    expect(await screen.findByText('No se pudieron cargar los meses')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
  })
})

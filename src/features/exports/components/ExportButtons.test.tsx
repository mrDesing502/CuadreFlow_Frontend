import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { server } from '@/test/server'
import { ExportButtons } from './ExportButtons'

function setup(runDone = true) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ExportButtons reconciliationId="r1" runDone={runDone} />
    </QueryClientProvider>,
  )
}

const err = (status: number, code: string) =>
  HttpResponse.json({ error: { code, message: 'x', details: [], requestId: 'r' } }, { status })

afterEach(() => vi.restoreAllMocks())

describe('ExportButtons', () => {
  it('genera xlsx, queda listo y descarga', async () => {
    let body: unknown
    server.use(
      http.post('*/api/v1/reconciliations/r1/exports', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ data: { exportId: 'e1', jobId: 'export-e1' } }, { status: 202 })
      }),
      http.get('*/api/v1/jobs/export-e1', () =>
        HttpResponse.json({
          data: { id: 'export-e1', queue: 'export', state: 'completed', progress: null, resourceId: 'e1', failedReason: null, attemptsMade: 1, finishedAt: null },
        }),
      ),
      http.get('*/api/v1/exports/e1', () =>
        HttpResponse.json({
          data: { id: 'e1', status: 'done', format: 'xlsx', reconciliationId: 'r1', createdAt: '2026-12-18T00:00:00Z' },
        }),
      ),
      http.get('*/api/v1/exports/e1/download', () =>
        new HttpResponse('x', { headers: { 'Content-Disposition': 'attachment; filename="c.xlsx"' } }),
      ),
    )
    const create = vi.fn(() => 'blob:fake')
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    setup()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Exportar Excel' }))
    const dl = await screen.findByRole('button', { name: 'Descargar Excel' })
    expect(body).toEqual({ format: 'xlsx' })
    await user.click(dl)
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1))
    expect(create).toHaveBeenCalledTimes(1)
  })

  it('muestra "Generando…" deshabilitado mientras el job no termina', async () => {
    server.use(
      http.post('*/api/v1/reconciliations/r1/exports', () =>
        HttpResponse.json({ data: { exportId: 'e1', jobId: 'export-e1' } }, { status: 202 }),
      ),
      http.get('*/api/v1/jobs/export-e1', () =>
        HttpResponse.json({
          data: { id: 'export-e1', queue: 'export', state: 'active', progress: null, resourceId: 'e1', failedReason: null, attemptsMade: 0, finishedAt: null },
        }),
      ),
    )
    setup()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Exportar PDF' }))
    expect(await screen.findByRole('button', { name: /Generando PDF/ })).toBeDisabled()
  })

  it('INVALID_STATE se muestra como alerta y permite reintentar', async () => {
    server.use(http.post('*/api/v1/reconciliations/r1/exports', () => err(409, 'INVALID_STATE')))
    setup()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Exportar Excel' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/aún no ha terminado/)
    expect(screen.getByRole('button', { name: 'Exportar Excel' })).toBeEnabled()
  })

  it('sin conciliación terminada los botones están deshabilitados y explican por qué', () => {
    setup(false)
    expect(screen.getByRole('button', { name: 'Exportar Excel' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Exportar PDF' })).toBeDisabled()
    expect(screen.getByText(/cuando termine la última conciliación/)).toBeInTheDocument()
  })
})

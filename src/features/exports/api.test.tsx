import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import type { ExportRecord, Job } from '@/lib/api-types'
import { server } from '@/test/server'
import { useCreateExport, useDownloadExport, useExportStatus } from './api'
import { exportErrorMessage } from './errors'

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}

const err = (status: number, code: string, message = 'x') =>
  HttpResponse.json({ error: { code, message, details: [], requestId: 'r' } }, { status })

const job = (state: Job['state']): Job => ({
  id: 'export-e1',
  queue: 'export',
  state,
  progress: null,
  resourceId: 'e1',
  failedReason: state === 'failed' ? 'boom' : null,
  attemptsMade: 0,
  finishedAt: null,
})
const rec = (status: ExportRecord['status']): ExportRecord => ({
  id: 'e1',
  status,
  format: 'xlsx',
  reconciliationId: 'r1',
  createdAt: '2026-12-18T00:00:00Z',
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('useCreateExport', () => {
  it('envía el formato y devuelve exportId/jobId', async () => {
    let body: unknown
    server.use(
      http.post('/api/v1/reconciliations/r1/exports', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ data: { exportId: 'e1', jobId: 'export-e1' } }, { status: 202 })
      }),
    )
    const { result } = renderHook(() => useCreateExport('r1'), { wrapper })
    const out = await act(() => result.current.mutateAsync({ format: 'pdf' }))
    expect(body).toEqual({ format: 'pdf' })
    expect(out).toEqual({ exportId: 'e1', jobId: 'export-e1' })
  })

  it('INVALID_STATE sin conciliación terminada', async () => {
    server.use(http.post('/api/v1/reconciliations/r1/exports', () => err(409, 'INVALID_STATE')))
    const { result } = renderHook(() => useCreateExport('r1'), { wrapper })
    await act(async () => {
      await result.current.mutateAsync({ format: 'xlsx' }).catch(() => undefined)
    })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(exportErrorMessage(result.current.error)).toMatch(/aún no ha terminado/)
  })
})

describe('useExportStatus', () => {
  it('lee el registro cuando el job termina', async () => {
    server.use(
      http.get('/api/v1/jobs/export-e1', () => HttpResponse.json({ data: job('completed') })),
      http.get('/api/v1/exports/e1', () => HttpResponse.json({ data: rec('done') })),
    )
    const { result } = renderHook(() => useExportStatus({ exportId: 'e1', jobId: 'export-e1' }), { wrapper })
    await waitFor(() => expect(result.current.ready).toBe(true))
  })

  it('marca fallo del job y caducidad', async () => {
    server.use(http.get('/api/v1/jobs/export-e1', () => HttpResponse.json({ data: job('failed') })))
    const a = renderHook(() => useExportStatus({ exportId: 'e1', jobId: 'export-e1' }), { wrapper })
    await waitFor(() => expect(a.result.current.failed).toBe(true))
    expect(a.result.current.failedReason).toBe('boom')

    server.use(
      http.get('/api/v1/jobs/export-e1', () => HttpResponse.json({ data: job('completed') })),
      http.get('/api/v1/exports/e1', () => HttpResponse.json({ data: rec('expired') })),
    )
    const b = renderHook(() => useExportStatus({ exportId: 'e1', jobId: 'export-e1' }), { wrapper })
    await waitFor(() => expect(b.result.current.expired).toBe(true))
    expect(b.result.current.ready).toBe(false)
  })
})

describe('useDownloadExport', () => {
  it('descarga el blob con el nombre del header y revoca la URL', async () => {
    server.use(
      http.get('/api/v1/exports/e1/download', () =>
        new HttpResponse('contenido', {
          headers: { 'Content-Disposition': 'attachment; filename="conciliacion-2026-11-e1.xlsx"' },
        }),
      ),
    )
    const create = vi.fn(() => 'blob:fake')
    const revoke = vi.fn()
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    const { result } = renderHook(() => useDownloadExport(), { wrapper })
    const name = await act(() => result.current.mutateAsync({ exportId: 'e1', format: 'xlsx', periodKey: '2026-11' }))
    expect(name).toBe('conciliacion-2026-11.xlsx')
    expect(create).toHaveBeenCalledTimes(1)
    expect(click).toHaveBeenCalledTimes(1)
    expect(revoke).toHaveBeenCalledWith('blob:fake')
  })

  it('sin mes ni header nombra con el exportId', async () => {
    server.use(http.get('/api/v1/exports/e1/download', () => new HttpResponse('x')))
    Object.assign(URL, { createObjectURL: () => 'blob:fake', revokeObjectURL: () => undefined })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    const { result } = renderHook(() => useDownloadExport(), { wrapper })
    const name = await act(() => result.current.mutateAsync({ exportId: 'e1', format: 'pdf' }))
    expect(name).toBe('conciliacion-e1.pdf')
  })

  it('ante un error de red navega al endpoint para que el navegador siga la redirección', async () => {
    server.use(http.get('/api/v1/exports/e1/download', () => HttpResponse.error()))
    const assign = vi.fn()
    const { href, origin } = window.location
    vi.stubGlobal('location', { href, origin, assign })
    const { result } = renderHook(() => useDownloadExport(), { wrapper })
    await act(() => result.current.mutateAsync({ exportId: 'e1', format: 'xlsx', periodKey: '2026-11' }))
    expect(assign).toHaveBeenCalledWith('/api/v1/exports/e1/download')
  })

  it.each([
    [409, 'CONFLICT', /todavía no está lista/],
    [410, 'GONE', /caducó/],
  ])('error %i %s', async (status, code, re) => {
    server.use(http.get('/api/v1/exports/e1/download', () => err(status, code)))
    const { result } = renderHook(() => useDownloadExport(), { wrapper })
    const e = await act(() => result.current.mutateAsync({ exportId: 'e1', format: 'xlsx' }).catch((x: unknown) => x))
    expect(e).toBeInstanceOf(ApiError)
    expect(exportErrorMessage(e)).toMatch(re)
  })
})

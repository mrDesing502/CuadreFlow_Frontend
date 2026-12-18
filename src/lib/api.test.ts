import { http, HttpResponse } from 'msw'
import { server } from '@/test/server'
import { api, ApiError, apiDownload } from './api'

describe('api client', () => {
  it('desenvuelve {data}', async () => {
    server.use(http.get('*/api/v1/auth/me', () => HttpResponse.json({ data: { id: 'u1' } })))
    expect(await api.get<{ id: string }>('/auth/me')).toEqual({ id: 'u1' })
  })

  it('devuelve undefined en 204', async () => {
    server.use(http.post('*/api/v1/auth/logout', () => new HttpResponse(null, { status: 204 })))
    expect(await api.post('/auth/logout')).toBeUndefined()
  })

  it('lanza ApiError con code, status, details y requestId', async () => {
    server.use(
      http.post('*/api/v1/x', () =>
        HttpResponse.json(
          { error: { code: 'VALIDATION_ERROR', message: 'Inválido', details: [{ path: 'a', message: 'mal' }], requestId: 'r1' } },
          { status: 400 },
        ),
      ),
    )
    const err = await api.post('/x', {}).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err).toMatchObject({ code: 'VALIDATION_ERROR', status: 400, requestId: 'r1', details: [{ path: 'a', message: 'mal' }] })
  })

  it('envía FormData sin Content-Type manual', async () => {
    const spy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ data: { ok: true } }), { status: 202 }))
    const fd = new FormData()
    fd.set('source', 'bank')
    expect(await api.post('/imports', fd)).toEqual({ ok: true })
    const init = spy.mock.calls[0]?.[1]
    expect(init?.body).toBe(fd)
    expect(init?.credentials).toBe('include')
    expect((init?.headers as Record<string, string>)['Content-Type']).toBeUndefined()
    spy.mockRestore()
  })

  it('descarga blobs con nombre de archivo', async () => {
    server.use(
      http.get('*/api/v1/exports/1/download', () =>
        new HttpResponse('abc', { headers: { 'Content-Disposition': 'attachment; filename="r.xlsx"' } }),
      ),
    )
    const { blob, filename } = await apiDownload('/exports/1/download')
    expect(filename).toBe('r.xlsx')
    expect(blob.size).toBe(3)
  })
})

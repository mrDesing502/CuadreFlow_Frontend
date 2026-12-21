import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import type { Job } from '@/lib/api-types'
import { blobStatus, blobUpload } from '@/test/blob'
import { server } from '@/test/server'
import {
  JOB_POLL_MS,
  JOB_POLL_SLOW_MS,
  jobPollInterval,
  PREVIEW_CSV_BYTES,
  previewSample,
  UPLOAD_STALL_MS,
  useCreateImport,
  useJob,
  usePreviewImport,
  useTemplates,
} from './api'
import { importErrorHelp, PREVIEW_TOO_LARGE, UPLOAD_FAILED } from './errors'

function wrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}

/**
 * jsdom y el fetch de Node no comparten Blob/File: antes de enviar, el FormData de jsdom se
 * serializa a mano como multipart (mismos campos y nombres) para que MSW pueda leerlo.
 */
function bridgeFormData() {
  const realFetch = globalThis.fetch
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    if (!(init?.body instanceof FormData)) return realFetch(input, init)
    const boundary = '----cuadreflowtest'
    let body = ''
    for (const [k, v] of init.body.entries()) {
      if (typeof v === 'string') {
        body += `--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`
      } else {
        const text = await new Promise<string>((resolve) => {
          const fr = new FileReader()
          fr.onload = () => resolve(String(fr.result))
          fr.readAsText(v)
        })
        body += `--${boundary}\r\nContent-Disposition: form-data; name="${k}"; filename="${v.name}"\r\nContent-Type: ${v.type || 'application/octet-stream'}\r\n\r\n${text}\r\n`
      }
    }
    body += `--${boundary}--\r\n`
    const headers = { ...(init.headers as Record<string, string>), 'Content-Type': `multipart/form-data; boundary=${boundary}` }
    return realFetch(input, { ...init, headers, body })
  })
}

const csv = () => new File(['a,b\n1,2'], 'banco.csv', { type: 'text/csv' })

describe('imports api', () => {
  beforeEach(bridgeFormData)
  afterEach(() => vi.unstubAllGlobals())

  it('useTemplates envía filtros', async () => {
    let url = ''
    server.use(
      http.get('*/templates', ({ request }) => {
        url = request.url
        return HttpResponse.json({ data: [] })
      }),
    )
    const { result } = renderHook(() => useTemplates({ source: 'bank' }), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(new URL(url).searchParams.get('source')).toBe('bank')
  })

  it('usePreviewImport envía file multipart y templateId en la query', async () => {
    let tpl: string | null = null
    let raw = ''
    server.use(
      http.post('*/imports/preview', async ({ request }) => {
        tpl = new URL(request.url).searchParams.get('templateId')
        raw = await request.text()
        return HttpResponse.json({ data: { fileType: 'csv', headers: ['a'], sampleRows: [['1']], detectedTemplateId: null, templateId: 't1', mappingIssues: [], suggestedDateFormat: null } })
      }),
    )
    const { result } = renderHook(() => usePreviewImport(), { wrapper: wrapper() })
    const out = await result.current.mutateAsync({ file: csv(), templateId: 't1' })
    expect(out.headers).toEqual(['a'])
    expect(tpl).toBe('t1')
    expect(raw).toContain('name="file"; filename="banco.csv"')
    expect(raw).toContain('a,b\n1,2')
  })

  const directDisabled = () =>
    http.post('*/imports/direct/token', () =>
      HttpResponse.json({ error: { code: 'DIRECT_UPLOAD_DISABLED', message: 'x' } }, { status: 409 }),
    )

  it('useCreateImport: con DIRECT_UPLOAD_DISABLED cae al multipart', async () => {
    let raw = ''
    server.use(
      directDisabled(),
      http.post('*/imports', async ({ request }) => {
        raw = await request.text()
        return HttpResponse.json({ data: { importId: 'i1', jobId: 'normalize-x' } }, { status: 202 })
      }),
    )
    const { result } = renderHook(() => useCreateImport(), { wrapper: wrapper() })
    const out = await result.current.mutateAsync({ file: csv(), source: 'bank', templateId: 't1', periodKey: '2026-12' })
    expect(out.importId).toBe('i1')
    for (const f of ['source', 'templateId', 'periodKey']) expect(raw).toContain(`name="${f}"`)
    expect(raw).toMatch(/name="source"\r\n\r\nbank\r\n/)
    expect(raw).toMatch(/name="periodKey"\r\n\r\n2026-12\r\n/)
    expect(raw).toContain('name="file"; filename="banco.csv"')
    expect(raw).not.toContain('name="periodId"')
  })

  const grant = {
    pathname: 'uploads/d-1.csv',
    uploadUrl: 'https://store.blob.vercel-storage.com/uploads/d-1.csv?sig=abc',
    method: 'PUT',
    headers: { 'x-content-type': 'text/csv', 'content-type': 'text/csv' },
    validUntil: 1,
  }
  const input = () => ({ file: csv(), source: 'bank' as const, templateId: 't1', periodKey: '2026-12' })
  const granted = () => http.post('*/imports/direct/token', () => HttpResponse.json({ data: grant }, { status: 201 }))
  const blobUrl = grant.uploadUrl.split('?')[0]!

  it('subida directa: permiso, PUT a Blob y registro', async () => {
    let tokenBody: unknown
    let registerBody: unknown
    let sent: Request | undefined
    server.use(
      http.post('*/imports/direct/token', async ({ request }) => {
        tokenBody = await request.json()
        return HttpResponse.json({ data: grant }, { status: 201 })
      }),
      ...blobUpload(blobUrl, ({ request }) => {
        sent = request.clone()
        return blobStatus(200)
      }),
      http.post('*/imports/direct', async ({ request }) => {
        registerBody = await request.json()
        return HttpResponse.json({ data: { importId: 'i1', jobId: 'normalize-x' } }, { status: 202 })
      }),
    )
    const { result } = renderHook(() => useCreateImport(), { wrapper: wrapper() })
    const out = await act(() => result.current.mutateAsync(input()))
    expect(out).toEqual({ importId: 'i1', jobId: 'normalize-x' })
    const target = { source: 'bank', templateId: 't1', periodKey: '2026-12', fileName: 'banco.csv' }
    expect(tokenBody).toEqual({ ...target, contentType: 'text/csv', size: 7 })
    expect(registerBody).toEqual({ ...target, pathname: grant.pathname })
    expect(sent?.url).toBe(grant.uploadUrl)
    expect(sent?.headers.get('x-content-type')).toBe('text/csv')
    expect(sent?.headers.get('cookie')).toBeNull()
    await waitFor(() => expect(result.current.progress).toBe(100))
  })

  it.each([
    ['responde con error', () => blobStatus(403)],
    ['falla la red', () => HttpResponse.error()],
  ])('si el PUT %s lo explica y no registra', async (_caso, resolver) => {
    // Sin manejador de registro: si se intentara, el error no sería UPLOAD_FAILED.
    server.use(granted(), ...blobUpload(blobUrl, resolver))
    const { result } = renderHook(() => useCreateImport(), { wrapper: wrapper() })
    const err = await act(() => result.current.mutateAsync(input()).catch((e: unknown) => e))
    expect(importErrorHelp(err)).toEqual(UPLOAD_FAILED)
  })

  it('una subida sin avance se abandona', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true })
    try {
      let started = false
      server.use(
        granted(),
        ...blobUpload(blobUrl, () => {
          started = true
          return new Promise<Response>(() => {})
        }),
      )
      const abort = vi.spyOn(XMLHttpRequest.prototype, 'abort')
      const { result } = renderHook(() => useCreateImport(), { wrapper: wrapper() })
      const pending = result.current.mutateAsync(input()).catch((e: unknown) => e)
      await waitFor(() => expect(started).toBe(true))
      await vi.advanceTimersByTimeAsync(UPLOAD_STALL_MS)
      expect(importErrorHelp(await pending)).toEqual(UPLOAD_FAILED)
      expect(abort).toHaveBeenCalled()
      abort.mockRestore()
    } finally {
      vi.useRealTimers()
    }
  })

  it('409 CONFLICT al registrar: ya se registró', async () => {
    server.use(
      granted(),
      ...blobUpload(blobUrl),
      http.post('*/imports/direct', () =>
        HttpResponse.json({ error: { code: 'CONFLICT', message: 'x' } }, { status: 409 }),
      ),
    )
    const { result } = renderHook(() => useCreateImport(), { wrapper: wrapper() })
    const err = await act(() => result.current.mutateAsync(input()).catch((e: unknown) => e))
    expect(importErrorHelp(err).title).toBe('Este archivo ya se registró')
  })

  it('previewSample recorta un CSV grande en el último salto de línea', async () => {
    const line = `${'x'.repeat(99)}\n`
    const big = new File([line.repeat(6000)], 'banco.CSV', { type: 'text/csv' })
    const out = await previewSample(big)
    expect(out.size).toBe(Math.floor(PREVIEW_CSV_BYTES / 100) * 100)
    expect(out.name).toBe('banco.CSV')
    expect(out.type).toBe('text/csv')
    const xlsx = new File([line.repeat(6000)], 'banco.xlsx')
    expect(await previewSample(xlsx)).toBe(xlsx)
    const small = csv()
    expect(await previewSample(small)).toBe(small)
  })

  it('xlsx de más de 4 MB rechazado con 413 en la vista previa: mensaje claro', async () => {
    server.use(http.post('*/imports/preview', () => new HttpResponse('Payload Too Large', { status: 413 })))
    const file = new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'banco.xlsx')
    const { result } = renderHook(() => usePreviewImport(), { wrapper: wrapper() })
    const err = await act(() => result.current.mutateAsync({ file }).catch((e: unknown) => e))
    expect(importErrorHelp(err)).toEqual(PREVIEW_TOO_LARGE)
  })

  it('error del servidor -> ApiError', async () => {
    server.use(
      directDisabled(),
      http.post('*/imports', () =>
        HttpResponse.json({ error: { code: 'DUPLICATE_FILE', message: 'Archivo duplicado' } }, { status: 409 }),
      ),
    )
    const { result } = renderHook(() => useCreateImport(), { wrapper: wrapper() })
    const err = await result.current.mutateAsync({ file: csv(), source: 'bank', templateId: 't1', periodKey: '2026-12' }).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect((err as ApiError).code).toBe('DUPLICATE_FILE')
  })

  it('el sondeo del job se espacia tras el primer minuto y para al terminar', () => {
    expect(jobPollInterval(undefined, 0)).toBe(JOB_POLL_MS)
    expect(jobPollInterval('active', 39)).toBe(JOB_POLL_MS)
    expect(jobPollInterval('active', 40)).toBe(JOB_POLL_SLOW_MS)
    expect(jobPollInterval('completed', 1)).toBe(false)
    expect(jobPollInterval('failed', 99)).toBe(false)
  })

  it('useJob sin id no consulta', async () => {
    let calls = 0
    server.use(http.get('*/jobs/*', () => { calls++; return HttpResponse.json({ data: {} }) }))
    const { result } = renderHook(() => useJob(null), { wrapper: wrapper() })
    await new Promise((r) => setTimeout(r, 50))
    expect(result.current.fetchStatus).toBe('idle')
    expect(calls).toBe(0)
  })

  it('useJob hace polling y se detiene al completar', async () => {
    const states: Job['state'][] = ['waiting', 'active', 'completed']
    let calls = 0
    server.use(
      http.get('*/jobs/:id', () => {
        const state = states[Math.min(calls++, states.length - 1)] as Job['state']
        const job: Job = { id: 'normalize-x', queue: 'normalize', state, progress: null, resourceId: 'i1', failedReason: null, attemptsMade: 0, finishedAt: null }
        return HttpResponse.json({ data: job })
      }),
    )
    const { result } = renderHook(() => useJob('normalize-x'), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.data?.state).toBe('completed'), { timeout: 6000 })
    const at = calls
    await new Promise((r) => setTimeout(r, 2000))
    expect(calls).toBe(at)
  }, 12000)
})

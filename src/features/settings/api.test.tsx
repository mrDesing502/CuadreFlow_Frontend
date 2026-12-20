import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { useDeleteTemplate, useUpdateTemplate } from '@/features/imports/api'
import { ApiError } from '@/lib/api'
import type { Alias } from '@/lib/api-types'
import { server } from '@/test/server'
import { makeBusinessSettings } from '@/test/settings-fixture'
import { settingsKeys, useAliases, useCreateAlias, useDeleteAlias, useSettings, useUpdateSettings } from './api'
import { aliasErrorMessage, settingsErrorMessage, templateErrorMessage } from './errors'

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  return { qc, wrapper }
}

const alias = (n: number): Alias => ({
  id: `a${n}`,
  bankRef: `B${n}`,
  salesRef: `S${n}`,
  hits: 0,
  rejects: 0,
  usable: true,
  source: 'manual',
  lastUsedAt: null,
})

const err = (code: string, message: string, status = 409) =>
  HttpResponse.json({ error: { code, message, details: [] } }, { status })

describe('settings api', () => {
  it('useSettings carga la vista', async () => {
    server.use(http.get('*/settings', () => HttpResponse.json({ data: makeBusinessSettings() })))
    const { wrapper } = setup()
    const { result } = renderHook(() => useSettings(), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.matching.thresholds.auto).toBe(85)
  })

  it('useUpdateSettings envía el cuerpo completo y actualiza la caché', async () => {
    let body: unknown
    const next = makeBusinessSettings({ version: 2 })
    server.use(
      http.put('*/settings', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ data: next })
      }),
    )
    const { qc, wrapper } = setup()
    const { result } = renderHook(() => useUpdateSettings(), { wrapper })
    await act(() => result.current.mutateAsync(makeBusinessSettings()))
    expect(body).toEqual(makeBusinessSettings())
    expect(qc.getQueryData(settingsKeys.detail)).toEqual(next)
  })

  it('409 invalida y recarga la configuración', async () => {
    let gets = 0
    server.use(
      http.get('*/settings', () => {
        gets++
        return HttpResponse.json({ data: makeBusinessSettings({ version: gets }) })
      }),
      http.put('*/settings', () => err('CONFLICT', 'La configuración cambió: recarga e intenta de nuevo')),
    )
    const { wrapper } = setup()
    const { result } = renderHook(() => ({ s: useSettings(), u: useUpdateSettings() }), { wrapper })
    await waitFor(() => expect(result.current.s.isSuccess).toBe(true))
    await act(async () => {
      await result.current.u.mutateAsync(makeBusinessSettings()).catch(() => undefined)
    })
    await waitFor(() => expect(gets).toBe(2))
    await waitFor(() => expect(result.current.s.data?.version).toBe(2))
    expect(settingsErrorMessage(result.current.u.error)).not.toMatch(/emparejamiento/i)
  })

  it('useAliases pagina por cursor, omite q vacío y envía q', async () => {
    const urls: URL[] = []
    server.use(
      http.get('*/aliases', ({ request }) => {
        const url = new URL(request.url)
        urls.push(url)
        const cursor = url.searchParams.get('cursor')
        return HttpResponse.json({
          data: cursor ? { items: [alias(2)], nextCursor: null } : { items: [alias(1)], nextCursor: 'c1' },
        })
      }),
    )
    const { wrapper } = setup()
    const { result } = renderHook(() => useAliases('  '), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(urls[0]!.searchParams.has('q')).toBe(false)
    expect(urls[0]!.searchParams.get('limit')).toBe('50')
    expect(result.current.hasNextPage).toBe(true)
    await act(() => result.current.fetchNextPage())
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(2))
    expect(urls[1]!.searchParams.get('cursor')).toBe('c1')
    expect(result.current.hasNextPage).toBe(false)

    const q = renderHook(() => useAliases('visa'), { wrapper })
    await waitFor(() => expect(q.result.current.isSuccess).toBe(true))
    expect(urls.at(-1)?.searchParams.get('q')).toBe('visa')
  })

  it('useCreateAlias y useDeleteAlias invalidan la lista', async () => {
    let items = [alias(1)]
    let posted: unknown
    server.use(
      http.get('*/aliases', () => HttpResponse.json({ data: { items, nextCursor: null } })),
      http.post('*/aliases', async ({ request }) => {
        posted = await request.json()
        items = [...items, alias(2)]
        return HttpResponse.json({ data: alias(2) }, { status: 201 })
      }),
      http.delete('*/aliases/:id', () => {
        items = []
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const { wrapper } = setup()
    const { result } = renderHook(() => ({ l: useAliases(), c: useCreateAlias(), d: useDeleteAlias() }), { wrapper })
    await waitFor(() => expect(result.current.l.data?.pages[0]?.items).toHaveLength(1))
    await act(() => result.current.c.mutateAsync({ bankRef: 'B2', salesRef: 'S2' }))
    expect(posted).toEqual({ bankRef: 'B2', salesRef: 'S2' })
    await waitFor(() => expect(result.current.l.data?.pages[0]?.items).toHaveLength(2))
    await act(() => result.current.d.mutateAsync({ id: 'a1' }))
    await waitFor(() => expect(result.current.l.data?.pages[0]?.items).toHaveLength(0))
  })

  it('crear alias: 409 y 400 llegan como ApiError con mensaje propio', async () => {
    server.use(http.post('*/aliases', () => err('CONFLICT', 'ya existe')))
    const { wrapper } = setup()
    const { result } = renderHook(() => useCreateAlias(), { wrapper })
    const e = await result.current.mutateAsync({ bankRef: 'a', salesRef: 'b' }).catch((x: unknown) => x)
    expect(e).toBeInstanceOf(ApiError)
    expect(aliasErrorMessage(e)).toBe('Esa equivalencia ya existe.')

    server.use(
      http.post('*/aliases', () =>
        HttpResponse.json(
          { error: { code: 'VALIDATION_ERROR', message: 'x', details: [{ path: 'bankRef', message: 'sin texto' }] } },
          { status: 400 },
        ),
      ),
    )
    const e2 = await result.current.mutateAsync({ bankRef: '--', salesRef: 'b' }).catch((x: unknown) => x)
    expect((e2 as ApiError).details[0]?.path).toBe('bankRef')
  })
})

describe('plantillas PATCH/DELETE', () => {
  it('useUpdateTemplate envía id y cuerpo parcial con version', async () => {
    let body: unknown
    server.use(
      http.patch('*/templates/:id', async ({ request, params }) => {
        body = { id: params.id, ...(await request.json() as object) }
        return HttpResponse.json({ data: { id: 't1' } })
      }),
    )
    const { wrapper } = setup()
    const { result } = renderHook(() => useUpdateTemplate(), { wrapper })
    await act(() => result.current.mutateAsync({ id: 't1', input: { name: 'Nuevo', version: 3 } }))
    expect(body).toEqual({ id: 't1', name: 'Nuevo', version: 3 })
  })

  it('useDeleteTemplate acepta 204; 409 invalida y muestra el mensaje del servidor', async () => {
    let lists = 0
    server.use(
      http.get('*/templates', () => {
        lists++
        return HttpResponse.json({ data: [] })
      }),
    )
    const { wrapper } = setup()
    const { result } = renderHook(() => ({ d: useDeleteTemplate(), u: useUpdateTemplate() }), { wrapper })
    server.use(http.delete('*/templates/:id', () => new HttpResponse(null, { status: 204 })))
    await act(() => result.current.d.mutateAsync({ id: 't1' }))

    const { useTemplates } = await import('@/features/imports/api')
    const list = renderHook(() => useTemplates(), { wrapper })
    await waitFor(() => expect(list.result.current.isSuccess).toBe(true))
    const before = lists

    server.use(http.delete('*/templates/:id', () => err('CONFLICT', 'La plantilla está en uso por una importación en curso')))
    const e = await result.current.d.mutateAsync({ id: 't1' }).catch((x: unknown) => x)
    expect(templateErrorMessage(e)).toBe('La plantilla está en uso por una importación en curso')
    await waitFor(() => expect(lists).toBeGreaterThan(before))
  })
})

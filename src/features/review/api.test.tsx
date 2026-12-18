import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider, type InfiniteData } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { ApiError } from '@/lib/api'
import type { MatchDetail, MatchListItem, Page } from '@/lib/api-types'
import { server } from '@/test/server'
import { reviewErrorMessage } from './errors'
import { reviewKeys, useMatch, useMatches, usePatchMatch, usePeriod } from './api'

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  return { qc, wrapper }
}

const item = (id: string, status: MatchListItem['status'] = 'suggested'): MatchListItem => ({
  id,
  kind: '1:1',
  pass: 'P2',
  status,
  score: 80,
  bankTxIds: ['b1'],
  salesTxIds: ['s1'],
  bankAmountCents: 1000,
  salesAmountCents: 1000,
  diffCents: 0,
  dayDiff: 0,
  refBank: null,
  refSales: null,
  version: 1,
})

const detail = (id: string): MatchDetail => ({
  ...item(id),
  reconciliationId: 'r1',
  expectedCents: 1000,
  currency: 'GTQ',
  interchangeable: false,
  alternatives: 0,
  reviewedAt: null,
  breakdown: { manual: true },
  bank: [],
  sales: [],
})

const apiError = (status: number, code: string) =>
  HttpResponse.json({ error: { code, message: 'x' } }, { status })

describe('review api', () => {
  it('usePeriod desenvuelve counters', async () => {
    server.use(
      http.get('*/periods/p1', () =>
        HttpResponse.json({
          data: { id: 'p1', key: '2026-11', status: 'open', version: 0, startsAt: '', endsAt: '', counters: { imports: {}, reconciliation: null, alerts: {}, matches: {} } },
        }),
      ),
    )
    const { wrapper } = setup()
    const { result } = renderHook(() => usePeriod('p1'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.counters.reconciliation).toBeNull()
  })

  it('useMatches pagina por cursor y envía filtros', async () => {
    const urls: URL[] = []
    server.use(
      http.get('*/reconciliations/r1/matches', ({ request }) => {
        const url = new URL(request.url)
        urls.push(url)
        const cursor = url.searchParams.get('cursor')
        const body: Page<MatchListItem> = cursor
          ? { items: [item('m3')], nextCursor: null }
          : { items: [item('m1'), item('m2')], nextCursor: 'abc' }
        return HttpResponse.json({ data: body })
      }),
    )
    const { wrapper } = setup()
    const { result } = renderHook(() => useMatches('r1', { status: 'suggested', sort: '-score', minScore: 50 }), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.hasNextPage).toBe(true)
    expect(urls[0]?.searchParams.get('status')).toBe('suggested')
    expect(urls[0]?.searchParams.get('sort')).toBe('-score')
    expect(urls[0]?.searchParams.get('minScore')).toBe('50')
    expect(urls[0]?.searchParams.get('cursor')).toBeNull()

    await act(async () => {
      await result.current.fetchNextPage()
    })
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(2))
    expect(urls[1]?.searchParams.get('cursor')).toBe('abc')
    expect(urls[1]?.searchParams.get('status')).toBe('suggested')
    expect(result.current.hasNextPage).toBe(false)
  })

  it('usePatchMatch aplica estado optimista, confirma y revalida', async () => {
    let listCalls = 0
    let status = 'suggested' as MatchListItem['status']
    let release: () => void = () => {}
    const gate = new Promise<void>((r) => (release = r))
    server.use(
      http.get('*/reconciliations/r1/matches', () => {
        listCalls++
        return HttpResponse.json({ data: { items: [item('m1', status)], nextCursor: null } })
      }),
      http.get('*/matches/m1', () => HttpResponse.json({ data: { ...detail('m1'), status } })),
      http.get('*/periods/p1', () => HttpResponse.json({ data: { id: 'p1' } })),
      http.patch('*/matches/m1', async ({ request }) => {
        expect(await request.json()).toEqual({ action: 'confirm', version: 1 })
        await gate
        status = 'confirmed'
        return HttpResponse.json({ data: { ...item('m1', 'confirmed'), version: 2, reviewedAt: null } })
      }),
    )
    const { wrapper } = setup()
    const hooks = renderHook(
      () => ({ list: useMatches('r1'), one: useMatch('m1'), period: usePeriod('p1'), patch: usePatchMatch() }),
      { wrapper },
    )
    await waitFor(() => expect(hooks.result.current.list.isSuccess && hooks.result.current.one.isSuccess && hooks.result.current.period.isSuccess).toBe(true))

    act(() => hooks.result.current.patch.mutate({ id: 'm1', action: 'confirm', version: 1 }))
    await waitFor(() => expect(hooks.result.current.list.data?.pages[0]?.items[0]?.status).toBe('confirmed'))
    expect(hooks.result.current.one.data?.status).toBe('confirmed')
    const before = listCalls
    release()
    await waitFor(() => expect(hooks.result.current.patch.isSuccess).toBe(true))
    await waitFor(() => expect(listCalls).toBeGreaterThan(before))
  })

  it('usePatchMatch revierte el estado optimista ante 409 CONFLICT', async () => {
    server.use(
      http.get('*/reconciliations/r1/matches', () => HttpResponse.json({ data: { items: [item('m1')], nextCursor: null } })),
      http.get('*/matches/m1', () => HttpResponse.json({ data: detail('m1') })),
      http.patch('*/matches/m1', () => apiError(409, 'CONFLICT')),
    )
    const { qc, wrapper } = setup()
    const hooks = renderHook(() => ({ list: useMatches('r1'), one: useMatch('m1'), patch: usePatchMatch() }), { wrapper })
    await waitFor(() => expect(hooks.result.current.list.isSuccess && hooks.result.current.one.isSuccess).toBe(true))

    // Tras el rollback e invalidación el servidor devuelve de nuevo 'suggested'.
    let error: unknown
    await act(async () => {
      try {
        await hooks.result.current.patch.mutateAsync({ id: 'm1', action: 'reject', version: 1, reason: 'no' })
      } catch (e) {
        error = e
      }
    })
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).code).toBe('CONFLICT')
    expect(reviewErrorMessage(error)).toContain('Otra persona modificó este emparejamiento')
    const cached = qc.getQueryData<InfiniteData<Page<MatchListItem>>>(reviewKeys.matches('r1', {}))
    expect(cached?.pages[0]?.items[0]?.status).toBe('suggested')
    expect(qc.getQueryData<MatchDetail>(reviewKeys.match('m1'))?.status).toBe('suggested')
  })

  it('reviewErrorMessage cubre códigos comunes', () => {
    const e = (code: ApiError['code']) => new ApiError({ code, status: 400, message: 'm' })
    expect(reviewErrorMessage(e('FORBIDDEN'))).toMatch(/permiso/)
    expect(reviewErrorMessage(e('NOT_FOUND'))).toMatch(/No se encontró/)
    expect(reviewErrorMessage(new Error('x'))).toBe('Ocurrió un error inesperado.')
  })
})

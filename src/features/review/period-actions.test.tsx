import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import type { Period } from '@/lib/api-types'
import { server } from '@/test/server'
import { reviewKeys } from './api'
import { periodErrorMessage } from './errors'
import { useClosePeriod, useReopenPeriod } from './period-actions'

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const spy = vi.spyOn(qc, 'invalidateQueries')
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  return { spy, wrapper }
}

const period = (status: Period['status']): Period => ({
  id: 'p1',
  key: '2026-11',
  startsAt: '2026-11-01T00:00:00Z',
  endsAt: '2026-11-30T23:59:59Z',
  status,
  version: 3,
})
const err = (status: number, code: string) =>
  HttpResponse.json({ error: { code, message: 'x', details: [], requestId: 'r' } }, { status })

describe('useClosePeriod', () => {
  it('cierra, envía version e invalida períodos', async () => {
    let body: unknown
    server.use(
      http.post('/api/v1/periods/p1/close', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ data: { period: period('closing'), jobId: 'close-p1-v3' } }, { status: 202 })
      }),
    )
    const { spy, wrapper } = setup()
    const { result } = renderHook(() => useClosePeriod(), { wrapper })
    const out = await act(() => result.current.mutateAsync({ id: 'p1', version: 2 }))
    expect(body).toEqual({ version: 2 })
    expect(out.jobId).toBe('close-p1-v3')
    expect(spy).toHaveBeenCalledWith({ queryKey: reviewKeys.periodsRoot })
  })

  it.each([
    ['CONFLICT', /cambió/],
    ['INVALID_STATE', /termina de conciliar/],
    ['PERIOD_CLOSED', /ya no está abierto/],
  ])('error %s', async (code, re) => {
    server.use(http.post('/api/v1/periods/p1/close', () => err(409, code)))
    const { spy, wrapper } = setup()
    const { result } = renderHook(() => useClosePeriod(), { wrapper })
    const e = await act(() => result.current.mutateAsync({ id: 'p1', version: 2 }).catch((x: unknown) => x))
    expect(periodErrorMessage(e, 'close')).toMatch(re)
    expect(spy).toHaveBeenCalled() // onSettled también en error
  })
})

describe('useReopenPeriod', () => {
  it('reabre con motivo y devuelve el período', async () => {
    let body: unknown
    server.use(
      http.post('/api/v1/periods/p1/reopen', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ data: period('open') })
      }),
    )
    const { spy, wrapper } = setup()
    const { result } = renderHook(() => useReopenPeriod(), { wrapper })
    const out = await act(() => result.current.mutateAsync({ id: 'p1', version: 3, reason: 'Corrección de datos' }))
    expect(body).toEqual({ version: 3, reason: 'Corrección de datos' })
    expect(out.status).toBe('open')
    expect(spy).toHaveBeenCalledWith({ queryKey: reviewKeys.periodRoot })
  })

  it('INVALID_STATE si el siguiente está cerrado', async () => {
    server.use(http.post('/api/v1/periods/p1/reopen', () => err(409, 'INVALID_STATE')))
    const { wrapper } = setup()
    const { result } = renderHook(() => useReopenPeriod(), { wrapper })
    const e = await act(() =>
      result.current.mutateAsync({ id: 'p1', version: 3, reason: 'Corrección de datos' }).catch((x: unknown) => x),
    )
    expect(periodErrorMessage(e, 'reopen')).toMatch(/mes siguiente/)
  })
})

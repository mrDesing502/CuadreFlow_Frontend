import type { ApiErrorBody, ApiErrorCode, ApiErrorDetail, Envelope } from './api-types'

export const API_URL: string = import.meta.env.VITE_API_URL ?? '/api/v1'

export class ApiError extends Error {
  readonly code: ApiErrorCode | 'NETWORK_ERROR' | 'UNKNOWN'
  readonly status: number
  readonly details: ApiErrorDetail[]
  readonly requestId?: string

  constructor(init: {
    code: ApiError['code']
    status: number
    message: string
    details?: ApiErrorDetail[]
    requestId?: string
  }) {
    super(init.message)
    this.name = 'ApiError'
    this.code = init.code
    this.status = init.status
    this.details = init.details ?? []
    this.requestId = init.requestId
  }
}

export type QueryValue = string | number | boolean | undefined | null
export type QueryParams = Record<string, QueryValue>

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  query?: QueryParams
  /** Objeto JSON o FormData. */
  body?: unknown
  signal?: AbortSignal
}

function buildUrl(path: string, query?: QueryParams): string {
  const base = API_URL.replace(/\/$/, '')
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v !== undefined && v !== null && v !== '') params.set(k, String(v))
  }
  const qs = params.toString()
  return `${base}${path}${qs ? `?${qs}` : ''}`
}

async function send(path: string, opts: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  let body: BodyInit | undefined
  if (opts.body instanceof FormData) {
    body = opts.body // el navegador fija el boundary
  } else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(opts.body)
  }
  let res: Response
  try {
    res = await fetch(buildUrl(path, opts.query), {
      method: opts.method ?? 'GET',
      credentials: 'include',
      headers,
      body,
      signal: opts.signal,
    })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new ApiError({ code: 'NETWORK_ERROR', status: 0, message: 'No se pudo conectar con el servidor.' })
  }
  if (!res.ok) throw await toApiError(res)
  return res
}

async function toApiError(res: Response): Promise<ApiError> {
  try {
    const json = (await res.json()) as Partial<ApiErrorBody>
    if (json.error) {
      return new ApiError({
        code: json.error.code,
        status: res.status,
        message: json.error.message,
        details: json.error.details,
        requestId: json.error.requestId,
      })
    }
  } catch {
    // cuerpo no JSON
  }
  return new ApiError({ code: 'UNKNOWN', status: res.status, message: res.statusText || 'Error inesperado.' })
}

/** Petición JSON/FormData; desenvuelve `{data}`. 204 devuelve undefined. */
export async function apiRequest<T = void>(path: string, opts: RequestOptions = {}): Promise<T> {
  const res = await send(path, opts)
  if (res.status === 204) return undefined as T
  const json = (await res.json()) as Envelope<T>
  return json.data
}

/** Descarga de archivo como Blob (p. ej. /exports/:id/download). */
export async function apiDownload(path: string, opts: RequestOptions = {}): Promise<{ blob: Blob; filename?: string }> {
  const res = await send(path, opts)
  const cd = res.headers.get('Content-Disposition') ?? ''
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(cd)
  return { blob: await res.blob(), filename: match?.[1] ? decodeURIComponent(match[1]) : undefined }
}

export const api = {
  get: <T>(path: string, query?: QueryParams, signal?: AbortSignal) => apiRequest<T>(path, { query, signal }),
  post: <T = void>(path: string, body?: unknown) => apiRequest<T>(path, { method: 'POST', body }),
  put: <T = void>(path: string, body?: unknown) => apiRequest<T>(path, { method: 'PUT', body }),
  patch: <T = void>(path: string, body?: unknown) => apiRequest<T>(path, { method: 'PATCH', body }),
  delete: <T = void>(path: string) => apiRequest<T>(path, { method: 'DELETE' }),
}

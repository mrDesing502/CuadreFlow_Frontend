import { http, HttpResponse, type HttpResponseResolver } from 'msw'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'PUT',
  'Access-Control-Allow-Headers': '*',
}

const ok: HttpResponseResolver = () => new HttpResponse(null, { status: 200, headers: CORS })

/** Manejadores del PUT a Blob: el XHR de jsdom aplica CORS, así que hay que responder el preflight. */
export function blobUpload(url: string, resolver: HttpResponseResolver = ok) {
  return [http.options(url, () => new HttpResponse(null, { status: 204, headers: CORS })), http.put(url, resolver)]
}

export const blobStatus = (status: number) => new HttpResponse(null, { status, headers: CORS })

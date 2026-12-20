import { vi } from 'vitest'

/** Serializa a mano el FormData de jsdom (Blob distinto al de Node) para que MSW lo lea. */
export function bridgeFormData() {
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

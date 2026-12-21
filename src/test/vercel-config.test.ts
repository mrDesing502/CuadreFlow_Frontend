import config from '../../vercel.json'

const csp = config.headers
  .flatMap((rule) => rule.headers)
  .find((header) => header.key === 'Content-Security-Policy')!.value
const directive = (name: string) => csp.split('; ').find((d) => d.startsWith(`${name} `))!.split(' ')

describe('vercel.json', () => {
  it('la CSP permite Blob y no permite scripts en línea', () => {
    // La barra final importa: sin ella CSP solo admite la ruta exacta y el SDK usa /api/blob/...
    expect(directive('connect-src')).toEqual(
      expect.arrayContaining(['https://vercel.com/api/blob/', 'https://*.blob.vercel-storage.com']),
    )
    expect(directive('script-src')).toEqual(['script-src', "'self'"])
  })

  it('desvía /api antes del fallback de la SPA, que no captura API ni assets', () => {
    const [api, spa] = config.rewrites
    expect(api!.source).toBe('/api/:path*')
    expect(spa!.destination).toBe('/index.html')
    const fallback = new RegExp(`^${spa!.source}$`)
    expect(fallback.test('/periodos')).toBe(true)
    expect(fallback.test('/api/v1/auth/me')).toBe(false)
    expect(fallback.test('/assets/no-existe.js')).toBe(false)
  })
})

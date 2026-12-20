import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { createQueryClient } from '@/lib/query-client'
import type { Alias, Role } from '@/lib/api-types'
import { server } from '@/test/server'
import { AliasesCard } from './AliasesCard'

const mk = (n: number, over: Partial<Alias> = {}): Alias => ({
  id: `a${n}`,
  bankRef: `BANCO ${n}`,
  salesRef: `VENTA ${n}`,
  hits: 2,
  rejects: 1,
  usable: true,
  source: 'learned',
  lastUsedAt: null,
  ...over,
})
const err = (code: string, message: string, status: number, details: unknown[] = []) =>
  HttpResponse.json({ error: { code, message, details } }, { status })

function setup(role: Role, handlers: Parameters<typeof server.use> = []) {
  server.use(
    http.get('*/api/v1/auth/me', () =>
      HttpResponse.json({ data: { id: 'u', businessId: 'b', email: 'a@b.co', name: 'Ana', role } }),
    ),
    ...handlers,
  )
  render(
    <QueryClientProvider client={createQueryClient()}>
      <AliasesCard />
    </QueryClientProvider>,
  )
}

describe('AliasesCard', () => {
  it('lista, muestra origen/estado y pagina', async () => {
    const urls: string[] = []
    setup('reviewer', [
      http.get('*/api/v1/aliases', ({ request }) => {
        const c = new URL(request.url).searchParams.get('cursor')
        urls.push(request.url)
        return HttpResponse.json({
          data: c
            ? { items: [mk(2, { source: 'manual', usable: false })], nextCursor: null }
            : { items: [mk(1)], nextCursor: 'c1' },
        })
      }),
    ])
    expect(await screen.findByText('BANCO 1 ↔ VENTA 1')).toBeInTheDocument()
    expect(screen.getByText('Aprendida')).toBeInTheDocument()
    expect(screen.getByText('En uso')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Agregar equivalencia' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Eliminar equivalencia/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cargar más' }))
    expect(await screen.findByText('BANCO 2 ↔ VENTA 2')).toBeInTheDocument()
    expect(screen.getByText('Sin usar')).toBeInTheDocument()
    expect(screen.getByText(/más del doble de aciertos que de rechazos/)).toBeInTheDocument()
    expect(screen.getByText('Agregada a mano')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Lista de equivalencias' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cargar más' })).not.toBeInTheDocument()
  })

  it('búsqueda envía q y distingue vacíos', async () => {
    const qs: (string | null)[] = []
    setup('reviewer', [
      http.get('*/api/v1/aliases', ({ request }) => {
        const q = new URL(request.url).searchParams.get('q')
        qs.push(q)
        return HttpResponse.json({ data: { items: q ? [] : [], nextCursor: null } })
      }),
    ])
    expect(await screen.findByText('Aún no hay equivalencias.')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Buscar equivalencia'), 'visa')
    expect(await screen.findByText('Sin resultados para tu búsqueda.')).toBeInTheDocument()
    expect(qs).toContain('visa')
  })

  it('crea un alias y limpia el formulario', async () => {
    let body: unknown
    setup('owner', [
      http.get('*/api/v1/aliases', () => HttpResponse.json({ data: { items: [], nextCursor: null } })),
      http.post('*/api/v1/aliases', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ data: mk(9) }, { status: 201 })
      }),
    ])
    await screen.findByText('Aún no hay equivalencias.')
    await userEvent.type(await screen.findByLabelText('Texto del banco'), '  VISANET 123 ')
    await userEvent.type(screen.getByLabelText('Texto de ventas'), 'Tarjeta')
    await userEvent.click(screen.getByRole('button', { name: 'Agregar equivalencia' }))
    expect(await screen.findByText('Equivalencia agregada.')).toBeInTheDocument()
    expect(body).toEqual({ bankRef: 'VISANET 123', salesRef: 'Tarjeta' })
    expect(screen.getByLabelText('Texto del banco')).toHaveValue('')
  })

  it('validación local y 409', async () => {
    setup('owner', [
      http.get('*/api/v1/aliases', () => HttpResponse.json({ data: { items: [], nextCursor: null } })),
      http.post('*/api/v1/aliases', () => err('CONFLICT', 'dup', 409)),
    ])
    await userEvent.click(await screen.findByRole('button', { name: 'Agregar equivalencia' }))
    expect(await screen.findByText('El texto del banco es obligatorio.')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Texto del banco'), 'A')
    await userEvent.type(screen.getByLabelText('Texto de ventas'), 'B')
    await userEvent.click(screen.getByRole('button', { name: 'Agregar equivalencia' }))
    expect(await screen.findByText('Esa equivalencia ya existe.')).toBeInTheDocument()
  })

  it('VALIDATION_ERROR del servidor se pinta en su campo', async () => {
    setup('owner', [
      http.get('*/api/v1/aliases', () => HttpResponse.json({ data: { items: [], nextCursor: null } })),
      http.post('*/api/v1/aliases', () =>
        err('VALIDATION_ERROR', 'x', 400, [{ path: 'salesRef', message: 'Sin texto utilizable' }]),
      ),
    ])
    await userEvent.type(await screen.findByLabelText('Texto del banco'), '123')
    await userEvent.type(screen.getByLabelText('Texto de ventas'), '456')
    await userEvent.click(screen.getByRole('button', { name: 'Agregar equivalencia' }))
    expect(await screen.findByText('Sin texto utilizable')).toBeInTheDocument()
    expect(screen.getByLabelText('Texto de ventas')).toHaveAttribute('aria-invalid', 'true')
  })

  it('borra con confirmación y permite cancelar', async () => {
    let deleted = false
    setup('owner', [
      http.get('*/api/v1/aliases', () =>
        HttpResponse.json({ data: { items: deleted ? [] : [mk(1)], nextCursor: null } }),
      ),
      http.delete('*/api/v1/aliases/a1', () => {
        deleted = true
        return new HttpResponse(null, { status: 204 })
      }),
    ])
    const btn = await screen.findByRole('button', { name: 'Eliminar equivalencia BANCO 1 ↔ VENTA 1' })
    await userEvent.click(btn)
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.getByRole('button', { name: /Eliminar equivalencia/ })).toHaveFocus())
    expect(deleted).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: /Eliminar equivalencia/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar eliminación' }))
    expect(await screen.findByText('Aún no hay equivalencias.')).toBeInTheDocument()
    expect(deleted).toBe(true)
  })

  it('muestra error al borrar', async () => {
    setup('owner', [
      http.get('*/api/v1/aliases', () => HttpResponse.json({ data: { items: [mk(1)], nextCursor: null } })),
      http.delete('*/api/v1/aliases/a1', () => err('NOT_FOUND', 'El alias no existe', 404)),
    ])
    await userEvent.click(await screen.findByRole('button', { name: /Eliminar equivalencia/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar eliminación' }))
    expect(await screen.findByText(/ya no existe/)).toBeInTheDocument()
  })

  it('vacío con búsqueda: borrar búsqueda devuelve el foco', async () => {
    setup('reviewer', [http.get('*/api/v1/aliases', () => HttpResponse.json({ data: { items: [], nextCursor: null } }))])
    await userEvent.type(await screen.findByLabelText('Buscar equivalencia'), 'zzz')
    await userEvent.click(await screen.findByRole('button', { name: 'Borrar búsqueda' }))
    expect(screen.getByLabelText('Buscar equivalencia')).toHaveValue('')
    expect(screen.getByLabelText('Buscar equivalencia')).toHaveFocus()
  })

  it('error al cargar muestra Reintentar', async () => {
    let fail = true
    setup('reviewer', [
      http.get('*/api/v1/aliases', () =>
        fail ? err('INTERNAL', 'boom', 500) : HttpResponse.json({ data: { items: [mk(1)], nextCursor: null } }),
      ),
    ])
    expect(await screen.findByText('No se pudieron cargar las equivalencias')).toBeInTheDocument()
    fail = false
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('BANCO 1 ↔ VENTA 1')).toBeInTheDocument()
  })

  it('el vacío explica cómo aparecen y la confirmación explica la consecuencia', async () => {
    setup('owner', [http.get('*/api/v1/aliases', () => HttpResponse.json({ data: { items: [mk(1)], nextCursor: null } }))])
    await userEvent.click(await screen.findByRole('button', { name: /Eliminar equivalencia/ }))
    expect(screen.getByText(/Dejará de usarse en las próximas conciliaciones/)).toBeInTheDocument()
    expect(screen.getByText('En uso')).toBeInTheDocument()
  })
})

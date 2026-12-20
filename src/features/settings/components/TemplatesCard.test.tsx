import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { Role, Template } from '@/lib/api-types'
import { server } from '@/test/server'
import { TemplatesCard } from './TemplatesCard'

const biz: Template = {
  id: 't1', scope: 'business', name: 'Mi banco', source: 'bank', bankCode: 'BI', fileType: 'csv', sheet: null,
  headerRow: 0, hasFingerprint: true, columns: { date: 'Fecha', amount: 3 },
  parse: { dateFormat: 'dd/MM/yyyy', decimalSep: '.', thousandsSep: ',', signMode: 'signed', delimiter: ';' },
  defaultCurrency: 'USD', version: 4, createdAt: '', updatedAt: '',
}
const sys: Template = { ...biz, id: 's1', scope: 'system', name: 'Plantilla base', version: 1 }

function setup(role: Role, list: Template[] = [biz, sys]) {
  server.use(
    http.get('*/auth/me', () =>
      HttpResponse.json({ data: { id: 'u1', businessId: 'b1', email: 'a@b.c', name: 'Ana', role } }),
    ),
    http.get('*/templates', () => HttpResponse.json({ data: list })),
  )
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <TemplatesCard />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

const conflict = (message: string, details: { path?: string; message: string }[] = []) =>
  HttpResponse.json({ error: { code: 'CONFLICT', message, details, requestId: 'r' } }, { status: 409 })

describe('TemplatesCard', () => {
  it('sistema sin acciones y con badge; tipo de archivo visible', async () => {
    setup('owner')
    expect(await screen.findByText('Plantilla base')).toBeInTheDocument()
    expect(screen.getByText('Sistema')).toBeInTheDocument()
    expect(screen.getAllByText('CSV').length).toBe(2)
    expect(screen.getAllByRole('button', { name: /^Editar / })).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Editar Plantilla base' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Borrar Plantilla base' })).not.toBeInTheDocument()
  })

  it('explica qué es una plantilla y por qué la de sistema no se edita', async () => {
    setup('owner')
    expect(await screen.findByText(/en qué columna de tu archivo está cada dato/)).toBeInTheDocument()
    expect(await screen.findByText('Incluida en CuadreFlow; no se puede cambiar.')).toBeInTheDocument()
  })

  it('sin plantillas muestra el estado vacío con enlace para subir un archivo', async () => {
    setup('owner', [])
    expect(await screen.findByText('Aún no tienes plantillas.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Subir un archivo' })).toHaveAttribute('href', '/cargar')
  })

  it('si falla la carga ofrece Reintentar', async () => {
    const user = setup('owner')
    server.use(http.get('*/templates', () => HttpResponse.json({ error: { code: 'INTERNAL', message: 'x' } }, { status: 500 })))
    expect(await screen.findByText('No se pudieron cargar las plantillas')).toBeInTheDocument()
    server.use(http.get('*/templates', () => HttpResponse.json({ data: [biz] })))
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Mi banco')).toBeInTheDocument()
  })

  it('reviewer no ve acciones', async () => {
    setup('reviewer')
    await screen.findByText('Mi banco')
    await waitFor(() => expect(screen.queryByRole('button', { name: /Editar|Borrar/ })).not.toBeInTheDocument())
  })

  it('editar manda el PATCH esperado y avisa', async () => {
    let body: unknown
    const user = setup('owner')
    server.use(
      http.patch('*/templates/t1', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ data: { ...biz, name: 'Banco 2', version: 5 } })
      }),
    )
    await user.click(await screen.findByRole('button', { name: 'Editar Mi banco' }))
    const name = await screen.findByLabelText('Nombre de la plantilla')
    expect(name).toHaveValue('Mi banco')
    expect(screen.getByLabelText(/Monto/)).toHaveValue('4')
    await user.clear(name)
    await user.type(name, 'Banco 2')
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByRole('status')).toHaveTextContent('actualizada')
    expect(body).toEqual({
      version: 4, name: 'Banco 2', headerRow: 0, columns: { date: 'Fecha', amount: 3 },
      parse: { dateFormat: 'dd/MM/yyyy', decimalSep: '.', thousandsSep: ',', signMode: 'signed', delimiter: ';' },
      defaultCurrency: 'USD',
    })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Editar Mi banco' })).toHaveFocus())
  })

  it('409 por versión cierra el formulario y muestra el error en la tarjeta', async () => {
    const user = setup('owner')
    server.use(
      http.patch('*/templates/t1', () =>
        conflict('La plantilla cambió mientras la editabas; recárgala', [{ path: 'version', message: 'desactualizada' }]),
      ),
    )
    await user.click(await screen.findByRole('button', { name: 'Editar Mi banco' }))
    await user.click(await screen.findByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByText(/cambió mientras la editabas/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Nombre de la plantilla')).not.toBeInTheDocument()
  })

  it('409 por nombre repetido mantiene el formulario con lo escrito', async () => {
    const user = setup('owner')
    server.use(http.patch('*/templates/t1', () => conflict('Ya existe una plantilla con ese nombre')))
    await user.click(await screen.findByRole('button', { name: 'Editar Mi banco' }))
    const name = await screen.findByLabelText('Nombre de la plantilla')
    await user.clear(name)
    await user.type(name, 'Repetida')
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByText('Ya existe una plantilla con ese nombre')).toBeInTheDocument()
    expect(screen.getByLabelText('Nombre de la plantilla')).toHaveValue('Repetida')
  })

  it('borrar pide confirmación, avisa que los imports no se afectan y elimina', async () => {
    let deleted = false
    const user = setup('owner')
    server.use(
      http.delete('*/templates/t1', () => {
        deleted = true
        return new HttpResponse(null, { status: 204 })
      }),
    )
    await user.click(await screen.findByRole('button', { name: 'Borrar Mi banco' }))
    expect(screen.getByText(/importaciones ya hechas no se ven afectadas/)).toBeInTheDocument()
    expect(deleted).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Confirmar borrado' }))
    expect(await screen.findByRole('status')).toHaveTextContent('eliminada')
    expect(deleted).toBe(true)
  })

  it('borrar muestra el error del servidor (en uso)', async () => {
    const user = setup('owner')
    server.use(http.delete('*/templates/t1', () => conflict('La plantilla está en uso por una importación en curso')))
    await user.click(await screen.findByRole('button', { name: 'Borrar Mi banco' }))
    await user.click(screen.getByRole('button', { name: 'Confirmar borrado' }))
    expect(await screen.findByText(/en uso por una importación/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByRole('button', { name: 'Borrar Mi banco' })).toBeInTheDocument()
  })
})

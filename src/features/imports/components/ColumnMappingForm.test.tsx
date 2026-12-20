import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import type { Role, Template } from '@/lib/api-types'
import { server } from '@/test/server'
import { ColumnMappingForm } from './ColumnMappingForm'

const headers = ['Fecha', 'Descripción', 'Débito', 'Crédito', 'Saldo']
const sampleRows = [['01/03/2025', 'Pago luz', '150.00', '', '1000.00']]

function setup(role: Role, props: Partial<Parameters<typeof ColumnMappingForm>[0]> = {}) {
  server.use(
    http.get('*/auth/me', () =>
      HttpResponse.json({ data: { id: 'u1', businessId: 'b1', email: 'a@b.c', name: 'Ana', role } }),
    ),
  )
  const onSaved = vi.fn()
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <ColumnMappingForm
        source="bank"
        fileType="csv"
        headers={headers}
        sampleRows={sampleRows}
        onSaved={onSaved}
        {...props}
      />
    </QueryClientProvider>,
  )
  return { onSaved, user: userEvent.setup() }
}

const template = { id: 't1', name: 'Mi banco' } as Template

describe('ColumnMappingForm', () => {
  it('reviewer ve el aviso y no puede enviar', async () => {
    setup('reviewer')
    expect(await screen.findByText(/Solo el propietario puede crear plantillas/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Guardar plantilla' })).toBeDisabled()
  })

  it('debitCredit exige débito y crédito', async () => {
    const { user, onSaved } = setup('owner')
    await user.type(await screen.findByLabelText('Nombre de la plantilla'), 'Mi banco')
    await user.selectOptions(screen.getByLabelText(/Fecha \*/), 'Fecha')
    await user.selectOptions(screen.getByLabelText('Cómo viene el monto'), 'debitCredit')
    await user.click(screen.getByRole('button', { name: 'Guardar plantilla' }))
    expect(await screen.findByText(/«Débito» es obligatoria/)).toBeInTheDocument()
    expect(screen.getByText(/«Crédito» es obligatoria/)).toBeInTheDocument()
    expect(screen.getByLabelText(/Débito \*/)).toHaveAttribute('aria-invalid', 'true')
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('envía el cuerpo correcto y llama onSaved', async () => {
    let body: unknown
    server.use(
      http.post('*/templates', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ data: template }, { status: 201 })
      }),
    )
    const { user, onSaved } = setup('owner')
    await user.type(await screen.findByLabelText('Nombre de la plantilla'), 'Mi banco')
    await user.selectOptions(screen.getByLabelText(/Fecha \*/), 'Fecha')
    await user.selectOptions(screen.getByLabelText('Cómo viene el monto'), 'debitCredit')
    await user.selectOptions(screen.getByLabelText(/Débito \*/), 'Débito')
    await user.selectOptions(screen.getByLabelText(/Crédito \*/), 'Crédito')
    expect(screen.getByText('Ejemplo: 150.00')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Guardar plantilla' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(template))
    expect(body).toEqual({
      name: 'Mi banco',
      source: 'bank',
      fileType: 'csv',
      headerRow: 0,
      columns: { date: 'Fecha', debit: 'Débito', credit: 'Crédito' },
      parse: { dateFormat: 'dd/MM/yyyy', decimalSep: '.', thousandsSep: ',', signMode: 'debitCredit' },
      defaultCurrency: 'GTQ',
      headers,
    })
  })

  it('un error en opciones avanzadas las abre y lleva el foco al campo', async () => {
    const { user } = setup('owner')
    await user.type(await screen.findByLabelText('Nombre de la plantilla'), 'Mi banco')
    await user.selectOptions(screen.getByLabelText(/Fecha \*/), 'Fecha')
    await user.selectOptions(screen.getByLabelText(/Monto \*/), 'Saldo')
    const details = screen.getByText('Opciones avanzadas').closest('details')!
    expect(details.open).toBe(false)
    await user.selectOptions(screen.getByLabelText('Separador de miles'), '.')
    await user.selectOptions(screen.getByLabelText('Separador de centavos'), '.')
    await user.click(screen.getByRole('button', { name: 'Guardar plantilla' }))
    expect(await screen.findByText('Debe ser distinto del separador decimal.')).toBeInTheDocument()
    expect(details.open).toBe(true)
    const field = screen.getByLabelText('Separador de miles')
    await waitFor(() => expect(field).toHaveFocus())
    expect(field.getAttribute('aria-describedby')).toContain('-error')
  })

  it('el aviso de la plantilla usa el nombre del dato en español', () => {
    setup('owner', { mappingIssues: [{ path: 'columns.counterparty', message: 'No está' }] })
    expect(screen.getByText('Quién paga o recibe: No está')).toBeInTheDocument()
  })

  it('la fila de los títulos empieza en 1 por defecto', async () => {
    setup('owner')
    expect(await screen.findByLabelText('Fila de los títulos')).toHaveValue(1)
  })

  it('mapea VALIDATION_ERROR a campos y muestra mappingIssues', async () => {
    server.use(
      http.post('*/templates', () =>
        HttpResponse.json(
          { error: { code: 'VALIDATION_ERROR', message: 'Datos inválidos', details: [{ path: 'name', message: 'Ya existe' }] } },
          { status: 400 },
        ),
      ),
    )
    const { user, onSaved } = setup('owner', { mappingIssues: [{ path: 'columns.date', message: 'No se encontró' }] })
    expect(screen.getByText(/No se encontró/)).toBeInTheDocument()
    await user.type(await screen.findByLabelText('Nombre de la plantilla'), 'Dup')
    await user.selectOptions(screen.getByLabelText(/Fecha \*/), 'Fecha')
    await user.selectOptions(screen.getByLabelText(/Monto \*/), 'Saldo')
    await user.click(screen.getByRole('button', { name: 'Guardar plantilla' }))
    expect(await screen.findByText('Ya existe')).toBeInTheDocument()
    expect(screen.getByLabelText('Nombre de la plantilla')).toHaveAttribute('aria-invalid', 'true')
    expect(onSaved).not.toHaveBeenCalled()
  })
})

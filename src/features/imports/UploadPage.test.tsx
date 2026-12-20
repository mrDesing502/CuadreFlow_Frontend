import { vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '@/test/render-app'
import { server } from '@/test/server'
import { bridgeFormData } from '@/test/multipart'
import type { Import, ImportPreview, Job, Template } from '@/lib/api-types'

const me = { id: 'u1', businessId: 'b1', email: 'a@b.co', name: 'Ana', role: 'owner' }
const tpl = { id: 't1', name: 'Banco Industrial', source: 'bank', fileType: 'csv' } as Template
const preview = (over: Partial<ImportPreview> = {}): ImportPreview => ({
  fileType: 'csv',
  headers: ['Fecha', 'Monto'],
  sampleRows: [['01/03/2025', '150.00']],
  detectedTemplateId: 't1',
  templateId: 't1',
  mappingIssues: [],
  suggestedDateFormat: null,
  ...over,
})
const imp = (over: Partial<Import> = {}) =>
  ({
    id: 'i1',
    fileName: 'enero.csv',
    status: 'done',
    stats: { rows: 12, inserted: 10, dupInFile: 1, dupCrossImport: 0, outOfPeriod: 0, rejected: 1 },
    errors: [{ row: 5, code: 'BAD_DATE', message: 'Fecha inválida' }],
    failedReason: null,
    ...over,
  }) as Import
const job = (over: Partial<Job> = {}): Job =>
  ({ id: 'j1', queue: 'normalize', state: 'completed', progress: null, failedReason: null, ...over }) as Job

function mock(opts: { preview?: ImportPreview; templates?: Template[]; job?: Job; createError?: boolean } = {}) {
  server.use(
    http.get('*/api/v1/auth/me', () => HttpResponse.json({ data: me })),
    http.get('*/api/v1/templates', () => HttpResponse.json({ data: opts.templates ?? [tpl] })),
    http.post('*/api/v1/imports/preview', () => HttpResponse.json({ data: opts.preview ?? preview() })),
    http.post('*/api/v1/imports', () =>
      opts.createError
        ? HttpResponse.json({ error: { code: 'DUPLICATE_FILE', message: 'dup' } }, { status: 409 })
        : HttpResponse.json({ data: { importId: 'i1', jobId: 'j1' } }, { status: 202 }),
    ),
    http.get('*/api/v1/jobs/j1', () => HttpResponse.json({ data: opts.job ?? job() })),
    http.get('*/api/v1/imports/i1', () => HttpResponse.json({ data: imp() })),
  )
}

async function pickFile() {
  const user = userEvent.setup()
  renderApp('/cargar')
  const input = await screen.findByLabelText(/Archivo/)
  await user.upload(input, new File(['a,b'], 'enero.csv', { type: 'text/csv' }))
  return user
}

describe('UploadPage', () => {
  beforeEach(bridgeFormData)
  afterEach(() => vi.unstubAllGlobals())

  it('flujo feliz: vista previa, plantilla detectada, importar y resumen', async () => {
    mock()
    const user = await pickFile()
    expect(await screen.findByRole('columnheader', { name: 'Monto' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText('Plantilla')).toHaveValue('t1'))
    await user.click(screen.getByRole('button', { name: 'Importar' }))
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Estado de la importación' })).toHaveFocus())
    expect(await screen.findByText('Completado')).toBeInTheDocument()
    expect(await screen.findByText('Insertadas')).toBeInTheDocument()
    expect(screen.getByText('Fecha inválida')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cargar otro archivo' }))
    expect(await screen.findByLabelText(/Archivo/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Subir archivos' })).toHaveFocus()
  })

  it('sin plantilla aparece Crear plantilla', async () => {
    mock({ templates: [], preview: preview({ detectedTemplateId: null, templateId: null }) })
    const user = await pickFile()
    await user.click(await screen.findByRole('button', { name: 'Crear plantilla' }))
    expect(await screen.findByRole('heading', { name: 'Nueva plantilla' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Nueva plantilla' })).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Importar' })).toBeDisabled()
  })

  it('crear plantilla: queda seleccionada, repite la vista previa con su templateId e habilita Importar', async () => {
    mock({ templates: [], preview: preview({ detectedTemplateId: null, templateId: null }) })
    const sent: (string | null)[] = []
    const created = { id: 't9', name: 'Mi banco', source: 'bank', fileType: 'csv' } as Template
    let templates: Template[] = []
    server.use(
      http.get('*/api/v1/templates', () => HttpResponse.json({ data: templates })),
      http.post('*/api/v1/templates', () => {
        templates = [created]
        return HttpResponse.json({ data: created }, { status: 201 })
      }),
      http.post('*/api/v1/imports/preview', ({ request }) => {
        const tid = new URL(request.url).searchParams.get('templateId')
        sent.push(tid)
        return HttpResponse.json({
          data: tid ? preview({ detectedTemplateId: null, templateId: tid }) : preview({ detectedTemplateId: null, templateId: null }),
        })
      }),
    )
    const user = await pickFile()
    await user.click(await screen.findByRole('button', { name: 'Crear plantilla' }))
    await user.type(await screen.findByLabelText('Nombre de la plantilla'), 'Mi banco')
    await user.selectOptions(screen.getByLabelText(/Fecha \*/), 'Fecha')
    await user.selectOptions(screen.getByLabelText(/Monto \*/), 'Monto')
    expect(screen.getByRole('button', { name: 'Importar' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Guardar plantilla' }))
    await waitFor(() => expect(sent).toContain('t9'))
    await waitFor(() => expect(screen.getByLabelText('Plantilla')).toHaveValue('t9'))
    expect(screen.queryByRole('heading', { name: 'Nueva plantilla' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Plantilla')).toHaveFocus()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Importar' })).toBeEnabled())
  })

  it('muestra mappingIssues', async () => {
    mock({ preview: preview({ mappingIssues: [{ message: 'Falta la columna Fecha' }] }) })
    await pickFile()
    expect(await screen.findByText('Falta la columna Fecha')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Crear plantilla' })).toBeInTheDocument()
  })

  it('error DUPLICATE_FILE visible', async () => {
    mock({ createError: true })
    const user = await pickFile()
    await waitFor(() => expect(screen.getByLabelText('Plantilla')).toHaveValue('t1'))
    await user.click(screen.getByRole('button', { name: 'Importar' }))
    expect(await screen.findByText(/ya se importó antes/)).toBeInTheDocument()
  })

  it('job failed muestra el motivo', async () => {
    mock({ job: job({ state: 'failed', failedReason: 'Archivo corrupto' }) })
    const user = await pickFile()
    await waitFor(() => expect(screen.getByLabelText('Plantilla')).toHaveValue('t1'))
    await user.click(screen.getByRole('button', { name: 'Importar' }))
    expect(await screen.findByText('Falló')).toBeInTheDocument()
    expect(screen.getByText('Archivo corrupto')).toBeInTheDocument()
  })
})

import { vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '@/test/render-app'
import { server } from '@/test/server'
import { blobStatus, blobUpload } from '@/test/blob'
import { bridgeFormData } from '@/test/multipart'
import type { Import, ImportPreview, Job, Template } from '@/lib/api-types'

const me = { id: 'u1', businessId: 'b1', email: 'a@b.co', name: 'Ana', role: 'owner' }
const tpl = { id: 't1', name: 'Banco Industrial', source: 'bank', fileType: 'csv' } as Template
const salesTpl = { id: 's1', name: 'Ventas Visa', source: 'sales', fileType: 'csv' } as Template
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

function mock(
  opts: { preview?: ImportPreview; templates?: Template[]; job?: Job; createError?: boolean; role?: 'owner' | 'reviewer' } = {},
) {
  server.use(
    http.get('*/api/v1/auth/me', () => HttpResponse.json({ data: { ...me, role: opts.role ?? 'owner' } })),
    http.get('*/api/v1/templates', () => HttpResponse.json({ data: opts.templates ?? [tpl] })),
    http.post('*/api/v1/imports/preview', () => HttpResponse.json({ data: opts.preview ?? preview() })),
    // Backend con disco: la página cae al multipart.
    http.post('*/api/v1/imports/direct/token', () =>
      HttpResponse.json({ error: { code: 'DIRECT_UPLOAD_DISABLED', message: 'x' } }, { status: 409 }),
    ),
    http.post('*/api/v1/imports', () =>
      opts.createError
        ? HttpResponse.json({ error: { code: 'DUPLICATE_FILE', message: 'dup' } }, { status: 409 })
        : HttpResponse.json({ data: { importId: 'i1', jobId: 'j1' } }, { status: 202 }),
    ),
    http.get('*/api/v1/jobs/j1', () => HttpResponse.json({ data: opts.job ?? job() })),
    http.get('*/api/v1/imports/i1', () => HttpResponse.json({ data: imp() })),
  )
}

async function pickFile(source: 'Banco' | 'Ventas' = 'Banco', file = new File(['a,b'], 'enero.csv', { type: 'text/csv' })) {
  const user = userEvent.setup()
  renderApp('/cargar')
  await user.click(await screen.findByRole('radio', { name: source }))
  await user.upload(await screen.findByLabelText('Archivo (.csv o .xlsx)'), file)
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
    await user.click(screen.getByRole('button', { name: 'Subir otro archivo' }))
    expect(await screen.findByLabelText('Archivo (.csv o .xlsx)')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Subir archivos' })).toHaveFocus()
  })

  it('subida directa: muestra el avance y luego el estado de la importación', async () => {
    mock()
    let finish = () => {}
    const done = new Promise<void>((resolve) => {
      finish = resolve
    })
    const uploadUrl = 'https://store.blob.vercel-storage.com/uploads/d-1.csv'
    server.use(
      http.post('*/api/v1/imports/direct/token', () =>
        HttpResponse.json(
          { data: { pathname: 'uploads/d-1.csv', uploadUrl, method: 'PUT', headers: {}, validUntil: 1 } },
          { status: 201 },
        ),
      ),
      ...blobUpload(uploadUrl, async () => {
        await done
        return blobStatus(200)
      }),
      http.post('*/api/v1/imports/direct', () =>
        HttpResponse.json({ data: { importId: 'i1', jobId: 'j1' } }, { status: 202 }),
      ),
    )
    // jsdom no mide el avance real: se simula un evento de progreso al enviar.
    const realSend = XMLHttpRequest.prototype.send
    const send = vi.spyOn(XMLHttpRequest.prototype, 'send').mockImplementation(function (this: XMLHttpRequest, body) {
      realSend.call(this, body)
      this.upload.dispatchEvent(new ProgressEvent('progress', { lengthComputable: true, loaded: 45, total: 100 }))
    })
    const user = await pickFile()
    await waitFor(() => expect(screen.getByLabelText('Plantilla')).toHaveValue('t1'))
    await user.click(screen.getByRole('button', { name: 'Importar' }))
    expect(await screen.findByText('Subiendo tu archivo… 40 %')).toHaveAttribute('aria-live', 'polite')
    finish()
    expect(await screen.findByRole('heading', { name: 'Estado de la importación' })).toBeInTheDocument()
    send.mockRestore()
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

  it('error DUPLICATE_FILE visible y no deja importar otra vez el mismo archivo', async () => {
    mock({ createError: true })
    const user = await pickFile()
    await waitFor(() => expect(screen.getByLabelText('Plantilla')).toHaveValue('t1'))
    await user.click(screen.getByRole('button', { name: 'Importar' }))
    expect(await screen.findByText('Este archivo ya se subió antes')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Importar' })).toBeDisabled()
    expect(screen.getByText('Elige otro archivo para importar.')).toBeInTheDocument()
  })

  it('job failed muestra el motivo', async () => {
    mock({ job: job({ state: 'failed', failedReason: 'Archivo corrupto' }) })
    const user = await pickFile()
    await waitFor(() => expect(screen.getByLabelText('Plantilla')).toHaveValue('t1'))
    await user.click(screen.getByRole('button', { name: 'Importar' }))
    expect(await screen.findByText('Falló')).toBeInTheDocument()
    expect(screen.getByText('Archivo corrupto')).toBeInTheDocument()
  })

  it('pasos: sin tipo elegido, la zona está deshabilitada y el paso 1 es el actual', async () => {
    mock()
    renderApp('/cargar')
    const input = await screen.findByLabelText('Archivo (.csv o .xlsx)')
    expect(input).toBeDisabled()
    expect(screen.getByText('Primero elige qué archivo es y el mes')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Banco' })).not.toBeChecked()
    expect(screen.getByRole('radio', { name: 'Ventas' })).not.toBeChecked()
    const steps = screen.getByRole('list', { name: 'Pasos' })
    expect(steps.querySelector('[aria-current="step"]')).toHaveTextContent('Qué archivo es')
    await userEvent.setup().click(screen.getByRole('radio', { name: 'Banco' }))
    expect(input).toBeEnabled()
    expect(steps.querySelector('[aria-current="step"]')).toHaveTextContent('Súbelo')
  })

  it('arrastrar y soltar un archivo lo lee', async () => {
    mock()
    const user = userEvent.setup()
    renderApp('/cargar')
    await user.click(await screen.findByRole('radio', { name: 'Banco' }))
    const zone = screen.getByTestId('dropzone')
    fireEvent.dragEnter(zone)
    expect(zone).toHaveAttribute('data-dragging')
    fireEvent.drop(zone, { dataTransfer: { files: [new File(['a,b'], 'marzo.CSV', { type: 'text/csv' })] } })
    expect(await screen.findByRole('columnheader', { name: 'Monto' })).toBeInTheDocument()
    expect(zone).not.toHaveAttribute('data-dragging')
    expect(screen.getByText('marzo.CSV')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cambiar archivo' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Vista previa' })).toHaveAttribute('tabindex', '0')
  })

  it('rechaza extensión no válida, .xls, vacío y varios archivos', async () => {
    mock()
    const user = userEvent.setup()
    renderApp('/cargar')
    await user.click(await screen.findByRole('radio', { name: 'Banco' }))
    const zone = screen.getByTestId('dropzone')
    const drop = (...files: File[]) => fireEvent.drop(zone, { dataTransfer: { files } })
    drop(new File(['x'], 'nota.pdf'))
    expect(await screen.findByText('Este tipo de archivo no sirve')).toBeInTheDocument()
    drop(new File(['x'], 'viejo.xls'))
    expect(await screen.findByText('No leemos archivos .xls')).toBeInTheDocument()
    expect(screen.getByText(/guárdalo como \.xlsx/)).toBeInTheDocument()
    drop(new File([], 'vacio.csv'))
    expect(await screen.findByText('El archivo está vacío')).toBeInTheDocument()
    drop(new File(['a'], 'a.csv'), new File(['b'], 'b.csv'))
    expect(await screen.findByText('Soltaste más de un archivo')).toBeInTheDocument()
    expect(screen.queryByText('Leyendo tu archivo…')).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Monto' })).not.toBeInTheDocument()
  })

  it('archivo de la otra fuente: avisa y «Cambiar a Ventas» selecciona su plantilla', async () => {
    mock({
      templates: [tpl, salesTpl],
      preview: preview({ detectedTemplateId: 's1', templateId: 's1' }),
    })
    const user = await pickFile('Banco')
    expect(await screen.findByText('Este archivo parece de Ventas')).toBeInTheDocument()
    expect(screen.getByLabelText('Plantilla')).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Importar' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Cambiar a Ventas' }))
    await waitFor(() => expect(screen.getByLabelText('Plantilla')).toHaveValue('s1'))
    expect(screen.getByRole('radio', { name: 'Ventas' })).toBeChecked()
    expect(screen.queryByText('Este archivo parece de Ventas')).not.toBeInTheDocument()
    expect(screen.getByText('Reconocimos el formato')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Importar' })).toBeEnabled()
  })

  it('reviewer no ve «Crear plantilla» y se le explica', async () => {
    mock({ role: 'reviewer', templates: [], preview: preview({ detectedTemplateId: null, templateId: null }) })
    await pickFile()
    expect(await screen.findByText(/Solo el propietario puede crear plantillas/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Crear plantilla' })).not.toBeInTheDocument()
  })

  it('error de lectura: muestra qué pasó y «Intentar de nuevo» repite la vista previa', async () => {
    let calls = 0
    mock()
    server.use(
      http.post('*/api/v1/imports/preview', () => {
        calls += 1
        return calls === 1
          ? HttpResponse.json({ error: { code: 'UNSUPPORTED_FILE', message: 'x' } }, { status: 415 })
          : HttpResponse.json({ data: preview() })
      }),
    )
    const user = await pickFile()
    expect(await screen.findByText('No pudimos leer este tipo de archivo')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Intentar de nuevo' }))
    expect(await screen.findByRole('columnheader', { name: 'Monto' })).toBeInTheDocument()
    expect(calls).toBe(2)
  })

  it('traduce la ruta de mappingIssues a la etiqueta de la columna', async () => {
    mock({ preview: preview({ mappingIssues: [{ path: 'columns.date', message: 'La columna no existe en el archivo' }] }) })
    await pickFile()
    expect(await screen.findByText('Fecha: La columna no existe en el archivo')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Importar' })).toBeDisabled()
  })

  it('cambiar de fuente cierra «Nueva plantilla» para no guardarla con la fuente anterior', async () => {
    mock({ templates: [], preview: preview({ detectedTemplateId: null, templateId: null }) })
    const user = await pickFile()
    await user.click(await screen.findByRole('button', { name: 'Crear plantilla' }))
    expect(await screen.findByRole('region', { name: 'Nueva plantilla' })).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Ventas' }))
    expect(screen.queryByRole('region', { name: 'Nueva plantilla' })).not.toBeInTheDocument()
  })

  it('si fallan las plantillas lo dice y no afirma que no hay', async () => {
    mock()
    server.use(
      http.get('*/api/v1/templates', () =>
        HttpResponse.json({ error: { code: 'FORBIDDEN', message: 'x' } }, { status: 403 }),
      ),
    )
    await pickFile()
    expect(await screen.findByText('No se pudieron cargar las plantillas')).toBeInTheDocument()
    expect(screen.queryByText(/No hay plantillas/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Importar' })).toBeDisabled()
  })
})

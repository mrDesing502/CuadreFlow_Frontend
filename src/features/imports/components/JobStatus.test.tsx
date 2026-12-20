import { screen, render, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { vi } from 'vitest'
import { createQueryClient } from '@/lib/query-client'
import { server } from '@/test/server'
import { useReviewStore } from '@/features/review/store'
import type { Import, Job } from '@/lib/api-types'
import { JobStatus } from './JobStatus'

const job = (over: Partial<Job> = {}): Job =>
  ({ id: 'j1', queue: 'normalize', state: 'completed', progress: null, failedReason: null, ...over }) as Job
const imp = (over: Partial<Import> = {}) =>
  ({
    id: 'i1',
    periodId: 'p9',
    fileName: 'enero.csv',
    status: 'done',
    stats: { rows: 1200, inserted: 1000, dupInFile: 1, dupCrossImport: 0, outOfPeriod: 3, rejected: 2 },
    errors: [{ row: 5, code: 'BAD_DATE', message: 'Fecha inválida' }],
    failedReason: null,
    ...over,
  }) as Import

function mock(j: Job, i: Import | 'error' = imp()) {
  server.use(
    http.get('*/api/v1/jobs/j1', () => HttpResponse.json({ data: j })),
    http.get('*/api/v1/imports/i1', () =>
      i === 'error'
        ? HttpResponse.json({ error: { code: 'NOT_FOUND', message: 'x' } }, { status: 404 })
        : HttpResponse.json({ data: i }),
    ),
  )
}

function setup() {
  const onReset = vi.fn()
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter>
        <JobStatus jobId="j1" importId="i1" onReset={onReset} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return onReset
}

describe('JobStatus', () => {
  beforeEach(() => useReviewStore.getState().setSelectedPeriodId(null))

  it('en curso sin total muestra filas leídas y oculta la fase', async () => {
    mock(job({ state: 'active', progress: { phase: 'insert', processed: 2500, total: null } }))
    setup()
    expect(await screen.findByText('Procesando')).toBeInTheDocument()
    expect(screen.getByText(/Puedes salir de esta página/)).toBeInTheDocument()
    expect(screen.getByText('2,500 filas leídas')).toBeInTheDocument()
    expect(screen.queryByText(/insert/)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /siguiente paso/ })).not.toBeInTheDocument()
  })

  it('completado: cifras, enlace, mes seleccionado y errores plegados', async () => {
    mock(job())
    setup()
    expect(await screen.findByText(/Se agregaron 1,000 movimientos de enero\.csv/)).toBeInTheDocument()
    expect(screen.getByText('Estado:')).toHaveTextContent('Completado')
    expect(screen.getByText('Repetidas en el archivo')).toBeInTheDocument()
    expect(screen.getByText(/comprueba que elegiste el mes/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver tu siguiente paso' })).toHaveAttribute('href', '/')
    expect(screen.getByText('Ver filas con error (2)')).toBeInTheDocument()
    expect(screen.getByText(/Mostramos las primeras 1/)).toBeInTheDocument()
    await waitFor(() => expect(useReviewStore.getState().selectedPeriodId).toBe('p9'))
  })

  it('completado con 0 agregados lo explica', async () => {
    mock(job(), imp({ stats: { rows: 5, inserted: 0, dupInFile: 0, dupCrossImport: 5, outOfPeriod: 0, rejected: 0 }, errors: [] }))
    setup()
    expect(await screen.findByText(/No se agregó ningún movimiento/)).toBeInTheDocument()
  })

  it('falló: motivo y solución', async () => {
    mock(job({ state: 'failed' }), imp({ status: 'failed', failedReason: 'El CSV está mal formado' }))
    const onReset = setup()
    expect(await screen.findByText('No pudimos importar el archivo')).toBeInTheDocument()
    expect(await screen.findByText('El CSV está mal formado')).toBeInTheDocument()
    expect(screen.getByText(/guárdalo como \.xlsx o \.csv/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Subir otro archivo' }))
    expect(onReset).toHaveBeenCalled()
  })

  it('error al consultar ofrece Intentar de nuevo', async () => {
    mock(job(), 'error')
    setup()
    expect(await screen.findByText('No encontramos lo que buscas')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Intentar de nuevo' })).toBeInTheDocument()
  })

  it('aclara que las repetidas y las de otro mes sí se agregaron, marcadas', async () => {
    mock(job(), imp({ stats: { rows: 9, inserted: 9, dupInFile: 1, dupCrossImport: 0, outOfPeriod: 2, rejected: 0 }, errors: [] }))
    setup()
    expect(await screen.findByText(/Las filas repetidas también se agregaron/)).toBeInTheDocument()
    expect(screen.getByText(/Las filas de otro mes también se agregaron/)).toBeInTheDocument()
  })
})

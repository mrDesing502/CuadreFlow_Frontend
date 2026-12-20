import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { BusinessSettings } from '@/lib/api-types'
import { server } from '@/test/server'
import { makeBusinessSettings } from '@/test/settings-fixture'
import { BusinessSettingsCard } from './BusinessSettingsCard'

const me = (role: 'owner' | 'reviewer') =>
  http.get('*/api/v1/auth/me', () =>
    HttpResponse.json({ data: { id: 'u1', businessId: 'b1', email: 'a@b.co', name: 'Ana', role } }),
  )

function setup(role: 'owner' | 'reviewer', initial = makeBusinessSettings()) {
  let current: BusinessSettings = initial
  const bodies: BusinessSettings[] = []
  server.use(
    me(role),
    http.get('*/api/v1/settings', () => HttpResponse.json({ data: current })),
    http.put('*/api/v1/settings', async ({ request }) => {
      const body = (await request.json()) as BusinessSettings
      bodies.push(body)
      current = { ...body, version: body.version + 1 }
      return HttpResponse.json({ data: current })
    }),
  )
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <BusinessSettingsCard />
    </QueryClientProvider>,
  )
  return { bodies, setCurrent: (s: BusinessSettings) => (current = s), qc }
}

async function editable(label: string) {
  const el = await screen.findByLabelText(label)
  await waitFor(() => expect(el).toBeEnabled())
  return el
}

const save = () => screen.getByRole('button', { name: /guardar cambios/i })

describe('BusinessSettingsForm', () => {
  it('owner: muestra unidades humanas, guardar deshabilitado sin cambios y envía el objeto completo', async () => {
    const user = userEvent.setup()
    const { bodies } = setup('owner')
    const abs = await editable('Tolerancia fija (Q)')
    expect(abs).toHaveValue('1.00')
    expect(screen.getByLabelText('Tolerancia porcentual (%)')).toHaveValue('0.2')
    expect(screen.getByLabelText('Tope de tolerancia (Q)')).toHaveValue('25.00')
    expect(save()).toBeDisabled()

    await user.clear(abs)
    await user.type(abs, '2.5')
    expect(save()).toBeEnabled()
    await user.click(save())

    expect(await screen.findByRole('status')).toHaveTextContent('Configuración guardada')
    expect(bodies).toHaveLength(1)
    const expected = makeBusinessSettings()
    expected.matching.tolerance.absCents = 250
    expect(bodies[0]).toEqual(expected)
    await waitFor(() => expect(save()).toBeDisabled())
    expect(screen.getByText(/próxima conciliación/i)).toBeInTheDocument()
  })

  it('validación cruzada: suggested > auto bloquea el envío', async () => {
    const user = userEvent.setup()
    const { bodies } = setup('owner')
    const sug = await editable('Proponer para revisar desde (puntaje)')
    await user.clear(sug)
    await user.type(sug, '95')
    await user.click(save())
    expect(await screen.findByText(/menor o igual que el puntaje para aprobar solo/i)).toBeInTheDocument()
    expect(bodies).toHaveLength(0)
  })

  it('reviewer: campos deshabilitados, aviso y sin botón guardar', async () => {
    setup('reviewer')
    expect(await screen.findByText('Solo lectura')).toBeInTheDocument()
    expect(screen.getByText('Solo el propietario puede cambiar la configuración.')).toBeInTheDocument()
    expect(screen.getByLabelText('Tolerancia fija (Q)')).toBeDisabled()
    expect(screen.queryByRole('button', { name: /guardar/i })).not.toBeInTheDocument()
  })

  it('409: avisa, recarga y el siguiente guardado usa la versión nueva', async () => {
    const user = userEvent.setup()
    const { bodies, setCurrent } = setup('owner')
    let first = true
    server.use(
      http.put('*/api/v1/settings', async ({ request }) => {
        const body = (await request.json()) as BusinessSettings
        bodies.push(body)
        if (first) {
          first = false
          const fresh = makeBusinessSettings({ version: 5 })
          fresh.matching.tolerance.capCents = 5000
          setCurrent(fresh)
          return HttpResponse.json(
            { error: { code: 'CONFLICT', message: 'La configuración cambió.', details: [] } },
            { status: 409 },
          )
        }
        return HttpResponse.json({ data: { ...body, version: body.version + 1 } })
      }),
    )
    const abs = await editable('Tolerancia fija (Q)')
    await user.clear(abs)
    await user.type(abs, '3')
    await user.click(save())

    expect(await screen.findByText('La configuración se recargó')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText('Tope de tolerancia (Q)')).toHaveValue('50.00'))
    expect(screen.getByLabelText('Tolerancia fija (Q)')).toHaveValue('1.00')

    await user.clear(screen.getByLabelText('Tolerancia fija (Q)'))
    await user.type(screen.getByLabelText('Tolerancia fija (Q)'), '4')
    await user.click(save())
    await screen.findByRole('status')
    expect(bodies).toHaveLength(2)
    expect(bodies[0]!.version).toBe(1)
    expect(bodies[1]!.version).toBe(5)
    expect(bodies[1]!.matching.tolerance).toMatchObject({ absCents: 400, capCents: 5000 })
  })

  it('un refetch con la misma versión no borra lo que se escribe', async () => {
    const user = userEvent.setup()
    const { qc } = setup('owner')
    const abs = await editable('Tolerancia fija (Q)')
    await user.clear(abs)
    await user.type(abs, '7')
    await qc.invalidateQueries({ queryKey: ['settings', 'detail'] })
    expect(screen.getByLabelText('Tolerancia fija (Q)')).toHaveValue('7')
    expect(screen.queryByText('La configuración se recargó')).not.toBeInTheDocument()
  })

  it('reducir la retención exige confirmación', async () => {
    const user = userEvent.setup()
    const { bodies } = setup('owner')
    const months = await editable('Meses de conservación')
    expect(screen.queryByText(/Reducir la conservación/)).not.toBeInTheDocument()
    await user.clear(months)
    await user.type(months, '12')
    expect(screen.getByText(/Reducir la conservación borra datos/)).toBeInTheDocument()
    expect(screen.getByText(/cerrados hace más de 12 meses/)).toBeInTheDocument()
    expect(save()).toBeDisabled()
    await user.click(screen.getByLabelText(/Entiendo que los meses cerrados/))
    expect(save()).toBeEnabled()
    await user.click(save())
    await screen.findByRole('status')
    expect(bodies[0]!.retention.months).toBe(12)
  })

  it('VALIDATION_ERROR con path conocido se pinta en el campo', async () => {
    const user = userEvent.setup()
    setup('owner')
    server.use(
      http.put('*/api/v1/settings', () =>
        HttpResponse.json(
          {
            error: {
              code: 'VALIDATION_ERROR',
              message: 'x',
              details: [{ path: 'matching.thresholds.suggested', message: 'suggested debe ser <= auto' }],
            },
          },
          { status: 400 },
        ),
      ),
    )
    const lag = await editable('Plazo máximo (días hábiles)')
    await user.clear(lag)
    await user.type(lag, '4')
    await user.click(save())
    expect(await screen.findByText('suggested debe ser <= auto')).toBeInTheDocument()
    expect(screen.getByLabelText('Proponer para revisar desde (puntaje)')).toHaveAttribute('aria-invalid', 'true')
  })

  it('muestra ejemplos calculados con lo escrito y los oculta si no es válido', async () => {
    const user = userEvent.setup()
    setup('owner')
    const abs = await editable('Tolerancia fija (Q)')
    expect(screen.getByText(/acepta hasta Q 2\.00 de diferencia/)).toBeInTheDocument()
    expect(screen.getByText(/Con 85 o más se aprueba solo/)).toBeInTheDocument()
    await user.clear(abs)
    await user.type(abs, '5')
    expect(screen.getByText(/acepta hasta Q 5\.00 de diferencia/)).toBeInTheDocument()
    await user.clear(abs)
    await user.type(abs, 'x')
    expect(screen.queryByText(/acepta hasta/)).not.toBeInTheDocument()
  })

  it('las comisiones van plegadas por procesador', async () => {
    setup('owner')
    await editable('Tolerancia fija (Q)')
    const details = document.querySelectorAll('details')
    expect(details).toHaveLength(3)
    details.forEach((d) => expect(d.open).toBe(false))
    expect(screen.getByText('VISANET').closest('summary')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Comisiones de tarjetas' })).toBeInTheDocument()
  })

  it('error de Zod en un procesador abre su details y enfoca el campo', async () => {
    const user = userEvent.setup()
    setup('owner')
    await editable('Tolerancia fija (Q)')
    const second = document.querySelectorAll('details')[1] as HTMLDetailsElement
    const field = within(second).getByLabelText('Comisión general (%)')
    await user.clear(field)
    await user.type(field, 'abc')
    await user.click(save())
    await waitFor(() => expect(second.open).toBe(true))
    expect((document.querySelectorAll('details')[0] as HTMLDetailsElement).open).toBe(false)
    expect(field).toHaveFocus()
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(within(second).getByText('1 campo por corregir')).toBeInTheDocument()
  })

  it('error del servidor en un procesador abre su details y enfoca el campo', async () => {
    const user = userEvent.setup()
    setup('owner')
    server.use(
      http.put('*/api/v1/settings', () =>
        HttpResponse.json(
          {
            error: {
              code: 'VALIDATION_ERROR',
              message: 'x',
              details: [{ path: 'matching.commissions.processors.2.defaultFee.pct', message: 'Comisión fuera de rango' }],
            },
          },
          { status: 400 },
        ),
      ),
    )
    const lag = await editable('Plazo máximo (días hábiles)')
    await user.clear(lag)
    await user.type(lag, '4')
    await user.click(save())
    const third = document.querySelectorAll('details')[2] as HTMLDetailsElement
    expect(await screen.findByText('Comisión fuera de rango')).toBeInTheDocument()
    expect(third.open).toBe(true)
    expect(within(third).getByLabelText('Comisión general (%)')).toHaveFocus()
  })

  it('error al cargar muestra Reintentar', async () => {
    let fail = true
    server.use(
      me('owner'),
      http.get('*/api/v1/settings', () =>
        fail
          ? HttpResponse.json({ error: { code: 'INTERNAL', message: 'boom', details: [] } }, { status: 500 })
          : HttpResponse.json({ data: makeBusinessSettings() }),
      ),
    )
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={qc}>
        <BusinessSettingsCard />
      </QueryClientProvider>,
    )
    expect(await screen.findByText('No se pudo cargar la configuración')).toBeInTheDocument()
    fail = false
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByLabelText('Tolerancia fija (Q)')).toBeInTheDocument()
  })
})

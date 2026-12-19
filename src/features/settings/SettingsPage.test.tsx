import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { renderApp } from '@/test/render-app'
import { server } from '@/test/server'

const user = { id: 'u1', businessId: 'b1', email: 'a@b.co', name: 'Ana Pérez', role: 'reviewer' }

describe('SettingsPage', () => {
  it('muestra cuenta y plantillas', async () => {
    server.use(
      http.get('*/api/v1/auth/me', () => HttpResponse.json({ data: user })),
      http.get('*/api/v1/templates', () =>
        HttpResponse.json({ data: [{ id: 't1', name: 'Banco Industrial', source: 'bank' }] }),
      ),
    )
    renderApp('/ajustes')
    expect(await screen.findByText('Ana Pérez')).toBeInTheDocument()
    expect(screen.getByText('Revisor')).toBeInTheDocument()
    expect(await screen.findByText('Banco Industrial')).toBeInTheDocument()
  })

  it('muestra estado vacío de plantillas', async () => {
    server.use(
      http.get('*/api/v1/auth/me', () => HttpResponse.json({ data: user })),
      http.get('*/api/v1/templates', () => HttpResponse.json({ data: [] })),
    )
    renderApp('/ajustes')
    expect(await screen.findByText('Aún no hay plantillas.')).toBeInTheDocument()
  })
})

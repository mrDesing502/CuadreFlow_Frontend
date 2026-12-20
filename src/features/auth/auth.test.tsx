import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '@/test/render-app'
import { server } from '@/test/server'

const user = { id: 'u1', businessId: 'b1', email: 'a@b.co', name: 'Ana Pérez', role: 'owner' }
const unauthorized = () =>
  HttpResponse.json({ error: { code: 'UNAUTHORIZED', message: 'No autenticado' } }, { status: 401 })

describe('auth', () => {
  it('redirige a /login sin sesión', async () => {
    server.use(http.get('*/api/v1/auth/me', unauthorized))
    const router = renderApp('/ajustes')
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
  })

  it('login correcto vuelve a la ruta de destino', async () => {
    let logged = false
    server.use(
      http.get('*/api/v1/auth/me', () => (logged ? HttpResponse.json({ data: user }) : unauthorized())),
      http.post('*/api/v1/auth/login', () => {
        logged = true
        return HttpResponse.json({ data: user })
      }),
      http.get('*/api/v1/templates', () => HttpResponse.json({ data: [] })),
    )
    const router = renderApp('/ajustes')
    await userEvent.type(await screen.findByLabelText('Correo'), 'a@b.co')
    await userEvent.type(screen.getByLabelText('Contraseña'), 'secreto')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('heading', { name: 'Ajustes' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/ajustes')
    expect(screen.getAllByText('Ana Pérez').length).toBeGreaterThan(0)
  })

  it('muestra error de API y RATE_LIMITED', async () => {
    server.use(
      http.get('*/api/v1/auth/me', unauthorized),
      http.post('*/api/v1/auth/login', () =>
        HttpResponse.json({ error: { code: 'RATE_LIMITED', message: 'x' } }, { status: 429 }),
      ),
    )
    renderApp('/login')
    await userEvent.type(await screen.findByLabelText('Correo'), 'a@b.co')
    await userEvent.type(screen.getByLabelText('Contraseña'), 'mala')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText(/Demasiados intentos/)).toBeInTheDocument()
  })

  it('valida el formulario en el cliente', async () => {
    server.use(http.get('*/api/v1/auth/me', unauthorized))
    renderApp('/login')
    await userEvent.click(await screen.findByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText('Ingresa tu correo')).toBeInTheDocument()
  })

  it('logout vuelve a /login', async () => {
    let logged = true
    server.use(
      http.get('*/api/v1/auth/me', () => (logged ? HttpResponse.json({ data: user }) : unauthorized())),
      http.post('*/api/v1/auth/logout', () => {
        logged = false
        return new HttpResponse(null, { status: 204 })
      }),
      http.get('*/api/v1/periods', () => HttpResponse.json({ data: { items: [], nextCursor: null } })),
    )
    const router = renderApp('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Cerrar sesión' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument()
  })

  it('si el logout falla avisa y no muestra el login', async () => {
    server.use(
      http.get('*/api/v1/auth/me', () => HttpResponse.json({ data: user })),
      http.post('*/api/v1/auth/logout', () =>
        HttpResponse.json({ error: { code: 'INTERNAL', message: 'x' } }, { status: 500 }),
      ),
      http.get('*/api/v1/periods', () => HttpResponse.json({ data: { items: [], nextCursor: null } })),
    )
    const router = renderApp('/')
    const button = await screen.findByRole('button', { name: 'Cerrar sesión' })
    await userEvent.click(button)
    expect(await screen.findByText(/No se pudo cerrar la sesión/)).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
    expect(button).toBeEnabled()
  })

  it('si el logout responde 401 la sesión ya no existe: vuelve a /login', async () => {
    server.use(
      http.get('*/api/v1/auth/me', () => HttpResponse.json({ data: user })),
      http.post('*/api/v1/auth/logout', unauthorized),
      http.get('*/api/v1/periods', () => HttpResponse.json({ data: { items: [], nextCursor: null } })),
    )
    const router = renderApp('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Cerrar sesión' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
  })

  it('el shell ofrece enlace para saltar al contenido y cerrar sesión con nombre accesible', async () => {
    server.use(
      http.get('*/api/v1/auth/me', () => HttpResponse.json({ data: user })),
      http.get('*/api/v1/periods', () => HttpResponse.json({ data: { items: [], nextCursor: null } })),
    )
    renderApp('/')
    const skip = await screen.findByRole('link', { name: 'Saltar al contenido' })
    expect(skip).toHaveAttribute('href', '#contenido')
    expect(document.getElementById('contenido')).toHaveAttribute('tabindex', '-1')
    expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Inicio' })[0]).toHaveAttribute('aria-current', 'page')
  })
})

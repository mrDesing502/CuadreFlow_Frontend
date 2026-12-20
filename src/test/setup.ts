import '@testing-library/jest-dom/vitest'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { configure } from '@testing-library/react'
import { server } from './server'

// Las páginas cargan en diferido: con la máquina ocupada, 1 s (valor por defecto) no siempre alcanza.
configure({ asyncUtilTimeout: 4000 })

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

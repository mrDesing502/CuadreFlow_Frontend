import { ApiError } from '@/lib/api'
import { failedReasonSolution, importErrorHelp } from './errors'

describe('importErrorHelp', () => {
  it('conoce un código y cae a un texto genérico con uno desconocido', () => {
    expect(importErrorHelp(new ApiError({ status: 409, code: 'DUPLICATE_FILE', message: 'x' })).title).toMatch(/ya se subió/)
    expect(importErrorHelp(new ApiError({ status: 500, code: 'RARO' as never, message: 'x' })).title).toBe('Algo salió mal')
    expect(importErrorHelp(new Error('x')).solution).toMatch(/Vuelve a intentarlo/)
  })
})

describe('failedReasonSolution', () => {
  it.each([
    ['La plantilla no encaja con las columnas del archivo', /plantilla/],
    ['El archivo no tiene filas válidas', /movimientos/],
    ['El archivo supera el máximo de 200000 filas', /Divide/],
    ['El CSV está mal formado', /\.xlsx o \.csv/],
    ['Error interno al procesar el archivo', /Vuelve a subir/],
    [null, /Vuelve a subir/],
  ])('%s', (reason, expected) => {
    expect(failedReasonSolution(reason)).toMatch(expected)
  })
})

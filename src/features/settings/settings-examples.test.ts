import { describe, expect, it } from 'vitest'
import { formatQ, thresholdsExample, toleranceExample } from './settings-examples'

describe('formatQ', () => {
  it('agrupa miles y usa dos decimales', () => {
    expect(formatQ(100000)).toBe('Q 1,000.00')
    expect(formatQ(5)).toBe('Q 0.05')
    expect(formatQ(123456789)).toBe('Q 1,234,567.89')
  })
})

describe('toleranceExample', () => {
  it('toma el mayor entre la fija y el porcentaje', () => {
    expect(toleranceExample({ abs: '1.00', pct: '0.2', cap: '25.00' })).toBe(
      'Una venta de Q 1,000.00 acepta hasta Q 2.00 de diferencia.',
    )
    expect(toleranceExample({ abs: '5', pct: '0.2', cap: '25' })).toContain('hasta Q 5.00')
  })
  it('no pasa del tope', () => {
    expect(toleranceExample({ abs: '1', pct: '10', cap: '25' })).toContain('hasta Q 25.00')
  })
  it('se oculta con valores inválidos', () => {
    expect(toleranceExample({ abs: '', pct: '0.2', cap: '25' })).toBeNull()
    expect(toleranceExample({ abs: '1', pct: 'x', cap: '25' })).toBeNull()
    expect(toleranceExample({ abs: '1', pct: '150', cap: '25' })).toBeNull()
    expect(toleranceExample({ abs: '1.001', pct: '1', cap: '25' })).toBeNull()
  })
})

describe('thresholdsExample', () => {
  it('describe las tres zonas con los valores escritos', () => {
    expect(thresholdsExample({ auto: '90', suggested: '60' })).toBe(
      'Con 90 o más se aprueba solo; con 60 o más y menos de 90 va a «Por revisar»; con menos de 60 no se propone.',
    )
    expect(thresholdsExample({ auto: '85.5', suggested: '60' })).toContain('85.5')
  })
  it('se oculta si es inválido o el sugerido supera al automático', () => {
    expect(thresholdsExample({ auto: '', suggested: '60' })).toBeNull()
    expect(thresholdsExample({ auto: '50', suggested: '60' })).toBeNull()
    expect(thresholdsExample({ auto: '101', suggested: '60' })).toBeNull()
  })
})

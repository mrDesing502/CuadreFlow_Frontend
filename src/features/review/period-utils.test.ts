import { describe, expect, it } from 'vitest'
import { formatPeriodKey } from './period-utils'

describe('formatPeriodKey', () => {
  it('formatea en español', () => {
    expect(formatPeriodKey('2026-11')).toBe('Noviembre de 2026')
    expect(formatPeriodKey('2026-01')).toBe('Enero de 2026')
  })
  it('devuelve tal cual una clave inválida', () => {
    expect(formatPeriodKey('xx')).toBe('xx')
    expect(formatPeriodKey('2026-13')).toBe('2026-13')
  })
})

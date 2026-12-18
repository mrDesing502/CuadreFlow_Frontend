import { describe, expect, it } from 'vitest'
import { DEFAULT_MAPPING_PARSE, mappingSchema, toTemplateInput, type MappingValues } from './mapping-schema'

const emptyCols = {
  date: '', amount: '', debit: '', credit: '', type: '', reference: '', description: '', currency: '', counterparty: '',
}
function base(over: Partial<MappingValues> = {}): MappingValues {
  return {
    name: 'Banco Industrial',
    source: 'bank',
    fileType: 'csv',
    sheet: '',
    headerRow: 0,
    columns: { ...emptyCols, date: 'Fecha', amount: 'Monto' },
    parse: { ...DEFAULT_MAPPING_PARSE },
    defaultCurrency: 'GTQ',
    ...over,
  }
}
const paths = (v: MappingValues) => {
  const r = mappingSchema.safeParse(v)
  return r.success ? [] : r.error.issues.map((i) => i.path.join('.'))
}

describe('mappingSchema', () => {
  it('acepta un mapeo válido', () => {
    expect(mappingSchema.safeParse(base()).success).toBe(true)
  })
  it('valida el nombre', () => {
    expect(paths(base({ name: '  ' }))).toContain('name')
    expect(paths(base({ name: 'Mal$nombre' }))).toContain('name')
    expect(paths(base({ name: 'x'.repeat(81) }))).toContain('name')
  })
  it('exige fecha', () => {
    expect(paths(base({ columns: { ...emptyCols, amount: 'Monto' } }))).toContain('columns.date')
  })
  it('exige columnas según signMode', () => {
    const dc = { ...DEFAULT_MAPPING_PARSE, signMode: 'debitCredit' as const }
    expect(paths(base({ parse: dc }))).toEqual(expect.arrayContaining(['columns.debit', 'columns.credit']))
    const tc = { ...DEFAULT_MAPPING_PARSE, signMode: 'typeColumn' as const }
    expect(paths(base({ parse: tc }))).toEqual(['columns.type'])
    expect(paths(base({ parse: dc, columns: { ...emptyCols, date: 'F', debit: 'D', credit: 'C' } }))).toEqual([])
  })
  it('separadores distintos', () => {
    expect(paths(base({ parse: { ...DEFAULT_MAPPING_PARSE, thousandsSep: '.' } }))).toContain('parse.thousandsSep')
  })
  it('sheet solo xlsx; delimiter/encoding solo csv', () => {
    expect(paths(base({ sheet: 'Hoja1' }))).toContain('sheet')
    const x = base({ fileType: 'xlsx', parse: { ...DEFAULT_MAPPING_PARSE, delimiter: ';', encoding: 'latin1' } })
    expect(paths(x)).toEqual(expect.arrayContaining(['parse.delimiter', 'parse.encoding']))
  })
  it('headerRow entero 0-50', () => {
    expect(paths(base({ headerRow: 51 }))).toContain('headerRow')
    expect(paths(base({ headerRow: 1.5 }))).toContain('headerRow')
    expect(paths(base({ headerRow: Number.NaN }))).toContain('headerRow')
  })
})

describe('toTemplateInput', () => {
  const headers = ['Fecha', 'Monto', 'Ref', 'Ref']
  it('omite vacías, incluye headers y opciones csv', () => {
    const v = base({ columns: { ...emptyCols, date: 'Fecha', amount: 'Monto' }, parse: { ...DEFAULT_MAPPING_PARSE, delimiter: ';' } })
    expect(toTemplateInput(v, headers)).toEqual({
      name: 'Banco Industrial',
      source: 'bank',
      fileType: 'csv',
      headerRow: 0,
      columns: { date: 'Fecha', amount: 'Monto' },
      parse: { dateFormat: 'dd/MM/yyyy', decimalSep: '.', thousandsSep: ',', signMode: 'signed', delimiter: ';' },
      defaultCurrency: 'GTQ',
      headers,
    })
  })
  it('usa índice si el encabezado está repetido o es inválido', () => {
    const v = base({ columns: { ...emptyCols, date: 'Fecha', amount: 'Monto $', reference: 'Ref' } })
    const out = toTemplateInput(v, ['Fecha', 'Monto $', 'Ref', 'Ref'])
    expect(out.columns).toEqual({ date: 'Fecha', amount: 1, reference: 2 })
  })
  it('xlsx: hoja y sin delimiter', () => {
    const v = base({ fileType: 'xlsx', sheet: '2' })
    const out = toTemplateInput(v, headers)
    expect(out.sheet).toBe(2)
    expect(out.parse.delimiter).toBeUndefined()
  })
})

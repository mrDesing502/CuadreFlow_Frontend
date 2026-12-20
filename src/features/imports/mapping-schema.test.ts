import { describe, expect, it } from 'vitest'
import type { Template } from '@/lib/api-types'
import {
  columnTextIssues,
  DEFAULT_MAPPING_PARSE,
  mappingSchema,
  templateToValues,
  toTemplateInput,
  toTemplateUpdate,
  type MappingValues,
} from './mapping-schema'

const emptyCols = {
  date: '', amount: '', debit: '', credit: '', type: '', reference: '', description: '', currency: '', counterparty: '',
}
function base(over: Partial<MappingValues> = {}): MappingValues {
  return {
    name: 'Banco Industrial',
    source: 'bank',
    fileType: 'csv',
    sheet: '',
    headerRow: 1,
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
  it('la hoja «0» no es válida (se cuenta desde 1)', () => {
    expect(paths(base({ fileType: 'xlsx', sheet: '0' }))).toContain('sheet')
    expect(paths(base({ fileType: 'xlsx', sheet: '1' }))).toEqual([])
  })
  it('headerRow entero 1-51', () => {
    expect(paths(base({ headerRow: 0 }))).toContain('headerRow')
    expect(paths(base({ headerRow: 51 }))).toEqual([])
    expect(paths(base({ headerRow: 52 }))).toContain('headerRow')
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
    expect(out.sheet).toBe(1)
    expect(out.parse.delimiter).toBeUndefined()
  })
})

describe('toTemplateUpdate', () => {
  const tpl = (over: Partial<Template> = {}): Template =>
    ({
      id: 't1', scope: 'business', name: 'Mi banco', source: 'bank', bankCode: 'BI', fileType: 'csv', sheet: null,
      headerRow: 0, hasFingerprint: true, columns: { date: 'Fecha', amount: 3 },
      parse: { dateFormat: 'dd/MM/yyyy', decimalSep: '.', thousandsSep: ',', signMode: 'signed', delimiter: ';' },
      defaultCurrency: 'USD', version: 4, createdAt: '', updatedAt: '', ...over,
    }) as Template

  it('sin cambios reenvía referencias originales con su tipo, version y defaultCurrency; sin headers ni bankCode', () => {
    const t = tpl()
    const out = toTemplateUpdate(templateToValues(t), t)
    expect(out).toEqual({
      version: 4, name: 'Mi banco', headerRow: 0, columns: { date: 'Fecha', amount: 3 },
      parse: { dateFormat: 'dd/MM/yyyy', decimalSep: '.', thousandsSep: ',', signMode: 'signed', delimiter: ';' },
      defaultCurrency: 'USD',
    })
    expect(out).not.toHaveProperty('headers')
    expect(out).not.toHaveProperty('bankCode')
    expect(out).not.toHaveProperty('sheet')
  })
  it('texto de dígitos 0-49 cambiado se envía como número; otro texto como nombre', () => {
    const t = tpl()
    const v = templateToValues(t)
    v.columns.date = '7'
    v.columns.reference = '51'
    v.columns.description = ' Detalle '
    expect(toTemplateUpdate(v, t).columns).toEqual({ date: 6, amount: 3, reference: '51', description: 'Detalle' })
  })
  it('se muestra contando desde 1 y sin cambios vuelve idéntico (índices, nombres y dígitos como texto)', () => {
    const t = tpl({ headerRow: 2, columns: { date: 'Fecha', amount: 3, reference: '5', description: 0 } })
    const v = templateToValues(t)
    expect(v.headerRow).toBe(3)
    expect(v.columns).toMatchObject({ date: 'Fecha', amount: '4', reference: '5', description: '1' })
    const out = toTemplateUpdate(v, t)
    expect(out.headerRow).toBe(2)
    expect(out.columns).toEqual({ date: 'Fecha', amount: 3, reference: '5', description: 0 })
    v.columns.amount = '5'
    expect(toTemplateUpdate(v, t).columns?.amount).toBe(4)
  })
  it('un encabezado original con dígitos conserva su tipo string', () => {
    const t = tpl({ columns: { date: '5', amount: 1 } })
    expect(toTemplateUpdate(templateToValues(t), t).columns).toEqual({ date: '5', amount: 1 })
  })
  it('nulos en parse/columns/sheet cuentan como vacío', () => {
    const t = tpl({ columns: { date: 'Fecha', amount: null as never }, parse: { dateFormat: 'dd/MM/yyyy', decimalSep: '.', thousandsSep: ',', signMode: 'signed', delimiter: null as never, encoding: null as never } })
    const v = templateToValues(t)
    expect(v.columns.amount).toBe('')
    expect(v.parse.delimiter).toBe('')
    const out = toTemplateUpdate(v, t)
    expect(out.columns).toEqual({ date: 'Fecha' })
    expect(out.parse).not.toHaveProperty('delimiter')
  })
  it('xlsx: hoja vaciada manda 0; sin hoja original la omite; cambio numérico/texto', () => {
    const x = tpl({ fileType: 'xlsx', sheet: 'Movs', parse: { dateFormat: 'dd/MM/yyyy', decimalSep: '.', thousandsSep: ',', signMode: 'signed' } })
    const v = templateToValues(x)
    expect(toTemplateUpdate(v, x).sheet).toBe('Movs')
    expect(toTemplateUpdate({ ...v, sheet: '' }, x).sheet).toBe(0)
    expect(toTemplateUpdate({ ...v, sheet: '2' }, x).sheet).toBe(1)
    const y = tpl({ fileType: 'xlsx', sheet: null })
    expect(toTemplateUpdate({ ...templateToValues(y), sheet: '' }, y)).not.toHaveProperty('sheet')
    const z = tpl({ fileType: 'xlsx', sheet: 1 })
    expect(templateToValues(z).sheet).toBe('2')
    expect(toTemplateUpdate(templateToValues(z), z).sheet).toBe(1)
    expect(toTemplateUpdate({ ...templateToValues(z), sheet: '3' }, z).sheet).toBe(2)
  })
  it('columnTextIssues marca nombres inválidos y acepta índices y valores sin cambios', () => {
    const t = tpl({ columns: { date: 'Fecha', amount: 'Monto $' as never } })
    const v = templateToValues(t)
    expect(columnTextIssues(v, t)).toEqual({})
    v.columns.reference = 'a<b'
    v.columns.description = '12'
    v.columns.currency = '0'
    expect(Object.keys(columnTextIssues(v, t))).toEqual(['reference', 'currency'])
    expect(columnTextIssues(v, t).currency).toMatch(/primera columna es la 1/)
  })
})

import path from 'node:path'
import { statSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { expectAccesible } from './support/a11y'
import { apiAs, creds, login, PERIOD, periodLabel, periodCounts, selectPeriod, sum, trackConsole } from './support/helpers'

async function uploadFile(page: Page, source: 'Banco' | 'Ventas', file: string, template: RegExp) {
  await page.goto('/cargar')
  await page.getByRole('radio', { name: source, exact: true }).check()
  await page.getByLabel('Mes', { exact: true }).fill(PERIOD)
  await page.getByLabel('Archivo (.csv o .xlsx)').setInputFiles(path.join(creds('owner').demoDir, file))
  const tpl = page.getByLabel('Plantilla')
  await expect(tpl).toBeVisible()
  const label = await tpl.locator('option').filter({ hasText: template }).first().textContent()
  expect(label, `plantilla ${template} disponible`).toBeTruthy()
  await tpl.selectOption({ label: label ?? '' })
  await page.getByRole('button', { name: 'Importar' }).click()
  await expect(page.getByText('Estado:')).toContainText('Completado', { timeout: 60_000 })
  await expect(page.getByRole('link', { name: 'Ver tu siguiente paso' })).toBeVisible()
  const size = page.viewportSize()
  for (const width of [390, 834, 1512]) {
    await page.setViewportSize({ width, height: 900 })
    await noHorizontalOverflow(page)
    await page.screenshot({ path: `${SHOTS}/r4-resultado-${source}-${width}.png`, fullPage: true })
    await expectAccesible(page, `/cargar resultado ${source} a ${width} px`, { sinFoco: true })
  }
  if (size) await page.setViewportSize(size)
}

const SHOTS = process.env.E2E_SHOTS ?? 'test-results/visual'

async function noHorizontalOverflow(page: Page) {
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }))
  expect(scroll, 'scrollWidth <= clientWidth').toBeLessThanOrEqual(client)
}

// El recorrido es secuencial y el último paso cierra el período: todo lo nuevo va antes.
test.describe.configure({ mode: 'serial' })

test('owner: cargar, conciliar y confirmar un match', async ({ page }) => {
  const consoleErrors = trackConsole(page)
  await login(page, 'owner')

  await uploadFile(page, 'Banco', 'banco.csv', /Banco gen/i)
  await uploadFile(page, 'Ventas', 'ventas.xlsx', /Ventas gen/i)

  await page.goto('/conciliaciones')
  await expect(page.getByLabel('Mes', { exact: true })).toContainText(periodLabel(PERIOD))
  await page.getByRole('button', { name: /^(Volver a )?[Cc]onciliar$/ }).click()
  await expect(page.getByText('Conciliación terminada.').first()).toBeVisible({ timeout: 60_000 })

  // Abrir un match sugerido y confirmarlo.
  await page.getByLabel('Estado').selectOption({ label: 'Sugerido' })
  const row = page.getByTestId('match-row').first()
  await expect(row).toBeVisible()
  await row.click()
  const dialog = page.getByRole('dialog', { name: 'Detalle del cruce' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Confirmar', exact: true }).click()
  await expect(dialog.getByText(/ya está confirmado/i)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  expect(consoleErrors).toEqual([])
})

test('owner: tablero, alertas, pendientes, emparejar y re-emparejar', async ({ page, browser }) => {
  const consoleErrors = trackConsole(page)
  await login(page, 'owner')
  const api = await apiAs(browser, 'owner')
  try {
    const before = await periodCounts(api.request, PERIOD)
    const totalBefore = sum(before.alerts)
    expect(totalBefore, 'el demo genera alertas').toBeGreaterThan(0)

    // Inicio: monto conciliado y severidades reales (sin «No disponible»).
    await page.goto('/')
    await selectPeriod(page, PERIOD)
    const dash = page.getByRole('main')
    await expect(dash.getByText('Monto conciliado')).toBeVisible()
    await expect(dash.getByText('No disponible')).toHaveCount(0)
    const money = dash.locator('dt', { hasText: 'Monto conciliado' }).locator('xpath=following-sibling::dd').first()
    await expect(money).not.toHaveText(/^\D*0[.,]00\D*$/)
    const sevLinks = dash.locator('a[href^="/alertas?severity="]')
    await expect(sevLinks).toHaveCount(4)
    const withAlerts = Object.entries(before.alertsBySeverity).find(([, n]) => n > 0)
    expect(withAlerts, 'alguna severidad con alertas').toBeTruthy()
    const [sev, sevCount] = withAlerts!
    const link = dash.locator(`a[href="/alertas?severity=${sev}"]`)
    await expect(link).toContainText(String(sevCount))
    await link.click()

    // /alertas filtrada por severidad: motivo y monto en la tabla.
    await expect(page).toHaveURL(new RegExp(`/alertas\\?.*severity=${sev}`))
    const table = page.getByRole('table', { name: 'Alertas abiertas' })
    await expect(table).toBeVisible()
    await expect(page.getByLabel('Gravedad', { exact: true })).not.toHaveValue('')
    const rows = table.locator('tbody tr')
    expect(await rows.count()).toBeGreaterThan(0)
    const first = rows.first()
    await expect(first.locator('td').nth(2)).not.toHaveText('')
    await expect(first.locator('td').nth(4)).toContainText(/\d/)

    // Filtro por tipo: todas las filas son de ese tipo.
    await page.getByLabel('Gravedad', { exact: true }).selectOption('')
    const typeSel = page.getByLabel('Tipo', { exact: true })
    const [typeKey, typeCount] = Object.entries(before.alerts).find(([, n]) => n > 0)!
    await typeSel.selectOption(typeKey)
    await expect(page).toHaveURL(new RegExp(`type=${typeKey}`))
    const label = (await typeSel.locator('option:checked').textContent())!.trim()
    await expect(rows.first()).toBeVisible()
    if (typeCount <= 50) await expect(rows).toHaveCount(typeCount)
    for (const cell of await rows.locator('td:nth-child(2)').allTextContents()) expect(cell).toContain(label)

    // Sin pareja: buscar, elegir uno de ventas y uno de banco, emparejar.
    await page.goto('/pendientes')
    await selectPeriod(page, PERIOD)
    const bankList = page.getByRole('list', { name: 'Disponibles de banco' })
    const salesList = page.getByRole('list', { name: 'Disponibles de ventas' })
    await expect(bankList).toBeVisible()
    await expect(salesList).toBeVisible()
    const salesItem = salesList.getByRole('listitem').first()
    const bankItem = bankList.getByRole('listitem').first()
    const salesText = (await salesItem.textContent())!
    const bankText = (await bankItem.textContent())!

    // Búsqueda: una cadena imposible vacía la lista y limpiarla la restaura.
    const search = page.getByLabel('Buscar en ventas')
    await search.fill('zzz-sin-resultados-zzz')
    await expect(page.getByText('Sin resultados para la búsqueda.')).toBeVisible()
    await search.fill('')
    await expect(salesList.getByRole('listitem').first()).toBeVisible()

    await salesItem.getByRole('checkbox').check()
    await bankItem.getByRole('checkbox').check()
    await expect(page.getByRole('list', { name: 'Elegidos de ventas' }).getByRole('listitem')).toHaveCount(1)
    await expect(page.getByRole('list', { name: 'Elegidos de banco' }).getByRole('listitem')).toHaveCount(1)
    await expect(page.getByLabel('Resumen de la selección')).toContainText('Diferencia')
    await page.getByRole('button', { name: 'Emparejar', exact: true }).click()
    await expect(page.getByText('Cruce creado')).toBeVisible()

    // Salieron de libres y bajó el conteo de alertas.
    await expect(salesList.getByText(salesText, { exact: true })).toHaveCount(0)
    await expect(bankList.getByText(bankText, { exact: true })).toHaveCount(0)
    await expect.poll(async () => sum((await periodCounts(api.request, PERIOD)).alerts)).toBeLessThan(totalBefore)

    // Abrir el match nuevo y re-emparejarlo agregando otra venta libre.
    await page.getByRole('button', { name: 'Ver cruce' }).click()
    const dialog = page.getByRole('dialog', { name: 'Detalle del cruce' })
    await expect(dialog.getByText('Movimientos de ventas (1)')).toBeVisible()
    await dialog.getByRole('button', { name: 'Cambiar movimientos' }).click()
    const picker = dialog.getByRole('region', { name: 'Cambiar movimientos' })
    await expect(picker).toBeVisible()
    await noHorizontalOverflow(page)
    const extra = picker.getByRole('list', { name: 'Disponibles de ventas' }).getByRole('listitem').filter({ has: page.locator('input:not(:checked)') }).first()
    await extra.getByRole('checkbox').check()
    await picker.getByRole('button', { name: 'Guardar cambios' }).click()
    // Se abre el match nuevo: ahora con dos ventas.
    await expect(dialog.getByText('Movimientos de ventas (2)')).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Cambiar movimientos' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
  } finally {
    await api.close()
  }
  expect(consoleErrors).toEqual([])
})

test('reviewer: /pendientes es solo lectura', async ({ page }) => {
  const errors = trackConsole(page)
  await login(page, 'reviewer')
  await page.goto('/pendientes')
  await selectPeriod(page, PERIOD)
  await expect(page.getByText('Solo lectura: tu rol no permite emparejar.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Emparejar', exact: true })).toHaveCount(0)
  await expect(page.getByRole('list', { name: 'Disponibles de banco' })).toBeVisible()
  await expect(page.getByRole('checkbox').first()).toBeDisabled()

  await page.goto('/conciliaciones')
  await selectPeriod(page, PERIOD)
  await page.getByTestId('match-row').first().click()
  const dialog = page.getByRole('dialog', { name: 'Detalle del cruce' })
  await expect(dialog.getByRole('heading').first()).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Cambiar movimientos' })).toHaveCount(0)
  expect(errors).toEqual([])
})

for (const vp of [
  { name: 'movil', width: 390, height: 844 },
  { name: 'tableta', width: 834, height: 1112 },
  { name: 'escritorio', width: 1512, height: 900 },
]) {
  test(`visual F9 a ${vp.width}px: sin desborde en /, /alertas, /pendientes y panel con picker`, async ({ page }) => {
    const errors = trackConsole(page)
    await page.setViewportSize({ width: vp.width, height: vp.height })
    await login(page, 'owner')
    for (const [route, name] of [['/', 'tablero'], ['/alertas', 'alertas'], ['/pendientes', 'pendientes']] as const) {
      await page.goto(route)
      await selectPeriod(page, PERIOD)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      if (route === '/alertas')
        await expect(page.getByRole(vp.width < 1024 ? 'list' : 'table', { name: 'Alertas abiertas' })).toBeVisible()
      if (route === '/pendientes') await expect(page.getByRole('list', { name: 'Disponibles de banco' })).toBeVisible()
      if (route === '/') await expect(page.getByText('Gravedad de las alertas')).toBeVisible()
      await noHorizontalOverflow(page)
      await page.screenshot({ path: `${SHOTS}/f9-${name}-${vp.name}.png`, fullPage: true })
      await expectAccesible(page, `${route} a ${vp.width} px`)
    }
    await page.goto('/conciliaciones')
    await selectPeriod(page, PERIOD)
    await expect(page.getByTestId('match-row').first()).toBeVisible()
    await noHorizontalOverflow(page)
    await page.screenshot({ path: `${SHOTS}/f9-cruces-${vp.name}.png`, fullPage: true })
    await expectAccesible(page, `/conciliaciones a ${vp.width} px`)
    await page.getByTestId('match-row').first().click()
    const dialog = page.getByRole('dialog', { name: 'Detalle del cruce' })
    await expect(dialog.getByRole('button', { name: 'Cambiar movimientos' })).toBeVisible()
    await page.screenshot({ path: `${SHOTS}/f9-detalle-${vp.name}.png`, animations: 'disabled' })
    await expectAccesible(page, `detalle del cruce a ${vp.width} px`, { scope: '[role="dialog"]' })
    await dialog.getByRole('button', { name: 'Cambiar movimientos' }).click()
    const picker = dialog.getByRole('region', { name: 'Cambiar movimientos' })
    await expect(picker.getByRole('list', { name: 'Disponibles de ventas' })).toBeVisible()
    await noHorizontalOverflow(page)
    await page.screenshot({ path: `${SHOTS}/f9-panel-picker-${vp.name}.png`, animations: 'disabled' })
    await dialog.evaluate((el) => el.scrollTo(0, el.scrollHeight))
    await page.screenshot({ path: `${SHOTS}/f9-panel-picker-fin-${vp.name}.png` })
    await expectAccesible(page, `selector de movimientos a ${vp.width} px`, { scope: '[role="dialog"]' })
    expect(errors).toEqual([])
  })
}

test('foco en /pendientes a 390 px: la casilla enfocada no queda bajo el resumen fijo', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await login(page, 'owner')
  await page.goto('/pendientes')
  await selectPeriod(page, PERIOD)
  await expect(page.getByRole('list', { name: 'Disponibles de banco' })).toBeVisible()
  const boxes = page.getByRole('checkbox')
  const count = Math.min(await boxes.count(), 12)
  for (let i = 0; i < count; i++) {
    await boxes.nth(i).focus()
    await page.waitForTimeout(150)
    const box = await boxes.nth(i).boundingBox()
    const bar = await page.getByRole('group', { name: 'Resumen de la selección' }).boundingBox()
    expect(box && bar).toBeTruthy()
    if (!box || !bar) return
    // La casilla debe verse y no quedar tapada por la barra fija (bajo su borde superior).
    expect(box.y + box.height).toBeLessThanOrEqual(bar.y + 1)
    expect(box.y).toBeGreaterThanOrEqual(0)
  }
})

for (const vp of [
  { name: 'movil', width: 390, height: 844 },
  { name: 'tableta', width: 834, height: 1112 },
  { name: 'escritorio', width: 1512, height: 900 },
]) {
  test(`visual R4 a ${vp.width}px: los tres pasos y el resultado de /cargar sin desborde`, async ({ page }) => {
    const errors = trackConsole(page)
    const shot = async (step: string) => {
      await noHorizontalOverflow(page)
      await page.screenshot({ path: `${SHOTS}/r4-${step}-${vp.name}.png`, fullPage: true })
      await expectAccesible(page, `/cargar ${step} a ${vp.width} px`)
    }
    await page.setViewportSize({ width: vp.width, height: vp.height })
    await login(page, 'owner')
    await page.goto('/cargar')
    await expect(page.getByRole('button', { name: 'Elegir archivo' })).toBeDisabled()
    await shot('paso1')
    await page.getByRole('radio', { name: 'Banco', exact: true }).check()
    await page.getByLabel('Mes', { exact: true }).fill(PERIOD)
    await page.getByLabel('Archivo (.csv o .xlsx)').setInputFiles({ name: 'estado.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') })
    await expect(page.getByText('Este tipo de archivo no sirve')).toBeVisible()
    await shot('paso2-error')
    await page.getByLabel('Archivo (.csv o .xlsx)').setInputFiles(path.join(creds('owner').demoDir, 'banco.csv'))
    await expect(page.getByRole('region', { name: 'Vista previa' })).toBeVisible()
    await expect(page.getByText('Este tipo de archivo no sirve')).toHaveCount(0)
    const tpl = page.getByLabel('Plantilla')
    const label = await tpl.locator('option').filter({ hasText: /Banco gen/i }).first().textContent()
    await tpl.selectOption({ label: label ?? '' })
    await expect(page.getByRole('button', { name: 'Importar' })).toBeEnabled()
    await shot('paso3')
    expect(errors).toEqual([])
    // El archivo ya se subió en el recorrido: el servidor lo rechaza sin cambiar datos.
    await page.getByRole('button', { name: 'Importar' }).click()
    await expect(page.getByText('Este archivo ya se subió antes')).toBeVisible()
    await shot('duplicado')
  })
}

test('owner: exportar y cerrar el período', async ({ page }) => {
  const consoleErrors = trackConsole(page)
  await login(page, 'owner')
  await page.goto('/conciliaciones')
  await selectPeriod(page, PERIOD)

  // Exportar Excel y descargar.
  await page.getByRole('button', { name: 'Exportar Excel' }).click()
  const downloadBtn = page.getByRole('button', { name: 'Descargar Excel' })
  await expect(downloadBtn).toBeVisible({ timeout: 60_000 })
  const [download] = await Promise.all([page.waitForEvent('download'), downloadBtn.click()])
  const file = await download.path()
  expect(statSync(file).size).toBeGreaterThan(0)
  expect(download.suggestedFilename()).toMatch(/\.xlsx$/)

  // Cerrar el período.
  await page.goto('/periodos')
  const item = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: periodLabel(PERIOD) }) })
  await item.getByRole('button', { name: 'Cerrar mes' }).click()
  await item.getByRole('button', { name: 'Sí, cerrar el mes' }).click()
  await expect(item.getByText('Cerrado', { exact: true })).toBeVisible({ timeout: 60_000 })
  await expect(item.getByRole('button', { name: 'Reabrir' })).toBeVisible()
  await expect(item.getByRole('button', { name: 'Cerrar mes' })).toHaveCount(0)

  // «Ver cruces y exportar» lleva a Revisar cruces con ese mes elegido.
  await item.getByRole('link', { name: /Ver cruces y exportar/ }).click()
  await expect(page).toHaveURL(/\/conciliaciones/)
  await expect(page.getByLabel('Mes', { exact: true }).locator('option:checked')).toContainText(periodLabel(PERIOD))

  expect(consoleErrors).toEqual([])
})

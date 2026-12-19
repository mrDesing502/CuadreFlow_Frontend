import path from 'node:path'
import { statSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { creds, login, PERIOD, trackConsole } from './support/helpers'

async function uploadFile(page: Page, source: 'Banco' | 'Ventas', file: string, template: RegExp) {
  await page.goto('/cargar')
  await page.getByLabel('Fuente').selectOption({ label: source })
  await page.getByLabel('Período').fill(PERIOD)
  await page.getByLabel('Archivo (.csv o .xlsx)').setInputFiles(path.join(creds('owner').demoDir, file))
  const tpl = page.getByLabel('Plantilla')
  await expect(tpl).toBeVisible()
  const label = await tpl.locator('option').filter({ hasText: template }).first().textContent()
  expect(label, `plantilla ${template} disponible`).toBeTruthy()
  await tpl.selectOption({ label: label ?? '' })
  await page.getByRole('button', { name: 'Importar' }).click()
  await expect(page.getByText('Estado:')).toContainText('Completado', { timeout: 60_000 })
}

test('owner: cargar, conciliar, confirmar, exportar y cerrar el período', async ({ page }) => {
  const consoleErrors = trackConsole(page)
  await login(page, 'owner')

  await uploadFile(page, 'Banco', 'banco.csv', /Banco gen/i)
  await uploadFile(page, 'Ventas', 'ventas.xlsx', /Ventas gen/i)

  await page.goto('/conciliaciones')
  await expect(page.getByLabel('Período')).toContainText(PERIOD)
  await page.getByRole('button', { name: /^(Volver a )?[Cc]onciliar$/ }).click()
  await expect(page.getByText('Conciliación terminada.').first()).toBeVisible({ timeout: 60_000 })

  // Abrir un match sugerido y confirmarlo.
  await page.getByLabel('Estado').selectOption({ label: 'Sugerido' })
  const row = page.getByTestId('match-row').first()
  await expect(row).toBeVisible()
  await row.click()
  const dialog = page.getByRole('dialog', { name: 'Detalle del emparejamiento' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Confirmar', exact: true }).click()
  await expect(dialog.getByText(/ya está confirmado/i)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()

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
  const item = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: PERIOD }) })
  await item.getByRole('button', { name: 'Cerrar período' }).click()
  await item.getByRole('button', { name: 'Confirmar cierre' }).click()
  await expect(item.getByText('Cerrado', { exact: true })).toBeVisible({ timeout: 60_000 })
  await expect(item.getByRole('button', { name: 'Reabrir' })).toBeVisible()

  expect(consoleErrors).toEqual([])
})

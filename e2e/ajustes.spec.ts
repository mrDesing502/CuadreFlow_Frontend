import { expect, test } from '@playwright/test'
import { apiAs, createBusinessTemplate, login, trackConsole } from './support/helpers'

test.describe('ajustes (owner)', () => {
  test.beforeEach(async ({ page }) => {
    await login(page, 'owner')
    await page.goto('/ajustes')
    await expect(page.getByRole('heading', { name: 'Ajustes' })).toBeVisible()
  })

  test('una tolerancia cambiada persiste tras recargar', async ({ page }) => {
    const errors = trackConsole(page)
    const abs = page.getByLabel('Tolerancia fija (Q)')
    await expect(abs).toBeEnabled()
    await abs.fill('7.50')
    await page.getByRole('button', { name: 'Guardar cambios' }).click()
    await expect(page.getByText('Configuración guardada.')).toBeVisible()
    await page.reload()
    await expect(page.getByLabel('Tolerancia fija (Q)')).toHaveValue('7.50')
    expect(errors).toEqual([])
  })

  test('crear y borrar una equivalencia', async ({ page }) => {
    await page.getByLabel('Texto del banco').fill('Visanet comercio')
    await page.getByLabel('Texto de ventas').fill('Tarjeta credito')
    await page.getByRole('button', { name: 'Agregar equivalencia' }).click()
    await expect(page.getByText('Equivalencia agregada.')).toBeVisible()
    const list = page.getByRole('list', { name: 'Lista de equivalencias' })
    const del = list.getByRole('button', { name: /^Eliminar equivalencia/ })
    await expect(del).toHaveCount(1)
    await del.click()
    await page.getByRole('button', { name: 'Confirmar eliminación' }).click()
    await expect(page.getByRole('list', { name: 'Lista de equivalencias' })).toHaveCount(0)
  })

  test('crear (API), editar y borrar una plantilla; la de sistema no tiene acciones', async ({ page, browser }) => {
    const api = await apiAs(browser, 'owner')
    try {
      await createBusinessTemplate(api.request, 'Plantilla E2E')
    } finally {
      await api.close()
    }

    await page.reload()
    const tpls = page.getByRole('list', { name: 'Plantillas' })
    const system = tpls.getByRole('listitem').filter({ has: page.getByText('Sistema', { exact: true }) }).first()
    await expect(system).toBeVisible()
    await expect(system.getByRole('button')).toHaveCount(0)

    await page.getByRole('button', { name: 'Editar Plantilla E2E' }).click()
    const name = page.getByLabel('Nombre de la plantilla')
    await name.fill('Plantilla E2E editada')
    await page.getByRole('button', { name: 'Guardar cambios' }).last().click()
    await expect(page.getByText('Plantilla «Plantilla E2E» actualizada.')).toBeVisible()
    await expect(tpls.getByText('Plantilla E2E editada')).toBeVisible()

    await page.getByRole('button', { name: 'Borrar Plantilla E2E editada' }).click()
    await page.getByRole('button', { name: 'Confirmar borrado' }).click()
    await expect(tpls.getByText('Plantilla E2E editada')).toHaveCount(0)
  })
})

import { expect, test, type Page } from '@playwright/test'
import { apiAs, createBusinessTemplate, login, trackConsole } from './support/helpers'

const VIEWPORTS = [
  { name: 'movil', width: 390, height: 844 },
  { name: 'escritorio', width: 1512, height: 900 },
] as const

const SHOTS = 'test-results/visual'

async function noHorizontalOverflow(page: Page) {
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }))
  expect(scroll, 'scrollWidth <= clientWidth').toBeLessThanOrEqual(client)
}

test.beforeAll(async ({ browser }) => {
  const api = await apiAs(browser, 'owner')
  try {
    await createBusinessTemplate(api.request, 'Plantilla visual')
    await api.request.post('/api/v1/aliases', { data: { bankRef: 'Visanet comercio', salesRef: 'Tarjeta credito' } })
  } finally {
    await api.close()
  }
})

for (const vp of VIEWPORTS) {
  test.describe(`/ajustes a ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } })

    test('sin desborde horizontal ni errores de consola', async ({ page }) => {
      const errors = trackConsole(page)
      await login(page, 'owner')
      await page.goto('/ajustes')
      await expect(page.getByLabel('Tolerancia fija (Q)')).toBeVisible()
      await expect(page.getByRole('list', { name: 'Plantillas' })).toBeVisible()
      await noHorizontalOverflow(page)
      await page.screenshot({ path: `${SHOTS}/ajustes-${vp.name}.png`, fullPage: true })

      await page.getByRole('button', { name: 'Editar Plantilla visual' }).click()
      await expect(page.getByLabel('Nombre de la plantilla')).toBeVisible()
      await noHorizontalOverflow(page)
      await page.screenshot({ path: `${SHOTS}/ajustes-editar-plantilla-${vp.name}.png`, fullPage: true })
      await page.getByRole('group', { name: /Editar plantilla/ }).screenshot({ path: `${SHOTS}/panel-editar-${vp.name}.png` })
      expect(errors).toEqual([])
    })
  })
}

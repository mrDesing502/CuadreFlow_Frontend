import { expect, test, type Page } from '@playwright/test'
import { expectAccesible } from './support/a11y'
import { apiAs, createBusinessTemplate, login, trackConsole } from './support/helpers'

const VIEWPORTS = [
  { name: 'movil', width: 390, height: 844 },
  { name: 'tableta', width: 834, height: 1112 },
  { name: 'escritorio', width: 1512, height: 900 },
] as const

const SHOTS = process.env.E2E_SHOTS ?? 'test-results/visual'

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
      await expectAccesible(page, `/ajustes a ${vp.width} px`)

      // Un procesador de comisiones desplegado.
      const proc = page.locator('details').filter({ has: page.getByText('Acredita en') }).first()
      await proc.locator('summary').click()
      await expect(proc.getByLabel('Comisión general (%)')).toBeVisible()
      await noHorizontalOverflow(page)
      await page.screenshot({ path: `${SHOTS}/ajustes-comisiones-${vp.name}.png`, fullPage: true })
      await expectAccesible(page, `/ajustes con comisiones a ${vp.width} px`, { sinFoco: true })

      await page.getByRole('button', { name: 'Editar Plantilla visual' }).click()
      await expect(page.getByLabel('Nombre de la plantilla')).toBeVisible()
      await page.getByText('Opciones avanzadas').click()
      await noHorizontalOverflow(page)
      await page.screenshot({ path: `${SHOTS}/ajustes-editar-plantilla-${vp.name}.png`, fullPage: true })
      await page.getByRole('group', { name: /Editar plantilla/ }).screenshot({ path: `${SHOTS}/panel-editar-${vp.name}.png` })
      await expectAccesible(page, `editar plantilla a ${vp.width} px`, { scope: '[role="group"][aria-labelledby^="edit-"]', sinFoco: true })
      expect(errors).toEqual([])
    })

    test('/login y menú móvil: accesibles', async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await page.goto('/login')
      await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible()
      await expectAccesible(page, `/login a ${vp.width} px`)
      await login(page, 'owner')
      if (vp.width < 768) {
        await page.getByRole('button', { name: 'Abrir menú' }).click()
        await expect(page.getByRole('dialog')).toBeVisible()
        await expectAccesible(page, `menú móvil a ${vp.width} px`, { scope: '[role="dialog"]' })
      }
    })

    test('/periodos con el panel de cerrar o reabrir abierto', async ({ page }) => {
      const errors = trackConsole(page)
      await login(page, 'owner')
      await page.goto('/periodos')
      await expect(page.getByRole('heading', { name: 'Meses' })).toBeVisible()
      await expect(page.getByRole('link', { name: /Ver cruces y exportar/ }).first()).toBeVisible()
      await noHorizontalOverflow(page)
      await page.screenshot({ path: `${SHOTS}/periodos-${vp.name}.png`, fullPage: true })
      await expectAccesible(page, `/periodos a ${vp.width} px`)
      const trigger = page.getByRole('button', { name: /^(Cerrar mes|Reabrir)$/ }).first()
      await trigger.click()
      await expect(page.getByRole('group', { name: /¿Cerrar|Motivo/ }).or(page.getByLabel(/Motivo de la reapertura/)).first()).toBeVisible()
      await noHorizontalOverflow(page)
      await page.screenshot({ path: `${SHOTS}/periodos-panel-${vp.name}.png`, fullPage: true })
      await expectAccesible(page, `/periodos con el panel abierto a ${vp.width} px`)
      expect(errors).toEqual([])
    })
  })
}

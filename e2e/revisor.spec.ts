import { expect, test } from '@playwright/test'
import { apiAs, createBusinessTemplate, login, PERIOD, periodLabel, selectPeriod, trackConsole } from './support/helpers'

// Corre después de recorrido.spec.ts (orden alfabético): ya hay conciliación y el período está cerrado.
test.describe('rol reviewer: solo lectura', () => {
  test.beforeAll(async ({ browser }) => {
    // Una equivalencia y una plantilla propios del negocio para comprobar que el reviewer no ve acciones sobre ellos.
    const api = await apiAs(browser, 'owner')
    try {
      const alias = await api.request.post('/api/v1/aliases', { data: { bankRef: 'Neonet comercio', salesRef: 'Tarjeta debito' } })
      expect([201, 409], await alias.text()).toContain(alias.status())
      await createBusinessTemplate(api.request, 'Plantilla del negocio')
    } finally {
      await api.close()
    }
  })

  test.beforeEach(async ({ page }) => {
    await login(page, 'reviewer')
  })

  test('Ajustes sin acciones de edición', async ({ page }) => {
    const errors = trackConsole(page)
    await page.goto('/ajustes')
    await expect(page.getByText('Solo el propietario puede cambiar la configuración.')).toBeVisible()
    await expect(page.getByLabel('Tolerancia fija (Q)')).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Guardar cambios' })).toHaveCount(0)

    await expect(page.getByRole('list', { name: 'Lista de equivalencias' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Agregar equivalencia' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Eliminar equivalencia/ })).toHaveCount(0)

    const tpls = page.getByRole('list', { name: 'Plantillas' })
    await expect(tpls.getByText('Plantilla del negocio')).toBeVisible()
    await expect(tpls.getByRole('button')).toHaveCount(0)
    expect(errors).toEqual([])
  })

  test('Meses sin cerrar ni reabrir', async ({ page }) => {
    await page.goto('/periodos')
    await expect(page.getByRole('heading', { name: periodLabel(PERIOD) })).toBeVisible()
    await expect(page.getByText('Solo el propietario puede cerrar o reabrir meses.')).toBeVisible()
    await expect(page.getByRole('button', { name: /Cerrar mes|Reabrir|Sí, cerrar/ })).toHaveCount(0)
    await expect(page.getByRole('link', { name: /Ver cruces y exportar/ }).first()).toBeVisible()
  })

  test('el detalle de un match no ofrece confirmar ni rechazar', async ({ page }) => {
    await page.goto('/conciliaciones')
    await selectPeriod(page, PERIOD)
    const row = page.getByTestId('match-row').first()
    await expect(row).toBeVisible()
    await row.click()
    const dialog = page.getByRole('dialog', { name: 'Detalle del cruce' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('heading').first()).toBeVisible()
    await expect(dialog.getByRole('button', { name: /^(Confirmar|Rechazar)/ })).toHaveCount(0)
    await expect(dialog.getByRole('region', { name: 'Acciones de revisión' })).toHaveCount(0)
  })
})

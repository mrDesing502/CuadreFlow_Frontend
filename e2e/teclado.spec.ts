import { expect, test, type Locator, type Page } from '@playwright/test'
import { creds, selectPeriod, PERIOD, trackConsole } from './support/helpers'

// Recorrido solo con teclado. Corre después de recorrido.spec.ts (orden alfabético): el mes ya está cerrado,
// pero conserva sus cruces, así que se puede abrir un cruce y probar «Reabrir» (el panel de cerrar es el mismo patrón).

/** Tabula hasta que el elemento tenga el foco; falla si no llega en `max` pasos (no es alcanzable con teclado). */
async function tabHasta(page: Page, destino: Locator, max = 40) {
  for (let i = 0; i < max; i++) {
    if (await destino.evaluate((el) => el === document.activeElement).catch(() => false)) return
    await page.keyboard.press('Tab')
  }
  await expect(destino, `alcanzable con Tab en ${max} pasos`).toBeFocused()
}

/** El foco activo está dentro del contenedor. */
const dentro = (panel: Locator) => panel.evaluate((el) => el.contains(document.activeElement))

/** Entra con el formulario usando solo el teclado: Tab hasta el correo, escribir, Enter. */
async function entrarConTeclado(page: Page) {
  const { email, password } = creds('owner')
  await page.goto('/login')
  await expect(page.getByLabel('Correo')).toBeVisible()
  await tabHasta(page, page.getByLabel('Correo'), 5)
  await page.keyboard.type(email)
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Contraseña')).toBeFocused()
  await page.keyboard.type(password)
  await page.keyboard.press('Enter')
  await expect(page).not.toHaveURL(/\/login/)
}

test.describe('solo teclado, escritorio', () => {
  test.use({ viewport: { width: 1512, height: 900 } })

  test('entrar, saltar al contenido y navegar el menú', async ({ page }) => {
    const errors = trackConsole(page)
    await entrarConTeclado(page)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    // El primer Tab es «Saltar al contenido» y Enter deja el foco en el contenido principal.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    await page.keyboard.press('Tab')
    const saltar = page.getByRole('link', { name: 'Saltar al contenido' })
    await expect(saltar).toBeFocused()
    await expect(saltar).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('main')).toBeFocused()

    // Menú: se llega a cada opción con Tab y Enter navega.
    const menu = page.getByRole('navigation', { name: 'Principal' })
    for (const [nombre, ruta] of [
      ['Revisar cruces', /\/conciliaciones/],
      ['Alertas', /\/alertas/],
      ['Meses', /\/periodos/],
    ] as const) {
      const link = menu.getByRole('link', { name: nombre })
      await link.focus()
      await page.keyboard.press('Enter')
      await expect(page).toHaveURL(ruta)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    }
    // Shift+Tab desde una opción llega a la anterior (el orden del menú es el visual).
    await menu.getByRole('link', { name: 'Alertas' }).focus()
    await page.keyboard.press('Shift+Tab')
    await expect(menu.getByRole('link', { name: 'Revisar cruces' })).toBeFocused()
    expect(errors).toEqual([])
  })

  test('abrir un cruce con Enter: foco atrapado y Escape devuelve el foco a la fila', async ({ page }) => {
    const errors = trackConsole(page)
    await entrarConTeclado(page)
    await page.goto('/conciliaciones')
    await selectPeriod(page, PERIOD)
    const fila = page.getByTestId('match-row').first()
    await expect(fila).toBeVisible()
    await tabHasta(page, fila, 60)
    await page.keyboard.press('Enter')

    const dialog = page.getByRole('dialog', { name: 'Detalle del cruce' })
    await expect(dialog).toBeVisible()
    expect(await dentro(dialog), 'el foco pasa al panel al abrirlo').toBe(true)

    // El foco no sale del panel ni hacia delante ni hacia atrás.
    for (const tecla of ['Tab', 'Shift+Tab']) {
      for (let i = 0; i < 25; i++) {
        await page.keyboard.press(tecla)
        expect(await dentro(dialog), `${tecla} #${i + 1} dentro del panel`).toBe(true)
      }
    }

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(fila).toBeFocused()
    expect(errors).toEqual([])
  })

  test('cerrar o reabrir un mes: cancelar devuelve el foco al botón', async ({ page }) => {
    const errors = trackConsole(page)
    await entrarConTeclado(page)
    await page.goto('/periodos')
    await expect(page.getByRole('heading', { name: 'Meses' })).toBeVisible()
    const disparador = page.getByRole('button', { name: /^(Cerrar mes|Reabrir)$/ }).first()
    await expect(disparador).toBeVisible()
    await tabHasta(page, disparador, 60)
    // Se lee antes de abrir: al abrir el panel el botón desaparece y `.first()` apuntaría a otro.
    const esReabrir = (await disparador.textContent())?.trim() === 'Reabrir'
    const disparadorFijo = esReabrir ? page.getByRole('button', { name: 'Reabrir', exact: true }).first() : page.getByRole('button', { name: 'Cerrar mes', exact: true }).first()
    await page.keyboard.press('Enter')

    // Cerrar abre un grupo con las consecuencias; Reabrir, un formulario con el motivo.
    const panel = esReabrir
      ? page.locator('form').filter({ has: page.getByLabel(/Motivo de la reapertura/) })
      : page.getByRole('group', { name: /¿Cerrar/ })
    await expect(panel).toBeVisible()
    expect(await dentro(panel), 'el foco pasa al panel al abrirlo').toBe(true)
    const cancelar = panel.getByRole('button', { name: 'Cancelar' })
    await tabHasta(page, cancelar, 10)
    await page.keyboard.press('Enter')
    await expect(panel).toBeHidden()
    await expect(disparadorFijo).toBeFocused()
    expect(errors).toEqual([])
  })
})

test.describe('solo teclado, móvil de 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('menú móvil: abrir, navegar con teclado, Escape devuelve el foco', async ({ page }) => {
    const errors = trackConsole(page)
    await entrarConTeclado(page)
    const abrir = page.getByRole('button', { name: 'Abrir menú' })
    await tabHasta(page, abrir, 10)
    await page.keyboard.press('Enter')

    const menu = page.getByRole('dialog')
    await expect(menu).toBeVisible()
    expect(await dentro(menu), 'el foco pasa al menú').toBe(true)
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press('Tab')
      expect(await dentro(menu), `Tab #${i + 1} dentro del menú`).toBe(true)
    }

    // Escape cierra y devuelve el foco al botón que lo abrió.
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(abrir).toBeFocused()

    // Abrir de nuevo y elegir una opción con Enter: navega y cierra el menú.
    await page.keyboard.press('Enter')
    await expect(menu).toBeVisible()
    await tabHasta(page, menu.getByRole('link', { name: 'Alertas' }), 15)
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/alertas/)
    await expect(menu).toBeHidden()
    expect(errors).toEqual([])
  })
})

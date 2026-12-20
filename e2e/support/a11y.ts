import { expect, type Page } from '@playwright/test'

/**
 * Comprobaciones de accesibilidad que miden el DOM real, sin librerías (DESIGN.md, secciones 2 a 4):
 * área táctil de 44 px, nada bajo 13 px, foco visible y sin tapar, y contraste de texto.
 * Cada función devuelve la lista de fallos (vacía si todo está bien); `expectAccesible` las junta y falla con el detalle.
 */

export interface A11yOptions {
  /** Selector que limita la medición (p. ej. `[role="dialog"]` cuando hay un panel abierto, porque el resto queda bajo el velo). */
  scope?: string
  /** Tabulaciones máximas en la prueba de foco (por defecto 40). */
  tabs?: number
  /** Omitir la prueba de foco (pantallas largas donde ya la cubre teclado.spec.ts). */
  sinFoco?: boolean
}

const SCOPE = (o?: A11yOptions) => o?.scope ?? 'body'

/** Botones, campos y opciones de menú de al menos 44 px de alto. */
export function tamanoTactil(page: Page, opts?: A11yOptions): Promise<string[]> {
  return page.evaluate((scope) => {
    const root = document.querySelector(scope)
    if (!root) return [`no existe ${scope}`]
    const MIN = 43.5 // tolera el redondeo de subpíxeles de 44
    const out: string[] = []
    const sel = [
      'button',
      'input:not([type=hidden])',
      'select',
      'textarea',
      'summary',
      '[role=button]',
      '[role=menuitem]',
      '[role=option]',
      '[role=tab]',
      'nav a',
      '[role=menu] a',
    ].join(',')
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || cs.display === 'none') return false
      for (let n: Element | null = el; n; n = n.parentElement) if (n.getAttribute('aria-hidden') === 'true') return false
      return true
    }
    const name = (el: Element) => {
      const t = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)
      return `<${el.tagName.toLowerCase()}${(el as HTMLInputElement).type ? ` ${(el as HTMLInputElement).type}` : ''}> «${t}»`
    }
    for (const el of root.querySelectorAll(sel)) {
      if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') continue
      const type = (el as HTMLInputElement).type
      // El archivo va en un campo oculto y se elige con un botón visible que sí se mide.
      if (type === 'file') continue
      // Radios y casillas nativas: cuenta la etiqueta pulsable que las envuelve (o la ligada por `for`).
      let target: Element = el
      if (type === 'radio' || type === 'checkbox') {
        const label = el.closest('label') ?? (el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null)
        if (label) target = label
        // La etiqueta puede estirarse con un `::after` absoluto hasta cubrir el recuadro que la contiene: ese es el área pulsable.
        if (label && getComputedStyle(label, '::after').position === 'absolute' && (label as HTMLElement).offsetParent) target = (label as HTMLElement).offsetParent as Element
      }
      if (!visible(target)) continue
      const h = target.getBoundingClientRect().height
      if (h < MIN) out.push(`${name(el)} mide ${h.toFixed(1)} px de alto`)
    }
    return out
  }, SCOPE(opts))
}

/** Nada de texto por debajo de 13 px. */
export function tamanoTexto(page: Page, opts?: A11yOptions): Promise<string[]> {
  return page.evaluate((scope) => {
    const root = document.querySelector(scope)
    if (!root) return [`no existe ${scope}`]
    const out = new Set<string>()
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.textContent?.trim()
      const el = n.parentElement
      if (!text || !el || el.closest('script,style,noscript')) continue
      const cs = getComputedStyle(el)
      if (cs.display === 'none' || cs.visibility === 'hidden') continue
      const range = document.createRange()
      range.selectNodeContents(n)
      const r = range.getBoundingClientRect()
      const box = el.getBoundingClientRect() // el rango no recorta: un `sr-only` mide 1×1 en su caja
      if (r.width <= 1 || r.height <= 1 || box.width <= 1 || box.height <= 1) continue // solo para lectores de pantalla
      const size = parseFloat(cs.fontSize)
      if (size < 13) out.add(`«${text.slice(0, 40)}» a ${size} px en <${el.tagName.toLowerCase()}>`)
    }
    return [...out]
  }, SCOPE(opts))
}

/** Contraste de texto: 4.5:1, o 3:1 en texto grande (24 px, o 18.66 px en negrita), contra el fondo efectivo. */
export function contraste(page: Page, opts?: A11yOptions): Promise<string[]> {
  return page.evaluate((scope) => {
    const root = document.querySelector(scope)
    if (!root) return [`no existe ${scope}`]
    type RGBA = [number, number, number, number]
    // getComputedStyle puede devolver oklch/oklab/color(): un canvas lo convierte a sRGB.
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
    ctx.canvas.width = ctx.canvas.height = 1
    const cache = new Map<string, RGBA>()
    const parse = (css: string): RGBA => {
      const hit = cache.get(css)
      if (hit) return hit
      ctx.clearRect(0, 0, 1, 1)
      ctx.fillStyle = '#000'
      ctx.fillStyle = css
      ctx.fillRect(0, 0, 1, 1)
      const d = ctx.getImageData(0, 0, 1, 1).data
      const a = d[3]! / 255
      // getImageData ya devuelve el color sin premultiplicar.
      const v: RGBA = [d[0]!, d[1]!, d[2]!, a]
      cache.set(css, v)
      return v
    }
    const over = (fg: RGBA, bg: RGBA): RGBA => {
      const a = fg[3] + bg[3] * (1 - fg[3])
      if (a === 0) return [0, 0, 0, 0]
      const c = (i: 0 | 1 | 2) => (fg[i] * fg[3] + bg[i] * bg[3] * (1 - fg[3])) / a
      return [c(0), c(1), c(2), a]
    }
    const lum = ([r, g, b]: RGBA) => {
      const f = (v: number) => {
        const s = v / 255
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
    }
    // Fondo efectivo: capas de fondo de cada ancestro hasta una opaca (la página es blanca por defecto).
    // Un `background-image` (degradado) no se puede medir: se marca como no medible y se omite.
    const background = (el: Element): RGBA | null => {
      const layers: RGBA[] = []
      for (let n: Element | null = el; n; n = n.parentElement) {
        const cs = getComputedStyle(n)
        if (cs.backgroundImage !== 'none') return null
        const c = parse(cs.backgroundColor)
        if (c[3] > 0) layers.push(c)
        if (c[3] === 1) break
      }
      let acc: RGBA = [255, 255, 255, 1]
      for (const l of layers.reverse()) acc = over(l, acc)
      return acc
    }
    const opacity = (el: Element) => {
      let o = 1
      for (let n: Element | null = el; n; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity)
      return o
    }
    const out = new Set<string>()
    const check = (el: Element, text: string) => {
      const cs = getComputedStyle(el)
      if (cs.display === 'none' || cs.visibility === 'hidden') return
      if (el.closest(':disabled,[aria-disabled=true],[aria-hidden=true]')) return
      const bg = background(el)
      if (!bg) return
      const op = opacity(el)
      const fg0 = parse(cs.color)
      const fg = over([fg0[0], fg0[1], fg0[2], fg0[3] * op], bg)
      const l1 = lum(fg)
      const l2 = lum(bg)
      const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
      const size = parseFloat(cs.fontSize)
      const bold = parseInt(cs.fontWeight, 10) >= 700
      const need = size >= 24 || (size >= 18.66 && bold) ? 3 : 4.5
      if (ratio < need) out.add(`«${text.slice(0, 40)}» ${ratio.toFixed(2)}:1 (mín. ${need}) en <${el.tagName.toLowerCase()}>`)
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.textContent?.trim()
      const el = n.parentElement
      if (!text || !el || el.closest('script,style,noscript')) continue
      const range = document.createRange()
      range.selectNodeContents(n)
      const r = range.getBoundingClientRect()
      const box = el.getBoundingClientRect()
      if (r.width <= 1 || r.height <= 1 || box.width <= 1 || box.height <= 1) continue // sr-only
      check(el, text)
    }
    // El texto de campos y listas desplegables no es un nodo de texto.
    for (const el of root.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]),select,textarea')) {
      const r = el.getBoundingClientRect()
      if (r.width > 1 && r.height > 1) check(el, `campo ${el.getAttribute('aria-label') ?? (el as HTMLInputElement).name ?? ''}`)
    }
    return [...out]
  }, SCOPE(opts))
}

/**
 * Tabula y comprueba en cada parada que el foco se vea (contorno o sombra distintos de cuando no lo tiene)
 * y que el elemento no quede bajo una barra fija. Empieza desde el principio del documento (o del panel abierto).
 */
export async function focoVisible(page: Page, opts?: A11yOptions): Promise<string[]> {
  const out: string[] = []
  const max = opts?.tabs ?? 40
  const scope = SCOPE(opts)
  await page.evaluate((s) => {
    const w = window as unknown as { __prevFocus?: Element; __lastEl?: Element; __seenFocus?: WeakSet<Element> }
    delete w.__prevFocus
    delete w.__lastEl
    delete w.__seenFocus
    const root = document.querySelector(s)
    ;(document.activeElement as HTMLElement | null)?.blur()
    // Dentro de un panel el foco ya está atrapado; en la página se parte del inicio.
    if (s !== 'body' && root && !root.contains(document.activeElement)) (root as HTMLElement).focus?.()
  }, scope)
  let anterior: { desc: string; sig: string; ring: boolean } | null = null
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab')
    const info = await page.evaluate(
      ({ s }) =>
        new Promise<{ desc: string; sig: string; ring: boolean; prevSig: string | null; covered: string | null; inside: boolean; vuelta: boolean; repetido?: boolean }>((resolve) => {
          // Contorno y sombra del elemento y de dos ancestros: hay campos (radios) cuyo aro se pinta en el recuadro que los envuelve.
          const signature = (el: Element) => {
            const parts: string[] = []
            for (let n: Element | null = el, i = 0; n && i < 3; n = n.parentElement, i++) {
              const cs = getComputedStyle(n)
              parts.push([cs.outlineStyle, cs.outlineWidth, cs.outlineColor, cs.boxShadow].join(' '))
            }
            return parts.join(' || ')
          }
          const outlineVisible = (el: Element) => {
            const cs = getComputedStyle(el)
            return cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0
          }
          const w = window as unknown as { __prevFocus?: Element; __lastEl?: Element; __seenFocus?: WeakSet<Element> }
          const prevSig = w.__prevFocus?.isConnected ? signature(w.__prevFocus) : null
          const el = document.activeElement
          // Un campo compuesto (mes, fecha) reparte el foco en subcampos: el mismo elemento sigue activo, no hay parada nueva.
          if (el && el === w.__lastEl) return resolve({ desc: '', sig: '', ring: false, prevSig: null, covered: null, inside: true, vuelta: false, repetido: true })
          w.__lastEl = el ?? undefined
          // Si el foco vuelve al principio (body o un elemento ya visitado) se terminó el recorrido.
          w.__seenFocus ??= new WeakSet()
          if (!el || el === document.body || w.__seenFocus.has(el))
            return resolve({ desc: 'body', sig: '', ring: false, prevSig, covered: null, inside: false, vuelta: true })
          w.__seenFocus.add(el)
          w.__prevFocus = el
          // Espera a que termine el desplazamiento suave: tres cuadros seguidos con el mismo rectángulo.
          let last = ''
          let same = 0
          const tick = () => {
            const r = el.getBoundingClientRect()
            const key = `${r.x},${r.y},${r.width},${r.height}`
            same = key === last ? same + 1 : 0
            last = key
            if (same < 3) return requestAnimationFrame(tick)
            const root = document.querySelector(s)
            const cs = getComputedStyle(el)
            const desc = `<${el.tagName.toLowerCase()}> «${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 30)}»`
            // Un campo oculto visualmente (sr-only) delega el foco en su etiqueta: se mide el que se ve.
            const hiddenInput = r.width <= 1 || r.height <= 1 || cs.opacity === '0'
            const holder = hiddenInput ? (el.closest('label') ?? el) : el
            const sig = signature(holder)
            if (hiddenInput) w.__prevFocus = holder
            let covered: string | null = null
            const hr = holder.getBoundingClientRect()
            if (hr.width > 1 && hr.height > 1) {
              const cx = Math.min(Math.max(hr.x + hr.width / 2, 0), innerWidth - 1)
              const cy = Math.min(Math.max(hr.y + hr.height / 2, 0), innerHeight - 1)
              const top = document.elementFromPoint(cx, cy)
              if (hr.bottom < 0 || hr.top > innerHeight) covered = 'fuera de la pantalla'
              else if (top && !holder.contains(top) && !top.contains(holder))
                covered = `tapado por <${top.tagName.toLowerCase()} class="${String(top.className).slice(0, 50)}">`
            }
            resolve({ desc, sig, ring: outlineVisible(holder), prevSig, covered, inside: !!root && root.contains(el), vuelta: false })
          }
          requestAnimationFrame(tick)
        }),
      { s: scope },
    )
    if (info.repetido) continue
    // Con el foco ya fuera del elemento anterior, su contorno o sombra de reposo debe diferir del enfocado
    // (si no, la sombra es permanente y el foco no se ve).
    if (anterior && !anterior.ring && info.prevSig !== null && info.prevSig === anterior.sig)
      out.push(`${anterior.desc}: sin contorno y la sombra no cambia al enfocar`)
    if (info.vuelta) break
    if (!info.inside && scope !== 'body') {
      out.push(`${info.desc}: el foco salió de ${scope}`)
      break
    }
    if (info.covered) out.push(`${info.desc}: ${info.covered}`)
    anterior = { desc: info.desc, sig: info.sig, ring: info.ring }
  }
  return out
}

/** Ejecuta las cuatro comprobaciones y falla con la lista de lo encontrado. */
export async function expectAccesible(page: Page, etiqueta: string, opts?: A11yOptions) {
  // Los paneles entran con una transición de opacidad: se mide ya terminada (a medias el contraste sale falso).
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  )
  const fallos: string[] = []
  for (const [nombre, fn] of [
    ['táctil', tamanoTactil],
    ['texto', tamanoTexto],
    ['contraste', contraste],
  ] as const) {
    for (const f of await fn(page, opts)) fallos.push(`[${nombre}] ${f}`)
  }
  if (!opts?.sinFoco) for (const f of await focoVisible(page, opts)) fallos.push(`[foco] ${f}`)
  expect(fallos, `accesibilidad en ${etiqueta}`).toEqual([])
}

import { formatScaled, parseScaled, qToCents } from './settings-schema'

/** Una venta de ejemplo: Q 1,000.00 (en centavos). */
export const EXAMPLE_SALE_CENTS = 100_000

/** 125050 -> "Q 1,250.50" (enteros, sin coma flotante). */
export function formatQ(cents: number): string {
  const int = String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `Q ${int}.${String(cents % 100).padStart(2, '0')}`
}

/**
 * Ejemplo de la diferencia de monto permitida: min(max(fija, % de la venta), tope).
 * Devuelve null si algún valor escrito no es válido.
 */
export function toleranceExample(
  v: { abs: string; pct: string; cap: string },
  saleCents = EXAMPLE_SALE_CENTS,
): string | null {
  const abs = qToCents(v.abs)
  const cap = qToCents(v.cap)
  // Porcentaje en millonésimas de la venta (0.2 % -> 2000); evita decimales flotantes.
  const pct = parseScaled(v.pct, 4)
  if (abs === null || cap === null || pct === null || pct > 1_000_000) return null
  const byPct = Math.floor((saleCents * pct + 500_000) / 1_000_000)
  const accepted = Math.min(Math.max(abs, byPct), cap)
  return `Una venta de ${formatQ(saleCents)} acepta hasta ${formatQ(accepted)} de diferencia.`
}

/** Ejemplo de los puntajes de 0 a 100. Devuelve null si no son válidos o el sugerido supera al automático. */
export function thresholdsExample(v: { auto: string; suggested: string }): string | null {
  const auto = parseScaled(v.auto, 2)
  const sug = parseScaled(v.suggested, 2)
  if (auto === null || sug === null || auto > 10_000 || sug > auto) return null
  const a = formatScaled(auto, 2, true)
  const s = formatScaled(sug, 2, true)
  return `Con ${a} o más se aprueba solo; con ${s} o más y menos de ${a} va a «Por revisar»; con menos de ${s} no se propone.`
}

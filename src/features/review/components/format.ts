export function formatCents(cents: number, currency = 'GTQ'): string {
  return new Intl.NumberFormat('es-GT', { style: 'currency', currency }).format(cents / 100)
}

/** `day` = días desde 1970-01-01 (UTC) -> dd/mm/aaaa. */
export function formatDay(day: number): string {
  return new Intl.DateTimeFormat('es-GT', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(day * 86_400_000),
  )
}

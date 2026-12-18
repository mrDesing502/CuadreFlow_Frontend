export function formatCents(cents: number, currency = 'GTQ'): string {
  return new Intl.NumberFormat('es-GT', { style: 'currency', currency }).format(cents / 100)
}

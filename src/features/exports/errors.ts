import { ApiError } from '@/lib/api'

const MESSAGES: Record<string, string> = {
  INVALID_STATE: 'La conciliación no tiene una corrida terminada; no se puede exportar todavía.',
  CONFLICT: 'La exportación todavía no está lista. Espera unos segundos e inténtalo de nuevo.',
  GONE: 'La exportación caducó o el archivo ya no está disponible. Genera una nueva.',
  NOT_FOUND: 'No se encontró la conciliación o la exportación.',
  FORBIDDEN: 'No tienes permiso para esta acción.',
  UNAUTHORIZED: 'Tu sesión expiró. Inicia sesión de nuevo.',
  VALIDATION_ERROR: 'Los datos enviados no son válidos.',
  NETWORK_ERROR: 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.',
  RATE_LIMITED: 'Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.',
  SERVICE_UNAVAILABLE: 'El servicio de exportación no está disponible por ahora. Inténtalo más tarde.',
}

export function exportErrorMessage(err: unknown): string {
  if (err instanceof ApiError) return MESSAGES[err.code] ?? err.message ?? 'Ocurrió un error inesperado.'
  return 'Ocurrió un error inesperado.'
}

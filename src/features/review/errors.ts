import { ApiError } from '@/lib/api'

const MESSAGES: Record<string, string> = {
  CONFLICT: 'Otra persona modificó este emparejamiento; se recargó. Revisa los datos e inténtalo de nuevo.',
  INVALID_STATE: 'La acción no es posible en el estado actual del emparejamiento o de sus transacciones.',
  PERIOD_CLOSED: 'El período está cerrado: no admite cambios.',
  FORBIDDEN: 'No tienes permiso para esta acción.',
  NOT_FOUND: 'No se encontró el emparejamiento o ya no pertenece a la corrida activa.',
  UNAUTHORIZED: 'Tu sesión expiró. Inicia sesión de nuevo.',
  VALIDATION_ERROR: 'Los datos enviados no son válidos.',
  NETWORK_ERROR: 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.',
  RATE_LIMITED: 'Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.',
  SERVICE_UNAVAILABLE: 'El servicio no está disponible por ahora. Inténtalo más tarde.',
  NOT_READY: 'El servicio aún no está listo. Inténtalo en unos segundos.',
}

/** El backend responde 409 `CONFLICT` cuando `version` no coincide (otra revisión ganó). */
export function isVersionConflict(err: unknown): boolean {
  return err instanceof ApiError && err.code === 'CONFLICT'
}

export function reviewErrorMessage(err: unknown): string {
  if (err instanceof ApiError) return MESSAGES[err.code] ?? err.message ?? 'Ocurrió un error inesperado.'
  return 'Ocurrió un error inesperado.'
}

const PERIOD_MESSAGES: Record<string, string> = {
  CONFLICT: 'El período cambió desde que lo cargaste. Se recargó; revisa y vuelve a intentarlo.',
  INVALID_STATE:
    'No es posible en el estado actual: el cierre exige una conciliación terminada y sin corridas en curso; la reapertura exige un período cerrado y el siguiente abierto y sin corrida en curso.',
  PERIOD_CLOSED: 'El período no está abierto, así que no se puede cerrar.',
  SERVICE_UNAVAILABLE: 'El servicio de cierre no está disponible por ahora. Inténtalo más tarde.',
}

export function periodErrorMessage(err: unknown): string {
  const own = err instanceof ApiError ? PERIOD_MESSAGES[err.code] : undefined
  if (own) return own
  return reviewErrorMessage(err)
}

const PICKER_MESSAGES: Record<string, string> = {
  CONFLICT: 'Otro usuario cambió este emparejamiento; se recargó. Revisa los datos e inténtalo de nuevo.',
  INVALID_STATE:
    'Alguna transacción ya pertenece a otro emparejamiento activo, o el emparejamiento ya no admite cambios. Se actualizaron las listas; revisa tu selección.',
  PERIOD_CLOSED: 'El período está cerrado: no se pueden crear ni cambiar emparejamientos.',
  VALIDATION_ERROR: 'La combinación elegida no es válida: revisa la cantidad, el tipo de emparejamiento y la moneda.',
}

/** Errores de emparejar a mano y re-emparejar. */
export function pickerErrorMessage(err: unknown): string {
  const own = err instanceof ApiError ? PICKER_MESSAGES[err.code] : undefined
  return own ?? reviewErrorMessage(err)
}

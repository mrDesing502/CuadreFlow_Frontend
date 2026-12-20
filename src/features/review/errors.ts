import { ApiError } from '@/lib/api'

const MESSAGES: Record<string, string> = {
  CONFLICT: 'Otra persona modificó este cruce; se recargó. Revisa los datos e inténtalo de nuevo.',
  INVALID_STATE: 'La acción no es posible en el estado actual del cruce o de sus movimientos.',
  PERIOD_CLOSED: 'El mes está cerrado: no admite cambios.',
  FORBIDDEN: 'No tienes permiso para esta acción.',
  NOT_FOUND: 'No se encontró el cruce o ya no pertenece a la última conciliación.',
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
  CONFLICT: 'Alguien cambió este mes mientras lo mirabas. Ya se actualizó la lista; revísala e inténtalo de nuevo.',
  INVALID_STATE:
    'No se puede hacer ahora. Revisa que el mes esté en el estado correcto y que no haya una conciliación en curso; luego inténtalo de nuevo.',
  PERIOD_CLOSED: 'Este mes ya no está abierto, así que no se puede cerrar. Actualiza la página para ver cómo quedó.',
  SERVICE_UNAVAILABLE: 'El cierre de meses no está disponible por ahora. Espera unos minutos e inténtalo de nuevo.',
}

const PERIOD_INVALID_STATE: Record<'close' | 'reopen', string> = {
  close:
    'Todavía no se puede cerrar el mes. Primero termina de conciliar sus movimientos y espera a que no haya una conciliación en curso.',
  reopen:
    'No se puede reabrir este mes. Para reabrirlo, el mes siguiente debe estar abierto y sin una conciliación en curso.',
}

/** `action` afina INVALID_STATE, que significa cosas distintas al cerrar y al reabrir. */
export function periodErrorMessage(err: unknown, action?: 'close' | 'reopen'): string {
  if (err instanceof ApiError) {
    if (err.code === 'INVALID_STATE' && action) return PERIOD_INVALID_STATE[action]
    const own = PERIOD_MESSAGES[err.code]
    if (own) return own
  }
  return reviewErrorMessage(err)
}

const PICKER_MESSAGES: Record<string, string> = {
  CONFLICT: 'Otro usuario cambió este cruce; se recargó. Revisa los datos e inténtalo de nuevo.',
  INVALID_STATE:
    'Algún movimiento ya pertenece a otro cruce activo, o el cruce ya no admite cambios. Se actualizaron las listas; revisa tu selección.',
  PERIOD_CLOSED: 'El mes está cerrado: no se pueden crear ni cambiar cruces.',
  VALIDATION_ERROR: 'La combinación elegida no es válida: revisa la cantidad, el tipo de cruce y la moneda.',
}

/** Errores de emparejar a mano y re-emparejar. */
export function pickerErrorMessage(err: unknown): string {
  const own = err instanceof ApiError ? PICKER_MESSAGES[err.code] : undefined
  return own ?? reviewErrorMessage(err)
}

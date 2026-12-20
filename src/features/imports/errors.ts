import { ApiError } from '@/lib/api'

const MESSAGES: Record<string, string> = {
  DUPLICATE_FILE: 'Este archivo ya se importó antes en este período.',
  VALIDATION_ERROR: 'Los datos enviados no son válidos. Revisa el archivo, la plantilla y el período.',
  NETWORK_ERROR: 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.',
  FILE_TOO_LARGE: 'El archivo es demasiado grande. Divídelo en archivos más pequeños.',
  PAYLOAD_TOO_LARGE: 'El archivo es demasiado grande.',
  UNSUPPORTED_FILE: 'Formato de archivo no admitido. Usa .csv o .xlsx.',
  PERIOD_CLOSED: 'El período está cerrado: no admite nuevas cargas.',
  TEMPLATE_MISMATCH: 'La plantilla no coincide con el archivo. Elige otra o crea una nueva.',
  FORBIDDEN: 'No tienes permiso para esta acción.',
  UNAUTHORIZED: 'Tu sesión expiró. Inicia sesión de nuevo.',
  RATE_LIMITED: 'Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.',
  SERVICE_UNAVAILABLE: 'El servicio no está disponible por ahora. Inténtalo más tarde.',
  NOT_READY: 'El servicio aún no está listo. Inténtalo en unos segundos.',
  NOT_FOUND: 'No se encontró el recurso solicitado.',
  CONFLICT: 'La operación entra en conflicto con el estado actual.',
  INVALID_STATE: 'La operación no es posible en el estado actual.',
}

export function importErrorMessage(err: unknown): string {
  if (err instanceof ApiError) return MESSAGES[err.code] ?? err.message ?? 'Ocurrió un error inesperado.'
  return 'Ocurrió un error inesperado.'
}

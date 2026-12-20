import { ApiError } from '@/lib/api'
import { reviewErrorMessage } from '@/features/review/errors'

const GENERIC = 'Ocurrió un error inesperado.'

/** Evita que se cuele el texto de revisión ("emparejamiento") en pantallas de ajustes. */
function resolve(err: unknown, own: Record<string, string>): string {
  if (err instanceof ApiError) {
    const m = own[err.code]
    if (m) return m
    // Los 409/404/estado del servidor ya vienen en español y son específicos: se muestran tal cual.
    if (err.code === 'CONFLICT' || err.code === 'NOT_FOUND' || err.code === 'INVALID_STATE') {
      return err.message || GENERIC
    }
  }
  const base = reviewErrorMessage(err)
  return /emparejamiento/i.test(base) ? GENERIC : base
}

export function settingsErrorMessage(err: unknown): string {
  return resolve(err, {
    CONFLICT: 'La configuración cambió mientras la editabas; se recargó. Revisa los valores e inténtalo de nuevo.',
    VALIDATION_ERROR: 'Algún valor de la configuración no es válido. Revisa los campos marcados.',
    FORBIDDEN: 'Solo el propietario puede cambiar la configuración.',
    NOT_FOUND: 'No se encontró la configuración.',
    INVALID_STATE: 'La configuración no se puede cambiar en este momento.',
  })
}

export function aliasErrorMessage(err: unknown): string {
  return resolve(err, {
    CONFLICT: 'Esa equivalencia ya existe.',
    VALIDATION_ERROR: 'Cada texto debe tener contenido utilizable (entre 1 y 120 caracteres).',
    FORBIDDEN: 'Solo el propietario puede gestionar las equivalencias.',
    NOT_FOUND: 'La equivalencia ya no existe; se recargó la lista.',
    INVALID_STATE: 'La equivalencia no se puede modificar en este momento.',
  })
}

/** 409 tiene varias causas (versión, nombre repetido, plantilla de sistema, en uso): se muestra el mensaje del servidor. */
export function templateErrorMessage(err: unknown): string {
  return resolve(err, {
    VALIDATION_ERROR: 'Los datos de la plantilla no son válidos.',
    FORBIDDEN: 'Solo el propietario puede gestionar las plantillas.',
    NOT_FOUND: 'La plantilla ya no existe; se recargó la lista.',
    INVALID_STATE: 'La plantilla no se puede modificar en este momento.',
  })
}

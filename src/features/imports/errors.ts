import { ApiError } from '@/lib/api'

export interface ErrorHelp {
  /** Qué pasó. */
  title: string
  /** Cómo resolverlo. */
  solution: string
}

/** Fallo detectado en el navegador, que ya trae su explicación. */
export class ImportClientError extends Error {
  readonly help: ErrorHelp

  constructor(help: ErrorHelp, cause?: unknown) {
    super(help.title, { cause })
    this.name = 'ImportClientError'
    this.help = help
  }
}

export const UPLOAD_FAILED: ErrorHelp = {
  title: 'No se pudo subir el archivo',
  solution: 'Revisa tu conexión e inténtalo de nuevo.',
}

export const PREVIEW_TOO_LARGE: ErrorHelp = {
  title: 'El archivo de Excel pesa demasiado para la vista previa',
  solution: 'Guárdalo como .csv desde Excel, o divídelo en archivos de menos de 4 MB, y súbelo de nuevo.',
}

const HELP: Record<string, ErrorHelp> = {
  CONFLICT: {
    title: 'Este archivo ya se registró',
    solution: 'Revisa en «Meses» que esté antes de volver a subirlo.',
  },
  DUPLICATE_FILE: {
    title: 'Este archivo ya se subió antes',
    solution: 'No hace falta subirlo otra vez. Si querías subir otro, elige un archivo distinto.',
  },
  VALIDATION_ERROR: {
    title: 'Hay datos que no son válidos',
    solution: 'Revisa el tipo de archivo, el mes y la plantilla, y vuelve a intentarlo.',
  },
  NETWORK_ERROR: {
    title: 'No se pudo conectar con el servidor',
    solution: 'Revisa tu conexión a internet e inténtalo de nuevo.',
  },
  FILE_TOO_LARGE: {
    title: 'El archivo pesa demasiado',
    solution: 'Divídelo en dos o más archivos y súbelos por separado.',
  },
  PAYLOAD_TOO_LARGE: {
    title: 'El archivo pesa demasiado',
    solution: 'Divídelo en dos o más archivos y súbelos por separado.',
  },
  UNSUPPORTED_FILE: {
    title: 'No pudimos leer este tipo de archivo',
    solution: 'Ábrelo en Excel, guárdalo como .xlsx o .csv y súbelo de nuevo.',
  },
  PERIOD_CLOSED: {
    title: 'Este mes ya está cerrado',
    solution: 'Elige otro mes. Para cambiar este, el propietario debe reabrirlo en «Meses».',
  },
  TEMPLATE_MISMATCH: {
    title: 'La plantilla no coincide con el archivo',
    solution: 'Elige otra plantilla o crea una nueva para este archivo.',
  },
  FORBIDDEN: {
    title: 'No tienes permiso para hacer esto',
    solution: 'Pídele al propietario de la cuenta que lo haga.',
  },
  UNAUTHORIZED: { title: 'Tu sesión terminó', solution: 'Inicia sesión de nuevo para continuar.' },
  RATE_LIMITED: {
    title: 'Hiciste muchos intentos seguidos',
    solution: 'Espera un minuto y vuelve a intentarlo.',
  },
  SERVICE_UNAVAILABLE: {
    title: 'El servicio no está disponible por ahora',
    solution: 'Espera unos minutos y vuelve a intentarlo.',
  },
  NOT_READY: {
    title: 'El servicio se está iniciando',
    solution: 'Espera unos segundos y vuelve a intentarlo.',
  },
  NOT_FOUND: {
    title: 'No encontramos lo que buscas',
    solution: 'Puede que ya no exista. Vuelve a empezar la subida.',
  },
}

const UNKNOWN: ErrorHelp = {
  title: 'Algo salió mal',
  solution: 'Vuelve a intentarlo. Si sigue pasando, avisa a quien administra CuadreFlow.',
}

/** Qué pasó y cómo resolverlo, según el `code` de la API. */
export function importErrorHelp(err: unknown): ErrorHelp {
  if (err instanceof ImportClientError) return err.help
  return err instanceof ApiError ? (HELP[err.code] ?? UNKNOWN) : UNKNOWN
}

/**
 * Solución para el motivo de un archivo que falló al procesarse. El backend solo envía texto
 * (`failedReason`, sin código), así que se reconoce por palabras; el motivo original se muestra siempre.
 */
export function failedReasonSolution(reason: string | null | undefined): string {
  const r = (reason ?? '').toLowerCase()
  if (/plantilla|encabezado|hoja/.test(r)) return 'Sube el archivo de nuevo y elige otra plantilla o crea una nueva.'
  if (/filas válidas/.test(r)) return 'Comprueba que el archivo tiene movimientos y que la plantilla es la correcta.'
  if (/máximo|más de|demasiad|supera/.test(r)) return 'Divide el archivo en dos o más y súbelos por separado.'
  if (/mal formado|no permitidas|no es un|no contiene/.test(r))
    return 'Ábrelo en Excel, guárdalo como .xlsx o .csv y súbelo de nuevo.'
  return 'Vuelve a subir el archivo. Si falla otra vez, descárgalo de nuevo desde tu banco o sistema de ventas.'
}

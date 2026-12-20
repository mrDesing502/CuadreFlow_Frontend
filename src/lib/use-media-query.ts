import { useSyncExternalStore } from 'react'

/** `true` si se cumple la consulta; `false` donde no existe `matchMedia` (jsdom). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const mql = window.matchMedia?.(query)
      mql?.addEventListener('change', notify)
      return () => mql?.removeEventListener('change', notify)
    },
    () => window.matchMedia?.(query).matches ?? false,
  )
}

/** Por debajo de 1024 px (con el menú fijo, una tableta deja ~530 px) las tablas se muestran como tarjetas. */
export const useTableAsCards = () => useMediaQuery('(max-width: 1023.98px)')

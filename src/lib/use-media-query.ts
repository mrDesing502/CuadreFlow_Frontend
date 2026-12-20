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

/** Por debajo de 768 px las tablas se muestran como tarjetas (mismo corte que el menú). */
export const useIsMobile = () => useMediaQuery('(max-width: 767.98px)')

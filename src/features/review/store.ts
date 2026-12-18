import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

interface ReviewState {
  selectedPeriodId: string | null
  openMatchId: string | null
  setSelectedPeriodId: (id: string | null) => void
  setOpenMatchId: (id: string | null) => void
}

export const useReviewStore = create<ReviewState>()(
  persist(
    (set) => ({
      selectedPeriodId: null,
      openMatchId: null,
      // Cambiar de período cierra el detalle abierto.
      setSelectedPeriodId: (id) => set((s) => (s.selectedPeriodId === id ? s : { selectedPeriodId: id, openMatchId: null })),
      setOpenMatchId: (id) => set({ openMatchId: id }),
    }),
    {
      name: 'cuadreflow-review',
      storage: createJSONStorage(() => sessionStorage),
      partialize: (s) => ({ selectedPeriodId: s.selectedPeriodId }),
    },
  ),
)

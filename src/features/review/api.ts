import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query'
import { api } from '@/lib/api'
import { isWorking } from './next-step'
import type {
  AlertListItem,
  AlertListParams,
  CreateManualMatchInput,
  CreateManualMatchResult,
  ImportSource,
  MatchAction,
  MatchDetail,
  MatchListItem,
  MatchListParams,
  MatchStatus,
  Page,
  PatchMatchResult,
  Period,
  PeriodDetail,
  PeriodListParams,
  PublicTransaction,
} from '@/lib/api-types'

export const MATCHES_PAGE_SIZE = 50
export const ALERTS_PAGE_SIZE = 50
export const FREE_TX_PAGE_SIZE = 50

/** Filtros de la tabla (el cursor lo gestiona useInfiniteQuery). */
export type MatchFilters = Omit<MatchListParams, 'cursor'>

export type AlertFilters = Omit<AlertListParams, 'cursor' | 'limit'>
export type FreeTransactionsFilters = { source: ImportSource; q?: string }

export const reviewKeys = {
  all: ['review'] as const,
  periodsRoot: ['review', 'periods'] as const,
  periods: (params?: PeriodListParams) => ['review', 'periods', params ?? {}] as const,
  period: (id: string) => ['review', 'period', id] as const,
  periodRoot: ['review', 'period'] as const,
  matchesRoot: ['review', 'matches'] as const,
  matches: (reconciliationId: string, filters?: MatchFilters) =>
    ['review', 'matches', reconciliationId, filters ?? {}] as const,
  match: (id: string) => ['review', 'match', id] as const,
  matchRoot: ['review', 'match'] as const,
  alertsRoot: ['review', 'alerts'] as const,
  alerts: (reconciliationId: string, filters?: AlertFilters) =>
    ['review', 'alerts', reconciliationId, filters ?? {}] as const,
  freeTransactionsRoot: ['review', 'freeTransactions'] as const,
  freeTransactions: (reconciliationId: string, filters: FreeTransactionsFilters) =>
    ['review', 'freeTransactions', reconciliationId, filters] as const,
}

export function usePeriods(params: PeriodListParams = {}) {
  return useQuery({
    queryKey: reviewKeys.periods(params),
    queryFn: () => api.get<Page<Period>>('/periods', { ...params }),
    // Mientras un mes se cierra o se borra, la lista se actualiza sola.
    refetchInterval: (query) =>
      query.state.data?.items.some((p) => p.status === 'closing' || p.status === 'purging') ? 5000 : false,
  })
}

export function usePeriod(id: string | null | undefined, { poll }: { poll?: boolean } = {}) {
  return useQuery({
    queryKey: reviewKeys.period(id ?? ''),
    queryFn: () => api.get<PeriodDetail>(`/periods/${id}`),
    enabled: Boolean(id),
    refetchInterval: poll ? (query) => (query.state.data && isWorking(query.state.data) ? 5000 : false) : false,
  })
}

export function useMatches(reconciliationId: string | null | undefined, filters: MatchFilters = {}) {
  return useInfiniteQuery({
    queryKey: reviewKeys.matches(reconciliationId ?? '', filters),
    queryFn: ({ pageParam }) =>
      api.get<Page<MatchListItem>>(`/reconciliations/${reconciliationId}/matches`, {
        limit: MATCHES_PAGE_SIZE,
        ...filters,
        cursor: pageParam,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: Boolean(reconciliationId),
  })
}

export function useAlerts(reconciliationId: string | null | undefined, filters: AlertFilters = {}) {
  return useInfiniteQuery({
    queryKey: reviewKeys.alerts(reconciliationId ?? '', filters),
    queryFn: ({ pageParam }) =>
      api.get<Page<AlertListItem>>(`/reconciliations/${reconciliationId}/alerts`, {
        limit: ALERTS_PAGE_SIZE,
        ...filters,
        cursor: pageParam,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: Boolean(reconciliationId),
  })
}

export function useFreeTransactions(
  reconciliationId: string | null | undefined,
  filters: FreeTransactionsFilters,
  options: { enabled?: boolean } = {},
) {
  return useInfiniteQuery({
    queryKey: reviewKeys.freeTransactions(reconciliationId ?? '', filters),
    queryFn: ({ pageParam }) =>
      api.get<Page<PublicTransaction>>(`/reconciliations/${reconciliationId}/transactions`, {
        limit: FREE_TX_PAGE_SIZE,
        ...filters,
        cursor: pageParam,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: Boolean(reconciliationId) && (options.enabled ?? true),
  })
}

export function useMatch(id: string | null | undefined) {
  return useQuery({
    queryKey: reviewKeys.match(id ?? ''),
    queryFn: () => api.get<MatchDetail>(`/matches/${id}`),
    enabled: Boolean(id),
  })
}

/** Refresca todo lo que depende de los matches: lista, detalle, contadores, alertas y pendientes. */
function invalidateMatchDependents(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: reviewKeys.matchesRoot })
  void qc.invalidateQueries({ queryKey: reviewKeys.matchRoot })
  void qc.invalidateQueries({ queryKey: reviewKeys.periodRoot })
  void qc.invalidateQueries({ queryKey: reviewKeys.alertsRoot })
  void qc.invalidateQueries({ queryKey: reviewKeys.freeTransactionsRoot })
}

export function useCreateManualMatch(reconciliationId: string | null | undefined) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateManualMatchInput) =>
      api.post<CreateManualMatchResult>(`/reconciliations/${reconciliationId}/matches`, input),
    onSettled: () => invalidateMatchDependents(qc),
  })
}

export type PatchMatchInput = { id: string } & MatchAction

/** Estado que se muestra de inmediato; rematch crea otro match, así que no se anticipa. */
function optimisticStatus(action: MatchAction['action']): MatchStatus | null {
  if (action === 'confirm') return 'confirmed'
  if (action === 'reject') return 'rejected'
  return null
}

type MatchPages = InfiniteData<Page<MatchListItem>>
type Snapshot = [QueryKey, unknown][]

export function usePatchMatch() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...body }: PatchMatchInput) => api.patch<PatchMatchResult>(`/matches/${id}`, body),
    onMutate: async (input) => {
      const status = optimisticStatus(input.action)
      if (!status) return { snapshot: [] as Snapshot }
      await Promise.all([
        qc.cancelQueries({ queryKey: reviewKeys.matchesRoot }),
        qc.cancelQueries({ queryKey: reviewKeys.match(input.id) }),
      ])
      const snapshot: Snapshot = [
        ...qc.getQueriesData({ queryKey: reviewKeys.matchesRoot }),
        ...qc.getQueriesData({ queryKey: reviewKeys.match(input.id) }),
      ]
      qc.setQueriesData<MatchPages>({ queryKey: reviewKeys.matchesRoot }, (old) =>
        old
          ? {
              ...old,
              pages: old.pages.map((p) => ({
                ...p,
                items: p.items.map((m) => (m.id === input.id ? { ...m, status } : m)),
              })),
            }
          : old,
      )
      qc.setQueryData<MatchDetail>(reviewKeys.match(input.id), (old) => (old ? { ...old, status } : old))
      return { snapshot }
    },
    onError: (_err, _input, ctx) => {
      for (const [key, data] of ctx?.snapshot ?? []) qc.setQueryData(key, data)
    },
    onSettled: () => invalidateMatchDependents(qc),
  })
}

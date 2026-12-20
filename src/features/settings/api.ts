import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, api } from '@/lib/api'
import type { Alias, BusinessSettings, CreateAliasInput, Page, UpdateSettingsInput } from '@/lib/api-types'

export const ALIASES_PAGE_SIZE = 50

export const settingsKeys = {
  all: ['settings'] as const,
  detail: ['settings', 'detail'] as const,
  aliasesRoot: ['settings', 'aliases'] as const,
  aliases: (q: string) => ['settings', 'aliases', q] as const,
}

export function useSettings() {
  return useQuery({
    queryKey: settingsKeys.detail,
    queryFn: () => api.get<BusinessSettings>('/settings'),
  })
}

export function useUpdateSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: UpdateSettingsInput) => api.put<BusinessSettings>('/settings', input),
    onSuccess: (view) => qc.setQueryData(settingsKeys.detail, view),
    onError: (err) => {
      if (err instanceof ApiError && err.code === 'CONFLICT') {
        void qc.invalidateQueries({ queryKey: settingsKeys.detail })
      }
    },
  })
}

export function useAliases(q = '') {
  const term = q.trim()
  return useInfiniteQuery({
    queryKey: settingsKeys.aliases(term),
    queryFn: ({ pageParam }) =>
      api.get<Page<Alias>>('/aliases', {
        q: term || undefined,
        limit: ALIASES_PAGE_SIZE,
        cursor: pageParam,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  })
}

export function useCreateAlias() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateAliasInput) => api.post<Alias>('/aliases', input),
    onSuccess: () => qc.invalidateQueries({ queryKey: settingsKeys.aliasesRoot }),
  })
}

export function useDeleteAlias() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id }: { id: string }) => api.delete(`/aliases/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: settingsKeys.aliasesRoot }),
  })
}

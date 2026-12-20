import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { ApiError } from './api'

export const ME_KEY = ['auth', 'me'] as const

export function createQueryClient(): QueryClient {
  // 401 global: limpia la sesión; RequireAuth redirige a /login al ver `me === null`.
  const handle401 = (error: unknown) => {
    if (error instanceof ApiError && error.status === 401) {
      client.removeQueries({ predicate: (q) => q.queryKey[0] !== 'auth' })
      client.setQueryData(ME_KEY, null)
    }
  }
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError: handle401 }),
    mutationCache: new MutationCache({ onError: handle401 }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) =>
          !(error instanceof ApiError && error.status >= 400 && error.status < 500) && failureCount < 2,
      },
      mutations: { retry: false },
    },
  })
  return client
}

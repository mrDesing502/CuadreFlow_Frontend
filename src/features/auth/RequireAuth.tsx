import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useMe } from './hooks'

export function RequireAuth() {
  const { data: me, isPending, isError, refetch } = useMe()
  const location = useLocation()

  if (isPending) {
    return (
      <div role="status" aria-busy="true" aria-label="Verificando sesión" className="flex min-h-svh">
        <div className="hidden w-64 shrink-0 bg-sidebar md:block" />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-[57px] items-center gap-3 border-b bg-card px-4">
            <Skeleton className="size-8 md:hidden" />
            <Skeleton className="ml-auto h-8 w-24" />
          </div>
          <div className="flex flex-col gap-4 p-4 md:p-6">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-64 w-full" />
          </div>
        </div>
      </div>
    )
  }
  if (isError) {
    return (
      <div className="mx-auto flex min-h-svh max-w-md flex-col justify-center gap-4 p-6">
        <Alert variant="destructive">
          <AlertTitle>No se pudo verificar la sesión</AlertTitle>
          <AlertDescription>Revisa tu conexión e inténtalo de nuevo.</AlertDescription>
        </Alert>
        <Button onClick={() => void refetch()}>Reintentar</Button>
      </div>
    )
  }
  if (!me) {
    const from = location.pathname + location.search
    return <Navigate to="/login" replace state={{ from }} />
  }
  return <Outlet />
}

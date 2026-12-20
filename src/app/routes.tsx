import { lazy, Suspense } from 'react'
import { Navigate, type RouteObject } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { LoginPage } from '@/features/auth/LoginPage'
import { RequireAuth } from '@/features/auth/RequireAuth'

const lazyPage = (load: () => Promise<{ default: React.ComponentType }>) => {
  const Page = lazy(load)
  return (
    <Suspense fallback={<p role="status" className="p-4 text-sm text-muted-foreground">Cargando…</p>}>
      <Page />
    </Suspense>
  )
}
const named = <K extends string>(p: Promise<Record<K, React.ComponentType>>, k: K) =>
  p.then((m) => ({ default: m[k] }))

export const appRoutes: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: lazyPage(() => named(import('@/features/review/DashboardPage'), 'DashboardPage')) },
          { path: 'cargar', element: lazyPage(() => named(import('@/features/imports/UploadPage'), 'UploadPage')) },
          { path: 'conciliaciones', element: lazyPage(() => named(import('@/features/review/ReconciliationsPage'), 'ReconciliationsPage')) },
          { path: 'alertas', element: lazyPage(() => named(import('@/features/review/AlertsPage'), 'AlertsPage')) },
          { path: 'pendientes', element: lazyPage(() => named(import('@/features/review/PendingPage'), 'PendingPage')) },
          { path: 'periodos', element: lazyPage(() => named(import('@/features/periods/PeriodsPage'), 'PeriodsPage')) },
          { path: 'ajustes', element: lazyPage(() => named(import('@/features/settings/SettingsPage'), 'SettingsPage')) },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]

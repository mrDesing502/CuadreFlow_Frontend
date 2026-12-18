import { Navigate, type RouteObject } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { LoginPage } from '@/features/auth/LoginPage'
import { RequireAuth } from '@/features/auth/RequireAuth'
import { AlertsPage, HomePage, PeriodsPage, ReconciliationsPage, SettingsPage } from '@/pages/pages'
import { UploadPage } from '@/features/imports/UploadPage'

export const appRoutes: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'cargar', element: <UploadPage /> },
          { path: 'conciliaciones', element: <ReconciliationsPage /> },
          { path: 'alertas', element: <AlertsPage /> },
          { path: 'periodos', element: <PeriodsPage /> },
          { path: 'ajustes', element: <SettingsPage /> },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]

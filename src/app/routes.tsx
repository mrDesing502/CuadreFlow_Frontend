import { Navigate, type RouteObject } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { LoginPage } from '@/features/auth/LoginPage'
import { RequireAuth } from '@/features/auth/RequireAuth'
import { AlertsPage } from '@/features/review/AlertsPage'
import { PeriodsPage, SettingsPage } from '@/pages/pages'
import { DashboardPage } from '@/features/review/DashboardPage'
import { ReconciliationsPage } from '@/features/review/ReconciliationsPage'
import { UploadPage } from '@/features/imports/UploadPage'

export const appRoutes: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <DashboardPage /> },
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

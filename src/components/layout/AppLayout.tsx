import { useState } from 'react'
import { LogOutIcon, MenuIcon } from 'lucide-react'
import { Outlet } from 'react-router-dom'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { ROLE_LABEL } from '@/features/auth/permissions'
import { useLogout, useMe } from '@/features/auth/hooks'
import { ApiError } from '@/lib/api'
import { SidebarNav } from './SidebarNav'

export function AppLayout() {
  const { data: me } = useMe()
  const logout = useLogout()
  const [open, setOpen] = useState(false)
  const logoutFailed = logout.isError && !(logout.error instanceof ApiError && logout.error.status === 401)

  return (
    <div className="flex min-h-svh">
      <aside className="hidden w-60 shrink-0 flex-col gap-6 border-r p-4 md:flex">
        <p className="px-3 text-lg font-semibold">CuadreFlow</p>
        <SidebarNav />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b px-4 py-2">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              render={<Button variant="ghost" size="icon" className="md:hidden" aria-label="Abrir menú" />}
            >
              <MenuIcon />
            </SheetTrigger>
            <SheetContent side="left" className="w-64">
              <SheetTitle className="px-4 pt-4">CuadreFlow</SheetTitle>
              <SheetDescription className="sr-only">Navegación principal</SheetDescription>
              <div className="p-4">
                <SidebarNav onNavigate={() => setOpen(false)} />
              </div>
            </SheetContent>
          </Sheet>
          <div className="ml-auto flex items-center gap-3">
            <div className="text-right text-sm leading-tight">
              <p className="font-medium">{me?.name}</p>
              <p className="text-muted-foreground">{me ? ROLE_LABEL[me.role] : ''}</p>
            </div>
            <Button variant="outline" onClick={() => logout.mutate()} disabled={logout.isPending}>
              <LogOutIcon data-icon="inline-start" />
              Cerrar sesión
            </Button>
          </div>
        </header>
        {logoutFailed && (
          <Alert variant="destructive" className="mx-4 mt-4 w-auto md:mx-6">
            <AlertDescription>
              No se pudo cerrar la sesión y sigue abierta en este equipo. Inténtalo de nuevo.
            </AlertDescription>
          </Alert>
        )}
        <main className="flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

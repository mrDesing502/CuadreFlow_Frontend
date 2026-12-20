import { useState } from 'react'
import { LogOutIcon, MenuIcon, XIcon } from 'lucide-react'
import { Outlet } from 'react-router-dom'
import { Logo } from '@/components/Logo'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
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
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-3 focus:text-base focus:font-medium focus:text-primary-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
      >
        Saltar al contenido
      </a>
      <aside className="sticky top-0 hidden h-svh w-64 shrink-0 flex-col gap-8 overflow-y-auto bg-sidebar p-4 text-sidebar-foreground md:flex">
        <Logo variant="dark" className="px-2 pt-2" />
        <SidebarNav />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b bg-card px-4 py-2">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              render={<Button variant="ghost" size="icon" className="md:hidden" aria-label="Abrir menú" />}
            >
              <MenuIcon />
            </SheetTrigger>
            <SheetContent
              side="left"
              showCloseButton={false}
              className="w-72 max-w-[85vw] gap-0 border-sidebar-border bg-sidebar text-sidebar-foreground"
            >
              <div className="flex items-center justify-between gap-2 p-4">
                <SheetTitle className="min-w-0">
                  <Logo variant="dark" />
                </SheetTitle>
                <SheetClose
                  render={
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Cerrar menú"
                      className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-sidebar-ring focus-visible:ring-offset-sidebar"
                    />
                  }
                >
                  <XIcon />
                </SheetClose>
              </div>
              <SheetDescription className="sr-only">Navegación principal</SheetDescription>
              <div className="flex-1 overflow-y-auto px-4 py-2">
                <SidebarNav onNavigate={() => setOpen(false)} />
              </div>
              {me && (
                <div className="min-w-0 border-t border-sidebar-border p-4 text-sm leading-tight sm:hidden">
                  <p className="truncate font-medium text-sidebar-primary-foreground">{me.name}</p>
                  <p className="truncate text-sidebar-foreground">{ROLE_LABEL[me.role]}</p>
                </div>
              )}
            </SheetContent>
          </Sheet>
          <Logo className="md:hidden" />
          <div className="ml-auto flex min-w-0 items-center gap-3">
            <div className="hidden min-w-0 text-right text-sm leading-tight sm:block">
              <p className="max-w-56 truncate font-medium">{me?.name}</p>
              <p className="truncate text-muted-foreground">{me ? ROLE_LABEL[me.role] : ''}</p>
            </div>
            <Button
              variant="outline"
              onClick={() => logout.mutate()}
              disabled={logout.isPending}
              className="max-sm:w-11 max-sm:px-0"
            >
              <LogOutIcon data-icon="inline-start" />
              <span className="sr-only sm:not-sr-only">Cerrar sesión</span>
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
        <main id="contenido" tabIndex={-1} className="flex-1 p-4 outline-none md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

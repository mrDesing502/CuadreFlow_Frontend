import { UserRound } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/EmptyState'
import { useMe } from '@/features/auth/hooks'
import { canEdit } from '@/features/auth/permissions'
import type { Role } from '@/lib/api-types'
import { AliasesCard } from './components/AliasesCard'
import { BusinessSettingsCard } from './components/BusinessSettingsCard'
import { TemplatesCard } from './components/TemplatesCard'

const ROLE_LABELS: Record<Role, string> = { owner: 'Propietario', reviewer: 'Revisor' }

function AccountCard() {
  const me = useMe()
  const user = me.data
  return (
    <Card>
      <CardHeader>
        <CardTitle>Cuenta</CardTitle>
      </CardHeader>
      <CardContent>
        {me.isPending ? (
          <Skeleton className="h-28 w-full" aria-label="Cargando cuenta" />
        ) : user ? (
          <div className="grid gap-4">
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-muted-foreground">Nombre</dt>
                <dd className="font-medium">{user.name}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Correo</dt>
                <dd className="font-medium break-all">{user.email}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Rol</dt>
                <dd className="font-medium">{ROLE_LABELS[user.role]}</dd>
              </div>
            </dl>
            <p className="max-w-[70ch] text-sm text-muted-foreground">
              {canEdit(user.role)
                ? 'Como propietario puedes hacerlo todo: subir archivos, conciliar, confirmar cruces, cerrar meses y cambiar los ajustes.'
                : 'Como revisor puedes subir archivos, conciliar, ver y exportar. No puedes confirmar cruces, cerrar meses ni cambiar los ajustes.'}
            </p>
          </div>
        ) : (
          <EmptyState icon={UserRound} title="No hay una sesión activa." />
        )}
      </CardContent>
    </Card>
  )
}

export function SettingsPage() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold">Ajustes</h1>
        <p className="max-w-[70ch] text-muted-foreground">Tu cuenta y las reglas con las que CuadreFlow encuentra los cruces.</p>
      </div>
      <AccountCard />
      <BusinessSettingsCard />
      <TemplatesCard />
      <AliasesCard />
    </div>
  )
}

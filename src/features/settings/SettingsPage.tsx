import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useMe } from '@/features/auth/hooks'
import type { Role } from '@/lib/api-types'
import { AliasesCard } from './components/AliasesCard'
import { BusinessSettingsCard } from './components/BusinessSettingsCard'
import { Empty } from './components/Empty'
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
          <Skeleton className="h-16 w-full" aria-label="Cargando cuenta" />
        ) : user ? (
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
        ) : (
          <Empty title="No hay una sesión activa." />
        )}
      </CardContent>
    </Card>
  )
}

export function SettingsPage() {
  return (
    <div className="grid gap-6">
      <h1 className="text-2xl font-semibold">Ajustes</h1>
      <AccountCard />
      <BusinessSettingsCard />
      <TemplatesCard />
      <AliasesCard />
    </div>
  )
}

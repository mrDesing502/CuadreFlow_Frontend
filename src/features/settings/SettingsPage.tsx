import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useMe } from '@/features/auth/hooks'
import { useTemplates } from '@/features/imports/api'
import { reviewErrorMessage } from '@/features/review/errors'
import type { ImportSource, Role } from '@/lib/api-types'

const ROLE_LABELS: Record<Role, string> = { owner: 'Propietario', reviewer: 'Revisor' }
const SOURCE_LABELS: Record<ImportSource, string> = { bank: 'Banco', sales: 'Ventas' }

function Empty({ title }: { title: string }) {
  return (
    <div className="grid gap-2 rounded-lg border border-dashed p-8 text-center">
      <p className="font-medium">{title}</p>
    </div>
  )
}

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

function TemplatesCard() {
  const templates = useTemplates()
  const items = templates.data ?? []
  return (
    <Card>
      <CardHeader>
        <CardTitle>Plantillas de columnas</CardTitle>
      </CardHeader>
      <CardContent>
        {templates.isPending ? (
          <Skeleton className="h-24 w-full" aria-label="Cargando plantillas" />
        ) : templates.isError ? (
          <Alert variant="destructive">
            <AlertTitle>No se pudieron cargar las plantillas</AlertTitle>
            <AlertDescription>{reviewErrorMessage(templates.error)}</AlertDescription>
          </Alert>
        ) : items.length === 0 ? (
          <Empty title="Aún no hay plantillas." />
        ) : (
          <ul className="grid gap-2" aria-label="Plantillas">
            {items.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-2 rounded-lg border p-3">
                <span className="font-medium">{t.name}</span>
                <Badge variant="secondary">{SOURCE_LABELS[t.source]}</Badge>
              </li>
            ))}
          </ul>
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
      <TemplatesCard />
    </div>
  )
}

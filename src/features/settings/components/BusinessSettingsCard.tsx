import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { StatusNote } from '@/components/StatusNote'
import { IMPORT_STATUS } from '@/components/status'
import { settingsErrorMessage } from '../errors'
import { useSettings } from '../api'
import { BusinessSettingsForm } from './BusinessSettingsForm'

export function BusinessSettingsCard() {
  const settings = useSettings()
  return (
    <Card>
      <CardHeader>
        <CardTitle>Reglas para encontrar cruces</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <p className="max-w-[70ch] text-sm text-muted-foreground">
          Así decide CuadreFlow qué movimiento del banco y qué venta forman un cruce, y qué hacer con cada uno.
        </p>
        {settings.isPending ? (
          <Skeleton className="h-[48rem] w-full" aria-label="Cargando configuración" />
        ) : settings.isError ? (
          <StatusNote
            style={IMPORT_STATUS.failed}
            title="No se pudo cargar la configuración"
            action={
              <Button type="button" variant="outline" onClick={() => void settings.refetch()}>
                Reintentar
              </Button>
            }
          >
            {settingsErrorMessage(settings.error)}
          </StatusNote>
        ) : (
          <BusinessSettingsForm settings={settings.data} />
        )}
      </CardContent>
    </Card>
  )
}

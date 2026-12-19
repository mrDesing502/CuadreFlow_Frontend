import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { settingsErrorMessage } from '../errors'
import { useSettings } from '../api'
import { BusinessSettingsForm } from './BusinessSettingsForm'

export function BusinessSettingsCard() {
  const settings = useSettings()
  return (
    <Card>
      <CardHeader>
        <CardTitle>Conciliación</CardTitle>
      </CardHeader>
      <CardContent>
        {settings.isPending ? (
          <Skeleton className="h-24 w-full" aria-label="Cargando configuración" />
        ) : settings.isError ? (
          <Alert variant="destructive">
            <AlertTitle>No se pudo cargar la configuración</AlertTitle>
            <AlertDescription>{settingsErrorMessage(settings.error)}</AlertDescription>
          </Alert>
        ) : (
          <BusinessSettingsForm settings={settings.data} />
        )}
      </CardContent>
    </Card>
  )
}

import { useState } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import type { CreateExportResult, ExportFormat } from '@/lib/api-types'
import { usePeriod } from '@/features/review/api'
import { useReviewStore } from '@/features/review/store'
import { useCreateExport, useDownloadExport, useExportStatus } from '../api'
import { exportErrorMessage } from '../errors'

const LABELS: Record<ExportFormat, string> = { xlsx: 'Excel', pdf: 'PDF' }

const GONE_TEXT = 'La exportación caducó o el archivo ya no está disponible. Genera una nueva.'

interface ExportControlProps {
  reconciliationId: string
  format: ExportFormat
  enabled: boolean
  periodKey?: string
}

function ExportControl({ reconciliationId, format, enabled, periodKey }: ExportControlProps) {
  const label = LABELS[format]
  const [result, setResult] = useState<CreateExportResult | null>(null)
  const create = useCreateExport(reconciliationId)
  const status = useExportStatus(result)
  const download = useDownloadExport()

  const generating = create.isPending || (result !== null && !status.ready && !status.expired && !status.failed)

  const problem = create.isError
    ? { title: `No se pudo generar el ${label}`, text: exportErrorMessage(create.error) }
    : status.failed
      ? { title: `Falló la exportación a ${label}`, text: status.failedReason ?? 'Inténtalo de nuevo.' }
      : status.expired
        ? { title: `La exportación a ${label} caducó`, text: GONE_TEXT }
        : download.isError
          ? { title: `No se pudo descargar el ${label}`, text: exportErrorMessage(download.error) }
          : null

  const start = () => {
    setResult(null)
    download.reset()
    create.mutate({ format }, { onSuccess: (r) => setResult(r) })
  }

  return (
    <>
      <Button variant="secondary" onClick={start} disabled={!enabled || generating} className="flex-1 sm:flex-none">
        {generating ? `Generando ${label}…` : `Exportar ${label}`}
      </Button>
      {status.ready && result && (
        <Button
          variant="secondary"
          onClick={() => download.mutate({ exportId: result.exportId, format, periodKey })}
          disabled={download.isPending}
          className="flex-1 sm:flex-none"
        >
          {download.isPending ? 'Descargando…' : `Descargar ${label}`}
        </Button>
      )}
      <span className="sr-only" role="status" aria-live="polite">
        {generating ? `Generando ${label}…` : status.ready ? `${label} listo para descargar.` : ''}
      </span>
      {problem && (
        <Alert variant="destructive" role="alert" className="basis-full">
          <AlertTitle>{problem.title}</AlertTitle>
          <AlertDescription>{problem.text}</AlertDescription>
        </Alert>
      )}
    </>
  )
}

export function ExportButtons({ reconciliationId, runDone }: { reconciliationId: string; runDone: boolean }) {
  // Mes elegido en «Revisar» (misma consulta que la página, ya en caché): da nombre al archivo.
  const periodKey = usePeriod(useReviewStore((s) => s.selectedPeriodId)).data?.key
  return (
    <div className="grid gap-2">
      <h2 className="text-base font-semibold">Exportar</h2>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Exportar conciliación">
        {(['xlsx', 'pdf'] as const).map((f) => (
          <ExportControl
            // Al cambiar de conciliación se descarta la exportación anterior (no heredar el mes nuevo).
            key={`${reconciliationId}-${f}`}
            reconciliationId={reconciliationId}
            format={f}
            enabled={runDone}
            periodKey={periodKey}
          />
        ))}
      </div>
      {!runDone && (
        <p className="text-sm text-muted-foreground">Podrás exportar cuando termine la última conciliación.</p>
      )}
    </div>
  )
}

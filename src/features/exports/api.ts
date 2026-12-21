import { useMutation, useQuery } from '@tanstack/react-query'
import { api, API_URL, ApiError, apiDownload } from '@/lib/api'
import type { CreateExportInput, CreateExportResult, ExportFormat, ExportRecord } from '@/lib/api-types'
import { useJob } from '@/features/imports/api'

export const exportKeys = {
  detail: (id: string) => ['exports', 'detail', id] as const,
}

export function useCreateExport(reconciliationId: string) {
  return useMutation({
    mutationFn: (input: CreateExportInput) =>
      api.post<CreateExportResult>(`/reconciliations/${reconciliationId}/exports`, input),
  })
}

export function useExport(id: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: exportKeys.detail(id ?? ''),
    queryFn: () => api.get<ExportRecord>(`/exports/${id}`),
    enabled: Boolean(id) && enabled,
  })
}

/**
 * Sigue el job `export-<id>` (polling de `useJob`) y, al completarse, lee el registro.
 * `ready` = job completed y registro `done`; `expired` = el archivo caducó.
 */
export function useExportStatus(result: CreateExportResult | null | undefined) {
  const job = useJob(result?.jobId)
  const completed = job.data?.state === 'completed'
  const record = useExport(result?.exportId, completed)
  return {
    job,
    record,
    ready: completed && record.data?.status === 'done',
    expired: record.data?.status === 'expired',
    failed: job.data?.state === 'failed',
    failedReason: job.data?.failedReason ?? null,
  }
}

/** Dispara en el navegador la descarga de un Blob (createObjectURL + <a download> + revoke). */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  try {
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.style.display = 'none'
    document.body.appendChild(a)
    a.click()
    a.remove()
  } finally {
    URL.revokeObjectURL(url)
  }
}

const isNetworkError = (e: unknown) => e instanceof TypeError || (e instanceof ApiError && e.code === 'NETWORK_ERROR')

export function useDownloadExport() {
  return useMutation({
    mutationFn: async ({ exportId, format, periodKey }: { exportId: string; format: ExportFormat; periodKey?: string }) => {
      const path = `/exports/${exportId}/download`
      let file: Awaited<ReturnType<typeof apiDownload>>
      try {
        file = await apiDownload(path)
      } catch (e) {
        if (!isNetworkError(e)) throw e
        // En Vercel el backend redirige (302) a Vercel Blob, en otro dominio: si CORS bloquea el fetch,
        // navegando al endpoint el navegador sigue la redirección y descarga directo.
        window.location.assign(`${API_URL.replace(/\/$/, '')}${path}`)
        return null
      }
      // El enlace de Blob no trae Content-Disposition con nuestro nombre: lo fija la app.
      const name = periodKey
        ? `conciliacion-${periodKey}.${format}`
        : (file.filename ?? `conciliacion-${exportId}.${format}`)
      saveBlob(file.blob, name)
      return name
    },
  })
}

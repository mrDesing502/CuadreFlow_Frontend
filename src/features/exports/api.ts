import { useMutation, useQuery } from '@tanstack/react-query'
import { api, apiDownload } from '@/lib/api'
import type { CreateExportInput, CreateExportResult, ExportRecord } from '@/lib/api-types'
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

export function useDownloadExport() {
  return useMutation({
    mutationFn: async ({ exportId, fallbackName }: { exportId: string; fallbackName?: string }) => {
      const { blob, filename } = await apiDownload(`/exports/${exportId}/download`)
      const name = filename ?? fallbackName ?? `exportacion-${exportId}`
      saveBlob(blob, name)
      return name
    },
  })
}

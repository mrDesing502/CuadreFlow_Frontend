import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, api } from '@/lib/api'
import type {
  CreateImportInput,
  CreateImportResult,
  DirectUploadToken,
  DirectUploadTokenBody,
  Import,
  ImportPreview,
  Job,
  RegisterDirectImportBody,
  Template,
  TemplateInput,
  TemplateListParams,
  UpdateTemplateInput,
} from '@/lib/api-types'
import { ImportClientError, PREVIEW_TOO_LARGE, UPLOAD_FAILED } from './errors'

export const importKeys = {
  all: ['imports'] as const,
  templates: (params?: TemplateListParams) => ['imports', 'templates', params ?? {}] as const,
  templatesRoot: ['imports', 'templates'] as const,
  detail: (id: string) => ['imports', 'detail', id] as const,
  job: (id: string) => ['imports', 'job', id] as const,
}

/** El backend (multer) espera el archivo en el campo `file`. */
export const UPLOAD_FIELD = 'file'
export const JOB_POLL_MS = 1500
/** Tras ~1 min el sondeo se espacia para no agotar el límite de peticiones por IP del backend. */
export const JOB_POLL_SLOW_MS = 5000
const FAST_POLLS = 40
/** La vista previa solo lee encabezados y las primeras filas: de un CSV grande basta el principio. */
export const PREVIEW_CSV_BYTES = 512 * 1024
/** Vercel rechaza cuerpos de más de 4,5 MB; un xlsx no se puede recortar. */
const PREVIEW_XLSX_BYTES = 4 * 1024 * 1024
/** Sin avance en este tiempo se abandona la subida. */
export const UPLOAD_STALL_MS = 60_000

export function jobPollInterval(state: Job['state'] | undefined, polls: number): number | false {
  if (state === 'completed' || state === 'failed') return false
  return polls < FAST_POLLS ? JOB_POLL_MS : JOB_POLL_SLOW_MS
}

export function useTemplates(params: TemplateListParams = {}) {
  return useQuery({
    queryKey: importKeys.templates(params),
    queryFn: () => api.get<Template[]>('/templates', { source: params.source, fileType: params.fileType }),
  })
}

export function useCreateTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: TemplateInput) => api.post<Template>('/templates', input),
    onSuccess: () => qc.invalidateQueries({ queryKey: importKeys.templatesRoot }),
  })
}

function invalidateOnConflict(qc: ReturnType<typeof useQueryClient>, err: unknown) {
  if (err instanceof ApiError && err.code === 'CONFLICT') {
    void qc.invalidateQueries({ queryKey: importKeys.templatesRoot })
  }
}

export function useUpdateTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateTemplateInput }) =>
      api.patch<Template>(`/templates/${id}`, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: importKeys.templatesRoot }),
    onError: (err) => invalidateOnConflict(qc, err),
  })
}

export function useDeleteTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id }: { id: string }) => api.delete(`/templates/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: importKeys.templatesRoot }),
    onError: (err) => invalidateOnConflict(qc, err),
  })
}

export function usePreviewImport() {
  return useMutation({
    mutationFn: async ({ file, templateId }: { file: File; templateId?: string }) => {
      const form = new FormData()
      form.append(UPLOAD_FIELD, await previewSample(file))
      // templateId va en la query (no en el multipart): previewQuery del backend es estricto.
      try {
        return await apiPreview(form, templateId)
      } catch (err) {
        const bigXlsx = /\.xlsx$/i.test(file.name) && file.size > PREVIEW_XLSX_BYTES
        if (bigXlsx && err instanceof ApiError && err.status === 413) {
          throw new ImportClientError(PREVIEW_TOO_LARGE, err)
        }
        throw err
      }
    },
  })
}

/** Un CSV grande se envía recortado en el último salto de línea dentro de los primeros 512 KB. */
export async function previewSample(file: File): Promise<File> {
  if (!/\.csv$/i.test(file.name) || file.size <= PREVIEW_CSV_BYTES) return file
  const head = new Uint8Array(await file.slice(0, PREVIEW_CSV_BYTES).arrayBuffer())
  const lf = head.lastIndexOf(0x0a)
  const end = lf >= 0 ? lf : head.lastIndexOf(0x0d)
  if (end < 0) return file
  return new File([file.slice(0, end + 1)], file.name, { type: file.type })
}

function apiPreview(form: FormData, templateId?: string) {
  const path = templateId ? `/imports/preview?templateId=${encodeURIComponent(templateId)}` : '/imports/preview'
  return api.post<ImportPreview>(path, form)
}

function createMultipart(input: CreateImportInput) {
  const form = new FormData()
  // Los campos de texto antes del archivo no son obligatorios para multer, pero ayudan a validar antes.
  form.append('source', input.source)
  form.append('templateId', input.templateId)
  if (input.periodId) form.append('periodId', input.periodId)
  if (input.periodKey) form.append('periodKey', input.periodKey)
  form.append(UPLOAD_FIELD, input.file)
  return api.post<CreateImportResult>('/imports', form)
}

/** Algunos sistemas no informan el tipo: se deduce de la extensión. */
function contentTypeOf(file: File): string {
  if (file.type) return file.type
  return /\.xlsx$/i.test(file.name)
    ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    : 'text/csv'
}

/**
 * PUT a la URL firmada. Con XHR porque fetch no informa el avance de la subida;
 * `withCredentials` queda en false, así que no viajan cookies al otro origen.
 */
function putToBlob(grant: DirectUploadToken, file: File, onProgress: (percentage: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    let timer: ReturnType<typeof setTimeout> | undefined
    const arm = () => {
      clearTimeout(timer)
      timer = setTimeout(() => xhr.abort(), UPLOAD_STALL_MS)
    }
    const fail = (cause: string) => {
      clearTimeout(timer)
      reject(new ImportClientError(UPLOAD_FAILED, new Error(cause)))
    }
    try {
      xhr.open(grant.method, grant.uploadUrl)
      for (const [name, value] of Object.entries(grant.headers)) xhr.setRequestHeader(name, value)
      xhr.upload.onprogress = ({ loaded, total }) => {
        arm()
        if (total > 0) onProgress((loaded / total) * 100)
      }
      xhr.onload = () => {
        if (xhr.status < 200 || xhr.status >= 300) return fail(`Blob respondió ${xhr.status}`)
        clearTimeout(timer)
        resolve()
      }
      xhr.onerror = () => fail('Error de red')
      xhr.onabort = () => fail('Subida sin avance')
      arm()
      xhr.send(file)
    } catch (err) {
      fail(String(err))
    }
  })
}

/** Sube directo a Blob con un permiso firmado; si el backend usa disco, envía el multipart. */
async function createImport(input: CreateImportInput, onProgress: (percentage: number | null) => void) {
  onProgress(null)
  const { file, source, templateId, periodId, periodKey } = input
  const target = { source, templateId, ...(periodId ? { periodId } : { periodKey }) }
  let grant: DirectUploadToken
  try {
    const body: DirectUploadTokenBody = { ...target, fileName: file.name, contentType: contentTypeOf(file), size: file.size }
    grant = await api.post<DirectUploadToken>('/imports/direct/token', body)
  } catch (err) {
    if (err instanceof ApiError && err.code === 'DIRECT_UPLOAD_DISABLED') return createMultipart(input)
    throw err
  }
  onProgress(0)
  await putToBlob(grant, file, onProgress)
  onProgress(100)
  const body: RegisterDirectImportBody = { ...target, fileName: file.name, pathname: grant.pathname }
  return api.post<CreateImportResult>('/imports/direct', body)
}

export function useCreateImport() {
  /** Porcentaje subido a Blob; null antes de empezar o con el envío multipart. */
  const [progress, setProgress] = useState<number | null>(null)
  const mutation = useMutation({
    mutationFn: (input: CreateImportInput) => createImport(input, setProgress),
  })
  return { ...mutation, progress }
}

export function useImport(id: string | null | undefined) {
  return useQuery({
    queryKey: importKeys.detail(id ?? ''),
    queryFn: () => api.get<Import>(`/imports/${id}`),
    enabled: Boolean(id),
  })
}

/** Consulta el job cada ~1,5 s (5 s tras el primer minuto) hasta `completed`/`failed`; sin id no hace nada. */
export function useJob(id: string | null | undefined) {
  return useQuery({
    queryKey: importKeys.job(id ?? ''),
    queryFn: () => api.get<Job>(`/jobs/${id}`),
    enabled: Boolean(id),
    refetchInterval: ({ state }) =>
      jobPollInterval(state.data?.state, state.dataUpdateCount + state.errorUpdateCount),
  })
}

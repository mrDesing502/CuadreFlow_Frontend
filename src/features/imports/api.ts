import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, api } from '@/lib/api'
import type {
  CreateImportInput,
  CreateImportResult,
  Import,
  ImportPreview,
  Job,
  Template,
  TemplateInput,
  TemplateListParams,
  UpdateTemplateInput,
} from '@/lib/api-types'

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
    mutationFn: ({ file, templateId }: { file: File; templateId?: string }) => {
      const form = new FormData()
      form.append(UPLOAD_FIELD, file)
      // templateId va en la query (no en el multipart): previewQuery del backend es estricto.
      return apiPreview(form, templateId)
    },
  })
}

function apiPreview(form: FormData, templateId?: string) {
  const path = templateId ? `/imports/preview?templateId=${encodeURIComponent(templateId)}` : '/imports/preview'
  return api.post<ImportPreview>(path, form)
}

export function useCreateImport() {
  return useMutation({
    mutationFn: (input: CreateImportInput) => {
      const form = new FormData()
      // Los campos de texto antes del archivo no son obligatorios para multer, pero ayudan a validar antes.
      form.append('source', input.source)
      form.append('templateId', input.templateId)
      if (input.periodId) form.append('periodId', input.periodId)
      if (input.periodKey) form.append('periodKey', input.periodKey)
      form.append(UPLOAD_FIELD, input.file)
      return api.post<CreateImportResult>('/imports', form)
    },
  })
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

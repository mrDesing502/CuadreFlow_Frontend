import { useEffect, useRef, useState } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useMe } from '@/features/auth/hooks'
import { canEdit } from '@/features/auth/permissions'
import { useDeleteTemplate, useTemplates } from '@/features/imports/api'
import { ColumnMappingForm } from '@/features/imports/components/ColumnMappingForm'
import { reviewErrorMessage } from '@/features/review/errors'
import type { ApiError } from '@/lib/api'
import type { ImportSource, Template } from '@/lib/api-types'
import { templateErrorMessage } from '../errors'
import { Empty } from './Empty'

const SOURCE_LABELS: Record<ImportSource, string> = { bank: 'Banco', sales: 'Ventas' }
const FILE_TYPE_LABELS: Record<string, string> = { csv: 'CSV', xlsx: 'Excel (xlsx)' }

function EditPanel({
  template,
  onSaved,
  onCancel,
  onStale,
}: {
  template: Template
  onSaved: (t: Template) => void
  onCancel: () => void
  onStale: (err: ApiError) => void
}) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => ref.current?.focus(), [])
  return (
    <div role="group" aria-labelledby={`edit-${template.id}`} className="grid gap-3 rounded-lg border bg-muted/40 p-3">
      <h3 id={`edit-${template.id}`} ref={ref} tabIndex={-1} className="font-medium outline-none">
        Editar plantilla «{template.name}»
      </h3>
      <ColumnMappingForm
        template={template}
        source={template.source}
        fileType={template.fileType}
        headers={[]}
        sampleRows={[]}
        onSaved={onSaved}
        onCancel={onCancel}
        onStale={onStale}
      />
    </div>
  )
}

function DeleteConfirm({
  template,
  onDone,
  onCancel,
}: {
  template: Template
  onDone: () => void
  onCancel: () => void
}) {
  const del = useDeleteTemplate()
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => ref.current?.focus(), [])
  return (
    <div role="group" aria-labelledby={`del-${template.id}`} className="grid gap-3 rounded-lg border bg-muted/40 p-3">
      <h3 id={`del-${template.id}`} ref={ref} tabIndex={-1} className="font-medium outline-none">
        ¿Borrar la plantilla «{template.name}»?
      </h3>
      <p className="text-sm text-muted-foreground">
        Las importaciones ya hechas no se ven afectadas. Para próximas cargas tendrás que crear otra plantilla.
      </p>
      {del.isError && (
        <Alert variant="destructive">
          <AlertDescription>{templateErrorMessage(del.error)}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row">
        <Button
          variant="destructive"
          disabled={del.isPending}
          onClick={() => del.mutate({ id: template.id }, { onSuccess: onDone })}
        >
          {del.isPending ? 'Borrando…' : 'Confirmar borrado'}
        </Button>
        <Button variant="outline" onClick={onCancel} disabled={del.isPending}>
          Cancelar
        </Button>
      </div>
    </div>
  )
}

export function TemplatesCard() {
  const templates = useTemplates()
  const me = useMe()
  const mayEdit = canEdit(me.data?.role)
  const items = templates.data ?? []
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [cardError, setCardError] = useState<string | null>(null)
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const refocus = useRef<string | null>(null)

  useEffect(() => {
    if (refocus.current && editingId === null && deletingId === null) {
      buttons.current.get(refocus.current)?.focus()
      refocus.current = null
    }
  }, [editingId, deletingId])

  const setBtn = (key: string) => (el: HTMLButtonElement | null) => {
    if (el) buttons.current.set(key, el)
    else buttons.current.delete(key)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Plantillas de columnas</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        {notice && (
          <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
            {notice}
          </p>
        )}
        {cardError && (
          <Alert variant="destructive">
            <AlertTitle>No se pudo guardar la plantilla</AlertTitle>
            <AlertDescription>{cardError}</AlertDescription>
          </Alert>
        )}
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
            {items.map((t) => {
              const isSystem = t.scope === 'system'
              const actions = mayEdit && t.scope === 'business'
              return (
                <li key={t.id} className="grid gap-3 rounded-lg border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 break-words font-medium">{t.name}</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary">{SOURCE_LABELS[t.source]}</Badge>
                      {t.fileType && <Badge variant="outline">{FILE_TYPE_LABELS[t.fileType] ?? t.fileType}</Badge>}
                      {isSystem && <Badge>Sistema</Badge>}
                    </div>
                  </div>
                  {actions && editingId !== t.id && deletingId !== t.id && (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        ref={setBtn(`edit-${t.id}`)}
                        variant="outline"
                        size="sm"
                        aria-label={`Editar ${t.name}`}
                        onClick={() => {
                          setNotice(null)
                          setCardError(null)
                          setDeletingId(null)
                          setEditingId(t.id)
                        }}
                      >
                        Editar
                      </Button>
                      <Button
                        ref={setBtn(`del-${t.id}`)}
                        variant="outline"
                        size="sm"
                        aria-label={`Borrar ${t.name}`}
                        onClick={() => {
                          setNotice(null)
                          setCardError(null)
                          setEditingId(null)
                          setDeletingId(t.id)
                        }}
                      >
                        Borrar
                      </Button>
                    </div>
                  )}
                  {actions && editingId === t.id && (
                    <EditPanel
                      key={`${t.id}-${t.version}`}
                      template={t}
                      onCancel={() => {
                        refocus.current = `edit-${t.id}`
                        setEditingId(null)
                      }}
                      onSaved={() => {
                        setNotice(`Plantilla «${t.name}» actualizada.`)
                        refocus.current = `edit-${t.id}`
                        setEditingId(null)
                      }}
                      onStale={(err) => {
                        setCardError(templateErrorMessage(err))
                        refocus.current = `edit-${t.id}`
                        setEditingId(null)
                      }}
                    />
                  )}
                  {actions && deletingId === t.id && (
                    <DeleteConfirm
                      template={t}
                      onCancel={() => {
                        refocus.current = `del-${t.id}`
                        setDeletingId(null)
                      }}
                      onDone={() => {
                        setNotice(`Plantilla «${t.name}» eliminada.`)
                        setDeletingId(null)
                      }}
                    />
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

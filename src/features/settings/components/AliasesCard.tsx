import { useEffect, useRef, useState } from 'react'
import { CircleCheck, CircleMinus, Link2 } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/EmptyState'
import { StatusBadge } from '@/components/StatusBadge'
import { StatusNote } from '@/components/StatusNote'
import { IMPORT_STATUS } from '@/components/status'
import { useMe } from '@/features/auth/hooks'
import { canEdit } from '@/features/auth/permissions'
import type { Alias } from '@/lib/api-types'
import { useAliases, useDeleteAlias } from '../api'
import { aliasErrorMessage } from '../errors'
import { AliasForm } from './AliasForm'

function AliasRow({ alias, editable, onDeleted }: { alias: Alias; editable: boolean; onDeleted: () => void }) {
  const del = useDeleteAlias()
  const [confirming, setConfirming] = useState(false)
  const deleteBtn = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (confirming) heading.current?.focus()
  }, [confirming])
  const name = `${alias.bankRef} ↔ ${alias.salesRef}`

  return (
    <li className="grid gap-2 rounded-xl border p-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 break-words font-medium [overflow-wrap:anywhere]">{name}</span>
        {alias.usable ? (
          <StatusBadge tone="success" icon={CircleCheck}>
            En uso
          </StatusBadge>
        ) : (
          <StatusBadge tone="neutral" icon={CircleMinus}>
            Sin usar
          </StatusBadge>
        )}
      </div>
      <p className="text-muted-foreground tabular-nums">
        <span>{alias.source === 'learned' ? 'Aprendida' : 'Agregada a mano'}</span> · {alias.hits}{' '}
        {alias.hits === 1 ? 'acierto' : 'aciertos'} · {alias.rejects} {alias.rejects === 1 ? 'rechazo' : 'rechazos'}
      </p>
      {!alias.usable && (
        <p className="max-w-[70ch] text-muted-foreground">
          Aún no se usa: se activa cuando tiene al menos 1 acierto y más del doble de aciertos que de rechazos.
        </p>
      )}
      {del.isError && (
        <Alert variant="destructive">
          <AlertDescription>{aliasErrorMessage(del.error)}</AlertDescription>
        </Alert>
      )}
      {editable && !confirming && (
        <div>
          <Button
            ref={deleteBtn}
            variant="outline"
            size="sm"
            aria-label={`Eliminar equivalencia ${name}`}
            onClick={() => setConfirming(true)}
          >
            Eliminar
          </Button>
        </div>
      )}
      {editable && confirming && (
        <div role="group" aria-label={`Confirmar eliminación de ${name}`} className="grid gap-2 rounded-lg bg-muted p-3">
          <p ref={heading} tabIndex={-1} className="font-medium outline-none">
            ¿Eliminar esta equivalencia?
          </p>
          <p className="max-w-[70ch] text-muted-foreground">
            Dejará de usarse en las próximas conciliaciones. Los cruces ya hechos no cambian.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="destructive"
              size="sm"
              disabled={del.isPending}
              onClick={() => del.mutate({ id: alias.id }, { onSuccess: onDeleted })}
            >
              {del.isPending ? 'Eliminando…' : 'Confirmar eliminación'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={del.isPending}
              onClick={() => {
                setConfirming(false)
                requestAnimationFrame(() => deleteBtn.current?.focus())
              }}
            >
              Cancelar
            </Button>
          </div>
        </div>
      )}
    </li>
  )
}

export function AliasesCard() {
  const me = useMe()
  const editable = canEdit(me.data?.role)
  const [input, setInput] = useState('')
  const [q, setQ] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const t = setTimeout(() => setQ(input.trim()), 300)
    return () => clearTimeout(t)
  }, [input])

  const aliases = useAliases(q)
  const items = aliases.data?.pages.flatMap((p) => p.items) ?? []

  return (
    <Card>
      <CardHeader>
        <CardTitle>Textos equivalentes</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <p className="max-w-[70ch] text-sm text-muted-foreground">
          A veces el banco y tus ventas nombran lo mismo de forma distinta: «VISANET COMERCIO» en el banco y «Tarjeta crédito» en ventas
          son lo mismo. Con una equivalencia, CuadreFlow las junta al buscar cruces. Se aprenden solas al confirmar cruces o las agregas a
          mano.
        </p>
        {editable && <AliasForm />}
        <div className="grid gap-1.5">
          <Label htmlFor="alias-search">Buscar equivalencia</Label>
          <Input
            id="alias-search"
            ref={searchRef}
            type="search"
            maxLength={120}
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
        </div>
        {aliases.isPending ? (
          <Skeleton className="h-32 w-full" aria-label="Cargando equivalencias" />
        ) : aliases.isError ? (
          <StatusNote
            style={IMPORT_STATUS.failed}
            title="No se pudieron cargar las equivalencias"
            action={
              <Button type="button" variant="outline" onClick={() => void aliases.refetch()}>
                Reintentar
              </Button>
            }
          >
            {aliasErrorMessage(aliases.error)}
          </StatusNote>
        ) : items.length === 0 ? (
          q ? (
            <EmptyState
              icon={Link2}
              title="Sin resultados para tu búsqueda."
              action={
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setInput('')
                    searchRef.current?.focus()
                  }}
                >
                  Borrar búsqueda
                </Button>
              }
            />
          ) : (
            <EmptyState icon={Link2} title="Aún no hay equivalencias.">
              Aparecerán al confirmar cruces{editable ? ' o cuando las agregues a mano' : ''}.
            </EmptyState>
          )
        ) : (
          <>
            <ul className="grid gap-2" aria-label="Lista de equivalencias">
              {items.map((a) => (
                <AliasRow key={a.id} alias={a} editable={editable} onDeleted={() => searchRef.current?.focus()} />
              ))}
            </ul>
            {aliases.hasNextPage && (
              <div>
                <Button variant="outline" disabled={aliases.isFetchingNextPage} onClick={() => void aliases.fetchNextPage()}>
                  {aliases.isFetchingNextPage ? 'Cargando…' : 'Cargar más'}
                </Button>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}

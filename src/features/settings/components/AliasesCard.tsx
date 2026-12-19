import { useEffect, useRef, useState } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useMe } from '@/features/auth/hooks'
import { canEdit } from '@/features/auth/permissions'
import type { Alias } from '@/lib/api-types'
import { useAliases, useDeleteAlias } from '../api'
import { aliasErrorMessage } from '../errors'
import { AliasForm } from './AliasForm'
import { Empty } from './Empty'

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
    <li className="grid gap-2 rounded-lg border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 break-words font-medium [overflow-wrap:anywhere]">{name}</span>
        <Badge variant="outline">{alias.source === 'learned' ? 'Aprendido' : 'Manual'}</Badge>
        <Badge variant={alias.usable ? 'secondary' : 'outline'}>{alias.usable ? 'En uso' : 'Sin usar'}</Badge>
      </div>
      <p className="text-muted-foreground">
        {alias.hits} {alias.hits === 1 ? 'acierto' : 'aciertos'} · {alias.rejects}{' '}
        {alias.rejects === 1 ? 'rechazo' : 'rechazos'}
      </p>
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
            aria-label={`Eliminar alias ${name}`}
            onClick={() => setConfirming(true)}
          >
            Eliminar
          </Button>
        </div>
      )}
      {editable && confirming && (
        <div role="group" aria-label={`Confirmar eliminación de ${name}`} className="grid gap-2 rounded-lg bg-muted/40 p-3">
          <p ref={heading} tabIndex={-1} className="font-medium outline-none">
            ¿Eliminar este alias?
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
        <CardTitle>Alias</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <p className="text-sm text-muted-foreground">
          Un alias relaciona un texto del banco con un texto de ventas. Se aprenden al confirmar emparejamientos o se crean a mano.
        </p>
        {editable && <AliasForm />}
        <div className="grid gap-1.5">
          <Label htmlFor="alias-search">Buscar alias</Label>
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
          <Skeleton className="h-24 w-full" aria-label="Cargando alias" />
        ) : aliases.isError ? (
          <Alert variant="destructive">
            <AlertTitle>No se pudieron cargar los alias</AlertTitle>
            <AlertDescription>{aliasErrorMessage(aliases.error)}</AlertDescription>
          </Alert>
        ) : items.length === 0 ? (
          <Empty title={q ? 'Sin resultados para tu búsqueda.' : 'Aún no hay alias.'} />
        ) : (
          <>
            <ul className="grid gap-2" aria-label="Lista de alias">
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

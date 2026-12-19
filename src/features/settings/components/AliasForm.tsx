import { useId, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ApiError } from '@/lib/api'
import { useCreateAlias } from '../api'
import { aliasErrorMessage } from '../errors'

const ref = (label: string) =>
  z.string().trim().min(1, `${label} es obligatorio.`).max(120, 'Máximo 120 caracteres.')
const schema = z.object({ bankRef: ref('El texto del banco'), salesRef: ref('El texto de ventas') })
type Values = z.infer<typeof schema>

export function AliasForm() {
  const id = useId()
  const create = useCreateAlias()
  const [done, setDone] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { bankRef: '', salesRef: '' } })

  const onSubmit = (v: Values) => {
    setDone(false)
    setFormError(null)
    create.mutate(v, {
      onSuccess: () => {
        reset()
        setDone(true)
      },
      onError: (e) => {
        let placed = false
        if (e instanceof ApiError && e.code === 'VALIDATION_ERROR') {
          for (const d of e.details) {
            const key = d.path?.split('.').pop()
            if (key === 'bankRef' || key === 'salesRef') {
              setError(key, { message: d.message })
              placed = true
            }
          }
        }
        if (!placed) setFormError(aliasErrorMessage(e))
      },
    })
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-3 rounded-lg border p-3" aria-label="Crear alias">
      <p className="text-sm font-medium">Crear alias</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {(['bankRef', 'salesRef'] as const).map((k) => (
          <div key={k} className="grid gap-1.5">
            <Label htmlFor={`${id}-${k}`}>{k === 'bankRef' ? 'Texto del banco' : 'Texto de ventas'}</Label>
            <Input
              id={`${id}-${k}`}
              maxLength={200}
              aria-invalid={!!errors[k]}
              aria-describedby={errors[k] ? `${id}-${k}-err` : undefined}
              {...register(k)}
            />
            {errors[k] && (
              <p id={`${id}-${k}-err`} className="text-sm text-destructive">
                {errors[k]?.message}
              </p>
            )}
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        El servidor normaliza el texto (quita números y ruido), por lo que el alias creado puede verse distinto de lo que escribiste.
      </p>
      {formError && (
        <Alert variant="destructive">
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      )}
      <div role="status" className="text-sm text-muted-foreground">
        {done ? 'Alias creado.' : ''}
      </div>
      <div>
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? 'Creando…' : 'Crear alias'}
        </Button>
      </div>
    </form>
  )
}

import { useId, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { CircleAlert, CircleCheck } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { TONE_ICON, TONE_TEXT } from '@/components/tone-classes'
import { ApiError } from '@/lib/api'
import { useCreateAlias } from '../api'
import { aliasErrorMessage } from '../errors'

const ref = (label: string) =>
  z.string().trim().min(1, `${label} es obligatorio.`).max(120, 'Máximo 120 caracteres.')
const schema = z.object({ bankRef: ref('El texto del banco'), salesRef: ref('El texto de ventas') })
type Values = z.infer<typeof schema>

const FIELDS = {
  bankRef: { label: 'Texto del banco', hint: 'Como aparece en el estado de cuenta, por ejemplo VISANET COMERCIO.' },
  salesRef: { label: 'Texto de ventas', hint: 'Como aparece en tus ventas, por ejemplo Tarjeta crédito.' },
} as const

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
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 rounded-xl border p-4" aria-label="Agregar equivalencia">
      <p className="font-semibold">Agregar equivalencia</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {(['bankRef', 'salesRef'] as const).map((k) => (
          <div key={k} className="grid content-start gap-1.5">
            <Label htmlFor={`${id}-${k}`}>{FIELDS[k].label}</Label>
            <Input
              id={`${id}-${k}`}
              maxLength={200}
              aria-invalid={!!errors[k]}
              aria-describedby={`${id}-${k}-hint${errors[k] ? ` ${id}-${k}-err` : ''}`}
              {...register(k)}
            />
            <p id={`${id}-${k}-hint`} className="text-sm text-muted-foreground">
              {FIELDS[k].hint}
            </p>
            {errors[k] && (
              <p id={`${id}-${k}-err`} className="flex items-start gap-1.5 text-sm text-destructive">
                <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                <span>{errors[k]?.message}</span>
              </p>
            )}
          </div>
        ))}
      </div>
      <p className="max-w-[70ch] text-sm text-muted-foreground">
        Quitamos números y palabras de relleno, así que la equivalencia guardada puede verse distinta de lo que escribiste.
      </p>
      {formError && (
        <Alert variant="destructive">
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="outline" disabled={create.isPending}>
          {create.isPending ? 'Agregando…' : 'Agregar equivalencia'}
        </Button>
        <div role="status" className={`text-sm font-medium ${TONE_TEXT.success}`}>
          {done && (
            <span className="flex items-center gap-1.5">
              <CircleCheck aria-hidden="true" className={`size-5 ${TONE_ICON.success}`} />
              Equivalencia agregada.
            </span>
          )}
        </div>
      </div>
    </form>
  )
}

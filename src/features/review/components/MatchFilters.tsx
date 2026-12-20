import { useState } from 'react'
import { z } from 'zod'
import type { MatchPass, MatchStatus } from '@/lib/api-types'
import type { MatchFilters as Filters } from '../api'
import { PASSES, PASS_LABELS, STATUS_LABELS, score } from './match-filters'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'

const scoreForm = z
  .object({ min: z.string(), max: z.string() })
  .transform((v, ctx) => {
    const out: { minScore?: number; maxScore?: number } = {}
    for (const [key, raw, label] of [
      ['minScore', v.min, 'mínima'],
      ['maxScore', v.max, 'máxima'],
    ] as const) {
      if (raw.trim() === '') continue
      const r = score.safeParse(raw)
      if (!r.success) {
        ctx.addIssue({ code: 'custom', message: `La coincidencia ${label} debe ser un número entero entre 0 y 100.` })
        return z.NEVER
      }
      out[key] = r.data
    }
    if (out.minScore !== undefined && out.maxScore !== undefined && out.minScore > out.maxScore) {
      ctx.addIssue({ code: 'custom', message: 'La coincidencia mínima no puede ser mayor que la máxima.' })
      return z.NEVER
    }
    return out
  })

interface Props {
  filters: Filters
  onChange: (next: Filters) => void
}

export function MatchFilters({ filters, onChange }: Props) {
  const [min, setMin] = useState(filters.minScore?.toString() ?? '')
  const [max, setMax] = useState(filters.maxScore?.toString() ?? '')
  const [error, setError] = useState<string | null>(null)
  // Si los filtros cambian desde fuera (URL, «Quitar filtros»), los campos locales los siguen.
  const [seen, setSeen] = useState({ min: filters.minScore, max: filters.maxScore })
  if (seen.min !== filters.minScore || seen.max !== filters.maxScore) {
    setSeen({ min: filters.minScore, max: filters.maxScore })
    setMin(filters.minScore?.toString() ?? '')
    setMax(filters.maxScore?.toString() ?? '')
    setError(null)
  }
  const hasScore = filters.minScore !== undefined || filters.maxScore !== undefined

  const patch = (changes: Partial<Filters>) => {
    const next = { ...filters, ...changes }
    for (const k of Object.keys(next) as (keyof Filters)[]) if (next[k] === undefined) delete next[k]
    onChange(next)
  }

  const applyScore = (e: { preventDefault: () => void }) => {
    e.preventDefault()
    const r = scoreForm.safeParse({ min, max })
    if (!r.success) {
      setError(r.error.issues[0]?.message ?? 'Coincidencia no válida.')
      return
    }
    setError(null)
    patch({ minScore: r.data.minScore, maxScore: r.data.maxScore })
  }

  const clear = () => {
    setMin('')
    setMax('')
    setError(null)
    onChange({})
  }

  return (
    <form onSubmit={applyScore} aria-label="Filtros de cruces" className="grid gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end lg:grid-cols-[repeat(3,minmax(0,14rem))_auto] lg:justify-start">
        <div className="grid gap-1">
          <Label htmlFor="f-status">Estado</Label>
          <NativeSelect
            id="f-status"
            className="w-full"
            value={filters.status ?? ''}
            onChange={(e) => patch({ status: (e.target.value || undefined) as MatchStatus | undefined })}
          >
            <option value="">Todos</option>
            {(Object.keys(STATUS_LABELS) as MatchStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1">
          <Label htmlFor="f-pass">Cómo se encontró</Label>
          <NativeSelect
            id="f-pass"
            className="w-full"
            value={filters.pass ?? ''}
            onChange={(e) => patch({ pass: (e.target.value || undefined) as MatchPass | undefined })}
          >
            <option value="">Todos</option>
            {PASSES.map((p) => (
              <option key={p} value={p}>
                {PASS_LABELS[p]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1">
          <Label htmlFor="f-sort">Orden</Label>
          <NativeSelect
            id="f-sort"
            className="w-full"
            value={filters.sort ?? ''}
            onChange={(e) => patch({ sort: (e.target.value || undefined) as Filters['sort'] })}
          >
            <option value="">Predeterminado</option>
            <option value="score">Coincidencia de menor a mayor</option>
            <option value="-score">Coincidencia de mayor a menor</option>
          </NativeSelect>
        </div>
        <Button type="button" variant="ghost" onClick={clear} className="w-full sm:w-auto">
          Limpiar filtros
        </Button>
      </div>
      <details open={hasScore} className="rounded-lg border px-3 py-2">
        <summary className="min-h-11 cursor-pointer content-center text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring">
          Más filtros
        </summary>
        <div className="mt-3 grid gap-3">
          <p className="text-sm text-muted-foreground">
            Coincidencia va de 0 a 100; 100 significa que coinciden del todo.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[repeat(2,minmax(0,10rem))_auto] sm:items-end">
            <div className="grid gap-1">
              <Label htmlFor="f-min">Coincidencia mínima</Label>
              <Input id="f-min" inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value)} onBlur={applyScore} aria-invalid={Boolean(error)} />
            </div>
            <div className="grid gap-1">
              <Label htmlFor="f-max">Coincidencia máxima</Label>
              <Input id="f-max" inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value)} onBlur={applyScore} aria-invalid={Boolean(error)} />
            </div>
            <Button type="submit" variant="secondary" className="w-full sm:w-auto">
              Aplicar coincidencia
            </Button>
          </div>
        </div>
      </details>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  )
}

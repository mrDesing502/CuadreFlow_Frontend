import { useState } from 'react'
import { z } from 'zod'
import type { MatchPass, MatchStatus } from '@/lib/api-types'
import type { MatchFilters as Filters } from '../api'
import { PASSES, PASS_LABELS, STATUS_LABELS, score } from './match-filters'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const scoreForm = z
  .object({ min: z.string(), max: z.string() })
  .transform((v, ctx) => {
    const out: { minScore?: number; maxScore?: number } = {}
    for (const [key, raw, label] of [
      ['minScore', v.min, 'mínimo'],
      ['maxScore', v.max, 'máximo'],
    ] as const) {
      if (raw.trim() === '') continue
      const r = score.safeParse(raw)
      if (!r.success) {
        ctx.addIssue({ code: 'custom', message: `El score ${label} debe ser un entero entre 0 y 100.` })
        return z.NEVER
      }
      out[key] = r.data
    }
    if (out.minScore !== undefined && out.maxScore !== undefined && out.minScore > out.maxScore) {
      ctx.addIssue({ code: 'custom', message: 'El score mínimo no puede superar al máximo.' })
      return z.NEVER
    }
    return out
  })

const selectClass =
  'h-8 rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50'

interface Props {
  filters: Filters
  onChange: (next: Filters) => void
}

export function MatchFilters({ filters, onChange }: Props) {
  const [min, setMin] = useState(filters.minScore?.toString() ?? '')
  const [max, setMax] = useState(filters.maxScore?.toString() ?? '')
  const [error, setError] = useState<string | null>(null)

  const patch = (changes: Partial<Filters>) => {
    const next = { ...filters, ...changes }
    for (const k of Object.keys(next) as (keyof Filters)[]) if (next[k] === undefined) delete next[k]
    onChange(next)
  }

  const applyScore = (e: { preventDefault: () => void }) => {
    e.preventDefault()
    const r = scoreForm.safeParse({ min, max })
    if (!r.success) {
      setError(r.error.issues[0]?.message ?? 'Score inválido.')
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
    <form onSubmit={applyScore} aria-label="Filtros de conciliaciones" className="flex flex-wrap items-end gap-3">
      <div className="grid gap-1">
        <Label htmlFor="f-status">Estado</Label>
        <select
          id="f-status"
          className={selectClass}
          value={filters.status ?? ''}
          onChange={(e) => patch({ status: (e.target.value || undefined) as MatchStatus | undefined })}
        >
          <option value="">Todos</option>
          {(Object.keys(STATUS_LABELS) as MatchStatus[]).map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-1">
        <Label htmlFor="f-pass">Pase</Label>
        <select
          id="f-pass"
          className={selectClass}
          value={filters.pass ?? ''}
          onChange={(e) => patch({ pass: (e.target.value || undefined) as MatchPass | undefined })}
        >
          <option value="">Todos</option>
          {PASSES.map((p) => (
            <option key={p} value={p}>
              {PASS_LABELS[p]}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-1">
        <Label htmlFor="f-min">Score mínimo</Label>
        <Input id="f-min" inputMode="numeric" className="w-24" value={min} onChange={(e) => setMin(e.target.value)} onBlur={applyScore} aria-invalid={Boolean(error)} />
      </div>
      <div className="grid gap-1">
        <Label htmlFor="f-max">Score máximo</Label>
        <Input id="f-max" inputMode="numeric" className="w-24" value={max} onChange={(e) => setMax(e.target.value)} onBlur={applyScore} aria-invalid={Boolean(error)} />
      </div>
      <div className="grid gap-1">
        <Label htmlFor="f-sort">Orden</Label>
        <select
          id="f-sort"
          className={selectClass}
          value={filters.sort ?? ''}
          onChange={(e) => patch({ sort: (e.target.value || undefined) as Filters['sort'] })}
        >
          <option value="">Predeterminado</option>
          <option value="score">Score ascendente</option>
          <option value="-score">Score descendente</option>
        </select>
      </div>
      <Button type="submit" variant="secondary" size="sm">
        Aplicar score
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={clear}>
        Limpiar
      </Button>
      {error && (
        <p role="alert" className="w-full text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  )
}

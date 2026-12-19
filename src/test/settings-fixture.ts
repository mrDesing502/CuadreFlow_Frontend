import type { BusinessSettings, ProcessorSettings } from '@/lib/api-types'

const processor = (code: string, aliases: string[], mode: 'daily_batch' | 'per_transaction', daysMax: number): ProcessorSettings => ({
  code,
  aliases,
  settlement: { mode, daysMin: 1, daysMax },
  fees: [
    { cardType: 'debit', installments: 1, pct: 0, fixedCents: 0 },
    { cardType: 'credit', installments: 1, pct: 0, fixedCents: 0 },
  ],
  defaultFee: { pct: 0, fixedCents: 0 },
  vatOnFee: { enabled: true, rate: 0.12 },
  withholdings: [],
  rounding: 'per_transaction',
})

/** Igual a DEFAULT_ENGINE_SETTINGS del backend (src/engine/settings.ts). Devuelve una copia nueva. */
export function makeBusinessSettings(over: Partial<BusinessSettings> = {}): BusinessSettings {
  return {
    matching: {
      weights: { amount: 45, date: 20, reference: 25, commission: 10 },
      thresholds: { auto: 85, suggested: 60, ambiguityGap: 3 },
      tolerance: { absCents: 100, pct: 0.002, capCents: 2500, perItemCents: 1 },
      window: { lagMin: -1, lagMaxDays: 3, fuzzyExtraDays: 7, strongNumDays: 31, strongNumMinDigits: 6, holidays: [] },
      fuzzy: {
        commonTokenRatio: 0.05,
        commonTokenMinCount: 20,
        rareTokenMaxDf: 50,
        minTextSimilarity: 0.85,
        affinity: 0.8,
        contradiction: 0.6,
        genericTokens: ['POR', 'RECIBIDA', 'RECIBIDO', 'CREDITO', 'DEBITO', 'LIQ', 'LIQUIDACION', 'LOTE'],
      },
      subsetSum: {
        maxItems: 5,
        maxCandidates: 40,
        daysBefore: 3,
        daysAfter: 1,
        nodeBudget: 50_000,
        globalNodeBudget: 20_000_000,
        wallClockMs: 8000,
      },
      cashRuns: { enabled: true, maxGap: 1 },
      severity: { mediumFromCents: 50_000, highFromCents: 500_000, criticalFromCents: 2_500_000 },
      nonBankChannels: [],
      commissions: {
        processors: [
          processor('VISANET', ['VISANET', 'VISA NET', 'VNET'], 'daily_batch', 3),
          processor('BAC', ['BAC', 'CREDOMATIC', 'BAC CREDOMATIC'], 'per_transaction', 2),
          processor('NEONET', ['NEONET', 'NEO NET'], 'daily_batch', 2),
        ],
        feeInferenceRange: { minPct: 0.01, maxPct: 0.08 },
      },
    },
    retention: { months: 24 },
    version: 1,
    ...over,
  }
}

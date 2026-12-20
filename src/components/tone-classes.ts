import type { StatusTone } from '@/components/status'

/** Clases por tono (tokens de estado de DESIGN.md); siempre se combinan con icono y texto. */
export const TONE_BOX: Record<StatusTone, string> = {
  success: 'border-success-solid/40 bg-success text-success-foreground',
  warning: 'border-warning-solid/40 bg-warning text-warning-foreground',
  attention: 'border-attention-solid/40 bg-attention text-attention-foreground',
  danger: 'border-danger-solid/40 bg-danger text-danger-foreground',
  info: 'border-info-solid/40 bg-info text-info-foreground',
  neutral: 'border-neutral-solid/40 bg-neutral text-neutral-foreground',
}

export const TONE_ICON: Record<StatusTone, string> = {
  success: 'text-success-solid',
  warning: 'text-warning-solid',
  attention: 'text-attention-solid',
  danger: 'text-danger-solid',
  info: 'text-info-solid',
  neutral: 'text-neutral-solid',
}

export const TONE_TEXT: Record<StatusTone, string> = {
  success: 'text-success-foreground',
  warning: 'text-warning-foreground',
  attention: 'text-attention-foreground',
  danger: 'text-danger-foreground',
  info: 'text-info-foreground',
  neutral: 'text-neutral-foreground',
}

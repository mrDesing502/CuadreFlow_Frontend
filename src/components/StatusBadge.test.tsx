import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { StatusBadge } from './StatusBadge'
import { ALERT_SEVERITY, IMPORT_STATUS, MATCH_STATUS, PERIOD_STATUS } from './status'

describe('StatusBadge', () => {
  it('muestra el texto, oculta el icono a lectores y aplica el tono', () => {
    render(<StatusBadge tone="warning" icon={MATCH_STATUS.suggested.icon}>Por revisar</StatusBadge>)
    const badge = screen.getByText('Por revisar')
    expect(badge).toHaveAttribute('data-tone', 'warning')
    expect(badge.className).toContain('bg-warning')
    expect(badge.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })

  it('mapas de estado según DESIGN.md', () => {
    expect(MATCH_STATUS.auto.tone).toBe('success')
    expect(MATCH_STATUS.confirmed.tone).toBe('success')
    expect(MATCH_STATUS.suggested.tone).toBe('warning')
    expect(MATCH_STATUS.rejected.tone).toBe('neutral')
    expect(ALERT_SEVERITY.critical.tone).toBe('danger')
    expect(ALERT_SEVERITY.high.tone).toBe('attention')
    expect(ALERT_SEVERITY.medium.tone).toBe('warning')
    expect(ALERT_SEVERITY.low.tone).toBe('neutral')
    expect(IMPORT_STATUS.queued.tone).toBe('neutral')
    expect(IMPORT_STATUS.processing.tone).toBe('info')
    expect(IMPORT_STATUS.done.tone).toBe('success')
    expect(IMPORT_STATUS.failed.tone).toBe('danger')
    expect(PERIOD_STATUS.open.tone).toBe('info')
    expect(PERIOD_STATUS.closing.tone).toBe('warning')
    expect(PERIOD_STATUS.purging.tone).toBe('warning')
    expect(PERIOD_STATUS.closed.tone).toBe('neutral')
  })
})

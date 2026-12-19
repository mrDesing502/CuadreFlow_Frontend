import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { SidebarNav } from './SidebarNav'

describe('SidebarNav', () => {
  it('incluye Tablero y solo lo marca activo en la raíz', () => {
    render(
      <MemoryRouter initialEntries={['/cargar']}>
        <SidebarNav />
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: 'Tablero' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: 'Tablero' })).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('link', { name: 'Cargar' })).toHaveAttribute('aria-current', 'page')
  })
})

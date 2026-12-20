import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { SidebarNav } from './SidebarNav'

describe('SidebarNav', () => {
  it('incluye Inicio y solo lo marca activo en la raíz', () => {
    render(
      <MemoryRouter initialEntries={['/cargar']}>
        <SidebarNav />
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: 'Inicio' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: 'Inicio' })).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('link', { name: 'Subir archivos' })).toHaveAttribute('aria-current', 'page')
  })

  it('usa los nombres nuevos y deja una sola opción activa', () => {
    render(
      <MemoryRouter initialEntries={['/pendientes']}>
        <SidebarNav />
      </MemoryRouter>,
    )
    const names = screen.getAllByRole('link').map((l) => l.textContent)
    expect(names).toEqual(['Inicio', 'Subir archivos', 'Revisar cruces', 'Alertas', 'Sin pareja', 'Meses', 'Ajustes'])
    expect(document.querySelectorAll('[aria-current="page"]')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Sin pareja' })).toHaveAttribute('aria-current', 'page')
  })
})

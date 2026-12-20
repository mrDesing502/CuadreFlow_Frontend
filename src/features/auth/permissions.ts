import type { Role } from '@/lib/api-types'

export const ROLE_LABEL: Record<Role, string> = { owner: 'Propietario', reviewer: 'Revisor' }

/** Solo el propietario puede editar ajustes, plantillas, alias y cerrar/reabrir períodos. */
export function canEdit(role: Role | undefined | null): boolean {
  return role === 'owner'
}

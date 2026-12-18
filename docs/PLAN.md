# PLAN — CuadreFlow_Frontend

Objetivo: panel React + TS para subir archivos, mapear columnas, revisar conciliaciones y alertas, y exportar reportes.
Diseño completo: `../CuadreFlow_Backend/docs/superpowers/specs/2026-12-15-cuadreflow-design.md`.

## F0 — Fundaciones
- [x] `git init`, Vite + React + TS estricto, Tailwind + shadcn/ui, alias `@/`
- [x] TanStack Query (cliente API en `src/lib/api.ts`, base URL por `VITE_API_URL`), Zustand, React Router
- [x] Contrato API: `src/lib/api-types.ts` con tipos de endpoints, errores `{code,message,details,requestId}` y roles (owner/reviewer)
- [x] Auth: login/logout/`me` con cookie (`credentials: 'include'`), rutas protegidas y redirección a `/login`
- [x] Layout base: barra lateral (Cargar, Conciliaciones, Alertas, Períodos, Ajustes) y página de inicio vacía
- [x] Vitest + Testing Library con un test en verde; scripts `dev`, `build`, `test`, `lint`
- [x] `CLAUDE.md` del repo

## F5 — Carga y mapeo
- [ ] Subida de banco y ventas, vista previa de las primeras filas, selector de plantilla
- [ ] Mapeo de columnas (React Hook Form + Zod) y guardar como plantilla
- [ ] Polling de `GET /jobs/:id` con estado y errores

## F6 — Tablero y revisión
- [ ] KPIs: % conciliado, monto conciliado, alertas por tipo y severidad
- [ ] Tablas virtualizadas (TanStack Table + Virtual): conciliados, alertas, pendientes; filtros y orden
- [ ] Panel de detalle con breakdown del score; confirmar, rechazar y re-emparejar (estado en Zustand y mutaciones optimistas)

## F7 — Exportación y cierre
- [ ] Botones de export Excel/PDF y UI de cierre de período
- [ ] Pulido visual y README de demo

## Notas / decisiones
- Sin SSE en v1: se usa polling.
- 2026-12-18: repo git propio solo local (GitHub cuando se pida); login agregado a F0 porque el backend es deny-by-default. Backend en `http://localhost:4000/api/v1`, CORS para `http://localhost:5173`.
- Commits sin atribución a Claude.
- 2026-12-18: scaffold con React 19, Vite 8, Tailwind 4 y TS ~6.0 (typescript-eslint no soporta TS 7). ESLint ignora `src/components/ui` (código de shadcn). Contrato de la API extraído del backend; hueco: no hay endpoint de listado de alertas (bloquea la tabla de alertas de F6).
- 2026-12-18: F0 cerrada (typecheck/lint/test/build en verde, 10 tests). Proxy de Vite `/api` → :4000 sin changeOrigin por la cookie `__Host-cf_sid`. Tipos de Template/Import/Transaction/runs parciales (`[key: string]: unknown`): completarlos en F5 leyendo el backend. Campos de MatchListItem y Period verificados contra el backend. Pendiente: revisión visual en navegador, code-splitting (aviso de tamaño de chunk), endpoint de alertas en backend. Sin commit todavía.

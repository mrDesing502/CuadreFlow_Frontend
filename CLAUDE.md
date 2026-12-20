# CuadreFlow Frontend

SPA de conciliación bancaria. Sigue `docs/PLAN.md` (fases y tareas); no lo reescribas sin que se pida.

## Stack
Vite 8, React 19, TypeScript estricto, Tailwind 4, shadcn/ui (base-nova, Base UI), TanStack Query,
React Router 7, React Hook Form + Zod, Zustand, Vitest + Testing Library + MSW.

## Scripts
- `npm run dev` (puerto 5173), `build`, `typecheck`, `lint`, `test` (`--reporter=dot | tail` para salida corta).

## Estructura
- `src/lib/api-types.ts`: contrato de la API (fuente de verdad de tipos; no inventar campos).
- `src/lib/api.ts`: cliente fetch (`api.get/post/...`, `apiDownload`), `ApiError`.
- `src/lib/query-client.ts`: QueryClient (sin retry en 4xx; 401 global limpia sesión).
- `src/features/<area>/`: hooks, páginas y componentes por dominio (`auth` ya existe).
- `src/components/ui`: shadcn (no editar a mano salvo necesidad); `components/layout`: shell.
- `src/app/routes.tsx`: rutas; `src/test/`: setup, servidor MSW, `renderApp`.

## Convenciones
- Diseño: seguir `DESIGN.md` (colores, letra, componentes, textos) y actualizarlo en el mismo PR si algo cambia.
- API: base `VITE_API_URL` (`/api/v1`). Respuestas `{data}` desenvueltas por el cliente.
  Errores `{error:{code,message,details,requestId}}` -> `ApiError`; ramificar por `code`.
- Proxy de Vite `/api` -> `localhost:4000` SIN `changeOrigin`: cookie `__Host-` (secure, strict)
  y validación de Origin exigen same-origin.
- Roles `owner|reviewer`; usar `canEdit(role)` para acciones de propietario (el servidor igual valida).
- Validar formularios con Zod; textos de UI en español; accesible y responsive (390 px+).
- Alertas: listado con cursor y filtros (`GET .../alerts`); pendientes y re-emparejar en `/pendientes` y en el panel de detalle; contadores y severidades en `GET /periods/:id`.
- Tests con MSW (`server.use(...)`); `onUnhandledFrame: 'error'`.
- Commits sin atribución a Claude/Anthropic (sin Co-Authored-By ni "Generated with").

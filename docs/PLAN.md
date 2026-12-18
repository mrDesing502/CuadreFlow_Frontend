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
- [x] F5.1 Contrato y hooks: completar tipos Template/TemplateInput/ImportPreview/Import leyendo el backend; `src/features/imports/api.ts` (useTemplates, useCreateTemplate, usePreviewImport, useCreateImport, useImport, useJob con polling hasta completed/failed); tests MSW
- [x] F5.2 Mapeo de columnas: esquema Zod espejo de `createTemplateBody` + `checkTemplateRules`; `ColumnMappingForm` (RHF) que guarda como plantilla (solo owner); tests
- [x] F5.3 Página Cargar: fuente banco/ventas, archivo, período `YYYY-MM`, vista previa de primeras filas, selector de plantilla (detectada preseleccionada), mapeo si falta plantilla, envío y `JobStatus` con polling y errores; tests
- [x] F5.4 Verificación: typecheck/lint/test/build y revisión visual 390/1512 px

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
- 2026-12-18: F5.1 hecha. Archivo multipart en el campo `file` (multer); `templateId` del preview va en la query, no en el form. `ImportPreview.sampleRows` es `string[][]` (hasta 20 filas, celdas ya en texto), `mappingIssues` es `{path?, message}[]` (= ApiErrorDetail), `detectedTemplateId` es null si se envió templateId. `Job.progress` = `{phase, processed, total}` (null posible). `Template` incluye `scope` (system = solo lectura), `hasFingerprint`; `TemplateInput.headers` opcional calcula la huella de autodetección. Constantes exportadas en api-types (SOURCES, FILE_TYPES, SIGN_MODES, DATE_FORMATS, CURRENCIES, COLUMN_KEYS...). Huecos: no hay PATCH/DELETE de plantillas en hooks (no pedidos); tests de multipart serializan el FormData a mano porque jsdom y fetch de Node no comparten Blob.
- 2026-12-18: F5.2 hecha. `mapping-schema.ts` (mappingSchema, MappingValues, toTemplateInput, COLUMN_LABELS) y `components/ColumnMappingForm.tsx`. Selects nativos estilizados (no Base UI Select) por accesibilidad/testabilidad. Valores del form son strings ('' = sin asignar/autodetectar). toTemplateInput usa el nombre del encabezado si es válido y único; si no (repetido o con caracteres fuera de la regex del backend) envía el índice. Errores VALIDATION_ERROR con `details[].path` conocido se pintan en el campo; el resto como alerta. Rol vía `useMe()` (aviso solo cuando ya cargó). Pendiente F5.3: usar el form en la página Cargar.
- 2026-12-18: F5.3 hecha. `UploadPage.tsx` (estado local, remount por key al «Cargar otro archivo»; mapeo en sección inline, no Dialog: no hay Dialog shadcn), `components/JobStatus.tsx`, `errors.ts` (`importErrorMessage` por code). La plantilla se preselecciona con detectedTemplateId ?? templateId; «Crear plantilla» sale si no hay plantillas o hay mappingIssues. Helper de test `src/test/multipart.ts` (`bridgeFormData`, copia del de api.test). Sin cambios en api.ts ni ColumnMappingForm. Pendiente: tests del flujo crear-plantilla→seleccionar dentro de la página y revisión visual (F5.4).
- 2026-12-18: F5 cerrada; revisión a11y por código aplicada (foco en título de estado/h1/mapeo/select, aria-describedby, sr-only en carga). Pendiente: revisión visual real en navegador con backend levantado y contraste del tema.

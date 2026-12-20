# CuadreFlow Frontend - Panel de conciliación bancaria

Frontend de **CuadreFlow**, un sistema de **conciliación bancaria**. El usuario sube el extracto del banco y el reporte de ventas de un mes, mapea sus columnas, revisa lo que el motor concilió (confirmar o rechazar), consulta los contadores de alertas, exporta a Excel o PDF y cierra el mes. Es una SPA que consume la API del backend.

> **Repositorios del proyecto**
>
> | Repositorio             | Descripción                                                  | Enlace                                              |
> | ----------------------- | ------------------------------------------------------------ | --------------------------------------------------- |
> | **Frontend** (este repo) | SPA React con tablero, carga, revisión, exportación y cierre | https://github.com/mrDesing502/CuadreFlow_Frontend  |
> | **Backend**             | API Express, workers de cola, motor de matching y datos demo | https://github.com/mrDesing502/CuadreFlow_Backend   |

## Tecnologías utilizadas

- **Lenguaje:** TypeScript estricto
- **Framework:** React 19 + Vite 8
- **Estilos y componentes:** Tailwind 4 y shadcn/ui (base-nova, Base UI)
- **Datos:** TanStack Query, TanStack Table y Virtual
- **Rutas:** React Router 7
- **Formularios y validación:** React Hook Form + Zod
- **Estado local:** Zustand
- **Pruebas:** Vitest, Testing Library y MSW

# Cómo montar el proyecto

## Requisitos previos

- [Node.js](https://nodejs.org/) y npm
- [Docker](https://www.docker.com/) (para MongoDB y Redis del backend)
- El repositorio del backend clonado junto a este (`../CuadreFlow_Backend`)

## 1. Instalar el frontend

```bash
git clone https://github.com/mrDesing502/CuadreFlow_Frontend.git
cd CuadreFlow_Frontend
npm install
```

## 2. Variables de entorno

```bash
cp .env.example .env
```

| Variable       | Para qué sirve                          | Notas                                       |
| -------------- | --------------------------------------- | ------------------------------------------- |
| `VITE_API_URL` | Base de la API que usa el cliente fetch | Déjala en `/api/v1` para usar el proxy      |

El backend tiene su propio `.env` (ver su README): ahí van las contraseñas de MongoDB y Redis. No subas ningún `.env` al repositorio.

## 3. Levantar el backend

Desde `../CuadreFlow_Backend`, con su `.env` ya configurado:

```bash
docker compose up -d      # MongoDB y Redis
npm install
npm run dev               # API en http://localhost:4000
npm run dev:worker        # workers de cola (en otra terminal)
```

Sin el worker los archivos nunca se normalizan, ni se concilian ni se exportan.

## 4. Levantar el frontend

```bash
npm run dev               # http://localhost:5173
```

### Por qué se usa el proxy `/api`

Vite reenvía `/api` a `http://localhost:4000` **sin `changeOrigin`** (ver `vite.config.ts`). El navegador siempre habla con `localhost:5173` (mismo origen) porque:

- La sesión viaja en una cookie `__Host-` (`secure`, `sameSite` strict), que solo se acepta si el origen es el mismo.
- El backend valida el encabezado `Origin`; con `changeOrigin` se reescribiría y la validación fallaría.

Por eso `VITE_API_URL` es relativa (`/api/v1`) y no hay que apuntar el navegador directamente al puerto 4000.

# Producción

La imagen (`Dockerfile`) compila la SPA y la sirve con Caddy, que además hace de proxy de `/api/*` hacia el backend: un solo origen y HTTPS automático. El `docker-compose` vive en `CuadreFlow_Backend/deploy` (servicio `web`).

```bash
docker build -t cuadreflow-web .
```

| Variable        | Cuándo     | Descripción                                                              |
| --------------- | ---------- | ------------------------------------------------------------------------ |
| `VITE_API_URL`  | build      | Base de la API (`--build-arg`, por defecto `/api/v1`); se hornea al compilar |
| `SITE_ADDRESS`  | ejecución  | Dominio público (p. ej. `cuadre.ejemplo.com`); con `localhost` usa CA interna |
| `API_UPSTREAM`  | ejecución  | Destino de `/api` (por defecto `api:4000`)                               |

Publica los puertos 80 y 443 y persiste los volúmenes `/data` y `/config` (certificados de Caddy). Configuración en `deploy/Caddyfile`.

# Recorrido de demo

Todos los comandos del backend se ejecutan en `../CuadreFlow_Backend`.

## 1. Crear un usuario owner

```bash
npm run user:create -- --email owner@demo.com --name "Dueño Demo" --role owner
```

Sin `--business`, el usuario se une al negocio que ya exista en la base (solo crea uno nuevo si no hay ninguno); si ya tienes datos, usa un período libre. Pide la contraseña (mínimo 12 caracteres) por stdin; también acepta la variable `CF_NEW_PASSWORD`. Para probar el rol de solo lectura crea otro con `--role reviewer`. Las plantillas de sistema se siembran al arrancar la API (o con `npm run db:seed`).

## 2. Generar los datos demo

```bash
npm run demo:generate -- --seed 42 --sales 2000 --difficulty default --period 2026-11 --out demo-data/demo
```

Genera en `demo-data/demo/` (ignorada por Git): `banco.csv`, `ventas.xlsx` y `ground-truth.json` (este último no se sube). El período de los datos es **2026-11**. Sin `--out` escribe en `demo-data/seed-42-default/`; sin `--sales` genera 50 000 ventas (más lento de cargar).

## 3. Iniciar sesión y cargar los archivos

1. Abre http://localhost:5173 e inicia sesión (campos Correo y Contraseña, botón **Entrar**).
2. Ve a **Subir archivos** (`/cargar`).
3. Fuente **Banco**, período `2026-11`, archivo `banco.csv`. Tras la vista previa elige la **Plantilla** (por ejemplo «Banco genérico CSV — débito/crédito»; si se detecta, viene preseleccionada) o, si ninguna encaja, define el mapeo de columnas y pulsa **Guardar plantilla** (solo owner). Pulsa **Importar** y espera el estado del job.
4. Repite con la fuente **Ventas**, el mismo período y `ventas.xlsx` (plantilla «Ventas genérico XLSX»). Cada carga termina en «Estado: Completado» con el conteo de filas insertadas.

## 4. Conciliar

Con ambas cargas completadas, en **Inicio** (`/`) o **Revisar cruces** (`/conciliaciones`) elige el período y pulsa **Conciliar** (**Volver a conciliar** si ya hay una corrida). Espera «Conciliación terminada.»; el worker debe estar corriendo. Con 400 ventas tarda unos segundos.

## 5. Revisar

- **Inicio** (`/`): elige el período `2026-11`; verás el % conciliado, conteo por estado y alertas por tipo.
- **Revisar cruces** (`/conciliaciones`): tabla con filtros Estado, Pase, Score mínimo, Score máximo y Orden. Pulsa una fila para abrir el detalle (desglose del score y transacciones de banco y ventas). Ahí, **Confirmar** o **Rechazar** (motivo opcional, luego **Confirmar rechazo**); solo el owner.
- **Alertas** (`/alertas`): resumen por tipo y tabla con motivo, severidad y monto; filtros por tipo y severidad (también desde las severidades de Inicio) y «Ver emparejamiento».
- **Sin pareja** (`/pendientes`): movimientos sin emparejar; busca, elige de uno a cinco de banco y de ventas y pulsa **Emparejar**. En el detalle de un match, **Re-emparejar** cambia sus transacciones. Solo el owner; el reviewer ve la lista en solo lectura.
- **Ajustes** (`/ajustes`): cuenta, configuración de la conciliación (tolerancias, umbrales, severidad, comisiones, retención), plantillas y equivalencias (antes «alias»). Los cambios se aplican en la próxima conciliación.

## 6. Exportar

En **Revisar cruces**, usa **Exportar Excel** y **Exportar PDF**; al terminar aparece **Descargar Excel** / **Descargar PDF**. Los archivos caducan en el servidor (`EXPORT_TTL_HOURS`, 1 h por defecto).

## 7. Cerrar y reabrir el período

En **Meses** (`/periodos`), solo owner: **Cerrar mes** y luego **Sí, cerrar el mes**. Con el período cerrado, el detalle de un match ya no ofrece Confirmar/Rechazar y la conciliación queda bloqueada («El período no está abierto.»). Al cerrar, el backend crea el período siguiente con los pendientes arrastrados. Para volver a abrirlo, **Reabrir**, escribe el motivo y pulsa **Reabrir mes**.

# Rutas y roles

| Ruta              | Pantalla         | Owner | Reviewer                    |
| ----------------- | ---------------- | ----- | --------------------------- |
| `/login`          | Iniciar sesión   | Sí    | Sí                          |
| `/`               | Inicio           | Sí    | Sí                          |
| `/cargar`         | Subir archivos   | Sí    | Sí (no guarda plantillas)   |
| `/conciliaciones` | Revisar cruces   | Sí    | Solo lectura y exportar     |
| `/alertas`        | Alertas          | Sí    | Sí                          |
| `/pendientes`     | Sin pareja       | Sí    | Solo lectura                |
| `/periodos`       | Meses            | Sí    | Solo lectura                |
| `/ajustes`        | Ajustes          | Sí    | Solo lectura                |

En `/ajustes` solo el owner puede cambiar la configuración, las equivalencias y las plantillas del negocio; las plantillas de sistema no se editan. El Tablero es el primer enlace de la barra lateral. Las acciones de edición usan `canEdit(role)`; el servidor valida de nuevo.

# Comandos disponibles

| Comando                | Qué hace                                         |
| ---------------------- | ------------------------------------------------ |
| `npm run dev`          | Servidor de desarrollo en el puerto 5173         |
| `npm run build`        | `tsc -b` y compilación de Vite a `dist/`         |
| `npm run preview`      | Sirve la compilación                             |
| `npm run typecheck`    | Revisa los tipos                                 |
| `npm run lint`         | ESLint                                           |
| `npm test`             | Pruebas con Vitest (`-- --reporter=dot` para salida corta) |
| `npm run test:e2e`     | E2E con Playwright (ver abajo)                   |
| `npm run test:watch`   | Pruebas en modo vigilancia                       |

## Pruebas E2E

`npm run test:e2e` levanta su propia API, worker y Vite (puertos 4100, 9564 y 5273) con un MongoDB en memoria y la base 13 de Redis, así que no toca los datos de desarrollo. Requisitos: `../CuadreFlow_Backend` con `npm install` y su `.env`, Redis en Docker y, la primera vez, `npx playwright install chromium`.

# Estructura del proyecto

```
src/
├── app/            # Rutas (routes.tsx)
├── components/     # ui (shadcn) y layout (barra lateral, shell)
├── features/       # auth, imports, review (tablero, conciliaciones, alertas), exports, periods, settings
├── lib/            # api.ts (cliente fetch), api-types.ts (contrato), query-client.ts
└── test/           # Setup, servidor MSW y renderApp
docs/PLAN.md        # Fases y tareas
```

# Limitaciones conocidas

- **Sin re-emparejar:** no hay listado de transacciones pendientes, así que un match solo se confirma o rechaza.
- **Polling en vez de SSE:** el estado de jobs y exportaciones se consulta periódicamente.
- Importes y severidad agregados no están disponibles (el backend no los expone).

# CuadreFlow Frontend - Panel de conciliación bancaria

Frontend de **CuadreFlow**, un sistema de **conciliación bancaria** para negocios que cobran con efectivo, transferencias y tarjeta (POS). El usuario sube el extracto del banco y el reporte de ventas de un mes, revisa los **cruces** que encontró el motor (confirmar, rechazar o cambiar sus movimientos), atiende las **alertas**, empareja a mano lo que quedó **sin pareja**, **exporta** a Excel o PDF y **cierra el mes**. Es una SPA construida con **React 19, TypeScript estricto y Vite**, y consume la API del backend.

> **Repositorios del proyecto**
>
> | Repositorio              | Descripción                                                                        | Enlace                                             |
> | ------------------------ | ---------------------------------------------------------------------------------- | -------------------------------------------------- |
> | **Backend**              | API Express, workers de cola, motor de matching, generador de datos demo y pruebas | https://github.com/mrDesing502/CuadreFlow_Backend  |
> | **Frontend** (este repo) | Aplicación web: carga de archivos, revisión, alertas, exportación y cierre de mes  | https://github.com/mrDesing502/CuadreFlow_Frontend |

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Zod](https://img.shields.io/badge/Zod-3E67B1?style=for-the-badge&logo=zod&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-2EAD33?style=for-the-badge&logo=playwright&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)
![Git](https://img.shields.io/badge/Git-F05032?style=for-the-badge&logo=git&logoColor=white)
![GitHub](https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white)

---

## Tecnologías utilizadas

Este proyecto fue desarrollado utilizando las siguientes tecnologías:

- **Lenguaje principal:** TypeScript 6 en modo estricto (módulos ES)
- **Entorno de ejecución:** Node.js 22 (el mismo que usan el CI y la imagen de Docker)
- **Interfaz:** React 19, Tailwind CSS 4 y shadcn/ui (base-nova, sobre Base UI)
- **Empaquetado:** Vite 8
- **Datos del servidor:** TanStack Query, con TanStack Table y TanStack Virtual para las tablas
- **Rutas:** React Router 7
- **Formularios y validación:** React Hook Form y Zod 4
- **Estado local:** Zustand
- **Pruebas:** Vitest, Testing Library y MSW; extremo a extremo con Playwright
- **Calidad de código:** ESLint (flat config, typescript-eslint)
- **Producción:** imagen de Docker con Caddy (SPA, HTTPS automático y proxy de la API)
- **Integración continua:** GitHub Actions (`.github/workflows/ci.yml`)
- **Control de versiones:** Git y GitHub

---

# Cómo montar el proyecto

## Requisitos previos

Antes de instalar y ejecutar el proyecto, asegúrate de tener:

- [Git](https://git-scm.com/)
- [Node.js](https://nodejs.org/) (versión 22.22.2 o superior de la rama 22)
- [Docker](https://www.docker.com/) (para MongoDB y Redis del backend)
- El [backend de CuadreFlow](https://github.com/mrDesing502/CuadreFlow_Backend) clonado junto a este repositorio (`../CuadreFlow_Backend`)

Puedes comprobar las versiones instaladas con los siguientes comandos:

```bash
git --version
node --version
npm --version
docker --version
```

## 1. Clonar el repositorio

```bash
git clone https://github.com/mrDesing502/CuadreFlow_Frontend.git
```

## 2. Entrar a la carpeta del proyecto

```bash
cd CuadreFlow_Frontend
```

## 3. Instalar las dependencias

```bash
npm ci --ignore-scripts
```

Es el mismo comando que usan el CI y la imagen de Docker: instala las versiones exactas de `package-lock.json` sin ejecutar scripts de las dependencias.

## 4. Configurar las variables de entorno

```bash
cp .env.example .env
```

| Variable       | Para qué sirve                          | Notas                                                                       |
| -------------- | --------------------------------------- | --------------------------------------------------------------------------- |
| `VITE_API_URL` | Base de la API que usa el cliente fetch | Déjala en `/api/v1`. Se fija al compilar; no se lee mientras la app funciona |

> **Importante:** no subas ningún `.env` al repositorio. Las contraseñas de MongoDB y Redis van en el `.env` del backend, nunca aquí.

## 5. Levantar el backend

En `../CuadreFlow_Backend`, con su `.env` ya configurado (ver su README):

```bash
docker compose up -d      # MongoDB y Redis
npm ci --ignore-scripts
npm run dev               # API en http://localhost:4000
npm run dev:worker        # workers de cola (en otra terminal)
```

Sin el worker, los archivos no se procesan, ni se concilian ni se exportan.

## 6. Ejecutar el proyecto

```bash
npm run dev
```

Abre `http://localhost:5173`. Para entrar necesitas un usuario, que se crea desde el backend (ver [Recorrido de demo](#recorrido-de-demo)).

> **Nota:** Vite reenvía `/api` a `http://localhost:4000` **sin `changeOrigin`**. La cookie de sesión `__Host-` y la validación de `Origin` del backend exigen el mismo origen, así que no apuntes el navegador ni `VITE_API_URL` directamente al puerto 4000.

## Publicación

La imagen (`Dockerfile`) compila la SPA y la sirve con Caddy, que también reenvía `/api/*` al backend: un solo dominio y HTTPS automático. El stack completo (servicio `web`, API, worker, MongoDB y Redis) y su guía están en `CuadreFlow_Backend/deploy`.

```bash
docker build -t cuadreflow-web .
```

| Variable       | Cuándo se usa | Descripción                                                                   |
| -------------- | ------------- | ----------------------------------------------------------------------------- |
| `VITE_API_URL` | Al compilar   | Base de la API (`--build-arg`, por defecto `/api/v1`)                         |
| `SITE_ADDRESS` | Al ejecutar   | Dominio público; con `localhost` (por defecto) usa un certificado interno     |
| `API_UPSTREAM` | Al ejecutar   | Destino de `/api` (por defecto `api:4000`)                                    |

Publica los puertos 80 y 443, y conserva los volúmenes `/data` y `/config` (certificados de Caddy).

---

# Estructura del proyecto

```text
CuadreFlow_Frontend/
├── .github/
│   └── workflows/
│       └── ci.yml                # CI: typecheck, lint, tests, build y auditoría
├── deploy/
│   └── Caddyfile                 # HTTPS, cabeceras de seguridad y proxy de /api
├── docs/
│   └── PLAN.md                   # Plan por fases, decisiones y pendientes
├── e2e/                          # Pruebas Playwright
│   └── support/                  # Ayudas y comprobaciones de accesibilidad
├── public/                       # Favicon
├── src/
│   ├── app/                      # routes.tsx: rutas de la aplicación
│   ├── components/               # Piezas comunes (logo, estados, avisos)
│   │   ├── layout/               # Cabecera y menú
│   │   └── ui/                   # Componentes de shadcn/ui
│   ├── features/
│   │   ├── auth/                 # Inicio de sesión, rutas protegidas y permisos
│   │   ├── exports/              # Exportación a Excel y PDF
│   │   ├── imports/              # Subir archivos y mapeo de columnas
│   │   ├── periods/              # Meses: cerrar y reabrir
│   │   ├── review/               # Inicio, Revisar cruces, Alertas y Sin pareja
│   │   └── settings/             # Ajustes, plantillas y equivalencias
│   ├── lib/                      # Cliente de la API, tipos del contrato y QueryClient
│   ├── test/                     # Configuración de pruebas, servidor MSW y renderApp
│   ├── index.css                 # Colores y estilos base
│   └── main.tsx                  # Punto de entrada
├── .env.example                  # Plantilla de variables de entorno
├── DESIGN.md                     # Sistema de diseño: colores, letra, componentes y textos
├── Dockerfile                    # Imagen de producción (Caddy con la SPA)
├── package.json                  # Scripts y dependencias
├── playwright.config.ts
├── vite.config.ts                # Vite, proxy de /api y Vitest
└── README.md                     # Documentación principal del proyecto
```

## Descripción de carpetas importantes

| Carpeta              | Descripción                                                                                                      |
| -------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `src/features/`      | Una carpeta por área, con sus pantallas, componentes, llamadas a la API, mensajes de error y pruebas.            |
| `src/lib/`           | Cliente `fetch` (`api.ts`), contrato de la API (`api-types.ts`, fuente de verdad de los tipos) y `QueryClient`.  |
| `src/components/`    | Componentes compartidos. Los de `ui/` vienen de shadcn/ui.                                                       |
| `src/test/`          | Servidor MSW y utilidades para probar pantallas sin backend.                                                     |
| `e2e/`               | Recorrido completo contra un backend real, revisión visual, teclado y accesibilidad.                             |
| `deploy/`            | Configuración de Caddy para producción.                                                                          |
| `docs/`              | Plan por fases (`PLAN.md`) con lo hecho, lo decidido y lo pendiente.                                             |

---

# Documentación del proyecto

## Descripción general

CuadreFlow Frontend guía a una persona sin conocimientos técnicos por la conciliación de un mes: subir los dos archivos, conciliar, revisar las dudas, exportar y cerrar. La pantalla de inicio muestra el avance del mes y cuál es el siguiente paso. Todos los cálculos los hace el backend; esta aplicación los muestra y envía las decisiones del usuario.

## Objetivo general

Ofrecer una interfaz clara, accesible y adaptable a cualquier pantalla para conciliar los movimientos del banco con las ventas sin hojas de cálculo.

## Objetivos específicos

- Guiar la carga de archivos con pasos, vista previa y errores que explican cómo resolverlos.
- Mostrar por qué se emparejó cada cruce, para decidir con información.
- Priorizar lo que no cuadra con alertas por tipo y gravedad.
- Permitir emparejar a mano y corregir los cruces del motor.
- Explicar las consecuencias antes de cerrar o reabrir un mes.

## Funcionalidades

- **Inicio:** avance del mes, siguiente paso recomendado, monto conciliado y alertas por gravedad.
- **Subir archivos:** CSV o XLSX de banco y de ventas, con vista previa, detección de plantilla y seguimiento de la importación.
- **Revisar cruces:** tabla con filtros, detalle con la explicación de la coincidencia, y acciones para confirmar, rechazar o cambiar los movimientos.
- **Alertas:** lista con motivo, gravedad y monto, filtrable por tipo y gravedad.
- **Sin pareja:** movimientos sueltos de banco y ventas, con búsqueda y emparejamiento manual.
- **Exportación:** Excel y PDF desde «Revisar cruces».
- **Meses:** cerrar un mes, pasar lo pendiente al siguiente y reabrirlo con un motivo.
- **Ajustes:** cuenta, configuración de la conciliación, plantillas y equivalencias.

## Usuarios del sistema

| Rol        | Qué puede hacer en la aplicación                                                                                                                       |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `owner`    | Todo: además de lo del revisor, confirma, rechaza y empareja cruces, cierra y reabre meses, y cambia ajustes, plantillas y equivalencias.               |
| `reviewer` | Sube archivos, lanza la conciliación, exporta y consulta todas las pantallas. No cambia cruces, meses ni ajustes.                                      |

La interfaz oculta las acciones no permitidas con `canEdit(role)`. No hay registro público: los usuarios se crean desde el backend.

## Flujo principal

```mermaid
flowchart LR
  S["Subir archivos<br/>/cargar"] --> C["Conciliar<br/>/ o /conciliaciones"]
  C --> R["Revisar cruces<br/>/conciliaciones"]
  R --> P["Alertas y Sin pareja<br/>/alertas y /pendientes"]
  P --> E["Exportar<br/>/conciliaciones"]
  E --> M["Cerrar mes<br/>/periodos"]
  M -.->|"reabrir con motivo"| R
```

## Rutas

| Ruta              | Pantalla       | `owner` | `reviewer`                           |
| ----------------- | -------------- | ------- | ------------------------------------ |
| `/login`          | Iniciar sesión | Sí      | Sí                                   |
| `/`               | Inicio         | Sí      | Sí                                   |
| `/cargar`         | Subir archivos | Sí      | Sí, sin crear plantillas             |
| `/conciliaciones` | Revisar cruces | Sí      | Consultar, conciliar y exportar      |
| `/alertas`        | Alertas        | Sí      | Sí                                   |
| `/pendientes`     | Sin pareja     | Sí      | Solo lectura                         |
| `/periodos`       | Meses          | Sí      | Solo lectura                         |
| `/ajustes`        | Ajustes        | Sí      | Solo lectura                         |

Cualquier otra ruta lleva a Inicio.

## Recorrido de demo

Los comandos se ejecutan en `../CuadreFlow_Backend`, con la API y el worker en marcha.

1. **Crea un usuario.** Pide una contraseña de 12 caracteres o más. Para probar el rol de solo lectura, crea otro con `--role reviewer`.

```bash
npm run user:create -- --email owner@demo.com --name "Dueño Demo" --role owner
```

2. **Genera los datos demo.** Quedan en `demo-data/demo/`, que Git ignora: `banco.csv`, `ventas.xlsx` y `ground-truth.json` (este último no se sube).

```bash
npm run demo:generate -- --seed 42 --sales 2000 --difficulty default --period 2026-11 --out demo-data/demo
```

3. **Sube los archivos.** Entra en `http://localhost:5173` y ve a **Subir archivos**. Elige **Banco**, el mes `2026-11` y `banco.csv`; revisa la plantilla y pulsa **Importar**. Repite con **Ventas** y `ventas.xlsx`.
4. **Concilia.** En **Inicio** o **Revisar cruces**, pulsa **Conciliar** y espera «Conciliación terminada.».
5. **Revisa los cruces.** En **Revisar cruces**, filtra por estado «Sugerido», abre un cruce y usa **Confirmar**, **Rechazar** o **Cambiar movimientos**.
6. **Atiende lo que no cuadra.** Mira las **Alertas** y, en **Sin pareja**, elige movimientos de banco y de ventas y pulsa **Emparejar**.
7. **Exporta.** En **Revisar cruces**, pulsa **Exportar Excel** o **Exportar PDF** y descarga el archivo; caduca en el servidor (1 hora por defecto).
8. **Cierra el mes.** En **Meses**, pulsa **Cerrar mes** y luego **Sí, cerrar el mes**. Lo que quedó sin pareja pasa al mes siguiente. Con **Reabrir** y un motivo se puede volver a abrir.

## Seguridad

- **Sesión:** viaja en una cookie `HttpOnly` que el código de la página no puede leer; la aplicación no guarda ningún token.
- **Datos en el navegador:** en `sessionStorage` solo se guarda el mes seleccionado, y se pierde al cerrar la pestaña.
- **Permisos:** el servidor exige `owner` para cerrar o reabrir meses y para cambiar ajustes, plantillas y equivalencias. Confirmar, rechazar y emparejar cruces se limita al `owner` solo en la interfaz: la API lo permite a cualquier usuario con sesión.
- **Formularios:** se validan con Zod antes de enviar, y el backend los valida de nuevo.
- **Producción:** Caddy añade HTTPS, CSP, HSTS y otras cabeceras, y limita a 25 MB el tamaño de las peticiones.
- **Secretos:** no hay claves en el repositorio; `.env` está ignorado por Git. Todo lo que empieza por `VITE_` es público.

## Comandos disponibles

| Comando              | Descripción                                                             |
| -------------------- | ----------------------------------------------------------------------- |
| `npm run dev`        | Servidor de desarrollo en el puerto 5173, con el proxy al backend.      |
| `npm run build`      | Revisa los tipos (`tsc -b`) y genera `dist/`.                           |
| `npm run preview`    | Sirve la compilación (sin API: para eso usa `dev` o la imagen).         |
| `npm run typecheck`  | Revisa los tipos.                                                       |
| `npm run lint`       | ESLint.                                                                 |
| `npm test`           | Pruebas unitarias y de componentes con Vitest.                          |
| `npm run test:watch` | Las mismas pruebas en modo vigilancia.                                  |
| `npm run test:e2e`   | Pruebas de extremo a extremo con Playwright.                            |

## Pruebas

```bash
npm test
```

Usan **Vitest**, **Testing Library** y **MSW**, que simula la API: no necesitan el backend. El CI ejecuta `typecheck`, `lint`, `test`, `build` y `npm audit --audit-level=high` en cada Pull Request y push hacia `dev` y `main`.

Las pruebas de extremo a extremo no corren en el CI, porque necesitan el repositorio del backend y Redis:

```bash
npx playwright install chromium   # solo la primera vez
npm run test:e2e
```

Levantan su propia API, worker y Vite (puertos 4100, 9564 y 5273), con MongoDB en memoria y la base 13 de Redis, así que no tocan tus datos de desarrollo. Requieren `../CuadreFlow_Backend` con sus dependencias y su `.env`, y Redis en marcha. Ejecuta la suite completa: unas pruebas dependen de otras.

## Limitaciones conocidas

- El avance de importaciones, conciliaciones y exportaciones se consulta cada pocos segundos; no hay notificaciones en tiempo real.
- El campo «Mes» de «Subir archivos» es el nativo del navegador y se muestra en su idioma.
- No hay modo oscuro.

## Convenciones de código

- TypeScript estricto; los tipos de la API salen de `src/lib/api-types.ts`, sin inventar campos.
- Las llamadas pasan por `src/lib/api.ts`; los errores llegan como `ApiError` y se tratan según su `code`.
- Textos de la interfaz en español y diseño según `DESIGN.md`, que se actualiza en el mismo Pull Request si algo cambia.
- Accesible y adaptable desde 390 px de ancho.

## Convención de commits

Se usa el formato `feat(<ámbito>): <explicación>` para funcionalidades nuevas y `fix(<ámbito>): <explicación>` para correcciones (también `docs` y `chore`), en español y sin atribuciones automáticas:

```text
feat(inicio): avance del mes, siguiente paso y cifras con color
docs(diseno): sistema de diseño y fases del rediseño
chore(version): sube la versión a 0.2.0
```

## Cómo contribuir

Ramas: `main` ← `dev` ← `feat/*`.

1. Crea una nueva rama a partir de `dev` (nunca trabajes directo sobre `dev` ni `main`):

```bash
git switch dev && git pull
git switch -c feat/nueva-funcionalidad
```

2. Realiza tus cambios siguiendo las convenciones y añade o actualiza las pruebas.
3. Verifica que todo pase en verde:

```bash
npm run lint && npm run typecheck && npm test && npm run build
```

4. Guarda y sube tus cambios:

```bash
git add .
git commit -m "feat(<ámbito>): describir nueva funcionalidad"
git push -u origin feat/nueva-funcionalidad
```

5. Abre un Pull Request hacia la rama `dev`. `dev` pasa a `main` también por Pull Request.

## Autor

- **Nombre:** José Guillermo Rodríguez Samcam
- **Proyecto:** CuadreFlow, conciliación bancaria (Frontend)
- **GitHub:** [https://github.com/joguisam-gt](https://github.com/joguisam-gt)

## Licencia

Este es un repositorio **privado**. Todos los derechos reservados: el proyecto no se distribuye bajo ninguna licencia de código abierto y no incluye un archivo `LICENSE`.

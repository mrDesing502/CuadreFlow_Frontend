# DESIGN.md: sistema de diseño de CuadreFlow

Fuente de verdad del diseño de la interfaz. Si el código y este documento no coinciden, se corrige uno de
los dos en el mismo PR. Todo cambio de color, letra o componente se anota en el [registro](#registro-de-decisiones).

**Estado:** base implementada (R1.2: tokens, botones, campos, tarjetas y etiqueta de estado), menú, cabecera y acceso (R2), Inicio (R3), Subir archivos (R4), Revisar cruces, Alertas, Sin pareja y detalle del cruce (R5), y Meses y Ajustes (R6); revisión final R7. Las fases están en `docs/PLAN.md`.

## 1. Para quién y principios

La usan desde emprendimientos hasta empresas, con y sin experiencia en tecnología.

1. **Primero cómo va, luego qué hacer.** Cada pantalla responde a esas dos preguntas sin desplazarse.
2. **Una acción principal por pantalla.** Un solo botón azul relleno; el resto, secundarios.
3. **Palabras de todos los días.** Nada de jerga sin explicar.
4. **El detalle está, pero no estorba.** Lo avanzado va debajo o plegado, nunca se elimina.
5. **El color informa.** Los colores de estado no se usan como adorno.

## 2. Colores

Solo modo claro. En los componentes se usan los tokens, nunca valores hexadecimales sueltos.

### Base y marca

| Token | Valor | Uso |
|---|---|---|
| `--background` | `#F6F8FC` | Fondo de la página |
| `--foreground` | `#0F172A` | Texto principal |
| `--card`, `--popover` | `#FFFFFF` | Tarjetas, paneles y menús |
| `--primary` | `#1D4ED8` | Botón principal, enlaces, selección |
| `--primary-hover` (nuevo) | `#1E40AF` | Botón principal al pasar el cursor |
| `--primary-foreground` | `#FFFFFF` | Texto sobre azul |
| `--accent` | `#EFF4FF` | Fila o elemento al pasar el cursor |
| `--accent-foreground` | `#1E40AF` | Texto sobre `--accent` |
| `--muted`, `--secondary` | `#EEF2F8` | Encabezados de tabla, botón secundario |
| `--muted-foreground` | `#475569` | Texto secundario |
| `--border` | `#DCE3EE` | Separadores y borde de tarjetas |
| `--input` | `#7C8BA1` | Borde de los campos |
| `--ring` | `#1D4ED8` | Foco del teclado |
| `--destructive` | `#B91C1C` | Acciones que borran o rechazan, errores |

### Menú lateral

| Token | Valor | Uso |
|---|---|---|
| `--sidebar` | `#172554` | Fondo |
| `--sidebar-foreground` | `#DBEAFE` | Opciones |
| `--sidebar-primary` | `#1D4ED8` | Fondo de la opción activa |
| `--sidebar-primary-foreground` | `#FFFFFF` | Texto de la opción activa |
| `--sidebar-ring` | `#93C5FD` | Foco y barra izquierda de la opción activa |

El azul activo contrasta poco con el fondo del menú (2.19:1). Por eso la opción activa lleva siempre texto
blanco en negrita y la barra izquierda clara, además del fondo.

### Estados

Cada estado tiene fondo, texto y un tono sólido para barras e iconos.

| Estado | Token | Fondo | Texto | Sólido | Significa |
|---|---|---|---|---|---|
| Correcto | `success` | `#DCFCE7` | `#166534` | `#15803D` | Cuadrado, terminado |
| Por revisar | `warning` | `#FEF3C7` | `#92400E` | `#B45309` | Espera una decisión |
| Atención | `attention` | `#FFEDD5` | `#9A3412` | `#C2410C` | Alerta de gravedad alta |
| Problema | `danger` | `#FEE2E2` | `#991B1B` | `#B91C1C` | Error o alerta crítica |
| Información | `info` | `#DBEAFE` | `#1E40AF` | `#1D4ED8` | En curso, aviso neutro |
| Neutro | `neutral` | `#E8EDF5` | `#334155` | `#475569` | Sin urgencia, cerrado |

**Regla fija:** un estado nunca se comunica solo con color; lleva siempre icono y texto.

### Qué color e icono lleva cada dato

Iconos de `lucide-react`.

| Dato | Valor | Estado | Icono |
|---|---|---|---|
| Emparejamiento | `auto`, `confirmed` | Correcto | `CircleCheck` |
| Emparejamiento | `suggested` | Por revisar | `CircleHelp` |
| Emparejamiento | `rejected` | Neutro | `CircleX` |
| Gravedad | `critical` | Problema | `OctagonAlert` |
| Gravedad | `high` | Atención | `TriangleAlert` |
| Gravedad | `medium` | Por revisar | `CircleAlert` |
| Gravedad | `low` | Neutro | `Info` |
| Importación | `queued` | Neutro | `Clock` |
| Importación | `processing` | Información | `LoaderCircle` |
| Importación | `done` | Correcto | `CircleCheck` |
| Importación | `failed` | Problema | `CircleX` |
| Mes | `open` | Información | `LockOpen` |
| Mes | `closing`, `purging` («Borrando datos») | Por revisar | `LoaderCircle` |
| Mes | `closed` | Neutro | `Lock` |

### Contraste

Mínimos: 4.5:1 en texto y 3:1 en bordes de campos, iconos y foco. Calculado sobre estos valores:

| Par | Contraste |
|---|---|
| Texto principal sobre fondo | 16.79 |
| Texto secundario sobre fondo / `--muted` | 7.13 / 6.74 |
| Blanco sobre azul de marca | 6.70 |
| Opciones sobre el menú | 12.04 |
| Estados: correcto / por revisar / atención | 6.49 / 6.37 / 6.38 |
| Estados: problema / información / neutro | 6.80 / 7.15 / 8.81 |
| Borde de campo sobre blanco / fondo | 3.46 / 3.26 |

Al cambiar un color hay que recalcular sus pares y actualizar esta tabla.

## 3. Letra

Geist Variable, ya instalada y servida desde la app (la CSP no permite fuentes externas).

| Uso | Tamaño | Peso |
|---|---|---|
| Título de página | 24 px | 600 |
| Título de sección o tarjeta | 18 px | 600 |
| Texto base, campos y botones | 16 px | 400 / 500 |
| Tablas, ayudas y texto secundario | 14 px | 400 |
| Etiquetas de estado | 13 px | 500 |
| Cifra destacada | 32 px | 600 |

- Nada por debajo de 13 px. Interlineado de 1.5 en texto y 1.2 en títulos y cifras.
- Montos y cifras con `tabular-nums`; en las tablas, alineados a la derecha.
- Párrafos de 70 caracteres de ancho como máximo.

## 4. Espacio, forma y movimiento

- **Espacio:** múltiplos de 4 px. 16 px dentro de tarjetas en móvil y 24 px en escritorio; 24 px entre secciones.
- **Radio:** 10 px en campos y botones, 14 px en tarjetas, completo en etiquetas de estado.
- **Sombra:** una sola, suave, en tarjetas: `0 1px 3px rgb(15 23 42 / 0.08)`. Paneles y menús usan una mayor.
- **Táctil:** botones, campos y opciones de menú de 44 px de alto, con 8 px de separación.
- **Movimiento:** de 150 a 200 ms, solo en color, opacidad y posición. Se respeta `prefers-reduced-motion`.
- **Anchos de referencia:** 390, 834 y 1512 px, sin desplazamiento horizontal de la página.

## 5. Componentes

- **Botones:** principal (azul relleno, uno por pantalla), secundario (borde), discreto (solo texto) y
  destructivo (rojo). El texto es un verbo: «Subir archivo», no «Aceptar».
- **Etiqueta de estado:** fondo, icono y texto según la tabla de estados. Un solo componente para toda la app.
- **Tarjeta:** blanca, con título, contenido y como máximo una acción. No se anidan tarjetas.
- **Campo:** etiqueta siempre visible, ayuda debajo y error junto al campo, con icono. El texto de ejemplo
  no sustituye a la etiqueta.
- **Tabla:** encabezado fijo y fila entera pulsable si abre un detalle. En móvil se convierte en tarjetas con
  monto, fecha y estado. La lista de conciliaciones sigue virtualizada.
- **Estado vacío:** icono, una frase que explica por qué está vacío y un botón con el siguiente paso.
- **Carga:** siluetas del mismo tamaño que el contenido final, para que nada salte.
- **Confirmación:** antes de cerrar un mes, borrar o rechazar, se explica la consecuencia. Cerrar un mes lista en tres
  viñetas qué deja de poder hacerse, qué pasa con lo que quedó sin pareja y que se puede reabrir; el botón repite la
  acción («Sí, cerrar el mes») y Cancelar devuelve el foco al botón que abrió el panel.

- **Barra de avance:** tramos listos, por revisar y rechazados, siempre con leyenda de icono y texto.
- **Siguiente paso:** recuadro con el color y el icono de su estado y, si hay algo que hacer, una sola acción.
- **Cifra con color:** icono, etiqueta y número; en 0 se ve neutra. En móvil el número va debajo de la etiqueta.
- **Desglose:** `<details>` plegado al final de la pantalla para lo avanzado.
- **Grupo de ajustes:** `fieldset` con título, ayuda en una frase y, si hay números, una línea «Ejemplo» calculada con los
  valores escritos (`settings-examples.ts`), que cambia al teclear. Cada campo lleva su ayuda debajo; las ayudas de distinto
  largo no desalinean los campos.
- **Procesadores y «Opciones avanzadas»:** cada procesador de pago es un `<details>` plegado con un resumen (días y comisión
  general); «Opciones avanzadas» de la plantilla también va plegado. Ambos se abren solos si algún campo tiene error, y el
  resumen cuenta los campos por corregir.
- **Tarjeta de mes:** nombre («Noviembre de 2026»), etiqueta de estado, datos del cierre, una acción de cerrar o reabrir
  (secundaria, nunca el botón azul de la pantalla) y el enlace discreto «Ver cruces y exportar», que elige ese mes.

- **Pasos:** lista numerada con el paso actual en azul y los terminados con icono de check. Todo en una página.
- **Zona para arrastrar:** borde discontinuo, botón «Elegir archivo» y formatos admitidos. Comprueba el archivo antes de
  enviarlo y explica los rechazos debajo.
- **Opción con ayuda:** radio dentro de un recuadro pulsable, con una frase de ayuda. Sin valor por defecto si
  equivocarse tiene consecuencias.

- **Logotipo:** `Logo.tsx`, baldosa con dos barras iguales desplazadas (dos movimientos que cuadran) y el nombre.
  Variante `light` sobre fondo claro y `dark` en el menú. El icono de la pestaña usa el mismo símbolo.
- **Estado vacío (`EmptyState`):** icono, frase y botón con el siguiente paso; lo usan cruces, alertas y sin pareja.
- **Aviso de situación (`StatusNote`):** recuadro con el color, icono y título del estado (mes cerrado, solo lectura, faltan cruces).
- **Tablas como tarjetas:** por debajo de 1024 px (`useTableAsCards`) las tablas de cruces y alertas pasan a tarjetas. La de
  cruces oculta Días y Referencia banco bajo 1280 px.
- **Filtro por cifra:** las cifras de gravedad son botones con `aria-pressed`; pulsar una filtra y pulsarla otra vez quita el filtro.
- **Resumen fijo abajo:** en Sin pareja y en el selector del panel, barra pegada abajo con el mensaje, totales y acción; el
  contenedor lleva `scroll-padding` para que no tape el elemento enfocado. En el detalle del cruce, las acciones también quedan fijas.
- **Menú y cabecera:** menú fijo desde 768 px; por debajo, panel lateral con nombre y rol al pie. El primer
  elemento al tabular es «Saltar al contenido».

## 6. Pantallas

| Pantalla | Cómo va | Qué hacer |
|---|---|---|
| Acceso | Una frase que explica la app | Entrar |
| Inicio | Barra de avance del mes y monto conciliado | Aviso «Tu siguiente paso» con un botón |
| Subir archivos | Paso actual de tres: qué archivo es, súbelo, revisa e importa | Arrastrar o elegir el archivo |
| Revisar cruces | Cuántos faltan por revisar | Abrir, confirmar o rechazar |
| Alertas | Cuántas hay por gravedad | Abrir la más grave |
| Sin pareja | Cuántos movimientos quedan sueltos | Emparejar a mano |
| Meses | Estado de cada mes | Cerrar o exportar |
| Ajustes | Valores actuales | Cambiar, con ayuda en cada opción difícil |

Orden de «Tu siguiente paso»; se muestra solo el primero que aplique:

1. No hay archivos: subirlos.
2. Una fuente solo tiene archivos con error: volver a subirlo. Si esa fuente ya tiene un archivo correcto, el error
   es un aviso aparte que no bloquea (el servidor conserva los fallidos 7 días).
3. Faltan datos de banco o de ventas: subir los que faltan.
4. Falta conciliar o está desactualizado: conciliar.
5. Hay sugeridos: revisarlos.
6. Hay alertas abiertas: verlas.
7. Todo está en orden: cerrar el mes.

Mientras se leen archivos, se concilia o se cierra el mes, la tarjeta lo dice y la pantalla se actualiza sola. Si el
mes está cerrado, también lo indica.

El revisor puede subir archivos y conciliar, pero no confirmar cruces ni cerrar el mes: solo ve pasos que pueda
hacer (`canEdit`) y, si algo depende del propietario, se le explica.

## 7. Textos

Español claro, de tú, en frases cortas.

| Nombre anterior | Nombre nuevo |
|---|---|
| Tablero | Inicio |
| Cargar | Subir archivos |
| Conciliaciones | Revisar cruces |
| Alertas | Alertas |
| Pendientes | Sin pareja |
| Períodos | Meses |
| Ajustes | Ajustes |

- Vocabulario de revisión: «cruce» (banco + ventas emparejados), «mes», «movimiento», «coincidencia» de 0 a 100 («60 de 100»)
  y «cómo se encontró» con los nombres de `PASS_LABELS`.
- Vocabulario de ajustes: «equivalencia» (texto del banco = texto de ventas) en vez de «alias»; «gravedad» en vez de
  «severidad» en las alertas y los umbrales; «conservación» para el tiempo que se guardan los datos; «mes» en vez de «período».
- Los números que ve la persona se cuentan desde 1 (columna 1, fila 1); la API los cuenta desde 0. La conversión se hace
  solo en la frontera del formulario.
- Las rutas (`/cargar`, `/conciliaciones`…) no cambian.
- El mismo nombre en el menú, el título de la página y los enlaces.
- Los errores dicen qué pasó y cómo resolverlo: «El archivo pesa demasiado. Divídelo en dos y súbelos por separado».
- Montos y fechas con el formato de Guatemala (`es-GT`), como hasta ahora.

## 8. Lista de comprobación por pantalla

- [ ] Se entiende cómo va y qué hacer sin desplazarse, y hay un solo botón principal.
- [ ] Todo estado lleva color, icono y texto.
- [ ] Solo usa tokens, sin colores sueltos.
- [ ] Contraste mínimo cumplido y foco visible.
- [ ] Se puede usar entera con el teclado.
- [ ] Probada a 390, 834 y 1512 px.
- [ ] Tiene estado vacío, de carga y de error.
- [ ] Los textos siguen la sección 7 y las pruebas están actualizadas.

## Registro de decisiones

| Fecha | Decisión | Motivo |
|---|---|---|
| 2026-12-19 | Azul como color de marca | Transmite confianza y deja el verde libre para «cuadrado» |
| 2026-12-19 | Nombres del menú más cotidianos | Que se entiendan sin saber de contabilidad |
| 2026-12-19 | Sin modo oscuro por ahora | Hoy no se puede activar; se evita mantener dos paletas |
| 2026-12-19 | Se mantiene Geist y no se añaden librerías | Es legible, ya está instalada y no aumenta el peso |
| 2026-12-19 | `icon-sm` de botón también a 44 px; `text-xs` redefinido a 13 px | Nada puede bajar de 13 px ni de 44 px de alto táctil |
| 2026-12-19 | Logotipo de dos barras desplazadas | Simple, legible en pequeño y representa dos movimientos que cuadran |
| 2026-12-19 | Los archivos con error no bloquean «Tu siguiente paso» si la fuente ya tiene uno correcto | El aviso quedaría fijo 7 días aunque ya se hubiera resuelto |
| 2026-12-19 | El selector dice «Mes» y muestra «Noviembre de 2026» | Más claro que «Período» y «2026-11» |
| 2026-12-19 | Al subir hay que elegir «Banco» o «Ventas»; no hay valor por defecto | Subir un archivo como si fuera del otro tipo era un error fácil de cometer |
| 2026-12-19 | Las tablas de cruces y alertas pasan a tarjetas bajo 1024 px | Con el menú fijo, a 834 px no caben sin cortar montos ni motivos |
| 2026-12-19 | Resumen fijo abajo con `scroll-padding` | Acción siempre a mano sin tapar el elemento enfocado |
| 2026-12-19 | La tabla de cruces oculta columnas según el ancho | Que no haga falta desplazarse; todo sigue en el detalle |
| 2026-12-19 | Los números se cuentan desde 1 en pantalla y desde 0 en la API | Nadie dice «columna 0»; la conversión queda en un solo lugar |
| 2026-12-19 | «Textos equivalentes» y «equivalencia» en lugar de «alias» | «Alias» es jerga; el ejemplo con banco y ventas lo explica solo |
| 2026-12-19 | Las comisiones de cada procesador van plegadas, con resumen y errores a la vista | Eran una pared de campos; el resumen basta casi siempre y el error abre el panel |
| 2026-12-20 | Los `<summary>` de los desplegables también miden 44 px de alto | Eran de 24 px; la revisión final (R7) mide el área táctil de todo lo pulsable con `e2e/support/a11y.ts` |
| 2026-12-20 | Tras «Este archivo ya se subió antes», Importar se desactiva hasta elegir otro archivo | El aviso decía que no hacía falta subirlo y el botón invitaba a hacerlo |
| 2026-12-20 | Textos cortos en las listas del formulario de columnas, en una columna bajo 1024 px | En móvil y tableta se cortaban; el detalle está en la ayuda |
| 2026-12-20 | El medio de pago se muestra en español (Efectivo, Tarjeta, Transferencia, Cheque) | La API lo da en inglés |

# Azure Mirador

Dashboards y acciones colaborativas sobre **Azure DevOps**, para quienes tienen permisos de
consulta (y opcionalmente escritura) pero no pueden crear tableros dentro de Azure.

> 👉 **¿Solo quieres usarlo?** Lee **[GUIA.md](GUIA.md)** — son 3 pasos.
> Doble clic en **`INICIAR.bat`** y la app te pide los datos en pantalla.
> Corre en segundo plano, sin consolas abiertas; se apaga con **`CERRAR.bat`**.

---

## Principio de seguridad

- **Descentralizado:** cada persona corre su propia instancia con **su propio PAT**.
- **El PAT y los datos nunca salen de tu máquina.** El backend es solo un proxy local
  (existe únicamente para evitar el bloqueo CORS de la API de Azure).
- **Azure es la fuente de verdad compartida:** si reasignas un bug, se escribe en Azure con
  tu identidad; tus compañeros lo ven al refrescar. No hay servidor central con tokens ajenos.
- Scope mínimo del PAT: `Work Items (Read & Write)` y `Test Management (Read)`.

## Estructura

```
azure-mirador/
  INICIAR.bat         Lanzador de un clic (instala, compila, arranca oculto y abre el navegador)
  CERRAR.bat          Apaga la aplicación
  iniciar-oculto.vbs  Arranca el servidor sin ventana de consola (lo usa INICIAR.bat)
  GUIA.md             Manual para quien solo va a usar la app
  server/             Backend Node/Express (API + sirve la interfaz)  · puerto 3000
  web/                Frontend React + Vite (dashboards)
  apps-script/        La misma lógica para Google Sheets (ver apps-script/LEEME.md)
```

## Dos sabores

| | App de escritorio | Google Sheets (`apps-script/`) |
|---|---|---|
| Instalación | Node.js + `INICIAR.bat` | Ninguna: se comparte el documento |
| Refresco | ~8 s | 30 s – 2 min (límite de 6 min de Apps Script) |
| Interacción | Gráficos y filtros a medida | Los de Sheets, + refresco diario automático |
| Datos | Solo tu equipo | Pasan por los servidores de Google |

La lógica de dominio (fases, estado QA, series por día, historias completadas)
está portada una a una y **verificada comparando ambas salidas**: historias,
bugs, distribución de estado QA, completadas por persona y casos ejecutados
coinciden exactamente.

## Dos formas de correrlo

**Producción (lo que usan los compañeros).** Un solo proceso en el puerto 3000: el
backend sirve la interfaz compilada de `web/dist` además de la API. Sin consolas
visibles; los mensajes van a `mirador.log`.

```bash
npm run build --prefix web   # genera web/dist (INICIAR.bat lo hace solo)
node server/src/index.js     # http://localhost:3000
```

**Desarrollo.** Dos procesos, con recarga en caliente. Vite sirve la interfaz y
hace de proxy de `/api` hacia el backend, así el navegador nunca cruza orígenes.

```bash
cd server && npm install && npm start     # API en http://localhost:3000
cd web    && npm install && npm run dev   # UI  en http://localhost:5173
```

`server/test-lectura.js` verifica la conexión sin escribir nada (`npm run test:lectura`).

## Portabilidad entre proyectos

La app **no tiene nada fijo de un proyecto concreto**. Todo sale de la conexión
configurada (organización + proyecto + PAT), que se cambia desde el ⚙ de la interfaz.

Lo que *podría* variar entre equipos está autodetectado o es configurable en
`server/config.json` (ver `config.example.json`):

| Ajuste | Por defecto | Nota |
|---|---|---|
| `tipoHistoria` | `auto` | Detecta *User Story* / *Product Backlog Item* / *Requirement* |
| `tipoBug` | `auto` | Detecta *Bug* / *Error* / *Defecto* |
| `patronFase` | `Fase\s*(\d+)` | Orden de los Test Plans |
| `patronConsecutivo` | `HU-…-(\d+)` | Orden de las historias dentro de una fase |
| `estadosCerrados` | es/en | Qué cuenta como bug cerrado |
| `estadosRemovidos` | es/en | Qué cuenta como descartado |

Si un patrón no coincide, el orden es alfabético/por id — **nunca rompe la app**.

## Estado QA (columna "Estado" de Historias)

No es un campo de Azure: se **calcula** por HU a partir de las ejecuciones de sus casos de
prueba (test points de su requirement-suite) y de sus bugs hijos. Se evalúa en orden y gana
la primera regla que aplica:

| # | Estado | Regla |
|---|---|---|
| 1 | **Sin CP** | La HU no tiene casos de prueba en ningún Test Plan. |
| 2 | **Bloqueada** | Al menos un caso está `blocked`. |
| 3 | **CP con Bug** | Al menos un caso `failed` **y** la HU tiene bug(s) creados. |
| 4 | **Con fallos** | Al menos un caso `failed` **sin** ningún bug creado (falta reportarlo). |
| 5 | **Pendiente** | Ningún caso ejecutado todavía. |
| 6 | **En progreso** | Algunos ejecutados, faltan otros (o hay ejecución en curso). |
| 7 | **Bug pendiente** | Todos los casos `passed`, pero queda algún bug **no** cerrado. |
| 8 | **Ok** | Todos los casos `passed` y todos los bugs cerrados (o sin bugs). |

El cálculo lee las ejecuciones de todas las suites (~8 s), así que el backend lo cachea 60 s y
el frontend lo carga en segundo plano: la tabla aparece de inmediato y los chips se rellenan
al terminar.

## Notas técnicas

- **`State` vs `Outcome`**: el `System.State` de un Test Case (*Design/Ready/Closed*) es su
  ciclo de autoría y Azure **no** lo cambia al ejecutar. El resultado real vive en el
  **test point** (`results.outcome`). La app muestra el *outcome*.
- **Fechas**: Azure entrega UTC; la app las convierte a la zona horaria local antes de
  agrupar por día.
- **Ejecuciones por día**: salen del historial de *Test Runs* (incluye re-ejecuciones), no
  del "última ejecución" de cada caso.

## Roadmap

- [x] Backend: conexión, resumen, HUs por fase, bugs, miembros, detalle, estado QA, ejecuciones
- [x] Frontend: Resumen (series de tiempo + donas), Historias, Bugs
- [x] Acciones de escritura: reasignar y cambiar estado (con confirmación)
- [x] Configuración desde la interfaz + lanzador de un clic
- [ ] Empaquetar como app de escritorio (Tauri) para repartir sin instalar Node
- [ ] Más acciones de escritura (prioridad, comentarios)

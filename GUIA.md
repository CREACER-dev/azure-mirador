# Azure Mirador — Guía rápida

Dashboards y acciones sobre **Azure DevOps** para quienes no pueden crear tableros
dentro de Azure. Corre en **tu** computador; tus datos no salen de ahí.

---

## 🚀 Cómo usarlo (3 pasos)

### 1. Instala Node.js (una sola vez)
Entra a **https://nodejs.org** y descarga el botón verde que dice **LTS**.
Instálalo dándole *Siguiente* a todo.

### 2. Abre `INICIAR.bat`
Doble clic. La primera vez tarda 1–2 minutos preparando todo; después abre en
segundos. Se abre solo en tu navegador, en **http://localhost:3000**.

> La ventanita negra que aparece **se cierra sola**. La aplicación queda corriendo
> en segundo plano, **sin ninguna consola abierta**. Puedes seguir trabajando
> normal.

### 3. Llena los 3 datos que te pide
La app te muestra una pantalla pidiendo:

| Dato | Dónde sacarlo |
|---|---|
| **Organización** | En la URL de Azure: `dev.azure.com/`**`ESTO`**`/MiProyecto` |
| **Proyecto** | El nombre exacto, con espacios y mayúsculas |
| **Token (PAT)** | Ver abajo 👇 |

**Para crear el Token:**
1. En Azure DevOps, arriba a la derecha: **⚙ User settings → Personal access tokens**
2. **+ New Token**
3. Ponle cualquier nombre y una fecha de vencimiento.
4. En *Scopes*, marca:
   - **Work Items** → *Read & Write*
   - **Test Management** → *Read*
5. **Create** → **copia el token** (solo se muestra una vez) y pégalo en la app.

> Si solo quieres ver los tableros sin modificar nada, con **Read** basta.
> El *Write* solo se necesita para reasignar y cambiar estados desde la app.

¡Listo! Ya puedes usarlo.

---

## 🔄 Cambiar de proyecto

Clic en el ⚙ de arriba a la derecha → escribe otro proyecto → **Conectar y guardar**.
Todo se recarga: work items, personas, test plans, ejecuciones, bugs.

**Todo lo que ves sale del proyecto configurado.** No hay nada fijo de un proyecto
concreto en el código.

---

## ❓ Problemas frecuentes

| Qué ves | Qué hacer |
|---|---|
| *"No encuentro Node.js"* | Instálalo (paso 1) y vuelve a abrir `INICIAR.bat` |
| *"Autenticación fallida"* | El token venció o está mal copiado. Crea uno nuevo (⚙ → pega el nuevo) |
| *"Azure HTTP 404"* | Revisa que el nombre del **proyecto** esté exacto |
| No aparecen historias | Tu proyecto llama distinto a las historias. Ver *Ajustes avanzados* |
| La página no abre | Espera 10 segundos y entra a **http://localhost:3000** |
| *"No arrancó"* | Abre el archivo `mirador.log`: ahí queda el detalle del error |

## 🔌 Cómo apagarlo

Doble clic en **`CERRAR.bat`**.

No hace falta apagarlo cada vez: consume muy poco y así lo tienes listo. Si
reinicias el computador, simplemente vuelve a abrir `INICIAR.bat`.

> ¿Ya lo tenías abierto y das doble clic otra vez? No pasa nada: detecta que está
> corriendo y solo te lleva al navegador.

---

## 🔒 Seguridad

- Tu **token se guarda solo en `server/.env`**, en tu equipo. Nunca se sube a
  ningún lado.
- La app habla **directo con Azure DevOps**. No hay servidor intermedio ni base de
  datos externa.
- Cada persona usa **su propio token**, así que en Azure queda registrado quién
  hizo cada cambio.
- **Nunca compartas tu token** ni subas el archivo `.env` a ningún repositorio
  (ya está excluido en `.gitignore`).

---

## ⚙️ Ajustes avanzados (opcional — casi nadie los necesita)

La app **detecta sola** cómo se llaman las cosas en tu proyecto (por ejemplo si las
historias son *User Story*, *Product Backlog Item* o *Requirement*).

Si tu equipo usa nombres muy propios, copia `server/config.example.json` a
`server/config.json` y edita:

| Ajuste | Para qué sirve | Ejemplo |
|---|---|---|
| `tipoHistoria` | Nombre del tipo de historia | `"Requerimiento"` |
| `tipoBug` | Nombre del tipo de bug | `"Defecto"` |
| `patronFase` | Cómo ordenar los Test Plans | `"Sprint\\s*(\\d+)"` |
| `patronConsecutivo` | Cómo ordenar las historias | `"REQ-(\\d+)"` |
| `estadosCerrados` | Palabras que significan "cerrado" | `["closed", "done"]` |
| `estadosRemovidos` | Palabras que significan "descartado" | `["removed"]` |

Guarda y reinicia la app (`INICIAR.bat`).

---

## 🧭 Qué trae cada pestaña

- **Resumen** — casos ejecutados por día (total y por persona), y tortas de HUs,
  bugs y casos de prueba.
- **Historias** — todas las HUs con su Test Plan, estado QA calculado y
  responsable. Filtros arriba; 👁 ver casos y bugs; 👤 reasignar.
- **Bugs** — todos los bugs con estado y responsable. 👁 ver detalle, 🚩 cambiar
  estado, 👤 reasignar.

Clic en cualquier **ID** abre ese elemento en Azure DevOps.

### El "Estado QA" de las historias
No es un campo de Azure: la app lo **calcula** con las ejecuciones de los casos de
prueba y los bugs. En orden, gana la primera regla que aplique:

| Estado | Significa |
|---|---|
| **Sin CP** | La historia no tiene casos de prueba |
| **Bloqueada** | Algún caso quedó *blocked* |
| **CP con Bug** | Algún caso *failed* y ya hay bug creado |
| **Con fallos** | Algún caso *failed* pero **nadie reportó el bug** |
| **Pendiente** | No se ha ejecutado ningún caso |
| **En progreso** | Van algunos, faltan otros |
| **Bug pendiente** | Todos *passed*, pero queda un bug abierto |
| **Ok** | Todos *passed* y los bugs cerrados |

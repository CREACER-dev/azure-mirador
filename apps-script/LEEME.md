# Azure Mirador para Google Sheets

La misma información de la app, pero dentro de una hoja de cálculo: se comparte
con solo compartir el documento y nadie tiene que instalar nada.

---

## 📥 Instalación (una sola vez, ~10 minutos)

### 1. Crea la hoja
Entra a **[sheets.new](https://sheets.new)** con tu cuenta **corporativa** y ponle
nombre (por ejemplo *Azure Mirador — QA*).

### 2. Abre el editor de scripts
Menú **Extensiones ▸ Apps Script**.

### 3. Copia los archivos
En el editor, borra el `Código.gs` que viene por defecto y crea estos archivos
con el botón **+** de la izquierda. **El nombre debe ser exacto** (sin la
extensión: Apps Script la pone solo):

| Botón | Nombre a escribir | Pega el contenido de |
|---|---|---|
| **+ ▸ Secuencia de comandos** | `00_Menu` | `00_Menu.gs` |
| **+ ▸ Secuencia de comandos** | `10_Azure` | `10_Azure.gs` |
| **+ ▸ Secuencia de comandos** | `20_Datos` | `20_Datos.gs` |
| **+ ▸ Secuencia de comandos** | `30_Hojas` | `30_Hojas.gs` |
| **+ ▸ Secuencia de comandos** | `40_Tablero` | `40_Tablero.gs` |
| **+ ▸ Secuencia de comandos** | `50_Actualizar` | `50_Actualizar.gs` |
| **+ ▸ HTML** | `Configuracion` | `Configuracion.html` |

> ⚠️ El archivo HTML **debe** llamarse `Configuracion` (sin tilde y sin `.html`),
> porque el código lo busca por ese nombre.

Guarda con 💾.

### 4. Recarga la hoja
Vuelve a la pestaña de la hoja y **recárgala** (F5). Aparecerá el menú
**«Azure Mirador»** arriba.

### 5. Conecta tu Azure
**Azure Mirador ▸ ⚙ Configurar conexión** y llena:

| Dato | Dónde sacarlo |
|---|---|
| **Organización** | En la URL de Azure: `dev.azure.com/`**`ESTO`**`/MiProyecto` |
| **Proyecto** | El nombre exacto, con espacios y mayúsculas |
| **Token (PAT)** | Azure ▸ ⚙ *User settings* ▸ *Personal access tokens* ▸ **New Token**.<br>Marca **Work Items (Read & Write)** y **Test Management (Read)** |

La primera vez Google pedirá **autorizar el script** (es tuyo, acéptalo).

### 6. Trae los datos
**Azure Mirador ▸ 🔄 Actualizar todo**. Tarda entre 30 s y 2 minutos.

---

## 🔄 Uso diario

| Quiero… | Cómo |
|---|---|
| Refrescar los datos | **Azure Mirador ▸ 🔄 Actualizar todo** |
| Que se actualice solo cada mañana | **Azure Mirador ▸ 🕗 Activar refresco diario** (7:00 a. m.) |
| Reasignar una historia o bug | Sitúate en su fila y **▸ 👤 Reasignar la fila seleccionada** |
| Cambiar un estado en Azure | Sitúate en su fila y **▸ 🚩 Cambiar estado de la fila seleccionada** |
| Ver el detalle en Azure | Clic en el enlace de la última columna |

---

## 📑 Qué crea

| Pestaña | Contenido |
|---|---|
| **Tablero** | Indicadores y 5 gráficos: historias completadas por día y persona, casos ejecutados por día, estado QA, bugs por estado, historias por Test Plan |
| **HUs** | Todas las historias: Test Plan, estado QA, responsable, casos, ejecutados, bugs y enlace |
| **Bugs** | Todos los bugs: estado, responsable, HU padre, prioridad, severidad y enlace |
| **Ejecuciones** | Serie diaria: casos ejecutados, passed, no passed y HUs completadas |
| **HUs por persona** | Serie diaria de historias completadas por cada persona (alimenta el gráfico apilado) |
| **_agregados** | Auxiliar, oculta. No la toques: alimenta las tortas |

Las pestañas se reescriben en cada actualización, así que **no escribas datos
propios en ellas** — se perderían. Si quieres añadir columnas o notas, crea una
pestaña nueva y usa fórmulas que apunten a estas.

---

## 🔐 Compartir con el equipo

Comparte la hoja normalmente (botón **Compartir**). Cada persona:
1. Abre la hoja.
2. **Azure Mirador ▸ ⚙ Configurar conexión** y pone **su propio token**.
3. Ya puede actualizar y usar las acciones.

**Cada quien guarda su token en sus propias propiedades de usuario**, así que
nadie ve el de los demás, y en Azure queda registrado quién hizo cada cambio.

> ⚠️ Aun así, quien pueda **editar el script** podría modificarlo para capturar
> el token de quien lo ejecute. Comparte con permiso de **Lector** o
> **Comentador** a quien no necesite editar.

---

## ❓ Problemas frecuentes

> 🩺 **Ante cualquier fallo, usa primero «Azure Mirador ▸ 🩺 Diagnóstico»**: comprueba
> uno por uno los servicios de Google que necesita la app y te dice cuál falla.

| Qué ves | Qué hacer |
|---|---|
| *"PERMISSION_DENIED"* al leer del almacenamiento | Casi siempre es tener **varias cuentas de Google abiertas**. Ver abajo 👇 |
| *"SIN_CONFIGURAR"* | Falta conectar: **⚙ Configurar conexión** |
| *"Autenticación fallida"* | El token venció o está mal copiado. Crea uno nuevo |
| *"Azure no encontró…"* | Revisa que organización y proyecto estén escritos exacto |
| *"Se superó el tiempo máximo de ejecución"* | El proyecto es muy grande. Baja `DIAS_SERIE` en `50_Actualizar` o quita algún Test Plan |
| No aparecen historias | Tu proyecto llama distinto al tipo "historia". Ver abajo |

### 🔑 Error «PERMISSION_DENIED» al guardar la configuración

Apps Script guarda tu token en el almacenamiento de propiedades de Google, y ese
servicio falla si hay **varias sesiones de Google abiertas** en el navegador.
Prueba en este orden:

1. **Una sola cuenta.** Abre una **ventana de incógnito**, entra únicamente con
   tu cuenta corporativa y vuelve a intentar. *(Es la causa en la mayoría de casos.)*
   Como alternativa permanente, usa un **perfil de Chrome** dedicado al trabajo.

2. **Vuelve a autorizar.** En el editor de Apps Script, selecciona arriba la
   función `diagnostico` y pulsa **▶ Ejecutar**. Acepta **todos** los permisos
   que pida. Luego repite desde la hoja.

3. **Declara los permisos explícitamente.** En el editor:
   **⚙ Configuración del proyecto** → marca *«Mostrar el archivo de manifiesto
   appsscript.json»*. Aparecerá ese archivo en la lista: reemplaza su contenido
   por el de `appsscript.json` de esta carpeta, guarda y vuelve a ejecutar
   `diagnostico` para que Google pida los permisos de nuevo.

4. **Puede ser el administrador.** En cuentas corporativas, TI puede restringir
   Apps Script o algunos permisos. Si el diagnóstico sigue fallando en el
   almacenamiento con una sola cuenta y tras reautorizar, escríbeles pidiendo
   habilitar Apps Script con los permisos de `appsscript.json`.

### Si tu equipo usa otra nomenclatura

En `20_Datos.gs`, arriba del todo:

| Constante | Para qué | Ejemplo |
|---|---|---|
| `PATRON_FASE` | Cómo ordenar los Test Plans | `/Sprint\s*(\d+)/i` |
| `PATRON_CONSECUTIVO` | Cómo ordenar las historias | `/REQ-(\d+)/i` |
| `ESTADOS_CERRADOS` | Qué cuenta como bug cerrado | `['closed','done']` |

Los **tipos** de work item (User Story / Product Backlog Item / Requirement) se
detectan solos; no hay que tocar nada.

---

## 🧠 El «estado QA»

No es un campo de Azure: se calcula con las ejecuciones de los casos de prueba y
los bugs. Gana la primera regla que aplica:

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

Y una historia cuenta como **completada** el día en que se ejecutó su último
caso pendiente —sin importar el resultado—, atribuida a quien ejecutó más casos
de ella.

---

## ⚖️ Diferencias con la app de escritorio

| | Hoja de cálculo | App de escritorio |
|---|---|---|
| Instalación | Ninguna | Node.js + `INICIAR.bat` |
| Compartir | Compartir el documento | Cada quien instala |
| Velocidad de refresco | 30 s – 2 min | ~8 s |
| Filtros e interacción | Los de Sheets | Filtros y gráficos a medida |
| Por dónde viajan los datos | Servidores de Google | Solo tu equipo |
| Automatizable | Sí, refresco diario | Manual |

Los datos son **idénticos**: la lógica está portada una a una y se verificó
comparando ambas salidas (historias, bugs, estado QA, completadas por persona y
casos ejecutados coinciden exactamente).

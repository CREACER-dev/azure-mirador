/**
 * excel.js — Genera un archivo .xlsx de verdad, sin librerías.
 *
 * Un .xlsx es un ZIP con unos XML dentro, así que se arma a mano: así el
 * archivo abre limpio en Excel (acentos, columnas, encabezado con formato) sin
 * los problemas típicos de un CSV, y sin sumarle dependencias al proyecto.
 *
 * Uso:
 *   descargarExcel('bugs', [{ nombre: 'Bugs', columnas: [...], filas: [[...]] }])
 */

// ── ZIP (entradas sin comprimir: suficiente y mucho más simple) ──
const CRC_TABLA = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLA[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function zip(archivos) {
  const enc = new TextEncoder();
  const partes = [];
  const centrales = [];
  let offset = 0;

  archivos.forEach((a) => {
    const nombre = enc.encode(a.nombre);
    const datos = a.datos;
    const crc = crc32(datos);
    const tam = datos.length;

    const local = new Uint8Array(30 + nombre.length);
    const dl = new DataView(local.buffer);
    dl.setUint32(0, 0x04034b50, true);
    dl.setUint16(4, 20, true);          // versión necesaria
    dl.setUint16(8, 0, true);           // método 0 = almacenado
    dl.setUint32(14, crc, true);
    dl.setUint32(18, tam, true);        // tamaño comprimido
    dl.setUint32(22, tam, true);        // tamaño real
    dl.setUint16(26, nombre.length, true);
    local.set(nombre, 30);
    partes.push(local, datos);

    const central = new Uint8Array(46 + nombre.length);
    const dc = new DataView(central.buffer);
    dc.setUint32(0, 0x02014b50, true);
    dc.setUint16(4, 20, true);
    dc.setUint16(6, 20, true);
    dc.setUint16(10, 0, true);
    dc.setUint32(16, crc, true);
    dc.setUint32(20, tam, true);
    dc.setUint32(24, tam, true);
    dc.setUint16(28, nombre.length, true);
    dc.setUint32(42, offset, true);     // dónde empieza su cabecera local
    central.set(nombre, 46);
    centrales.push(central);

    offset += local.length + tam;
  });

  const tamCentral = centrales.reduce((s, c) => s + c.length, 0);
  const fin = new Uint8Array(22);
  const df = new DataView(fin.buffer);
  df.setUint32(0, 0x06054b50, true);
  df.setUint16(8, archivos.length, true);
  df.setUint16(10, archivos.length, true);
  df.setUint32(12, tamCentral, true);
  df.setUint32(16, offset, true);

  const todo = [...partes, ...centrales, fin];
  const total = todo.reduce((s, p) => s + p.length, 0);
  const salida = new Uint8Array(total);
  let p = 0;
  todo.forEach((x) => { salida.set(x, p); p += x.length; });
  return salida;
}

// ── XML de la hoja ──
const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, ''); // Excel rechaza los de control

function columna(n) { // 1 → A, 27 → AA
  let s = '';
  while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

function celda(ref, valor, estilo) {
  const s = estilo ? ' s="' + estilo + '"' : '';
  if (valor == null || valor === '') return '<c r="' + ref + '"' + s + '/>';
  if (typeof valor === 'number' && isFinite(valor)) return '<c r="' + ref + '"' + s + '><v>' + valor + '</v></c>';
  return '<c r="' + ref + '" t="inlineStr"' + s + '><is><t xml:space="preserve">' + esc(valor) + '</t></is></c>';
}

function hojaXml(columnas, filas) {
  const cols = columnas.map((c, i) =>
    '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + (c.ancho || 18) + '" customWidth="1"/>').join('');

  const encabezado = '<row r="1">' +
    columnas.map((c, i) => celda(columna(i + 1) + '1', c.label, 1)).join('') + '</row>';

  const cuerpo = filas.map((fila, f) =>
    '<row r="' + (f + 2) + '">' +
    fila.map((v, i) => celda(columna(i + 1) + (f + 2), v)).join('') +
    '</row>').join('');

  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<sheetPr><outlinePr summaryBelow="1"/></sheetPr>' +
    '<cols>' + cols + '</cols>' +
    '<sheetData>' + encabezado + cuerpo + '</sheetData>' +
    '<autoFilter ref="A1:' + columna(columnas.length) + (filas.length + 1) + '"/>' +
    '</worksheet>';
}

const ESTILOS =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  '<fonts count="2">' +
  '<font><sz val="11"/><name val="Calibri"/></font>' +
  '<font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font>' +
  '</fonts>' +
  '<fills count="3">' +
  '<fill><patternFill patternType="none"/></fill>' +
  '<fill><patternFill patternType="gray125"/></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FF5B46D6"/><bgColor indexed="64"/></patternFill></fill>' +
  '</fills>' +
  '<borders count="1"><border/></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="2">' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
  '</cellXfs>' +
  '</styleSheet>';

// Excel no admite : \ / ? * [ ] en el nombre de la hoja, ni más de 31 caracteres.
const nombreHoja = (s, i) => (String(s || ('Hoja' + (i + 1)))
  .replace(/[:\\/?*[\]]/g, '-').slice(0, 31) || ('Hoja' + (i + 1)));

/** Construye el .xlsx y devuelve los bytes. Sin tocar el navegador. */
export function construirExcel(hojas) {
  const enc = new TextEncoder();
  const nombres = hojas.map((h, i) => nombreHoja(h.nombre, i));

  const workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"' +
    ' xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
    nombres.map((n, i) => '<sheet name="' + esc(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') +
    '</sheets></workbook>';

  const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    hojas.map((_, i) => '<Relationship Id="rId' + (i + 1) +
      '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet"' +
      ' Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') +
    '<Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles"' +
    ' Target="styles.xml"/></Relationships>';

  const tipos = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    hojas.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) +
      '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    '</Types>';

  const raiz = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument"' +
    ' Target="xl/workbook.xml"/></Relationships>';

  const archivos = [
    { nombre: '[Content_Types].xml', datos: enc.encode(tipos) },
    { nombre: '_rels/.rels', datos: enc.encode(raiz) },
    { nombre: 'xl/workbook.xml', datos: enc.encode(workbook) },
    { nombre: 'xl/_rels/workbook.xml.rels', datos: enc.encode(rels) },
    { nombre: 'xl/styles.xml', datos: enc.encode(ESTILOS) },
    ...hojas.map((h, i) => ({
      nombre: 'xl/worksheets/sheet' + (i + 1) + '.xml',
      datos: enc.encode(hojaXml(h.columnas || [], h.filas || [])),
    })),
  ];

  return zip(archivos);
}

/** Genera el archivo y lo descarga. */
export function descargarExcel(nombre, hojas) {
  const bytes = construirExcel(hojas);
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreArchivo(nombre);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// «Bugs» → «Bugs_2026-07-28_1432.xlsx»
function nombreArchivo(base) {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const sello = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
  const limpio = String(base || 'reporte').replace(/[\\/:*?"<>|]/g, '-').trim();
  return `${limpio}_${sello}.xlsx`;
}

'use strict';
// config.js — Ajustes que dependen de CÓMO trabaja cada equipo en Azure DevOps.
// Todo tiene un valor por defecto razonable y se autodetecta cuando es posible,
// así que en la mayoría de proyectos NO hace falta tocar nada.
// Para personalizar: copia config.example.json a config.json y edita lo que necesites.
const fs = require('fs');
const path = require('path');

const POR_DEFECTO = {
  // "auto" = detectar el nombre real del tipo en el proyecto (User Story,
  // Product Backlog Item, Requirement…). También acepta un nombre exacto.
  tipoHistoria: 'auto',
  tipoBug: 'auto',
  // Cómo se ordenan los Test Plans ("Fase 1", "Sprint 3", "Ciclo 2"…).
  patronFase: 'Fase\\s*(\\d+)',
  // Cómo se ordenan las historias dentro de una fase (número final del código).
  patronConsecutivo: 'HU-[0-9A-Za-z]+-[A-Za-z]+-(\\d+)',
  // Palabras que indican que un bug ya NO está abierto.
  estadosCerrados: ['cerrado', 'closed', 'done', 'completado', 'completed', 'resuelto y cerrado'],
  // Palabras que indican que un elemento fue descartado.
  estadosRemovidos: ['removido', 'removed', 'eliminado', 'descartado', 'cut'],
};

// Candidatos para la autodetección, en orden de preferencia.
const CANDIDATOS_HISTORIA = [
  'User Story', 'Product Backlog Item', 'Requirement',
  'Historia de usuario', 'Historia de Usuario', 'Elemento de trabajo pendiente del producto',
];
const CANDIDATOS_BUG = ['Bug', 'Error', 'Defecto', 'Incidencia'];

function cargar() {
  const p = path.join(__dirname, '..', 'config.json');
  let user = {};
  if (fs.existsSync(p)) {
    try { user = JSON.parse(fs.readFileSync(p, 'utf8')); }
    catch (e) { console.warn('⚠ config.json no es un JSON válido, se usan los valores por defecto.'); }
  }
  return { ...POR_DEFECTO, ...user };
}

const cfg = cargar();

const incluyeAlguna = (lista) => (valor) => {
  const v = String(valor || '').toLowerCase();
  return lista.some((x) => v.includes(String(x).toLowerCase()));
};

function regex(patron, fallback) {
  try { return new RegExp(patron, 'i'); }
  catch (e) { console.warn('⚠ Patrón inválido en config.json:', patron); return new RegExp(fallback, 'i'); }
}

module.exports = {
  cfg,
  CANDIDATOS_HISTORIA,
  CANDIDATOS_BUG,
  esCerrado: incluyeAlguna(cfg.estadosCerrados),
  esRemovido: incluyeAlguna(cfg.estadosRemovidos),
  rxFase: regex(cfg.patronFase, POR_DEFECTO.patronFase),
  rxConsecutivo: regex(cfg.patronConsecutivo, POR_DEFECTO.patronConsecutivo),
};

'use strict';
// test-lectura.js — prueba SOLO lecturas contra Azure real. No modifica nada.
const az = require('./src/azure');

(async () => {
  console.log('→ /health');
  console.log('  ', await az.whoami());

  console.log('\n→ /summary');
  const s = await az.summary();
  console.log('   total:', s.total, '| por tipo:', s.porTipo);

  console.log('\n→ /phases');
  const p = await az.phases();
  console.log('   total HUs:', p.total, '| por fase:', p.conteo);

  console.log('\n→ /bugs');
  const b = await az.bugs();
  console.log('   total bugs:', b.length);
  console.log('   muestra:', b.slice(0, 3).map((x) => `#${x.id} [${x.estado}] ${x.asignado ? x.asignado.nombre : 'sin asignar'}`));

  console.log('\n→ /members');
  const m = await az.members();
  console.log('   personas:', m.length, '→', m.map((x) => x.nombre).join(', '));

  console.log('\n✔ Lecturas OK. (La escritura/reasignación NO se prueba aquí para no tocar datos reales.)');
})().catch((e) => { console.error('✖ ERROR:', e.message); process.exitCode = 1; });

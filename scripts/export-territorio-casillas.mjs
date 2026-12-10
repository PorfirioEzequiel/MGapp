import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { parseEnv } from 'node:util';

// Read only the section/sector catalog. Never export credentials or citizens.
const env = parseEnv(await fs.readFile(new URL('../.env', import.meta.url), 'utf8'));
assert(env.REACT_APP_SUPABASE_URL && env.REACT_APP_SUPABASE_ANON_KEY, 'Falta configuración de Supabase');
const secciones = [];
let total;
for (let offset = 0; ; offset += 500) {
  const url = new URL('/rest/v1/secciones', env.REACT_APP_SUPABASE_URL);
  url.search = new URLSearchParams({ select: 'seccion,pologono', order: 'seccion', offset, limit: 500 });
  const response = await fetch(url, {
    headers: { apikey: env.REACT_APP_SUPABASE_ANON_KEY, Authorization: `Bearer ${env.REACT_APP_SUPABASE_ANON_KEY}`, Prefer: 'count=exact' },
    signal: AbortSignal.timeout(25000),
  });
  assert(response.ok, `No se pudo consultar el catálogo: HTTP ${response.status}`);
  const count = Number(response.headers.get('content-range')?.split('/')[1]);
  assert(Number.isSafeInteger(count) && count > 0, 'Conteo de secciones inválido');
  if (total != null) assert.equal(count, total, 'El catálogo cambió durante la lectura');
  total = count;
  const page = await response.json();
  assert(Array.isArray(page) && page.length, 'Catálogo incompleto');
  secciones.push(...page.map(({ seccion, pologono }) => ({ seccion, pologono })));
  if (secciones.length >= total) break;
}
assert.equal(secciones.length, total);
const snapshot = { fuente: 'MGapp · secciones (seccion, pologono)', consultadoEn: new Date().toISOString(), secciones };
await fs.writeFile(new URL('../src/data/sectoresCasillas.json', import.meta.url), JSON.stringify(snapshot, null, 2) + '\n');
console.log(JSON.stringify({ secciones: secciones.length, consultadoEn: snapshot.consultadoEn }));

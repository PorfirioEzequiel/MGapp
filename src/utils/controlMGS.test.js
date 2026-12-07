import { summarizeControlMGS, mgEditPayload, MG_EDIT_FIELDS } from './controlMGS';

const sections = [{ seccion: 100, pologono: 1 }, { seccion: 200, pologono: 2 }];
const catalog = [{ seccion: 100, fraccion: 1 }, { seccion: 200, fraccion: 1 }];
const sms = [
  { id: 1, usuario: 'a', seccion: 100, poligono: 1, ubt: 1 },
  { id: 2, usuario: 'b', seccion: 100, poligono: 1, ubt: 1 },
  { id: 3, usuario: 'c', seccion: 200, poligono: 2, ubt: 1 },
  { id: 4, usuario: 'd', seccion: 999, poligono: 2, ubt: 'F999-02' },
  { id: 5, usuario: 'e', seccion: null, poligono: 2, ubt: null },
];
const movs = ['a', 'a', 'b', 'c', 'd', 'e'].map((user, id) => ({ id, movilizador: user }));

test('reconcilia todos los registros por relación, incluso SMs compartidas y fuera del catálogo', () => {
  const model = summarizeControlMGS({ sections, catalog: [...catalog, catalog[0]], sms, movs });
  expect(model.stats).toMatchObject({ totalMovs: 6, totalMeta: 40, totalFracs: 2, totalSMs: 5, pct: 15 });
  expect(model.tree[1].total).toBe(3);
  expect(model.tree[2].total).toBe(3);
  const fraction = model.tree[1].secciones[100].fracciones[1];
  expect(fraction.sms.map(sm => sm.usuario)).toEqual(['a', 'b']);
  expect(fraction.count).toBe(fraction.movs.length);
  expect(model.tree[2].secciones[999].fracciones['F999-02']).toMatchObject({ count: 1, meta: 0, inCatalog: false });
  expect(model.tree[2].secciones['Sin sección'].total).toBe(1);
  sms.forEach(sm => expect(model.movsBySmUsuario[sm.usuario]).toHaveLength(movs.filter(m => m.movilizador === sm.usuario).length));
  const listed = Object.values(model.tree).flatMap(s => Object.values(s.secciones).flatMap(sec => Object.values(sec.fracciones).flatMap(f => f.movs)));
  expect(listed.map(m => m.id).sort()).toEqual(movs.map(m => m.id).sort());
});

test('un traslado entre sectores resta y suma exactamente una MG, conservando el total', () => {
  const after = summarizeControlMGS({ sections, catalog, sms, movs: movs.map(m => m.id === 0 ? { ...m, movilizador: 'c' } : m) });
  expect(after.tree[1].total).toBe(2);
  expect(after.tree[2].total).toBe(4);
  expect(after.movsBySmUsuario.a).toHaveLength(1);
  expect(after.movsBySmUsuario.c).toHaveLength(2);
  expect(after.stats.totalMovs).toBe(6);
});

test('hace visibles las relaciones huérfanas y ambiguas sin atribuirlas a dos SMs', () => {
  const model = summarizeControlMGS({ sections, catalog, sms: [...sms, { ...sms[0], id: 6 }],
    movs: [...movs, { id: 6, movilizador: null }, { id: 7, movilizador: 'baja' }] });
  expect(model.unassigned.map(m => m.id)).toEqual([0, 1, 6, 7]);
  expect(model.tree['Sin sector'].total).toBe(4);
  expect(Object.values(model.tree).reduce((sum, sp) => sum + sp.total, 0)).toBe(8);
  expect(model.smByUsuario.a).toBeUndefined();
});

test('conserva fracciones vacías y usa el sector de la SM con respaldo de su sección', () => {
  const model = summarizeControlMGS({ sections, catalog, sms: [{ ...sms[0], poligono: null }, { ...sms[2], poligono: 8 }], movs });
  expect(model.tree[1].total).toBe(2);
  expect(model.tree[8].total).toBe(1);
  expect(model.tree[2].secciones[200].fracciones[1]).toMatchObject({ count: 0, meta: 20 });
});

test.each([
  [10, 50, 0],
  [19, 95, 0],
  [20, 100, 1],
  [21, 105, 1],
])('evalúa %i MG contra 20 por fracción, aunque dos SM compartan la fracción', (count, pct, fracsOK) => {
  const model = summarizeControlMGS({
    sections,
    catalog: [catalog[0], catalog[0]],
    sms: sms.slice(0, 2),
    movs: Array.from({ length: count }, (_, id) => ({ id, movilizador: id % 2 ? 'a' : 'b' })),
  });
  expect(model.stats).toMatchObject({ totalMovs: count, totalMeta: 20, totalFracs: 1, totalSMs: 2, pct, fracsOK });
  expect(model.tree[1]).toMatchObject({ total: count, meta: 20 });
  expect(model.tree[1].secciones[100].fracciones[1]).toMatchObject({ count, meta: 20 });
});

test('solo permite datos personales y relación; conserva usuario, fecha y campos históricos sin editar', () => {
  const original = { id: 42, usuario: null, nombre: 'ANA', curp: 'LEGACY', telefono_1: null };
  const draft = { ...Object.fromEntries(MG_EDIT_FIELDS.map(f => [f, original[f] ?? ''])), nombre: ' ana maria ',
    usuario: 'otro', status: 'BAJA', puesto: 'MASTER', ingreso_estructura: '2099-01-01', password: 'bad' };
  expect(mgEditPayload(original, draft, sms[2])).toEqual({ nombre: 'ANA MARIA', movilizador: 'c', poligono: 2, seccion: 200, ubt: 1 });
});

test.each([
  ['nombre', '   ', /nombre/], ['curp', 'incorrecta', /CURP/],
  ['telefono_1', '123', /10 dígitos/], ['c_p', '123', /5 dígitos/],
])('valida %s antes de guardar', (field, value, message) => {
  expect(() => mgEditPayload({ nombre: 'ANA' }, { nombre: 'ANA', [field]: value }, sms[0])).toThrow(message);
});

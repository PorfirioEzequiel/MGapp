import catalogo from '../data/casillasTecamac2024.json';
import { agruparSecciones, casillasCSV, filtrarCasillas, puedeConsultarCasillas, resumenCasillas, TIPOS_CASILLA } from './casillasElectorales';

test('el catálogo oficial conserva cada casilla, su tipo y su distrito sin duplicados', () => {
  expect(catalogo.proceso).toBe(2024);
  expect(catalogo.fechaConsulta).toBe('2026-11-13');
  expect(catalogo.sha256Fuente).toMatch(/^[a-f0-9]{64}$/);
  expect(new Set(catalogo.casillas.map(c => c.id)).size).toBe(599);
  expect(resumenCasillas(catalogo.casillas)).toEqual({ casillas: 599, secciones: 197, tipos: { B: 197, C: 376, E: 4, EC: 20, S: 2 } });
  expect(filtrarCasillas(catalogo.casillas, { distrito: '22' })).toHaveLength(325);
  expect(filtrarCasillas(catalogo.casillas, { distrito: '33' })).toHaveLength(274);
  catalogo.casillas.forEach(c => {
    expect(c.id).toBe(`${c.seccion}-${c.casilla}`);
    expect(c.domicilio).toBeTruthy();
    expect(TIPOS_CASILLA[c.tipo]).toBeTruthy();
  });
  const sections = agruparSecciones(catalogo.casillas);
  expect(sections.reduce((sum, s) => sum + s.casillas.length, 0)).toBe(599);
  sections.forEach(s => {
    expect(s.casillas.filter(c => c.tipo === 'B')).toHaveLength(1);
    expect(s.casillas.every(c => c.distritoLocal === s.distritoLocal)).toBe(true);
  });
});

test('los filtros combinan distrito, tipo y búsqueda sin contar extraordinarias contiguas como contiguas', () => {
  const matches = filtrarCasillas(catalogo.casillas, { distrito: '33', tipo: 'C', busqueda: 'sección 4188 gustavo' });
  expect(matches.map(c => c.casilla)).toEqual(['C1', 'C2']);
  expect(filtrarCasillas(catalogo.casillas, { tipo: 'E' })).toHaveLength(4);
  expect(filtrarCasillas(catalogo.casillas, { tipo: 'EC' })).toHaveLength(20);
  expect(filtrarCasillas(catalogo.casillas, { tipo: 'S' }).map(c => c.seccion)).toEqual([4193, 6318]);
  expect(filtrarCasillas(catalogo.casillas, { busqueda: '999999' })).toEqual([]);
});

test('ordena las casillas numéricamente y no modifica el catálogo', () => {
  const rows = [10, 2, 1].map(i => ({ seccion: 10, distritoLocal: 22, casilla: `C${i}` }));
  expect(agruparSecciones(rows)[0].casillas.map(c => c.casilla)).toEqual(['C1', 'C2', 'C10']);
  expect(rows[0].casilla).toBe('C10');
});

test('la exportación conserva fuente y año, escapa comillas y evita fórmulas de Excel', () => {
  const rows = [{ ...catalogo.casillas[0], domicilio: '=HYPERLINK("malicioso")' }];
  const csv = casillasCSV(rows, catalogo);
  expect(csv.startsWith('\uFEFF')).toBe(true);
  expect(csv.split('\r\n')).toHaveLength(2);
  expect(csv).toContain('"2024","Tecámac"');
  expect(csv).toContain('"\'=HYPERLINK(""malicioso"")"');
  expect(csv).toContain(catalogo.urlFuente);
  expect(csv).toContain('2026-11-13');
  expect(casillasCSV([], catalogo).split('\r\n')).toHaveLength(1);
});

test('la navegación admite administradores activos y rechaza sesiones inválidas', () => {
  for (const puesto of ['administrador', 'MASTER']) expect(puedeConsultarCasillas(JSON.stringify({ puesto, status: 'ACTIVO' }))).toBe(true);
  for (const session of [null, 'broken', '{}', JSON.stringify({ puesto: 'sp', status: 'ACTIVO' }), JSON.stringify({ puesto: 'administrador', status: 'BAJA' })]) {
    expect(puedeConsultarCasillas(session)).toBe(false);
  }
});

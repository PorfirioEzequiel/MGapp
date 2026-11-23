import catalogo from '../data/casillasTecamac2024.json';
import territorio from '../data/sectoresCasillas.json';
import { agruparRC, CARGOS_RC, cruzarSectores, filtrarCasillasRC, prepararCasillasRC, reporteRCCSV, resumirRC, SIN_SECTOR } from './defensaVoto';

const modelo = () => prepararCasillasRC(cruzarSectores(catalogo.casillas, territorio.secciones));
const registro = (casillaId, cargoId, id) => ({ id, casillaId, cargoId, nombre: `Persona de prueba ${id}`, status: 'ACTIVO' });

test('el cruce normaliza la sección y conserva las ausencias, conflictos y sectores inválidos sin inventar equivalencias', () => {
  const rows = [4188, 4191, 4192, 4193, 4194].map(seccion => ({ seccion, id: `${seccion}-B` }));
  const result = cruzarSectores(rows, [
    { seccion: '04188', pologono: '2' }, { seccion: 4188, pologono: 2 },
    { seccion: 4192, pologono: 1 }, { seccion: '4192', pologono: 2 },
    { seccion: 4193, pologono: 9 }, { seccion: 4194, pologono: null },
  ]);
  expect(result.map(c => c.sector)).toEqual(['2', SIN_SECTOR, SIN_SECTOR, SIN_SECTOR, SIN_SECTOR]);
  expect(result.map(c => c.cruce)).toEqual(['exacto', 'seccion_ausente', 'sector_ambiguo', 'sector_invalido', 'sector_invalido']);
  expect(rows[0]).not.toHaveProperty('sector');
});

test('las metas y cargos cuadran para municipio, sectores, secciones y casillas, incluyendo sin sector', () => {
  const rows = modelo();
  const total = resumirRC(rows);
  expect(total).toMatchObject({ casillas: 599, secciones: 197, meta: 2396, capturados: 0, pendientes: 2396, porcentaje: 0, completas: 0,
    propietarios: { meta: 1198, capturados: 0 }, suplentes: { meta: 1198, capturados: 0 } });
  expect(filtrarCasillasRC(rows, { sector: SIN_SECTOR })).toHaveLength(76);
  const sectores = agruparRC(rows, 'sector');
  expect(sectores.map(g => g.key)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', SIN_SECTOR]);
  expect(sectores.reduce((sum, g) => sum + g.meta, 0)).toBe(2396);
  sectores.forEach(sector => {
    const secciones = agruparRC(filtrarCasillasRC(rows, { sector: sector.key }), 'seccion');
    expect(secciones.reduce((sum, s) => sum + s.meta, 0)).toBe(sector.meta);
    expect(secciones.reduce((sum, s) => sum + s.casillas, 0)).toBe(sector.casillas);
  });
  rows.forEach(c => { expect(c.cargos).toHaveLength(4); expect(c.pendientes).toBe(4); });
});

test('cuenta cargos activos y muestra avances parciales y completos desde las asignaciones', () => {
  const rows = cruzarSectores(catalogo.casillas.slice(0, 2), territorio.secciones);
  const registros = [...CARGOS_RC.map((cargo, i) => registro(rows[0].id, cargo.id, i + 1)),
    registro(rows[1].id, 'suplente_2', 5),
    { ...registro(rows[1].id, 'propietario_1', 6), status: 'BAJA' },
    registro('NO-EXISTE', 'propietario_1', 7), registro(rows[1].id, 'otro_cargo', 8)];
  const prepared = prepararCasillasRC(rows, registros);
  expect(resumirRC(prepared)).toMatchObject({ meta: 8, capturados: 5, pendientes: 3, completas: 1, porcentaje: 62.5,
    propietarios: { meta: 4, capturados: 2 }, suplentes: { meta: 4, capturados: 3 } });
  expect(filtrarCasillasRC(prepared, { estado: 'completa' }).map(c => c.id)).toEqual([rows[0].id]);
  expect(filtrarCasillasRC(prepared, { estado: 'pendiente' }).map(c => c.id)).toEqual([rows[1].id]);
  expect(filtrarCasillasRC(prepared, { estado: 'sin_captura' })).toEqual([]);
});

test('una asignación duplicada no infla el avance ni elige arbitrariamente a una persona', () => {
  const row = modelo()[0];
  const [prepared] = prepararCasillasRC([row], [registro(row.id, 'propietario_1', 1), registro(row.id, 'propietario_1', 2)]);
  expect(prepared).toMatchObject({ capturados: 0, pendientes: 4, conflictos: 1 });
  expect(prepared.cargos[0]).toMatchObject({ conflicto: true, registro: null });
});

test('el CSV contiene únicamente las casillas filtradas y sus conteos reconciliados', () => {
  const rows = filtrarCasillasRC(modelo(), { sector: '2', seccion: '4188', tipo: 'C' });
  expect(rows.map(c => c.id)).toEqual(['4188-C1', '4188-C2']);
  const csv = reporteRCCSV(rows);
  expect(csv.split('\r\n')).toHaveLength(3);
  expect(csv).toContain('"2024","2","4188","C1","C","4","0","4","0","2","0","2","0","exacto"');
  expect(csv).not.toContain('"4188","B"');
  expect(resumirRC([])).toMatchObject({ meta: 0, capturados: 0, porcentaje: 0 });
});

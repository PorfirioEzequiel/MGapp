import { enlaceAsistenciaSeguro, filtrarHistorico, prepararHistorico, resumirHistorico } from './defensaHistorico';

const catalogo = [{ id: '4188-B', seccion: 4188, casilla: 'B' }];
const data = {
  records: [
    { id: 'r1', nombre: 'Persona Álvarez', casillaId: '4188-B', seccion: 4188, casilla: 'B', rc: 'RC1', evidenciaIds: ['e1', 'e2'], revisionIds: [] },
    { id: 'r2', nombre: 'Otra Persona', casillaId: '4188-B', seccion: 4188, casilla: 'B', rc: 'RC2', evidenciaIds: ['e1', 'e3'], revisionIds: ['e3'] },
    { id: 'r3', nombre: 'Sin casilla', casillaId: null, evidenciaIds: [], revisionIds: [] },
    { id: 'r4', nombre: 'Fuera de catálogo', casillaId: '2243-B', evidenciaIds: [], revisionIds: [] },
  ],
  evidencias: [
    { id: 'e1', recordId: 'r1', clasificacion: 'exacta', url: 'https://drive.google.com/open?id=prueba1' },
    { id: 'e2', recordId: 'r1', clasificacion: 'exacta', url: 'https://drive.google.com/open?id=prueba2' },
    { id: 'e3', recordId: 'r2', clasificacion: 'asignacion_distinta', url: 'https://drive.google.com/open?id=prueba3' },
  ], actas: [{ casillaId: '4188-B', archivo: 'AEC2024_CM082_4188_B1.pdf' }],
};

test('dos fotos de la misma RC cuentan una persona; ni un acta ni otra asignación prueban asistencia', () => {
  const model = prepararHistorico(data, catalogo, [{ seccion: 4188, pologono: 2 }]);
  expect(resumirHistorico(model.records)).toEqual({ registros: 4, conEvidencia: 1, sinConfirmar: 3, porRevisar: 1 });
  expect(model.records[1].evidencias).toHaveLength(0);
  expect(model.records[1].asistencia).toBe('sin_confirmar');
  expect(model.casillas[0].acta.archivo).toContain('4188_B1');
  expect(model.revision).toHaveLength(1);
});

test('mantiene ámbitos separados, busca nombres con acentos y combina sector, sección y asistencia', () => {
  const { records } = prepararHistorico(data, catalogo, [{ seccion: 4188, pologono: 2 }]);
  expect(filtrarHistorico(records)).toHaveLength(2);
  expect(filtrarHistorico(records, { busqueda: 'alvarez persona', sector: '2', seccion: '4188', asistencia: 'evidencia_registrada' }).map(r => r.id)).toEqual(['r1']);
  expect(filtrarHistorico(records, { sector: '8' })).toHaveLength(0);
  expect(filtrarHistorico(records, { ambito: 'sin_asignacion' }).map(r => r.id)).toEqual(['r3']);
  expect(filtrarHistorico(records, { ambito: 'fuera_catalogo' }).map(r => r.id)).toEqual(['r4']);
});

test.each(['javascript:alert(1)', 'http://drive.google.com/open?id=x', 'https://drive.google.com.evil.test/x', 'https://user:secret@drive.google.com/x', null])('no presenta enlaces de evidencia inseguros: %s', value => {
  expect(enlaceAsistenciaSeguro(value)).toBeNull();
});

test('un enlace rechazado no se convierte en evidencia registrada', () => {
  const model = prepararHistorico({ ...data, evidencias: data.evidencias.map(e => ({ ...e, url: 'javascript:alert(1)' })) }, catalogo, []);
  expect(resumirHistorico(model.records).conEvidencia).toBe(0);
  expect(model.casillas[0].sector).toBe('sin_sector');
});

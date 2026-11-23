import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import * as XLSX from 'xlsx';

const mockMovs = [
  { id: 1, movilizador: 'sm2', nombre: 'LUISA', a_paterno: 'PÉREZ' },
  { id: 2, movilizador: 'sm1', nombre: 'ANA', a_paterno: 'LÓPEZ', a_materno: 'RUIZ',
    curp: 'LORA900101MMCPZN09', telefono_1: '0123456789', calle: 'AV. PRINCIPAL',
    col_loc: 'CENTRO', c_p: '01234', n_ext_mz: 'S/N', n_int_lt: 'A2', observaciones: 'Nota de captura',
    ingreso_estructura: '2026-10-02T02:30:45+00:00', capturista: 'Karina' },
  { id: 3, movilizador: 'sm2', nombre: 'FECHA INVÁLIDA', ingreso_estructura: 'no-es-fecha' },
];
const mockSelect = jest.fn();
const mockClient = { from: table => {
  const query = { puesto: '' };
  query.select = fields => { mockSelect(table, fields); return query; };
  query.ilike = (field, value) => { query.puesto = value; return query; };
  query.eq = query.order = () => query;
  query.range = (start, end) => { query.page = [start, end]; return query; };
  query.then = (resolve, reject) => {
    const rows =
    table === 'ubt_catalogo' ? [{ seccion: 4251, fraccion: 1 }, { seccion: 4252, fraccion: 2 }] :
    table === 'secciones' ? [{ seccion: 4251, pologono: 1 }, { seccion: 4252, pologono: 2 }] :
    query.puesto === 'movilizador' ? mockMovs : [
      { usuario: 'sm1', nombre: 'SM UNO', seccion: 4251, poligono: 1, ubt: 1 },
      { usuario: 'sm2', nombre: 'SM DOS', seccion: 4252, poligono: 2, ubt: 2 },
    ];
    return Promise.resolve({ error: null, count: rows.length, data: query.page ? rows.slice(query.page[0], query.page[1] + 1) : rows }).then(resolve, reject);
  };
  return query;
} };
jest.mock('../supabase/client', () => ({ supabaseStorage: mockClient }));
jest.mock('xlsx', () => ({ ...jest.requireActual('xlsx'), writeFile: jest.fn() }));
const ControlMGS = require('./ControlMGS').default;

test('el botón exporta los datos capturados completos y conserva texto y orden territorial', async () => {
  render(<MemoryRouter><ControlMGS /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText('PIN de acceso'), { target: { value: '2027' } });
  const buttons = await screen.findAllByTitle('Descargar reporte Excel');
  fireEvent.click(buttons[0]);
  const [workbook, filename] = XLSX.writeFile.mock.calls[0];
  expect(filename).toMatch(/^Control_MGS_.*\.xlsx$/);
  const encoded = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' });
  const sheet = XLSX.read(encoded, { type: 'array' }).Sheets['Control MGS'];
  const rows = XLSX.utils.sheet_to_json(sheet);
  expect(rows[0]).toMatchObject({
    'Sector / SP': 'Sector 1', 'Sección': 4251, 'Fracción': 1, 'SM': 'SM UNO',
    'MGS': 'ANA LÓPEZ RUIZ', 'Nombre(s)': 'ANA', 'Apellido paterno': 'LÓPEZ',
    'Apellido materno': 'RUIZ', 'CURP': 'LORA900101MMCPZN09', 'Teléfono': '0123456789',
    'Calle': 'AV. PRINCIPAL', 'Colonia / localidad': 'CENTRO', 'Código postal': '01234',
    'Número exterior / manzana': 'S/N', 'Número interior / lote': 'A2', 'Observaciones': 'Nota de captura',
    'Fecha de ingreso a estructura (CDMX)': '01/10/2026 20:30',
    'Capturista': 'Karina',
  });
  expect(rows[1]).toMatchObject({ 'MGS': 'LUISA PÉREZ', 'Código postal': '', 'Teléfono': '' });
  expect(rows[1]['Fecha de ingreso a estructura (CDMX)']).toBe('');
  expect(rows[2]['Fecha de ingreso a estructura (CDMX)']).toBe('');
  expect(rows[1]['Capturista']).toBe('');
  expect(sheet['J2'].t).toBe('s');
  expect(sheet['M2'].t).toBe('s');
  const fields = mockSelect.mock.calls.find(([, value]) => value.includes('movilizador'))[1].split(', ');
  expect(fields).toEqual(expect.arrayContaining(['calle', 'col_loc', 'c_p', 'n_ext_mz', 'n_int_lt', 'ingreso_estructura', 'capturista']));
  expect(fields).not.toContain('created_at');
});

test('Control MGS carga y exporta más de mil registros sin truncarlos', async () => {
  const extra = Array.from({ length: 1001 }, (_, index) => ({ id: index + 4, movilizador: 'sm1', nombre: `MGS ${index}` }));
  mockMovs.push(...extra);
  XLSX.writeFile.mockClear();
  try {
    render(<MemoryRouter><ControlMGS /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('PIN de acceso'), { target: { value: '2027' } });
    const buttons = await screen.findAllByTitle('Descargar reporte Excel');
    fireEvent.click(buttons[0]);
    const workbook = XLSX.writeFile.mock.calls[0][0];
    expect(XLSX.utils.sheet_to_json(workbook.Sheets['Control MGS'])).toHaveLength(1004);
  } finally { mockMovs.splice(3); }
});

test.each([
  ['nulo', null],
  ['vacío', ''],
  ['ausente', undefined],
  ['capturado', 'mg-prueba'],
])('abre y cierra las MGs de una SM con usuario %s y permite ver la lista general', async (_, usuario) => {
  mockMovs.push({ id: 4, movilizador: 'sm1', nombre: 'MG DE PRUEBA', usuario });
  try {
    render(<MemoryRouter><ControlMGS /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('PIN de acceso'), { target: { value: '2027' } });
    const sm = await screen.findByRole('button', { name: /SM UNO/ });
    expect(sm).toHaveTextContent('2/10');
    expect(screen.queryByText('MG DE PRUEBA')).not.toBeInTheDocument();

    fireEvent.click(sm);
    expect(screen.getByText('MG DE PRUEBA')).toBeVisible();
    expect(screen.getByText('ANA LÓPEZ RUIZ')).toBeVisible();
    expect(screen.queryByText('LUISA PÉREZ')).not.toBeInTheDocument();

    fireEvent.click(sm);
    expect(screen.queryByText('MG DE PRUEBA')).not.toBeInTheDocument();
    fireEvent.click(sm);
    expect(screen.getByText('MG DE PRUEBA')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: /Lista MGS/ }));
    // Both responsive views retain the record and its responsible SM.
    expect(screen.getAllByText('MG DE PRUEBA')).toHaveLength(2);
    expect(screen.getByRole('heading', { name: 'Control MGS' })).toBeVisible();
  } finally { mockMovs.splice(3); }
});

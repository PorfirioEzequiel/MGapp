import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import * as XLSX from 'xlsx';

let mockRecords, mockUpdateError;
const mockUpdates = jest.fn();
const mockClient = { from: table => {
  const query = { filters: [], single: false, patch: null };
  query.select = query.order = () => query;
  query.eq = (key, value) => { query.filters.push(row => row[key] === value); return query; };
  query.is = (key, value) => { query.filters.push(row => (row[key] ?? null) === value); return query; };
  query.ilike = (key, value) => { query.filters.push(row => String(row[key] ?? '').toLowerCase() === value.toLowerCase()); return query; };
  query.neq = (key, value) => { query.filters.push(row => row[key] !== value); return query; };
  query.limit = limit => { query.max = limit; return query; };
  query.range = (start, end) => { query.page = [start, end]; return query; };
  query.maybeSingle = () => { query.single = true; return query; };
  query.update = patch => { query.patch = patch; mockUpdates(patch); return query; };
  query.then = (resolve, reject) => {
    let rows = table === 'ubt_catalogo' ? [{ seccion: 100, fraccion: 1 }, { seccion: 200, fraccion: 2 }] :
      table === 'secciones' ? [{ seccion: 100, pologono: 1 }, { seccion: 200, pologono: 2 }] : mockRecords;
    rows = rows.filter(row => query.filters.every(filter => filter(row)));
    const count = rows.length;
    if (query.patch && !mockUpdateError) rows.forEach(row => Object.assign(row, query.patch));
    if (query.page) rows = rows.slice(query.page[0], query.page[1] + 1);
    if (query.max) rows = rows.slice(0, query.max);
    return Promise.resolve({ count, data: query.single ? (rows[0] ? { ...rows[0] } : null) : rows.map(row => ({ ...row })),
      error: query.patch ? mockUpdateError : null }).then(resolve, reject);
  };
  return query;
} };
jest.mock('../supabase/client', () => ({ __esModule: true, default: mockClient, supabaseStorage: mockClient }));
jest.mock('xlsx', () => ({ ...jest.requireActual('xlsx'), writeFile: jest.fn() }));
const ControlMGS = require('./ControlMGS').default;

beforeEach(() => {
  jest.clearAllMocks(); mockUpdateError = null;
  sessionStorage.setItem('user', JSON.stringify({ puesto: 'administrador', status: 'ACTIVO' }));
  mockRecords = [
    { id: 1, usuario: 'sm1', puesto: 'SM', status: 'ACTIVO', nombre: 'SM UNO', seccion: 100, poligono: 1, ubt: 1 },
    { id: 2, usuario: 'sm2', puesto: 'SM', status: 'ACTIVO', nombre: 'MARÍA LÓPEZ', seccion: 200, poligono: 2, ubt: 2 },
    { id: 3, usuario: null, puesto: 'MOVILIZADOR', status: 'ACTIVO', nombre: 'ANA', a_paterno: 'RUIZ',
      movilizador: 'sm1', poligono: 1, seccion: 100, ubt: 1, telefono_1: '0123456789', ingreso_estructura: '2026-10-01T12:00:00Z', capturista: 'Karina' },
  ];
});
afterEach(() => sessionStorage.clear());

async function openEditor() {
  render(<MemoryRouter><ControlMGS /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText('PIN de acceso'), { target: { value: '2027' } });
  fireEvent.click(await screen.findByRole('button', { name: /SM UNO/ }));
  const edit = screen.getByRole('button', { name: 'Editar MG ANA RUIZ' });
  edit.focus();
  fireEvent.click(edit);
  return screen.getByRole('dialog', { name: 'Editar MG' });
}
function chooseSM() {
  fireEvent.click(screen.getByRole('button', { name: 'Cambiar SM' }));
  fireEvent.change(screen.getByLabelText('Buscar SM por nombre, sector, sección o fracción'), { target: { value: 'lopez maria' } });
  fireEvent.click(screen.getByRole('button', { name: /MARÍA LÓPEZ Sector 2/ }));
}

test.each([
  [10, '50%', 'Regular'],
  [20, '100%', 'Excelente'],
])('muestra %i MG con la meta nueva en la SM y el avance del sector', async (count, percentage, label) => {
  const mobilizer = mockRecords[2];
  mockRecords = [...mockRecords.slice(0, 2), ...Array.from({ length: count }, (_, index) => ({ ...mobilizer, id: index + 3 }))];
  render(<MemoryRouter><ControlMGS /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText('PIN de acceso'), { target: { value: '2027' } });
  const sm = await screen.findByRole('button', { name: /SM UNO/ });
  expect(sm).toHaveTextContent(`${count}/20`);
  expect(sm).toHaveTextContent(label);
  expect(screen.getByText(/Meta territorial:/)).toHaveTextContent('20 por fracción del catálogo');
  expect(screen.getByText(/en meta \(20\/20\)/)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Por Sector' }));
  const sector = screen.getByRole('button', { name: /Sector 1 / });
  expect(sector).toHaveTextContent(`${count}/20`);
  expect(sector).toHaveTextContent(percentage);
  expect(mockUpdates).not.toHaveBeenCalled();
});

test('guarda datos y reasigna por ID; reconcilia SMs, sectores, exportación y recarga', async () => {
  const dialog = await openEditor();
  chooseSM();
  fireEvent.change(within(dialog).getByLabelText('Nombre(s) *'), { target: { value: 'ANA MARIA' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(mockUpdates).toHaveBeenCalledTimes(1);
  expect(mockUpdates).toHaveBeenCalledWith({ nombre: 'ANA MARIA', movilizador: 'sm2', poligono: 2, seccion: 200, ubt: 2 });
  expect(mockRecords[2]).toMatchObject({ id: 3, usuario: null, movilizador: 'sm2', ingreso_estructura: '2026-10-01T12:00:00Z', capturista: 'Karina' });
  expect(screen.getByRole('button', { name: /SM UNO/ })).toHaveTextContent('0/20');
  expect(screen.getByRole('button', { name: /MARÍA LÓPEZ/ })).toHaveTextContent('1/20');
  fireEvent.click(screen.getByRole('button', { name: /MARÍA LÓPEZ/ }));
  expect(screen.getByText('ANA MARIA RUIZ')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Por Sector' }));
  expect(screen.getByRole('button', { name: /Sector 1 / })).toHaveTextContent('0/20');
  expect(screen.getByRole('button', { name: /Sector 2 / })).toHaveTextContent('1/20');
  fireEvent.click(screen.getAllByTitle('Descargar reporte Excel')[0]);
  const workbook = XLSX.writeFile.mock.calls[0][0];
  expect(XLSX.utils.sheet_to_json(workbook.Sheets['Control MGS'])).toEqual([expect.objectContaining({
    'MGS': 'ANA MARIA RUIZ', 'SM': 'MARÍA LÓPEZ', 'Sector / SP': 'Sector 2', 'Sección': 200, 'Fracción': 2,
  })]);
  fireEvent.click(screen.getByRole('button', { name: 'Actualizar datos' }));
  expect(await screen.findByRole('button', { name: /Sector 2 / })).toHaveTextContent('1/20');
});

test('cancelar no modifica registros ni contadores y devuelve el foco', async () => {
  await openEditor(); chooseSM();
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
  expect(mockUpdates).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: /SM UNO/ })).toHaveTextContent('1/20');
  expect(screen.getByRole('button', { name: 'Editar MG ANA RUIZ' })).toHaveFocus();
});

test('un error de escritura conserva el formulario y la asignación anterior', async () => {
  await openEditor(); chooseSM(); mockUpdateError = { code: '42501' };
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron guardar');
  expect(screen.getByRole('dialog')).toBeVisible();
  expect(mockRecords[2].movilizador).toBe('sm1');
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
  expect(screen.getByRole('button', { name: /SM UNO/ })).toHaveTextContent('1/20');
});

test('rechaza una reasignación concurrente en lugar de sobrescribirla', async () => {
  await openEditor();
  mockRecords[2].movilizador = 'sm2';
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('El registro cambió');
  expect(mockRecords[2].movilizador).toBe('sm2');
});

test('revalida que la SM continúe activa antes del guardado', async () => {
  await openEditor(); chooseSM(); mockRecords[1].status = 'BAJA';
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('La SM ya no está activa');
  expect(mockUpdates).not.toHaveBeenCalled();
});

test('rechaza CURP duplicada y no hace una actualización parcial', async () => {
  await openEditor();
  mockRecords[1].curp = 'LORA900101MMCPZN09';
  fireEvent.change(screen.getByLabelText('CURP'), { target: { value: 'LORA900101MMCPZN09' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('La CURP ya pertenece');
  expect(mockUpdates).not.toHaveBeenCalled();
});

test('la lista general ofrece edición también para MG sin asignación', async () => {
  mockRecords[2].movilizador = null;
  render(<MemoryRouter><ControlMGS /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText('PIN de acceso'), { target: { value: '2027' } });
  fireEvent.click(await screen.findByRole('button', { name: 'Lista MGS' }));
  fireEvent.click(screen.getAllByTitle('Descargar reporte Excel')[0]);
  expect(XLSX.utils.sheet_to_json(XLSX.writeFile.mock.calls[0][0].Sheets['Control MGS'])).toEqual([
    expect.objectContaining({ 'MGS': 'ANA RUIZ', 'SM': '—' }),
  ]);
  fireEvent.click(screen.getAllByRole('button', { name: 'Editar MG ANA RUIZ' })[0]);
  fireEvent.click(screen.getByRole('button', { name: /MARÍA LÓPEZ Sector 2/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(mockRecords[2].movilizador).toBe('sm2');
});

test('incluye una SM fuera del catálogo sin mostrar una meta de cero como avance', async () => {
  mockRecords[0].seccion = 999;
  mockRecords[0].poligono = 8;
  mockRecords[0].ubt = null;
  render(<MemoryRouter><ControlMGS /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText('PIN de acceso'), { target: { value: '2027' } });
  fireEvent.click(await screen.findByRole('button', { name: 'Por Sector' }));
  const sector = screen.getByRole('button', { name: /Sector 8/ });
  expect(sector).toHaveTextContent('1 MGS');
  expect(sector).not.toHaveTextContent('1/0');
  fireEvent.click(sector);
  fireEvent.click(screen.getByRole('button', { name: /Sección 999/ }));
  expect(screen.getByText('SM UNO · 1 MGS')).toBeVisible();
  expect(screen.getByText('Sin fracción asignada')).toBeVisible();
});

test('revalida el permiso al guardar si la sesión ya no es de administrador', async () => {
  await openEditor();
  sessionStorage.setItem('user', JSON.stringify({ puesto: 'consultor', status: 'ACTIVO' }));
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Solo administrador o master');
  expect(mockUpdates).not.toHaveBeenCalled();
});

test.each(['consultor', 'sp', 'captura'])('no ofrece edición al rol %s', async puesto => {
  sessionStorage.setItem('user', JSON.stringify({ puesto, status: 'ACTIVO' }));
  render(<MemoryRouter><ControlMGS /></MemoryRouter>);
  fireEvent.change(screen.getByLabelText('PIN de acceso'), { target: { value: '2027' } });
  fireEvent.click(await screen.findByRole('button', { name: /SM UNO/ }));
  expect(screen.queryByRole('button', { name: /Editar MG/ })).not.toBeInTheDocument();
});

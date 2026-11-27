import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mockUpdate = jest.fn();
const mockInsert = jest.fn();
const mockFilters = jest.fn();
let mockExisting;
let mockLookup;
let mockUpdateResult;
const mockSM = { usuario: 'sm-prueba', nombre: 'SM PRUEBA', poligono: 2, seccion: 4251, ubt: 17 };
let mockSms;
const mockClient = { from: () => {
  const query = { operation: 'load' };
  query.select = query.ilike = query.order = () => query;
  query.eq = (...args) => { mockFilters(...args); return query; };
  query.maybeSingle = () => { query.operation = 'lookup'; return query; };
  query.update = record => { query.operation = 'update'; mockUpdate(record); return query; };
  query.insert = records => { query.operation = 'insert'; mockInsert(records); return query; };
  query.then = (resolve, reject) => Promise.resolve(
    query.operation === 'lookup' ? mockLookup() :
    query.operation === 'update' ? mockUpdateResult :
    query.operation === 'insert' ? { error: null } : { data: mockSms, error: null }
  ).then(resolve, reject);
  return query;
} };
jest.mock('../supabase/client', () => ({ __esModule: true, default: mockClient, supabaseStorage: mockClient }));
const MoviladoresGestion = require('./MoviladoresGestion').default;

beforeEach(() => {
  jest.clearAllMocks();
  mockExisting = { id: 42, puesto: 'BENEFICIARIO' };
  mockLookup = jest.fn(() => ({ data: mockExisting, error: null }));
  mockUpdateResult = { data: [{ id: 42 }], error: null };
  mockSms = [mockSM];
});

test.each([
  [null, 'CURP no registrada. Puedes continuar con la captura.'],
  [{ id: 42, puesto: 'SM' }, 'Esta CURP ya está registrada en el sistema. No se puede crear otro registro.'],
  [{ id: 42, puesto: 'BENEFICIARIO' }, /Esta CURP ya existe como beneficiario/],
])('consulta la CURP antes de enviar y distingue el registro %j', async (existing, message) => {
  mockExisting = existing;
  render(<MemoryRouter><MoviladoresGestion /></MemoryRouter>);
  fireEvent.change(screen.getByPlaceholderText('GALO800101HMCRZN09'), { target: { value: 'LORA900101MMCPZN09' } });
  expect(screen.getByText('Buscando CURP en el sistema…')).toBeInTheDocument();
  expect(await screen.findByText(message)).toBeInTheDocument();
  expect(mockInsert).not.toHaveBeenCalled();
  expect(mockUpdate).not.toHaveBeenCalled();
});

test('una respuesta anterior no contamina una CURP nueva y borrar limpia el aviso', async () => {
  let resolveFirst;
  mockLookup.mockImplementationOnce(() => new Promise(resolve => { resolveFirst = resolve; }));
  mockExisting = null;
  render(<MemoryRouter><MoviladoresGestion /></MemoryRouter>);
  const input = screen.getByPlaceholderText('GALO800101HMCRZN09');
  fireEvent.change(input, { target: { value: 'LORA900101MMCPZN09' } });
  await waitFor(() => expect(mockLookup).toHaveBeenCalledTimes(1));
  fireEvent.change(input, { target: { value: 'GALO800101HMCRZN09' } });
  expect(await screen.findByText('CURP no registrada. Puedes continuar con la captura.')).toBeInTheDocument();
  resolveFirst({ data: { id: 42, puesto: 'SM' }, error: null });
  fireEvent.change(input, { target: { value: '' } });
  expect(screen.queryByText(/Esta CURP ya está registrada/)).not.toBeInTheDocument();
  expect(screen.getByText(/Al completar la CURP/)).toBeInTheDocument();
});

test('un error de consulta no presenta la CURP como disponible', async () => {
  mockLookup.mockReturnValue({ data: null, error: { message: 'Sin conexión' } });
  render(<MemoryRouter><MoviladoresGestion /></MemoryRouter>);
  fireEvent.change(screen.getByPlaceholderText('GALO800101HMCRZN09'), { target: { value: 'LORA900101MMCPZN09' } });
  expect(await screen.findByText(/No se pudo consultar la CURP/)).toBeInTheDocument();
  expect(screen.queryByText(/CURP no registrada/)).not.toBeInTheDocument();
});

test.each([
  'Maria Elena Lopez Garcia',
  '  MARÍA   ELENA  LÓPEZ  GARCÍA  ',
  'Lopez Garcia Maria Elena',
  '4251',
  '2',
])('el buscador encuentra a la SM con "%s" pese a espacios, acentos u orden', async query => {
  mockSms = [
    { ...mockSM, nombre: '  MARÍA  ELENA ', a_paterno: ' LÓPEZ ', a_materno: ' GARCÍA ' },
    { usuario: 'otra-sm', nombre: 'JUANA', a_paterno: 'HERNÁNDEZ', poligono: 8, seccion: 4190 },
  ];
  render(<MemoryRouter><MoviladoresGestion /></MemoryRouter>);
  const input = screen.getByPlaceholderText('Buscar por nombre, sección o sector…');
  fireEvent.focus(input);
  await screen.findByRole('button', { name: /MARÍA/ });
  fireEvent.change(input, { target: { value: query } });
  expect(screen.getByRole('button', { name: /MARÍA/ })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /JUANA/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /MARÍA/ }));
  expect(screen.getByRole('button', { name: 'Cambiar SM' })).toBeInTheDocument();
});

test('la búsqueda exige todas las palabras del nombre', async () => {
  render(<MemoryRouter><MoviladoresGestion /></MemoryRouter>);
  const input = screen.getByPlaceholderText('Buscar por nombre, sección o sector…');
  fireEvent.focus(input);
  await screen.findByRole('button', { name: /SM PRUEBA/ });
  fireEvent.change(input, { target: { value: 'SM inexistente' } });
  expect(screen.queryByRole('button', { name: /SM PRUEBA/ })).not.toBeInTheDocument();
  expect(screen.getByText(/Sin resultados para/)).toBeInTheDocument();
});

async function submitForm(interior = 'a2', capturista = 'Karina') {
  render(<MemoryRouter><MoviladoresGestion /></MemoryRouter>);
  if (capturista) fireEvent.click(screen.getByRole('radio', { name: capturista }));
  fireEvent.focus(screen.getByPlaceholderText('Buscar por nombre, sección o sector…'));
  fireEvent.click(await screen.findByRole('button', { name: /SM PRUEBA/ }));
  fillAndSubmit(interior);
}

function fillAndSubmit(interior = 'a2', curp = 'LORA900101MMCPZN09', submit = true) {
  const fields = {
    'JUAN PABLO': 'ana', 'GARCÍA': 'lopez', 'LÓPEZ': 'ruiz',
    'GALO800101HMCRZN09': curp, '5512345678': '0123456789',
    '55000': '01234', 'CENTRO': 'centro nuevo', '12': '12b', 'A2': interior,
    'AV. PRINCIPAL': 'calle nueva', 'Notas adicionales sobre la movilizadora…': '  Nota nueva  ',
  };
  Object.entries(fields).forEach(([placeholder, value]) => {
    const input = screen.getByPlaceholderText(placeholder);
    // Sync React's value tracker after the native form reset before entering text again.
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.change(input, { target: { value } });
  });
  if (submit) fireEvent.click(screen.getByRole('button', { name: 'Registrar Movilizador' }));
}

test.each(['BENEFICIARIO', null])('después de consultar en vivo permite guardar %s sin cambiar el flujo', async puesto => {
  mockExisting = puesto ? { id: 42, puesto } : null;
  render(<MemoryRouter><MoviladoresGestion /></MemoryRouter>);
  fireEvent.click(screen.getByRole('radio', { name: 'Karina' }));
  fireEvent.focus(screen.getByPlaceholderText('Buscar por nombre, sección o sector…'));
  fireEvent.click(await screen.findByRole('button', { name: /SM PRUEBA/ }));
  fillAndSubmit('a2', 'LORA900101MMCPZN09', false);
  await screen.findByText(puesto ? /Esta CURP ya existe como beneficiario/ : /CURP no registrada/);
  expect(mockUpdate).not.toHaveBeenCalled();
  expect(mockInsert).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Registrar Movilizador' }));
  expect(await screen.findByRole('status')).toHaveTextContent(puesto ? 'actualizado de Beneficiario a Movilizador' : 'registrado correctamente');
  expect(mockLookup).toHaveBeenCalledTimes(2);
  expect(puesto ? mockUpdate : mockInsert).toHaveBeenCalledTimes(1);
  expect(puesto ? mockInsert : mockUpdate).not.toHaveBeenCalled();
});

test('convierte al beneficiario actualizando datos personales, domicilio y asignación en el mismo registro', async () => {
  await submitForm();
  expect(await screen.findByRole('status')).toHaveTextContent('actualizado de Beneficiario a Movilizador');
  expect(mockUpdate).toHaveBeenCalledWith({
    nombre: 'ANA', a_paterno: 'LOPEZ', a_materno: 'RUIZ', telefono_1: '0123456789',
    calle: 'CALLE NUEVA', col_loc: 'CENTRO NUEVO', c_p: '01234', n_ext_mz: '12B', n_int_lt: 'A2',
    puesto: 'MOVILIZADOR', movilizador: 'sm-prueba', poligono: 2, seccion: 4251, ubt: 17,
    status: 'ACTIVO', observaciones: 'Nota nueva', capturista: 'Karina',
  });
  expect(mockFilters).toHaveBeenCalledWith('id', 42);
  expect(mockFilters).toHaveBeenCalledWith('puesto', 'BENEFICIARIO');
  expect(mockInsert).not.toHaveBeenCalled();
  expect(mockUpdate.mock.calls[0][0]).not.toHaveProperty('usuario');
  expect(mockUpdate.mock.calls[0][0]).not.toHaveProperty('ingreso_estructura');
  expect(screen.getByPlaceholderText('JUAN PABLO')).toHaveValue('');
  expect(screen.getByText('SM PRUEBA')).toBeInTheDocument();
  expect(screen.getByRole('radio', { name: 'Karina' })).toBeChecked();
});

test('un registro nuevo conserva el flujo de inserción y todos sus datos', async () => {
  const startedAt = Date.now();
  mockExisting = null;
  await submitForm();
  expect(await screen.findByRole('status')).toHaveTextContent('registrado correctamente');
  expect(mockInsert).toHaveBeenCalledWith([expect.objectContaining({
    usuario: 'LORA900101MMCPZN09', curp: 'LORA900101MMCPZN09',
    nombre: 'ANA', calle: 'CALLE NUEVA', c_p: '01234', n_int_lt: 'A2', capturista: 'Karina',
  })]);
  expect(mockUpdate).not.toHaveBeenCalled();
  const registeredAt = mockInsert.mock.calls[0][0][0].ingreso_estructura;
  expect(registeredAt).toMatch(/^\d{4}-\d{2}-\d{2}T.*Z$/);
  expect(new Date(registeredAt).getTime()).toBeGreaterThanOrEqual(startedAt);
  expect(new Date(registeredAt).getTime()).toBeLessThanOrEqual(Date.now());
  expect(screen.getByRole('radio', { name: 'Karina' })).toBeChecked();
});

test('sin capturista no guarda ni convierte registros', async () => {
  await submitForm('a2', '');
  expect(await screen.findByRole('alert')).toHaveTextContent('Selecciona quién está capturando');
  expect(mockUpdate).not.toHaveBeenCalled();
  expect(mockInsert).not.toHaveBeenCalled();
  expect(screen.getAllByRole('radio').map(radio => radio.value)).toEqual(['Mauricio', 'Porfirio', 'Karina', 'Paola', 'Lorena', 'Otro']);
});

test('Otro se guarda como capturista y permanece seleccionado', async () => {
  mockExisting = null;
  await submitForm('a2', 'Otro');
  expect(await screen.findByRole('status')).toHaveTextContent('registrado correctamente');
  expect(mockInsert).toHaveBeenCalledWith([expect.objectContaining({ capturista: 'Otro' })]);
  expect(screen.getByRole('radio', { name: 'Otro' })).toBeChecked();
});

test('dos capturas consecutivas conservan el capturista sin volver a seleccionarlo', async () => {
  mockExisting = null;
  await submitForm();
  expect(await screen.findByRole('status')).toHaveTextContent('registrado correctamente');
  expect(mockInsert).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Registrar Movilizador' })).toBeEnabled());
  fillAndSubmit('b3', 'GALO800101HMCRZN09');
  await waitFor(() => expect(mockInsert).toHaveBeenCalledTimes(2));
  expect(mockInsert.mock.calls.map(([records]) => records[0].capturista)).toEqual(['Karina', 'Karina']);
  expect(screen.getByRole('radio', { name: 'Karina' })).toBeChecked();
  fireEvent.click(screen.getByRole('radio', { name: 'Paola' }));
  expect(screen.getByRole('radio', { name: 'Paola' })).toBeChecked();
  expect(screen.getByRole('radio', { name: 'Karina' })).not.toBeChecked();
});

test('una CURP con otro puesto sigue siendo rechazada sin actualizarla', async () => {
  mockExisting = { id: 42, puesto: 'SM' };
  await submitForm();
  expect(await screen.findByRole('alert')).toHaveTextContent('ya está registrada');
  expect(mockUpdate).not.toHaveBeenCalled();
  expect(mockInsert).not.toHaveBeenCalled();
});

test('al fallar la actualización conserva la captura y no anuncia éxito', async () => {
  mockUpdateResult = { data: null, error: { message: 'Conexión fallida' } };
  await submitForm('');
  expect(await screen.findByRole('alert')).toHaveTextContent('Error al actualizar');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Registrar Movilizador' })).toBeEnabled());
  expect(mockUpdate.mock.calls[0][0].n_int_lt).toBe('');
  expect(screen.getByPlaceholderText('JUAN PABLO')).toHaveValue('ana');
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

test('si el registro deja de ser beneficiario antes de actualizar no anuncia éxito ni inserta un duplicado', async () => {
  mockUpdateResult = { data: [], error: null };
  await submitForm();
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo actualizar el registro');
  expect(mockFilters).toHaveBeenCalledWith('puesto', 'BENEFICIARIO');
  expect(mockInsert).not.toHaveBeenCalled();
  expect(screen.queryByRole('status')).not.toBeInTheDocument();
  expect(screen.getByPlaceholderText('JUAN PABLO')).toHaveValue('ana');
});

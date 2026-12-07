import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import DefensaVotoHistorico from './DefensaVotoHistorico';
import useDefensaHistorico from '../hooks/useDefensaHistorico';

jest.mock('../hooks/useDefensaHistorico', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('../hooks/useSectoresCasillas', () => () => ({ secciones: [{ seccion: 4188, pologono: 2 }], estado: 'actualizado' }));
const record = { id: 'r1', sourceRow: 2, nombre: 'PERSONA DE PRUEBA', seccion: 4188, casilla: 'B', casillaId: '4188-B', rc: 'RC1', cargo: 'Propietario 1', acreditacion: 'SI', evidenciaIds: ['e1'], revisionIds: [] };
const evidence = { id: 'e1', source: 'Ejemplo sintético.csv', row: 2, nombre: 'PERSONA DE PRUEBA', seccion: 4188, casilla: 'B', casillaId: '4188-B', rc: 'RC1', url: 'https://drive.google.com/open?id=prueba', recordId: 'r1', clasificacion: 'exacta' };
const data = { records: [record, { ...record, id: 'r2', nombre: 'SEGUNDA PERSONA', rc: 'RC2', cargo: 'Propietario 2', evidenciaIds: [], revisionIds: ['e2'] },
  { ...record, id: 'r3', nombre: 'SIN ASIGNACION', seccion: null, casilla: null, casillaId: null, evidenciaIds: [], revisionIds: [] }],
  evidencias: [evidence, { ...evidence, id: 'e2', nombre: 'SEGUNDA PERSONA', rc: 'RC3', recordId: 'r2', clasificacion: 'asignacion_distinta' }],
  actas: [{ casillaId: '4188-B', archivo: 'AEC2024_CM082_4188_B1.pdf' }], actasSinCasilla: [], sources: [] };
beforeEach(() => useDefensaHistorico.mockReturnValue({ data, estado: 'actualizado', recargar: jest.fn() }));

test('abre RC y acta en una ventana sin perder la lista ni confundir falta de evidencia con ausencia', () => {
  render(<DefensaVotoHistorico />);
  screen.getByRole('button', { name: 'Ver RC de 4188-B' }).focus();
  fireEvent.click(screen.getByRole('button', { name: 'Ver RC de 4188-B' }));
  const dialog = screen.getByRole('dialog');
  expect(dialog).toHaveTextContent('PERSONA DE PRUEBA');
  expect(dialog).toHaveTextContent('SEGUNDA PERSONA');
  expect(dialog).toHaveTextContent('Sin confirmar');
  expect(within(dialog).getAllByText('Sin representante en esta base.')).toHaveLength(2);
  expect(within(dialog).getByRole('link', { name: /Abrir acta PDF/ })).toHaveAttribute('href', '/api/local/defensa-voto/actas/4188-B');
  expect(within(dialog).getAllByRole('link', { name: /Abrir evidencia/ })).toHaveLength(2);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Ver RC de 4188-B' })).toHaveFocus();
});

test('filtra representantes por evidencia y conserva registros sin asignación en su ámbito', () => {
  render(<DefensaVotoHistorico />);
  fireEvent.click(screen.getByRole('button', { name: 'Lista de representantes' }));
  fireEvent.change(screen.getByLabelText('Asistencia registrada'), { target: { value: 'sin_confirmar' } });
  expect(screen.getByRole('status')).toHaveTextContent('1 representantes');
  expect(screen.queryByText('PERSONA DE PRUEBA')).not.toBeInTheDocument();
  expect(screen.getByText('SEGUNDA PERSONA')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Ámbito de la base'), { target: { value: 'sin_asignacion' } });
  expect(screen.getByText('SIN ASIGNACION')).toBeInTheDocument();
  expect(screen.getByLabelText('Sector actual')).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Buscar RC, sección o casilla'), { target: { value: 'NO EXISTE' } });
  expect(screen.getByText('No hay coincidencias con estos filtros.')).toBeInTheDocument();
});

test('la vista de revisión conserva evidencia con otra asignación y no la adjudica', () => {
  render(<DefensaVotoHistorico />);
  fireEvent.click(screen.getByRole('button', { name: 'Revisar evidencias (1)' }));
  expect(screen.getByText('Mismo nombre, otra asignación')).toBeInTheDocument();
  expect(screen.queryByLabelText('Sector actual')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Revisar SEGUNDA PERSONA' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('No se adjudica a un RC de la base automáticamente');
});

test('una carga fallida ofrece reintento sin presentar totales en cero', () => {
  const recargar = jest.fn();
  useDefensaHistorico.mockReturnValue({ data: null, estado: 'error', recargar });
  render(<DefensaVotoHistorico />);
  expect(screen.getByRole('alert')).toHaveTextContent('No se pudo abrir el histórico local');
  expect(screen.queryByLabelText('Totales del histórico filtrado')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar histórico' }));
  expect(recargar).toHaveBeenCalledTimes(1);
});

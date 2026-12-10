import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import DefensaVotoRC from './DefensaVotoRC';
import useSectoresCasillas from '../hooks/useSectoresCasillas';
import territorio from '../data/sectoresCasillas.json';

jest.mock('../hooks/useSectoresCasillas', () => ({ __esModule: true, default: jest.fn() }));
beforeEach(() => useSectoresCasillas.mockReturnValue({ ...territorio, estado: 'actualizado', recargar: jest.fn() }));
const totales = () => screen.getByRole('region', { name: 'Totales RC de la consulta' });

test('navega sector → sección → casilla mostrando la meta y sus cuatro cargos vacíos', () => {
  render(<DefensaVotoRC />);
  expect(totales()).toHaveTextContent('2,396');
  fireEvent.click(screen.getByRole('button', { name: 'Ver sector 2' }));
  expect(totales()).toHaveTextContent('276');
  expect(screen.getByLabelText('Sector')).toHaveValue('2');
  fireEvent.click(screen.getByRole('button', { name: 'Ver sección 4188' }));
  expect(totales()).toHaveTextContent('12');
  fireEvent.click(screen.getByRole('button', { name: /Casilla B 0 \/ 4 RC/ }));
  expect(screen.getByLabelText('Casilla')).toHaveValue('4188-B');
  const cargos = screen.getByRole('region', { name: 'Cargos RC de la casilla B' });
  expect(within(cargos).getAllByText('Sin registro')).toHaveLength(4);
  expect(cargos).toHaveTextContent('Propietario 1'); expect(cargos).toHaveTextContent('Suplente 2');
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '4');
  fireEvent.click(screen.getByRole('button', { name: 'Sección 4188', exact: true }));
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '12');
  fireEvent.click(screen.getByRole('button', { name: 'Tecámac', exact: true }));
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '2396');
});

test('combina filtros, conserva sin sector y no presenta cero por una carga territorial fallida', () => {
  const recargar = jest.fn();
  useSectoresCasillas.mockReturnValue({ ...territorio, estado: 'respaldo', recargar });
  render(<DefensaVotoRC />);
  expect(screen.getByRole('alert')).toHaveTextContent('No se pudo actualizar');
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar cruce' })); expect(recargar).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByLabelText('Sector'), { target: { value: 'sin_sector' } });
  expect(totales()).toHaveTextContent('304');
  fireEvent.change(screen.getByLabelText('Estado de captura'), { target: { value: 'completa' } });
  expect(screen.getByRole('heading', { name: 'Sin casillas para estos filtros' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Exportar avance RC (CSV)' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Ver todo el reporte RC' }));
  fireEvent.change(screen.getByLabelText('Tipo de casilla'), { target: { value: 'S' } });
  expect(screen.getByRole('status')).toHaveTextContent('2 casillas');
  fireEvent.change(screen.getByLabelText('Sector'), { target: { value: '2' } });
  expect(screen.getByRole('status')).toHaveTextContent('1 casilla');
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuemax', '4');
});

test('la tabla usa los mismos totales y las mismas acciones que la gráfica', () => {
  render(<DefensaVotoRC />);
  fireEvent.click(screen.getByRole('button', { name: 'Tabla', exact: true }));
  const table = screen.getByRole('table', { name: 'Metas y capturas por sector' });
  expect(within(table).getAllByRole('row')).toHaveLength(10);
  const row = within(table).getByRole('row', { name: /^Sector 8 / });
  expect(within(row).getAllByRole('cell').map(cell => cell.textContent)).toEqual(['100', '200', '200', '400', '0', '400', '0%']);
  fireEvent.click(within(row).getByRole('button'));
  expect(screen.getByLabelText('Sector')).toHaveValue('8');
  expect(screen.getByRole('table', { name: 'Metas y capturas por seccion' })).toBeInTheDocument();
});

test('representa un registro suministrado por el futuro adaptador sin confundir captura con acreditación', () => {
  render(<DefensaVotoRC registros={[{ id: 'prueba-1', casillaId: '4188-B', cargoId: 'propietario_1', nombre: 'Persona de prueba', status: 'ACTIVO' }]} />);
  fireEvent.change(screen.getByLabelText('Sección'), { target: { value: '4188' } });
  fireEvent.change(screen.getByLabelText('Casilla'), { target: { value: '4188-B' } });
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
  expect(totales()).toHaveTextContent('25%');
  const cargos = screen.getByRole('region', { name: 'Cargos RC de la casilla B' });
  expect(within(cargos).getByText('Persona de prueba')).toBeInTheDocument();
  expect(within(cargos).getAllByText('Sin registro')).toHaveLength(3);
});

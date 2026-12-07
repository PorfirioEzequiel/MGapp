import React, { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import CaminataRegeneracionPanel from './CaminataRegeneracionPanel';
import { CAMINATA_PLANS, getCaminataDayView } from '../utils/caminataRegeneracion';

function Harness() {
  const [id, setId] = useState(null);
  const [mode, setMode] = useState('mixed');
  const [activeDay, setActiveDay] = useState('all');
  return <CaminataRegeneracionPanel selectedPointId={id} onSelectPoint={setId} onShowAll={() => setId(null)} routeMode={mode}
    plan={getCaminataDayView(CAMINATA_PLANS[mode], activeDay)}
    planner={{ activeDay, changeDay: day => { setActiveDay(day); setId(null); } }}
    onRouteModeChange={nextMode => { setMode(nextMode); setActiveDay('all'); }} />;
}

test('resume el recorrido mixto sin estancias y permite abrir, avanzar y limpiar una referencia', () => {
  render(<Harness />);
  expect(screen.getByText('61.3 km')).toBeInTheDocument();
  expect(screen.getByText('30 puntos de paso · sin estancias')).toBeInTheDocument();
  expect(screen.getByText('≈ 11 h 45 min')).toBeInTheDocument();
  expect(screen.getByText(/6 conexiones largas en vehículo/)).toBeInTheDocument();
  expect(screen.queryByText(/10 min por parada/)).not.toBeInTheDocument();
  expect(screen.queryByText('Comida y descansos')).not.toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: /^Punto / })).toHaveLength(33);

  fireEvent.click(screen.getByRole('button', { name: 'Punto 25: Sexta' }));
  expect(screen.getByRole('heading', { name: 'Sexta' })).toBeInTheDocument();
  expect(screen.queryByText(/comparten una estancia/)).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Punto 25: Sexta' })).toHaveAttribute('aria-pressed', 'true');

  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  expect(screen.getByRole('heading', { name: 'Felipe Villanueva' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Ver todo' }));
  expect(screen.queryByRole('heading', { name: 'Felipe Villanueva' })).not.toBeInTheDocument();
  expect(screen.getByText(/Selecciona un punto en el mapa/)).toBeInTheDocument();
});

test('cambia el modo y los tiempos conservando el punto seleccionado', () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole('button', { name: 'Punto 2: San Lucas Xolox' }));
  expect(screen.getByText(/Tiempo incluido para accesos a pie: menos de 1 min/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Mixto sugerido' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Todo a pie' }));
  expect(screen.getByText('≈ 16 h 28 min')).toBeInTheDocument();
  expect(screen.getByText('57.7 km')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'San Lucas Xolox' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Punto 2: San Lucas Xolox' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: 'Todo a pie' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.queryByText(/Tiempo incluido para accesos a pie/)).not.toBeInTheDocument();
  expect(screen.getByText(/supera una jornada diurna cómoda/)).toBeInTheDocument();
});

test('respeta el orden geográfico y muestra las referencias aproximadas sin afirmarlas exactas', () => {
  const onSelectPoint = jest.fn();
  const { rerender } = render(<CaminataRegeneracionPanel selectedPointId="8" onSelectPoint={onSelectPoint} />);
  expect(screen.getByText(/NO del arcotecho/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Anterior' }));
  expect(onSelectPoint).toHaveBeenLastCalledWith('9');
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  expect(onSelectPoint).toHaveBeenLastCalledWith('10a');

  rerender(<CaminataRegeneracionPanel selectedPointId="1" onSelectPoint={onSelectPoint} />);
  expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();
  rerender(<CaminataRegeneracionPanel selectedPointId="30" onSelectPoint={onSelectPoint} />);
  expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
  expect(within(screen.getByRole('list')).getAllByRole('button')[32]).toHaveAccessibleName('Punto 30: Parque Lineal');
});

test('divide en dos jornadas y recalcula solo el horario del día que se ajusta', () => {
  render(<Harness />);
  expect(screen.getByLabelText('Hora de salida')).toHaveValue('08:00');
  expect(screen.getAllByText('19:45').length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole('button', { name: 'Dos días' }));
  expect(screen.getByRole('button', { name: 'Dos días' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByLabelText('Hora de salida del día 1')).toHaveValue('08:00');
  expect(screen.getByLabelText('Hora de salida del día 2')).toHaveValue('08:00');
  expect(screen.getAllByRole('button', { name: /^Punto / })).toHaveLength(34);
  const north = screen.getByRole('region', { name: 'Puntos del día 1' });
  const south = screen.getByRole('region', { name: 'Puntos del día 2' });
  expect(within(north).getAllByRole('button').at(-1)).toHaveAccessibleName('Punto 12: San Mateo Tecalco');
  expect(within(south).getAllByRole('button')[0]).toHaveAccessibleName('Punto 12: San Mateo Tecalco');
  expect(screen.getAllByText('16:06').length).toBeGreaterThan(0);
  expect(screen.getAllByText('16:22').length).toBeGreaterThan(0);
  fireEvent.change(screen.getByLabelText('Hora de salida del día 1'), { target: { value: '09:00' } });
  expect(screen.getAllByText('17:06').length).toBeGreaterThan(0);
  expect(screen.getAllByText('16:22').length).toBeGreaterThan(0);
  expect(within(north).getByRole('button', { name: 'Punto 1: San Juan Pueblo Nuevo' })).toHaveTextContent('09:00');
  expect(within(south).getAllByRole('button')[0]).toHaveTextContent('08:00');
});

test('muestra el cambio de día al terminar después de medianoche', () => {
  render(<Harness />);
  fireEvent.change(screen.getByLabelText('Hora de salida'), { target: { value: '20:00' } });
  expect(screen.getAllByText('07:45 (+1 día)').length).toBeGreaterThan(0);
  expect(screen.getByText('≈ 11 h 45 min')).toBeInTheDocument();
});

test('filtra horarios y listado por jornada sin confundir el día 2 con el índice visible cero', () => {
  render(<Harness />);
  expect(screen.queryByRole('group', { name: 'Jornada visible' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Dos días', exact: true }));
  fireEvent.change(screen.getByLabelText('Hora de salida del día 1'), { target: { value: '07:00' } });
  fireEvent.click(screen.getByRole('button', { name: 'Día 2', exact: true }));
  expect(screen.getByRole('button', { name: 'Día 2', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.queryByLabelText('Hora de salida del día 1')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Hora de salida del día 2')).toHaveValue('08:00');
  expect(screen.getByRole('region', { name: 'Día 2 · Centro y sur' })).toHaveTextContent('16:22');
  expect(screen.getByRole('region', { name: 'Día 2 · Centro y sur' })).toHaveClass('is-south');
  expect(screen.queryByRole('button', { name: 'Punto 1: San Juan Pueblo Nuevo' })).not.toBeInTheDocument();
  expect(screen.getByText('≈ 8 h 22 min')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Ver jornada' })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Hora de salida del día 2'), { target: { value: '09:00' } });
  expect(screen.getByRole('region', { name: 'Día 2 · Centro y sur' })).toHaveTextContent('17:22');
  fireEvent.click(screen.getByRole('button', { name: 'Punto 12: San Mateo Tecalco' }));
  expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();
  expect(screen.queryByText('San Pablo Tecalco')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Punto 12: San Mateo Tecalco' })).toHaveTextContent('09:00');
  fireEvent.click(screen.getByRole('button', { name: 'Día 1', exact: true }));
  expect(screen.getByLabelText('Hora de salida del día 1')).toHaveValue('07:00');
  expect(screen.queryByLabelText('Hora de salida del día 2')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Punto 30: Parque Lineal' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Ambos días' }));
  expect(screen.getAllByRole('button', { name: /^Punto / })).toHaveLength(34);
  expect(screen.getByLabelText('Hora de salida del día 2')).toHaveValue('09:00');
});

test('el enlace de ubicación sigue el borrador y recupera el punto guardado al cancelar', () => {
  const point = CAMINATA_PLANS.mixed.points.find(item => item.id === '18');
  const { rerender } = render(<CaminataRegeneracionPanel selectedPointId={point.id} />);
  const originalUrl = screen.getByRole('link', { name: 'Abrir en Google Maps' }).href;
  expect(new URL(originalUrl).searchParams.get('query')).toBe(`${point.lat},${point.lon}`);
  const editingPoint = { ...point, lat: '19.665326', lon: '-99.000100' };
  rerender(<CaminataRegeneracionPanel selectedPointId={point.id} planner={{ canEdit: true, editingPoint }} />);
  const draftUrl = screen.getByRole('link', { name: 'Abrir en Google Maps' }).href;
  expect(new URL(draftUrl).searchParams.get('query')).toBe('19.665326,-99.0001');
  expect(screen.getByText('Horarios del recorrido guardado; se recalculan al guardar.')).toBeInTheDocument();
  rerender(<CaminataRegeneracionPanel selectedPointId={point.id} planner={{ canEdit: true, editingPoint: null }} />);
  expect(screen.getByRole('link', { name: 'Abrir en Google Maps' })).toHaveAttribute('href', originalUrl);
  expect(screen.queryByText('Horarios del recorrido guardado; se recalculan al guardar.')).not.toBeInTheDocument();
});

test('edita un borrador explícito y permite cancelar mientras se recalcula', () => {
  const planner = {
    canEdit: true, beginEdit: jest.fn(), updateDraft: jest.fn(), saveEdit: jest.fn(), cancelEdit: jest.fn(),
  };
  const { rerender } = render(<CaminataRegeneracionPanel selectedPointId="2" planner={planner} />);
  fireEvent.click(screen.getByRole('button', { name: 'Editar o mover este punto' }));
  expect(planner.beginEdit).toHaveBeenCalledWith('2');
  const editingPoint = CAMINATA_PLANS.mixed.points.find(point => point.id === '2');
  rerender(<CaminataRegeneracionPanel selectedPointId="2" planner={{ ...planner, editingPoint }} />);
  fireEvent.change(screen.getByLabelText('Nombre del punto'), { target: { value: 'Plaza de Xolox' } });
  expect(planner.updateDraft).toHaveBeenLastCalledWith({ name: 'Plaza de Xolox' });
  fireEvent.change(screen.getByLabelText('Latitud'), { target: { value: '19.81' } });
  expect(planner.updateDraft).toHaveBeenLastCalledWith({ lat: '19.81' });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar punto' }));
  expect(planner.saveEdit).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: 'Dos días' })).toBeDisabled();
  rerender(<CaminataRegeneracionPanel selectedPointId="2" planner={{ ...planner, editingPoint, busy: true }} />);
  expect(screen.getByRole('status')).toHaveTextContent('Recalculando ruta y horarios');
  expect(screen.getByRole('button', { name: 'Guardar punto' })).toBeDisabled();
  expect(screen.getByLabelText('Nombre del punto')).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
  expect(planner.cancelEdit).toHaveBeenCalledTimes(1);
});

test('muestra errores y restaura puntos solo con la confirmación local', () => {
  const resetCustomPoints = jest.fn();
  const planner = { canEdit: true, hasCustomPoints: true, resetCustomPoints, error: 'No se pudo recalcular la ruta.' };
  const { rerender } = render(<CaminataRegeneracionPanel planner={planner} />);
  expect(screen.getByRole('alert')).toHaveTextContent('No se pudo recalcular la ruta.');
  fireEvent.click(screen.getByRole('button', { name: 'Restaurar puntos originales' }));
  expect(resetCustomPoints).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Restaurar', exact: true }));
  expect(resetCustomPoints).toHaveBeenCalledTimes(1);
  rerender(<CaminataRegeneracionPanel selectedPointId="2" planner={{ canEdit: false }} />);
  expect(screen.queryByRole('button', { name: 'Editar o mover este punto' })).not.toBeInTheDocument();
});

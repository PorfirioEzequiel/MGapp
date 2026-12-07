import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import CaminataRegeneracionLayer from './CaminataRegeneracionLayer';
import { CAMINATA_LEGS, CAMINATA_POINTS, CAMINATA_PLANS, getCaminataDayView } from '../utils/caminataRegeneracion';

jest.mock('./territorialMapProvider', () => ({
  IS_LEAFLET: true,
  Polyline: ({ path, options }) => <div data-testid="walking-path" data-path={JSON.stringify(path)} data-options={JSON.stringify(options)} />,
  Marker: ({ position, draggable, onDragEnd }) => <button type="button" aria-label="Mover borrador del punto" data-position={JSON.stringify(position)} disabled={!draggable} onClick={() => onDragEnd?.({ latLng: { lat: () => 19.732, lng: () => -98.964 } })} />,
  OverlayView: ({ children }) => <div>{children}</div>,
  getMapRuntime: () => ({ maps: { LatLngBounds: class {
    points = [];
    extend(point) { this.points.push(point); return this; }
  } } }),
}));

const createMap = (width = 900, height = 600) => ({ fitBounds: jest.fn(), panTo: jest.fn(), setZoom: jest.fn(), getDiv: () => ({ clientWidth: width, clientHeight: height }) });

test('la capa encuadra el recorrido completo una vez y permite navegar sin reiniciar la cámara al renderizar', () => {
  const map = createMap();
  const { rerender } = render(<CaminataRegeneracionLayer map={map} onSelectPoint={() => {}} />);
  expect(map.fitBounds).toHaveBeenCalledTimes(1);
  for (const point of CAMINATA_POINTS) {
    expect(map.fitBounds.mock.calls[0][0].points).toContainEqual({ lat: point.lat, lng: point.lon });
  }
  rerender(<CaminataRegeneracionLayer map={map} onSelectPoint={() => {}} />);
  expect(map.fitBounds).toHaveBeenCalledTimes(1);
  expect(screen.getAllByRole('button')).toHaveLength(CAMINATA_POINTS.length);
  expect(screen.getAllByTestId('walking-path')).toHaveLength(CAMINATA_PLANS.mixed.legs.length * 2);
  screen.getAllByTestId('walking-path').forEach(path => {
    expect(JSON.parse(path.dataset.options).clickable).toBe(false);
  });
});

test('elegir un punto no dispara la selección territorial ni envía formularios; se destaca su tramo entrante', () => {
  const select = jest.fn(), sectionClick = jest.fn(), submit = jest.fn(event => event.preventDefault());
  const map = createMap();
  const point = CAMINATA_POINTS[1];
  const view = selectedPointId => <form onSubmit={submit}><div onClick={sectionClick}>
    <CaminataRegeneracionLayer map={map} plan={CAMINATA_PLANS.walking} selectedPointId={selectedPointId} onSelectPoint={select} />
  </div></form>;
  const { rerender } = render(view(null));
  const marker = screen.getByRole('button', { name: `Punto ${point.id}: ${point.name}` });
  fireEvent.click(marker);
  expect(select).toHaveBeenCalledWith(point.id);
  expect(sectionClick).not.toHaveBeenCalled();
  expect(submit).not.toHaveBeenCalled();
  rerender(view(point.id));
  expect(marker).toHaveAttribute('aria-pressed', 'true');
  const highlighted = screen.getAllByTestId('walking-path').at(-1);
  expect(JSON.parse(highlighted.dataset.path)).toEqual(CAMINATA_LEGS[0].coords.map(([lat, lng]) => ({ lat, lng })));
  const positions = map.fitBounds.mock.calls.at(-1)[0].points;
  expect(positions).toContainEqual({ lat: point.lat, lng: point.lon });
  expect(positions).not.toContainEqual({ lat: CAMINATA_POINTS.at(-1).lat, lng: CAMINATA_POINTS.at(-1).lon });
});

test('regresar al recorrido completo quita el tramo seleccionado y el botón de encuadre puede repetirse', () => {
  const map = createMap();
  const { rerender } = render(<CaminataRegeneracionLayer map={map} selectedPointId={CAMINATA_POINTS[1].id} />);
  rerender(<CaminataRegeneracionLayer map={map} selectedPointId={null} focusRequest={1} />);
  expect(screen.getAllByTestId('walking-path')).toHaveLength(CAMINATA_PLANS.mixed.legs.length * 2);
  expect(screen.getAllByRole('button').every(button => button.getAttribute('aria-pressed') === 'false')).toBe(true);
  expect(map.fitBounds).toHaveBeenCalledTimes(2);
  rerender(<CaminataRegeneracionLayer map={map} selectedPointId={null} focusRequest={2} />);
  expect(map.fitBounds).toHaveBeenCalledTimes(3);
});

test('el inicio se centra sin buscar un tramo anterior y el montaje espera al mapa', () => {
  const map = createMap();
  const point = CAMINATA_POINTS[0];
  const { rerender } = render(<CaminataRegeneracionLayer map={null} selectedPointId={point.id} />);
  expect(map.panTo).not.toHaveBeenCalled();
  rerender(<CaminataRegeneracionLayer map={map} selectedPointId={point.id} />);
  expect(map.fitBounds).toHaveBeenCalledTimes(1);
  expect(map.fitBounds.mock.calls[0][0].points).toContainEqual({ lat: point.lat, lng: point.lon });
  expect(map.panTo).not.toHaveBeenCalled();
  expect(map.setZoom).not.toHaveBeenCalled();
  expect(screen.getAllByTestId('walking-path')).toHaveLength(CAMINATA_PLANS.mixed.legs.length * 2);
});

test('el plan mixto usa rutas de auto verificadas y líneas discontinuas; cambiar a pie restaura el trazo peatonal', () => {
  const map = createMap();
  const carLeg = CAMINATA_PLANS.mixed.legs.find(leg => leg.mode === 'car');
  const { rerender } = render(<CaminataRegeneracionLayer map={map} selectedPointId={carLeg.to_id} />);
  const renderedLines = () => screen.getAllByTestId('walking-path').map(node => ({ path: JSON.parse(node.dataset.path), ...JSON.parse(node.dataset.options) }));
  const carLines = renderedLines().filter(line => line.zIndex === 81 && line.strokeDasharray);
  expect(carLines).toHaveLength(6);
  expect(carLines.every(line => line.strokeColor === '#2563EB' && line.clickable === false)).toBe(true);
  const highlighted = renderedLines().at(-1);
  expect(highlighted.path).toEqual(carLeg.coords.map(([lat, lng]) => ({ lat, lng })));
  expect(highlighted.strokeDasharray).toBe('8 8');
  expect(screen.getByText('Llegada en auto')).toBeInTheDocument();
  const pedestrianLeg = CAMINATA_PLANS.walking.legs.find(leg => leg.to_id === carLeg.to_id);
  expect(carLeg.coords).not.toEqual(pedestrianLeg.coords);
  rerender(<CaminataRegeneracionLayer map={map} plan={CAMINATA_PLANS.walking} selectedPointId={carLeg.to_id} />);
  expect(renderedLines().every(line => !line.strokeDasharray)).toBe(true);
  expect(renderedLines().at(-1).path).toEqual(pedestrianLeg.coords.map(([lat, lng]) => ({ lat, lng })));
  expect(screen.getByText('Llegada a pie')).toBeInTheDocument();
  expect(map.fitBounds).toHaveBeenCalledTimes(2);
});

test('el encuadre reserva el espacio del panel inferior incluso al seleccionar el primer punto', () => {
  const map = createMap(390, 800);
  const props = { map, selectedPointId: CAMINATA_POINTS[0].id };
  const { rerender } = render(<CaminataRegeneracionLayer {...props} bottomInsetRatio={.5} />);
  expect(map.fitBounds.mock.calls.at(-1)[1]).toMatchObject({ bottom: 424, left: 48 });
  rerender(<CaminataRegeneracionLayer {...props} bottomInsetRatio={.88} />);
  const padding = map.fitBounds.mock.calls.at(-1)[1];
  expect(padding.bottom).toBe(672);
  expect(padding.bottom + padding.top).toBeLessThan(800);
  rerender(<CaminataRegeneracionLayer {...props} bottomInsetPx={84} />);
  expect(map.fitBounds.mock.calls.at(-1)[1].bottom).toBe(108);
  expect(map.panTo).not.toHaveBeenCalled();
});

test('las dos jornadas mantienen todos los tramos y distinguen el relevo sin sumar un traslado', () => {
  const splitIndex = 16;
  const plan = { ...CAMINATA_PLANS.walking, id: 'two_days', legs: CAMINATA_LEGS.map((leg, index) => ({ ...leg, day: index < splitIndex ? 1 : 2 })) };
  const map = createMap();
  render(<CaminataRegeneracionLayer map={map} plan={plan} />);
  const coloredLines = screen.getAllByTestId('walking-path').map(node => JSON.parse(node.dataset.options)).filter(line => line.zIndex === 81);
  expect(coloredLines).toHaveLength(CAMINATA_LEGS.length);
  expect(coloredLines.slice(0, splitIndex).every(line => line.strokeColor === '#7B1528' && !line.strokeDasharray)).toBe(true);
  expect(coloredLines.slice(splitIndex).every(line => line.strokeColor === '#0F766E' && !line.strokeDasharray)).toBe(true);
  const boundary = CAMINATA_POINTS[splitIndex];
  const marker = screen.getByRole('button', { name: `Punto ${boundary.id}: ${boundary.name}` });
  expect(marker).toHaveClass('is-day-break');
  expect(marker).toHaveAttribute('title', `${boundary.name} · Fin día 1 · inicio día 2`);
  expect(screen.getByText('1 → 2')).toBeInTheDocument();
  expect(screen.getAllByRole('button')).toHaveLength(CAMINATA_POINTS.length);
});

test('arrastrar modifica solo el borrador y no reinicia la cámara ni guarda los tramos', () => {
  const map = createMap();
  const point = CAMINATA_POINTS[1];
  const original = JSON.stringify(CAMINATA_PLANS.walking);
  const onEditPosition = jest.fn(), onSelectPoint = jest.fn();
  const props = { map, plan: CAMINATA_PLANS.walking, selectedPointId: point.id, onSelectPoint, onEditPosition };
  const { rerender } = render(<CaminataRegeneracionLayer {...props} editingPoint={{ ...point }} />);
  expect(screen.queryByRole('button', { name: `Punto ${point.id}: ${point.name}` })).not.toBeInTheDocument();
  expect(screen.getByText('Ubicación en edición · arrastra el marcador')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Mover borrador del punto' }));
  expect(onEditPosition).toHaveBeenCalledWith({ lat: 19.732, lon: -98.964 });
  expect(onSelectPoint).not.toHaveBeenCalled();
  expect(JSON.stringify(CAMINATA_PLANS.walking)).toBe(original);
  rerender(<CaminataRegeneracionLayer {...props} editingPoint={{ ...point, lat: 19.732, lon: -98.964 }} />);
  expect(map.fitBounds).toHaveBeenCalledTimes(1);
  expect(JSON.parse(screen.getByRole('button', { name: 'Mover borrador del punto' }).dataset.position)).toEqual({ lat: 19.732, lng: -98.964 });
  rerender(<CaminataRegeneracionLayer {...props} editingPoint={null} />);
  expect(screen.queryByRole('button', { name: 'Mover borrador del punto' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: `Punto ${point.id}: ${point.name}` })).toBeEnabled();
  expect(map.fitBounds).toHaveBeenCalledTimes(1);
});

test('el editor bloquea el arrastre mientras recalcula y no representa coordenadas incompletas', () => {
  const map = createMap(), onEditPosition = jest.fn();
  const point = CAMINATA_POINTS[0];
  const { rerender } = render(<CaminataRegeneracionLayer map={map} editingPoint={point} editBusy onEditPosition={onEditPosition} />);
  expect(screen.getByRole('button', { name: 'Mover borrador del punto' })).toBeDisabled();
  expect(screen.getByText('Recalculando recorrido…')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Mover borrador del punto' }));
  expect(onEditPosition).not.toHaveBeenCalled();
  rerender(<CaminataRegeneracionLayer map={map} editingPoint={{ ...point, lat: '' }} onEditPosition={onEditPosition} />);
  expect(screen.queryByRole('button', { name: 'Mover borrador del punto' })).not.toBeInTheDocument();
  expect(screen.getAllByTestId('walking-path')).toHaveLength(CAMINATA_PLANS.mixed.legs.length * 2);
});

test('ver el marcador enfoca la ubicación del borrador actual sin seguir cada arrastre', () => {
  const map = createMap();
  const point = CAMINATA_POINTS[1];
  const props = { map, plan: CAMINATA_PLANS.walking, selectedPointId: point.id, onEditPosition: jest.fn() };
  const { rerender } = render(<CaminataRegeneracionLayer {...props} editingPoint={{ ...point }} focusRequest={0} />);
  const moved = { ...point, lat: 19.732, lon: -98.964 };
  rerender(<CaminataRegeneracionLayer {...props} editingPoint={moved} focusRequest={0} />);
  expect(map.fitBounds).toHaveBeenCalledTimes(1);
  rerender(<CaminataRegeneracionLayer {...props} editingPoint={moved} focusRequest={1} />);
  expect(map.fitBounds).toHaveBeenCalledTimes(2);
  const positions = map.fitBounds.mock.calls.at(-1)[0].points;
  expect(positions).toHaveLength(3);
  expect(positions).toContainEqual({ lat: moved.lat, lng: moved.lon });
  expect(positions).not.toContainEqual({ lat: point.lat, lng: point.lon });
  rerender(<CaminataRegeneracionLayer {...props} editingPoint={{ ...moved, lat: 19.733 }} focusRequest={1} />);
  expect(map.fitBounds).toHaveBeenCalledTimes(2);
});

test('cada jornada muestra y encuadra solo sus puntos y tramos, conservando el punto de enlace en ambas', () => {
  const map = createMap();
  const whole = CAMINATA_PLANS.two_days;
  const north = getCaminataDayView(whole, 1);
  const south = getCaminataDayView(whole, 2);
  const { rerender } = render(<CaminataRegeneracionLayer map={map} plan={north} />);
  const paths = () => screen.getAllByTestId('walking-path').map(node => JSON.parse(node.dataset.options)).filter(line => line.zIndex === 81);
  expect(paths()).toHaveLength(north.legs.length);
  expect(paths().every(line => line.strokeColor === '#7B1528')).toBe(true);
  expect(screen.queryByRole('button', { name: /Punto 30:/ })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Punto 12:/ })).toHaveAttribute('title', 'San Mateo Tecalco · Fin del día 1');
  const southernEnd = whole.points.at(-1);
  expect(map.fitBounds.mock.calls.at(-1)[0].points).not.toContainEqual({ lat: southernEnd.lat, lng: southernEnd.lon });
  rerender(<CaminataRegeneracionLayer map={map} plan={south} focusRequest={1} />);
  expect(paths()).toHaveLength(south.legs.length);
  expect(paths().every(line => line.strokeColor === '#0F766E')).toBe(true);
  expect(screen.queryByRole('button', { name: /Punto 1:/ })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Punto 12:/ })).toHaveAttribute('title', 'San Mateo Tecalco · Inicio del día 2');
  const northernStart = whole.points[0];
  expect(map.fitBounds.mock.calls.at(-1)[0].points).not.toContainEqual({ lat: northernStart.lat, lng: northernStart.lon });
  expect(map.fitBounds).toHaveBeenCalledTimes(2);
  rerender(<CaminataRegeneracionLayer map={map} plan={whole} focusRequest={2} />);
  expect(paths()).toHaveLength(32);
  expect(screen.getAllByRole('button')).toHaveLength(33);
});

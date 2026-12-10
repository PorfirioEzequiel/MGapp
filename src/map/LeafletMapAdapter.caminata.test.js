import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import L from 'leaflet';
import { GoogleMap, Polygon, Polyline } from './LeafletMapAdapter';
import CaminataRegeneracionLayer from './CaminataRegeneracionLayer';
import { CAMINATA_PLANS } from '../utils/caminataRegeneracion';

jest.mock('./territorialMapConfig', () => {
  const actual = jest.requireActual('./territorialMapConfig');
  return { ...actual, LEAFLET_BASEMAPS: Object.fromEntries(Object.entries(actual.LEAFLET_BASEMAPS).map(([key, value]) => [key, { ...value, vectorStyle: null }])) };
});

const path = [{ lat: 19.7, lng: -99 }, { lat: 19.71, lng: -98.99 }, { lat: 19.72, lng: -98.98 }];
let facade;
beforeAll(() => {
  L.Browser.svg = true; L.Browser.canvas = false;
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 800 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 600 });
});
beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { facade = null; jest.useRealTimers(); });

test('la línea abierta deja pasar los gestos y retirarla conserva los polígonos existentes', () => {
  const view = show => <GoogleMap center={path[0]} zoom={13} onLoad={map => { facade = map; }}>
    <Polygon paths={path} options={{ clickable: false, fillColor: '#7B1528' }} />
    {show && <Polyline path={path} options={{ clickable: false, strokeColor: '#7B1528', strokeWeight: 4, zIndex: 81 }} />}
  </GoogleMap>;
  const { rerender, unmount } = render(view(true));
  const map = facade._leaflet;
  let line, polygon;
  map.eachLayer(layer => {
    if (layer instanceof L.Polygon) polygon = layer;
    else if (layer instanceof L.Polyline) line = layer;
  });
  expect(line).toBeDefined();
  expect(line.options.interactive).toBe(false);
  expect(line.options.bubblingMouseEvents).toBe(false);
  expect(line.getLatLngs()).toHaveLength(3);
  expect(line._path.getAttribute('d')).not.toMatch(/z$/i);
  expect(map.dragging.enabled()).toBe(true);
  expect(map.touchZoom.enabled()).toBe(true);
  rerender(view(false));
  expect(map.hasLayer(line)).toBe(false);
  expect(map.hasLayer(polygon)).toBe(true);
  act(() => jest.advanceTimersByTime(40));
  unmount();
  expect(() => act(() => jest.advanceTimersByTime(1000))).not.toThrow();
});

test('al repetir efectos y cerrar el mapa se retiran todas las líneas sin callbacks tardíos', () => {
  const { unmount } = render(<React.StrictMode><GoogleMap center={path[0]} zoom={13} onLoad={map => { facade = map; }}>
    <Polyline path={path} options={{ clickable: false, strokeColor: '#fff', strokeWeight: 8, zIndex: 80 }} />
    <Polyline path={path} options={{ clickable: false, strokeColor: '#7B1528', strokeWeight: 4, zIndex: 81 }} />
  </GoogleMap></React.StrictMode>);
  const map = facade._leaflet;
  const lines = [];
  map.eachLayer(layer => { if (layer instanceof L.Polyline) lines.push(layer); });
  expect(lines).toHaveLength(2);
  act(() => jest.advanceTimersByTime(40));
  expect(lines.map(line => line.options.weight)).toEqual([8, 4]);
  unmount();
  expect(lines.every(line => !line._map)).toBe(true);
  expect(() => act(() => jest.advanceTimersByTime(1000))).not.toThrow();
});

test('el adaptador dibuja y retira el patrón discontinuo sin sustituir el mapa', () => {
  const view = dashed => <GoogleMap center={path[0]} zoom={13} onLoad={map => { facade = map; }}>
    <Polyline path={path} options={{ clickable: false, strokeColor: '#2563EB', strokeDasharray: dashed ? '8 8' : undefined }} />
  </GoogleMap>;
  const { rerender } = render(view(true));
  const map = facade._leaflet;
  let line;
  map.eachLayer(layer => { if (layer instanceof L.Polyline) line = layer; });
  expect(line._path).toHaveAttribute('stroke-dasharray', '8 8');
  rerender(view(false));
  expect(line._path).not.toHaveAttribute('stroke-dasharray');
  expect(facade._leaflet).toBe(map);
  expect(map.dragging.enabled()).toBe(true);
});

test('el botón numerado en el portal real selecciona el punto sin disparar el clic territorial', () => {
  const selectPoint = jest.fn(), selectSection = jest.fn();
  function RouteMap() {
    const [map, setMap] = React.useState(null);
    return <GoogleMap center={path[0]} zoom={13} onLoad={setMap} onClick={selectSection}>
      <CaminataRegeneracionLayer map={map} onSelectPoint={selectPoint} />
    </GoogleMap>;
  }
  const { unmount } = render(<RouteMap />);
  fireEvent.click(screen.getByRole('button', { name: 'Punto 1: San Juan Pueblo Nuevo' }));
  expect(selectPoint).toHaveBeenCalledWith('1');
  expect(selectSection).not.toHaveBeenCalled();
  unmount();
  expect(() => act(() => jest.advanceTimersByTime(1000))).not.toThrow();
});

test('cambiar el plan sustituye las líneas sin acumular rutas ni recrear el mapa', () => {
  function RouteMap({ plan }) {
    const [map, setMap] = React.useState(null);
    return <GoogleMap center={path[0]} zoom={13} onLoad={value => { facade = value; setMap(value); }}>
      <CaminataRegeneracionLayer map={map} plan={plan} />
    </GoogleMap>;
  }
  const { rerender, unmount } = render(<RouteMap plan={CAMINATA_PLANS.mixed} />);
  const map = facade._leaflet;
  const lines = () => {
    const result = [];
    map.eachLayer(layer => { if (layer instanceof L.Polyline) result.push(layer); });
    return result;
  };
  expect(lines()).toHaveLength(64);
  expect(lines().filter(line => line.options.dashArray)).toHaveLength(6);
  const oldLines = lines();
  rerender(<RouteMap plan={CAMINATA_PLANS.walking} />);
  expect(facade._leaflet).toBe(map);
  expect(lines()).toHaveLength(64);
  expect(lines().filter(line => line.options.dashArray)).toHaveLength(0);
  expect(oldLines.every(line => !map.hasLayer(line))).toBe(true);
  act(() => jest.advanceTimersByTime(1100));
  expect(map.dragging.enabled()).toBe(true);
  unmount();
  expect(() => act(() => jest.advanceTimersByTime(1000))).not.toThrow();
});

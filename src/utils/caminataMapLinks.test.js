import { getCaminataMapLinks } from './caminataMapLinks';
import route from '../data/caminataRegeneracion.json';

test('genera enlaces para todos los puntos sin clave ni datos distintos a sus referencias públicas', () => {
  for (const point of route.points) {
    const links = getCaminataMapLinks(point);
    const location = new URL(links.location);
    expect(location.origin).toBe('https://www.google.com');
    expect(location.pathname).toBe('/maps/search/');
    expect(location.searchParams.get('api')).toBe('1');
    expect(location.searchParams.get('query')).toBe(`${point.lat},${point.lon}`);
    expect(location.searchParams.has('key')).toBe(false);
    const panorama = new URL(links.streetView);
    expect(panorama.searchParams.get('map_action')).toBe('pano');
    expect(panorama.searchParams.get('viewpoint')).toBe(`${point.lat},${point.lon}`);
  }
});

test('mover un punto cambia ambos enlaces geográficos y volver al anterior los restaura', () => {
  const point = route.points[0];
  const original = getCaminataMapLinks(point);
  const edited = getCaminataMapLinks({ ...point, lat: String(point.lat + .00012), lon: point.lon - .0001 });
  expect(edited.location).not.toBe(original.location);
  expect(edited.streetView).not.toBe(original.streetView);
  expect(getCaminataMapLinks({ ...point })).toEqual(original);
});

test('rechaza coordenadas incompletas o no numéricas, y conserva coordenadas cero válidas', () => {
  ['', ' ', null, undefined, true, {}, NaN, Infinity, '19,7', 'not a coordinate'].forEach(value => {
    expect(getCaminataMapLinks({ ...route.points[0], lat: value })).toBeNull();
    expect(getCaminataMapLinks({ ...route.points[0], lon: value })).toBeNull();
  });
  expect(getCaminataMapLinks({ lat: 91, lon: 0 })).toBeNull();
  expect(getCaminataMapLinks({ lat: 0, lon: -181 })).toBeNull();
  expect(new URL(getCaminataMapLinks({ lat: 0, lon: 0 }).location).searchParams.get('query')).toBe('0,0');
});

test('la búsqueda por nombre se codifica como texto y se mantiene separada del pin exacto', () => {
  const point = { ...route.points[0], name: 'Plaza & Iglesia #1', reference: 'Av. 5 de Mayo / centro' };
  const links = getCaminataMapLinks(point);
  const search = new URL(links.placeSearch);
  expect(search.searchParams.get('query')).toBe('Plaza & Iglesia #1, Av. 5 de Mayo / centro, Tecámac, Estado de México');
  expect(search.hash).toBe('');
  expect([...search.searchParams.keys()]).toEqual(['api', 'query']);
  expect(links.placeSearch).not.toBe(links.location);
  expect(getCaminataMapLinks({ ...point, name: '', reference: '' }).placeSearch).toBeNull();
});

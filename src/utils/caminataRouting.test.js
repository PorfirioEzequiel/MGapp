import { CAMINATA_PLANS } from './caminataRegeneracion';

let recalculateCaminataPoint;
let validateCaminataPointDraft;
const originalFetch = global.fetch;
const draft = { ...CAMINATA_PLANS.walking.points.find(point => point.id === '18') };
const moved = { ...draft, lat: draft.lat + .0001 };
const responseFor = (url, mode) => {
  const coords = url.split('/').pop().split('?')[0].split(';').map(pair => pair.split(',').map(Number));
  return { code: 'Ok', routes: [{ distance: 1000, duration: 180, geometry: { type: 'LineString', coordinates: coords },
    legs: [{ steps: [{ mode: mode || (url.includes('routed-foot') ? 'walking' : 'driving') }] }] }],
  waypoints: [{ distance: 5 }, { distance: 5 }] };
};

beforeEach(() => {
  jest.resetModules();
  ({ recalculateCaminataPoint, validateCaminataPointDraft } = require('./caminataRouting'));
  jest.useFakeTimers();
  global.fetch = jest.fn(url => Promise.resolve({ ok: true, json: async () => responseFor(url) }));
});
afterEach(() => { global.fetch = originalFetch; jest.useRealTimers(); });
async function finish(promise) {
  promise.catch(() => {});
  for (let step = 0; step < 5; step += 1) {
    for (let micro = 0; micro < 25; micro += 1) await Promise.resolve();
    jest.advanceTimersByTime(1050);
  }
  return promise;
}

test('texto local no consulta rutas; valida campos sin permitir coordenadas vacías o fuera del municipio', async () => {
  const result = await recalculateCaminataPoint({ pointId: draft.id, draft: { ...draft, name: 'Nueva referencia' }, plans: CAMINATA_PLANS });
  expect(result.point.name).toBe('Nueva referencia');
  expect(result.walkingLegs).toEqual({});
  expect(global.fetch).not.toHaveBeenCalled();
  ['', '  ', null, true, NaN, Infinity, '19.6;malicioso'].forEach(value => expect(() => validateCaminataPointDraft({ ...draft, lat: value })).toThrow());
  expect(() => validateCaminataPointDraft({ ...draft, lon: 0 })).toThrow(/Tecámac/);
  expect(() => validateCaminataPointDraft({ ...draft, id: '__proto__' })).toThrow();
});

test('mover un punto recalcula ambas conexiones peatonales y únicamente su conexión vehicular; no muta la base', async () => {
  const before = JSON.stringify(CAMINATA_PLANS);
  const result = await finish(recalculateCaminataPoint({ pointId: moved.id, draft: moved, plans: CAMINATA_PLANS }));
  expect(Object.keys(result.walkingLegs)).toEqual(['16:18', '18:20']);
  expect(Object.keys(result.vehicleLegs)).toEqual(['16:18']);
  expect(result.walkingLegs['16:18'].km).toBeCloseTo(1.01);
  expect(result.walkingLegs['16:18'].walk_min).toBeCloseTo(1.01 / 3.5 * 60);
  expect(result.vehicleLegs['16:18'].drive_min).toBe(3);
  expect(result.vehicleLegs['16:18'].access_meters).toBe(10);
  expect(global.fetch).toHaveBeenCalledTimes(3);
  expect(global.fetch.mock.calls[0][0]).toMatch(/^https:\/\/routing.openstreetmap.de\/routed-foot\//);
  expect(global.fetch.mock.calls[2][0]).toMatch(/routed-car/);
  expect(global.fetch.mock.calls[0][1].credentials).toBe('omit');
  expect(global.fetch.mock.calls.some(([url]) => url.includes(draft.name))).toBe(false);
  expect(JSON.stringify(CAMINATA_PLANS)).toBe(before);
});

test('rechaza una respuesta de auto al pedir ruta peatonal y nunca inventa una línea recta', async () => {
  global.fetch.mockImplementation(url => Promise.resolve({ ok: true, json: async () => responseFor(url, 'driving') }));
  await expect(finish(recalculateCaminataPoint({ pointId: moved.id, draft: moved, plans: CAMINATA_PLANS }))).rejects.toThrow(/tipo solicitado/);
});

test('rechaza acceso lejano, geometría inválida y caída del servicio sin devolver cambios parciales', async () => {
  global.fetch.mockImplementation(url => Promise.resolve({ ok: true, json: async () => ({ ...responseFor(url), waypoints: [{ distance: 900 }, { distance: 0 }] }) }));
  await expect(finish(recalculateCaminataPoint({ pointId: moved.id, draft: moved, plans: CAMINATA_PLANS }))).rejects.toThrow(/lejos/);
  global.fetch.mockResolvedValue({ ok: true, json: async () => ({ code: 'NoRoute' }) });
  await expect(finish(recalculateCaminataPoint({ pointId: moved.id, draft: moved, plans: CAMINATA_PLANS }))).rejects.toThrow(/trazo válido/);
  global.fetch.mockResolvedValue({ ok: false });
  await expect(finish(recalculateCaminataPoint({ pointId: moved.id, draft: moved, plans: CAMINATA_PLANS }))).rejects.toThrow(/no está disponible/);
});

test('respeta un segundo entre peticiones y permite cancelar antes de la siguiente', async () => {
  const controller = new AbortController();
  const pending = recalculateCaminataPoint({ pointId: moved.id, draft: moved, plans: CAMINATA_PLANS, signal: controller.signal });
  pending.catch(() => {});
  for (let micro = 0; micro < 30; micro += 1) await Promise.resolve();
  expect(global.fetch).toHaveBeenCalledTimes(1);
  jest.advanceTimersByTime(900);
  for (let micro = 0; micro < 30; micro += 1) await Promise.resolve();
  expect(global.fetch).toHaveBeenCalledTimes(1);
  controller.abort();
  await expect(pending).rejects.toHaveProperty('name', 'AbortError');
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

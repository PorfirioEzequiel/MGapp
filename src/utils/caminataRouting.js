import original from '../data/caminataRegeneracion.json';
import vehicle from '../data/caminataRegeneracionAuto.json';

const POINT_IDS = new Set(original.points.map(point => point.id));
const BASE_URL = 'https://routing.openstreetmap.de';
const WALK_SPEED = original.assumptions.speed_kmh;
const CAR_SPEED = vehicle.metadata.estimated_speed_kmh;
let requestQueue = Promise.resolve();
let lastRequestAt = 0;

const abortError = () => new DOMException('Edición cancelada.', 'AbortError');
const checkAbort = signal => { if (signal?.aborted) throw abortError(); };

// Public itinerary locations only. These bounds include Tecámac and its accesses.
export function validateCaminataPointDraft(draft) {
  if (!draft || !POINT_IDS.has(draft.id)) throw new Error('Selecciona un punto del recorrido.');
  const name = typeof draft.name === 'string' ? draft.name.trim() : '';
  const reference = typeof draft.reference === 'string' ? draft.reference.trim() : '';
  if (!name || name.length > 120) throw new Error('Escribe un nombre de entre 1 y 120 caracteres.');
  if (!reference || reference.length > 500) throw new Error('Escribe una referencia de entre 1 y 500 caracteres.');
  const numericCoordinate = value => (typeof value === 'number' || typeof value === 'string') && String(value).trim() !== '' && Number.isFinite(Number(value));
  if (!numericCoordinate(draft.lat) || !numericCoordinate(draft.lon)) throw new Error('Escribe una latitud y longitud válidas.');
  const lat = Number(draft.lat);
  const lon = Number(draft.lon);
  if (lat < 19.45 || lat > 19.95 || lon < -99.2 || lon > -98.7) throw new Error('Ubica el punto dentro de Tecámac o sus accesos cercanos.');
  return { id: draft.id, name, reference, lat, lon };
}

function waitForRequestSlot(signal) {
  checkAbort(signal);
  const delay = Math.max(0, 1050 - (Date.now() - lastRequestAt));
  if (!delay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const aborted = () => { clearTimeout(timer); reject(abortError()); };
    const timer = setTimeout(() => { signal?.removeEventListener('abort', aborted); resolve(); }, delay);
    signal?.addEventListener('abort', aborted, { once: true });
  });
}

// One request per second across edits; never send names, credentials or user records.
function fetchRoute(url, signal) {
  const run = requestQueue.catch(() => {}).then(async () => {
    await waitForRequestSlot(signal);
    checkAbort(signal);
    lastRequestAt = Date.now();
    const response = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'strict-origin-when-cross-origin' });
    if (!response.ok) throw new Error('El servicio de rutas no está disponible. Intenta guardar de nuevo.');
    return response.json();
  });
  requestQueue = run.catch(() => {});
  return run;
}

function readRoute(data, mode) {
  const result = data?.routes?.[0];
  const coordinates = result?.geometry?.coordinates;
  const validNumber = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
  if (data?.code !== 'Ok' || !validNumber(result?.distance) || !validNumber(result?.duration)
    || result?.geometry?.type !== 'LineString' || !Array.isArray(coordinates) || coordinates.length < 2
    || coordinates.length > 30000 || !coordinates.every(pair => Array.isArray(pair) && pair.length >= 2 && Number.isFinite(pair[0]) && Number.isFinite(pair[1]) && pair[1] >= 19.4 && pair[1] <= 20 && pair[0] >= -99.3 && pair[0] <= -98.6)) {
    throw new Error('No se encontró un trazo válido para esa ubicación. Acerca el punto a una calle.');
  }
  const expectedMode = mode === 'walk' ? 'walking' : 'driving';
  const steps = result.legs?.flatMap(leg => leg.steps || []);
  if (!steps?.length || steps.some(step => step.mode !== expectedMode)) throw new Error('El servicio no devolvió una ruta del tipo solicitado. Conservamos el recorrido anterior.');
  const waypoints = data.waypoints;
  const maxAccess = mode === 'walk' ? 100 : 150;
  if (!Array.isArray(waypoints) || waypoints.length !== 2 || waypoints.some(point => !validNumber(point.distance) || point.distance > maxAccess)) {
    throw new Error('El punto queda lejos de una calle accesible para este tramo. Acércalo y vuelve a guardar.');
  }
  return { result, coords: coordinates.map(([lon, lat]) => [lat, lon]), accessMeters: waypoints.reduce((sum, point) => sum + point.distance, 0) };
}

async function updateLeg(leg, pointsById, mode, signal) {
  const from = pointsById.get(leg.from_id);
  const to = pointsById.get(leg.to_id);
  const profile = mode === 'walk' ? 'foot' : 'car';
  const radius = mode === 'walk' ? 100 : 150;
  const coordinates = `${from.lon},${from.lat};${to.lon},${to.lat}`;
  const url = `${BASE_URL}/routed-${profile}/route/v1/${mode === 'walk' ? 'foot' : 'driving'}/${coordinates}?overview=full&geometries=geojson&steps=true&radiuses=${radius};${radius}`;
  const { result, coords, accessMeters } = readRoute(await fetchRoute(url, signal), mode);
  checkAbort(signal);
  const common = { from_id: from.id, to_id: to.id, coords, updated_locally: true, source: 'OSRM / FOSSGIS', source_url: BASE_URL };
  if (mode === 'walk') {
    const km = (result.distance + accessMeters) / 1000;
    return { ...common, km, walk_min: km / WALK_SPEED * 60, estimated_access_meters: accessMeters,
      coords: [[from.lat, from.lon], ...coords, [to.lat, to.lon]] };
  }
  const km = result.distance / 1000;
  return { ...common, km, drive_min: Math.max(result.duration / 60, km / CAR_SPEED * 60),
    source_duration_min: result.duration / 60, access_meters: accessMeters, access_min: accessMeters / 1000 / WALK_SPEED * 60 };
}

/** Resolve every affected leg before the hook commits any draft. Never approximate a failed route with a straight line. */
export async function recalculateCaminataPoint({ pointId, draft, plans, signal }) {
  const point = validateCaminataPointDraft({ ...draft, id: pointId });
  const current = plans.walking.points.find(item => item.id === pointId);
  if (!current) throw new Error('No se encontró el punto del recorrido.');
  checkAbort(signal);
  if (point.lat === current.lat && point.lon === current.lon) return { point: { ...point, quality: current.quality }, walkingLegs: {}, vehicleLegs: {} };

  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  let timedOut = false;
  const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, 30000);
  try {
    const pointsById = new Map(plans.walking.points.map(item => [item.id, item.id === pointId ? point : item]));
    const touchesPoint = leg => leg.from_id === pointId || leg.to_id === pointId;
    const walkingLegs = {};
    const vehicleLegs = {};
    for (const leg of plans.walking.legs.filter(touchesPoint)) {
      walkingLegs[`${leg.from_id}:${leg.to_id}`] = await updateLeg(leg, pointsById, 'walk', controller.signal);
    }
    for (const leg of plans.mixed.legs.filter(leg => touchesPoint(leg) && leg.mode === 'car')) {
      vehicleLegs[`${leg.from_id}:${leg.to_id}`] = await updateLeg(leg, pointsById, 'car', controller.signal);
    }
    checkAbort(signal);
    return { point: { ...point, quality: 'Ubicación ajustada localmente; confirmar el acceso en campo.' }, walkingLegs, vehicleLegs };
  } catch (error) {
    if (timedOut) throw new Error('El recálculo tardó demasiado. Se conserva la ubicación anterior; intenta de nuevo.');
    if (error.name === 'AbortError') throw error;
    if (error instanceof TypeError) throw new Error('No se pudo conectar al servicio de rutas. Revisa tu conexión e intenta de nuevo.');
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}

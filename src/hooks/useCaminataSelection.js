import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CAMINATA_PLANS, buildCaminataPlans, getCaminataDayView, isCaminataStartTime } from '../utils/caminataRegeneracion';
import { recalculateCaminataPoint, validateCaminataPointDraft } from '../utils/caminataRouting';

export const CAMINATA_STORAGE_KEY = 'mgapp:caminata-planner:v1';
const EMPTY_OVERRIDES = { points: {}, walkingLegs: {}, vehicleLegs: {} };
const DEFAULT_TIMES = ['08:00', '08:00'];
const keyFor = leg => `${leg.from_id}:${leg.to_id}`;
const isRecord = value => value && typeof value === 'object' && !Array.isArray(value);
const isNumber = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;

function validateLegCache(value, baseLeg, vehicle) {
  if (!isRecord(value) || value.from_id !== baseLeg.from_id || value.to_id !== baseLeg.to_id
    || !isNumber(value.km) || value.km > 500
    || !Array.isArray(value.coords) || value.coords.length < 2 || value.coords.length > 100000
    || !value.coords.every(pair => Array.isArray(pair) && pair.length === 2
      && pair.every(Number.isFinite) && pair[0] >= 19.3 && pair[0] <= 20.1 && pair[1] >= -99.4 && pair[1] <= -98.5)) {
    throw new Error('Trazo local inválido');
  }
  const fields = vehicle ? ['drive_min', 'access_min', 'access_meters', 'source_duration_min'] : ['walk_min'];
  if (!fields.every(field => isNumber(value[field]))) throw new Error('Duración local inválida');
  // Store route facts only, never arbitrary objects supplied through browser storage.
  return {
    from_id: baseLeg.from_id, to_id: baseLeg.to_id, km: value.km,
    coords: value.coords, ...Object.fromEntries(fields.map(field => [field, value[field]])),
    streets: Array.isArray(value.streets) ? value.streets.filter(item => typeof item === 'string').slice(0, 300) : [],
  };
}

function validateOverrides(value) {
  if (!isRecord(value) || !isRecord(value.points) || !isRecord(value.walkingLegs) || !isRecord(value.vehicleLegs)) {
    throw new Error('Ajustes locales inválidos');
  }
  const points = {};
  Object.entries(value.points).forEach(([id, point]) => {
    if (!CAMINATA_PLANS.walking.points.some(item => item.id === id)) throw new Error('Punto desconocido');
    const normalized = validateCaminataPointDraft({ ...point, id });
    points[id] = { name: normalized.name, reference: normalized.reference, lat: normalized.lat, lon: normalized.lon, quality: 'Referencia ajustada localmente; acceso por verificar' };
  });
  const walkingLegs = {};
  const vehicleLegs = {};
  [['walkingLegs', walkingLegs, CAMINATA_PLANS.walking.legs, false],
    ['vehicleLegs', vehicleLegs, CAMINATA_PLANS.mixed.legs.filter(leg => leg.mode === 'car'), true]].forEach(([field, target, candidates, vehicle]) => {
    Object.entries(value[field]).forEach(([key, leg]) => {
      const original = candidates.find(item => keyFor(item) === key);
      if (!original) throw new Error('Conexión desconocida');
      target[key] = validateLegCache(leg, original, vehicle);
    });
  });
  // Never restore moved markers together with their old unchanged road geometry.
  Object.entries(points).forEach(([id, point]) => {
    const original = CAMINATA_PLANS.walking.points.find(item => item.id === id);
    if (point.lat === original.lat && point.lon === original.lon) return;
    CAMINATA_PLANS.walking.legs.filter(leg => leg.from_id === id || leg.to_id === id).forEach(leg => {
      if (!walkingLegs[keyFor(leg)]) throw new Error('Falta recalcular un tramo');
    });
    CAMINATA_PLANS.mixed.legs.filter(leg => leg.mode === 'car' && (leg.from_id === id || leg.to_id === id)).forEach(leg => {
      if (!vehicleLegs[keyFor(leg)]) throw new Error('Falta recalcular un traslado');
    });
  });
  return { points, walkingLegs, vehicleLegs };
}

function readLocalPlanner() {
  try {
    const raw = window.localStorage.getItem(CAMINATA_STORAGE_KEY);
    if (!raw) return { overrides: EMPTY_OVERRIDES, startTimes: DEFAULT_TIMES, warning: '' };
    const parsed = JSON.parse(raw);
    if (parsed.version !== 1) throw new Error('Versión incompatible');
    return {
      overrides: validateOverrides(parsed.overrides),
      startTimes: DEFAULT_TIMES.map((fallback, index) => isCaminataStartTime(parsed.startTimes?.[index]) ? parsed.startTimes[index] : fallback),
      warning: '',
    };
  } catch {
    return { overrides: EMPTY_OVERRIDES, startTimes: DEFAULT_TIMES, warning: 'No se pudieron recuperar los ajustes locales. Se muestra el recorrido original.' };
  }
}

// Local to this route and browser; never modifies territorial assignments or SM locations.
export default function useCaminataSelection({ canEdit = false } = {}) {
  const [initial] = useState(readLocalPlanner);
  const [overrides, setOverrides] = useState(initial.overrides);
  const [startTimes, setStartTimes] = useState(initial.startTimes);
  const [storageWarning, setStorageWarning] = useState(initial.warning);
  const [selectedPointId, setSelectedPointId] = useState(null);
  const [focusRequest, setFocusRequest] = useState(0);
  const [routeMode, setRouteMode] = useState('mixed');
  const [activeDay, setActiveDay] = useState('all');
  const [editingPoint, setEditingPoint] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef({ id: 0, controller: null });
  const busyRef = useRef(false);
  const lastSaved = useRef({ overrides: initial.overrides, startTimes: initial.startTimes });
  const plans = useMemo(() => buildCaminataPlans(overrides), [overrides]);
  const fullPlan = plans[routeMode];
  const plan = useMemo(() => getCaminataDayView(fullPlan, activeDay), [fullPlan, activeDay]);

  useEffect(() => {
    // Rebalancing after a saved edit can move the selected point into the other day.
    // Keep the requested day in view and clear a selection that is no longer visible.
    if (!editingPoint && selectedPointId && !plan.points.some(point => point.id === selectedPointId)) {
      setSelectedPointId(null);
    }
  }, [plan, selectedPointId, editingPoint]);

  useEffect(() => {
    const pointsChanged = overrides !== lastSaved.current.overrides;
    const timesChanged = startTimes !== lastSaved.current.startTimes;
    if (!pointsChanged && !timesChanged) return;
    try {
      // A time-only edit (including an SP view) must preserve point adjustments
      // another tab saved after this hook mounted, and vice versa.
      const latest = readLocalPlanner();
      const samePoints = latest.warning || JSON.stringify(latest.overrides) === JSON.stringify(validateOverrides(overrides));
      const next = {
        overrides: pointsChanged || samePoints ? overrides : latest.overrides,
        startTimes: timesChanged || latest.warning ? startTimes : latest.startTimes,
      };
      window.localStorage.setItem(CAMINATA_STORAGE_KEY, JSON.stringify({ version: 1, ...next }));
      lastSaved.current = next;
      if (next.overrides !== overrides) setOverrides(next.overrides);
      if (next.startTimes !== startTimes) setStartTimes(next.startTimes);
      setStorageWarning('');
    } catch {
      setStorageWarning('Los cambios funcionan en esta sesión, pero el navegador no pudo guardarlos para después.');
    }
  }, [overrides, startTimes]);

  useEffect(() => () => {
    request.current.controller?.abort();
    request.current.id += 1;
  }, []);

  const cancelEdit = useCallback(() => {
    request.current.controller?.abort();
    request.current.id += 1;
    busyRef.current = false;
    setBusy(false);
    setEditingPoint(null);
    setError('');
  }, []);
  const selectPoint = useCallback(id => {
    if (busyRef.current || (id !== null && !plan.points.some(point => point.id === id))) return;
    setSelectedPointId(id);
    setFocusRequest(value => value + 1);
    setEditingPoint(current => current?.id === id ? current : null);
    setError('');
  }, [plan]);
  const showAll = useCallback(() => selectPoint(null), [selectPoint]);
  const changeRouteMode = useCallback(mode => {
    if (busyRef.current || editingPoint || !CAMINATA_PLANS[mode]) return;
    setRouteMode(mode);
    setActiveDay('all');
    setFocusRequest(value => value + 1);
  }, [editingPoint]);
  const changeDay = useCallback(day => {
    if (busyRef.current || editingPoint || routeMode !== 'two_days' || !['all', 1, 2].includes(day)) return;
    setActiveDay(day);
    setSelectedPointId(null);
    setFocusRequest(value => value + 1);
    setError('');
  }, [editingPoint, routeMode]);
  const changeStartTime = useCallback((dayIndex, value) => {
    if (![0, 1].includes(dayIndex) || !isCaminataStartTime(value)) return;
    setStartTimes(current => current.map((time, index) => index === dayIndex ? value : time));
  }, []);
  const beginEdit = useCallback(id => {
    if (!canEdit || busyRef.current) return;
    const point = plan.points.find(item => item.id === id);
    if (!point) return;
    setSelectedPointId(id);
    setFocusRequest(value => value + 1);
    setEditingPoint({ id, name: point.name, reference: point.reference, lat: point.lat, lon: point.lon });
    setError('');
  }, [canEdit, plan]);
  const updateDraft = useCallback(patch => {
    if (!canEdit || busyRef.current || !isRecord(patch)) return;
    const fields = ['name', 'reference', 'lat', 'lon'];
    setEditingPoint(current => current ? { ...current, ...Object.fromEntries(Object.entries(patch).filter(([key]) => fields.includes(key))) } : null);
    setError('');
  }, [canEdit]);
  const saveEdit = useCallback(async () => {
    if (!canEdit || busyRef.current || !editingPoint) return false;
    const controller = new AbortController();
    const requestId = request.current.id + 1;
    request.current = { id: requestId, controller };
    busyRef.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await recalculateCaminataPoint({ pointId: editingPoint.id, draft: editingPoint, plans, signal: controller.signal });
      if (request.current.id !== requestId || controller.signal.aborted) return false;
      setOverrides(current => ({
        points: { ...current.points, [editingPoint.id]: result.point },
        walkingLegs: { ...current.walkingLegs, ...result.walkingLegs },
        vehicleLegs: { ...current.vehicleLegs, ...result.vehicleLegs },
      }));
      setEditingPoint(null);
      setFocusRequest(value => value + 1);
      return true;
    } catch (failure) {
      if (request.current.id === requestId && !controller.signal.aborted) {
        setError(failure?.message || 'No se pudo recalcular el recorrido. Conservamos el punto anterior.');
      }
      return false;
    } finally {
      if (request.current.id === requestId) {
        busyRef.current = false;
        setBusy(false);
        request.current.controller = null;
      }
    }
  }, [canEdit, editingPoint, plans]);
  const resetCustomPoints = useCallback(() => {
    if (!canEdit || busyRef.current) return;
    cancelEdit();
    setOverrides(EMPTY_OVERRIDES);
    setFocusRequest(value => value + 1);
  }, [canEdit, cancelEdit]);

  return {
    selectedPointId, focusRequest, selectPoint, showAll, routeMode, changeRouteMode,
    plan, fullPlan, activeDay, changeDay, startTimes, changeStartTime, canEdit,
    editingPoint, beginEdit, updateDraft, cancelEdit, saveEdit, busy, error,
    hasCustomPoints: Object.keys(overrides.points).length > 0, resetCustomPoints, storageWarning,
  };
}

import route from '../data/caminataRegeneracion.json';
import vehicleRoute from '../data/caminataRegeneracionAuto.json';

export const CAMINATA_MODE = 'caminata_regeneracion';
const connectionKey = leg => `${leg.from_id}:${leg.to_id}`;
const vehicleByConnection = new Map(vehicleRoute.connections.map(leg => [connectionKey(leg), leg]));

function summarize(points, legs) {
  const driving = legs.filter(leg => leg.mode === 'car');
  const walking = legs.filter(leg => leg.mode === 'walk');
  const accessKm = driving.reduce((sum, leg) => sum + leg.access_meters / 1000, 0);
  const accessMinutes = driving.reduce((sum, leg) => sum + leg.access_min, 0);
  // The walking totals already include access walks; never add them twice.
  const walkingKm = walking.reduce((sum, leg) => sum + leg.km, 0) + accessKm;
  const walkingMinutes = walking.reduce((sum, leg) => sum + leg.travel_min, 0) + accessMinutes;
  const drivingKm = driving.reduce((sum, leg) => sum + leg.km, 0);
  const drivingMinutes = driving.reduce((sum, leg) => sum + leg.drive_min, 0);
  return {
    totalKm: walkingKm + drivingKm, walkingKm, drivingKm, walkingMinutes, drivingMinutes,
    accessKm, accessMinutes, totalMinutes: walkingMinutes + drivingMinutes,
    minTotalMinutes: walkingKm / Math.max(...route.assumptions.band_kmh) * 60 + drivingMinutes,
    maxTotalMinutes: walkingKm / Math.min(...route.assumptions.band_kmh) * 60 + drivingMinutes,
    stopMinutes: 0, bufferMinutes: 0, stopCount: 0, carLegCount: driving.length,
    speedKmh: route.assumptions.speed_kmh,
    drivingSpeedKmh: vehicleRoute.metadata.estimated_speed_kmh,
    pointCount: points.length,
    originalPointCount: new Set(points.map(point => parseInt(point.id, 10))).size,
  };
}

function accumulatePoints(points, legs) {
  let elapsedMinutes = 0;
  let cumulativeKm = 0;
  return points.map((point, index) => {
    const incoming = legs[index - 1];
    if (incoming) {
      elapsedMinutes += incoming.travel_min;
      cumulativeKm += incoming.km + incoming.access_meters / 1000;
    }
    return { ...point, stop_min: 0, arrivalMinutes: elapsedMinutes, cumulativeKm };
  });
}

function createDay(id, label, points, legs) {
  const dayPoints = accumulatePoints(points, legs);
  return { id, label, points: dayPoints, legs, summary: summarize(dayPoints, legs) };
}

function createPlan(id, orderedPoints, legs) {
  const points = accumulatePoints(orderedPoints, legs);
  const summary = summarize(points, legs);
  return { id, points, legs, summary, days: [createDay(1, 'Jornada completa', points, legs)] };
}

function splitWalkingPlan(walking) {
  const { points, summary } = walking;
  let splitIndex = 1;
  let bestDifference = Infinity;
  points.slice(1, -1).forEach((point, index) => {
    // Keep the Centro references together rather than ending mid-cluster.
    if (['10a', '10b', '10c'].includes(point.id)) return;
    const difference = Math.abs(summary.totalMinutes - 2 * point.arrivalMinutes);
    if (difference < bestDifference) {
      bestDifference = difference;
      splitIndex = index + 1;
    }
  });
  const legs = walking.legs.map((leg, index) => ({ ...leg, day: index < splitIndex ? 1 : 2 }));
  // Both days share their meeting point; each connection belongs to exactly one day.
  const days = [
    createDay(1, 'Día 1 · Norte', points.slice(0, splitIndex + 1), legs.slice(0, splitIndex)),
    createDay(2, 'Día 2 · Centro y sur', points.slice(splitIndex), legs.slice(splitIndex)),
  ];
  return { ...walking, id: 'two_days', legs, days, splitPointId: points[splitIndex].id };
}

/** Derive every view from the same local points and connection overrides. */
export function buildCaminataPlans(overrides = {}) {
  const pointsById = new Map(route.points.map(point => [point.id, {
    ...point, ...overrides.points?.[point.id], id: point.id,
  }]));
  const orderedPoints = route.order.map((id, index) => ({ ...pointsById.get(id), sequence: index + 1 }));
  const walkingLegs = route.legs.map(original => {
    const leg = { ...original, ...overrides.walkingLegs?.[connectionKey(original)] };
    return {
      ...leg, from_id: original.from_id, to_id: original.to_id,
      mode: 'walk', walk_km: leg.km, travel_min: leg.walk_min,
      access_min: 0, access_meters: 0, stop_min: 0,
    };
  });
  // Only the six researched long connections switch to a vehicle.
  const mixedLegs = walkingLegs.map(leg => {
    const originalVehicle = vehicleByConnection.get(connectionKey(leg));
    if (!originalVehicle) return leg;
    const vehicle = { ...originalVehicle, ...overrides.vehicleLegs?.[connectionKey(leg)] };
    return {
      ...leg, ...vehicle, from_id: leg.from_id, to_id: leg.to_id,
      mode: 'car', walk_km: leg.km, walk_min: leg.walk_min,
      travel_min: vehicle.drive_min + vehicle.access_min, stop_min: 0,
    };
  });
  const walking = createPlan('walking', orderedPoints, walkingLegs);
  return {
    walking,
    mixed: createPlan('mixed', orderedPoints, mixedLegs),
    two_days: splitWalkingPlan(walking),
  };
}

export const CAMINATA_PLANS = buildCaminataPlans();
export const CAMINATA_POINTS = CAMINATA_PLANS.walking.points;
export const CAMINATA_LEGS = CAMINATA_PLANS.walking.legs;
export const CAMINATA_SUMMARY = CAMINATA_PLANS.walking.summary;
export const CAMINATA_METADATA = route.metadata;
export const CAMINATA_AUTO_METADATA = vehicleRoute.metadata;

/** Keep day-scoped statistics, points and geometry together without changing the full plan. */
export function getCaminataDayView(plan, activeDay = 'all') {
  if (plan.id !== 'two_days' || ![1, 2].includes(activeDay)) return plan;
  const day = plan.days.find(item => item.id === activeDay);
  if (!day) return plan;
  const points = day.points.map((point, index) => ({
    ...point,
    originalSequence: point.originalSequence ?? point.sequence,
    sequence: index + 1,
  }));
  return {
    ...plan, activeDay, points, legs: day.legs, summary: day.summary,
    days: [{ ...day, points }],
  };
}

export function isCaminataStartTime(value) {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function formatCaminataClock(value) {
  const minutes = Math.max(0, Math.round(Number(value) || 0));
  const dayOffset = Math.floor(minutes / 1440);
  const time = `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  return `${time}${dayOffset ? ` (+${dayOffset} ${dayOffset === 1 ? 'día' : 'días'})` : ''}`;
}

export function getCaminataSchedule(plan, startTimes = ['08:00', '08:00']) {
  return {
    ...plan,
    days: plan.days.map(day => {
      // A filtered second day remains day 2; array position must not select day 1's clock.
      const value = isCaminataStartTime(startTimes[day.id - 1]) ? startTimes[day.id - 1] : '08:00';
      const [hours, minutes] = value.split(':').map(Number);
      const startMinutes = hours * 60 + minutes;
      const endMinutes = startMinutes + day.summary.totalMinutes;
      return {
        ...day, startMinutes, endMinutes,
        startTime: formatCaminataClock(startMinutes), endTime: formatCaminataClock(endMinutes),
        points: day.points.map(point => ({ ...point, arrivalTime: formatCaminataClock(startMinutes + point.arrivalMinutes) })),
      };
    }),
  };
}

export function formatWalkMinutes(value) {
  const numeric = Number(value) || 0;
  if (numeric > 0 && numeric < 1) return '<1 min';
  const minutes = Math.max(0, Math.round(numeric));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours} h${rest ? ` ${String(rest).padStart(2, '0')} min` : ''}` : `${rest} min`;
}

export function formatWalkKm(value) {
  return `${Number(value).toLocaleString('es-MX', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} km`;
}

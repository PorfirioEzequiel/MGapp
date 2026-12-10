import {
  CAMINATA_POINTS, CAMINATA_LEGS, CAMINATA_SUMMARY, CAMINATA_PLANS,
  formatWalkMinutes, formatWalkKm, buildCaminataPlans, getCaminataSchedule, getCaminataDayView, isCaminataStartTime,
} from './caminataRegeneracion';

describe('itinerario aprobado de Caminata de regeneración', () => {
  test('incluye los 30 puntos originales, las cuatro referencias de Centro y un tramo por enlace', () => {
    expect(CAMINATA_POINTS).toHaveLength(33);
    expect(new Set(CAMINATA_POINTS.map(point => point.id)).size).toBe(33);
    expect(new Set(CAMINATA_POINTS.map(point => parseInt(point.id, 10)))).toEqual(new Set(Array.from({ length: 30 }, (_, i) => i + 1)));
    expect(CAMINATA_POINTS.filter(point => point.id.startsWith('10')).map(point => point.id)).toEqual(['10a', '10b', '10c', '10d']);
    expect(CAMINATA_LEGS).toHaveLength(32);
    Object.values(CAMINATA_PLANS).forEach(plan => {
      plan.legs.forEach((leg, index) => {
        expect(leg.from_id).toBe(plan.points[index].id);
        expect(leg.to_id).toBe(plan.points[index + 1].id);
        expect(leg.km).toBeGreaterThan(0);
        expect(leg.coords.length).toBeGreaterThan(1);
        leg.coords.forEach(([lat, lon]) => {
          expect(lat).toBeGreaterThan(19.5);
          expect(lat).toBeLessThan(19.9);
          expect(lon).toBeGreaterThan(-99.1);
          expect(lon).toBeLessThan(-98.8);
        });
      });
    });
  });

  test('no añade pausas ni descansos a ninguno de los dos planes', () => {
    Object.values(CAMINATA_PLANS).forEach(plan => {
      expect(plan.points.every(point => point.stop_min === 0)).toBe(true);
      expect(plan.legs.every(leg => leg.stop_min === 0)).toBe(true);
      expect(plan.summary.stopCount).toBe(0);
      expect(plan.summary.stopMinutes).toBe(0);
      expect(plan.summary.bufferMinutes).toBe(0);
      expect(plan.points[0].arrivalMinutes).toBe(0);
      const last = plan.points[plan.points.length - 1];
      expect(last.id).toBe('30');
      expect(last.arrivalMinutes).toBeCloseTo(plan.summary.totalMinutes, 8);
      expect(last.cumulativeKm).toBeCloseTo(plan.summary.totalKm, 8);
    });
  });

  test('conserva el itinerario completo a pie sin las antiguas estancias', () => {
    expect(CAMINATA_SUMMARY.totalKm).toBeCloseTo(57.660913316833174, 9);
    expect(CAMINATA_SUMMARY.walkingMinutes).toBeCloseTo(988.4727997171406, 8);
    expect(CAMINATA_SUMMARY.drivingKm).toBe(0);
    expect(formatWalkMinutes(CAMINATA_SUMMARY.totalMinutes)).toBe('16 h 28 min');
    expect(formatWalkMinutes(CAMINATA_SUMMARY.minTotalMinutes)).toBe('14 h 25 min');
    expect(formatWalkMinutes(CAMINATA_SUMMARY.maxTotalMinutes)).toBe('19 h 13 min');
    expect(formatWalkKm(CAMINATA_SUMMARY.totalKm)).toBe('57.7 km');
  });

  test('el modo mixto solo sustituye las seis conexiones largas sin omitir referencias', () => {
    const { mixed, walking } = CAMINATA_PLANS;
    const driven = mixed.legs.filter(leg => leg.mode === 'car');
    expect(driven.map(leg => `${leg.from_id}:${leg.to_id}`)).toEqual(['1:2', '3:7', '6:9', '16:18', '19:21', '22:23']);
    expect(mixed.points.map(point => point.id)).toEqual(walking.points.map(point => point.id));
    expect(mixed.summary.carLegCount).toBe(6);
    driven.forEach(leg => {
      expect(leg.walk_km).toBeGreaterThanOrEqual(3);
      expect(leg.drive_min).toBeGreaterThanOrEqual(leg.source_duration_min);
      expect(leg.drive_min).toBeGreaterThanOrEqual(leg.km / 20 * 60 - 1e-8);
      expect(leg.travel_min).toBeCloseTo(leg.drive_min + leg.access_min, 9);
      expect(leg.coords).not.toEqual(walking.legs.find(item => item.from_id === leg.from_id).coords);
    });
    mixed.legs.filter(leg => leg.mode === 'walk').forEach(leg => {
      expect(leg.coords).toEqual(walking.legs.find(item => item.from_id === leg.from_id).coords);
    });
  });

  test('suma los accesos a pie una sola vez, separando del recorrido vehicular', () => {
    const summary = CAMINATA_PLANS.mixed.summary;
    expect(summary.accessKm).toBeCloseTo(0.238123530516, 8);
    expect(summary.walkingKm).toBeCloseTo(36.85968247351666, 8);
    expect(summary.drivingKm).toBeCloseTo(24.3999, 8);
    expect(summary.walkingMinutes).toBeCloseTo(631.8802709745713, 8);
    expect(summary.drivingMinutes).toBeCloseTo(73.1997, 8);
    expect(summary.totalMinutes).toBeCloseTo(705.0799709745713, 8);
    expect(formatWalkMinutes(summary.totalMinutes)).toBe('11 h 45 min');
    expect(summary.totalMinutes).toBeCloseTo(CAMINATA_PLANS.mixed.legs.reduce((sum, leg) => sum + leg.travel_min, 0), 8);
    expect(formatWalkMinutes(0.4)).toBe('<1 min');
    expect(formatWalkMinutes(0)).toBe('0 min');
  });
});


describe('dos jornadas y horarios locales', () => {
  test('las vistas de jornada aíslan puntos, tramos y totales sin cambiar el plan completo', () => {
    const full = CAMINATA_PLANS.two_days;
    const first = getCaminataDayView(full, 1);
    const second = getCaminataDayView(full, 2);
    expect(first.id).toBe('two_days');
    expect(first.activeDay).toBe(1);
    expect(second.activeDay).toBe(2);
    expect(first.days.map(day => day.id)).toEqual([1]);
    expect(second.days.map(day => day.id)).toEqual([2]);
    expect(first.points.map(point => point.id)).toEqual(full.days[0].points.map(point => point.id));
    expect(second.points.map(point => point.id)).toEqual(full.days[1].points.map(point => point.id));
    expect(first.points[first.points.length - 1].id).toBe('12');
    expect(second.points[0]).toMatchObject({ id: '12', sequence: 1, originalSequence: 17, arrivalMinutes: 0, cumulativeKm: 0 });
    expect([...first.legs, ...second.legs]).toEqual(full.legs);
    expect(first.summary.totalMinutes + second.summary.totalMinutes).toBeCloseTo(full.summary.totalMinutes, 8);
    expect(first.summary.totalKm + second.summary.totalKm).toBeCloseTo(full.summary.totalKm, 8);
    expect(full.points).toHaveLength(33);
    expect(full.summary.originalPointCount).toBe(30);
    expect(getCaminataDayView(full)).toBe(full);
    expect(getCaminataDayView(full, '2')).toBe(full);
    expect(getCaminataDayView(full, 3)).toBe(full);
    expect(getCaminataDayView(CAMINATA_PLANS.walking, 2)).toBe(CAMINATA_PLANS.walking);
    expect(getCaminataDayView(CAMINATA_PLANS.mixed, 1)).toBe(CAMINATA_PLANS.mixed);
  });

  test('filtrar el día 2 conserva su horario independiente y sus acumulados desde cero', () => {
    const second = getCaminataDayView(CAMINATA_PLANS.two_days, 2);
    const schedule = getCaminataSchedule(second, ['06:00', '10:30']);
    expect(schedule.days).toHaveLength(1);
    expect(schedule.days[0]).toMatchObject({ id: 2, startTime: '10:30', endTime: '18:52' });
    expect(schedule.days[0].points[0].arrivalTime).toBe('10:30');
    expect(schedule.days[0].points.at(-1).arrivalTime).toBe('18:52');
    expect(schedule.days[0].points.at(-1).arrivalMinutes).toBeCloseTo(second.summary.totalMinutes, 8);
  });

  test('divide de forma óptima sin omitir tramos y retoma el mismo punto al día siguiente', () => {
    const plan = CAMINATA_PLANS.two_days;
    expect(plan.splitPointId).toBe('12');
    const [north, south] = plan.days;
    expect(north.points[north.points.length - 1].id).toBe(south.points[0].id);
    expect(south.points[0].arrivalMinutes).toBe(0);
    expect(south.points[0].cumulativeKm).toBe(0);
    expect([...north.legs, ...south.legs]).toEqual(plan.legs);
    expect(new Set(plan.legs.map(leg => `${leg.from_id}:${leg.to_id}`)).size).toBe(32);
    expect(north.summary.totalMinutes + south.summary.totalMinutes).toBeCloseTo(CAMINATA_SUMMARY.totalMinutes, 8);
    expect(north.summary.totalKm + south.summary.totalKm).toBeCloseTo(CAMINATA_SUMMARY.totalKm, 8);
    expect(north.legs.every(leg => leg.day === 1)).toBe(true);
    expect(south.legs.every(leg => leg.day === 2)).toBe(true);
    const difference = Math.abs(north.summary.totalMinutes - south.summary.totalMinutes);
    plan.points.slice(1, -1).filter(point => !['10a', '10b', '10c'].includes(point.id)).forEach(point => {
      expect(difference).toBeLessThanOrEqual(Math.abs(plan.summary.totalMinutes - 2 * point.arrivalMinutes) + 1e-8);
    });
  });

  test('08:00 recalcula llegada de cada día y un horario tardío señala el cambio de día', () => {
    const normal = getCaminataSchedule(CAMINATA_PLANS.two_days);
    expect(normal.days.map(day => [day.startTime, day.endTime])).toEqual([['08:00', '16:06'], ['08:00', '16:22']]);
    const later = getCaminataSchedule(CAMINATA_PLANS.two_days, ['09:30', '22:00']);
    expect(later.days.map(day => [day.startTime, day.endTime])).toEqual([['09:30', '17:36'], ['22:00', '06:22 (+1 día)']]);
    later.days.forEach(day => {
      expect(day.points[0].arrivalTime).toBe(day.startTime);
      expect(day.points[day.points.length - 1].arrivalTime).toBe(day.endTime);
    });
    expect(getCaminataSchedule(CAMINATA_PLANS.walking).days[0].endTime).toBe('00:28 (+1 día)');
    expect(getCaminataSchedule(CAMINATA_PLANS.mixed).days[0].endTime).toBe('19:45');
    expect(getCaminataSchedule(CAMINATA_PLANS.walking, ['25:80']).days[0].startTime).toBe('08:00');
    expect(isCaminataStartTime('08:00')).toBe(true);
    expect(isCaminataStartTime('8:00')).toBe(false);
  });

  test('una edición local deriva las tres opciones y vuelve a equilibrar sin mutar originales', () => {
    const original = CAMINATA_PLANS.walking.legs[0];
    const changed = buildCaminataPlans({
      points: { '2': { name: 'Plaza alternativa', lat: 19.78, lon: -98.99 } },
      walkingLegs: { '1:2': { ...original, km: original.km + 1, walk_min: original.walk_min + 60 / 3.5 } },
      vehicleLegs: {},
    });
    Object.values(changed).forEach(plan => {
      expect(plan.points.find(point => point.id === '2').name).toBe('Plaza alternativa');
    });
    expect(changed.walking.summary.totalKm).toBeCloseTo(CAMINATA_SUMMARY.totalKm + 1, 8);
    expect(changed.two_days.summary.totalKm).toBe(changed.walking.summary.totalKm);
    expect(CAMINATA_PLANS.walking.points.find(point => point.id === '2').name).toBe('San Lucas Xolox');
    expect(CAMINATA_SUMMARY.totalKm).toBeCloseTo(57.660913316833174, 9);
  });
});

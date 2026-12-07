import { act, renderHook } from '@testing-library/react';
import useCaminataSelection, { CAMINATA_STORAGE_KEY } from './useCaminataSelection';
import { CAMINATA_PLANS, getCaminataSchedule } from '../utils/caminataRegeneracion';
import { recalculateCaminataPoint } from '../utils/caminataRouting';

jest.mock('../utils/caminataRouting', () => ({
  ...jest.requireActual('../utils/caminataRouting'),
  recalculateCaminataPoint: jest.fn(),
}));

beforeEach(() => { window.localStorage.clear(); recalculateCaminataPoint.mockReset(); });
afterEach(() => { jest.restoreAllMocks(); });
const fixture = () => ({
  point: { ...CAMINATA_PLANS.walking.points[0], name: 'Plaza de reunión ajustada' },
  walkingLegs: {}, vehicleLegs: {},
});

it('mantiene geometría estable al editar horarios y recuerda las salidas por jornada', () => {
  const { result, unmount } = renderHook(() => useCaminataSelection());
  act(() => result.current.changeRouteMode('two_days'));
  const plan = result.current.plan;
  act(() => result.current.changeStartTime(0, '09:15'));
  act(() => result.current.changeStartTime(1, '07:00'));
  act(() => result.current.changeStartTime(0, '26:90'));
  expect(result.current.plan).toBe(plan);
  expect(result.current.startTimes).toEqual(['09:15', '07:00']);
  expect(getCaminataSchedule(plan, result.current.startTimes).days.map(day => day.endTime)).toEqual(['17:21', '15:22']);
  unmount();
  const { result: reopened } = renderHook(() => useCaminataSelection());
  expect(reopened.current.startTimes).toEqual(['09:15', '07:00']);
});

it('guarda una edición atómicamente y la recupera sin modificar los puntos originales', async () => {
  recalculateCaminataPoint.mockResolvedValue(fixture());
  const { result, unmount } = renderHook(() => useCaminataSelection({ canEdit: true }));
  act(() => result.current.beginEdit('1'));
  act(() => result.current.updateDraft({ name: 'Plaza de reunión ajustada', id: '2' }));
  expect(result.current.editingPoint.id).toBe('1');
  await act(async () => { await result.current.saveEdit(); });
  expect(result.current.plan.points[0].name).toBe('Plaza de reunión ajustada');
  expect(result.current.editingPoint).toBeNull();
  expect(result.current.hasCustomPoints).toBe(true);
  expect(CAMINATA_PLANS.walking.points[0].name).toBe('San Juan Pueblo Nuevo');
  unmount();
  const { result: reopened } = renderHook(() => useCaminataSelection({ canEdit: true }));
  expect(reopened.current.plan.points[0].name).toBe('Plaza de reunión ajustada');
  act(() => reopened.current.resetCustomPoints());
  expect(reopened.current.plan.points[0].name).toBe('San Juan Pueblo Nuevo');
});

it('un fallo de rutas conserva la geometría y el borrador para corregir o reintentar', async () => {
  recalculateCaminataPoint.mockRejectedValue(new Error('No se encontró un trazo válido'));
  const { result } = renderHook(() => useCaminataSelection({ canEdit: true }));
  const initialPlan = result.current.plan;
  act(() => result.current.beginEdit('2'));
  act(() => result.current.updateDraft({ lat: 19.8 }));
  await act(async () => { await result.current.saveEdit(); });
  expect(result.current.plan).toBe(initialPlan);
  expect(result.current.editingPoint.lat).toBe(19.8);
  expect(result.current.error).toMatch(/trazo válido/);
  expect(result.current.busy).toBe(false);
  expect(window.localStorage.getItem(CAMINATA_STORAGE_KEY)).toBeNull();
});

it('cancelar invalida resultados tardíos y bloquea cambios de borrador durante el cálculo', async () => {
  let resolve;
  recalculateCaminataPoint.mockReturnValue(new Promise(done => { resolve = done; }));
  const { result } = renderHook(() => useCaminataSelection({ canEdit: true }));
  act(() => result.current.beginEdit('1'));
  let saving;
  act(() => { saving = result.current.saveEdit(); });
  act(() => {
    result.current.changeRouteMode('walking');
    result.current.updateDraft({ name: 'No debe cambiar' });
  });
  expect(result.current.routeMode).toBe('mixed');
  expect(result.current.editingPoint.name).toBe('San Juan Pueblo Nuevo');
  const signal = recalculateCaminataPoint.mock.calls[0][0].signal;
  act(() => result.current.cancelEdit());
  expect(signal.aborted).toBe(true);
  await act(async () => { resolve(fixture()); await saving; });
  expect(result.current.hasCustomPoints).toBe(false);
  expect(result.current.plan.points[0].name).toBe('San Juan Pueblo Nuevo');
});

it('descarta caché alterada, incluyendo puntos desplazados sin recalcular sus tramos', () => {
  window.localStorage.setItem(CAMINATA_STORAGE_KEY, JSON.stringify({
    version: 1, startTimes: ['08:00', '08:00'], overrides: {
      points: { '1': { ...CAMINATA_PLANS.walking.points[0], lat: 19.8 } }, walkingLegs: {}, vehicleLegs: {},
    },
  }));
  const { result } = renderHook(() => useCaminataSelection());
  expect(result.current.hasCustomPoints).toBe(false);
  expect(result.current.storageWarning).toMatch(/recuperar/);
  expect(result.current.plan.points[0].lat).toBe(CAMINATA_PLANS.walking.points[0].lat);
});

it('sin permiso de edición solo cambia opciones de consulta; un almacenamiento bloqueado no pierde la sesión', async () => {
  const { result, unmount } = renderHook(() => useCaminataSelection());
  act(() => result.current.beginEdit('1'));
  expect(result.current.editingPoint).toBeNull();
  await act(async () => { await result.current.saveEdit(); });
  expect(recalculateCaminataPoint).not.toHaveBeenCalled();
  unmount();
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Quota'); });
  const { result: editor } = renderHook(() => useCaminataSelection({ canEdit: true }));
  recalculateCaminataPoint.mockResolvedValue(fixture());
  act(() => editor.current.beginEdit('1'));
  await act(async () => { await editor.current.saveEdit(); });
  expect(editor.current.plan.points[0].name).toBe('Plaza de reunión ajustada');
  expect(editor.current.storageWarning).toMatch(/esta sesión/);
});

it('recupera juntos el punto movido y todos sus tramos recalculados al abrir de nuevo', async () => {
  const point = { ...CAMINATA_PLANS.walking.points[1], lat: 19.776, lon: -98.998 };
  const walkingLegs = Object.fromEntries(CAMINATA_PLANS.walking.legs
    .filter(leg => leg.from_id === '2' || leg.to_id === '2')
    .map(leg => [`${leg.from_id}:${leg.to_id}`, { ...leg, km: leg.km + 0.1, walk_min: leg.walk_min + 0.1 / 3.5 * 60 }]));
  const vehicleLeg = CAMINATA_PLANS.mixed.legs[0];
  const vehicleLegs = { '1:2': { ...vehicleLeg, km: vehicleLeg.km + 0.1, drive_min: vehicleLeg.drive_min + 0.3 } };
  recalculateCaminataPoint.mockResolvedValue({ point, walkingLegs, vehicleLegs });
  const { result, unmount } = renderHook(() => useCaminataSelection({ canEdit: true }));
  act(() => result.current.beginEdit('2'));
  act(() => result.current.updateDraft({ lat: point.lat, lon: point.lon }));
  await act(async () => { await result.current.saveEdit(); });
  const savedTotal = result.current.plan.summary.totalMinutes;
  unmount();
  const { result: reopened } = renderHook(() => useCaminataSelection());
  expect(reopened.current.storageWarning).toBe('');
  expect(reopened.current.plan.points[1].lat).toBe(point.lat);
  expect(reopened.current.plan.summary.totalMinutes).toBeCloseTo(savedTotal, 8);
  act(() => reopened.current.changeRouteMode('walking'));
  expect(reopened.current.plan.summary.totalKm).toBeCloseTo(CAMINATA_PLANS.walking.summary.totalKm + 0.2, 8);
});

it('editar solo la hora no sobrescribe puntos que otra pestaña guardó después de abrir el visor', () => {
  const { result } = renderHook(() => useCaminataSelection());
  const newerPoint = { ...CAMINATA_PLANS.walking.points[0], name: 'Edición de otra pestaña' };
  window.localStorage.setItem(CAMINATA_STORAGE_KEY, JSON.stringify({
    version: 1, startTimes: ['08:00', '08:00'],
    overrides: { points: { '1': newerPoint }, walkingLegs: {}, vehicleLegs: {} },
  }));
  act(() => result.current.changeStartTime(0, '09:00'));
  expect(JSON.parse(window.localStorage.getItem(CAMINATA_STORAGE_KEY)).overrides.points['1'].name).toBe('Edición de otra pestaña');
  expect(result.current.plan.points[0].name).toBe('Edición de otra pestaña');
  expect(result.current.startTimes[0]).toBe('09:00');
});

it('cambia de jornada, limpia selección y enfoca solo el día solicitado sin alterar los planes de un día', () => {
  const { result } = renderHook(() => useCaminataSelection({ canEdit: true }));
  const originalMixed = result.current.plan;
  act(() => result.current.changeDay(2));
  expect(result.current.plan).toBe(originalMixed);
  expect(result.current.activeDay).toBe('all');
  act(() => result.current.changeRouteMode('two_days'));
  act(() => result.current.selectPoint('1'));
  const focusBefore = result.current.focusRequest;
  act(() => result.current.changeDay(2));
  expect(result.current.activeDay).toBe(2);
  expect(result.current.selectedPointId).toBeNull();
  expect(result.current.focusRequest).toBe(focusBefore + 1);
  expect(result.current.plan.points[0].id).toBe('12');
  expect(result.current.plan.points.at(-1).id).toBe('30');
  expect(result.current.fullPlan.points).toHaveLength(33);
  act(() => result.current.selectPoint('1'));
  act(() => result.current.beginEdit('1'));
  expect(result.current.selectedPointId).toBeNull();
  expect(result.current.editingPoint).toBeNull();
  act(() => result.current.selectPoint('12'));
  act(() => result.current.changeDay(2));
  expect(result.current.selectedPointId).toBeNull();
  expect(result.current.focusRequest).toBe(focusBefore + 3);
  act(() => result.current.changeDay(1));
  expect(result.current.plan.points.at(-1).id).toBe('12');
  act(() => result.current.changeRouteMode('walking'));
  expect(result.current.activeDay).toBe('all');
  expect(result.current.plan).toBe(result.current.fullPlan);
  expect(result.current.plan.points).toHaveLength(33);
});

it('editar la hora del día visible conserva el encuadre y usa el reloj de esa jornada', () => {
  const { result } = renderHook(() => useCaminataSelection());
  act(() => result.current.changeRouteMode('two_days'));
  act(() => result.current.changeDay(2));
  const plan = result.current.plan;
  const focus = result.current.focusRequest;
  act(() => result.current.changeStartTime(1, '10:30'));
  expect(result.current.plan).toBe(plan);
  expect(result.current.focusRequest).toBe(focus);
  expect(getCaminataSchedule(plan, result.current.startTimes).days[0].endTime).toBe('18:52');
  act(() => result.current.changeDay('invalid'));
  expect(result.current.activeDay).toBe(2);
  expect(result.current.plan).toBe(plan);
});

it('un borrador o recálculo pendiente bloquea el cambio de día', async () => {
  const { result } = renderHook(() => useCaminataSelection({ canEdit: true }));
  act(() => result.current.changeRouteMode('two_days'));
  act(() => result.current.changeDay(1));
  act(() => result.current.beginEdit('1'));
  act(() => result.current.changeDay(2));
  expect(result.current.activeDay).toBe(1);
  expect(result.current.editingPoint.id).toBe('1');
  let resolve;
  recalculateCaminataPoint.mockReturnValue(new Promise(done => { resolve = done; }));
  let saving;
  act(() => { saving = result.current.saveEdit(); });
  act(() => result.current.changeDay('all'));
  expect(result.current.activeDay).toBe(1);
  await act(async () => { resolve(fixture()); await saving; });
  act(() => result.current.changeDay(2));
  expect(result.current.activeDay).toBe(2);
});

it('si una edición cambia el punto de corte, mantiene el día elegido y descarta una selección fuera de esa jornada', async () => {
  const point = CAMINATA_PLANS.walking.points.find(item => item.id === '12');
  const leg = CAMINATA_PLANS.walking.legs.find(item => item.to_id === '12');
  recalculateCaminataPoint.mockResolvedValue({ point, walkingLegs: { '11:12': { ...leg, km: 3.5 / 60, walk_min: 1 } }, vehicleLegs: {} });
  const { result } = renderHook(() => useCaminataSelection({ canEdit: true }));
  act(() => result.current.changeRouteMode('two_days'));
  act(() => result.current.changeDay(2));
  act(() => result.current.beginEdit('12'));
  await act(async () => { await result.current.saveEdit(); });
  expect(result.current.activeDay).toBe(2);
  expect(result.current.fullPlan.splitPointId).toBe('15');
  expect(result.current.plan.points[0].id).toBe('15');
  expect(result.current.selectedPointId).toBeNull();
  expect(result.current.editingPoint).toBeNull();
});

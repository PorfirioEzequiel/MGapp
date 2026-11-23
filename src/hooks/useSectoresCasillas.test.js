import { renderHook, waitFor, act } from '@testing-library/react';
import useSectoresCasillas from './useSectoresCasillas';
import respaldo from '../data/sectoresCasillas.json';
import { readTerritorialRows } from '../utils/territorialReport';

jest.mock('../supabase/client', () => ({ __esModule: true, default: { from: jest.fn() } }));
jest.mock('../utils/territorialReport', () => ({ readTerritorialRows: jest.fn() }));
afterEach(() => jest.clearAllMocks());

test('usa el catálogo vivo cuando carga y conserva esa última lectura si falla una actualización', async () => {
  const rows = [{ seccion: 4188, pologono: 2 }];
  readTerritorialRows.mockResolvedValueOnce(rows).mockRejectedValueOnce(new Error('Sin conexión'));
  const { result } = renderHook(() => useSectoresCasillas());
  await waitFor(() => expect(result.current.estado).toBe('actualizado'));
  expect(result.current.secciones).toEqual(rows);
  act(() => result.current.recargar());
  await waitFor(() => expect(result.current.estado).toBe('respaldo'));
  expect(result.current.secciones).toEqual(rows);
});

test('un resultado vacío no sustituye el respaldo territorial por un catálogo sin sectores', async () => {
  readTerritorialRows.mockResolvedValueOnce([]);
  const { result } = renderHook(() => useSectoresCasillas());
  await waitFor(() => expect(result.current.estado).toBe('respaldo'));
  expect(result.current.secciones).toEqual(respaldo.secciones);
  expect(result.current.consultadoEn).toBe(respaldo.consultadoEn);
});

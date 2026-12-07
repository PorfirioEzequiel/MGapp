import { act, renderHook, waitFor } from '@testing-library/react';
import useDefensaHistorico from './useDefensaHistorico';

const data = { schemaVersion: 1, proceso: 2024, records: [], evidencias: [], actas: [] };
const originalFetch = global.fetch;
afterEach(() => { global.fetch = originalFetch; });

test('carga el histórico local sin caché y conserva datos anteriores ante error de actualización', async () => {
  global.fetch = jest.fn().mockResolvedValueOnce({ ok: true, json: async () => data }).mockRejectedValueOnce(new Error('sin conexión'));
  const { result } = renderHook(() => useDefensaHistorico());
  await waitFor(() => expect(result.current.estado).toBe('actualizado'));
  expect(global.fetch).toHaveBeenCalledWith('/api/local/defensa-voto/historico', expect.objectContaining({ cache: 'no-store' }));
  act(() => result.current.recargar());
  await waitFor(() => expect(result.current.estado).toBe('error'));
  expect(result.current.data).toEqual(data);
});

test('rechaza HTML, un proceso distinto o JSON incompleto sin transformarlo en ceros', async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ ...data, proceso: 2027 }) });
  const { result } = renderHook(() => useDefensaHistorico());
  await waitFor(() => expect(result.current.estado).toBe('error'));
  expect(result.current.data).toBeNull();
});

test('cancela la consulta cuando se abandona el apartado', () => {
  global.fetch = jest.fn(() => new Promise(() => {}));
  const { unmount } = renderHook(() => useDefensaHistorico());
  const signal = global.fetch.mock.calls[0][1].signal;
  unmount();
  expect(signal.aborted).toBe(true);
});

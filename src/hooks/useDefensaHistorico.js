import { useEffect, useState } from 'react';

// CRA serves this endpoint only in development. Personal records are never
// imported into the frontend bundle or copied into public/.
export default function useDefensaHistorico() {
  const [state, setState] = useState({ data: null, estado: 'cargando' });
  const [intento, setIntento] = useState(0);
  useEffect(() => {
    if (process.env.NODE_ENV === 'production') {
      setState({ data: null, estado: 'no_disponible' });
      return undefined;
    }
    const controller = new AbortController();
    let active = true;
    const timer = setTimeout(() => controller.abort(), 15000);
    setState(previous => ({ ...previous, estado: 'cargando' }));
    fetch('/api/local/defensa-voto/historico', { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error('Histórico no disponible');
        const data = await response.json();
        if (data.schemaVersion !== 1 || data.proceso !== 2024 || !Array.isArray(data.records)
          || !Array.isArray(data.evidencias) || !Array.isArray(data.actas)
          || !data.records.every(r => r && typeof r.id === 'string' && typeof r.nombre === 'string' && Array.isArray(r.evidenciaIds) && Array.isArray(r.revisionIds))
          || !data.evidencias.every(e => e && typeof e.id === 'string' && typeof e.nombre === 'string')
          || !data.actas.every(a => a && typeof a.casillaId === 'string' && typeof a.archivo === 'string')) throw new Error('Formato de histórico inválido');
        if (active) setState({ data, estado: 'actualizado' });
      })
      .catch(() => { if (active) setState(previous => ({ ...previous, estado: 'error' })); })
      .finally(() => clearTimeout(timer));
    return () => { active = false; clearTimeout(timer); controller.abort(); };
  }, [intento]);
  return { ...state, recargar: () => setIntento(value => value + 1) };
}

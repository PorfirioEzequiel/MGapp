import { useEffect, useState } from 'react';
import supabase from '../supabase/client';
import respaldo from '../data/sectoresCasillas.json';
import { readTerritorialRows } from '../utils/territorialReport';

export default function useSectoresCasillas() {
  const [state, setState] = useState({ secciones: respaldo.secciones, consultadoEn: respaldo.consultadoEn, estado: 'cargando' });
  const [intento, setIntento] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    let active = true;
    setState(previous => ({ ...previous, estado: 'cargando' }));
    readTerritorialRows(() => supabase.from('secciones').select('seccion, pologono', { count: 'exact' })
      .order('seccion').abortSignal(controller.signal))
      .then(secciones => {
        if (!secciones.length) throw new Error('Catálogo vacío');
        if (active) setState({ secciones, consultadoEn: new Date().toISOString(), estado: 'actualizado' });
      })
      .catch(() => { if (active) setState(previous => ({ ...previous, estado: 'respaldo' })); })
      .finally(() => clearTimeout(timeout));
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [intento]);
  return { ...state, recargar: () => setIntento(previous => previous + 1) };
}

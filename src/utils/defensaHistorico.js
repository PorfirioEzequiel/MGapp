import { normalizarBusqueda } from './casillasElectorales';
import { cruzarSectores, SIN_SECTOR } from './defensaVoto';

export const ASISTENCIA_HISTORICA = {
  evidencia_registrada: 'Con evidencia registrada',
  sin_confirmar: 'Sin confirmar',
};
export const REVISION_HISTORICA = {
  asignacion_distinta: 'Mismo nombre, otra asignación',
  nombre_distinto: 'Otro nombre en el cargo',
  sin_coincidencia: 'Sin coincidencia en la base',
};
export const AMBITOS_HISTORICOS = {
  catalogo: 'Casillas de Tecámac',
  fuera_catalogo: 'Fuera del catálogo de Tecámac',
  sin_asignacion: 'Sin casilla asignada',
};

export function enlaceAsistenciaSeguro(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'drive.google.com' && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export function prepararHistorico(data, catalogo, secciones) {
  const casillas = cruzarSectores(catalogo, secciones);
  const byId = new Map(casillas.map(c => [c.id, c]));
  const sources = new Map((data.sources || []).map(s => [s.id, s.file]));
  const evidencias = new Map(data.evidencias.map(e => [e.id, { ...e, sourceLabel: sources.get(e.source) || e.source, url: enlaceAsistenciaSeguro(e.url) }]));
  const actas = new Map(data.actas.map(a => [a.casillaId, a]));
  const records = data.records.map(record => {
    const casilla = byId.get(record.casillaId);
    const coincidentes = (record.evidenciaIds || []).map(id => evidencias.get(id))
      .filter(e => e?.clasificacion === 'exacta' && e.recordId === record.id && e.url);
    const revision = (record.revisionIds || []).map(id => evidencias.get(id)).filter(Boolean);
    return { ...record, sector: casilla?.sector || SIN_SECTOR,
      ambito: casilla ? 'catalogo' : record.casillaId ? 'fuera_catalogo' : 'sin_asignacion',
      evidencias: coincidentes, revision, asistencia: coincidentes.length ? 'evidencia_registrada' : 'sin_confirmar',
      acta: actas.get(record.casillaId) || null };
  });
  const grouped = new Map();
  records.forEach(r => {
    if (!grouped.has(r.casillaId)) grouped.set(r.casillaId, []);
    grouped.get(r.casillaId).push(r);
  });
  const revision = [...evidencias.values()].filter(e => e.clasificacion !== 'exacta').map(e => ({ ...e,
    candidatos: records.filter(r => r.revision.some(candidate => candidate.id === e.id))
      .map(({ id, nombre, seccion, casilla, rc, cargo }) => ({ id, nombre, seccion, casilla, rc, cargo })) }));
  return { records, casillas: casillas.map(c => ({ ...c, records: grouped.get(c.id) || [], acta: actas.get(c.id) || null })), revision };
}

export function coincideBusqueda(value, query = '') {
  const normalized = normalizarBusqueda(value);
  return normalizarBusqueda(query).split(' ').filter(Boolean).every(term => normalized.includes(term));
}

export function filtrarHistorico(records, { busqueda = '', sector = '', seccion = '', asistencia = '', ambito = 'catalogo' } = {}) {
  return records.filter(r => (!ambito || r.ambito === ambito) && (!sector || r.sector === sector)
    && (!seccion || String(r.seccion) === seccion) && (!asistencia || r.asistencia === asistencia)
    && coincideBusqueda(`${r.nombre} ${r.seccion || ''} ${r.casilla || ''} ${r.rc || ''} ${r.cargo || ''}`, busqueda));
}

export function resumirHistorico(records) {
  return { registros: records.length,
    conEvidencia: records.filter(r => r.asistencia === 'evidencia_registrada').length,
    sinConfirmar: records.filter(r => r.asistencia === 'sin_confirmar').length,
    porRevisar: records.filter(r => r.revision.length > 0).length };
}

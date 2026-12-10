import { filtrarCasillas } from './casillasElectorales';

// Operational template supplied for this viewer; not an official 2027 catalog.
export const CARGOS_RC = [
  { id: 'propietario_1', nombre: 'Propietario 1', tipo: 'propietario' },
  { id: 'propietario_2', nombre: 'Propietario 2', tipo: 'propietario' },
  { id: 'suplente_1', nombre: 'Suplente 1', tipo: 'suplente' },
  { id: 'suplente_2', nombre: 'Suplente 2', tipo: 'suplente' },
];
export const SIN_SECTOR = 'sin_sector';
export const etiquetaSector = sector => sector === SIN_SECTOR ? 'Sin sector' : `Sector ${sector}`;
const entero = value => /^\d+$/.test(String(value ?? '').trim()) && Number(value) > 0 ? Number(value) : null;

export function cruzarSectores(casillas, secciones) {
  const catalogo = new Map();
  secciones.forEach(row => {
    const seccion = entero(row.seccion);
    if (!seccion) return;
    const sectores = catalogo.get(seccion) || new Set();
    const sector = entero(row.pologono);
    sectores.add(sector && sector <= 8 ? sector : null);
    catalogo.set(seccion, sectores);
  });
  return casillas.map(c => {
    const sectores = catalogo.get(entero(c.seccion));
    const sector = sectores?.size === 1 ? [...sectores][0] : null;
    return { ...c, sector: sector ? String(sector) : SIN_SECTOR,
      cruce: sector ? 'exacto' : !sectores ? 'seccion_ausente' : sectores.size > 1 ? 'sector_ambiguo' : 'sector_invalido' };
  });
}

// The future capture adapter must provide {id, casillaId, cargoId, nombre, status}.
// A duplicated slot is flagged rather than counted twice or chosen arbitrarily.
export function prepararCasillasRC(casillas, registros = []) {
  const slots = new Map();
  registros.filter(r => r.status === 'ACTIVO').forEach(r => {
    if (!r.id || !r.casillaId || typeof r.nombre !== 'string' || !r.nombre.trim() || !CARGOS_RC.some(c => c.id === r.cargoId)) return;
    const key = `${r.casillaId}:${r.cargoId}`;
    const list = slots.get(key) || [];
    list.push(r);
    slots.set(key, list);
  });
  return casillas.map(c => {
    const cargos = CARGOS_RC.map(cargo => {
      const registrosCargo = slots.get(`${c.id}:${cargo.id}`) || [];
      const conflicto = registrosCargo.length > 1;
      return { ...cargo, conflicto, registro: !conflicto ? registrosCargo[0] || null : null };
    });
    const capturados = cargos.filter(cargo => cargo.registro).length;
    return { ...c, cargos, meta: cargos.length, capturados, pendientes: cargos.length - capturados,
      conflictos: cargos.filter(cargo => cargo.conflicto).length };
  });
}

export function filtrarCasillasRC(casillas, filtros = {}) {
  const { sector = '', seccion = '', casilla = '', estado = '' } = filtros;
  return filtrarCasillas(casillas, filtros).filter(c => (!sector || c.sector === sector)
    && (!seccion || String(c.seccion) === String(seccion)) && (!casilla || c.id === casilla)
    && (!estado || (estado === 'completa' && c.capturados === c.meta)
      || (estado === 'pendiente' && c.capturados < c.meta)
      || (estado === 'sin_captura' && c.capturados === 0)));
}

export function resumirRC(casillas) {
  const result = { casillas: casillas.length, secciones: new Set(casillas.map(c => c.seccion)).size,
    meta: 0, capturados: 0, pendientes: 0, completas: 0, conflictos: 0,
    propietarios: { meta: 0, capturados: 0 }, suplentes: { meta: 0, capturados: 0 } };
  casillas.forEach(c => {
    result.meta += c.meta; result.capturados += c.capturados; result.pendientes += c.pendientes;
    result.conflictos += c.conflictos;
    if (c.meta && c.capturados === c.meta) result.completas++;
    c.cargos.forEach(cargo => {
      const group = cargo.tipo === 'propietario' ? result.propietarios : result.suplentes;
      group.meta++;
      if (cargo.registro) group.capturados++;
    });
  });
  result.porcentaje = result.meta ? 100 * result.capturados / result.meta : 0;
  return result;
}

export function agruparRC(casillas, nivel) {
  const groups = new Map();
  casillas.forEach(c => {
    const key = String(nivel === 'sector' ? c.sector : c.seccion);
    const list = groups.get(key) || [];
    list.push(c); groups.set(key, list);
  });
  return [...groups].sort(([a], [b]) => (a === SIN_SECTOR ? Infinity : Number(a)) - (b === SIN_SECTOR ? Infinity : Number(b)))
    .map(([key, rows]) => ({ key, nombre: nivel === 'sector' ? etiquetaSector(key) : `Sección ${key}`, ...resumirRC(rows) }));
}

const cell = value => {
  let text = String(value ?? '');
  if (/^[\s]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};
export function reporteRCCSV(casillas) {
  const rows = [['Referencia de casillas', 'Sector', 'Sección', 'Casilla', 'Tipo', 'Meta RC', 'Capturados', 'Pendientes', 'Avance %', 'Meta propietarios', 'Propietarios capturados', 'Meta suplentes', 'Suplentes capturados', 'Cruce territorial'],
    ...casillas.map(c => {
      const r = resumirRC([c]);
      return [2024, c.sector === SIN_SECTOR ? 'Sin sector' : c.sector, c.seccion, c.casilla, c.tipo,
        r.meta, r.capturados, r.pendientes, r.porcentaje, r.propietarios.meta, r.propietarios.capturados,
        r.suplentes.meta, r.suplentes.capturados, c.cruce];
    })];
  return '\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n');
}

export const TIPOS_CASILLA = {
  B: 'Básica', C: 'Contigua', E: 'Extraordinaria',
  EC: 'Extraordinaria contigua', S: 'Especial',
};

export const normalizarBusqueda = value => String(value ?? '').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');

export function filtrarCasillas(casillas, { busqueda = '', distrito = '', tipo = '' } = {}) {
  const terms = normalizarBusqueda(busqueda).split(' ').filter(Boolean);
  return casillas.filter(c => (!distrito || String(c.distritoLocal) === String(distrito))
    && (!tipo || c.tipo === tipo)
    && terms.every(term => normalizarBusqueda(`seccion ${c.seccion} distrito local ${c.distritoLocal} ${c.casilla} ${TIPOS_CASILLA[c.tipo]} ${c.domicilio}`).includes(term)));
}

export function agruparSecciones(casillas) {
  const sections = new Map();
  casillas.forEach(c => {
    if (!sections.has(c.seccion)) sections.set(c.seccion, { seccion: c.seccion, distritoLocal: c.distritoLocal, casillas: [] });
    sections.get(c.seccion).casillas.push(c);
  });
  return [...sections.values()].sort((a, b) => a.seccion - b.seccion).map(section => ({
    ...section, casillas: [...section.casillas].sort((a, b) => a.casilla.localeCompare(b.casilla, 'es', { numeric: true })),
  }));
}

export function resumenCasillas(casillas) {
  const tipos = Object.fromEntries(Object.keys(TIPOS_CASILLA).map(tipo => [tipo, 0]));
  casillas.forEach(c => { tipos[c.tipo] += 1; });
  return { casillas: casillas.length, secciones: new Set(casillas.map(c => c.seccion)).size, tipos };
}

// Keep spreadsheets from executing text as formulas when opening exported CSVs.
const csvCell = value => {
  let text = String(value ?? '');
  if (/^[\s]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

export function casillasCSV(casillas, catalogo) {
  const rows = [['Proceso', 'Municipio', 'Distrito local', 'Sección', 'Casilla', 'Tipo', 'Domicilio histórico', 'Fuente', 'Fecha de consulta'],
    ...casillas.map(c => [catalogo.proceso, catalogo.municipio, c.distritoLocal, c.seccion,
      c.casilla, TIPOS_CASILLA[c.tipo], c.domicilio, catalogo.urlFuente, catalogo.fechaConsulta])];
  return `\uFEFF${rows.map(row => row.map(csvCell).join(',')).join('\r\n')}`;
}

export function puedeConsultarCasillas(userString) {
  try {
    const user = JSON.parse(userString);
    return user?.status === 'ACTIVO' && ['administrador', 'master'].includes(user?.puesto?.toLowerCase());
  } catch { return false; }
}

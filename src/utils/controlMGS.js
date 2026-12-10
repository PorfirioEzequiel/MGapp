import { MGS_META } from './mgsGoals';

export { MGS_META } from './mgsGoals';
export const mgsName = person => [person?.nombre, person?.a_paterno, person?.a_materno].filter(Boolean).join(' ') || '—';
export const mgsSearch = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
export const smKey = sm => String(sm.id ?? sm.usuario);
const territory = value => value == null || String(value).trim() === '' ? null : value;
const dictionary = () => Object.create(null);

// The relationship is ciudadania.movilizador -> SM.usuario. A fraction may have
// several SMs; it is not a person identifier. Count each MG exactly once.
export function summarizeControlMGS({ catalog, sections, sms, movs }) {
  const sectionSector = new Map(sections.map(s => [String(s.seccion), s.pologono]));
  const smsList = sms.map(sm => ({ ...sm, poligono: territory(sm.poligono) ?? sectionSector.get(String(sm.seccion)) ?? null }));
  const smByUsuario = dictionary();
  const users = new Map();
  smsList.forEach(sm => {
    if (!sm.usuario) return;
    const matches = users.get(sm.usuario) || [];
    matches.push(sm);
    users.set(sm.usuario, matches);
  });
  // Ambiguous usernames must never duplicate MGs across different people.
  users.forEach((matches, user) => { if (matches.length === 1) smByUsuario[user] = matches[0]; });
  const movsBySmUsuario = dictionary();
  const unassigned = [];
  movs.forEach(mg => {
    if (mg.movilizador && smByUsuario[mg.movilizador]) {
      (movsBySmUsuario[mg.movilizador] ||= []).push(mg);
    } else unassigned.push(mg);
  });

  const tree = dictionary();
  const fraction = (sector, section, frac) => {
    const sk = territory(sector) ?? 'Sin sector';
    const secKey = territory(section) ?? 'Sin sección';
    const fracKey = territory(frac) ?? 'Sin fracción';
    const sp = tree[sk] ||= { total: 0, meta: 0, secciones: dictionary() };
    const sec = sp.secciones[secKey] ||= { total: 0, meta: 0, fracciones: dictionary() };
    return sec.fracciones[fracKey] ||= { fraccion: fracKey, sms: [], movs: [], count: 0, meta: 0, inCatalog: false };
  };
  catalog.forEach(f => {
    const bucket = fraction(sectionSector.get(String(f.seccion)) ?? f.sector, f.seccion, f.fraccion);
    bucket.inCatalog = true;
    bucket.meta = MGS_META;
  });
  smsList.forEach(sm => {
    const bucket = fraction(sm.poligono, sm.seccion, sm.ubt);
    bucket.sms.push(sm);
    bucket.movs.push(...(movsBySmUsuario[sm.usuario] || []));
  });
  if (unassigned.length) {
    const bucket = fraction(null, 'Sin SM activa', 'Sin asignación');
    bucket.movs.push(...unassigned);
  }
  let totalMeta = 0, totalFracs = 0, fracsOK = 0, fracsConAlMenos1 = 0;
  Object.values(tree).forEach(sp => Object.values(sp.secciones).forEach(sec => {
    Object.values(sec.fracciones).forEach(f => {
      f.count = f.movs.length;
      sec.total += f.count;
      sec.meta += f.meta;
      if (f.inCatalog) {
        totalFracs++;
        if (f.count >= MGS_META) fracsOK++;
        if (f.count) fracsConAlMenos1++;
      }
    });
    sp.total += sec.total;
    sp.meta += sec.meta;
    totalMeta += sec.meta;
  }));
  return {
    tree, smsList, smByUsuario, movsBySmUsuario, unassigned,
    stats: {
      totalMovs: movs.length, totalMeta, totalFracs, fracsOK, fracsConAlMenos1,
      totalSMs: smsList.length,
      smsConMovs: smsList.filter(sm => (movsBySmUsuario[sm.usuario] || []).length > 0).length,
      pct: totalMeta > 0 ? movs.length / totalMeta * 100 : null,
    },
  };
}

export function canEditMGS() {
  try {
    const user = JSON.parse(sessionStorage.getItem('user'));
    return user?.status === 'ACTIVO' && ['administrador', 'master'].includes(user?.puesto?.toLowerCase());
  } catch { return false; }
}

export const MG_EDIT_FIELDS = ['nombre', 'a_paterno', 'a_materno', 'curp', 'telefono_1', 'calle', 'col_loc', 'c_p', 'n_ext_mz', 'n_int_lt', 'observaciones'];
export const MG_COLUMNS = ['id', 'usuario', ...MG_EDIT_FIELDS, 'movilizador', 'poligono', 'seccion', 'ubt', 'ingreso_estructura', 'capturista'].join(', ');
const UPPER_FIELDS = new Set(['nombre', 'a_paterno', 'a_materno', 'curp', 'calle', 'col_loc', 'n_ext_mz', 'n_int_lt']);
const CURP_REGEX = /^[A-Z][AEIOUX][A-Z]{2}\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])[HM][A-Z]{2}[B-DF-HJ-NP-TV-Z]{3}[A-Z0-9]\d$/;

export function mgEditPayload(original, draft, sm) {
  if (!sm?.usuario) throw new Error('Selecciona una SM activa con usuario válido.');
  if (!String(draft.nombre ?? '').trim()) throw new Error('Escribe el nombre de la MG.');
  const payload = {};
  MG_EDIT_FIELDS.forEach(field => {
    const raw = String(draft[field] ?? '');
    // Preserve legacy fields (including nulls) unless they were actually edited.
    if (raw === String(original[field] ?? '')) return;
    const value = UPPER_FIELDS.has(field) ? raw.trim().toUpperCase() : raw.trim();
    if (value.length > (field === 'observaciones' ? 2000 : 250)) throw new Error('Uno de los campos excede la longitud permitida.');
    if (field === 'curp' && !CURP_REGEX.test(value)) throw new Error('La CURP debe tener un formato válido de 18 caracteres.');
    if (field === 'telefono_1' && value && !/^\d{10}$/.test(value)) throw new Error('El teléfono debe tener 10 dígitos.');
    if (field === 'c_p' && value && !/^\d{5}$/.test(value)) throw new Error('El código postal debe tener 5 dígitos.');
    payload[field] = value || null;
  });
  return { ...payload, movilizador: sm.usuario, poligono: sm.poligono ?? null, seccion: sm.seccion ?? null, ubt: sm.ubt ?? null };
}

// One update preserves the citizen ID and all other relationships/history.
// Caller supplies the existing app client; no new credentials or auth scheme.
export async function saveMGEdit(client, original, draft, selectedSM) {
  if (!canEditMGS()) throw new Error('Solo administrador o master puede editar MGs.');
  if (original.id == null || !selectedSM?.usuario) throw new Error('Selecciona una MG y una SM válidas.');
  const { data: sms, error: smError } = await client.from('ciudadania')
    .select('id, usuario, poligono, seccion, ubt').eq('usuario', selectedSM.usuario)
    .ilike('puesto', 'sm').eq('status', 'ACTIVO').limit(2);
  if (smError) throw new Error('No se pudo verificar la SM responsable. Intenta de nuevo.');
  if (sms?.length !== 1 || (selectedSM.id != null && sms[0].id !== selectedSM.id)) {
    throw new Error('La SM ya no está activa o su usuario está duplicado. Recarga los datos.');
  }
  const payload = mgEditPayload(original, draft, sms[0]);
  if (payload.curp) {
    const { data, error } = await client.from('ciudadania').select('id').ilike('curp', payload.curp).neq('id', original.id).limit(1);
    if (error) throw new Error('No se pudo verificar la CURP. Intenta de nuevo.');
    if (data?.length) throw new Error('La CURP ya pertenece a otro registro.');
  }
  let query = client.from('ciudadania').update(payload).eq('id', original.id)
    .ilike('puesto', 'movilizador').eq('status', 'ACTIVO');
  // Compare the fields being changed, including the old responsible SM, to
  // reject stale edits instead of overwriting a concurrent reassignment.
  for (const field of Object.keys(payload)) {
    query = original[field] == null ? query.is(field, null) : query.eq(field, original[field]);
  }
  const { data, error } = await query.select(MG_COLUMNS).maybeSingle();
  if (error) throw new Error(error.code === '23505' ? 'La CURP ya pertenece a otro registro.' : 'No se pudieron guardar los cambios. Intenta de nuevo.');
  if (!data) throw new Error('El registro cambió o ya no está activo. Cierra el editor y actualiza los datos antes de reintentar.');
  return { mg: data, sm: sms[0] };
}

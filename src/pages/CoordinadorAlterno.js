import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import supabase, { supabaseStorage as supabaseAdmin } from '../supabase/client';
import MapTerritorial from '../map/MapTerritorial';
import SMMobilizers from '../componentes/SMMobilizers';

// ── Constants ─────────────────────────────────────────────────────────────────
const BRAND = '#7B1528';

// ── Helpers ───────────────────────────────────────────────────────────────────
const fullName = p => p ? `${p.nombre ?? ''} ${p.a_paterno ?? ''} ${p.a_materno ?? ''}`.trim() : '';
const fmt = n => n != null ? Number(n).toLocaleString('es-MX') : '—';
const semCol = pct => pct == null ? '#9CA3AF' : pct >= 90 ? '#16A34A' : pct >= 75 ? '#65A30D' : pct >= 50 ? '#CA8A04' : pct >= 25 ? '#EA580C' : '#DC2626';
const semLbl = pct => pct == null ? 'Sin datos' : pct >= 90 ? 'Excelente' : pct >= 75 ? 'Bien' : pct >= 50 ? 'Regular' : pct >= 25 ? 'Bajo' : 'Crítico';

// ── Splash ────────────────────────────────────────────────────────────────────
const SPLASH_MSGS = ['Accediendo al sector…', 'Cargando estructura…', 'Preparando datos…', 'Iniciando…'];
const SPLASH_CSS = `
  @keyframes spa-spin { to { transform: rotate(360deg); } }
  @keyframes spa-fa { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-24px)} }
  @keyframes spa-fb { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-16px) translateX(-18px)} }
  @keyframes spa-exit { to { opacity:0; transform:scale(1.012); } }
`;
const SplashScreen = ({ onDone }) => {
  const [idx, setIdx] = useState(0);
  const [fade, setFade] = useState(true);
  const [exiting, setExiting] = useState(false);
  useEffect(() => {
    let i = 0;
    const iv = setInterval(() => {
      setFade(false);
      setTimeout(() => {
        i += 1;
        if (i >= SPLASH_MSGS.length) { clearInterval(iv); setExiting(true); setTimeout(onDone, 580); return; }
        setIdx(i); setFade(true);
      }, 300);
    }, 900);
    return () => clearInterval(iv);
  }, [onDone]);
  const pct = ((idx + 1) / SPLASH_MSGS.length) * 100;
  return (
    <>
      <style>{SPLASH_CSS}</style>
      <div style={{ position:'fixed', inset:0, zIndex:50, background:'#0f172a', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', animation: exiting ? 'spa-exit 0.55s cubic-bezier(0.4,0,1,1) forwards' : 'none' }}>
        <div style={{ position:'absolute', top:'7%', left:'4%', width:300, height:300, borderRadius:'50%', border:'1px solid rgba(155,30,50,0.09)', animation:'spa-fa 14s ease-in-out infinite', pointerEvents:'none' }}/>
        <div style={{ position:'absolute', bottom:'10%', right:'7%', width:160, height:160, borderRadius:'50%', background:'rgba(155,30,50,0.04)', animation:'spa-fb 10s ease-in-out infinite', pointerEvents:'none' }}/>
        <div style={{ marginBottom:44, textAlign:'center' }}>
          <div style={{ display:'inline-flex', alignItems:'center', justifyContent:'center', width:58, height:58, borderRadius:15, background:BRAND, marginBottom:16, boxShadow:'0 0 0 1px rgba(155,30,50,0.28), 0 10px 36px rgba(123,21,40,0.45)' }}>
            <span style={{ color:'#fff', fontWeight:900, fontSize:14, letterSpacing:'0.1em', fontFamily:'system-ui' }}>SPA</span>
          </div>
          <div style={{ color:'#f1f5f9', fontWeight:700, fontSize:17, letterSpacing:'-0.01em', fontFamily:'system-ui', marginBottom:3 }}>Sistema de Monitoreo</div>
          <div style={{ color:'rgba(148,163,184,0.65)', fontSize:11, fontWeight:600, letterSpacing:'0.26em', textTransform:'uppercase', fontFamily:'system-ui' }}>Sector Alterno · Tecámac</div>
        </div>
        <div style={{ position:'relative', marginBottom:34 }}>
          <svg width="58" height="58" viewBox="0 0 58 58" style={{ display:'block', animation:'spa-spin 1.25s linear infinite' }}>
            <circle cx="29" cy="29" r="24" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="2.5"/>
            <circle cx="29" cy="29" r="24" fill="none" stroke="#9B1E32" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="37.7 113.1" transform="rotate(-90 29 29)"/>
          </svg>
        </div>
        <p style={{ fontSize:13, fontWeight:500, fontFamily:'system-ui', color:'rgba(203,213,225,0.8)', opacity: fade ? 1 : 0, transition:'opacity 0.3s ease', minHeight:20, marginBottom:20 }}>{SPLASH_MSGS[idx]}</p>
        <div style={{ width:152, height:1.5, background:'rgba(255,255,255,0.07)', borderRadius:99, overflow:'hidden' }}>
          <div style={{ height:'100%', background:'#9B1E32', borderRadius:99, width:`${pct}%`, transition:'width 0.7s cubic-bezier(0.4,0,0.2,1)' }}/>
        </div>
      </div>
    </>
  );
};

// ── Icons ─────────────────────────────────────────────────────────────────────
const IcoPlus = () => (
  <svg width={15} height={15} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
  </svg>
);
const IcoHome = () => (
  <svg width={22} height={22} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.7}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12l8.954-8.955a1.126 1.126 0 011.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75" />
  </svg>
);
const IcoMap = () => (
  <svg width={22} height={22} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.7}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 6.75V15m6-6v8.25m.503 3.498l4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 00-1.006 0L3.622 5.689C3.24 5.88 3 6.27 3 6.695V19.18c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.994 2.497c.317.158.69.158 1.006 0z" />
  </svg>
);
const IcoPeople = () => (
  <svg width={22} height={22} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.7}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" />
  </svg>
);
const IcoX = () => (
  <svg width={18} height={18} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
  </svg>
);
const IcoSearch = () => (
  <svg width={16} height={16} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
  </svg>
);

// ── KPI Card ──────────────────────────────────────────────────────────────────
const KpiCard = ({ label, value, sub, color, wide }) => (
  <div className={`rounded-2xl p-4 flex flex-col justify-between border ${wide ? 'col-span-2' : ''}`}
    style={{ backgroundColor: (color ?? BRAND) + '0F', borderColor: (color ?? BRAND) + '20' }}>
    <p className="text-[10px] font-black uppercase tracking-[0.18em] leading-none mb-1" style={{ color: color ?? BRAND }}>{label}</p>
    <p className="text-2xl font-black tabular-nums leading-none mt-1" style={{ color: color ?? BRAND }}>{value}</p>
    {sub && <p className="text-xs text-slate-400 mt-1 leading-tight">{sub}</p>}
  </div>
);

// ── Alta Modal ────────────────────────────────────────────────────────────────
const AltaModal = ({ user, secciones, onClose, onSaved }) => {
  const [form, setForm] = useState({ nombre: '', a_paterno: '', a_materno: '', telefono_1: '', seccion: '', usuario: '', password: '1234' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [nextLista, setNextLista] = useState(null);

  useEffect(() => {
    supabase.from('ciudadania').select('ubt').eq('poligono', user.poligono).eq('puesto', 'SM')
      .order('ubt', { ascending: false }).limit(1)
      .then(({ data }) => {
        const n = data?.[0]?.ubt ? Number(data[0].ubt) + 1 : 1;
        setNextLista(n);
        setForm(f => ({ ...f, usuario: `sm${n}p${user.poligono}` }));
      });
  }, [user.poligono]);

  const set = (field, val) => setForm(f => ({ ...f, [field]: val }));

  const handleSave = async () => {
    if (!form.nombre.trim()) { setError('El nombre es requerido'); return; }
    if (!form.seccion) { setError('La sección es requerida'); return; }
    if (!form.usuario.trim()) { setError('El usuario es requerido'); return; }
    setSaving(true); setError('');
    const { error: dbErr } = await supabase.from('ciudadania').insert([{
      puesto: 'SM',
      poligono: user.poligono,
      ubt: nextLista,
      seccion: Number(form.seccion),
      nombre: form.nombre.trim(),
      a_paterno: form.a_paterno.trim(),
      a_materno: form.a_materno.trim(),
      telefono_1: form.telefono_1.trim() || null,
      usuario: form.usuario.trim().toLowerCase(),
      password: form.password || '1234',
      status: 'ACTIVO',
      municipio: 82,
      nombre_municipio: 'TECÁMAC',
    }]);
    if (dbErr) { setError('Error al guardar: ' + dbErr.message); setSaving(false); return; }
    onSaved();
  };

  const inputCls = 'w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm text-slate-800 bg-white focus:outline-none focus:ring-2 focus:border-transparent';
  const labelCls = 'block text-[11px] font-bold uppercase tracking-widest text-slate-500 mb-1';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" style={{ background: 'rgba(15,23,42,0.55)' }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden" style={{ maxHeight: '90dvh' }}>
        <div className="flex items-center justify-between px-5 pt-5 pb-4 border-b border-slate-100">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400 leading-none mb-0.5">Sector alterno · Lista {nextLista ?? '…'}</p>
            <p className="text-base font-bold text-slate-800">Alta de SM</p>
          </div>
          <button onClick={onClose} className="w-9 h-9 flex items-center justify-center rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200">
            <IcoX />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4 space-y-3" style={{ maxHeight: 'calc(90dvh - 130px)' }}>
          <div className="grid grid-cols-1 gap-3">
            <div>
              <label className={labelCls}>Nombre *</label>
              <input className={inputCls} value={form.nombre} onChange={e => set('nombre', e.target.value)} placeholder="Nombre" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Apellido paterno</label>
                <input className={inputCls} value={form.a_paterno} onChange={e => set('a_paterno', e.target.value)} placeholder="Paterno" />
              </div>
              <div>
                <label className={labelCls}>Apellido materno</label>
                <input className={inputCls} value={form.a_materno} onChange={e => set('a_materno', e.target.value)} placeholder="Materno" />
              </div>
            </div>
            <div>
              <label className={labelCls}>Teléfono</label>
              <input className={inputCls} value={form.telefono_1} onChange={e => set('telefono_1', e.target.value)} placeholder="10 dígitos" inputMode="tel" />
            </div>
            <div>
              <label className={labelCls}>Sección *</label>
              <select className={inputCls} value={form.seccion} onChange={e => set('seccion', e.target.value)}>
                <option value="">— Seleccionar sección —</option>
                {secciones.map(s => (
                  <option key={s.seccion} value={s.seccion}>
                    {s.seccion}{s.sector ? ` · Sector ${s.sector}` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Usuario *</label>
                <input className={inputCls} value={form.usuario} onChange={e => set('usuario', e.target.value)} placeholder="usuario" />
              </div>
              <div>
                <label className={labelCls}>Contraseña</label>
                <input className={inputCls} value={form.password} onChange={e => set('password', e.target.value)} placeholder="1234" />
              </div>
            </div>
          </div>
          {error && <p className="text-sm text-red-600 font-medium">{error}</p>}
          <div className="bg-slate-50 rounded-xl px-3 py-2.5 text-xs text-slate-500">
            <span className="font-semibold">Lista #</span> {nextLista ?? '…'} · asignada automáticamente
          </div>
        </div>
        <div className="px-5 pb-5 pt-3 border-t border-slate-100">
          <button onClick={handleSave} disabled={saving}
            className="w-full py-3 rounded-2xl text-sm font-bold text-white transition-all active:scale-[.98] disabled:opacity-60"
            style={{ background: `linear-gradient(135deg, ${BRAND} 0%, #A52040 100%)` }}>
            {saving ? 'Guardando…' : 'Guardar SM'}
          </button>
        </div>
      </div>
    </div>
  );
};

// ── Main Component ────────────────────────────────────────────────────────────
export default function CoordinadorAlterno() {
  const { usuario } = useParams();
  const navigate = useNavigate();

  const user = useMemo(() => {
    try { return JSON.parse(sessionStorage.getItem('user')); } catch { return null; }
  }, []);

  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('inicio');
  const [promotores, setPromotores] = useState([]);
  // seccionesDropdown: lightweight (seccion, sector) for the Alta modal dropdown
  const [seccionesDropdown, setSeccionesDropdown] = useState([]);
  // seccionesMapa: full geometry data, loaded lazily on first map open
  const [seccionesMapa, setSeccionesMapa] = useState([]);
  const [seccionesMapaCargadas, setSeccionesMapaCargadas] = useState(false);
  const [ciudadanosGeo, setCiudadanosGeo] = useState([]);
  const [mobProg, setMobProg] = useState({ loaded: false, bySM: {}, total: null, error: null });
  const [mobRefresh, setMobRefresh] = useState(0);
  const [showAlta, setShowAlta] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [seccionFiltro, setSeccionFiltro] = useState('');

  // Auth check
  useEffect(() => {
    if (!user || user.puesto?.toLowerCase() !== 'spa' || user.usuario !== usuario) {
      navigate('/');
    }
  }, [user, usuario, navigate]);

  // Initial load (lightweight: dropdown secciones + SMs + geo markers)
  useEffect(() => {
    if (!user) return;
    Promise.all([
      fetchSeccionesDropdown(),
      fetchPromotores(),
      fetchCiudadanosGeo(),
    ]).finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // Lazy-load full section geometry when map tab is first opened
  useEffect(() => {
    if (tab === 'mapa' && !seccionesMapaCargadas) {
      fetchSeccionesMapa();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  // Load mobilizers when SMs change
  useEffect(() => {
    if (!user) return;
    loadMovilizadores();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promotores, mobRefresh]);

  const fetchSeccionesDropdown = async () => {
    const { data } = await supabase.from('secciones').select('seccion, sector').order('seccion', { ascending: true });
    setSeccionesDropdown(data ?? []);
  };

  const fetchSeccionesMapa = async () => {
    const { data } = await supabase.from('secciones').select('*').order('seccion', { ascending: true });
    setSeccionesMapa(data ?? []);
    setSeccionesMapaCargadas(true);
  };

  const fetchPromotores = async () => {
    const { data } = await supabase.from('ciudadania').select('*')
      .eq('poligono', user.poligono).eq('puesto', 'SM').eq('status', 'ACTIVO')
      .order('ubt', { ascending: true });
    setPromotores(data ?? []);
  };

  const fetchCiudadanosGeo = async () => {
    const { data } = await supabase.from('ciudadania')
      .select('id, nombre, a_paterno, a_materno, latitud, longitud, puesto, ubt, seccion, telefono_1, url_foto_perfil')
      .eq('poligono', user.poligono).eq('status', 'ACTIVO').not('latitud', 'is', null);
    setCiudadanosGeo(data ?? []);
  };

  const loadMovilizadores = async () => {
    if (!promotores.length) {
      setMobProg({ loaded: true, bySM: {}, total: { count: 0, meta: 0, pct: 0 }, error: null });
      return;
    }
    const smUsers = promotores.map(sm => sm.usuario).filter(Boolean);
    try {
      const { data } = await supabaseAdmin.from('ciudadania')
        .select('id, nombre, a_paterno, a_materno, movilizador')
        .eq('puesto', 'MOVILIZADOR').eq('status', 'ACTIVO')
        .in('movilizador', smUsers);

      const bySM = {};
      (data ?? []).forEach(row => {
        if (!bySM[row.movilizador]) bySM[row.movilizador] = [];
        bySM[row.movilizador].push({
          id: row.id,
          name: [row.nombre, row.a_paterno, row.a_materno].filter(Boolean).join(' ') || 'Sin nombre',
        });
      });
      Object.values(bySM).forEach(rows => rows.sort((a, b) => a.name.localeCompare(b.name, 'es')));

      const count = (data ?? []).length;
      const meta = promotores.length * 10;
      const pct = meta > 0 ? Math.min((count / meta) * 100, 100) : 0;
      setMobProg({ loaded: true, bySM, total: { count, meta, pct }, error: null });
    } catch {
      setMobProg({ loaded: true, bySM: {}, total: null, error: true });
    }
  };

  // SMs grouped by section for the Inicio tab
  const smPorSeccion = useMemo(() => {
    const map = {};
    promotores.forEach(sm => {
      const sec = String(sm.seccion ?? '—');
      if (!map[sec]) map[sec] = [];
      map[sec].push(sm);
    });
    return Object.entries(map)
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([sec, sms]) => ({ seccion: sec, sms }));
  }, [promotores]);

  // SMs filtered for the SM tab
  const smsFiltrados = useMemo(() => {
    return promotores.filter(sm => {
      const matchBusqueda = !busqueda || fullName(sm).toLowerCase().includes(busqueda.toLowerCase());
      const matchSeccion = !seccionFiltro || String(sm.seccion) === seccionFiltro;
      return matchBusqueda && matchSeccion;
    });
  }, [promotores, busqueda, seccionFiltro]);

  // Unique sections from SMs for filter dropdown
  const seccionesConSM = useMemo(() => {
    return [...new Set(promotores.map(sm => String(sm.seccion)).filter(Boolean))].sort((a, b) => Number(a) - Number(b));
  }, [promotores]);

  // KPI computations
  const seccionesCubiertas = useMemo(() => new Set(promotores.map(sm => sm.seccion)).size, [promotores]);
  const { total: mobTotal } = mobProg;

  if (!user) return null;
  if (loading) return <SplashScreen onDone={() => setLoading(false)} />;

  const mobColor = mobTotal ? semCol(mobTotal.pct) : '#9CA3AF';
  const mobPctStr = mobTotal ? `${mobTotal.pct.toFixed(1)}%` : '—';

  return (
    <div className="flex flex-col select-none" style={{ height: '100dvh', backgroundColor: '#F4F5F7', overflow: 'hidden', overscrollBehavior: 'none' }}>

      {/* Header */}
      <header className="flex-shrink-0 flex items-center gap-3 px-4 border-b border-slate-100/80"
        style={{ minHeight: 56, paddingTop: 'env(safe-area-inset-top)', background: 'linear-gradient(135deg, #ffffff 0%, #fdf6f7 100%)', boxShadow: '0 1px 0 rgba(0,0,0,0.04)' }}>
        <div className="w-9 h-9 rounded-2xl flex items-center justify-center text-white text-[10px] font-black flex-shrink-0 shadow-sm"
          style={{ background: `linear-gradient(135deg, ${BRAND} 0%, #A52040 100%)` }}>SPA</div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-slate-900 truncate leading-tight">{fullName(user)}</p>
          <div className="flex items-center gap-1.5 mt-0.5">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 flex-shrink-0" />
            <p className="text-[11px] text-slate-400 leading-none font-medium">Sector Alterno · Tecámac</p>
          </div>
        </div>
        <button onClick={() => setShowAlta(true)}
          className="flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-xl text-white flex-shrink-0 transition-all active:scale-95 active:opacity-80 shadow-sm"
          style={{ background: `linear-gradient(135deg, ${BRAND} 0%, #A52040 100%)` }}>
          <IcoPlus /> Alta SM
        </button>
      </header>

      {/* Content */}
      <main className="flex-1 overflow-hidden relative">

        {/* Tab: Inicio */}
        {tab === 'inicio' && (
          <div className="h-full overflow-y-auto">
            <div className="p-4 space-y-4" style={{ paddingBottom: 80 }}>

              {/* KPI grid */}
              <div className="grid grid-cols-2 gap-3">
                <KpiCard label="SM Activas" value={fmt(promotores.length)} sub="en sector alterno" />
                <KpiCard label="Secciones" value={fmt(seccionesCubiertas)} sub="con al menos 1 SM" color="#1E40AF" />
                <KpiCard label="Movilizadores" value={fmt(mobTotal?.count ?? '—')} sub={`meta: ${fmt(mobTotal?.meta ?? '—')}`} color="#16A34A" />
                <KpiCard label="Avance MGS" value={mobPctStr} sub={mobTotal ? semLbl(mobTotal.pct) : 'Cargando…'} color={mobColor} />
              </div>

              {/* Avance movilizadores barra */}
              {mobTotal && (
                <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400 leading-none mb-1">Desdoble movilizadores</p>
                      <p className="text-sm font-bold text-slate-800">Avance MGS</p>
                    </div>
                    <span className="text-xs font-bold px-2.5 py-1 rounded-full text-white" style={{ backgroundColor: mobColor }}>
                      {semLbl(mobTotal.pct)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 mb-3">
                    {[['Registrados', fmt(mobTotal.count)], ['Meta', fmt(mobTotal.meta)], ['Avance', mobPctStr]].map(([lbl, val]) => (
                      <div key={lbl} className="rounded-xl p-3 text-center border border-slate-100 bg-slate-50">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 leading-none mb-1">{lbl}</p>
                        <p className="text-lg font-black tabular-nums text-slate-700">{val}</p>
                      </div>
                    ))}
                  </div>
                  <div className="h-2.5 rounded-full overflow-hidden bg-slate-100">
                    <div className="h-full rounded-full transition-all duration-500" style={{ width: `${mobTotal.pct}%`, backgroundColor: mobColor }} />
                  </div>
                  <p className="text-xs text-slate-400 mt-2">Meta: 10 movilizadores por SM activa</p>
                </div>
              )}

              {/* SM por sección */}
              {smPorSeccion.length > 0 ? (
                <div className="space-y-3">
                  <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400 px-1">SM por sección</p>
                  {smPorSeccion.map(({ seccion, sms }) => (
                    <div key={seccion} className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
                      <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-50">
                        <div className="w-9 h-9 rounded-xl flex items-center justify-center text-white text-xs font-black flex-shrink-0"
                          style={{ background: `linear-gradient(135deg, ${BRAND} 0%, #A52040 100%)` }}>{seccion}</div>
                        <div>
                          <p className="text-sm font-bold text-slate-800">Sección {seccion}</p>
                          <p className="text-xs text-slate-400">{sms.length} SM{sms.length !== 1 ? 's' : ''}</p>
                        </div>
                      </div>
                      <div className="divide-y divide-slate-50">
                        {sms.map(sm => (
                          <div key={sm.id} className="px-4 py-3 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-semibold text-slate-800 leading-tight truncate">{fullName(sm)}</p>
                                <p className="text-xs text-slate-400 mt-0.5">Lista #{sm.ubt} · {sm.telefono_1 ?? 'Sin teléfono'}</p>
                              </div>
                            </div>
                            <SMMobilizers sm={sm} progress={mobProg} onRetry={() => setMobRefresh(r => r + 1)} />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-8 text-center">
                  <p className="text-sm text-slate-400">No hay SMs registradas aún.</p>
                  <button onClick={() => setShowAlta(true)} className="mt-3 text-sm font-bold px-4 py-2 rounded-xl text-white"
                    style={{ backgroundColor: BRAND }}>+ Alta SM</button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab: Mapa */}
        {tab === 'mapa' && (
          <div className="h-full">
            {!seccionesMapaCargadas ? (
              <div className="h-full flex items-center justify-center">
                <p className="text-sm text-slate-400">Cargando mapa…</p>
              </div>
            ) : (
              <MapTerritorial
                secciones={seccionesMapa}
                ciudadanos={ciudadanosGeo}
                fraccionesGeo={[]}
                afiliacionBySec={{}}
                mercadoBySec={{}}
                movilizadoresBySec={{}}
                hasMercado={false}
                readOnly={true}
                initialStyle="claro"
              />
            )}
          </div>
        )}

        {/* Tab: SM */}
        {tab === 'sm' && (
          <div className="h-full overflow-y-auto">
            <div className="p-4 space-y-3" style={{ paddingBottom: 80 }}>

              {/* Filtros */}
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-3 space-y-2">
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"><IcoSearch /></span>
                  <input
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 bg-slate-50"
                    placeholder="Buscar por nombre…"
                    value={busqueda}
                    onChange={e => setBusqueda(e.target.value)}
                  />
                </div>
                <select
                  className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none bg-slate-50"
                  value={seccionFiltro}
                  onChange={e => setSeccionFiltro(e.target.value)}>
                  <option value="">Todas las secciones</option>
                  {seccionesConSM.map(s => <option key={s} value={s}>Sección {s}</option>)}
                </select>
              </div>

              {/* Contador */}
              <p className="text-xs text-slate-400 px-1">
                {smsFiltrados.length} de {promotores.length} SM{promotores.length !== 1 ? 's' : ''}
              </p>

              {/* Lista */}
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden divide-y divide-slate-50">
                {smsFiltrados.length === 0 ? (
                  <p className="text-sm text-slate-400 text-center py-8">Sin resultados</p>
                ) : smsFiltrados.map(sm => (
                  <div key={sm.id} className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl flex items-center justify-center text-white text-[11px] font-black flex-shrink-0"
                        style={{ background: `linear-gradient(135deg, ${BRAND}99 0%, #A5204088 100%)` }}>
                        {sm.ubt ?? '—'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-800 leading-tight truncate">{fullName(sm)}</p>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Secc. {sm.seccion} · Lista #{sm.ubt} · @{sm.usuario}
                        </p>
                      </div>
                      <span className="text-xs font-bold px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 flex-shrink-0">
                        {(mobProg.bySM?.[sm.usuario]?.length ?? 0)}/10
                      </span>
                    </div>
                    {sm.telefono_1 && (
                      <p className="text-xs text-slate-400 mt-1 ml-12">📞 {sm.telefono_1}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Tab bar */}
      <nav className="flex-shrink-0 flex border-t border-slate-100 bg-white"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)', boxShadow: '0 -1px 0 rgba(0,0,0,0.04)' }}>
        {[
          { id: 'inicio', label: 'Inicio', icon: <IcoHome /> },
          { id: 'mapa',   label: 'Mapa',   icon: <IcoMap /> },
          { id: 'sm',     label: 'SM',     icon: <IcoPeople /> },
        ].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className="flex-1 flex flex-col items-center justify-center gap-0.5 py-2.5 transition-colors"
            style={{ color: tab === t.id ? BRAND : '#9CA3AF' }}>
            {t.icon}
            <span className="text-[10px] font-bold leading-none">{t.label}</span>
            {tab === t.id && <span className="w-1 h-1 rounded-full mt-0.5" style={{ backgroundColor: BRAND }} />}
          </button>
        ))}
      </nav>

      {/* Alta SM Modal */}
      {showAlta && (
        <AltaModal
          user={user}
          secciones={seccionesDropdown}
          onClose={() => setShowAlta(false)}
          onSaved={async () => {
            setShowAlta(false);
            await fetchPromotores();
            await fetchCiudadanosGeo();
          }}
        />
      )}
    </div>
  );
}

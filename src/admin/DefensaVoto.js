import React, { useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { LiaArrowLeftSolid, LiaSearchSolid, LiaDownloadSolid, LiaExternalLinkAltSolid, LiaVoteYeaSolid } from 'react-icons/lia';
import catalogo from '../data/casillasTecamac2024.json';
import DefensaVotoRC from './DefensaVotoRC';
import DefensaVotoHistorico from './DefensaVotoHistorico';
import { agruparSecciones, casillasCSV, filtrarCasillas, puedeConsultarCasillas, resumenCasillas, TIPOS_CASILLA } from '../utils/casillasElectorales';

const fuentes = [
  { titulo: 'Catálogo de casillas de Tecámac · SIGE 2024', url: catalogo.urlFuente,
    detalle: 'IEEM. Consulta por municipio, sección y casilla. Fuente de los domicilios y registros de este visor.' },
  { titulo: 'Memoria municipal de Tecámac 2024', url: 'https://www.ieem.org.mx/memoelec/2024/M/JM082_VF.pdf',
    detalle: 'IEEM. Páginas impresas 23 y 94: desglose por tipo y reporte de instalación.' },
  { titulo: 'Modelo de casilla única 2026–2027', url: 'https://sidof.segob.gob.mx/notas/docFuente/5796656',
    detalle: 'Acuerdo INE/CG469/2026. Considerandos 16 a 22: aprobación de casillas, funcionariado y representación.' },
  { titulo: 'Registro y acreditación de representantes 2027', url: 'https://centralelectoral.ine.mx/2026/10/22/aprueba-ine-modelo-para-acreditar-representaciones-de-partidos-politicos-y-candidaturas-independientes-en-el-proceso-electoral-2026-2027/',
    detalle: 'INE. Comunicado del 22 de octubre de 2026 sobre el sistema de solicitudes, sustituciones y acreditación.' },
  { titulo: 'Preguntas frecuentes de la elección judicial 2025', url: 'https://ine.mx/preguntas-frecuentes-eleccion-poder-judicial/',
    detalle: 'INE. Explica por qué la elección judicial tuvo reglas de participación distintas.' },
];
const format = n => n.toLocaleString('es-MX');
const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700';
const controlClass = `min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 ${focus}`;
const totales = resumenCasillas(catalogo.casillas);

function FuentesRequisitos() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section aria-labelledby="referencia-heading" className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 id="referencia-heading" className="text-lg font-bold text-slate-900">Qué información estás consultando</h2>
        <dl className="mt-5 space-y-4 text-sm">
          <div><dt className="font-semibold text-slate-800">Casillas ordinarias de 2024</dt>
            <dd className="mt-1 leading-relaxed text-slate-600">El catálogo individual del IEEM contiene 599 casillas en 197 secciones de Tecámac, correspondientes a los distritos locales 22 y 33. Cada combinación de sección y casilla aparece una sola vez.</dd></div>
          <div><dt className="font-semibold text-slate-800">Una inconsistencia en la memoria municipal</dt>
            <dd className="mt-1 leading-relaxed text-slate-600">La tabla de la página 23 imprime un total de 607, pero sus componentes suman 599. La página 94 reporta 599 casillas instaladas; ese número coincide con el catálogo individual.</dd></div>
          <div><dt className="font-semibold text-slate-800">La elección judicial de 2025 es otra referencia</dt>
            <dd className="mt-1 leading-relaxed text-slate-600">Tuvo un modelo de casilla seccional y no contempló la participación de representantes de partidos. Sus registros no se mezclan con este catálogo.</dd></div>
        </dl>
        <p className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm leading-relaxed text-amber-900">Los domicilios y las secciones aquí mostrados corresponden a 2024. Para conocer dónde votar en 2027, consulta la publicación oficial de ese proceso.</p>
      </section>
      <section aria-labelledby="requisitos-heading" className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 id="requisitos-heading" className="text-lg font-bold text-slate-900">Marco de representación 2027</h2>
        <p className="mt-2 text-xs text-slate-500">Revisión de fuentes: 13 de noviembre de 2026</p>
        <dl className="mt-5 space-y-4 text-sm">
          <div><dt className="font-semibold text-slate-800">Propietarios y suplentes</dt>
            <dd className="mt-1 leading-relaxed text-slate-600">El considerando 22 del Acuerdo INE/CG469/2026 establece que los partidos nacionales pueden acreditar dos propietarios y dos suplentes ante una casilla única en elecciones concurrentes. Distingue una representación propietaria y una suplente para cada ámbito, federal y local.</dd></div>
          <div><dt className="font-semibold text-slate-800">Acreditación ante la autoridad electoral</dt>
            <dd className="mt-1 leading-relaxed text-slate-600">El INE aprobó un sistema específico para solicitudes, sustituciones y acreditación del proceso 2026–2027. Un registro en MGapp no constituye un nombramiento ni una acreditación del INE.</dd></div>
          <div><dt className="font-semibold text-slate-800">Figuras distintas</dt>
            <dd className="mt-1 leading-relaxed text-slate-600">Las personas representantes no son el funcionariado de mesa directiva de casilla. La integración ciudadana de la mesa y la representación tienen procedimientos distintos.</dd></div>
          <div><dt className="font-semibold text-slate-800">Catálogo del proceso correspondiente</dt>
            <dd className="mt-1 leading-relaxed text-slate-600">Los consejos distritales determinan el número y ubicación de las casillas. El histórico de 2024 no equivale a una aprobación de casillas para 2027.</dd></div>
        </dl>
      </section>
      <section aria-labelledby="fuentes-heading" className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-2">
        <h2 id="fuentes-heading" className="text-lg font-bold text-slate-900">Fuentes oficiales</h2>
        <p className="mt-1 text-sm text-slate-500">Catálogo consultado el 13 de noviembre de 2026. Abre cada publicación para revisar su contenido completo.</p>
        <ul className="mt-4 divide-y divide-slate-100">
          {fuentes.map(f => <li key={f.url} className="py-3">
            <a href={f.url} target="_blank" rel="noopener noreferrer" className={`inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-rose-900 underline decoration-rose-200 underline-offset-4 hover:decoration-rose-700 ${focus}`}>
              {f.titulo}<LiaExternalLinkAltSolid aria-hidden="true" className="shrink-0" />
              <span className="sr-only">(abre en otra pestaña)</span>
            </a>
            <p className="text-sm text-slate-500">{f.detalle}</p>
          </li>)}
        </ul>
      </section>
    </div>
  );
}

function VisorCasillas() {
  const navigate = useNavigate();
  const [tab, setTab] = useState(process.env.NODE_ENV === 'development' ? 'historico' : 'rc');
  const [busqueda, setBusqueda] = useState('');
  const [distrito, setDistrito] = useState('');
  const [tipo, setTipo] = useState('');
  const [seleccionada, setSeleccionada] = useState(null);
  const [exportMessage, setExportMessage] = useState('');
  const casillas = useMemo(() => filtrarCasillas(catalogo.casillas, { busqueda, distrito, tipo }), [busqueda, distrito, tipo]);
  const secciones = useMemo(() => agruparSecciones(casillas), [casillas]);
  const actual = secciones.find(s => s.seccion === seleccionada) || secciones[0];
  const filtered = Boolean(busqueda.trim() || distrito || tipo);
  const clearFilters = () => { setBusqueda(''); setDistrito(''); setTipo(''); setSeleccionada(null); };
  const exportCSV = () => {
    try {
      const blob = new Blob([casillasCSV(casillas, catalogo)], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'casillas-tecamac-2024-consulta.csv';
      document.body.appendChild(a); a.click(); a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportMessage(`Se exportaron ${casillas.length} casillas de la consulta filtrada.`);
    } catch {
      setExportMessage('No se pudo descargar la consulta. Intenta de nuevo.');
    }
  };

  return <main className="min-h-screen bg-[#fdf8f9] text-slate-800">
    <header className="bg-[#7B1528] text-white">
      <div className="mx-auto max-w-7xl px-4 pb-6 pt-4 sm:px-6">
        <button type="button" onClick={() => navigate(-1)} className="mb-4 inline-flex min-h-[44px] items-center gap-2 rounded-lg px-2 text-sm text-rose-100 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
          <LiaArrowLeftSolid aria-hidden="true" /> Volver
        </button>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div><p className="mb-1 text-xs font-medium uppercase tracking-widest text-rose-200">Tecámac · Consulta administrativa</p>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Defensa del Voto 2027</h1>
            <p className="mt-2 text-sm text-rose-100">Registro de RC, casillas históricas y referencias oficiales</p></div>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/30 px-3 py-2 text-sm"><LiaVoteYeaSolid size={18} aria-hidden="true" /> Catálogo 2024</span>
        </div>
      </div>
    </header>

    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <p className="mb-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900">
        <strong>Referencia histórica de 2024.</strong> Los domicilios y conteos no corresponden al catálogo de 2027.
      </p>
      <section aria-label="Resumen municipal del catálogo 2024" className="mb-6 rounded-xl border border-rose-100 bg-white px-5 py-4">
        <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
          <div><p className="text-xs text-slate-500">Casillas en Tecámac · 2024</p><p className="mt-1 text-3xl font-bold tabular-nums text-[#7B1528]">{format(totales.casillas)}</p></div>
          <div><p className="text-xs text-slate-500">Secciones</p><p className="mt-1 text-3xl font-bold tabular-nums">{format(totales.secciones)}</p></div>
          <dl className="flex flex-1 flex-wrap gap-x-5 gap-y-2 text-xs sm:justify-end">
            {Object.entries(TIPOS_CASILLA).map(([key, label]) => <div key={key}><dt className="text-slate-500">{label}</dt><dd className="mt-1 text-base font-semibold tabular-nums">{totales.tipos[key]}</dd></div>)}
          </dl>
        </div>
      </section>

      <div className="mb-5 flex flex-wrap gap-2" aria-label="Vistas del módulo">
        {[...(process.env.NODE_ENV !== 'production' ? [['historico', 'RC y actas 2024']] : []), ['rc', 'Avance RC'], ['casillas', 'Casillas 2024'], ['fuentes', 'Fuentes y requisitos']].map(([key, label]) => <button type="button" key={key} aria-pressed={tab === key} onClick={() => setTab(key)}
          className={`min-h-[44px] rounded-lg px-4 text-sm font-semibold ${focus} ${tab === key ? 'bg-[#7B1528] text-white' : 'border border-rose-100 bg-white text-slate-600 hover:bg-rose-50'}`}>{label}</button>)}
      </div>

      {tab === 'historico' ? <DefensaVotoHistorico /> : tab === 'rc' ? <DefensaVotoRC /> : tab === 'fuentes' ? <FuentesRequisitos /> : <>
        <section aria-label="Filtros de casillas" className="mb-5 rounded-xl border border-slate-200 bg-white p-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr]">
            <div><label htmlFor="casillas-busqueda" className="mb-2 block text-xs font-semibold text-slate-600">Buscar sección, casilla o domicilio</label>
              <div className="relative"><LiaSearchSolid aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 text-slate-400" />
                <input id="casillas-busqueda" type="search" value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Ej. 4188, C1 o nombre de escuela" className={`${controlClass} pl-9`} /></div></div>
            <div><label htmlFor="casillas-distrito" className="mb-2 block text-xs font-semibold text-slate-600">Distrito local de 2024</label>
              <select id="casillas-distrito" value={distrito} onChange={e => setDistrito(e.target.value)} className={controlClass}>
                <option value="">Todos los distritos</option><option value="22">22 · Ojo de Agua</option><option value="33">33 · Ojo de Agua</option>
              </select></div>
            <div><label htmlFor="casillas-tipo" className="mb-2 block text-xs font-semibold text-slate-600">Tipo de casilla</label>
              <select id="casillas-tipo" value={tipo} onChange={e => setTipo(e.target.value)} className={controlClass}>
                <option value="">Todos los tipos</option>{Object.entries(TIPOS_CASILLA).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select></div>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <p role="status" className="text-sm text-slate-500">{format(casillas.length)} casillas en {format(secciones.length)} secciones{filtered ? ' coinciden con los filtros' : ' en el catálogo'}.</p>
            <div className="flex flex-wrap gap-2">
              {filtered && <button type="button" onClick={clearFilters} className={`min-h-[44px] rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 ${focus}`}>Limpiar filtros</button>}
              <button type="button" onClick={exportCSV} disabled={!casillas.length} className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-rose-200 px-3 text-sm font-semibold text-rose-900 hover:bg-rose-50 disabled:opacity-40 ${focus}`}>
                <LiaDownloadSolid aria-hidden="true" /> Exportar consulta (CSV)
              </button>
            </div>
          </div>
          {exportMessage && <p role="status" className="mt-2 text-xs text-slate-600">{exportMessage}</p>}
        </section>

        {!actual ? <section className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <h2 className="font-bold text-slate-800">Sin coincidencias en el catálogo de 2024</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-500">Una sección actual puede no aparecer en este histórico. Su ausencia no significa que tenga cero casillas en 2027.</p>
          <button type="button" onClick={clearFilters} className={`mt-4 min-h-[44px] rounded-lg bg-[#7B1528] px-4 text-sm font-semibold text-white ${focus}`}>Ver todo el catálogo</button>
        </section> : <div className="grid items-start gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside aria-label="Secciones electorales" className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-100 px-4 py-4"><h2 className="font-bold text-slate-800">Secciones de 2024</h2><p className="mt-1 text-xs text-slate-500">Selecciona una para ver sus casillas.</p></div>
            <div className="p-4 lg:hidden"><label htmlFor="casillas-seccion" className="mb-2 block text-sm font-semibold">Sección electoral</label>
              <select id="casillas-seccion" value={actual.seccion} onChange={e => setSeleccionada(Number(e.target.value))} className={controlClass}>
                {secciones.map(s => <option key={s.seccion} value={s.seccion}>{s.seccion} · {s.casillas.length} {s.casillas.length === 1 ? 'casilla' : 'casillas'}</option>)}
              </select></div>
            <div className="hidden max-h-[640px] overflow-y-auto p-2 lg:block">
              {secciones.map(s => <button key={s.seccion} type="button" aria-pressed={s.seccion === actual.seccion} aria-controls="casillas-detalle" onClick={() => setSeleccionada(s.seccion)}
                className={`mb-1 flex min-h-[58px] w-full items-center justify-between rounded-lg px-3 py-2 text-left ${focus} ${s.seccion === actual.seccion ? 'bg-rose-50 text-rose-900 ring-1 ring-inset ring-rose-200' : 'text-slate-600 hover:bg-slate-50'}`}>
                <span><span className="block text-sm font-bold tabular-nums">Sección {s.seccion}</span><span className="text-xs">Distrito local {s.distritoLocal}</span></span>
                <span className="text-right"><span className="block text-sm font-bold tabular-nums">{s.casillas.length}</span><span className="text-xs">{s.casillas.length === 1 ? 'casilla' : 'casillas'}</span></span>
              </button>)}
            </div>
          </aside>
          <section id="casillas-detalle" aria-labelledby="casillas-detalle-heading" className="min-w-0 rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-100 px-5 py-5">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Distrito local {actual.distritoLocal} · Histórico 2024</p>
              <div className="mt-1 flex flex-wrap items-baseline justify-between gap-2"><h2 id="casillas-detalle-heading" className="text-xl font-bold text-slate-900">Sección {actual.seccion}</h2><p className="text-sm text-slate-500">{actual.casillas.length} {filtered ? 'casillas en la consulta' : 'casillas'}</p></div>
            </div>
            <ul className="divide-y divide-slate-100">
              {actual.casillas.map(c => <li key={c.id} className="px-5 py-4 sm:flex sm:gap-5">
                <div className="mb-2 shrink-0 sm:mb-0 sm:w-36"><p className="font-bold tabular-nums text-[#7B1528]">Casilla {c.casilla}</p><p className="mt-1 text-xs text-slate-500">{TIPOS_CASILLA[c.tipo]}</p></div>
                <div className="min-w-0"><p className="mb-1 text-xs text-slate-400">Domicilio publicado en 2024</p><p className="break-words text-sm leading-relaxed text-slate-700">{c.domicilio}</p></div>
              </li>)}
            </ul>
            <p className="border-t border-slate-100 px-5 py-4 text-xs text-slate-500">Fuente: {catalogo.fuente}. Consulta del 13/11/2026.</p>
          </section>
        </div>}
      </>}
    </div>
  </main>;
}

export default function DefensaVoto() {
  // Navigation restriction consistent with admin roles. Catalog data is public;
  // this client-side check is not a substitute for server authorization of PII.
  if (!puedeConsultarCasillas(sessionStorage.getItem('user'))) return <Navigate to="/" replace />;
  return <VisorCasillas />;
}

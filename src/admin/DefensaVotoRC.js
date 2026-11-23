import React, { useMemo, useState } from 'react';
import catalogo from '../data/casillasTecamac2024.json';
import useSectoresCasillas from '../hooks/useSectoresCasillas';
import { TIPOS_CASILLA } from '../utils/casillasElectorales';
import { agruparRC, cruzarSectores, etiquetaSector, filtrarCasillasRC, prepararCasillasRC, reporteRCCSV, resumirRC, SIN_SECTOR } from '../utils/defensaVoto';

const SIN_REGISTROS = [];
const INICIAL = { sector: '', seccion: '', casilla: '', distrito: '', tipo: '', estado: '', busqueda: '' };
const numero = n => n.toLocaleString('es-MX');
const unidades = (n, singular, plural) => `${numero(n)} ${n === 1 ? singular : plural}`;
const porcentaje = n => `${n.toLocaleString('es-MX', { maximumFractionDigits: 1 })}%`;
const foco = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700';
const control = `min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm ${foco}`;
const boton = `min-h-[44px] rounded-lg border border-rose-200 px-3 text-sm font-semibold text-rose-900 hover:bg-rose-50 ${foco}`;

function Indicadores({ resumen, titulo }) {
  const items = [
    ['Casillas', numero(resumen.casillas), `${unidades(resumen.secciones, 'sección', 'secciones')} en esta consulta`],
    ['Meta RC', numero(resumen.meta), `${numero(resumen.propietarios.meta)} propietarios + ${numero(resumen.suplentes.meta)} suplentes`],
    ['Capturados', numero(resumen.capturados), `${numero(resumen.propietarios.capturados)} propietarios + ${numero(resumen.suplentes.capturados)} suplentes`],
    ['Pendientes', numero(resumen.pendientes), 'Espacios por completar'],
    ['Avance', porcentaje(resumen.porcentaje), `${resumen.completas} de ${unidades(resumen.casillas, 'casilla completa', 'casillas completas')}`],
  ];
  return <section aria-label="Totales RC de la consulta" className="rounded-xl border border-rose-100 bg-white p-5">
    <h2 className="mb-4 font-bold text-slate-900">{titulo}</h2>
    <dl className="grid grid-cols-2 gap-x-5 gap-y-6 lg:grid-cols-5">
      {items.map(([label, value, detail]) => <div key={label}>
        <dt className="text-sm text-slate-600">{label}</dt>
        <dd className="mt-1 text-2xl font-bold tabular-nums text-[#7B1528]">{value}</dd>
        <dd className="mt-1 text-xs leading-relaxed text-slate-500">{detail}</dd>
      </div>)}
    </dl>
    <div role="progressbar" aria-label="Avance de captura de la consulta" aria-valuemin={0} aria-valuemax={resumen.meta || 1} aria-valuenow={resumen.capturados}
      aria-valuetext={`${resumen.capturados} de ${resumen.meta} espacios capturados`} className="mt-5 h-2 overflow-hidden rounded-full bg-slate-100">
      <div className="h-full bg-[#7B1528] motion-safe:transition-[width]" style={{ width: `${resumen.porcentaje}%` }} />
    </div>
  </section>;
}

function Desglose({ grupos, nivel, onSelect }) {
  const [vista, setVista] = useState('grafica');
  const max = Math.max(1, ...grupos.map(g => g.meta));
  return <section aria-labelledby="rc-desglose" className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div><h2 id="rc-desglose" className="font-bold text-slate-900">Avance por {nivel === 'sector' ? 'sector' : 'sección'}</h2>
        <p className="mt-1 text-xs text-slate-500">Selecciona una fila para abrir su detalle.</p></div>
      <div className="flex gap-1" aria-label="Presentación del desglose">
        {[['grafica', 'Gráfica'], ['tabla', 'Tabla']].map(([key, name]) => <button type="button" key={key} aria-pressed={vista === key} onClick={() => setVista(key)}
          className={`${boton} ${vista === key ? 'bg-rose-50' : ''}`}>{name}</button>)}
      </div>
    </div>
    {vista === 'grafica' ? <figure aria-label={`Gráfica de meta y captura por ${nivel}`}>
      <figcaption className="mb-3 flex flex-wrap gap-4 text-xs text-slate-600">
        <span className="inline-flex items-center gap-2"><span className="h-2 w-3 bg-[#7B1528]" />Capturados</span>
        <span className="inline-flex items-center gap-2"><span className="h-2 w-3 bg-slate-200" />Pendientes</span>
        <span>Longitud total: meta RC</span>
      </figcaption>
      <div className="max-h-[480px] space-y-1 overflow-y-auto p-1">
        {grupos.map(g => <button key={g.key} type="button" aria-label={`Ver ${g.nombre.toLowerCase()}`} onClick={() => onSelect(g.key)} className={`block w-full rounded-lg p-3 text-left hover:bg-rose-50 ${foco}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm"><span className="font-semibold">{g.nombre}</span><span className="tabular-nums">{g.capturados} / {numero(g.meta)} RC <span className="text-slate-500">({porcentaje(g.porcentaje)})</span></span></div>
          <div aria-hidden="true" className="my-2 flex h-2.5 overflow-hidden rounded-full" style={{ width: `${100 * g.meta / max}%` }}>
            <span className="bg-[#7B1528]" style={{ width: `${g.porcentaje}%` }} /><span className="flex-1 bg-slate-200" />
          </div>
          <p className="text-xs text-slate-500">{unidades(g.casillas, 'casilla', 'casillas')} · {unidades(g.secciones, 'sección', 'secciones')} · {g.propietarios.meta} propietarios + {g.suplentes.meta} suplentes</p>
        </button>)}
      </div>
    </figure> : <div className="max-h-[480px] overflow-auto">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Metas y capturas por {nivel}</caption>
        <thead className="sticky top-0 bg-slate-50 text-xs text-slate-600"><tr>
          {['Unidad', 'Casillas', 'Propietarios', 'Suplentes', 'Meta RC', 'Capturados', 'Pendientes', 'Avance'].map(label => <th key={label} scope="col" className="whitespace-nowrap px-3 py-3">{label}</th>)}
        </tr></thead>
        <tbody className="divide-y divide-slate-100">{grupos.map(g => <tr key={g.key}>
          <th scope="row" className="px-1"><button type="button" onClick={() => onSelect(g.key)} className={`${boton} whitespace-nowrap border-transparent`}>{g.nombre}</button></th>
          {[g.casillas, g.propietarios.meta, g.suplentes.meta, g.meta, g.capturados, g.pendientes].map((value, index) => <td key={index} className="px-3 py-3 tabular-nums">{numero(value)}</td>)}
          <td className="px-3 tabular-nums">{porcentaje(g.porcentaje)}</td>
        </tr>)}</tbody>
      </table>
    </div>}
  </section>;
}

function CasillaRC({ casilla }) {
  return <section aria-label={`Cargos RC de la casilla ${casilla.casilla}`} className="rounded-xl border border-rose-200 bg-white p-5">
    <div className="flex flex-wrap justify-between gap-3">
      <div><p className="text-sm text-slate-500">{etiquetaSector(casilla.sector)} · Sección {casilla.seccion}</p>
        <h2 className="mt-1 text-xl font-bold text-slate-900">Casilla {casilla.casilla}</h2><p className="text-sm text-slate-500">{TIPOS_CASILLA[casilla.tipo]}</p></div>
      <p className="text-lg font-bold tabular-nums text-[#7B1528]">{casilla.capturados} / {casilla.meta} RC</p>
    </div>
    <p className="mt-4 text-xs font-semibold text-slate-500">Domicilio histórico de 2024</p>
    <p className="mt-1 text-sm leading-relaxed text-slate-700">{casilla.domicilio}</p>
    <dl className="mt-5 grid gap-3 sm:grid-cols-2">
      {casilla.cargos.map(cargo => <div key={cargo.id} className={`rounded-lg border p-4 ${cargo.conflicto ? 'border-amber-300 bg-amber-50' : cargo.registro ? 'border-rose-200 bg-rose-50' : 'border-slate-200 bg-slate-50'}`}>
        <dt className="text-sm font-semibold text-slate-700">{cargo.nombre}</dt>
        <dd className="mt-2 text-sm">{cargo.conflicto ? 'Revisar asignaciones duplicadas' : cargo.registro?.nombre || 'Sin registro'}</dd>
        <dd className="mt-1 text-xs text-slate-500">{cargo.conflicto ? 'No se cuenta como espacio cubierto' : cargo.registro ? 'Capturado' : 'Pendiente de captura'}</dd>
      </div>)}
    </dl>
  </section>;
}

export default function DefensaVotoRC({ registros = SIN_REGISTROS }) {
  const territorio = useSectoresCasillas();
  const [filtros, setFiltros] = useState(INICIAL);
  const [mensaje, setMensaje] = useState('');
  const modelo = useMemo(() => prepararCasillasRC(cruzarSectores(catalogo.casillas, territorio.secciones), registros), [territorio.secciones, registros]);
  const consulta = useMemo(() => filtrarCasillasRC(modelo, filtros), [modelo, filtros]);
  const resumen = useMemo(() => resumirRC(consulta), [consulta]);
  const nivel = filtros.sector ? 'seccion' : 'sector';
  const grupos = useMemo(() => agruparRC(consulta, nivel), [consulta, nivel]);
  const opcionesSeccion = useMemo(() => agruparRC(filtrarCasillasRC(modelo, { ...filtros, seccion: '', casilla: '' }), 'seccion'), [modelo, filtros]);
  const opcionesCasilla = useMemo(() => filtrarCasillasRC(modelo, { ...filtros, casilla: '' }), [modelo, filtros]);
  const casillaActual = filtros.casilla ? consulta.find(c => c.id === filtros.casilla) : null;
  const sinSector = modelo.filter(c => c.sector === SIN_SECTOR);
  const seccionesSinSector = [...new Set(sinSector.map(c => c.seccion))];
  const seccionesHistoricas = new Set(modelo.map(c => Number(c.seccion)));
  const actualesSinHistorico = new Set(territorio.secciones.map(s => Number(s.seccion)).filter(s => !seccionesHistoricas.has(s))).size;
  const totalMunicipal = resumirRC(modelo);
  const fecha = new Date(territorio.consultadoEn).toLocaleDateString('es-MX', { timeZone: 'America/Mexico_City' });
  const cambiar = (key, value) => {
    setFiltros(previous => ({ ...previous, [key]: value,
      ...(key !== 'casilla' ? { casilla: '' } : {}),
      ...(['sector', 'distrito', 'tipo', 'estado', 'busqueda'].includes(key) ? { seccion: '' } : {}) }));
    setMensaje('');
  };
  const limpiar = () => { setFiltros(INICIAL); setMensaje(''); };
  const titulo = casillaActual ? `Sección ${casillaActual.seccion} · Casilla ${casillaActual.casilla}`
    : filtros.seccion ? `Sección ${filtros.seccion}` : filtros.sector ? etiquetaSector(filtros.sector) : 'Total de la consulta';
  const exportar = () => {
    try {
      const url = URL.createObjectURL(new Blob([reporteRCCSV(consulta)], { type: 'text/csv;charset=utf-8;' }));
      const a = document.createElement('a'); a.href = url; a.download = 'reporte-rc-casillas-2024.csv';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMensaje(`${consulta.length === 1 ? 'Se exportó' : 'Se exportaron'} ${unidades(consulta.length, 'casilla', 'casillas')} con sus metas y avances.`);
    } catch { setMensaje('No se pudo descargar el reporte. Intenta de nuevo.'); }
  };

  return <div className="space-y-5">
    <div className="flex flex-wrap items-start justify-between gap-3 text-sm">
      <div><p className="font-semibold text-slate-800">Plantilla de captura: 2 propietarios + 2 suplentes por casilla.</p>
        <p className="mt-1 text-slate-500">Meta municipal de referencia: {numero(totalMunicipal.meta)} RC. El formulario de captura todavía no está conectado.</p></div>
      <p className="text-xs text-slate-500">Cruce territorial: {fecha}{territorio.estado === 'cargando' ? ' · Actualizando…' : territorio.estado === 'actualizado' ? ' · Actualizado' : ' · Última consulta disponible'}</p>
    </div>
    <Indicadores resumen={resumen} titulo={titulo} />
    {territorio.estado === 'respaldo' && <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
      No se pudo actualizar el catálogo de sectores. Se conserva la consulta del {fecha}.
      <button type="button" onClick={territorio.recargar} className={`ml-2 min-h-[44px] px-2 font-semibold underline ${foco}`}>Reintentar cruce</button>
    </p>}
    {(sinSector.length > 0 || actualesSinHistorico > 0) && <details className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm">
      <summary className={`min-h-[44px] cursor-pointer py-3 font-semibold text-slate-700 ${foco}`}>Revisión del cruce: {sinSector.length} casillas sin sector · {actualesSinHistorico} secciones actuales sin histórico</summary>
      <div className="space-y-2 pb-3 text-sm leading-relaxed text-slate-600">
        {sinSector.length > 0 && <p>Secciones por revisar: {seccionesSinSector.join(', ')}. Sus {sinSector.length} casillas y {resumirRC(sinSector).meta} espacios RC están incluidos en el total municipal y en «Sin sector». No se repartieron entre sectores por aproximación.</p>}
        <p>Las secciones actuales que no aparecen en el catálogo de 2024 no reciben casillas ni metas inventadas. Este cruce no modifica el mapa ni sus equivalencias históricas.</p>
        {sinSector.length > 0 && <button type="button" onClick={() => cambiar('sector', SIN_SECTOR)} className={boton}>Ver sin sector</button>}
      </div>
    </details>}

    <section aria-label="Filtros de RC" className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <label className="block text-xs font-semibold text-slate-600">Sector<select aria-label="Sector" value={filtros.sector} onChange={e => cambiar('sector', e.target.value)} className={`${control} mt-2`}>
          <option value="">Todos los sectores</option>{Array.from({ length: 8 }, (_, i) => String(i + 1)).map(s => <option key={s} value={s}>Sector {s}</option>)}
          <option value={SIN_SECTOR}>Sin sector</option>
        </select></label>
        <label className="block text-xs font-semibold text-slate-600">Sección<select aria-label="Sección" value={filtros.seccion} onChange={e => cambiar('seccion', e.target.value)} className={`${control} mt-2`}>
          <option value="">Todas las secciones</option>{opcionesSeccion.map(s => <option key={s.key} value={s.key}>{s.key} · {unidades(s.casillas, 'casilla', 'casillas')}</option>)}
        </select></label>
        <label className="block text-xs font-semibold text-slate-600">Tipo de casilla<select aria-label="Tipo de casilla" value={filtros.tipo} onChange={e => cambiar('tipo', e.target.value)} className={`${control} mt-2`}>
          <option value="">Todos los tipos</option>{Object.entries(TIPOS_CASILLA).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select></label>
        <label className="block text-xs font-semibold text-slate-600">Estado de captura<select aria-label="Estado de captura" value={filtros.estado} onChange={e => cambiar('estado', e.target.value)} className={`${control} mt-2`}>
          <option value="">Todos los estados</option><option value="sin_captura">Sin captura</option><option value="pendiente">Con pendientes</option><option value="completa">Completas</option>
        </select></label>
        <label className="block text-xs font-semibold text-slate-600 sm:col-span-2">Buscar sección, casilla o domicilio<input type="search" value={filtros.busqueda} onChange={e => cambiar('busqueda', e.target.value)} placeholder="Ej. 4188, C1 o escuela" className={`${control} mt-2`} /></label>
        <label className="block text-xs font-semibold text-slate-600">Distrito local de 2024<select aria-label="Distrito local de 2024" value={filtros.distrito} onChange={e => cambiar('distrito', e.target.value)} className={`${control} mt-2`}>
          <option value="">Todos los distritos</option><option value="22">22</option><option value="33">33</option>
        </select></label>
        <label className="block text-xs font-semibold text-slate-600">Casilla<select aria-label="Casilla" value={filtros.casilla} disabled={!filtros.seccion} onChange={e => cambiar('casilla', e.target.value)} className={`${control} mt-2 disabled:bg-slate-50 disabled:text-slate-400`}>
          <option value="">{filtros.seccion ? 'Todas las casillas' : 'Selecciona una sección'}</option>{filtros.seccion && opcionesCasilla.map(c => <option key={c.id} value={c.id}>{c.casilla} · {TIPOS_CASILLA[c.tipo]}</option>)}
        </select></label>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="text-sm text-slate-500">{unidades(consulta.length, 'casilla', 'casillas')} · {unidades(resumen.secciones, 'sección', 'secciones')} en la consulta.</p>
        <div className="flex flex-wrap gap-2"><button type="button" onClick={limpiar} className={boton}>Limpiar filtros RC</button>
          <button type="button" onClick={exportar} disabled={!consulta.length} className={`${boton} disabled:opacity-40`}>Exportar avance RC (CSV)</button></div>
      </div>
      {mensaje && <p role="status" className="mt-2 text-sm text-slate-600">{mensaje}</p>}
    </section>

    <nav aria-label="Navegación del reporte RC" className="flex flex-wrap items-center gap-1 text-sm">
      <button type="button" onClick={limpiar} className={`min-h-[44px] rounded-lg px-3 font-semibold text-rose-900 hover:bg-rose-50 ${foco}`}>Tecámac</button>
      {filtros.sector && <><span aria-hidden="true">/</span><button type="button" onClick={() => cambiar('sector', filtros.sector)} className={`${boton} border-transparent`}>{etiquetaSector(filtros.sector)}</button></>}
      {filtros.seccion && <><span aria-hidden="true">/</span><button type="button" onClick={() => cambiar('seccion', filtros.seccion)} className={`${boton} border-transparent`}>Sección {filtros.seccion}</button></>}
      {casillaActual && <><span aria-hidden="true">/</span><span aria-current="page" className="px-3">Casilla {casillaActual.casilla}</span></>}
    </nav>
    {resumen.conflictos > 0 && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Hay {resumen.conflictos} espacios con asignaciones duplicadas. Revisa el detalle; no se contabilizan como capturados.</p>}
    {!consulta.length ? <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
      <h2 className="font-bold">Sin casillas para estos filtros</h2><p className="mt-2 text-sm text-slate-500">Revisa la sección, el tipo o el estado de captura.</p>
      <button type="button" onClick={limpiar} className={`${boton} mt-4`}>Ver todo el reporte RC</button>
    </div> : casillaActual ? <CasillaRC casilla={casillaActual} /> : filtros.seccion ? <section aria-labelledby="rc-casillas-heading">
      <h2 id="rc-casillas-heading" className="mb-3 font-bold text-slate-900">Casillas de la sección {filtros.seccion}</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{consulta.map(c => <button key={c.id} type="button" onClick={() => cambiar('casilla', c.id)} className={`rounded-xl border border-slate-200 bg-white p-5 text-left hover:border-rose-300 hover:bg-rose-50 ${foco}`}>
        <span className="flex items-center justify-between gap-2"><span className="font-bold text-rose-900">Casilla {c.casilla}</span><span className="text-sm tabular-nums">{c.capturados} / {c.meta} RC</span></span>
        <span className="mt-1 block text-xs text-slate-500">{TIPOS_CASILLA[c.tipo]} · {c.pendientes} pendientes</span>
        <span className="mt-3 block text-sm text-slate-600">Ver propietarios y suplentes</span>
      </button>)}</div>
    </section> : <Desglose grupos={grupos} nivel={nivel} onSelect={key => cambiar(nivel, key)} />}
  </div>;
}

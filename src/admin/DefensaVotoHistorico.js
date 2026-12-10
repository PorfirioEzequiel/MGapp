import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import catalogo from '../data/casillasTecamac2024.json';
import useSectoresCasillas from '../hooks/useSectoresCasillas';
import useDefensaHistorico from '../hooks/useDefensaHistorico';
import { etiquetaSector, SIN_SECTOR } from '../utils/defensaVoto';
import { AMBITOS_HISTORICOS, ASISTENCIA_HISTORICA, REVISION_HISTORICA, coincideBusqueda,
  enlaceAsistenciaSeguro, filtrarHistorico, prepararHistorico, resumirHistorico } from '../utils/defensaHistorico';

const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700';
const button = `inline-flex min-h-[44px] items-center justify-center rounded-lg border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-900 hover:bg-rose-50 disabled:opacity-40 ${focus}`;
const input = `mt-1 h-11 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-normal text-slate-800 ${focus}`;
const INITIAL = { busqueda: '', sector: '', seccion: '', asistencia: '', ambito: 'catalogo' };
const number = n => n.toLocaleString('es-MX');
const rcNames = { RC1: 'Propietario 1', RC2: 'Propietario 2', RC3: 'Suplente 1', RC4: 'Suplente 2' };

function EstadoAsistencia({ record }) {
  return <span className={`inline-block rounded-md px-2 py-1 text-xs font-medium ${record.asistencia === 'evidencia_registrada'
    ? 'bg-teal-50 text-teal-800' : 'bg-slate-100 text-slate-600'}`}>{ASISTENCIA_HISTORICA[record.asistencia]}</span>;
}

function ActaLink({ casillaId, acta }) {
  return acta ? <a href={`/api/local/defensa-voto/actas/${encodeURIComponent(casillaId)}`} target="_blank" rel="noopener noreferrer" className={button}>
    Abrir acta PDF<span className="sr-only"> de {casillaId} (nueva pestaña)</span>
  </a> : <span className="text-xs text-slate-500">Sin acta vinculada</span>;
}

function ListaEvidencias({ evidencias }) {
  return <ul className="mt-2 space-y-2">{evidencias.map((e, index) => <li key={e.id} className="border-l-2 border-rose-100 pl-3 text-sm">
    <p className="font-medium text-slate-700">{e.nombre}</p>
    <p className="text-xs text-slate-500">Sección {e.seccion || '—'} · {e.casilla || 'Sin casilla'} · {e.rc || 'Sin cargo'}</p>
    {e.timestamp && <p className="mt-1 text-xs text-slate-500">Registrado: {e.timestamp}</p>}
    {enlaceAsistenciaSeguro(e.url) ? <a href={enlaceAsistenciaSeguro(e.url)} target="_blank" rel="noopener noreferrer"
      className={`inline-flex min-h-[44px] items-center text-sm font-semibold text-rose-900 underline underline-offset-4 ${focus}`}>Abrir evidencia {index + 1}<span className="sr-only"> (nueva pestaña)</span></a>
      : <p className="text-xs text-amber-800">Sin enlace de asistencia válido.</p>}
    <p className="break-words text-xs text-slate-400">{e.sourceLabel || e.source} · Fila {e.row}</p>
  </li>)}</ul>;
}

function TarjetaRC({ record }) {
  return <article className="rounded-lg border border-slate-200 bg-white p-4">
    <p className="text-xs font-semibold text-slate-500">{record.rc || 'Sin cargo'} · {record.cargo || 'Sin calidad de representación'}</p>
    <h3 className="mt-1 break-words text-base font-semibold text-slate-900">{record.nombre}</h3>
    <div className="mt-2"><EstadoAsistencia record={record} /></div>
    <p className="mt-3 text-xs text-slate-500">Acreditación en base: {record.acreditacion || 'Sin dato'} · Fila {record.sourceRow}</p>
    {record.evidencias.length > 0 && <ListaEvidencias evidencias={record.evidencias} />}
    {record.revision.length > 0 && <details className="mt-3 rounded-lg bg-amber-50 px-3 text-amber-900">
      <summary className={`min-h-[44px] cursor-pointer py-3 text-sm font-semibold ${focus}`}>Revisar {record.revision.length} coincidencia(s)</summary>
      <p className="text-xs leading-relaxed">El nombre o la asignación no coincide exactamente. Estos enlaces no se atribuyen como asistencia a esta persona.</p>
      <div className="pb-3"><ListaEvidencias evidencias={record.revision} /></div>
    </details>}
  </article>;
}

function DetalleHistorico({ detalle, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (ref.current.showModal) ref.current.showModal();
    else ref.current.setAttribute('open', '');
    return () => { document.body.style.overflow = overflow; if (previous?.isConnected) previous.focus(); };
  }, []);
  const { tipo, item } = detalle;
  return createPortal(<dialog ref={ref} aria-labelledby="historico-detalle" onCancel={e => { e.preventDefault(); onClose(); }}
    className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto rounded-2xl border border-rose-100 bg-[#fdf8f9] p-0 shadow-xl backdrop:bg-slate-950/40">
    <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-rose-100 bg-white p-5">
      <div><p className="text-xs font-semibold uppercase tracking-wide text-rose-800">Histórico 2024</p>
        <h2 id="historico-detalle" className="mt-1 text-xl font-bold text-slate-900">{item.seccion ? `Sección ${item.seccion} · Casilla ${item.casilla}` : 'Sin casilla asignada'}</h2></div>
      <button type="button" onClick={onClose} className={button}>Cerrar</button>
    </div>
    <div className="space-y-4 p-5">
      {tipo !== 'evidencia' && <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">{etiquetaSector(item.sector)} · Referencia territorial actual</p>
        <ActaLink casillaId={item.id && tipo === 'casilla' ? item.id : item.casillaId} acta={item.acta} />
      </div>}
      {tipo === 'casilla' && <><p className="text-sm leading-relaxed text-slate-600">{item.domicilio}</p>
        <div className="grid items-start gap-3 sm:grid-cols-2">{Object.entries(rcNames).map(([rc, label]) => {
          const rows = item.records.filter(r => r.rc === rc);
          return <div key={rc} className="space-y-2">{rows.length ? rows.map(record => <TarjetaRC key={record.id} record={record} />)
            : <div className="rounded-lg border border-dashed border-slate-300 p-4 text-sm"><p className="font-semibold">{label}</p><p className="mt-1 text-slate-500">Sin representante en esta base.</p></div>}</div>;
        })}</div></>}
      {tipo === 'record' && <TarjetaRC record={item} />}
      {tipo === 'evidencia' && <><p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{REVISION_HISTORICA[item.clasificacion] || 'Revisar coincidencia'}. No se adjudica a un RC de la base automáticamente.</p>
        <h3 className="font-semibold text-slate-800">Lo registrado en la evidencia</h3><ListaEvidencias evidencias={[item]} />
        <h3 className="font-semibold text-slate-800">Registros relacionados en la base</h3>
        {item.candidatos?.length ? <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white px-4">{item.candidatos.map(r => <li key={r.id} className="py-3 text-sm"><p className="font-semibold">{r.nombre}</p><p className="mt-1 text-xs text-slate-500">Sección {r.seccion || '—'} · Casilla {r.casilla || '—'} · {r.rc || 'Sin cargo'} · {r.cargo}</p></li>)}</ul> : <p className="text-sm text-slate-500">No se identificó una coincidencia en la base.</p>}
      </>}
      <p className="text-xs leading-relaxed text-slate-500">Un enlace registrado indica evidencia disponible en el archivo de origen. Su contenido no se ha verificado. La falta de enlace y la existencia de un acta no demuestran asistencia ni ausencia.</p>
    </div>
  </dialog>, document.body);
}

export default function DefensaVotoHistorico() {
  const local = useDefensaHistorico();
  const territorio = useSectoresCasillas();
  const [vista, setVista] = useState('casillas');
  const [filtros, setFiltros] = useState(INITIAL);
  const [pagina, setPagina] = useState(1);
  const [detalle, setDetalle] = useState(null);
  const modelo = useMemo(() => local.data ? prepararHistorico(local.data, catalogo.casillas, territorio.secciones) : null, [local.data, territorio.secciones]);
  const baseFiltrada = useMemo(() => modelo ? filtrarHistorico(modelo.records, filtros) : [], [modelo, filtros]);
  const casillasFiltradas = useMemo(() => modelo ? modelo.casillas.filter(c => (!filtros.sector || c.sector === filtros.sector)
    && (!filtros.seccion || String(c.seccion) === filtros.seccion)
    && coincideBusqueda(`${c.seccion} ${c.casilla} ${c.domicilio} ${c.records.map(r => r.nombre).join(' ')}`, filtros.busqueda)) : [], [modelo, filtros]);
  const revisiones = useMemo(() => modelo ? modelo.revision.filter(e => coincideBusqueda(`${e.nombre} ${e.seccion} ${e.casilla} ${e.rc}`, filtros.busqueda)) : [], [modelo, filtros.busqueda]);
  const cambiar = (key, value) => { setFiltros(p => ({ ...p, [key]: value, ...(['sector', 'ambito'].includes(key) ? { seccion: '' } : {}), ...(key === 'ambito' ? { sector: '' } : {}) })); setPagina(1); };
  const cambiarVista = value => { setVista(value); setFiltros(INITIAL); setPagina(1); };

  if (!modelo) return <section className="rounded-xl border border-rose-100 bg-white p-6" aria-busy={local.estado === 'cargando'}>
    <h2 className="text-lg font-bold text-slate-900">Representantes y actas de 2024</h2>
    {local.estado === 'cargando' ? <p role="status" className="mt-3 flex items-center gap-2 text-sm text-slate-600"><span aria-hidden="true" className="h-4 w-4 rounded-full border-2 border-rose-200 border-t-rose-800 motion-safe:animate-spin" />Cargando el cruce de archivos locales…</p>
      : <><p role="alert" className="mt-3 text-sm text-amber-900">No se pudo abrir el histórico local. No se muestran ceros como si fueran datos reales.</p>
        <p className="mt-2 text-sm text-slate-500">Esta consulta está disponible en este equipo mientras se revisan las bases. No está publicada.</p>
        <button type="button" className={`${button} mt-4`} onClick={local.recargar}>Reintentar histórico</button></>}
  </section>;

  const rows = vista === 'casillas' ? casillasFiltradas : vista === 'records' ? baseFiltrada : revisiones;
  const resumen = resumirHistorico(vista === 'casillas' ? casillasFiltradas.flatMap(c => c.records) : baseFiltrada);
  const paginas = Math.max(1, Math.ceil(rows.length / 20));
  const page = Math.min(pagina, paginas);
  const pageRows = rows.slice((page - 1) * 20, page * 20);
  const secciones = [...new Set((vista === 'records' ? filtrarHistorico(modelo.records, { ambito: filtros.ambito, sector: filtros.sector }) : modelo.casillas.filter(c => !filtros.sector || c.sector === filtros.sector)).map(r => r.seccion).filter(Boolean))].sort((a, b) => a - b);
  const fuera = modelo.records.filter(r => r.ambito === 'fuera_catalogo').length;
  const sinAsignacion = modelo.records.filter(r => r.ambito === 'sin_asignacion').length;
  return <div className="space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="text-lg font-bold text-slate-900">Representantes y actas de 2024</h2>
        <p className="mt-1 text-sm text-slate-600">Consulta histórica local. Las acreditaciones de 2024 no se cuentan como capturas de 2027.</p></div>
      <button type="button" disabled={local.estado === 'cargando'} onClick={local.recargar} className={button}>{local.estado === 'cargando' ? 'Actualizando…' : 'Actualizar consulta'}</button>
    </div>
    <p className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm leading-relaxed text-slate-600">
      <strong className="text-slate-800">Asistencia:</strong> “Con evidencia registrada” significa que coinciden nombre, sección, casilla y cargo con un enlace de asistencia. “Sin confirmar” no significa que faltó. La base no contiene un registro explícito de inasistencias.
    </p>
    {local.estado === 'error' && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Falló la actualización. Se conserva la última lectura del histórico.</p>}
    {territorio.estado === 'respaldo' && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Los sectores usan la última referencia guardada. <button type="button" onClick={territorio.recargar} className={`${button} ml-2`}>Actualizar sectores</button></p>}
    <div className="flex flex-wrap gap-2" aria-label="Vistas del histórico">
      {[['casillas', 'Por casilla'], ['records', 'Lista de representantes'], ['revision', `Revisar evidencias (${modelo.revision.length})`]].map(([id, label]) => <button key={id} type="button" onClick={() => cambiarVista(id)} aria-pressed={vista === id} className={`${button} ${vista === id ? 'bg-rose-50 border-rose-300' : 'bg-white'}`}>{label}</button>)}
    </div>
    {vista !== 'revision' && <dl aria-label="Totales del histórico filtrado" className="grid grid-cols-2 gap-5 rounded-xl border border-rose-100 bg-white p-5 lg:grid-cols-4">
      {[[vista === 'casillas' ? 'Casillas' : 'Registros RC', vista === 'casillas' ? rows.length : resumen.registros], ['RC con evidencia', resumen.conEvidencia], ['RC sin confirmar', resumen.sinConfirmar], ['RC con cruces por revisar', resumen.porRevisar]].map(([label, value]) => <div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 text-2xl font-bold tabular-nums text-[#7B1528]">{number(value)}</dd></div>)}
    </dl>}
    {vista !== 'revision' && <p className="text-xs text-slate-500">{number(resumen.registros)} RC en esta consulta. Los cruces por revisar pueden incluir personas que ya tienen evidencia; no son un grupo adicional.</p>}
    <section aria-label="Filtros del histórico" className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className={`text-xs font-semibold text-slate-600 ${vista === 'revision' ? 'sm:col-span-2 lg:col-span-4' : ''}`}>Buscar RC, sección o casilla<input type="search" value={filtros.busqueda} onChange={e => cambiar('busqueda', e.target.value)} placeholder="Nombre completo o sección" className={input} /></label>
        {vista !== 'revision' && <>
          <label className="text-xs font-semibold text-slate-600">Sector actual<select value={filtros.sector} disabled={vista === 'records' && filtros.ambito !== 'catalogo'} onChange={e => cambiar('sector', e.target.value)} className={`${input} disabled:opacity-40`}>
            <option value="">Todos los sectores</option>{Array.from({ length: 8 }, (_, i) => String(i + 1)).map(s => <option key={s} value={s}>Sector {s}</option>)}<option value={SIN_SECTOR}>Sin sector</option>
          </select></label>
          <label className="text-xs font-semibold text-slate-600">Sección histórica<select value={filtros.seccion} onChange={e => cambiar('seccion', e.target.value)} className={input}><option value="">Todas las secciones</option>{secciones.map(s => <option key={s} value={s}>{s}</option>)}</select></label>
          {vista === 'records' ? <label className="text-xs font-semibold text-slate-600">Asistencia registrada<select value={filtros.asistencia} onChange={e => cambiar('asistencia', e.target.value)} className={input}><option value="">Todos los registros</option>{Object.entries(ASISTENCIA_HISTORICA).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
            : <button type="button" className={button} onClick={() => { setFiltros(INITIAL); setPagina(1); }}>Limpiar filtros</button>}
          {vista === 'records' && <label className="text-xs font-semibold text-slate-600 sm:col-span-2">Ámbito de la base<select value={filtros.ambito} onChange={e => cambiar('ambito', e.target.value)} className={input}>{Object.entries(AMBITOS_HISTORICOS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>}
        </>}
      </div>
    </section>
    {vista === 'revision' && <p className="text-sm leading-relaxed text-amber-900">Estos registros tienen nombres o asignaciones diferentes. Se conservan ambos datos para revisarlos, sin cambiar la base ni atribuir la asistencia a otra persona.</p>}
    <section aria-label="Resultados del histórico" className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <p role="status" className="border-b border-slate-100 px-4 py-3 text-sm text-slate-500">{number(rows.length)} {vista === 'casillas' ? 'casillas' : vista === 'records' ? 'representantes' : 'evidencias por revisar'}{rows.length ? ` · ${number((page - 1) * 20 + 1)}–${number(Math.min(page * 20, rows.length))}` : ''}</p>
      {!rows.length ? <p className="p-8 text-center text-sm text-slate-500">No hay coincidencias con estos filtros.</p> : <ul className="divide-y divide-slate-100">{pageRows.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 px-4 py-4 sm:px-5">
        <div className="min-w-0 flex-1 basis-52">
          <p className={vista === 'casillas' ? 'text-sm font-semibold text-slate-900' : 'text-xs font-medium text-slate-500'}>{item.seccion ? `Sección ${item.seccion} · Casilla ${item.casilla}` : 'Sin casilla asignada'}{vista !== 'casillas' ? ` · ${item.rc || 'Sin cargo'}` : ''}</p>
          {vista === 'casillas' ? <><p className="mt-1 text-xs text-slate-500">{etiquetaSector(item.sector)} · {item.records.length} RC en la base · {item.acta ? 'Acta disponible' : 'Sin acta'}</p></>
            : <><h3 className="mt-1 break-words text-sm font-semibold text-slate-900">{item.nombre}</h3><p className="mt-1 text-xs text-slate-500">{vista === 'records' ? `${item.cargo || 'Sin cargo'} · ${etiquetaSector(item.sector)}` : REVISION_HISTORICA[item.clasificacion]}</p></>}
        </div>
        <div className="min-w-0 flex-1 basis-36 text-xs text-slate-600">
          {vista === 'casillas' ? <><p>{item.records.filter(r => r.asistencia === 'evidencia_registrada').length} con evidencia registrada</p><p className="mt-1">{item.records.filter(r => r.asistencia === 'sin_confirmar').length} sin confirmar</p></>
            : vista === 'records' ? <><EstadoAsistencia record={item} />{item.revision.length > 0 && <p className="mt-1 text-amber-800">Cruce por revisar</p>}</> : <p>Sin atribución automática</p>}
        </div>
        <button type="button" className={button} onClick={() => setDetalle({ tipo: vista === 'casillas' ? 'casilla' : vista === 'records' ? 'record' : 'evidencia', item })} aria-label={vista === 'casillas' ? `Ver RC de ${item.id}` : `Revisar ${item.nombre}`}>{vista === 'casillas' ? 'Ver RC y acta' : 'Ver detalle'}</button>
      </li>)}</ul>}
      <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-4 py-3">
        <button type="button" disabled={page <= 1} className={button} onClick={() => setPagina(page - 1)}>Anterior</button><span className="text-xs tabular-nums text-slate-500">Página {page} de {paginas}</span><button type="button" disabled={page >= paginas} className={button} onClick={() => setPagina(page + 1)}>Siguiente</button>
      </div>
    </section>
    <details className="rounded-lg border border-slate-200 bg-white px-4 text-sm">
      <summary className={`min-h-[44px] cursor-pointer py-3 font-semibold text-slate-700 ${focus}`}>Fuentes y alcance del cruce</summary>
      <div className="space-y-2 pb-4 text-xs leading-relaxed text-slate-500">
        <p>{number(modelo.records.length)} registros de la base completa. {number(fuera)} pertenecen a casillas fuera del catálogo de Tecámac y {number(sinAsignacion)} no tienen casilla asignada. Se consultan en «Lista de representantes», cambiando el ámbito.</p>
        <p>{local.data.actas.length} actas vinculadas por su nombre. {(local.data.actasSinCasilla || []).length} archivos de mesa quedaron sin casilla. No se leyó su contenido ni se usaron sus firmas para acreditar asistencia.</p>
        <p>Se normalizaron acentos, espacios y la clave B1/B. No se cambiaron las secciones históricas, no se aproximaron nombres y no se mezclaron las cuatro funciones de RC.</p>
        <ul className="list-inside list-disc">{(local.data.sources || []).map(s => <li key={s.id}>{s.file} · {number(s.records)} filas</li>)}</ul>
      </div>
    </details>
    {detalle && <DetalleHistorico detalle={detalle} onClose={() => setDetalle(null)} />}
  </div>;
}

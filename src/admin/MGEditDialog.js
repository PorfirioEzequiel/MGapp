import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MG_EDIT_FIELDS, mgsName, mgsSearch, smKey } from '../utils/controlMGS';

const inputClass = 'mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-700/40';
const buttonClass = 'min-h-[44px] rounded-xl px-4 py-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700 disabled:opacity-50';
const fields = [
  ['nombre', 'Nombre(s)', 'text'], ['a_paterno', 'Apellido paterno', 'text'],
  ['a_materno', 'Apellido materno', 'text'], ['curp', 'CURP', 'text'],
  ['telefono_1', 'Teléfono', 'tel'], ['c_p', 'Código postal', 'text'],
  ['calle', 'Calle', 'text'], ['col_loc', 'Colonia / localidad', 'text'],
  ['n_ext_mz', 'Número exterior / manzana', 'text'], ['n_int_lt', 'Número interior / lote', 'text'],
];
const smLocation = sm => `Sector ${sm?.poligono ?? '—'} · Sección ${sm?.seccion ?? '—'} · Fracción ${sm?.ubt ?? '—'}`;

export default function MGEditDialog({ mg, sms, currentSM, onSave, onClose }) {
  const dialogRef = useRef(null);
  const searchRef = useRef(null);
  const errorRef = useRef(null);
  const savingRef = useRef(false);
  const [draft, setDraft] = useState(() => Object.fromEntries(MG_EDIT_FIELDS.map(key => [key, String(mg[key] ?? '')])));
  const [selectedSM, setSelectedSM] = useState(currentSM || null);
  const [choosing, setChoosing] = useState(!currentSM);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const previousFocus = document.activeElement;
    const dialog = dialogRef.current;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute('open', ''); // jsdom / older embedded browsers
    return () => {
      document.body.style.overflow = overflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, []);
  useEffect(() => { if (choosing) searchRef.current?.focus(); }, [choosing]);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);

  const terms = mgsSearch(search).split(' ').filter(Boolean);
  const matches = sms.filter(sm => terms.every(term => mgsSearch(`${mgsName(sm)} ${smLocation(sm)}`).includes(term)))
    .sort((a, b) => mgsName(a).localeCompare(mgsName(b), 'es'));
  const changedSM = selectedSM && selectedSM.usuario !== mg.movilizador;

  const submit = async event => {
    event.preventDefault();
    if (savingRef.current) return;
    if (!selectedSM) { setError('Selecciona la SM responsable.'); return; }
    savingRef.current = true;
    setSaving(true);
    setError('');
    try { await onSave(draft, selectedSM); }
    catch (err) { setError(err.message || 'No se pudieron guardar los cambios.'); }
    finally { savingRef.current = false; setSaving(false); }
  };

  return createPortal(
    <dialog ref={dialogRef} aria-labelledby="mg-editor-title" aria-describedby="mg-editor-description"
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-2xl max-h-[90dvh] rounded-2xl border border-rose-100 bg-white p-0 shadow-xl backdrop:bg-slate-950/40"
      onCancel={event => { event.preventDefault(); if (!savingRef.current) onClose(); }}>
      <form onSubmit={submit} noValidate className="p-5 sm:p-6" aria-busy={saving}>
        <div className="flex items-start justify-between gap-3 mb-5">
          <div>
            <h2 id="mg-editor-title" className="text-lg font-bold text-rose-900">Editar MG</h2>
            <p id="mg-editor-description" className="text-sm text-slate-500 mt-1">{mgsName(mg)}</p>
          </div>
          <button type="button" onClick={onClose} disabled={saving} className={`${buttonClass} text-slate-600 hover:bg-slate-100`} aria-label="Cerrar editor">Cerrar</button>
        </div>

        <fieldset disabled={saving} className="mb-5 rounded-xl border border-rose-100 bg-rose-50/50 p-4">
          <legend className="px-1 text-sm font-bold text-rose-900">SM responsable</legend>
          <p className="text-xs text-slate-500 mb-2">Actual: {currentSM ? mgsName(currentSM) : 'Sin SM activa identificada'}</p>
          {selectedSM && <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-slate-800">{mgsName(selectedSM)}</p>
              <p className="text-xs text-slate-600 mt-1">{smLocation(selectedSM)}</p>
            </div>
            <button type="button" onClick={() => setChoosing(value => !value)} className={`${buttonClass} text-rose-800 hover:bg-rose-100`}>
              {choosing ? 'Cerrar búsqueda' : 'Cambiar SM'}
            </button>
          </div>}
          {choosing && <div className="mt-3">
            <label htmlFor="mg-sm-search" className="text-sm font-medium text-slate-700">Buscar SM por nombre, sector, sección o fracción</label>
            <input ref={searchRef} id="mg-sm-search" type="search" value={search} onChange={e => setSearch(e.target.value)} className={inputClass} />
            <div className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-rose-100 bg-white" aria-label="SMs disponibles">
              {matches.slice(0, 30).map(sm => <button key={smKey(sm)} type="button"
                aria-pressed={selectedSM?.usuario === sm.usuario}
                onClick={() => { setSelectedSM(sm); setChoosing(false); setError(''); }}
                className="block min-h-[44px] w-full border-b border-slate-100 p-3 text-left last:border-0 hover:bg-rose-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-rose-700">
                <span className="block text-sm font-semibold text-slate-800">{mgsName(sm)}</span>
                <span className="block text-xs text-slate-500 mt-1">{smLocation(sm)}</span>
              </button>)}
              {!matches.length && <p className="p-3 text-sm text-slate-500">No se encontraron SMs activas.</p>}
            </div>
            {matches.length > 30 && <p className="mt-2 text-xs text-slate-500">Se muestran 30 de {matches.length}. Escribe para precisar la búsqueda.</p>}
          </div>}
          {changedSM && <p className="mt-3 text-sm text-rose-900" role="status">Esta MG pasará de {currentSM ? mgsName(currentSM) : 'su asignación anterior'} a {mgsName(selectedSM)}.</p>}
          <p className="mt-3 text-xs text-slate-600">Al guardar, el sector, sección y fracción de la MG quedarán iguales a los de la SM responsable.</p>
        </fieldset>

        <fieldset disabled={saving}>
          <legend className="mb-3 text-sm font-bold text-slate-800">Datos de la movilizadora</legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {fields.map(([key, label, type]) => <label key={key} className="block text-sm font-medium text-slate-700" htmlFor={`mg-edit-${key}`}>
              {label}{key === 'nombre' ? ' *' : ''}
              <input id={`mg-edit-${key}`} type={type} required={key === 'nombre'}
                inputMode={['telefono_1', 'c_p'].includes(key) ? 'numeric' : undefined}
                maxLength={key === 'curp' ? 18 : key === 'telefono_1' ? 10 : key === 'c_p' ? 5 : 250}
                className={inputClass} value={draft[key]} onChange={e => setDraft({ ...draft, [key]: e.target.value })} />
            </label>)}
          </div>
          <label htmlFor="mg-edit-observaciones" className="block mt-4 text-sm font-medium text-slate-700">Observaciones</label>
          <textarea id="mg-edit-observaciones" rows={3} maxLength={2000} value={draft.observaciones}
            onChange={e => setDraft({ ...draft, observaciones: e.target.value })} className={inputClass} />
        </fieldset>
        {error && <p ref={errorRef} tabIndex={-1} role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 focus:outline-none">{error}</p>}
        <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button type="button" onClick={onClose} disabled={saving} className={`${buttonClass} text-slate-600 hover:bg-slate-100`}>Cancelar</button>
          <button type="submit" disabled={saving} className={`${buttonClass} bg-rose-900 text-white hover:bg-rose-800`}>
            {saving ? 'Guardando…' : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </dialog>, document.body
  );
}

import React, { useEffect, useState, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { LiaArrowLeftSolid } from 'react-icons/lia';
import supabase, { supabaseStorage } from '../supabase/client';

const CURP_REGEX = /^[A-Z]{1}[AEIOUX]{1}[A-Z]{2}\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])[HM]{1}[A-Z]{2}[B-DF-HJ-NP-TV-Z]{3}[A-Z0-9]{1}\d{1}$/;
const CAPTURISTAS = ['Mauricio', 'Porfirio', 'Karina', 'Paola', 'Lorena', 'Otro'];

const BADGE_COLORS = [
  'bg-blue-100 text-blue-700',
  'bg-violet-100 text-violet-700',
  'bg-emerald-100 text-emerald-700',
  'bg-amber-100 text-amber-700',
  'bg-rose-100 text-rose-700',
  'bg-cyan-100 text-cyan-700',
];

function badgeColor(str = '') {
  let hash = 0;
  for (const c of str) hash = (hash * 31 + c.charCodeAt(0)) & 0xffff;
  return BADGE_COLORS[hash % BADGE_COLORS.length];
}

function initials(sm) {
  return ((sm.nombre?.[0] ?? '') + (sm.a_paterno?.[0] ?? '')).toUpperCase();
}

function smFullName(sm) {
  return [sm.nombre, sm.a_paterno, sm.a_materno].filter(Boolean).join(' ');
}

function normalizeSearch(value = '') {
  return String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().trim().replace(/\s+/g, ' ');
}

function smMeta(sm) {
  return [
    sm.seccion ? `Sección ${sm.seccion}` : null,
    sm.poligono ? `Sector ${sm.poligono}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

// ── Field wrapper ──────────────────────────────────────────────────────────
function Field({ label, error, required, children, className = '' }) {
  return (
    <div className={className}>
      <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-800 mb-1.5">
        {label}
        {required && <span className="text-red-400 ml-0.5">*</span>}
      </label>
      {children}
      {error && (
        <p className="text-red-500 text-xs mt-1 pl-0.5">{error.message}</p>
      )}
    </div>
  );
}

// ── Input class helper ─────────────────────────────────────────────────────
const cx = (hasError, isFilled = false) =>
  `w-full border rounded-xl py-2.5 px-3 text-sm focus:outline-none transition-all duration-200 placeholder:text-slate-300 ${
    hasError
      ? 'border-red-300 bg-red-50 text-red-900 focus:border-red-400 focus:ring-2 focus:ring-red-400/10'
      : isFilled
      ? 'border-emerald-400 bg-white text-slate-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-400/15 input-complete'
      : 'border-slate-200 bg-white text-slate-800 focus:border-blue-400 focus:ring-2 focus:ring-blue-400/10'
  }`;

// ── SM Searcher component ──────────────────────────────────────────────────
function SMSearcher({ sms, selected, onSelect, error }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    function handler(e) {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const filtered = useMemo(() => {
    const q = normalizeSearch(query);
    if (!q) return sms.slice(0, 20);
    const terms = q.split(' ');
    return sms
      .filter((sm) => {
        const name = normalizeSearch(smFullName(sm));
        return (
          terms.every(term => name.includes(term)) ||
          String(sm.seccion ?? '').includes(q) ||
          String(sm.poligono ?? '').toLowerCase().includes(q)
        );
      })
      .slice(0, 20);
  }, [sms, query]);

  const handleSelect = (sm) => {
    onSelect(sm);
    setQuery('');
    setOpen(false);
  };

  const handleClear = () => {
    onSelect(null);
    setQuery('');
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  return (
    <div ref={boxRef} className="relative">
      {selected ? (
        /* ── Selected chip ── */
        <div
          className={`flex items-center gap-3 px-3 py-2.5 rounded-xl border ${
            error ? 'border-red-300 bg-red-50' : 'border-blue-200 bg-blue-50'
          }`}
        >
          <div
            className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${badgeColor(
              selected.usuario
            )}`}
          >
            {initials(selected)}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-slate-800 truncate">
              {smFullName(selected)}
            </p>
            <p className="text-xs text-slate-400">{smMeta(selected)}</p>
          </div>
          <button
            type="button"
            onClick={handleClear}
            className="text-slate-400 hover:text-slate-700 transition-colors p-1 cursor-pointer"
            aria-label="Cambiar SM"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 14 14"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <line x1="2" y1="2" x2="12" y2="12" />
              <line x1="12" y1="2" x2="2" y2="12" />
            </svg>
          </button>
        </div>
      ) : (
        /* ── Search input ── */
        <div className="relative">
          <svg
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            width="15"
            height="15"
            viewBox="0 0 15 15"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <circle cx="6.5" cy="6.5" r="4.5" />
            <line x1="10.5" y1="10.5" x2="13.5" y2="13.5" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            placeholder="Buscar por nombre, sección o sector…"
            autoComplete="off"
            className={`${
              error
                ? 'border-red-300 bg-red-50 text-red-900'
                : 'border-slate-200 bg-white text-slate-800'
            } w-full border rounded-xl py-2.5 pl-9 pr-3 text-sm focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-400/10 transition-colors placeholder:text-slate-300`}
          />
        </div>
      )}

      {/* ── Dropdown ── */}
      {open && !selected && (
        <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden max-h-60 overflow-y-auto">
          {filtered.length > 0 ? (
            filtered.map((sm) => (
              <button
                key={sm.usuario}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleSelect(sm)}
                className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-blue-50 active:bg-blue-100 transition-colors border-b border-slate-50 last:border-0 cursor-pointer"
              >
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${badgeColor(
                    sm.usuario
                  )}`}
                >
                  {initials(sm)}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-800 truncate">
                    {smFullName(sm)}
                  </p>
                  {smMeta(sm) && (
                    <p className="text-xs text-slate-400">{smMeta(sm)}</p>
                  )}
                </div>
              </button>
            ))
          ) : (
            <div className="px-4 py-5 text-center text-sm text-slate-400">
              Sin resultados para{' '}
              <span className="font-medium text-slate-600">"{query}"</span>
            </div>
          )}
        </div>
      )}

      {error && (
        <p className="text-red-500 text-xs mt-1 pl-0.5">{error}</p>
      )}
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────
export default function MoviladoresGestion() {
  const navigate = useNavigate();
  const [sms, setSms] = useState([]);
  const [selectedSM, setSelectedSM] = useState(null);
  const [smError, setSmError] = useState(null);
  const [serverError, setServerError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Rol captura: sin páginas previas → el botón "atrás" cierra sesión.
  const sessionUser = (() => {
    try { return JSON.parse(sessionStorage.getItem('user') || 'null'); }
    catch { return null; }
  })();
  const isCaptura = sessionUser?.puesto?.toLowerCase() === 'captura';
  const handleExit = () => {
    if (isCaptura) {
      sessionStorage.removeItem('user');
      navigate('/', { replace: true });
    } else {
      navigate(-1);
    }
  };

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm();

  const values = watch();
  const curpToCheck = String(values.curp || '').trim().toUpperCase();
  const [curpCheck, setCurpCheck] = useState({ curp: '', state: 'idle' });
  const curpState = curpCheck.curp === curpToCheck ? curpCheck.state : 'idle';

  useEffect(() => {
    if (!CURP_REGEX.test(curpToCheck)) return;
    let active = true;
    setCurpCheck({ curp: curpToCheck, state: 'loading' });
    const timeout = setTimeout(() => {
      active = false;
      setCurpCheck({ curp: curpToCheck, state: 'error' });
    }, 12000);
    const debounce = setTimeout(async () => {
      try {
        const { data, error } = await supabaseStorage.from('ciudadania')
          .select('id, puesto').eq('curp', curpToCheck).maybeSingle();
        if (!active) return;
        setCurpCheck({ curp: curpToCheck, state: error ? 'error' : !data ? 'available'
          : data.puesto?.toUpperCase() === 'BENEFICIARIO' ? 'beneficiary' : 'duplicate' });
      } catch {
        if (active) setCurpCheck({ curp: curpToCheck, state: 'error' });
      } finally {
        if (active) clearTimeout(timeout);
      }
    }, 350);
    return () => {
      active = false;
      clearTimeout(debounce);
      clearTimeout(timeout);
    };
  }, [curpToCheck]);

  // ── SM loader ──────────────────────────────────────────────────────────────
  useEffect(() => {
    // ilike = case-insensitive match, catches 'sm', 'SM', 'Sm'
    supabase
      .from('ciudadania')
      .select('usuario, nombre, a_paterno, a_materno, seccion, poligono, ubt')
      .ilike('puesto', 'sm')
      .eq('status', 'ACTIVO')
      .order('nombre')
      .then(({ data }) => setSms(data || []));
  }, []);

  const onSubmit = async (data) => {
    if (!selectedSM) {
      setSmError('Selecciona la SM responsable');
      return;
    }
    setSmError(null);
    setServerError(null);
    setSuccess(null);

    const curpNorm = data.curp.toUpperCase();
    const nombreNorm = data.nombre.toUpperCase();
    const apNorm = data.a_paterno.toUpperCase();

    // Verificar si la CURP ya existe en ciudadania (service role para bypassar RLS)
    const { data: existing, error: lookupError } = await supabaseStorage
      .from('ciudadania')
      .select('id, puesto')
      .eq('curp', curpNorm)
      .maybeSingle();

    if (lookupError) {
      setServerError(`Error al verificar CURP: ${lookupError.message}`);
      return;
    }

    if (existing) {
      if (existing.puesto?.toUpperCase() === 'BENEFICIARIO') {
        // Convertir de Beneficiario a Movilizador en lugar de duplicar
        const { data: updated, error: updateError } = await supabaseStorage
          .from('ciudadania')
          .update({
            nombre: nombreNorm,
            a_paterno: apNorm,
            a_materno: data.a_materno.toUpperCase(),
            telefono_1: data.telefono_1,
            calle: data.calle.toUpperCase(),
            col_loc: data.col_loc.toUpperCase(),
            c_p: data.c_p,
            n_ext_mz: data.n_ext_mz.toUpperCase(),
            n_int_lt: data.n_int_lt ? data.n_int_lt.toUpperCase() : '',
            capturista: data.capturista,
            puesto:      'MOVILIZADOR',
            movilizador: selectedSM.usuario,
            poligono:    selectedSM.poligono ?? null,
            seccion:     selectedSM.seccion  ?? null,
            ubt:         selectedSM.ubt      ?? null,
            status:      'ACTIVO',
            observaciones: data.observaciones?.trim() || null,
          })
          .eq('id', existing.id)
          .eq('puesto', existing.puesto)
          .select('id');

        if (updateError) {
          setServerError(`Error al actualizar: ${updateError.message}`);
          return;
        }

        if (!updated || updated.length === 0) {
          setServerError('No se pudo actualizar el registro. Intenta de nuevo.');
          return;
        }

        setSuccess(`${nombreNorm} ${apNorm} actualizado de Beneficiario a Movilizador correctamente`);
        const smToKeep = selectedSM;
        reset();
        setValue('capturista', data.capturista);
        setSelectedSM(smToKeep);
        return;
      }

      // Existe con otro puesto → duplicado real
      setServerError('La CURP ingresada ya está registrada en el sistema');
      return;
    }

    // No existe → insertar normalmente
    const record = {
      nombre: nombreNorm,
      a_paterno: apNorm,
      a_materno: data.a_materno.toUpperCase(),
      curp: curpNorm,
      telefono_1: data.telefono_1,
      calle: data.calle.toUpperCase(),
      col_loc: data.col_loc.toUpperCase(),
      c_p: data.c_p,
      n_ext_mz: data.n_ext_mz.toUpperCase(),
      n_int_lt: data.n_int_lt ? data.n_int_lt.toUpperCase() : '',
      usuario: curpNorm,
      puesto: 'MOVILIZADOR',
      ingreso_estructura: new Date().toISOString(),
      capturista: data.capturista,
      movilizador: selectedSM.usuario,
      poligono: selectedSM.poligono ?? null,
      seccion: selectedSM.seccion  ?? null,
      ubt: selectedSM.ubt          ?? null,
      status: 'ACTIVO',
      observaciones: data.observaciones?.trim() || null,
    };

    const { error } = await supabase.from('ciudadania').insert([record]);

    if (error) {
      setServerError(
        error.code === '23505'
          ? 'La CURP ingresada ya está registrada en el sistema'
          : `Error al guardar: ${error.message}`
      );
      return;
    }

    setSuccess(`${record.nombre} ${record.a_paterno} registrado correctamente`);
    const smToKeep = selectedSM;
    reset();
    setValue('capturista', data.capturista);
    setSelectedSM(smToKeep);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <style>{`
        @keyframes input-complete {
          0%   { box-shadow: 0 0 0 0   rgba(52, 211, 153, 0.45); }
          65%  { box-shadow: 0 0 0 6px rgba(52, 211, 153, 0.08); }
          100% { box-shadow: 0 0 0 0   rgba(52, 211, 153, 0);    }
        }
        .input-complete {
          animation: input-complete 0.45s cubic-bezier(0.22, 1, 0.36, 1);
        }
      `}</style>
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 to-blue-700 px-4 py-5 mb-6 flex items-center gap-3">
        <button
          onClick={handleExit}
          className="text-white/70 hover:text-white transition-colors cursor-pointer"
          aria-label={isCaptura ? 'Cerrar sesión' : 'Regresar'}
          title={isCaptura ? 'Cerrar sesión' : 'Regresar'}
        >
          <LiaArrowLeftSolid size={22} />
        </button>
        <div>
          <h1 className="text-white font-bold text-lg leading-tight">
            Nuevo Movilizador
          </h1>
          <p className="text-blue-200 text-xs mt-0.5">
            Registro de movilizador de gestión
          </p>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 pb-12">
        {serverError && (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl mb-4 text-sm"
          >
            {serverError}
          </div>
        )}
        {success && (
          <div
            role="status"
            className="bg-emerald-50 border border-emerald-200 text-emerald-700 px-4 py-3 rounded-xl mb-4 text-sm font-medium"
          >
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <fieldset className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
            <legend className="sr-only">Capturista</legend>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-800 mb-1.5">
              ¿Quién está capturando?<span className="text-red-400 ml-0.5">*</span>
            </p>
            <p id="mgs-capturista-hint" className="text-xs text-slate-500 mb-3">El nombre se conserva entre registros.</p>
            <div className="flex flex-wrap gap-2">
              {CAPTURISTAS.map(nombre => (
                <label key={nombre} className="flex-1 min-w-[88px] cursor-pointer">
                  <input type="radio" value={nombre} className="sr-only peer"
                    {...register('capturista', {
                      required: 'Selecciona quién está capturando',
                      validate: value => CAPTURISTAS.includes(value) || 'Selecciona un capturista de la lista',
                    })}
                    aria-invalid={!!errors.capturista}
                    aria-describedby={`mgs-capturista-hint${errors.capturista ? ' mgs-capturista-error' : ''}`} />
                  <span className="flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-600 transition-colors hover:border-rose-300 hover:bg-rose-50 peer-checked:border-[#7B1528] peer-checked:bg-[#7B1528] peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-[#7B1528] peer-focus-visible:ring-offset-2">
                    {nombre}
                  </span>
                </label>
              ))}
            </div>
            {errors.capturista && <p id="mgs-capturista-error" role="alert" className="text-red-500 text-xs mt-2">{errors.capturista.message}</p>}
          </fieldset>
          {/* ── Asignación ── */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-800 mb-4">
              Asignación
            </p>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-800 mb-1.5">
                SM Responsable
                <span className="text-red-400 ml-0.5">*</span>
              </label>
              <SMSearcher
                sms={sms}
                selected={selectedSM}
                onSelect={setSelectedSM}
                error={smError}
              />
            </div>
          </div>

          {/* ── Datos personales ── */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-800 mb-4">
              Datos personales
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Field label="Nombre(s)" error={errors.nombre} required>
                <input
                  {...register('nombre', { required: 'Campo requerido' })}
                  type="text"
                  placeholder="JUAN PABLO"
                  autoComplete="given-name"
                  className={`${cx(errors.nombre, !!values.nombre)} uppercase`}
                />
              </Field>
              <Field label="Apellido Paterno" error={errors.a_paterno} required>
                <input
                  {...register('a_paterno', { required: 'Campo requerido' })}
                  type="text"
                  placeholder="GARCÍA"
                  autoComplete="family-name"
                  className={`${cx(errors.a_paterno, !!values.a_paterno)} uppercase`}
                />
              </Field>
              <Field label="Apellido Materno" error={errors.a_materno} required>
                <input
                  {...register('a_materno', { required: 'Campo requerido' })}
                  type="text"
                  placeholder="LÓPEZ"
                  className={`${cx(errors.a_materno, !!values.a_materno)} uppercase`}
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
              <div className="sm:col-span-2">
                <Field label="CURP" error={errors.curp} required>
                  <input
                    {...register('curp', {
                      required: 'Campo requerido',
                      setValueAs: v => (v || '').toUpperCase().trim(),
                      pattern: {
                        value: CURP_REGEX,
                        message: 'CURP inválida — verifica el formato',
                      },
                    })}
                    type="text"
                    maxLength={18}
                    placeholder="GALO800101HMCRZN09"
                    autoComplete="off"
                    aria-describedby="mgs-curp-check"
                    aria-invalid={!!errors.curp || curpState === 'duplicate'}
                    className={`${cx(errors.curp || curpState === 'duplicate', curpState === 'available')} uppercase tracking-wider`}
                  />
                  <div id="mgs-curp-check" aria-live="polite" className={`mt-2 text-xs ${curpState === 'duplicate' ? 'text-red-700' : curpState === 'available' ? 'text-emerald-700' : 'text-slate-600'}`}>
                    {curpState === 'loading' && <span className="flex items-center gap-2"><span aria-hidden="true" className="h-3 w-3 rounded-full border-2 border-slate-200 border-t-blue-600 animate-spin" />Buscando CURP en el sistema…</span>}
                    {curpState === 'duplicate' && 'Esta CURP ya está registrada en el sistema. No se puede crear otro registro.'}
                    {curpState === 'beneficiary' && 'Esta CURP ya existe como beneficiario. Puedes continuar: al guardar se actualizarán sus datos y se convertirá a movilizador.'}
                    {curpState === 'available' && 'CURP no registrada. Puedes continuar con la captura.'}
                    {curpState === 'error' && 'No se pudo consultar la CURP. Se verificará nuevamente al guardar.'}
                    {curpState === 'idle' && (curpToCheck.length === 18 ? 'Revisa el formato de la CURP para poder consultarla.' : 'Al completar la CURP se comprobará si ya está registrada.')}
                  </div>
                </Field>
              </div>
              <Field label="Teléfono" error={errors.telefono_1} required>
                <input
                  {...register('telefono_1', {
                    required: 'Campo requerido',
                    pattern: {
                      value: /^\d{10}$/,
                      message: '10 dígitos requeridos',
                    },
                  })}
                  type="tel"
                  maxLength={10}
                  placeholder="5512345678"
                  autoComplete="tel"
                  className={cx(errors.telefono_1, !!values.telefono_1)}
                />
              </Field>
            </div>
          </div>

          {/* ── Domicilio ── */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-800 mb-4">
              Domicilio
            </p>

            <div className="space-y-4">
              {/* C.P. primero — dispara la búsqueda */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-800 mb-1.5">
                  Código Postal<span className="text-red-400 ml-0.5">*</span>
                </label>
                <input
                  {...register('c_p', {
                    required: 'Requerido',
                    pattern: { value: /^\d{5}$/, message: '5 dígitos' },
                  })}
                  type="text"
                  inputMode="numeric"
                  maxLength={5}
                  placeholder="55000"
                  autoComplete="postal-code"
                  className={`w-36 ${cx(errors.c_p, !!values.c_p)}`}
                />
                {errors.c_p && (
                  <p className="text-red-500 text-xs mt-1 pl-0.5">{errors.c_p.message}</p>
                )}
              </div>

              <div className="grid grid-cols-12 gap-3">
                <div className="col-span-12 sm:col-span-7">
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-800 mb-1.5">
                    Colonia<span className="text-red-400 ml-0.5">*</span>
                  </label>
                  <input
                    {...register('col_loc', { required: 'Campo requerido' })}
                    type="text"
                    placeholder="CENTRO"
                    autoComplete="address-level3"
                    className={`${cx(errors.col_loc, !!values.col_loc)} uppercase`}
                  />
                  {errors.col_loc && (
                    <p className="text-red-500 text-xs mt-1 pl-0.5">{errors.col_loc.message}</p>
                  )}
                </div>

                <div className="col-span-6 sm:col-span-3">
                  <Field label="N° Ext" error={errors.n_ext_mz} required>
                    <input
                      {...register('n_ext_mz', { required: 'Requerido' })}
                      type="text"
                      placeholder="12"
                      className={`${cx(errors.n_ext_mz, !!values.n_ext_mz)} uppercase`}
                    />
                  </Field>
                </div>
                <div className="col-span-6 sm:col-span-2">
                  <Field label="N° Int" error={errors.n_int_lt}>
                    <input
                      {...register('n_int_lt')}
                      type="text"
                      placeholder="A2"
                      className={`${cx(false, !!values.n_int_lt)} uppercase`}
                    />
                  </Field>
                </div>
              </div>

              {/* Calle */}
              <Field label="Calle" error={errors.calle} required>
                <input
                  {...register('calle', { required: 'Campo requerido' })}
                  type="text"
                  placeholder="AV. PRINCIPAL"
                  autoComplete="street-address"
                  className={`${cx(errors.calle, !!values.calle)} uppercase`}
                />
              </Field>
            </div>
          </div>

          {/* ── Observaciones ── */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 mt-2">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-800 mb-4">
              Observaciones <span className="normal-case font-normal text-slate-300">(opcional)</span>
            </p>
            <textarea
              {...register('observaciones')}
              rows={3}
              placeholder="Notas adicionales sobre la movilizadora…"
              className={`w-full border rounded-xl px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-300 focus:outline-none transition-all duration-200 resize-none ${
                values.observaciones
                  ? 'border-emerald-400 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-400/15 input-complete'
                  : 'border-slate-200 focus:border-blue-400 focus:ring-2 focus:ring-blue-400/10'
              }`}
            />
          </div>

          {/* ── Acciones ── */}
          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={handleExit}
              className="flex-1 py-3 rounded-xl border border-slate-200 text-slate-600 text-sm font-semibold hover:bg-slate-100 transition-colors cursor-pointer"
            >
              {isCaptura ? 'Cerrar sesión' : 'Cancelar'}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-[2] py-3 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? 'Guardando…' : 'Registrar Movilizador'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

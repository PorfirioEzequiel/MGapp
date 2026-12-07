import React, { useEffect, useRef, useState } from 'react';
import { FiArrowLeft, FiArrowRight, FiCalendar, FiEdit2, FiMap, FiMapPin, FiRefreshCw } from 'react-icons/fi';
import { FaCarSide, FaWalking } from 'react-icons/fa';
import {
  CAMINATA_PLANS, CAMINATA_METADATA, CAMINATA_AUTO_METADATA,
  formatWalkMinutes, formatWalkKm, getCaminataSchedule,
} from '../utils/caminataRegeneracion';
import CaminataPointReference from './CaminataPointReference';
import './caminataRegeneracion.css';

function LegMode({ leg }) {
  return leg.mode === 'car'
    ? <><FaCarSide aria-hidden="true" /> Vehículo</>
    : <><FaWalking aria-hidden="true" /> A pie</>;
}

function LegDetail({ leg, name, direction }) {
  if (!leg) return null;
  return (
    <div className="caminata-leg-detail">
      <p className="caminata-leg"><FiArrowRight aria-hidden="true" /><span>{direction} <b>{name}</b></span></p>
      <p className={`caminata-leg-mode caminata-leg-mode-${leg.mode}`}><LegMode leg={leg} /><span>{formatWalkKm(leg.km)} · {formatWalkMinutes(leg.travel_min)}</span></p>
      {leg.mode === 'car' && leg.access_meters > 0 && <p className="caminata-footnote">Tiempo incluido para accesos a pie: {leg.access_min < 1 ? 'menos de 1 min' : formatWalkMinutes(leg.access_min)} en unos {Math.round(leg.access_meters)} m, además del trayecto en vehículo.</p>}
    </div>
  );
}

export default function CaminataRegeneracionPanel({
  plan: suppliedPlan, routeMode = 'mixed', onRouteModeChange,
  selectedPointId, onSelectPoint, onShowAll, onShowEditorMap, planner = {},
}) {
  const detailRef = useRef(null);
  const [localStartTimes, setLocalStartTimes] = useState(['08:00', '08:00']);
  const [confirmReset, setConfirmReset] = useState(false);
  useEffect(() => {
    if (selectedPointId) detailRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'instant' });
  }, [selectedPointId]);
  const plan = suppliedPlan || CAMINATA_PLANS[routeMode] || CAMINATA_PLANS.mixed;
  const { points, legs, summary } = plan;
  const pointById = new Map(points.map(point => [point.id, point]));
  const point = pointById.get(selectedPointId);
  const index = point ? points.findIndex(item => item.id === point.id) : -1;
  const incomingLeg = legs[index - 1];
  const outgoingLeg = legs[index];
  const isMixed = plan.id === 'mixed';
  const isTwoDays = plan.id === 'two_days';
  const activeDay = isTwoDays ? (planner.activeDay ?? plan.activeDay ?? 'all') : 'all';
  const hasDayFilter = isTwoDays && activeDay !== 'all';
  const startTimes = planner.startTimes || localStartTimes;
  const schedule = getCaminataSchedule(plan, startTimes);
  const editing = planner.editingPoint;
  const displayedPoint = point && editing?.id === point.id ? { ...point, ...editing } : point;
  const isPointDraft = Boolean(point && editing?.id === point.id);
  const controlsLocked = Boolean(planner.busy || editing);
  const pointArrivals = point ? schedule.days.flatMap(day => day.points
    .filter(item => item.id === point.id)
    .map(item => ({ ...item, dayLabel: day.label }))) : [];
  const changeStartTime = (dayIndex, value) => {
    if (planner.changeStartTime) planner.changeStartTime(dayIndex, value);
    else setLocalStartTimes(current => current.map((time, index) => index === dayIndex ? value : time));
  };

  return (
    <section className="caminata-panel" data-visible-day={activeDay} aria-label="Datos del recorrido Caminata de regeneración">
      <h2 className="caminata-title">Caminata de regeneración</h2>
      <p className="caminata-eyebrow">Tecámac · recorrido municipal</p>
      <div className="caminata-route-modes" role="group" aria-label="Modo de recorrido">
        <button type="button" disabled={controlsLocked} aria-pressed={isMixed} onClick={() => onRouteModeChange?.('mixed')}><FaCarSide aria-hidden="true" /> Mixto sugerido</button>
        <button type="button" disabled={controlsLocked} aria-pressed={plan.id === 'walking'} onClick={() => onRouteModeChange?.('walking')}><FaWalking aria-hidden="true" /> Todo a pie</button>
        <button type="button" disabled={controlsLocked} aria-pressed={isTwoDays} onClick={() => onRouteModeChange?.('two_days')}><FiCalendar aria-hidden="true" /> Dos días</button>
      </div>
      {isTwoDays && <div className="caminata-day-scope">
        <p>Ver jornada</p>
        <div role="group" aria-label="Jornada visible" className="caminata-day-filters">
          <button type="button" disabled={controlsLocked} aria-pressed={activeDay === 'all'} onClick={() => planner.changeDay?.('all')}>Ambos días</button>
          <button type="button" disabled={controlsLocked} aria-pressed={activeDay === 1} onClick={() => planner.changeDay?.(1)}>Día 1</button>
          <button type="button" className="is-south" disabled={controlsLocked} aria-pressed={activeDay === 2} onClick={() => planner.changeDay?.(2)}>Día 2</button>
        </div>
        <span>{hasDayFilter ? `Mapa, horarios y lista del día ${activeDay}.` : 'Mapa y horarios de las dos jornadas.'}</span>
      </div>}
      <div className="caminata-schedule" aria-label="Horario propuesto del recorrido">
        <div className="caminata-schedule-caption"><strong>Horario propuesto</strong><span>Salida ajustable · hora local</span></div>
        {schedule.days.map(day => <section className={`caminata-day-card${isTwoDays && day.id === 2 ? ' is-south' : ''}`} aria-label={isTwoDays ? day.label : 'Jornada del recorrido'} key={day.id}>
          {isTwoDays && <div className="caminata-day-heading"><h3>{day.label}</h3><span>{formatWalkKm(day.summary.totalKm)} · {formatWalkMinutes(day.summary.totalMinutes)}</span></div>}
          <div className="caminata-day-clock">
            <label><span>Salida{isTwoDays ? ` · día ${day.id}` : ''}</span><input type="time" aria-label={isTwoDays ? `Hora de salida del día ${day.id}` : 'Hora de salida'} value={startTimes[day.id - 1] || '08:00'} onChange={event => changeStartTime(day.id - 1, event.target.value)} disabled={planner.busy} required /></label>
            <FiArrowRight className="caminata-clock-arrow" aria-hidden="true" />
            <div><span>Fin estimado</span><strong aria-live="polite">{day.endTime}</strong></div>
          </div>
          {isTwoDays && <p className="caminata-day-endpoints"><span>{day.points[0].name}</span><FiArrowRight aria-hidden="true" /><span>{day.points[day.points.length - 1].name}</span></p>}
        </section>)}
      </div>
      <div className="caminata-overview">
        <div className="caminata-distance">
          <strong>{formatWalkKm(summary.totalKm)}</strong>
          <span>{summary.originalPointCount} puntos de paso{hasDayFilter ? ` · día ${activeDay}` : ' · sin estancias'}</span>
        </div>
        <button type="button" className="caminata-button" disabled={controlsLocked} onClick={onShowAll}>
          <FiMap aria-hidden="true" /> {hasDayFilter ? 'Ver jornada' : 'Ver todo'}
        </button>
      </div>

      <dl className="caminata-timing">
        <div><dt>A pie · {formatWalkKm(summary.walkingKm)}</dt><dd>{formatWalkMinutes(summary.walkingMinutes)}</dd></div>
        {isMixed && <div><dt>Vehículo · {formatWalkKm(summary.drivingKm)}</dt><dd>{formatWalkMinutes(summary.drivingMinutes)}</dd></div>}
        <div className="caminata-total"><dt>{hasDayFilter ? `Tiempo del día ${activeDay}` : isTwoDays ? 'Total de las dos jornadas' : 'Tiempo en movimiento'}</dt><dd>≈ {formatWalkMinutes(summary.totalMinutes)}</dd></div>
      </dl>
      <p className="caminata-timing-note">Sin estancias programadas. No incluye espera, abordaje, tráfico ni descansos.</p>
      <p className="caminata-feasibility">
        {isTwoDays
          ? 'Dos jornadas a pie equilibradas por tiempo. El día 2 comienza donde termina el día 1; se conserva cada tramo del recorrido.'
          : isMixed
          ? `${summary.carLegCount} conexiones largas en vehículo; los demás tramos se caminan. Sigue siendo una jornada extensa y requiere vehículos para trasladar al grupo completo en cada conexión.`
          : 'El recorrido completo a pie supera una jornada diurna cómoda. Los mismos 30 puntos se conservan en las tres opciones.'}
      </p>
      {planner.storageWarning && <p className="caminata-message" role="status">{planner.storageWarning}</p>}

      <div ref={detailRef} className="caminata-detail" aria-live="polite" aria-atomic="true">
        {point ? (
          <>
            <div className="caminata-detail-heading">
              <span className="caminata-point-number" aria-hidden="true">{point.id}</span>
              <div><p className="caminata-eyebrow">Referencia {index + 1} de {summary.pointCount} {hasDayFilter ? `en el día ${activeDay}` : 'en el recorrido'}</p><h3>{displayedPoint.name}</h3></div>
            </div>
            <CaminataPointReference point={displayedPoint} isDraft={isPointDraft}
              incomingLeg={incomingLeg} outgoingLeg={outgoingLeg}
              previousPoint={points[index - 1]} nextPoint={points[index + 1]} />
            {isPointDraft && <p className="caminata-timing-note">Horarios del recorrido guardado; se recalculan al guardar.</p>}
            <dl className="caminata-point-timing">
              {pointArrivals.map((arrival, arrivalIndex) => <React.Fragment key={`${arrival.id}-${arrivalIndex}`}><div><dt>{isTwoDays ? `Paso estimado · ${arrival.dayLabel}` : 'Paso estimado'}</dt><dd>{arrival.arrivalTime}</dd></div>{isTwoDays && <div><dt>Desde la salida de ese día</dt><dd>{formatWalkKm(arrival.cumulativeKm)} · {formatWalkMinutes(arrival.arrivalMinutes)}</dd></div>}</React.Fragment>)}
              {!isTwoDays && <><div><dt>Desde la salida</dt><dd>{formatWalkKm(point.cumulativeKm)}</dd></div><div><dt>Tiempo en movimiento</dt><dd>{formatWalkMinutes(point.arrivalMinutes)}</dd></div></>}
            </dl>
            <LegDetail leg={incomingLeg} name={pointById.get(incomingLeg?.from_id)?.name} direction="Desde" />
            <LegDetail leg={outgoingLeg} name={pointById.get(outgoingLeg?.to_id)?.name} direction="Hacia" />
            <div className="caminata-detail-actions">
              <button type="button" className="caminata-button" disabled={index === 0 || controlsLocked} onClick={() => onSelectPoint?.(points[index - 1].id)}><FiArrowLeft aria-hidden="true" /> Anterior</button>
              <button type="button" className="caminata-button" disabled={index === points.length - 1 || controlsLocked} onClick={() => onSelectPoint?.(points[index + 1].id)}>Siguiente <FiArrowRight aria-hidden="true" /></button>
            </div>
            {planner.canEdit && !editing && <button type="button" className="caminata-button caminata-edit-trigger" onClick={() => planner.beginEdit?.(point.id)}><FiEdit2 aria-hidden="true" /> Editar o mover este punto</button>}
          </>
        ) : (
          <p className="caminata-prompt"><FiMapPin aria-hidden="true" /> Selecciona un punto en el mapa o en la lista para ver su referencia y los tiempos de traslado.{planner.canEdit ? ' También podrás editarlo o moverlo.' : ''}</p>
        )}
      </div>
      {editing && <form className="caminata-point-editor" aria-label={`Editar punto ${editing.id}`} onSubmit={event => { event.preventDefault(); planner.saveEdit?.(); }}>
        <div className="caminata-editor-title"><FiEdit2 aria-hidden="true" /><h3>Editar punto {editing.id}</h3><span>Borrador local</span></div>
        <p>Arrastra el marcador de edición en el mapa o ajusta sus coordenadas. Guarda para recalcular los tramos y las horas.</p>
        {onShowEditorMap && <button type="button" className="caminata-button caminata-editor-map-button" onClick={onShowEditorMap} disabled={planner.busy}><FiMapPin aria-hidden="true" /> Ver marcador en el mapa</button>}
        <fieldset disabled={planner.busy}>
          <label>Nombre del punto<input value={editing.name} onChange={event => planner.updateDraft?.({ name: event.target.value })} maxLength={120} required /></label>
          <label>Referencia de reunión<textarea value={editing.reference} onChange={event => planner.updateDraft?.({ reference: event.target.value })} maxLength={500} rows={2} required /></label>
          <div className="caminata-coordinate-fields">
            <label>Latitud<input type="number" inputMode="decimal" step="any" value={editing.lat} onChange={event => planner.updateDraft?.({ lat: event.target.value })} required /></label>
            <label>Longitud<input type="number" inputMode="decimal" step="any" value={editing.lon} onChange={event => planner.updateDraft?.({ lon: event.target.value })} required /></label>
          </div>
        </fieldset>
        {planner.error && <p className="caminata-message is-error" role="alert">{planner.error}</p>}
        {planner.busy && <p className="caminata-saving" role="status"><FiRefreshCw aria-hidden="true" /> Recalculando ruta y horarios…</p>}
        <div className="caminata-editor-actions"><button type="button" className="caminata-button" onClick={() => planner.cancelEdit?.()}>Cancelar</button><button type="submit" className="caminata-button is-primary" disabled={planner.busy}>Guardar punto</button></div>
        <p className="caminata-footnote">Solo cambia esta propuesta en este navegador. Mover el punto requiere internet; si no se puede recalcular, se conserva la ruta anterior.</p>
      </form>}
      {!editing && planner.error && <p className="caminata-message is-error" role="alert">{planner.error}</p>}
      {planner.canEdit && planner.hasCustomPoints && !editing && <div className="caminata-local-adjustments">
        <p>Estás viendo puntos ajustados en este navegador.</p>
        {confirmReset ? <><p>Se recuperarán las ubicaciones y referencias originales.</p><div className="caminata-editor-actions"><button type="button" className="caminata-button" onClick={() => setConfirmReset(false)}>Conservar ajustes</button><button type="button" className="caminata-button" onClick={() => { planner.resetCustomPoints?.(); setConfirmReset(false); }}>Restaurar</button></div></>
          : <button type="button" className="caminata-text-button" onClick={() => setConfirmReset(true)}>Restaurar puntos originales</button>}
      </div>}

      <div className="caminata-list-heading"><h3>Orden del recorrido</h3><span>Norte → sur</span></div>
      <p className="caminata-list-note">Los números conservan la lista original. Centro se divide en 10a–10d. Todos son puntos de paso.</p>
      {schedule.days.map(day => <section className={`caminata-day-itinerary${isTwoDays && day.id === 2 ? ' is-south' : ''}`} key={day.id} aria-label={isTwoDays ? `Puntos del día ${day.id}` : 'Puntos del recorrido'}>
        {isTwoDays && <div className="caminata-day-list-heading"><h4>{day.label}</h4><span>{day.startTime} → {day.endTime}</span></div>}
        <ol className="caminata-itinerary">
        {day.points.map((item, itemIndex) => {
          const leg = day.legs[itemIndex - 1];
          return (
            <li key={item.id}>
              <button type="button" className="caminata-itinerary-point" disabled={controlsLocked} aria-pressed={selectedPointId === item.id} aria-label={`Punto ${item.id}: ${item.name}`} onClick={() => onSelectPoint?.(item.id)}>
                <span className="caminata-point-number" aria-hidden="true">{item.id}</span>
                <span className="caminata-itinerary-content">
                  <strong>{item.name}</strong>
                  {leg ? <span className={`caminata-leg-mode caminata-leg-mode-${leg.mode}`}><LegMode leg={leg} /><span>· {formatWalkKm(leg.km)} · {formatWalkMinutes(leg.travel_min)}</span></span> : <span>{isTwoDays ? `Inicio del día ${day.id}` : 'Inicio del recorrido'}</span>}
                </span>
                <span className="caminata-arrival-clock" aria-label={`Paso estimado: ${item.arrivalTime}`}>{item.arrivalTime}</span>
              </button>
            </li>
          );
        })}
      </ol>
      </section>)}
      <details className="caminata-method">
        <summary>Referencias y alcance de la estimación</summary>
        <p>Caminata calculada a {summary.speedKmh} km/h, sin pausas añadidas. {isMixed && `Las conexiones vehiculares sustituyen únicamente tramos de al menos 3 km a pie. Se estiman a ${summary.drivingSpeedKmh} km/h o con la duración del motor de rutas si resulta mayor; no son tiempos con tráfico en vivo.`}</p>
        {isTwoDays && <p>El corte se ubica en la referencia que equilibra mejor los tiempos de las dos jornadas, conservando juntos los cuatro puntos del Centro. El punto de enlace aparece al cierre del día 1 y al inicio del día 2; no se repite ningún tramo.</p>}
        {isMixed && <p>Los totales a pie incluyen {formatWalkMinutes(summary.accessMinutes)} de accesos entre los puntos de paso y las calles de recogida o descenso. El vehículo necesita acceso y espacio disponibles; revisar estos puntos antes de salir.</p>}
        <p>Trazo propuesto sobre calles de OpenStreetMap. No comprueba banquetas, accesos ni condiciones del recorrido. Haciendas del Bosque conserva una ubicación aproximada del conjunto; falta definir el acceso de reunión.</p>
        <p>Revisar en campo Rancho La Luz, el cruce de México–Pachuca y el acceso de Plan de San Luis. Los filtros territoriales no cambian el itinerario municipal.</p>
        <p><a href={CAMINATA_METADATA.attribution_url} target="_blank" rel="noreferrer">{CAMINATA_METADATA.attribution}</a>{isMixed && <> · <a href={CAMINATA_AUTO_METADATA.source_url} target="_blank" rel="noreferrer">Rutas vehiculares: {CAMINATA_AUTO_METADATA.source}</a></>}</p>
        <p><a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noreferrer">Rutas: OSRM / FOSSGIS</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">Corregir el mapa</a></p>
      </details>
    </section>
  );
}

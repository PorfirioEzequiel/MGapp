import React, { useEffect, useMemo, useRef } from 'react';
import { IS_LEAFLET, Marker, OverlayView, Polyline, getMapRuntime } from './territorialMapProvider';
import { CAMINATA_PLANS } from '../utils/caminataRegeneracion';
import './caminataRegeneracionLayer.css';

const asMapPoint = ([lat, lng]) => ({ lat, lng });
const pointPosition = point => ({ lat: point.lat, lng: point.lon });
const WALK_COLOR = '#7B1528';
const CAR_COLOR = '#2563EB';
const DAY_TWO_COLOR = '#0F766E';

const routeStroke = (color, weight, zIndex, car = false) => ({
  clickable: false, strokeColor: color, strokeWeight: weight, strokeOpacity: .95, zIndex,
  ...(car ? IS_LEAFLET ? { strokeDasharray: '8 8' } : {
    strokeOpacity: 0,
    icons: [{ icon: { path: 'M 0,-1 0,1', strokeColor: color, strokeOpacity: .95, strokeWeight: weight / 3, scale: 3 }, offset: '0', repeat: '16px' }],
  } : {}),
});

/** The optional editor moves only a route draft; territorial assignments are never changed. */
export default function CaminataRegeneracionLayer({
  map, plan = CAMINATA_PLANS.mixed, selectedPointId = null, onSelectPoint, focusRequest = 0,
  bottomInsetRatio = 0, bottomInsetPx = 0,
  editingPoint = null, onEditPosition, editBusy = false,
}) {
  const points = plan.points;
  const pointsById = useMemo(() => new Map(points.map(point => [point.id, point])), [points]);
  const legs = useMemo(() => plan.legs.map(leg => ({ ...leg, path: leg.coords.map(asMapPoint) })), [plan.legs]);
  const selectedPoint = pointsById.get(selectedPointId);
  const selectedLeg = selectedPoint ? legs.find(leg => leg.to_id === selectedPoint.id) : null;
  const isTwoDays = plan.id === 'two_days';
  const dayBoundaryId = isTwoDays ? plan.splitPointId || legs.find(leg => leg.day === 2)?.from_id : null;
  const boundaryLabel = plan.activeDay === 1 ? 'Fin del día 1' : plan.activeDay === 2 ? 'Inicio del día 2' : 'Fin día 1 · inicio día 2';
  const secondDayIds = useMemo(() => new Set(
    plan.id === 'two_days' ? plan.legs.filter(leg => leg.day === 2).map(leg => leg.to_id) : [],
  ), [plan.id, plan.legs]);
  const draftLatitude = editingPoint?.lat;
  const draftLongitude = editingPoint?.lon;
  const hasDraftPosition = editingPoint && draftLatitude !== '' && draftLongitude !== ''
    && draftLatitude != null && draftLongitude != null
    && Number.isFinite(Number(draftLatitude)) && Math.abs(Number(draftLatitude)) <= 90
    && Number.isFinite(Number(draftLongitude)) && Math.abs(Number(draftLongitude)) <= 180;
  const draftPosition = hasDraftPosition ? { lat: Number(draftLatitude), lng: Number(draftLongitude) } : null;
  // Read the current draft only when a focus request changes. Dragging itself
  // must never move the camera away from the user's chosen map position.
  const focusDraftRef = useRef(null);
  focusDraftRef.current = draftPosition ? { id: editingPoint.id, lat: draftPosition.lat, lon: draftPosition.lng } : null;
  const runtime = getMapRuntime();

  useEffect(() => {
    const runtime = getMapRuntime();
    if (!map || !runtime) return;
    const draft = focusDraftRef.current?.id === selectedPointId ? focusDraftRef.current : null;
    const point = draft || pointsById.get(selectedPointId);
    const leg = !draft && point && legs.find(item => item.to_id === point.id);
    const bounds = new runtime.maps.LatLngBounds();
    const positions = leg
      ? [...leg.path, pointPosition(point), pointPosition(pointsById.get(leg.from_id))]
      : point ? [
        pointPosition(point),
        { lat: point.lat - .0015, lng: point.lon - .0015 },
        { lat: point.lat + .0015, lng: point.lon + .0015 },
      ] : [...legs.flatMap(item => item.path), ...points.map(pointPosition)];
    positions.forEach(position => bounds.extend(position));
    const container = map.getDiv?.();
    const width = container?.clientWidth || window.innerWidth;
    const height = container?.clientHeight || window.innerHeight;
    const top = Math.min(64, height / 4);
    const bottom = Math.min(
      Math.max(64, height * Math.max(0, Math.min(1, bottomInsetRatio)) + Math.max(0, bottomInsetPx) + 24),
      Math.max(0, height - top - 64),
    );
    // Account for the SP bottom sheet as well as the existing menu on wide maps.
    // The first point also uses bounds, so it stays above that sheet.
    map.fitBounds(bounds, { top, right: 48, bottom, left: width >= 760 ? 280 : 48 });
  }, [map, selectedPointId, focusRequest, points, pointsById, legs, bottomInsetRatio, bottomInsetPx]);

  return <>
    {legs.map(leg => <React.Fragment key={`${leg.from_id}-${leg.to_id}`}>
      <Polyline path={leg.path} options={routeStroke('#FFFFFF', 8, 80)} />
      <Polyline path={leg.path} options={routeStroke(leg.mode === 'car' ? CAR_COLOR : isTwoDays && leg.day === 2 ? DAY_TWO_COLOR : WALK_COLOR, 4, 81, leg.mode === 'car')} />
    </React.Fragment>)}
    {selectedLeg && <>
      <Polyline path={selectedLeg.path} options={routeStroke('#FFFFFF', 10, 82)} />
      <Polyline path={selectedLeg.path} options={routeStroke(selectedLeg.mode === 'car' ? '#1D4ED8' : isTwoDays && selectedLeg.day === 2 ? '#115E59' : '#A76616', 6, 83, selectedLeg.mode === 'car')} />
    </>}
    {points.map((point, index) => {
      if (point.id === editingPoint?.id) return null;
      const selected = point.id === selectedPointId;
      const endpoint = index === 0 || index === points.length - 1;
      const arrivingByCar = selected && selectedLeg?.mode === 'car';
      const isDayBoundary = point.id === dayBoundaryId;
      const isSecondDay = isTwoDays && (plan.activeDay === 2 || secondDayIds.has(point.id));
      return <OverlayView key={point.id} position={pointPosition(point)} mapPaneName="floatPane">
        <button
          type="button"
          className={`caminata-map-point${selected ? ' is-selected' : ''}${arrivingByCar ? ' is-car-arrival' : ''}${endpoint ? ' is-endpoint' : ''}${point.stop_min === 0 ? ' is-passage' : ''}${isSecondDay ? ' is-day-two' : ''}${isDayBoundary ? ' is-day-break' : ''}`}
          aria-label={`Punto ${point.id}: ${point.name}`}
          aria-pressed={selected}
          disabled={!!editingPoint}
          title={`${point.name} · ${isDayBoundary ? boundaryLabel : point.stop_min ? `Estancia ${point.stop_min} min` : 'Sin estancia fija'}`}
          onPointerDown={event => event.stopPropagation()}
          onDoubleClick={event => event.stopPropagation()}
          onClick={event => { event.stopPropagation(); onSelectPoint?.(point.id); }}
        >
          <span>{point.id}</span>
          {isDayBoundary && <span className="caminata-day-break-label" aria-hidden="true">{plan.activeDay === 1 ? 'Fin · día 1' : plan.activeDay === 2 ? 'Inicio · día 2' : '1 → 2'}</span>}
          {selected && <span className="caminata-map-point-name" aria-hidden="true">
            {point.name}
            {isDayBoundary ? <span className="caminata-map-point-mode">{boundaryLabel}</span>
              : selectedLeg && <span className="caminata-map-point-mode">{arrivingByCar ? 'Llegada en auto' : isTwoDays ? `Día ${selectedLeg.day} · a pie` : 'Llegada a pie'}</span>}
            <span className="caminata-map-point-reference">{point.reference}</span>
          </span>}
        </button>
      </OverlayView>;
    })}
    {draftPosition && runtime && <>
      <Marker position={draftPosition} draggable={!editBusy && !!onEditPosition} zIndex={90}
        icon={{ path: runtime.maps.SymbolPath?.CIRCLE, scale: 18, fillColor: '#A76616', fillOpacity: 1, strokeColor: '#FFFFFF', strokeWeight: 3 }}
        onDragEnd={event => {
          if (editBusy) return;
          const lat = event.latLng?.lat?.();
          const lon = event.latLng?.lng?.();
          if (Number.isFinite(lat) && Number.isFinite(lon)) onEditPosition?.({ lat, lon });
        }} />
      <OverlayView position={draftPosition} mapPaneName="floatPane">
        <div className="caminata-edit-map-label" role="status">
          <strong>{editingPoint.name}</strong>
          <span>{editBusy ? 'Recalculando recorrido…' : 'Ubicación en edición · arrastra el marcador'}</span>
        </div>
      </OverlayView>
    </>}
  </>;
}

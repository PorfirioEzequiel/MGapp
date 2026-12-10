import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FiCheck, FiCopy, FiExternalLink, FiMapPin, FiNavigation } from 'react-icons/fi';
import { getCaminataMapLinks } from '../utils/caminataMapLinks';
import './caminataPointReference.css';

const validPair = pair => Array.isArray(pair) && pair.length >= 2
  && Number.isFinite(pair[0]) && Number.isFinite(pair[1])
  && Math.abs(pair[0]) <= 90 && Math.abs(pair[1]) <= 180;

// This is a diagram of the actual saved route geometry, not imagery of the place.
function createSketch(point, incomingLeg, outgoingLeg) {
  const center = [Number(point.lat), Number(point.lon)];
  const parts = [incomingLeg, outgoingLeg].filter(Boolean).map(leg => ({
    ...leg, coords: Array.isArray(leg.coords) ? leg.coords.filter(validPair) : [],
  })).filter(leg => leg.coords.length > 1);
  const positions = [center, ...parts.flatMap(leg => leg.coords)];
  const cosLat = Math.max(.01, Math.cos(center[0] * Math.PI / 180));
  const projected = positions.map(([lat, lon]) => [lon * cosLat, -lat]);
  const { minX, maxX, minY, maxY } = projected.reduce((bounds, [x, y]) => ({
    minX: Math.min(bounds.minX, x), maxX: Math.max(bounds.maxX, x),
    minY: Math.min(bounds.minY, y), maxY: Math.max(bounds.maxY, y),
  }), { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity });
  const scale = Math.min(224 / Math.max(maxX - minX, .00001), 104 / Math.max(maxY - minY, .00001));
  const project = ([lat, lon]) => [130 + (lon * cosLat - (minX + maxX) / 2) * scale, 70 + (-lat - (minY + maxY) / 2) * scale];
  return {
    center: project(center),
    paths: parts.map(leg => ({
      key: `${leg.from_id}-${leg.to_id}`, mode: leg.mode,
      color: leg.mode === 'car' ? '#2563EB' : leg.day === 2 ? '#0F766E' : '#7B1528',
      coordinates: leg.coords.map(position => project(position).map(value => value.toFixed(2)).join(',')).join(' '),
    })),
  };
}

export default function CaminataPointReference({
  point, incomingLeg, outgoingLeg, previousPoint, nextPoint, isDraft = false,
}) {
  const links = getCaminataMapLinks(point);
  const identity = `${point?.id}|${links?.location || ''}|${isDraft}`;
  const currentIdentity = useRef(identity);
  currentIdentity.current = identity;
  const copyAttempt = useRef(0);
  const [copyState, setCopyState] = useState({ identity, status: 'idle' });
  const status = copyState.identity === identity ? copyState.status : 'idle';
  useEffect(() => {
    setCopyState({ identity, status: 'idle' });
    return () => { copyAttempt.current += 1; };
  }, [identity]);
  const sketch = useMemo(() => !isDraft && getCaminataMapLinks(point)
    ? createSketch(point, incomingLeg, outgoingLeg) : null, [point, incomingLeg, outgoingLeg, isDraft]);

  if (!point) return null;
  const copyLocation = async () => {
    if (!links || status === 'pending') return;
    const attempt = ++copyAttempt.current;
    setCopyState({ identity, status: 'pending' });
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(links.location);
      if (copyAttempt.current === attempt && currentIdentity.current === identity) setCopyState({ identity, status: 'copied' });
    } catch {
      if (copyAttempt.current === attempt && currentIdentity.current === identity) setCopyState({ identity, status: 'manual' });
    }
  };

  return <div className="caminata-point-reference">
    {isDraft && <p className="caminata-reference-draft">Ubicación propuesta · sin guardar</p>}
    <p className="caminata-reference"><FiMapPin aria-hidden="true" /> {point.reference}</p>
    <p className="caminata-quality">{point.quality}</p>
    <figure className={`caminata-reference-sketch${isDraft ? ' is-draft' : ''}`}>
      {sketch ? <svg viewBox="0 0 260 140" role="img" aria-label={`Croquis del tramo en ${point.name}`}>
        <path d="M20 35H240 M20 70H240 M20 105H240 M65 18V122 M130 18V122 M195 18V122" className="caminata-sketch-grid" />
        {sketch.paths.map(path => <polyline key={path.key} data-testid="caminata-reference-trace" points={path.coordinates} fill="none" stroke={path.color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={path.mode === 'car' ? '5 4' : undefined} />)}
        <circle data-testid="caminata-reference-pin" cx={sketch.center[0]} cy={sketch.center[1]} r="12" fill="#fff" stroke="#7B1528" strokeWidth="2" />
        <text x={sketch.center[0]} y={sketch.center[1]} textAnchor="middle" dominantBaseline="central" className="caminata-sketch-label">{point.id}</text>
        <path d="M237 31V17 M233 22L237 17L241 22" className="caminata-sketch-north" />
        <text x="237" y="12" textAnchor="middle" className="caminata-sketch-north-label">N</text>
      </svg> : <div className="caminata-sketch-draft"><FiMapPin aria-hidden="true" /><span>{isDraft ? 'Punto en edición' : 'Ubicación pendiente'}</span></div>}
      <figcaption>{isDraft ? 'El trazo se recalcula al guardar.' : 'Croquis del tramo · no es una fotografía'}</figcaption>
    </figure>
    {!isDraft && (previousPoint || nextPoint) && <dl className="caminata-reference-neighbors">
      {previousPoint && <div><dt>Desde</dt><dd>{previousPoint.name}</dd></div>}
      {nextPoint && <div><dt>Hacia</dt><dd>{nextPoint.name}</dd></div>}
    </dl>}
    {links ? <>
      <p className="caminata-reference-coordinates"><span>Coordenadas del punto</span><code>{Number(point.lat).toFixed(6)}, {Number(point.lon).toFixed(6)}</code></p>
      <div className="caminata-reference-actions">
        <a href={links.location} target="_blank" rel="noopener noreferrer" className="caminata-reference-open"><FiExternalLink aria-hidden="true" /> Abrir en Google Maps</a>
        <button type="button" onClick={copyLocation} disabled={status === 'pending'}>{status === 'copied' ? <FiCheck aria-hidden="true" /> : <FiCopy aria-hidden="true" />}{status === 'pending' ? 'Copiando…' : status === 'copied' ? 'Enlace copiado' : 'Copiar enlace'}</button>
      </div>
      {status !== 'idle' && <p className="caminata-reference-copy-message" role="status">{status === 'copied' ? 'Enlace de esta ubicación copiado.' : status === 'manual' ? 'No se pudo copiar automáticamente. Selecciona y copia este enlace:' : 'Copiando enlace de esta ubicación…'}</p>}
      {status === 'manual' && <input className="caminata-reference-copy-input" aria-label="Enlace de Google Maps para copiar" value={links.location} readOnly onFocus={event => event.currentTarget.select()} />}
      <details className="caminata-reference-explore">
        <summary>Ver entorno y fotos de referencia</summary>
        <a href={links.streetView} target="_blank" rel="noopener noreferrer"><FiNavigation aria-hidden="true" /> Ver entorno en Street View</a>
        <p>Busca panorámicas cercanas a estas coordenadas. Su disponibilidad depende de la cobertura de Google.</p>
        {links.placeSearch && <><a href={links.placeSearch} target="_blank" rel="noopener noreferrer"><FiExternalLink aria-hidden="true" /> Buscar lugar y fotos</a><p>Búsqueda por nombre y referencia, distinta al pin exacto. Comprueba que la ficha corresponda al lugar{isDraft ? ' después de moverlo' : ''}.</p></>}
      </details>
    </> : <p className="caminata-reference-invalid">Completa coordenadas válidas para generar el enlace de la ubicación.</p>}
  </div>;
}

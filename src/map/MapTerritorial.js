import { loadMapJson } from '../utils/loadMapJson';
import { installPolygonMousePan } from './polygonMousePan';
import { getMapRuntime, IS_LEAFLET } from './territorialMapProvider';
import { LEAFLET_BASEMAPS } from './territorialMapConfig';
import TerritorialLoading from '../componentes/TerritorialLoading';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GoogleMap, useJsApiLoader, Polygon, Marker, InfoWindow, OverlayView, Autocomplete } from './territorialMapProvider';
import './locationPicker.css';
import CaminataRegeneracionLayer from './CaminataRegeneracionLayer';
import { CAMINATA_MODE } from '../utils/caminataRegeneracion';
import { MGS_META } from '../utils/mgsGoals';

import { GOOGLE_MAPS_API_KEY as GOOGLE_API_KEY, GOOGLE_MAPS_LIBRARIES as GOOGLE_LIBRARIES } from '../utils/googleMapsConfig';
const DEFAULT_CENTER = { lat: 19.66, lng: -98.99 };

const OVERLAY_PAN_FIX_ID    = 'mt-overlay-pan-fix';
const OVERLAY_PAN_FIX_CLASS = 'mt-overlay-no-ptr';

// ── Punto dentro de polígono (ray casting) ───────────────────────────────────
const pointInPolygon = (point, ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i].lng, yi = ring[i].lat;
    const xj = ring[j].lng, yj = ring[j].lat;
    const intersect = ((yi > point.lat) !== (yj > point.lat)) &&
      (point.lng < ((xj - xi) * (point.lat - yi)) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
};

// ── Paleta de sectores ───────────────────────────────────────────────────────
const SECTOR_COLORS = [
  { fill: '#2563EB', stroke: '#1E40AF' },  // azul
  { fill: '#059669', stroke: '#065F46' },  // esmeralda
  { fill: '#D97706', stroke: '#92400E' },  // ámbar
  { fill: '#DC2626', stroke: '#991B1B' },  // rojo
  { fill: '#7C3AED', stroke: '#4C1D95' },  // violeta
  { fill: '#84CC16', stroke: '#3F6212' },  // lima
  { fill: '#0891B2', stroke: '#0E4F63' },  // cian
  { fill: '#EA580C', stroke: '#7C2D12' },  // naranja
  { fill: '#4F46E5', stroke: '#312E81' },  // índigo
  { fill: '#65A30D', stroke: '#365314' },  // lima
];

// ── Colores de partidos políticos ───────────────────────────────────────────
// Paleta diseñada para máxima legibilidad en mapa político.
// MORENA: vino oscuro casi-negro (peso visual pesado, sombrío)
// PRI:    rojo-coral brillante (contraste de valor claro vs oscuro de MORENA)
// PT:     naranja-bermellón (familia cálida pero distinta del rojo)
// PRD:    ámbar dorado (evita el amarillo puro que no contrasta en fondo blanco)
const PARTY_COLORS = {
  MORENA: { fill: '#6B0B20', stroke: '#360008', label: 'MORENA' },
  PRI:    { fill: '#F04E5A', stroke: '#B82030', label: 'PRI' },
  PAN:    { fill: '#1460A8', stroke: '#093E78', label: 'PAN' },
  PRD:    { fill: '#E8B200', stroke: '#9C7400', label: 'PRD' },
  PT:     { fill: '#F07030', stroke: '#B84810', label: 'PT' },
  PVEM:   { fill: '#22C55E', stroke: '#15803D', label: 'PVEM' },
  MC:     { fill: '#F59E0B', stroke: '#B45309', label: 'MC' },
};

// Colores para Ayuntamiento 2024 (candidatos como llaves)
const PARTY_COLORS_2024 = {
  ROSI:  { fill: '#6B0B20', stroke: '#360008', label: 'Rosa Yolanda Wong' },
  AARON: { fill: '#1460A8', stroke: '#093E78', label: 'Aaron Urbina' },
  MC:    { fill: '#F59E0B', stroke: '#B45309', label: 'MC' },
  PT:    { fill: '#F07030', stroke: '#B84810', label: 'PT' },
  PVEM:  { fill: '#22C55E', stroke: '#15803D', label: 'PVEM' },
};

// Colores para Senaduría 2024
const PARTY_COLORS_SENADO = {
  MARIELA: { fill: '#6B0B20', stroke: '#360008', label: 'Mariela Gutiérrez' },
  FUERZA:  { fill: '#1460A8', stroke: '#093E78', label: 'Fuerza x México' },
  MC:      { fill: '#F59E0B', stroke: '#B45309', label: 'MC' },
};

// Colores para Diputación Local 2024 (Lilia/Fuerza=azul, Samuel/Ángel=guinda, MC=ámbar)
const PARTY_COLORS_DIP = {
  MORENA: { fill: '#6B0B20', stroke: '#360008', label: 'Samuel Hernández Cruz' },
  PRI:    { fill: '#1460A8', stroke: '#093E78', label: 'PRI · Fuerza y Corazón' },
  MC:     { fill: '#F59E0B', stroke: '#B45309', label: 'MC' },
};

// Colores para Gubernatura 2023 (Delfina=guinda, Oposición=azul)
const PARTY_COLORS_GUB2023 = {
  DELFINA:   { fill: '#6B0B20', stroke: '#360008', label: 'Delfina Gómez' },
  OPOSICION: { fill: '#1460A8', stroke: '#093E78', label: 'Oposición' },
};

// Colores para Presidencia 2024 (Claudia=guinda, Xóchitl=azul, MC=ámbar)
const PARTY_COLORS_PRES2024 = {
  CLAUDIA: { fill: '#6B0B20', stroke: '#360008', label: 'Claudia Sheinbaum' },
  XOCHITL: { fill: '#1460A8', stroke: '#093E78', label: 'Xóchitl Gálvez' },
  MC:      { fill: '#F59E0B', stroke: '#B45309', label: 'MC' },
};

// ── Alias de secciones históricas (fallback) ──────────────────────────────────
// Solo activa si la sección no tiene datos propios en el dataset.
// 7011-7017 siempre caen a 4213; 6857-6867 caen a 4251.
const SECTION_ALIASES = {
  7011: 4213, 7012: 4213, 7013: 4213,
  7014: 4213, 7015: 4213, 7016: 4213, 7017: 4213,
  7018: 4228, 7019: 4228, 7020: 4228,
  7021: 4228, 7022: 4228, 7023: 4228, 7024: 4228,
  6857: 4251, 6858: 4251, 6859: 4251, 6860: 4251, 6861: 4251,
  6862: 4251, 6863: 4251, 6864: 4251, 6865: 4251, 6866: 4251, 6867: 4251,
};

// Secciones fraccionadas para 2026 agrupadas bajo su sección histórica, solo en capa IEEM 2024.
const IEEM_2024_GRUPOS = {
  6857: 4251, 6858: 4251, 6859: 4251, 6860: 4251, 6861: 4251,
  6862: 4251, 6863: 4251, 6864: 4251, 6865: 4251, 6866: 4251, 6867: 4251,
  7046: 4191, 7047: 4191, 7048: 4191, 7049: 4191,
  7050: 4191, 7051: 4191, 7052: 4191, 7053: 4191,
  7054: 4208, 7055: 4208, 7056: 4208, 7057: 4208, 7058: 4208,
  7059: 4208, 7060: 4208, 7061: 4208, 7062: 4208, 7063: 4208,
};

// ── Color de marcador por puesto ─────────────────────────────────────────────
const PUESTO_COLOR = {
  SP:          '#7C3AED',
  SECCIONAL:   '#DB2777',
  SM:          '#2563EB',
  MOVILIZADOR: '#059669',
  INVITADO:    '#6B7280',
};
const getPuestoColor = (puesto) =>
  PUESTO_COLOR[(puesto || '').toUpperCase()] ?? '#6B7280';

// Calcula el contorno exterior de un sector a partir de los rings de sus secciones.
// Detecta aristas que aparecen UNA sola vez → son aristas de frontera del sector.
// Devuelve un array de chains (cada chain = array de {lat,lng}).
const buildSectorOutlines = (rings) => {
  // toFixed(5) ≈ 1m precision — tolerates WKT float drift between adjacent sections
  const pk = (p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
  const toPoint = (k) => { const [lat, lng] = k.split(',').map(Number); return { lat, lng }; };

  // Count each canonical edge across all rings
  const edgeCnt = new Map();
  rings.forEach(ring => {
    for (let i = 0; i < ring.length; i++) {
      const ak = pk(ring[i]);
      const bk = pk(ring[(i + 1) % ring.length]);
      if (ak === bk) continue;
      const canon = ak < bk ? `${ak}|${bk}` : `${bk}|${ak}`;
      edgeCnt.set(canon, (edgeCnt.get(canon) || 0) + 1);
    }
  });

  // Undirected adjacency from boundary-only edges (count === 1)
  const adj = new Map();
  rings.forEach(ring => {
    for (let i = 0; i < ring.length; i++) {
      const ak = pk(ring[i]);
      const bk = pk(ring[(i + 1) % ring.length]);
      if (ak === bk) continue;
      const canon = ak < bk ? `${ak}|${bk}` : `${bk}|${ak}`;
      if (edgeCnt.get(canon) !== 1) return;
      if (!adj.has(ak)) adj.set(ak, []);
      if (!adj.has(bk)) adj.set(bk, []);
      if (!adj.get(ak).includes(bk)) adj.get(ak).push(bk);
      if (!adj.get(bk).includes(ak)) adj.get(bk).push(ak);
    }
  });

  const usedEdge = new Set();
  const chains = [];

  for (const startKey of adj.keys()) {
    for (const firstKey of adj.get(startKey)) {
      if (usedEdge.has(`${startKey}|${firstKey}`)) continue;

      const chain = [toPoint(startKey)];
      let prev = startKey, cur = firstKey;

      for (let safety = 10000; safety > 0; safety--) {
        if (usedEdge.has(`${prev}|${cur}`)) break;
        usedEdge.add(`${prev}|${cur}`);
        usedEdge.add(`${cur}|${prev}`);
        chain.push(toPoint(cur));
        if (cur === startKey) break;
        const nxt = (adj.get(cur) || []).find(n => !usedEdge.has(`${cur}|${n}`));
        if (!nxt) break;
        prev = cur;
        cur = nxt;
      }

      if (chain.length > 3) chains.push(chain);
    }
  }
  return chains;
};

// Semáforo: comprobadas / impresiones → rojo a verde
const getSemaforoColor = (pct) => {
  if (pct === null || pct === undefined || isNaN(pct)) return { fill: '#9CA3AF', stroke: '#6B7280' };
  if (pct >= 90) return { fill: '#16A34A', stroke: '#14532D' };
  if (pct >= 75) return { fill: '#65A30D', stroke: '#3F6212' };
  if (pct >= 50) return { fill: '#CA8A04', stroke: '#92400E' };
  if (pct >= 25) return { fill: '#EA580C', stroke: '#7C2D12' };
  return { fill: '#DC2626', stroke: '#7F1D1D' };
};

// [W, H] per zoom tier (tier 0 = very far out, tier 3 = very close in)
const CASILLA_SIZES = [[20, 26], [27, 35], [34, 44], [44, 57]];

// ── Estilos de mapa ──────────────────────────────────────────────────────────
const MAP_STYLE_DEFS = {
  claro: {
    label: 'Claro',
    mapTypeId: 'roadmap',
    styles: [
      { featureType: 'poi',     stylers: [{ visibility: 'off' }] },
      { featureType: 'transit', stylers: [{ visibility: 'off' }] },
      { elementType: 'geometry', stylers: [{ color: '#f5f5f5' }] },
      { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#c9d9e0' }] },
      { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
      { featureType: 'road.arterial', elementType: 'geometry.stroke', stylers: [{ color: '#e0e0e0' }] },
      { featureType: 'administrative', elementType: 'geometry.stroke', stylers: [{ color: '#c9c9c9' }] },
      // Labels with high contrast + thick white halo so they read over colored polygons
      { elementType: 'labels.text.fill', stylers: [{ color: '#1a1a2e' }] },
      { elementType: 'labels.text.stroke', stylers: [{ color: '#ffffff', weight: 4 }] },
      { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#1a1a2e' }] },
      { featureType: 'road.arterial', elementType: 'labels.text.fill', stylers: [{ color: '#1a1a2e' }] },
      { featureType: 'road.highway', elementType: 'labels.text.fill', stylers: [{ color: '#1a1a2e' }] },
      { featureType: 'administrative.neighborhood', elementType: 'labels.text.fill', stylers: [{ color: '#374151', visibility: 'on' }] },
      { featureType: 'administrative.neighborhood', elementType: 'labels.text.stroke', stylers: [{ color: '#ffffff', weight: 4 }] },
      { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#1e3a5f' }] },
      { featureType: 'administrative.locality', elementType: 'labels.text.stroke', stylers: [{ color: '#ffffff', weight: 4 }] },
    ],
  },
  oscuro: {
    label: 'Oscuro',
    mapTypeId: 'roadmap',
    styles: [
      { elementType: 'geometry', stylers: [{ color: '#16213e' }] },
      { elementType: 'labels.text.fill', stylers: [{ color: '#8a8aaa' }] },
      { elementType: 'labels.text.stroke', stylers: [{ color: '#16213e' }] },
      { featureType: 'poi',     stylers: [{ visibility: 'off' }] },
      { featureType: 'transit', stylers: [{ visibility: 'off' }] },
      { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0a0a1a' }] },
      { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#283060' }] },
      { featureType: 'road.arterial', elementType: 'geometry', stylers: [{ color: '#353575' }] },
      { featureType: 'administrative', elementType: 'geometry.stroke', stylers: [{ color: '#2a2a6a' }] },
      { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#9999cc' }] },
    ],
  },
  relieve: {
    label: 'Relieve',
    mapTypeId: 'terrain',
    styles: [
      { featureType: 'poi', stylers: [{ visibility: 'off' }] },
      { featureType: 'transit', stylers: [{ visibility: 'off' }] },
    ],
  },
  minimal: {
    label: 'Mínimo',
    mapTypeId: 'roadmap',
    styles: [
      { featureType: 'all', elementType: 'labels', stylers: [{ visibility: 'off' }] },
      { featureType: 'administrative.locality', elementType: 'labels.text.fill',   stylers: [{ visibility: 'on', color: '#888' }] },
      { featureType: 'administrative.locality', elementType: 'labels.text.stroke', stylers: [{ visibility: 'on', color: '#fff' }] },
      { featureType: 'poi',     stylers: [{ visibility: 'off' }] },
      { featureType: 'transit', stylers: [{ visibility: 'off' }] },
      { elementType: 'geometry', stylers: [{ color: '#eeeeee' }] },
      { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#d0e4f0' }] },
      { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
      { featureType: 'administrative', elementType: 'geometry.stroke', stylers: [{ color: '#dddddd' }] },
    ],
  },
  satelite: {
    label: 'Satélite',
    mapTypeId: 'hybrid',
    styles: [],
  },
};

// ── WKT parser robusto ────────────────────────────────────────────────────────
const parseWKT = (wkt) => {
  if (!wkt) return [];
  const s = String(wkt).trim();
  const toPoints = (str) =>
    str.trim().split(',').map(coord => {
      const p = coord.trim().split(/\s+/);
      return { lat: Number(p[1]), lng: Number(p[0]) };
    }).filter(p => !isNaN(p.lat) && !isNaN(p.lng));

  const groups = [];
  const rx = /\(\(([^()]+)\)\)/g;
  let m;
  while ((m = rx.exec(s)) !== null) {
    const pts = toPoints(m[1]);
    if (pts.length) groups.push(pts);
  }
  if (groups.length) return groups;

  const inner = s
    .replace(/MULTIPOLYGON\s*\(\(\(/, '').replace(/\)\)\)$/, '')
    .replace(/POLYGON\s*\(\(/, '').replace(/\)\)$/, '');
  const fb = toPoints(inner);
  return fb.length ? [fb] : [];
};

const getCenter = (pathGroups) => {
  const all = pathGroups.flat();
  if (!all.length) return DEFAULT_CENTER;
  return {
    lat: all.reduce((s, p) => s + p.lat, 0) / all.length,
    lng: all.reduce((s, p) => s + p.lng, 0) / all.length,
  };
};

const fmt = (v) => (v != null && v !== '' ? Number(v).toLocaleString() : null);

// ── Print ─────────────────────────────────────────────────────────────────────

const PRINT_STYLE = `
  @media print {
    @page { size: A4 landscape; margin: 8mm 12mm; }
    * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body * { visibility: hidden; }
    .mp-root, .mp-root * { visibility: visible; }
    .mp-root {
      position: fixed !important; top: 0 !important; left: 0 !important;
      width: 100% !important; height: 100% !important;
      background: white !important;
      display: flex !important; flex-direction: column !important;
      z-index: 99999 !important;
    }
    .no-print { display: none !important; visibility: hidden !important; }
    .print-only { display: block !important; visibility: visible !important; }
    .print-flex { display: flex !important; visibility: visible !important; }
  }
  .print-only, .print-flex { display: none; }
`;

const PrintHeader = ({ ctx }) => {
  const dt = new Date().toLocaleDateString('es-MX', { day: '2-digit', month: 'long', year: 'numeric' });
  return (
    <div className="print-flex" style={{
      flexShrink: 0,
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '8px 16px',
      background: 'linear-gradient(135deg, #0f2a4a 0%, #1d4ed8 100%)',
      color: '#fff',
      borderBottom: '3px solid #f59e0b',
    }}>
      <div>
        <div style={{ fontSize: 17, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', lineHeight: 1.1 }}>
          Tablero Territorial
          {ctx?.levelValue && (
            <span style={{ marginLeft: 12, fontSize: 12, fontWeight: 500, opacity: .75, letterSpacing: '.04em' }}>
              · {ctx.levelValue}
            </span>
          )}
        </div>
        {ctx?.breadcrumb && (
          <div style={{ fontSize: 10, marginTop: 3, opacity: .65, letterSpacing: '.03em' }}>{ctx.breadcrumb}</div>
        )}
      </div>
      <div style={{ textAlign: 'right' }}>
        <div style={{ fontSize: 12, fontWeight: 700, opacity: .9 }}>{dt}</div>
        <div style={{ fontSize: 9, marginTop: 2, opacity: .6, letterSpacing: '.05em', textTransform: 'uppercase' }}>
          Informe operativo de campo
        </div>
      </div>
    </div>
  );
};

const PrintFooter = ({ ctx }) => {
  if (!ctx) return null;
  const afPct = ctx.afiliados && ctx.credenciales
    ? `${((ctx.credenciales / ctx.afiliados) * 100).toFixed(0)}%`
    : null;
  const items = [
    { label: 'Lista Nominal', value: Number(ctx.listaNominal || 0).toLocaleString('es-MX'), accent: '#1d4ed8' },
    { label: 'Secciones', value: ctx.secciones },
    ctx.ubicados   && { label: 'Ubicados', value: ctx.ubicados },
    ctx.promotores && { label: 'Promotores SM', value: ctx.promotores, accent: '#2563eb' },
    ctx.fracciones && { label: 'Fracciones', value: ctx.fracciones },
    ctx.afiliados  && { label: 'Afiliados', value: Number(ctx.afiliados).toLocaleString('es-MX'), accent: '#0f766e' },
    ctx.credenciales && {
      label: 'Credenciales entregadas',
      value: `${Number(ctx.credenciales).toLocaleString('es-MX')}${afPct ? ` · ${afPct}` : ''}`,
      accent: '#0f766e',
    },
  ].filter(Boolean);

  return (
    <div className="print-only" style={{ flexShrink: 0, background: '#f8fafc', borderTop: '2px solid #e2e8f0', padding: '7px 16px' }}>
      <div className="print-flex" style={{ gap: 22, marginBottom: 5, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        {items.map((it, i) => (
          <div key={i}>
            <div style={{ fontSize: 7, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.1em', color: '#64748b', lineHeight: 1 }}>{it.label}</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: it.accent ?? '#0f172a', fontVariantNumeric: 'tabular-nums', lineHeight: 1.2, marginTop: 2 }}>{it.value}</div>
          </div>
        ))}
      </div>
      <div className="print-flex" style={{ justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #e2e8f0', paddingTop: 5, marginTop: 3 }}>
        <div style={{ fontSize: 9, color: '#475569' }}>
          {ctx.sp && <span><strong>Coordinador SP:</strong> {ctx.sp}</span>}
          {ctx.sp && ctx.seccional && <span style={{ margin: '0 10px', color: '#cbd5e1' }}>|</span>}
          {ctx.seccional && <span><strong>Seccional RS:</strong> {ctx.seccional}</span>}
        </div>
        <div style={{ fontSize: 8, color: '#94a3b8' }}>
          Documento informativo para operaciones en campo · Sistema de Gestión Electoral
        </div>
      </div>
    </div>
  );
};

// ── Tooltip de hover ──────────────────────────────────────────────────────────
const GenderBar = ({ total, hombres, mujeres, noBinario, sub, isDark }) => {
  if (!total || (!hombres && !mujeres)) return null;
  const pct = (n) => n ? `${((n / total) * 100).toFixed(1)}%` : null;
  const nb = noBinario || 0;
  return (
    <div className="mt-1.5">
      <div className="w-full h-2 rounded-full overflow-hidden flex" style={{ backgroundColor: isDark ? '#374151' : '#e5e7eb' }}>
        {hombres  && <div className="h-full bg-blue-400"   style={{ width: `${(hombres  / total) * 100}%` }} />}
        {mujeres  && <div className="h-full bg-pink-400"   style={{ width: `${(mujeres  / total) * 100}%` }} />}
        {nb > 0   && <div className="h-full bg-violet-400" style={{ width: `${(nb / total) * 100}%` }} />}
      </div>
      <div className="flex flex-wrap gap-x-3 mt-1">
        {hombres  && <span className={`text-xs ${sub}`}>♂ {Number(hombres).toLocaleString()} <span className="opacity-60">({pct(hombres)})</span></span>}
        {mujeres  && <span className={`text-xs ${sub}`}>♀ {Number(mujeres).toLocaleString()} <span className="opacity-60">({pct(mujeres)})</span></span>}
        {nb > 0   && <span className={`text-xs ${sub}`}>⚧ {Number(nb).toLocaleString()} <span className="opacity-60">({pct(nb)})</span></span>}
      </div>
    </div>
  );
};

const HoverTooltip = ({ data, pos, containerRef, isDark, tipo = 'seccion', seccional, sp, sms = [], afil = null, mercado = null, electoral = null }) => {
  if (!data || !containerRef.current) return null;

  const containerW = containerRef.current.offsetWidth;
  const containerH = containerRef.current.offsetHeight;
  const tooltipW   = 300;
  const tooltipH   = tipo === 'fraccion' ? 170 : sms.length > 0 ? (afil ? 440 : 400) : (afil ? 370 : 330);

  const flipX = pos.x + tooltipW + 20 > containerW;
  const flipY = pos.y + tooltipH + 10 > containerH;

  const style = {
    position: 'absolute',
    left:  flipX ? pos.x - tooltipW - 12 : pos.x + 14,
    top:   flipY ? pos.y - tooltipH - 10 : pos.y + 10,
    pointerEvents: 'none',
    zIndex: 50,
    width: tooltipW,
  };

  const bg    = isDark ? 'bg-gray-900 border-gray-700' : 'bg-white border-gray-200';
  const title = isDark ? 'text-white'   : 'text-gray-900';
  const sub   = isDark ? 'text-gray-400' : 'text-gray-500';
  const val   = isDark ? 'text-gray-100' : 'text-gray-800';
  const divider = isDark ? 'border-gray-700' : 'border-gray-100';

  const Row = ({ label, value, accent }) => {
    if (value == null) return null;
    return (
      <div className="flex justify-between items-center gap-2 py-0.5">
        <span className={`text-xs ${sub}`}>{label}</span>
        <span className={`text-xs font-semibold tabular-nums ${accent ? 'text-blue-500' : val}`}>{value}</span>
      </div>
    );
  };

  if (tipo === 'fraccion') {
    const smName = data.sm
      ? [data.sm.nombre, data.sm.a_paterno, data.sm.a_materno].filter(Boolean).join(' ')
      : null;
    const smLat = Number(data.sm?.latitud);
    const smLng = Number(data.sm?.longitud);
    const smHasCoords = data.sm && data.sm.latitud && !isNaN(smLat) && smLat !== 0;
    const statusColor = smHasCoords
      ? (isDark ? 'text-emerald-400' : 'text-emerald-600')
      : data.sm
        ? (isDark ? 'text-blue-400' : 'text-blue-600')
        : (isDark ? 'text-amber-400' : 'text-amber-600');
    const statusLabel = smHasCoords ? '📍 SM ubicada' : data.sm ? '● SM sin ubicación' : '⚠ Sin SM asignada';

    return (
      <div style={style} className={`rounded-xl border shadow-2xl p-3 ${bg}`}>
        <div className={`mb-2 pb-2 border-b ${divider} flex items-start justify-between gap-2`}>
          <p className={`text-sm font-bold ${title}`}>Fracción {data.fraccion}</p>
          <span className={`text-xs font-semibold ${statusColor} flex-shrink-0`}>{statusLabel}</span>
        </div>
        <div className="space-y-0.5">
          <Row label="Sección"     value={data.seccion} />
          <Row label="Promotor SM" value={smName || '—'} />
          {data.sm?.telefono_1 && <Row label="Teléfono" value={data.sm.telefono_1} />}
        </div>
      </div>
    );
  }

  // Datos electorales de la sección
  const listaNominal     = data.lista_nominal;
  const padronTotal      = data.padron ?? data.padron_electoral;
  const nombreDistrito   = data.nombre_distrito_federal;
  const padronH          = data.padron_hombres;
  const padronM          = data.padron_mujeres;
  const padronNB         = data.padron_no_binario;
  const listaNomH        = data.hombres ?? data.total_hombres;
  const listaNomM        = data.mujeres ?? data.total_mujeres;

  return (
    <div style={style} className={`rounded-xl border shadow-2xl p-3 ${bg}`}>

      {/* Encabezado */}
      <div className={`mb-2 pb-2 border-b ${divider}`}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className={`text-sm font-bold leading-tight ${title}`}>Sección {data.seccion}</p>
            <p className={`text-xs ${sub} mt-0.5`}>Sector {data.pologono}</p>
          </div>
          <span className="text-xs bg-blue-100 text-blue-700 rounded-full px-2 py-0.5 font-medium flex-shrink-0 mt-0.5">
            Dto. {data.distrito_federal}
          </span>
        </div>
        {nombreDistrito && (
          <p className={`text-xs ${val} font-medium mt-1`}>{nombreDistrito}</p>
        )}
      </div>

      {/* Lista nominal */}
      <div className="space-y-0.5">
        <Row label="Lista nominal"    value={listaNominal != null ? Number(listaNominal).toLocaleString() : null} accent />
        <Row label="Padrón electoral" value={padronTotal  != null ? Number(padronTotal).toLocaleString()  : null} />
      </div>

      {/* Barra lista nominal (hombres/mujeres) */}
      {(listaNomH || listaNomM) && (
        <div className={`mt-2 pt-2 border-t ${divider}`}>
          <p className={`text-xs font-medium ${sub} mb-1`}>Lista nominal por género</p>
          <GenderBar total={listaNominal} hombres={listaNomH} mujeres={listaNomM} sub={sub} isDark={isDark} />
        </div>
      )}

      {/* Padrón desglosado */}
      {(padronH || padronM) && (
        <div className={`mt-2 pt-2 border-t ${divider}`}>
          <p className={`text-xs font-medium ${sub} mb-1`}>Padrón por género</p>
          <GenderBar total={padronTotal} hombres={padronH} mujeres={padronM} noBinario={padronNB} sub={sub} isDark={isDark} />
        </div>
      )}

      {/* Responsables (solo si disponibles) */}
      {(sp || seccional) && (
        <div className={`mt-2 pt-2 border-t ${divider} space-y-0.5`}>
          {sp       && <Row label="Coordinador SP" value={sp} />}
          {seccional && <Row label="Seccional RS"  value={seccional} />}
        </div>
      )}

      {/* SMs ubicados */}
      <div className={`mt-2 pt-2 border-t ${divider}`}>
        <div className="flex items-center justify-between mb-1">
          <span className={`text-xs font-semibold ${sub}`}>Promotores SM</span>
          <span className={`text-xs font-bold tabular-nums px-1.5 py-0.5 rounded-full ${
            isDark ? 'bg-blue-900/60 text-blue-300' : 'bg-blue-100 text-blue-700'
          }`}>
            {sms.length > 0 ? sms.length : '—'}
          </span>
        </div>
        {sms.length > 0 && (
          <div className="space-y-1 max-h-[96px] overflow-y-auto">
            {sms.map((c, i) => {
              const hasPhoto = Boolean(c.url_foto_perfil);
              const name = [c.nombre, c.a_paterno].filter(Boolean).join(' ');
              return (
                <div key={i} className="flex items-center gap-2">
                  <div className={`w-6 h-6 rounded-full flex-shrink-0 overflow-hidden flex items-center justify-center border ${
                    isDark ? 'border-gray-600 bg-gray-700' : 'border-gray-200 bg-gray-100'
                  }`}>
                    {hasPhoto ? (
                      <img src={c.url_foto_perfil} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                        <circle cx="12" cy="8" r="4" fill={isDark ? '#475569' : '#94a3b8'}/>
                        <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" stroke={isDark ? '#475569' : '#94a3b8'} strokeWidth="2" strokeLinecap="round" fill="none"/>
                      </svg>
                    )}
                  </div>
                  <span className={`text-xs truncate ${val}`}>{name || '—'}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Mercado Solidario */}
      {mercado && (
        <div className={`mt-2 pt-1.5 border-t ${divider}`}>
          <div className="flex items-center justify-between mb-1">
            <span className={`text-xs font-semibold ${sub}`}>Mercado Solidario</span>
            <span className={`text-[10px] tabular-nums font-bold`}
              style={{ color: getSemaforoColor(mercado.deliveryRate).fill }}>
              {mercado.total != null ? `${mercado.total} pzas` : (
                <>{mercado.totalEntregadas ?? '—'} / {mercado.totalPiezas ?? '—'} pzas</>
              )}
              <span className={`font-normal ml-1 ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>
                · {mercado.deliveryRate != null ? `${mercado.deliveryRate.toFixed(0)}%` : '—'}
              </span>
            </span>
          </div>
          {mercado.estatus && (
            <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
              mercado.estatus === 'ENTREGADO'    ? 'bg-emerald-100 text-emerald-700' :
              mercado.estatus === 'PARCIAL'      ? 'bg-orange-100 text-orange-700' :
              mercado.estatus === 'NO_ENTREGADO' ? 'bg-red-100 text-red-700' :
                                                   'bg-amber-100 text-amber-700'
            }`}>{mercado.estatus}</span>
          )}
          <div className={`h-1 rounded-full overflow-hidden mt-1.5 ${isDark ? 'bg-gray-700' : 'bg-gray-100'}`}>
            <div className="h-full rounded-full"
              style={{ width: `${Math.min(mercado.deliveryRate ?? 0, 100)}%`, backgroundColor: getSemaforoColor(mercado.deliveryRate).fill }} />
          </div>
        </div>
      )}

      {/* Afiliación (discreto) */}
      {afil && (
        <div className={`mt-2 pt-1.5 border-t ${divider}`}>
          <div className="flex items-center justify-between mb-1">
            <span className={`text-xs font-semibold ${sub}`}>Afiliación</span>
            <span className={`text-[10px] tabular-nums font-bold ${isDark ? 'text-teal-400' : 'text-teal-600'}`}>
              {afil.credenciales_entregadas}<span className={`font-normal ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>/{afil.afiliados}</span>
              <span className={`ml-1 ${isDark ? 'text-teal-500' : 'text-teal-500'}`}>
                {afil.afiliados ? `${((afil.credenciales_entregadas / afil.afiliados) * 100).toFixed(0)}%` : '—'}
              </span>
            </span>
          </div>
          <div className={`h-1 rounded-full overflow-hidden ${isDark ? 'bg-gray-700' : 'bg-gray-100'}`}>
            <div
              className="h-full bg-teal-500 rounded-full"
              style={{ width: afil.afiliados ? `${Math.min((afil.credenciales_entregadas / afil.afiliados) * 100, 100)}%` : '0%' }}
            />
          </div>
        </div>
      )}

      {/* Datos electorales */}
      {electoral && (
        <div className={`mt-2 pt-2 border-t ${divider}`}>
          <div className="flex items-center justify-between flex-wrap gap-x-2 gap-y-1 mb-1.5">
            <span className={`text-xs font-semibold ${sub}`}>
              {electoral.isDip2024  ? 'Diputación Local 2024 - Interno'
               : electoral.isSenado  ? 'Senaduría 2024'
               : electoral.is2024    ? 'Electoral 2024'
               : electoral.isIEEM    ? 'Electoral 2021 — IEEM'
               : 'Electoral 2021'}
            </span>
            <span
              className="text-xs font-bold px-2 py-0.5 rounded-full text-white max-w-full truncate"
              title={(electoral.isSenado ? PARTY_COLORS_SENADO : electoral.isDip2024 ? PARTY_COLORS_DIP : electoral.is2024 ? PARTY_COLORS_2024 : PARTY_COLORS)[electoral.winner]?.label || electoral.winner}
              style={{ backgroundColor: (electoral.isSenado ? PARTY_COLORS_SENADO : electoral.isDip2024 ? PARTY_COLORS_DIP : electoral.is2024 ? PARTY_COLORS_2024 : PARTY_COLORS)[electoral.winner]?.fill || '#6B7280' }}
            >
              {(electoral.isSenado ? PARTY_COLORS_SENADO : electoral.isDip2024 ? PARTY_COLORS_DIP : electoral.is2024 ? PARTY_COLORS_2024 : PARTY_COLORS)[electoral.winner]?.label || electoral.winner}
            </span>
          </div>

          {/* Comparativa MG vs Fuerza (solo senado) */}
          {electoral.isSenado && electoral.mg_vs_fuerza != null && (
            <div className={`mb-1.5 pb-1.5 border-b ${divider}`}>
              <div className="flex items-center justify-between">
                <span className={`text-[10px] font-semibold ${sub}`}>MG vs Fuerza</span>
                <span className={`text-[11px] font-bold tabular-nums ${
                  electoral.mg_vs_fuerza >= 0
                    ? (isDark ? 'text-red-400' : 'text-red-800')
                    : (isDark ? 'text-blue-400' : 'text-blue-700')
                }`}>
                  {electoral.mg_vs_fuerza >= 0 ? '+' : ''}{Number(electoral.mg_vs_fuerza).toLocaleString()}
                </span>
              </div>
              {electoral.total > 0 && (
                <div className={`h-1.5 mt-1 rounded-full overflow-hidden flex ${isDark ? 'bg-gray-700' : 'bg-gray-100'}`}>
                  <div className="h-full rounded-l-full" style={{ width: `${(electoral.votes.MARIELA / electoral.total) * 100}%`, backgroundColor: PARTY_COLORS_SENADO.MARIELA.fill }} />
                  <div className="h-full rounded-r-full" style={{ width: `${(electoral.votes.FUERZA  / electoral.total) * 100}%`, backgroundColor: PARTY_COLORS_SENADO.FUERZA.fill }} />
                </div>
              )}
              {electoral.casillas != null && (
                <p className={`text-[10px] mt-0.5 ${sub}`}>Casillas: {electoral.casillas}</p>
              )}
            </div>
          )}

          {/* Comparativa Rosi vs Aaron (solo 2024) */}
          {electoral.is2024 && electoral.rosi_vs_aaron != null && (
            <div className={`mb-1.5 pb-1.5 border-b ${divider}`}>
              <div className="flex items-center justify-between">
                <span className={`text-[10px] font-semibold ${sub}`}>Rosa vs Aaron</span>
                <span className={`text-[11px] font-bold tabular-nums ${
                  electoral.rosi_vs_aaron >= 0
                    ? (isDark ? 'text-blue-400' : 'text-blue-700')
                    : (isDark ? 'text-red-400' : 'text-red-700')
                }`}>
                  {electoral.rosi_vs_aaron >= 0 ? '+' : ''}{Number(electoral.rosi_vs_aaron).toLocaleString()}
                </span>
              </div>
              {electoral.total > 0 && (
                <div className={`h-1.5 mt-1 rounded-full overflow-hidden flex ${isDark ? 'bg-gray-700' : 'bg-gray-100'}`}>
                  <div className="h-full bg-blue-600 rounded-l-full" style={{ width: `${(electoral.votes.ROSI / electoral.total) * 100}%` }} />
                  <div className="h-full bg-red-700 rounded-r-full" style={{ width: `${(electoral.votes.AARON / electoral.total) * 100}%` }} />
                </div>
              )}
              {electoral.casillas != null && (
                <p className={`text-[10px] mt-0.5 ${sub}`}>Casillas: {electoral.casillas}</p>
              )}
            </div>
          )}

          <div className="space-y-0.5">
            {Object.entries(electoral.votes)
              .filter(([, v]) => v > 0)
              .sort((a, b) => b[1] - a[1])
              .map(([party, votes]) => {
                const palette = electoral.isSenado ? PARTY_COLORS_SENADO : electoral.isDip2024 ? PARTY_COLORS_DIP : electoral.is2024 ? PARTY_COLORS_2024 : PARTY_COLORS;
                const fillColor = palette[party]?.fill || '#6B7280';
                const label = palette[party]?.label || party;
                return (
                  <div key={party} className="flex items-center gap-1.5">
                    <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: fillColor }} />
                    <span className={`text-xs ${sub} w-24 truncate`} title={label}>{label}</span>
                    <div className={`flex-1 h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-gray-700' : 'bg-gray-100'}`}>
                      <div className="h-full rounded-full" style={{ width: `${(votes / electoral.total) * 100}%`, backgroundColor: fillColor }} />
                    </div>
                    <span className={`text-xs tabular-nums ${isDark ? 'text-gray-300' : 'text-gray-600'} w-10 text-right`}>
                      {Number(votes).toLocaleString()}
                    </span>
                  </div>
                );
              })}
          </div>

          {/* Desglose de coalición MORENA (solo IEEM) */}
          {electoral.isIEEM && (electoral.morena_solo > 0 || electoral.pt_solo > 0 || electoral.naem_solo > 0) && (
            <div className={`mt-1.5 pt-1.5 border-t ${divider}`}>
              <p className={`text-[10px] font-semibold ${sub} mb-0.5`}>Coalición MORENA+PT+NAEM</p>
              <div className="flex gap-2 text-[10px] tabular-nums">
                {electoral.morena_solo > 0 && (
                  <span className={isDark ? 'text-red-400' : 'text-red-700'}>M: {Number(electoral.morena_solo).toLocaleString()}</span>
                )}
                {electoral.pt_solo > 0 && (
                  <span className={isDark ? 'text-red-300' : 'text-red-600'}>PT: {Number(electoral.pt_solo).toLocaleString()}</span>
                )}
                {electoral.naem_solo > 0 && (
                  <span className={isDark ? 'text-orange-300' : 'text-orange-600'}>NAEM: {Number(electoral.naem_solo).toLocaleString()}</span>
                )}
              </div>
            </div>
          )}

          <div className={`mt-1 text-xs tabular-nums ${sub} flex justify-between`}>
            <span>
              {electoral.isSenado && electoral.votos_nulos > 0 && (
                <span>Nulos: {Number(electoral.votos_nulos).toLocaleString()}</span>
              )}
            </span>
            <span>
              Total: {Number(electoral.total).toLocaleString()}
              {electoral.diferencia_pct != null && (
                <span className="ml-2 opacity-70">Dif: {electoral.diferencia_pct}%</span>
              )}
            </span>
          </div>
        </div>
      )}

      <p className={`text-xs mt-2 pt-1.5 border-t ${divider} ${sub}`}>
        Clic para seleccionar sección
      </p>
    </div>
  );
};

// ── Parser de dirección de casilla ───────────────────────────────────────────
const parseCasillaUbicacion = (texto) => {
  if (!texto) return { nombre: '', calle: '', colonia: '', cp: '', referencia: '' };
  const parts = texto.split(', ');
  const toTitle = (s) => s ? s.toLowerCase().replace(/(^|\s)\S/g, l => l.toUpperCase()) : '';

  const nombre = parts[0] || '';

  const cpIdx = parts.findIndex(p => /^C[OÓ]DIGO POSTAL\s+\d{5}/i.test(p));
  const cp = cpIdx >= 0 ? parts[cpIdx].replace(/C[OÓ]DIGO POSTAL\s+/i, '').trim() : '';

  const refIdx = parts.findIndex(p => /^(ENTRE|A UN |FRENTE|JUNTO|DIAGONAL|CONTIGUO)/i.test(p));
  const referencia = refIdx >= 0 ? parts.slice(refIdx).join(', ') : '';

  const calleRaw = parts[1] || '';
  const isStreet = /^(CALLE|AVENIDA|AV\b|BOULEVARD|BLVD|CARRETERA|PRIVADA|CERRADA|CALZADA|CAMINO|CIRCUITO|PASEO|PROLONGACI[OÓ]N|ACCESO|RETORNO)/i.test(calleRaw);

  let calle = '';
  let coloniaStart = 1;

  if (isStreet) {
    const numRaw = (parts[2] || '').trim();
    if (/^SIN N[UÚ]MERO$/i.test(numRaw)) {
      calle = `${calleRaw} S/N`;
      coloniaStart = 3;
    } else if (/^N[UÚ]MERO\s+\S+/i.test(numRaw)) {
      calle = `${calleRaw} #${numRaw.replace(/^N[UÚ]MERO\s+/i, '')}`;
      coloniaStart = 3;
    } else {
      calle = calleRaw;
      coloniaStart = 2;
    }
  }

  const coloniaEnd = cpIdx >= 0 ? cpIdx : (refIdx >= 0 ? refIdx : parts.length);
  const colonia = parts
    .slice(coloniaStart, coloniaEnd)
    .filter(p => !/^(TEC[AÁ]MAC|M[EÉ]XICO|ESTADO DE M[EÉ]XICO)$/i.test(p))
    .join(', ');

  return {
    nombre: toTitle(nombre),
    calle:  toTitle(calle),
    colonia: toTitle(colonia),
    cp,
    referencia: referencia ? toTitle(referencia) : '',
  };
};

// ── Ícono de casilla (reutilizable en botones, leyenda e InfoWindow) ──────────
const BallotSvg = ({ size = 10 }) => (
  <svg width={size} height={size} viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 }}>
    <rect x="1.5" y="6" width="11" height="7" rx="1.2" stroke="currentColor" strokeWidth="1.4"/>
    <rect x="3" y="2" width="8" height="4.5" rx="0.9" stroke="currentColor" strokeWidth="1.3"/>
    <line x1="4.5" y1="4" x2="9.5" y2="4" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round"/>
  </svg>
);

// ── Componente principal ──────────────────────────────────────────────────────
const MapTerritorial = ({
  secciones = [],
  ciudadanos = [],
  fraccionesGeo = [],
  selectedSeccion,
  onSelectSeccion,
  seccionalName = null,
  spName = null,
  focusCoords = null,
  onClearFocus,
  afiliacionBySec = {},
  mercadoBySec = {},
  movilizadoresBySec = {},
  hasMercado = false,
  hasCaminata = false,
  caminataPointId = null,
  onCaminataPointChange = null,
  caminataFocusRequest = 0,
  caminataPlan,
  caminataEditingPoint = null,
  onCaminataEditPosition = null,
  caminataEditBusy = false,
  caminataBottomInsetRatio = 0,
  caminataBottomInsetPx = 0,
  printContext = null,
  editableLocation = null,
  onEditableLocationChange = null,
  locationOnly = false,
  showFraccionesAlways = false,
  electoralModeExternal = null,
  onElectoralModeChange = null,
  readOnly = false,
  initialStyle = 'claro',
  gestureHandling = 'greedy',
  // Capa de colaboradores controlada desde el padre (opcional)
  layerCiudadanos = null,
  // Desplazamiento horizontal del panel de controles (para evitar solapamiento con paneles externos)
  controlsLeftOffset = 0,
}) => {
  const mapRef           = useRef(null);
  const [mapInstance, setMapInstance] = useState(null);
  const containerRef     = useRef(null);
  const zoomTimerRef     = useRef(null);
  const panFixOverlayRef = useRef(null);
  const hoveredRef       = useRef(null);
  const editableLocationRef = useRef(editableLocation);
  const lastHomePanRef = useRef(null);
  useEffect(() => { editableLocationRef.current = editableLocation; }, [editableLocation]);

  const [activeMarker,    setActiveMarker]    = useState(null);
  const [sectorColorMap,  setSectorColorMap]  = useState({});
  const [currentStyle,    setCurrentStyle]    = useState(initialStyle);
  const [hovered,         setHovered]         = useState(null);  // { data, tipo }
  const [tooltipPos,      setTooltipPos]      = useState({ x: 0, y: 0 });
  const [isMobileMap,     setIsMobileMap]     = useState(() => window.innerWidth < 768);
  const [generating,      setGenerating]      = useState(false);
  const [currentZoom,     setCurrentZoom]     = useState(11);
  const [localElectoralMode, setLocalElectoralMode] = useState(null);
  const [electoralData,          setElectoralData]          = useState({});
  const [electoralDataIEEM,      setElectoralDataIEEM]      = useState({});
  const [electoralData2024IEEM,  setElectoralData2024IEEM]  = useState({});
  const [electoralDataSenado,    setElectoralDataSenado]    = useState({});
  const [electoralDataDip2024,   setElectoralDataDip2024]   = useState({});
  const [electoralDataGub2023,   setElectoralDataGub2023]   = useState({});
  const [electoralDataPres2024,  setElectoralDataPres2024]  = useState({});
  // Controlled from parent if onElectoralModeChange is provided, uncontrolled otherwise
  const activeLayerMode = onElectoralModeChange ? electoralModeExternal : localElectoralMode;
  const isCaminata = hasCaminata && !locationOnly && activeLayerMode === CAMINATA_MODE;
  // The walking route uses the territorial polygons, never electoral fallback data.
  const electoralMode = activeLayerMode === CAMINATA_MODE ? null : activeLayerMode;
  const handleSetElectoralMode = (mode) => {
    if (onElectoralModeChange) onElectoralModeChange(mode);
    else setLocalElectoralMode(mode);
  };

  const isDark     = currentStyle === 'oscuro';
  const styleDef   = MAP_STYLE_DEFS[currentStyle];

  const { isLoaded } = useJsApiLoader({ googleMapsApiKey: GOOGLE_API_KEY, libraries: GOOGLE_LIBRARIES });

  // Anillos de las fracciones ya parseados, para detectar en cuál cae un punto y para renderizar
  const fraccionRings = useMemo(
    () => fraccionesGeo
      .map(f => ({ fraccion: f.fraccion, rings: parseWKT(f.geometry) }))
      .filter(f => f.rings.length),
    [fraccionesGeo]
  );

  // Paths de secciones pre-parseados — evita llamar parseWKT en cada render
  const seccionPaths = useMemo(() => {
    const m = new Map();
    secciones.forEach(sec => { m.set(sec.id ?? sec.seccion, parseWKT(sec.geometry)); });
    return m;
  }, [secciones]);

  // Lookup rápido fraccion → rings para renderizado (reutiliza fraccionRings)
  const fraccionPathMap = useMemo(() => {
    const m = new Map();
    fraccionRings.forEach(f => m.set(f.fraccion, f.rings));
    return m;
  }, [fraccionRings]);

  // Referencia de trabajo del formulario: siempre procede del selector, nunca del pin.
  const locationReference = useMemo(() => {
    if (!locationOnly || selectedSeccion == null) return [];
    const matchesSection = row => String(row.seccion) === String(selectedSeccion);
    return [
      ...secciones.filter(matchesSection).map(sec => ({
        key: `section-${sec.seccion}`, isSection: true,
        paths: seccionPaths.get(sec.id ?? sec.seccion) ?? [],
      })),
      ...fraccionesGeo.filter(matchesSection).map(frac => ({
        key: `fraction-${frac.fraccion}`, label: frac.fraccion,
        paths: fraccionPathMap.get(frac.fraccion) ?? [],
      })),
    ].filter(reference => reference.paths.length);
  }, [locationOnly, selectedSeccion, secciones, seccionPaths, fraccionesGeo, fraccionPathMap]);
  // Los formularios reconstruyen sus arrays al escribir; encuadrar solo si cambia la geometría.
  const locationReferenceKey = JSON.stringify(locationReference);
  const locationReferenceRef = useRef(locationReference);
  useEffect(() => { locationReferenceRef.current = locationReference; }, [locationReference]);

  const fitLocationReference = useCallback((map) => {
    const points = locationReferenceRef.current.flatMap(reference => reference.paths.flat());
    if (!map || !getMapRuntime() || !points.length) return false;
    const bounds = new (getMapRuntime().maps.LatLngBounds)();
    points.forEach(point => bounds.extend(point));
    // Mantener visible también el domicilio, aunque esté fuera del territorio asignado.
    if (editableLocationRef.current) {
      bounds.extend(editableLocationRef.current);
      lastHomePanRef.current = editableLocationRef.current;
    }
    map.fitBounds(bounds, 32);
    return true;
  }, []);

  // Si hay alguna fracción con geometría (solo recalcula cuando cambia fraccionRings)
  const hasFracGeom = fraccionRings.length > 0;

  const findFraccionAt = useCallback((lat, lng) => {
    const point = { lat, lng };
    const hit = fraccionRings.find(f => f.rings.some(ring => pointInPolygon(point, ring)));
    return hit ? hit.fraccion : null;
  }, [fraccionRings]);

  // En modo edición de posición el mapa es guía visual; no resaltar fracción por pin
  const assignedFraccion = (!onEditableLocationChange && editableLocation)
    ? findFraccionAt(editableLocation.lat, editableLocation.lng)
    : null;

  // Casillas PJEM (Poder Judicial del Estado de México) — ubicaciones físicas
  // de casillas, una por sección, geolocalizadas a partir de las ligas cortas
  // de Google Maps del archivo fuente "TECAMAC CASILLAS PJEM".
  const [casillasPjem, setCasillasPjem] = useState([]);
  const [showCasillasPjem, setShowCasillasPjem] = useState(false);
  const [activeCasilla, setActiveCasilla] = useState(null);
  const [showCiudadanosLocal, setShowCiudadanos] = useState(true);
  const [ctrlsOpen, setCtrlsOpen] = useState(() => window.innerWidth >= 768);
  // Las fracciones se muestran cuando hay sección seleccionada, o siempre si showFraccionesAlways
  const showFracciones = showFraccionesAlways ? fraccionesGeo.length > 0 : selectedSeccion != null;
  // Colaboradores: controlado desde el padre si se pasa, si no usa estado interno
  const showCiudadanos = layerCiudadanos !== null ? layerCiudadanos : showCiudadanosLocal;

  // Refs para acceder a valores actuales en onLoad sin dependencias
  const seccionesRef      = useRef(secciones);
  const selectedSecRef    = useRef(selectedSeccion);
  useEffect(() => { seccionesRef.current = secciones; }, [secciones]);
  useEffect(() => { selectedSecRef.current = selectedSeccion; }, [selectedSeccion]);
  useEffect(() => {
    const onResize = () => setIsMobileMap(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  useEffect(() => {
    // Fast Refresh can replay effects while keeping the Google map instance.
    if (mapRef.current) {
      panFixOverlayRef.current?.cleanup();
      panFixOverlayRef.current = installPolygonMousePan(mapRef.current);
    }
    return () => {
      panFixOverlayRef.current?.cleanup();
      panFixOverlayRef.current = null;
    };
  }, []);
  useEffect(() => {
    loadMapJson('/tecamac_casillas_pjem.json')
      .then(setCasillasPjem)
      .catch(() => {});
  }, []);

  // Sólo se pintan las casillas de las secciones que el mapa ya trae cargadas
  // (mismo universo que los polígonos visibles), no las 209 completas siempre.
  const casillasVisibles = useMemo(() => {
    if (!showCasillasPjem || !casillasPjem.length || !secciones.length) return [];
    const seccionesCargadas = new Set(secciones.map(s => Number(s.seccion)));
    return casillasPjem.filter(c => seccionesCargadas.has(Number(c.seccion)) && c.lat && c.lng);
  }, [showCasillasPjem, casillasPjem, secciones]);

  const casillaTier = currentZoom >= 16 ? 3 : currentZoom >= 14 ? 2 : currentZoom >= 12 ? 1 : 0;
  const urnaIcon = useMemo(() => {
    if (!getMapRuntime() || !isLoaded) return undefined;
    const [W, H] = CASILLA_SIZES[casillaTier];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 34 44"><ellipse cx="17" cy="41.5" rx="5.5" ry="1.8" fill="rgba(0,0,0,0.20)"/><path d="M17 2C9.8 2 4 7.8 4 15c0 10 13 26.5 13 26.5S30 25 30 15C30 7.8 24.2 2 17 2z" fill="#F59E0B" stroke="#D97706" stroke-width="1.2"/><circle cx="17" cy="14.5" r="10" fill="rgba(255,255,255,0.12)"/><rect x="10" y="10" width="14" height="3.5" rx="1.2" fill="rgba(255,255,255,0.97)"/><rect x="13" y="10.8" width="8" height="1.6" rx="0.7" fill="#92400E"/><polygon points="11,13.5 23,13.5 22,22 12,22" fill="rgba(255,255,255,0.93)"/><line x1="13" y1="17.5" x2="21" y2="17.5" stroke="rgba(146,64,14,0.20)" stroke-width="0.8"/><rect x="12.5" y="22" width="2.5" height="1.5" rx="0.4" fill="rgba(255,255,255,0.85)"/><rect x="19" y="22" width="2.5" height="1.5" rx="0.4" fill="rgba(255,255,255,0.85)"/></svg>`;
    return {
      url: 'data:image/svg+xml;base64,' + btoa(svg),
      scaledSize: new (getMapRuntime().maps.Size)(W, H),
      anchor: new (getMapRuntime().maps.Point)(Math.round(W / 2), H - 1),
    };
  }, [isLoaded, casillaTier]);

  // Dataset electoral interno (Ayuntamiento 2021)
  useEffect(() => {
    loadMapJson('/electoral_2021.json')
      .then(rows => {
        const m = {};
        rows.forEach(row => { m[row.seccion] = row; });
        setElectoralData(m);
      })
      .catch(err => console.error('Error cargando electoral_2021.json', err));
  }, []);

  // Dataset electoral oficial IEEM (Ayuntamiento 2021)
  useEffect(() => {
    loadMapJson('/electoral_2021_ieem.json')
      .then(rows => {
        const m = {};
        rows.forEach(row => { m[row.seccion] = row; });
        setElectoralDataIEEM(m);
      })
      .catch(err => console.error('Error cargando electoral_2021_ieem.json', err));
  }, []);

  // Dataset electoral Ayuntamiento 2024 — cómputo oficial IEEM
  useEffect(() => {
    loadMapJson('/electoral_2024_ieem.json')
      .then(rows => {
        const m = {};
        rows.forEach(row => { m[row.seccion] = row; });
        // Construir sección histórica 4251 agregando sus subsecciones fraccionadas
        const NUM_KEYS = ['rosi','aaron','mc','pt','pvem','votos_nulos','total_validos','total','rosi_vs_aaron','casillas','lista_nominal'];
        const firstSub = m[Object.keys(IEEM_2024_GRUPOS).map(Number).find(s => IEEM_2024_GRUPOS[s] === 4251)];
        const agg4251 = { seccion: 4251, distrito_federal: firstSub?.distrito_federal ?? 5, distrito_local: firstSub?.distrito_local ?? 33 };
        NUM_KEYS.forEach(k => { agg4251[k] = 0; });
        Object.keys(IEEM_2024_GRUPOS).forEach(s => {
          const r = m[Number(s)];
          if (!r) return;
          NUM_KEYS.forEach(k => { agg4251[k] += r[k] || 0; });
        });
        agg4251.ganador = agg4251.rosi >= agg4251.aaron ? 'ROSI' : 'AARON';
        agg4251.diferencia_pct = agg4251.total_validos > 0
          ? Math.abs(((agg4251.rosi - agg4251.aaron) / agg4251.total_validos) * 100).toFixed(2) : 0;
        m[4251] = agg4251;
        setElectoralData2024IEEM(m);
      })
      .catch(err => console.error('Error cargando electoral_2024_ieem.json', err));
  }, []);

  // Dataset electoral Senaduría 2024
  useEffect(() => {
    loadMapJson('/electoral_senado_2024.json')
      .then(rows => {
        const m = {};
        rows.forEach(row => { m[row.seccion] = row; });
        // Construir sección histórica 4251 agregando sus subsecciones fraccionadas
        const SEN_KEYS = ['morena_coalicion','fuerza_x_mexico','mg_vs_fuerza','senado_mc','votos_nulos','casillas','lista_nominal','total_votos'];
        const firstSub = m[Object.keys(IEEM_2024_GRUPOS).map(Number).find(s => IEEM_2024_GRUPOS[s] === 4251)];
        const agg4251s = { seccion: 4251, distrito_federal: firstSub?.distrito_federal ?? 5 };
        SEN_KEYS.forEach(k => { agg4251s[k] = 0; });
        Object.keys(IEEM_2024_GRUPOS).forEach(s => {
          if (IEEM_2024_GRUPOS[s] !== 4251) return;
          const r = m[Number(s)];
          if (!r) return;
          SEN_KEYS.forEach(k => { agg4251s[k] += r[k] || 0; });
        });
        agg4251s.ganador = agg4251s.morena_coalicion >= agg4251s.fuerza_x_mexico ? 'MARIELA' : 'FUERZA';
        agg4251s.diferencia_pct = agg4251s.total_votos > 0
          ? Math.abs(((agg4251s.morena_coalicion - agg4251s.fuerza_x_mexico) / agg4251s.total_votos) * 100).toFixed(2) : 0;
        m[4251] = agg4251s;
        setElectoralDataSenado(m);
      })
      .catch(err => console.error('Error cargando electoral_senado_2024.json', err));
  }, []);

  // Dataset Diputación Local 2024
  useEffect(() => {
    const DIP_KEYS = ['morena', 'pri', 'mc', 'total', 'nulos', 'lista_nominal'];
    loadMapJson('/dip_2024.json')
      .then(rows => {
        const m = {};
        rows.forEach(row => { m[row.seccion] = row; });
        // Synthetic 4251: suma de secciones fraccionadas 6857-6867
        const group4251 = [6857,6858,6859,6860,6861,6862,6863,6864,6865,6866,6867];
        const agg4251 = { seccion: 4251, distrito: m[6857]?.distrito ?? 33 };
        DIP_KEYS.forEach(k => { agg4251[k] = 0; });
        group4251.forEach(s => { if (m[s]) DIP_KEYS.forEach(k => { agg4251[k] += m[s][k] ?? 0; }); });
        agg4251.ganador = agg4251.morena >= agg4251.pri && agg4251.morena >= agg4251.mc ? 'MORENA'
                        : agg4251.pri >= agg4251.mc ? 'PRI' : 'MC';
        m[4251] = agg4251;
        setElectoralDataDip2024(m);
      })
      .catch(err => console.error('Error cargando dip_2024.json', err));
  }, []);

  const getElectoralResult = useCallback((seccion) => {
    const d = electoralData[seccion] ?? electoralData[SECTION_ALIASES[seccion]];
    if (!d) return null;
    const { ganador_partido, morena = 0, pri = 0, pan = 0, pvem = 0, mc = 0, prd = 0, pt = 0, total = 0, diferencia_pct } = d;
    const votes = { MORENA: morena, PRI: pri };
    if (pt   > 0) votes.PT   = pt;
    if (pan  > 0) votes.PAN  = pan;
    if (pvem > 0) votes.PVEM = pvem;
    if (mc   > 0) votes.MC   = mc;
    if (prd  > 0) votes.PRD  = prd;
    return { winner: ganador_partido, votes, total, diferencia_pct };
  }, [electoralData]);

  const getElectoralResultSenado = useCallback((seccion) => {
    const canonical = IEEM_2024_GRUPOS[seccion] ?? seccion;
    const d = electoralDataSenado[canonical] ?? electoralDataSenado[SECTION_ALIASES[seccion]];
    if (!d) return null;
    const { ganador, morena_coalicion = 0, fuerza_x_mexico = 0, senado_mc = 0,
            mg_vs_fuerza = 0, votos_nulos = 0, total_votos = 0, lista_nominal = 0,
            diferencia_pct, casillas } = d;
    const votes = {};
    if (morena_coalicion > 0) votes.MARIELA = morena_coalicion;
    if (fuerza_x_mexico  > 0) votes.FUERZA  = fuerza_x_mexico;
    if (senado_mc        > 0) votes.MC       = senado_mc;
    return { winner: ganador, votes, total: total_votos, diferencia_pct,
             mg_vs_fuerza, votos_nulos, lista_nominal, casillas, isSenado: true };
  }, [electoralDataSenado]);

  const getElectoralResult2024IEEM = useCallback((seccion) => {
    const canonical = IEEM_2024_GRUPOS[seccion] ?? seccion;
    const d = electoralData2024IEEM[canonical] ?? electoralData2024IEEM[SECTION_ALIASES[seccion]];
    if (!d) return null;
    const { ganador, rosi = 0, aaron = 0, mc = 0, pt = 0, pvem = 0,
            total_validos = 0, votos_nulos = 0, total = 0, diferencia_pct, casillas, rosi_vs_aaron } = d;
    const votes = {};
    if (rosi  > 0) votes.ROSI  = rosi;
    if (aaron > 0) votes.AARON = aaron;
    if (mc    > 0) votes.MC    = mc;
    if (pt    > 0) votes.PT    = pt;
    if (pvem  > 0) votes.PVEM  = pvem;
    return { winner: ganador, votes, total: total_validos || total, diferencia_pct,
             casillas, rosi_vs_aaron, votos_nulos, is2024: true, is2024IEEM: true };
  }, [electoralData2024IEEM]);

  const getElectoralResultIEEM = useCallback((seccion) => {
    const canonical = IEEM_2024_GRUPOS[seccion] ?? seccion;
    const d = electoralDataIEEM[canonical] ?? electoralDataIEEM[SECTION_ALIASES[seccion]];
    if (!d) return null;
    const { ganador_partido, morena_coalicion = 0, morena = 0, pt = 0, naem = 0, pri = 0, pan = 0, pvem = 0, mc = 0, prd = 0, total = 0, diferencia_pct } = d;
    // MORENA = total coalición candidatura común (MORENA+PT+NAEM)
    const votes = { MORENA: morena_coalicion, PRI: pri };
    if (pan  > 0) votes.PAN  = pan;
    if (pvem > 0) votes.PVEM = pvem;
    if (mc   > 0) votes.MC   = mc;
    if (prd  > 0) votes.PRD  = prd;
    return { winner: ganador_partido, votes, total, diferencia_pct, morena_solo: morena, pt_solo: pt, naem_solo: naem, isIEEM: true };
  }, [electoralDataIEEM]);

  const getElectoralResultDip2024 = useCallback((seccion) => {
    const canonical = IEEM_2024_GRUPOS[seccion] ?? seccion;
    const d = electoralDataDip2024[canonical] ?? electoralDataDip2024[SECTION_ALIASES[seccion]];
    if (!d || d.distrito !== 33) return null;
    const { ganador, morena = 0, pri = 0, mc = 0, total = 0 } = d;
    const votes = {};
    if (morena > 0) votes.MORENA = morena;
    if (pri    > 0) votes.PRI    = pri;
    if (mc     > 0) votes.MC     = mc;
    return { winner: ganador, votes, total, isDip: true, isDip2024: true };
  }, [electoralDataDip2024]);

  useEffect(() => {
    loadMapJson('/gubernatura_2023_edomex.json')
      .then(rows => {
        const m = {};
        rows.forEach(row => { m[row.seccion] = row; });
        setElectoralDataGub2023(m);
      })
      .catch(err => console.error('Error cargando gubernatura_2023_edomex.json', err));
  }, []);

  // Dataset Presidencia 2024 — cómputos finales INE por sección
  useEffect(() => {
    const PRES_KEYS = ['claudia_morena','xochitl_oposicion','pres_mc','votos_nulos','casillas','lista_nominal','total_votos'];
    loadMapJson('/presidencia_2024.json')
      .then(rows => {
        const m = {};
        rows.forEach(row => { m[row.seccion] = row; });
        // Construir sección histórica 4251 agregando sus subsecciones fraccionadas (6857-6867)
        const firstSub = m[Object.keys(IEEM_2024_GRUPOS).map(Number).find(s => IEEM_2024_GRUPOS[s] === 4251)];
        const agg4251 = { seccion: 4251, distrito_federal: firstSub?.distrito_federal ?? 5 };
        PRES_KEYS.forEach(k => { agg4251[k] = 0; });
        Object.keys(IEEM_2024_GRUPOS).forEach(s => {
          if (IEEM_2024_GRUPOS[s] !== 4251) return;
          const r = m[Number(s)];
          if (!r) return;
          PRES_KEYS.forEach(k => { agg4251[k] += r[k] || 0; });
        });
        agg4251.claudia_vs_xochitl = agg4251.claudia_morena - agg4251.xochitl_oposicion;
        const validos4251 = agg4251.total_votos - agg4251.votos_nulos;
        agg4251.ganador = agg4251.claudia_morena >= agg4251.xochitl_oposicion ? 'CLAUDIA' : 'XOCHITL';
        agg4251.diferencia_pct = validos4251 > 0
          ? Math.abs((agg4251.claudia_vs_xochitl / validos4251) * 100).toFixed(2) : 0;
        m[4251] = agg4251;
        setElectoralDataPres2024(m);
      })
      .catch(err => console.error('Error cargando presidencia_2024.json', err));
  }, []);

  const getElectoralResultGub2023 = useCallback((seccion) => {
    // 2023 usa límites pre-fraccionamiento: SECTION_ALIASES + IEEM_2024_GRUPOS como fallback
    const alias = SECTION_ALIASES[seccion] ?? IEEM_2024_GRUPOS[seccion];
    const d = electoralDataGub2023[seccion] ?? electoralDataGub2023[alias];
    if (!d) return null;
    const { ganador, votos_delfina = 0, votos_oposicion = 0, votos_calculado = 0,
            diferencia = 0, lista_nominal = 0, casillas = 0 } = d;
    const votes = {};
    if (votos_delfina   > 0) votes.DELFINA   = votos_delfina;
    if (votos_oposicion > 0) votes.OPOSICION = votos_oposicion;
    const total       = votos_delfina + votos_oposicion;
    const diferencia_pct = total > 0 ? ((Math.abs(diferencia) / total) * 100).toFixed(1) : '0';
    return { winner: ganador, votes, total: votos_calculado || total,
             diferencia_pct, lista_nominal, casillas, isGub2023: true };
  }, [electoralDataGub2023]);

  const getElectoralResultPres2024 = useCallback((seccion) => {
    const canonical = IEEM_2024_GRUPOS[seccion] ?? seccion;
    const d = electoralDataPres2024[canonical] ?? electoralDataPres2024[SECTION_ALIASES[seccion]];
    if (!d) return null;
    const { ganador, claudia_morena = 0, xochitl_oposicion = 0, pres_mc = 0,
            claudia_vs_xochitl = 0, votos_nulos = 0, total_votos = 0,
            lista_nominal = 0, casillas = 0, diferencia_pct } = d;
    const votes = {};
    if (claudia_morena    > 0) votes.CLAUDIA = claudia_morena;
    if (xochitl_oposicion > 0) votes.XOCHITL = xochitl_oposicion;
    if (pres_mc           > 0) votes.MC       = pres_mc;
    return { winner: ganador, votes, total: total_votos, diferencia_pct,
             claudia_vs_xochitl, votos_nulos, lista_nominal, casillas, isPres2024: true };
  }, [electoralDataPres2024]);

  // Color por sector
  useEffect(() => {
    const map = {};
    const sectors = [...new Set(secciones.map(s => s.pologono))].sort((a, b) => a - b);
    sectors.forEach((s, i) => { map[s] = SECTOR_COLORS[i % SECTOR_COLORS.length]; });
    setSectorColorMap(map);
  }, [secciones]);

  // Auto-fit al cambiar secciones visibles
  useEffect(() => {
    if (!mapRef.current || !secciones.length || !getMapRuntime()) return;
    if (locationOnly || isCaminata) return;
    const bounds = new (getMapRuntime().maps.LatLngBounds)();
    let has = false;
    secciones.forEach(sec => {
      parseWKT(sec.geometry).flat().forEach(p => { bounds.extend(p); has = true; });
    });
    if (has) mapRef.current.fitBounds(bounds, 32);
  }, [secciones, locationOnly, isCaminata]);

  // Centrar en la sección seleccionada (o en todo el sector si es null)
  useEffect(() => {
    setActiveMarker(null);
    hoveredRef.current = null;
    setHovered(null);
    if (locationOnly || isCaminata) return;
    if (!mapRef.current || !getMapRuntime() || !secciones.length) return;
    const bounds = new (getMapRuntime().maps.LatLngBounds)();
    let has = false;
    if (selectedSeccion != null) {
      const sec = secciones.find(s => s.seccion === selectedSeccion);
      if (sec) parseWKT(sec.geometry).flat().forEach(p => { bounds.extend(p); has = true; });
    }
    if (!has) secciones.forEach(s => parseWKT(s.geometry).flat().forEach(p => { bounds.extend(p); has = true; }));
    if (has) mapRef.current.fitBounds(
      bounds,
      selectedSeccion != null ? { top: 80, bottom: 160, left: 60, right: 60 } : 32
    );
  }, [selectedSeccion, locationOnly, isCaminata]);

  useEffect(() => {
    if (locationOnly) fitLocationReference(mapRef.current);
  }, [locationOnly, locationReferenceKey, fitLocationReference]);

  // Scope preciso a la fracción: fitBounds en el polígono, fallback panTo+zoom
  useEffect(() => {
    if (isCaminata) return;
    if (!focusCoords || !mapRef.current || !getMapRuntime()) return;
    const rings = focusCoords.ubt ? (fraccionPathMap.get(focusCoords.ubt) ?? []) : [];
    if (rings.length) {
      const bounds = new (getMapRuntime().maps.LatLngBounds)();
      rings.flat().forEach(p => bounds.extend(p));
      mapRef.current.fitBounds(bounds, { top: 80, bottom: 80, left: 80, right: 80 });
    } else {
      mapRef.current.panTo({ lat: focusCoords.lat, lng: focusCoords.lng });
      mapRef.current.setZoom(17);
    }
  }, [focusCoords, fraccionPathMap, isCaminata]);

  // Pan al marcador editable cuando se coloca o se actualiza (p.ej. escribiendo lat/lng a mano)
  useEffect(() => {
    if (!editableLocation || !mapRef.current || !getMapRuntime()) return;
    if (locationOnly && lastHomePanRef.current?.lat === editableLocation.lat && lastHomePanRef.current?.lng === editableLocation.lng) return;
    lastHomePanRef.current = editableLocation;
    mapRef.current.panTo(editableLocation);
    if (locationOnly && mapRef.current.getZoom() < 16) mapRef.current.setZoom(16);
  }, [locationOnly, editableLocation]);

  const onLoad = useCallback((map) => {
    mapRef.current = map;
    setMapInstance(map);
    setCurrentZoom(map.getZoom());

    panFixOverlayRef.current?.cleanup();
    panFixOverlayRef.current = installPolygonMousePan(map);

    if (locationOnly) {
      if (fitLocationReference(map)) return;
      if (editableLocationRef.current) {
        map.panTo(editableLocationRef.current);
        map.setZoom(16);
        lastHomePanRef.current = editableLocationRef.current;
      }
      return;
    }

    // Fit bounds inmediato al montar (los datos ya pueden estar cargados)
    const allSecs = seccionesRef.current;
    if (!allSecs.length || !getMapRuntime()) return;
    const bounds = new (getMapRuntime().maps.LatLngBounds)();
    let has = false;
    const selSec = selectedSecRef.current;
    const targets = selSec != null ? allSecs.filter(s => s.seccion === selSec) : allSecs;
    (targets.length ? targets : allSecs).forEach(sec => {
      parseWKT(sec.geometry).flat().forEach(p => { bounds.extend(p); has = true; });
    });
    if (has) map.fitBounds(
      bounds,
      selSec != null ? { top: 80, bottom: 160, left: 60, right: 60 } : 32
    );
  }, [locationOnly, fitLocationReference]);

  const onZoomChanged = useCallback(() => {
    if (!mapRef.current) return;
    clearTimeout(zoomTimerRef.current);
    zoomTimerRef.current = setTimeout(() => {
      setCurrentZoom(mapRef.current?.getZoom() ?? 11);
    }, 200);
  }, []);

  // ── Generar PDF con formato ───────────────────────────────────────────────
  const generatePDF = useCallback(async () => {
    if (IS_LEAFLET || !mapRef.current || !window.google) return;
    setGenerating(true);
    try {
      // 1. Fit bounds al contenido actual
      const bounds = new window.google.maps.LatLngBounds();
      let hasBounds = false;
      const hasFracGeo = fraccionRings.length > 0;
      const geoSource  = hasFracGeo ? fraccionesGeo : secciones;
      geoSource.forEach(item => {
        parseWKT(item.geometry ?? '').flat().forEach(p => { bounds.extend(p); hasBounds = true; });
      });
      if (hasBounds) mapRef.current.fitBounds(bounds, { top: 40, right: 40, bottom: 40, left: 40 });

      // 2. Esperar que el mapa termine de mover
      await new Promise(resolve => {
        const listener = window.google.maps.event.addListenerOnce(mapRef.current, 'idle', resolve);
        setTimeout(() => { window.google.maps.event.removeListener(listener); resolve(); }, 3000);
      });
      await new Promise(r => setTimeout(r, 200));

      // 3. Obtener centro y zoom para Google Static Maps API
      const center = mapRef.current.getCenter();
      const zoom   = Math.min(mapRef.current.getZoom(), 15);
      const clat   = center.lat().toFixed(6);
      const clng   = center.lng().toFixed(6);

      const simplify = (pts, maxPts = 16) => {
        if (pts.length <= maxPts) return pts;
        const step = Math.ceil(pts.length / maxPts);
        const out = [];
        for (let i = 0; i < pts.length; i += step) out.push(pts[i]);
        return out;
      };
      const toHex6 = (hex) => hex.replace('#', '').substring(0, 6).padStart(6, '0');

      let pathParams = '';
      let urlLen = 0;
      const URL_LIMIT = 7800;

      if (hasFracGeo) {
        fraccionesGeo.forEach(f => {
          const lat = Number(f.sm?.latitud);
          const located = f.sm && lat && !isNaN(lat) && lat !== 0;
          const fill   = located ? '10B98160' : '94A3B860';
          const stroke = located ? '047857ff' : '64748Bff';
          parseWKT(f.geometry ?? '').forEach(ring => {
            const pts = simplify(ring, 16);
            const ptsStr = pts.map(p => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join('|');
            const param = `&path=color:0x${stroke}|fillcolor:0x${fill}|weight:2|${ptsStr}`;
            if (urlLen + param.length <= URL_LIMIT) { pathParams += param; urlLen += param.length; }
          });
        });
      } else {
        secciones.forEach(sec => {
          const colors = sectorColorMap[sec.pologono] ?? SECTOR_COLORS[0];
          const fill   = `${toHex6(colors.fill)}60`;
          const stroke = `${toHex6(colors.stroke)}ff`;
          parseWKT(sec.geometry ?? '').forEach(ring => {
            const pts = simplify(ring, 16);
            const ptsStr = pts.map(p => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join('|');
            const param = `&path=color:0x${stroke}|fillcolor:0x${fill}|weight:2|${ptsStr}`;
            if (urlLen + param.length <= URL_LIMIT) { pathParams += param; urlLen += param.length; }
          });
        });
      }

      // Área del mapa en A4 landscape ≈ 277×132 mm → solicitar 640×305 @scale=2 (=1280×610 px efectivos)
      const staticUrl =
        `https://maps.googleapis.com/maps/api/staticmap` +
        `?center=${clat},${clng}&zoom=${zoom}&size=640x305&scale=2` +
        `&maptype=roadmap&key=${GOOGLE_API_KEY}${pathParams}`;

      // Descargar imagen como blob (sin restricciones CORS del canvas)
      const resp = await fetch(staticUrl);
      if (!resp.ok) throw new Error(`Static Maps HTTP ${resp.status}`);
      const blob = await resp.blob();
      const mapImgUrl = await new Promise((res, rej) => {
        const reader = new FileReader();
        reader.onload = () => res(reader.result);
        reader.onerror = rej;
        reader.readAsDataURL(blob);
      });

      // 4. Construir PDF con jsPDF
      const { jsPDF } = await import('jspdf');
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const W = 297, M = 10, CW = W - M * 2;

      // ── Header ──────────────────────────────────────────────────────────
      doc.setFillColor(15, 42, 74);
      doc.rect(0, 0, W, 21, 'F');
      doc.setFillColor(245, 158, 11);
      doc.rect(0, 21, W, 2, 'F');

      doc.setFillColor(29, 78, 216);
      doc.roundedRect(M, 5, 13, 11, 1.5, 1.5, 'F');
      doc.setFontSize(6.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(255, 255, 255);
      doc.text('MG', M + 6.5, 12, { align: 'center' });

      doc.setFontSize(13);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(255, 255, 255);
      doc.text('TABLERO TERRITORIAL', M + 17, 10.5);

      if (printContext?.breadcrumb) {
        doc.setFontSize(7);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(148, 180, 230);
        doc.text(printContext.breadcrumb, M + 17, 17);
      }

      const fecha = new Date().toLocaleDateString('es-MX', { day: '2-digit', month: 'long', year: 'numeric' });
      doc.setFontSize(7);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(148, 180, 230);
      doc.text(fecha, W - M, 9, { align: 'right' });

      if (printContext?.levelValue) {
        doc.setFontSize(10);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(253, 224, 120);
        doc.text(printContext.levelValue, W - M, 18, { align: 'right' });
      }

      // ── Imagen del mapa ──────────────────────────────────────────────────
      const mapY = 25, mapH = 132;
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.3);
      doc.rect(M, mapY, CW, mapH);
      doc.addImage(mapImgUrl, 'JPEG', M, mapY, CW, mapH);

      // ── Barra de estadísticas ────────────────────────────────────────────
      const statsY = mapY + mapH + 3;
      doc.setFillColor(248, 250, 252);
      doc.rect(0, statsY, W, 30, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.line(0, statsY, W, statsY);

      const afPct = printContext?.afiliados && printContext?.credenciales
        ? ` (${((printContext.credenciales / printContext.afiliados) * 100).toFixed(0)}%)`
        : '';

      const items = [
        printContext?.listaNominal && { label: 'Lista Nominal', value: Number(printContext.listaNominal).toLocaleString('es-MX'), rgb: [29, 78, 216] },
        { label: 'Secciones', value: String(printContext?.secciones ?? '—'), rgb: [30, 64, 175] },
        printContext?.ubicados    && { label: 'Ubicados', value: String(printContext.ubicados), rgb: [5, 150, 105] },
        printContext?.promotores  && { label: 'Promotores SM', value: String(printContext.promotores), rgb: [37, 99, 235] },
        printContext?.fracciones  && { label: 'Fracciones', value: String(printContext.fracciones), rgb: [79, 70, 229] },
        printContext?.afiliados   && { label: 'Afiliados', value: Number(printContext.afiliados).toLocaleString('es-MX'), rgb: [15, 118, 110] },
        printContext?.credenciales && { label: 'Credenciales', value: `${Number(printContext.credenciales).toLocaleString('es-MX')}${afPct}`, rgb: [15, 118, 110] },
      ].filter(Boolean);

      const colW = CW / items.length;
      items.forEach((item, i) => {
        const x = M + i * colW + colW / 2;
        if (i > 0) {
          doc.setDrawColor(226, 232, 240);
          doc.setLineWidth(0.25);
          doc.line(M + i * colW, statsY + 3, M + i * colW, statsY + 23);
        }
        doc.setFontSize(5.5);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(100, 116, 139);
        doc.text(item.label.toUpperCase(), x, statsY + 6, { align: 'center' });

        doc.setFontSize(12);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...item.rgb);
        doc.text(item.value, x, statsY + 17, { align: 'center' });
      });

      // ── Pie ──────────────────────────────────────────────────────────────
      const footY = statsY + 29;
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.25);
      doc.line(M, footY, W - M, footY);

      doc.setFontSize(7);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      const respParts = [];
      if (printContext?.sp)       respParts.push(`SP: ${printContext.sp}`);
      if (printContext?.seccional) respParts.push(`RS: ${printContext.seccional}`);
      if (respParts.length) doc.text(respParts.join('   ·   '), M, footY + 5);

      doc.setFontSize(6);
      doc.setTextColor(148, 163, 184);
      doc.text('Documento informativo para operaciones en campo · Sistema de Gestión Electoral', W - M, footY + 5, { align: 'right' });

      // ── Guardar ───────────────────────────────────────────────────────────
      const name = (printContext?.levelValue ?? 'municipio').toLowerCase().replace(/[\s/]+/g, '-').replace(/[^a-z0-9-]/g, '');
      doc.save(`tablero-${name}-${new Date().toISOString().split('T')[0]}.pdf`);

    } catch (err) {
      console.error('Error generando PDF:', err);
      alert(`Error al generar el PDF: ${err.message}`);
    } finally {
      setGenerating(false);
    }
  }, [secciones, fraccionesGeo, printContext, sectorColorMap]);

  // Inject print CSS once on mount
  useEffect(() => {
    const el = document.createElement('style');
    el.id = 'map-print-style';
    el.textContent = PRINT_STYLE;
    document.head.appendChild(el);
    return () => document.getElementById('map-print-style')?.remove();
  }, []);

  const handleMapClick = useCallback((e) => {
    const lat = e.latLng.lat();
    const lng = e.latLng.lng();
    if (onEditableLocationChange) {
      onEditableLocationChange(lat, lng);
      return;
    }
    if (!onSelectSeccion) return;
    const point = { lat, lng };
    const clicked = secciones.find(sec => {
      const paths = seccionPaths.get(sec.id ?? sec.seccion) ?? [];
      return paths.some(ring => pointInPolygon(point, ring));
    });
    if (clicked) onSelectSeccion(clicked);
  }, [onEditableLocationChange, findFraccionAt, onSelectSeccion, secciones, seccionPaths]);

  const handleEditableMarkerDragEnd = useCallback((e) => {
    if (!onEditableLocationChange) return;
    const lat = e.latLng.lat();
    const lng = e.latLng.lng();
    onEditableLocationChange(lat, lng);
  }, [onEditableLocationChange]);

  // ── Buscador de calle (Google Places Autocomplete) ──────────────────────
  const autocompleteRef = useRef(null);
  const onAutocompleteLoad = useCallback((ac) => { autocompleteRef.current = ac; }, []);
  const onPlaceChanged = useCallback(() => {
    const place = autocompleteRef.current?.getPlace();
    const loc = place?.geometry?.location;
    if (!loc) return;
    const lat = loc.lat();
    const lng = loc.lng();
    if (mapRef.current) {
      mapRef.current.panTo({ lat, lng });
      mapRef.current.setZoom(18);
    }
    onEditableLocationChange?.(lat, lng);
  }, [onEditableLocationChange]);

  // Seguimiento de mouse sobre el contenedor del mapa
  const handleContainerMouseMove = useCallback((e) => {
    if (!containerRef.current || !hoveredRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    setTooltipPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  }, []);

  const handleMapMouseMove = useCallback((e) => {
    if (isMobileMap || !e.latLng) return;
    const lat = e.latLng.lat();
    const lng = e.latLng.lng();
    const point = { lat, lng };
    // Fracciones tienen prioridad visual (se renderizan encima de secciones)
    if (selectedSeccion != null) {
      const hitFrac = fraccionesGeo
        .filter(f => String(f.seccion) === String(selectedSeccion))
        .find(f => {
          const paths = fraccionPathMap.get(f.fraccion) ?? [];
          return paths.some(ring => pointInPolygon(point, ring));
        });
      if (hitFrac) {
        if (hoveredRef.current?.tipo !== 'fraccion' || hoveredRef.current?.data?.fraccion !== hitFrac.fraccion) {
          const next = { data: hitFrac, tipo: 'fraccion' };
          hoveredRef.current = next;
          setHovered(next);
        }
        return;
      }
    }
    const found = secciones.find(sec => {
      const paths = seccionPaths.get(sec.id ?? sec.seccion) ?? [];
      return paths.some(ring => pointInPolygon(point, ring));
    });
    if (found) {
      const smsInSec = ciudadanos.filter(c =>
        c.puesto?.toUpperCase() === 'SM' && Number(c.seccion) === Number(found.seccion)
      );
      if (hoveredRef.current?.tipo !== 'seccion' || hoveredRef.current?.data?.seccion !== found.seccion) {
        const next = { data: found, tipo: 'seccion', sms: smsInSec };
        hoveredRef.current = next;
        setHovered(next);
      }
    } else if (hoveredRef.current !== null) {
      hoveredRef.current = null;
      setHovered(null);
    }
  }, [isMobileMap, selectedSeccion, fraccionesGeo, fraccionPathMap, secciones, seccionPaths, ciudadanos]);

  const markerIcon = useCallback((puesto) => {
    if (!getMapRuntime()) return undefined;
    return {
      path: getMapRuntime().maps.SymbolPath.CIRCLE,
      scale: 7,
      fillColor: getPuestoColor(puesto),
      fillOpacity: 0.92,
      strokeColor: isDark ? '#1a1a1a' : '#ffffff',
      strokeWeight: 2,
    };
  }, [isDark]);

  if (!isLoaded) return (
    <TerritorialLoading label="Preparando el mapa" detail="Cargando la base cartográfica" />
  );

  const markers = ciudadanos.filter(c =>
    c.latitud && c.longitud && !isNaN(Number(c.latitud)) && !isNaN(Number(c.longitud)) &&
    Number(c.latitud) !== 0 && Number(c.longitud) !== 0 &&
    !(focusCoords &&
      Number(c.latitud) === focusCoords.lat &&
      Number(c.longitud) === focusCoords.lng)
  );

  // Colores por estado de asignación de fracción
  const fracColor = (f) => {
    const lat = Number(f.sm?.latitud);
    const lng = Number(f.sm?.longitud);
    const smHasCoords = f.sm && f.sm.latitud && f.sm.longitud &&
      !isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0;
    if (smHasCoords)  return { fill: '#10B981', stroke: '#059669' }; // SM ubicada
    if (f.sm)         return { fill: '#3B82F6', stroke: '#1D4ED8' }; // SM sin coords
    return              { fill: '#F59E0B', stroke: '#D97706' };       // sin SM
  };

  return (
    <div className={`mp-root territorial-map-reveal flex flex-col h-full ${locationOnly ? 'territorial-location-picker' : ''}`}>
      <PrintHeader ctx={printContext} />

      {locationOnly && (
        <div className="territorial-location-toolbar">
          <div className="territorial-location-search">
            <Autocomplete onLoad={onAutocompleteLoad} onPlaceChanged={onPlaceChanged} options={{ componentRestrictions: { country: 'mx' } }}>
              <input type="text" aria-label="Buscar calle o dirección" placeholder="Calle, colonia o dirección…" />
            </Autocomplete>
          </div>
          <div className="territorial-location-views" aria-label="Vista del domicilio">
            {['claro', 'satelite'].map(style => <button type="button" key={style} aria-pressed={currentStyle === style}
              onClick={() => setCurrentStyle(style)}>{style === 'claro' ? 'Claro' : 'Satélite'}</button>)}
          </div>
        </div>
      )}

      <div className="flex flex-col flex-1 rounded-xl shadow-lg border border-gray-200">

      {/* ── Área del mapa ───────────────────────────────────────────────── */}
      <div
        ref={containerRef}
        className="relative flex-1 min-h-[400px] overflow-hidden"
        style={{ touchAction: 'auto' }}
        onMouseMove={isMobileMap || locationOnly ? undefined : handleContainerMouseMove}
        onMouseLeave={isMobileMap ? undefined : () => { hoveredRef.current = null; setHovered(null); }}
      >
        {/* Panel de control flotante */}
        {!locationOnly && <div
          className="territorial-map-controls territorial-layer-panel no-print absolute top-3 z-10 bg-white/90 backdrop-blur-sm rounded-lg shadow-md p-1 border border-gray-200"
          style={{ maxWidth: 264, left: controlsLeftOffset ? `calc(${typeof controlsLeftOffset === 'number' ? controlsLeftOffset + 'px' : controlsLeftOffset} + 12px)` : 12, transition: 'left 0.3s ease-out' }}
        >

          {/* ── Fila de estilos de mapa + botón ocultar ── siempre visible */}
          <p className={`territorial-layer-heading ${!ctrlsOpen ? 'hidden md:block' : ''}`}>Mapa base</p>
          <div className="territorial-base-grid flex flex-wrap gap-1 items-center">
            {Object.entries(IS_LEAFLET ? LEAFLET_BASEMAPS : MAP_STYLE_DEFS).filter(([key]) => IS_LEAFLET || key !== 'oscuro').map(([key, def]) => (
              <button type="button"
                key={key}
                onClick={() => setCurrentStyle(key)}
                aria-pressed={currentStyle === key}
                title={IS_LEAFLET ? LEAFLET_BASEMAPS[key]?.description : def.label}
                className={`territorial-basemap-choice px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
                  !ctrlsOpen ? 'hidden md:inline-flex' : ''
                } ${
                  currentStyle === key
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                {IS_LEAFLET && <span className={`territorial-basemap-swatch territorial-basemap-swatch-${key}`} aria-hidden="true" />}
                {IS_LEAFLET ? LEAFLET_BASEMAPS[key]?.label || def.label : def.label}
              </button>
            ))}
            {/* Ocultar / Mostrar menú */}
            <button type="button"
              className="territorial-layer-menu px-3 py-2 md:px-2 md:py-1 rounded-md text-xs font-medium transition-all text-gray-400 hover:bg-gray-100 hover:text-gray-600 border border-gray-200"
              onClick={() => setCtrlsOpen(v => !v)}
              aria-expanded={ctrlsOpen}
              title={ctrlsOpen ? 'Ocultar menú' : 'Mostrar menú'}
            >
              {ctrlsOpen ? '✕ Ocultar' : '≡ Menú'}
            </button>
          </div>

          {/* ── Sección colapsable (procesos electorales, casillas, capas internas) */}
          {ctrlsOpen && (
            <>
              {Object.keys(electoralData).length > 0 && (
                <section className="territorial-layer-group" aria-label="Elecciones">
                  <p className="territorial-layer-heading">Elecciones</p>
                  <button type="button"
                    onClick={() => handleSetElectoralMode(electoralMode === 'ayu_2021' ? null : 'ayu_2021')}
                    aria-pressed={electoralMode === 'ayu_2021'}
                    className="hidden"
                    title="Datos internos — Ayuntamiento 2021"
                  >
                    <BallotSvg /> Ayuntamiento 2021 - interno
                  </button>
                  <button type="button"
                    onClick={() => handleSetElectoralMode(electoralMode === 'ayu_2021_ieem' ? null : 'ayu_2021_ieem')}
                    aria-pressed={electoralMode === 'ayu_2021_ieem'}
                    className={`w-full px-2.5 py-2 md:py-1 rounded-md text-xs font-medium transition-all text-left leading-tight ${
                      electoralMode === 'ayu_2021_ieem' ? 'bg-rose-900 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'
                    }`}
                    title="Cómputo oficial IEEM — Ayuntamiento 2021"
                  >
                    <BallotSvg /> Ayuntamiento 2021 - IEEM
                  </button>
                  <button type="button"
                    onClick={() => handleSetElectoralMode(electoralMode === 'gubernatura_2023' ? null : 'gubernatura_2023')}
                    aria-pressed={electoralMode === 'gubernatura_2023'}
                    className={`w-full px-2.5 py-2 md:py-1 rounded-md text-xs font-medium transition-all text-left leading-tight ${
                      electoralMode === 'gubernatura_2023' ? 'bg-rose-900 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'
                    }`}
                    title="Gubernatura Edomex 2023 — Delfina Gómez vs Oposición · IEEM"
                  >
                    <BallotSvg /> Gubernatura 2023 - Delfina Gómez
                  </button>
                  <button type="button"
                    onClick={() => handleSetElectoralMode(electoralMode === 'ayu_2024_ieem' ? null : 'ayu_2024_ieem')}
                    aria-pressed={electoralMode === 'ayu_2024_ieem'}
                    className={`w-full px-2.5 py-2 md:py-1 rounded-md text-xs font-medium transition-all text-left leading-tight ${
                      electoralMode === 'ayu_2024_ieem' ? 'bg-emerald-700 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'
                    }`}
                    title="Ayuntamiento 2024 — Cómputo oficial IEEM"
                  >
                    <BallotSvg /> Ayuntamiento 2024 - IEEM
                  </button>
                  <button type="button"
                    onClick={() => handleSetElectoralMode(electoralMode === 'senado_2024' ? null : 'senado_2024')}
                    aria-pressed={electoralMode === 'senado_2024'}
                    className={`w-full px-2.5 py-2 md:py-1 rounded-md text-xs font-medium transition-all text-left leading-tight ${
                      electoralMode === 'senado_2024' ? 'bg-rose-900 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'
                    }`}
                    title="Senaduría 2024 — Mariela Gutiérrez vs Fuerza x México"
                  >
                    <BallotSvg /> Senaduría 2024 - Mariela Gutiérrez
                  </button>
                  <button type="button"
                    onClick={() => handleSetElectoralMode(electoralMode === 'dip_2024' ? null : 'dip_2024')}
                    aria-pressed={electoralMode === 'dip_2024'}
                    className={`w-full px-2.5 py-2 md:py-1 rounded-md text-xs font-medium transition-all text-left leading-tight ${
                      electoralMode === 'dip_2024' ? 'bg-slate-700 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'
                    }`}
                    title="Diputación Local 2024 — datos internos"
                  >
                    <BallotSvg /> Diputación Local 2024 - Interno
                  </button>
                  <button type="button"
                    onClick={() => handleSetElectoralMode(electoralMode === 'pres_2024' ? null : 'pres_2024')}
                    aria-pressed={electoralMode === 'pres_2024'}
                    className={`w-full px-2.5 py-2 md:py-1 rounded-md text-xs font-medium transition-all text-left leading-tight ${
                      electoralMode === 'pres_2024' ? 'bg-rose-900 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'
                    }`}
                    title="Presidencia 2024 — Claudia Sheinbaum vs Xóchitl Gálvez · Cómputos INE"
                  >
                    <BallotSvg /> Presidencia 2024 - Claudia
                  </button>
                </section>
              )}

              <section className="territorial-layer-group" aria-label="Actividad territorial">
              <p className="territorial-layer-heading">Actividad territorial</p>
              {/* ── Capa de actividades ─────────────────────────── */}
              {Object.keys(afiliacionBySec).length > 0 && (
                <>
                  <div className="w-full h-px bg-gray-200 my-0.5" />
                  <button type="button"
                    onClick={() => handleSetElectoralMode(electoralMode === 'semaforo_cred' ? null : 'semaforo_cred')}
                    aria-pressed={electoralMode === 'semaforo_cred'}
                    className={`w-full px-2.5 py-2 md:py-1 rounded-md text-xs font-medium transition-all text-left leading-tight flex items-center gap-1 ${
                      electoralMode === 'semaforo_cred' ? 'text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'
                    }`}
                    style={electoralMode === 'semaforo_cred' ? { background: 'linear-gradient(90deg,#DC2626 0%,#CA8A04 50%,#16A34A 100%)' } : {}}
                    title="Entrega de credenciales — avance de comprobación por sección"
                  >
                    <span style={{ fontSize: 10 }}>▣</span> Entrega de credenciales
                  </button>
                </>
              )}

              {/* ── Capa Mercado Solidario ──────────────────────── */}
              {hasMercado && (
                <>
                  <div className="w-full h-px bg-gray-200 my-0.5" />
                  <button type="button"
                    onClick={() => handleSetElectoralMode(electoralMode === 'semaforo_mercado' ? null : 'semaforo_mercado')}
                    aria-pressed={electoralMode === 'semaforo_mercado'}
                    className={`w-full px-2.5 py-2 md:py-1 rounded-md text-xs font-medium transition-all text-left leading-tight flex items-center gap-1 ${
                      electoralMode === 'semaforo_mercado' ? 'text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'
                    }`}
                    style={electoralMode === 'semaforo_mercado' ? { background: 'linear-gradient(90deg,#DC2626 0%,#CA8A04 50%,#16A34A 100%)' } : {}}
                    title="Mercado Solidario — cobertura de entrega por sección"
                  >
                    <span style={{ fontSize: 10 }}>▣</span> Mercado Solidario
                  </button>
                </>
              )}

              {/* ── Capa Desdoble Movilizadores ──────────────────── */}
              <>
                <div className="w-full h-px bg-gray-200 my-0.5" />
                <button type="button"
                  onClick={() => handleSetElectoralMode(electoralMode === 'semaforo_mov' ? null : 'semaforo_mov')}
                    aria-pressed={electoralMode === 'semaforo_mov'}
                  className={`w-full px-2.5 py-2 md:py-1 rounded-md text-xs font-medium transition-all text-left leading-tight flex items-center gap-1 ${
                    electoralMode === 'semaforo_mov' ? 'text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'
                  }`}
                  style={electoralMode === 'semaforo_mov' ? { background: 'linear-gradient(90deg,#DC2626 0%,#CA8A04 50%,#16A34A 100%)' } : {}}
                  title={`Desdoble Movilizadores — meta ${MGS_META} movilizadores por fracción`}
                >
                  <span style={{ fontSize: 10 }}>▣</span> Desdoble Movilizadores
                </button>
              </>

              {hasCaminata && (
                <button type="button"
                  onClick={() => handleSetElectoralMode(isCaminata ? null : CAMINATA_MODE)}
                  aria-pressed={isCaminata}
                  className={`w-full px-2.5 py-2 md:py-1 rounded-md text-xs font-medium transition-colors text-left leading-tight flex items-center gap-1 ${
                    isCaminata ? 'bg-rose-900 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="6" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="M6 8v5a3 3 0 0 0 3 3h6M18 16V8a3 3 0 0 0-3-3h-2"/></svg>
                  Caminata de regeneración
                </button>
              )}

              </section>
              <section className="territorial-layer-group" aria-label="Ubicaciones">
              <p className="territorial-layer-heading">Ubicaciones</p>
              {casillasPjem.length > 0 && (
                <>
                  <div className="w-full h-px bg-gray-200 my-0.5" />
                  <button type="button"
                    onClick={() => setShowCasillasPjem(v => !v)}
                    aria-pressed={showCasillasPjem}
                    className={`w-full px-2.5 py-2 md:py-1 rounded-md text-xs font-medium transition-all text-left leading-tight ${
                      showCasillasPjem ? 'bg-amber-700 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'
                    }`}
                    title="Ubicaciones físicas de casillas — PJEM"
                  >
                    <BallotSvg /> Casillas PJEM
                  </button>
                </>
              )}

              {/* Capa de colaboradores */}
              <>
                <div className="w-full h-px bg-gray-200 my-0.5" />
                <button type="button"
                  onClick={() => setShowCiudadanos(v => !v)}
                  aria-pressed={showCiudadanos}
                  className={`w-full px-2.5 py-2 md:py-1 rounded-md text-xs font-medium transition-all text-left leading-tight ${
                    showCiudadanos ? 'bg-teal-600 text-white shadow-sm' : 'text-gray-600 hover:bg-gray-100'
                  }`}
                  title="Mostrar u ocultar marcadores de colaboradores"
                >
                  ● Colaboradores
                </button>
              </>
              </section>
            </>
          )}
        </div>}

        {/* Botones de exportación (solo cuando no hay modo editable y no es visor readOnly) */}
        {!IS_LEAFLET && !onEditableLocationChange && !readOnly && (
          <div className="territorial-export-tools no-print absolute top-3 right-3 z-10 flex items-center gap-1.5">
            <button type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-2.5 py-1.5 bg-white/90 backdrop-blur-sm rounded-lg shadow-md border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 hover:border-gray-300 transition-all"
              title="Imprimir lo que se ve en pantalla"
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                <path d="M4 6V2h8v4M4 12H2a1 1 0 01-1-1V6.5a1 1 0 011-1h12a1 1 0 011 1V11a1 1 0 01-1 1h-2M4 9h8v5H4V9z" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              Imprimir
            </button>
            <button type="button"
              onClick={generatePDF}
              disabled={generating}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg shadow-md border text-xs font-semibold transition-all ${
                generating
                  ? 'bg-blue-50 border-blue-200 text-blue-400 cursor-wait'
                  : 'bg-blue-600 border-blue-700 text-white hover:bg-blue-700 shadow-blue-200'
              }`}
              title="Generar PDF centrado en el área seleccionada"
            >
              {generating ? (
                <>
                  <svg className="animate-spin" width="12" height="12" viewBox="0 0 16 16" fill="none">
                    <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="2" strokeDasharray="20 10" />
                  </svg>
                  Generando…
                </>
              ) : (
                <>
                  <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                    <path d="M3 12l5-5 5 5M8 7V2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M1 14h14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
                  </svg>
                  Generar PDF
                </>
              )}
            </button>
          </div>
        )}

        {onEditableLocationChange && !locationOnly && (
          <div className={`absolute top-3 right-3 z-10 rounded-lg shadow-md px-3 py-1.5 text-xs font-medium border ${
            isDark ? 'bg-gray-900/90 text-gray-200 border-gray-700' : 'bg-white/90 text-gray-700 border-gray-200'
          }`}>
            {editableLocation ? '✥ Arrastra el marcador para ajustar la ubicación' : '📍 Haz clic en el mapa para marcar la ubicación'}
          </div>
        )}

        {onEditableLocationChange && isLoaded && !locationOnly && (
          <div className="absolute top-14 left-1/2 -translate-x-1/2 z-10 w-[85%] max-w-xs">
            <Autocomplete
              onLoad={onAutocompleteLoad}
              onPlaceChanged={onPlaceChanged}
              options={{ componentRestrictions: { country: 'mx' } }}
            >
              <input
                type="text"
                placeholder="🔎 Buscar calle o dirección..."
                className={`w-full px-3 py-1.5 rounded-lg shadow-md border text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 ${
                  isDark ? 'bg-gray-900/90 text-gray-100 border-gray-700 placeholder-gray-500' : 'bg-white/95 text-gray-700 border-gray-200'
                }`}
              />
            </Autocomplete>
          </div>
        )}

        <GoogleMap
          baseStyle={currentStyle}
          mapContainerStyle={{ width: '100%', height: '100%', touchAction: gestureHandling === 'cooperative' ? 'auto' : 'none' }}
          center={DEFAULT_CENTER}
          zoom={11}
          onLoad={onLoad}
          onZoomChanged={onZoomChanged}
          onClick={isCaminata ? undefined : handleMapClick}
          onMouseMove={isMobileMap || locationOnly || isCaminata ? undefined : handleMapMouseMove}
          options={{
            mapTypeId: styleDef.mapTypeId,
            styles: styleDef.styles,
            mapTypeControl: false,
            streetViewControl: false,
            fullscreenControl: false,
            zoomControl: true,
            zoomControlOptions: { position: getMapRuntime().maps.ControlPosition.RIGHT_CENTER },
            scaleControl: true,
            rotateControl: false,
            clickableIcons: false,
            gestureHandling,
            tilt: 0,
            minZoom: 9,
            maxZoom: 19,
          }}
        >
          {isCaminata && mapInstance && (
            <CaminataRegeneracionLayer map={mapInstance} selectedPointId={caminataPointId}
              onSelectPoint={onCaminataPointChange} focusRequest={caminataFocusRequest}
              plan={caminataPlan} bottomInsetRatio={caminataBottomInsetRatio} bottomInsetPx={caminataBottomInsetPx}
              editingPoint={caminataEditingPoint} onEditPosition={onCaminataEditPosition} editBusy={caminataEditBusy} />
          )}
          {locationOnly && locationReference.map(reference => (
            <React.Fragment key={reference.key}>
              {reference.paths.map((ring, index) => (
                <Polygon
                  key={`${reference.key}-${index}`}
                  paths={ring}
                  options={{
                    fillColor: '#7B1528',
                    fillOpacity: reference.isSection ? 0.02 : 0.06,
                    strokeColor: currentStyle === 'satelite' ? '#FFF4CE' : '#7B1528',
                    strokeWeight: reference.isSection ? 3 : 1.5,
                    strokeOpacity: 0.9,
                    zIndex: reference.isSection ? 20 : 12,
                    clickable: false,
                  }}
                />
              ))}
              {reference.label && (
                <OverlayView position={getCenter(reference.paths)} mapPaneName="floatPane">
                  <span className="territorial-location-fraction-label">{reference.label}</span>
                </OverlayView>
              )}
            </React.Fragment>
          ))}
          {!locationOnly && <>
          {/* ── Polígonos de secciones ──────────────────────────────── */}
          {(() => {
            const isSemaforo        = electoralMode === 'semaforo_cred';
            const isSemaforoMercado = electoralMode === 'semaforo_mercado';
            const isSemaforoMov     = electoralMode === 'semaforo_mov';

            return secciones.map((sec, idx) => {
              const paths      = seccionPaths.get(sec.id ?? sec.seccion) ?? [];
              if (!paths.length) return null;
              const elResult   = electoralMode === 'ayu_2021'
                ? getElectoralResult(sec.seccion)
                : electoralMode === 'ayu_2021_ieem'
                  ? getElectoralResultIEEM(sec.seccion)
                  : electoralMode === 'ayu_2024_ieem'
                    ? getElectoralResult2024IEEM(sec.seccion)
                    : electoralMode === 'senado_2024'
                      ? getElectoralResultSenado(sec.seccion)
                      : electoralMode === 'dip_2024'
                        ? getElectoralResultDip2024(sec.seccion)
                        : electoralMode === 'gubernatura_2023'
                          ? getElectoralResultGub2023(sec.seccion)
                          : electoralMode === 'pres_2024'
                            ? getElectoralResultPres2024(sec.seccion)
                            : null;
              const colorPalette = electoralMode === 'ayu_2024_ieem' ? PARTY_COLORS_2024
                                 : electoralMode === 'senado_2024'    ? PARTY_COLORS_SENADO
                                 : electoralMode === 'dip_2024'       ? PARTY_COLORS_DIP
                                 : electoralMode === 'gubernatura_2023' ? PARTY_COLORS_GUB2023
                                 : electoralMode === 'pres_2024'       ? PARTY_COLORS_PRES2024
                                 : PARTY_COLORS;
              const color      = isSemaforo
                ? (() => {
                    const af = afiliacionBySec[sec.seccion];
                    const pct = af && af.impresiones > 0
                      ? (af.comprobadas / af.impresiones) * 100
                      : af ? 0 : null;
                    return getSemaforoColor(pct);
                  })()
                : isSemaforoMercado
                  ? (() => {
                      const ms = mercadoBySec[sec.seccion];
                      return getSemaforoColor(ms ? ms.deliveryRate : null);
                    })()
                : isSemaforoMov
                  ? (() => {
                      const mv = movilizadoresBySec[sec.seccion];
                      return getSemaforoColor(mv ? mv.pct : null);
                    })()
                : elResult
                  ? (colorPalette[elResult.winner] || { fill: '#6B7280', stroke: '#374151' })
                  : electoralMode === 'dip_2024'
                    ? { fill: '#E2E8F0', stroke: '#334155' }
                    : (sectorColorMap[sec.pologono] || SECTOR_COLORS[0]);
              const isDipNeutral = electoralMode === 'dip_2024' && !elResult;
              const isSelected = selectedSeccion != null && selectedSeccion === sec.seccion;
              const isBg       = isSelected && hasFracGeom;
              const isHovered  = hovered?.tipo === 'seccion' && hovered?.data?.seccion === sec.seccion;
              const _aliasTarget = SECTION_ALIASES[sec.seccion];
              const isAliased  = (isSemaforo || isSemaforoMercado || isSemaforoMov) ? false
                : electoralMode === 'ayu_2021'
                  ? (electoralData[sec.seccion] === undefined && _aliasTarget !== undefined)
                  : electoralMode === 'ayu_2021_ieem'
                    ? (IEEM_2024_GRUPOS[sec.seccion] !== undefined
                       || (electoralDataIEEM[sec.seccion] === undefined && _aliasTarget !== undefined
                           && electoralDataIEEM[_aliasTarget] !== undefined))
                    : electoralMode === 'ayu_2024_ieem'
                      ? (IEEM_2024_GRUPOS[sec.seccion] !== undefined
                         || (electoralData2024IEEM[sec.seccion] === undefined && _aliasTarget !== undefined
                             && electoralData2024IEEM[_aliasTarget] !== undefined))
                      : electoralMode === 'senado_2024'
                        ? (IEEM_2024_GRUPOS[sec.seccion] !== undefined
                           || (electoralDataSenado[sec.seccion] === undefined && _aliasTarget !== undefined
                               && electoralDataSenado[_aliasTarget] !== undefined))
                        : electoralMode === 'dip_2024'
                          ? (IEEM_2024_GRUPOS[sec.seccion] !== undefined
                             || (electoralDataDip2024[sec.seccion] === undefined && _aliasTarget !== undefined
                                 && electoralDataDip2024[_aliasTarget] !== undefined))
                          : electoralMode === 'gubernatura_2023'
                            ? (IEEM_2024_GRUPOS[sec.seccion] !== undefined
                               || (electoralDataGub2023[sec.seccion] === undefined && _aliasTarget !== undefined
                                   && electoralDataGub2023[_aliasTarget] !== undefined))
                            : electoralMode === 'pres_2024'
                              ? (IEEM_2024_GRUPOS[sec.seccion] !== undefined
                                 || (electoralDataPres2024[sec.seccion] === undefined && _aliasTarget !== undefined
                                     && electoralDataPres2024[_aliasTarget] !== undefined))
                              : false;

              // Secciones agrupadas muestran borde normal en capas IEEM y resultados 2024+.
              const showFadedBorder = isAliased && electoralMode !== 'ayu_2021_ieem' && electoralMode !== 'ayu_2024_ieem' && electoralMode !== 'senado_2024' && electoralMode !== 'dip_2024' && electoralMode !== 'gubernatura_2023' && electoralMode !== 'pres_2024';

              return (
                <React.Fragment key={sec.id ?? idx}>
                  {paths.map((ring, ri) => (
                    <Polygon
                      key={`sec-${sec.id}-${ri}`}
                      paths={ring}
                      options={{
                        fillColor:    isSelected && !electoralMode ? '#FBBF24' : color.fill,
                        strokeColor:  isSelected ? '#7B1528' : isHovered ? '#1e1e1e' : showFadedBorder ? color.fill : color.stroke,
                        fillOpacity:  isCaminata ? 0.08 : isBg ? 0.05 : isDipNeutral ? 0.12 : isSelected ? 0.75 : isHovered ? 0.65 : electoralMode ? 0.60 : isDark ? 0.50 : 0.38,
                        strokeWeight: isBg ? 3 : isSelected ? 4 : isHovered ? 2.5 : isDipNeutral ? 0.8 : showFadedBorder ? 1 : 1.5,
                        strokeOpacity: showFadedBorder ? 0.15 : isDipNeutral ? 0.35 : 0.85,
                        zIndex:       isBg ? 1 : isSelected ? 20 : isHovered ? 10 : isDipNeutral ? 1 : showFadedBorder ? 5 : 2,
                        clickable:    false,
                      }}
                    />
                  ))}
                </React.Fragment>
              );
            });
          })()}

          {/* ── Etiquetas de sección (zoom-aware) ──────────────────── */}
          {currentZoom >= 12 && secciones.map((sec, idx) => {
            const paths = seccionPaths.get(sec.id ?? sec.seccion) ?? [];
            if (!paths.length) return null;
            const center = getCenter(paths);
            const isSelected = selectedSeccion != null && selectedSeccion === sec.seccion;
            const _at = SECTION_ALIASES[sec.seccion];
            const isAliased  = (electoralMode === 'semaforo_cred' || electoralMode === 'semaforo_mercado' || electoralMode === 'semaforo_mov') ? false
              : electoralMode === 'ayu_2021'
                ? (electoralData[sec.seccion] === undefined && _at !== undefined)
                : electoralMode === 'ayu_2021_ieem'
                  ? (IEEM_2024_GRUPOS[sec.seccion] !== undefined
                     || (electoralDataIEEM[sec.seccion] === undefined && _at !== undefined && electoralDataIEEM[_at] !== undefined))
                  : electoralMode === 'ayu_2024_ieem'
                    ? (IEEM_2024_GRUPOS[sec.seccion] !== undefined
                       || (electoralData2024IEEM[sec.seccion] === undefined && _at !== undefined && electoralData2024IEEM[_at] !== undefined))
                    : electoralMode === 'senado_2024'
                      ? (IEEM_2024_GRUPOS[sec.seccion] !== undefined
                         || (electoralDataSenado[sec.seccion] === undefined && _at !== undefined && electoralDataSenado[_at] !== undefined))
                      : electoralMode === 'dip_2024'
                        ? (IEEM_2024_GRUPOS[sec.seccion] !== undefined
                           || (electoralDataDip2024[sec.seccion] === undefined && _at !== undefined && electoralDataDip2024[_at] !== undefined))
                        : electoralMode === 'gubernatura_2023'
                          ? (IEEM_2024_GRUPOS[sec.seccion] !== undefined
                             || (electoralDataGub2023[sec.seccion] === undefined && _at !== undefined
                                 && electoralDataGub2023[_at] !== undefined))
                          : false;
            // Suppressed: group label handles aliased sections
            if (isAliased && electoralMode) return null;
            // Sector 8 has too many sections — labels overlap; rely on hover + dashboard list
            if (sec.pologono === 8 && !isSelected) return null;
            // Below zoom 14 only render the selected section label to avoid overlap
            if (currentZoom < 14 && !isSelected) return null;
            const fontSize = Math.max(10, Math.min(14, currentZoom));
            return (
              <OverlayView
                key={`lbl-sec-${sec.id ?? idx}`}
                position={center}
                mapPaneName="floatPane"
              >
                <div style={{ position: 'absolute', transform: 'translate(-50%,-50%)', pointerEvents: 'none', userSelect: 'none' }}>
                  {isSelected ? (
                    // Selected: institutional label, separate from thematic fill colors
                    <span style={{
                      display: 'inline-block',
                      fontSize,
                      fontWeight: 800,
                      fontFamily: 'system-ui,-apple-system,sans-serif',
                      lineHeight: 1,
                      whiteSpace: 'nowrap',
                      letterSpacing: '0.02em',
                      padding: '3px 9px',
                      borderRadius: 7,
                      color: '#fff',
                      background: '#7B1528',
                      border: '1.5px solid #fff',
                      boxShadow: '0 2px 8px #30272a28',
                    }}>
                      Sección {sec.seccion}
                    </span>
                  ) : (
                    // Normal/compact: crisp pill — minimal at low zoom, full at high zoom
                    <span style={{
                      display: 'inline-block',
                      fontSize,
                      fontWeight: 700,
                      fontFamily: 'system-ui,-apple-system,sans-serif',
                      lineHeight: 1,
                      whiteSpace: 'nowrap',
                      letterSpacing: '0.01em',
                      padding: '2.5px 7px',
                      borderRadius: 6,
                      color: isDark ? '#f1f5f9' : '#1e293b',
                      background: isDark ? 'rgba(2,6,23,0.88)' : 'rgba(255,255,255,0.95)',
                      border: isDark ? '1px solid rgba(255,255,255,0.13)' : '1px solid rgba(15,23,42,0.16)',
                      boxShadow: isDark
                        ? '0 1px 5px rgba(0,0,0,0.42), 0 0 0 1px rgba(255,255,255,0.04)'
                        : '0 1px 5px rgba(0,0,0,0.16), 0 0 0 1px rgba(0,0,0,0.04)',
                    }}>
                      {sec.seccion}
                    </span>
                  )}
                </div>
              </OverlayView>
            );
          })}

          {/* ── Etiquetas de sector (municipio y distrito) ──────────── */}
          {(() => {
            const uniqueSectors = [...new Set(secciones.map(s => s.pologono))].filter(Boolean);
            if (uniqueSectors.length <= 1) return null;
            return uniqueSectors.map(sector => {
              const secsInSector = secciones.filter(s => s.pologono === sector);
              const centroids = secsInSector
                .map(s => { const p = seccionPaths.get(s.id ?? s.seccion) ?? []; return p.length ? getCenter(p) : null; })
                .filter(Boolean);
              if (!centroids.length) return null;
              const lat = centroids.reduce((s, c) => s + c.lat, 0) / centroids.length;
              const lng = centroids.reduce((s, c) => s + c.lng, 0) / centroids.length;
              const color = sectorColorMap[sector] ?? SECTOR_COLORS[0];
              return (
                <OverlayView
                  key={`lbl-sector-${sector}`}
                  position={{ lat, lng }}
                  mapPaneName="floatPane"
                >
                  <div style={{ position: 'absolute', transform: 'translate(-50%,-50%)', pointerEvents: 'none', userSelect: 'none' }}>
                    <span style={{
                      display: 'inline-block',
                      fontSize: 12,
                      fontWeight: 700,
                      fontFamily: 'system-ui,-apple-system,sans-serif',
                      lineHeight: 1,
                      whiteSpace: 'nowrap',
                      letterSpacing: '0.01em',
                      padding: '2.5px 7px',
                      borderRadius: 6,
                      color: isDark ? '#f1f5f9' : '#1e293b',
                      background: isDark ? 'rgba(2,6,23,0.88)' : 'rgba(255,255,255,0.95)',
                      border: isDark ? '1px solid rgba(255,255,255,0.13)' : '1px solid rgba(15,23,42,0.16)',
                      boxShadow: isDark
                        ? '0 1px 5px rgba(0,0,0,0.42), 0 0 0 1px rgba(255,255,255,0.04)'
                        : '0 1px 5px rgba(0,0,0,0.16), 0 0 0 1px rgba(0,0,0,0.04)',
                    }}>
                      Sector {sector}
                    </span>
                  </div>
                </OverlayView>
              );
            });
          })()}

          {/* ── Etiquetas de grupo (secciones históricas aliased) ───── */}
          {electoralMode && currentZoom >= 14 && (() => {
            // Group aliased sections by their alias target and compute a shared centroid
            // Uses IEEM_2024_GRUPOS additionally for modes that require it (gubernatura_2023, etc.)
            const usesIeemGrupos = electoralMode === 'ayu_2021_ieem' || electoralMode === 'ayu_2024_ieem'
              || electoralMode === 'senado_2024' || electoralMode === 'dip_2024'
              || electoralMode === 'gubernatura_2023';
            const groups = {};
            for (const sec of secciones) {
              const alias = SECTION_ALIASES[sec.seccion] ?? (usesIeemGrupos ? IEEM_2024_GRUPOS[sec.seccion] : undefined);
              if (!alias) continue;
              const dataSource = electoralMode === 'ayu_2021_ieem'    ? electoralDataIEEM
                               : electoralMode === 'ayu_2024_ieem'   ? electoralData2024IEEM
                               : electoralMode === 'senado_2024'      ? electoralDataSenado
                               : electoralMode === 'dip_2024'         ? electoralDataDip2024
                               : electoralMode === 'gubernatura_2023' ? electoralDataGub2023
                               : electoralData;
              if (dataSource[sec.seccion] !== undefined) continue; // has own data, not aliased
              if (dataSource[alias] === undefined) continue; // alias target also missing, skip
              const paths = seccionPaths.get(sec.id ?? sec.seccion) ?? [];
              if (!paths.length) continue;
              const c = getCenter(paths);
              if (!groups[alias]) groups[alias] = { lats: [], lngs: [], count: 0 };
              groups[alias].lats.push(c.lat);
              groups[alias].lngs.push(c.lng);
              groups[alias].count++;
            }
            return Object.entries(groups).map(([alias, g]) => {
              const lat = g.lats.reduce((s, v) => s + v, 0) / g.lats.length;
              const lng = g.lngs.reduce((s, v) => s + v, 0) / g.lngs.length;
              return (
                <OverlayView
                  key={`lbl-alias-${alias}`}
                  position={{ lat, lng }}
                  mapPaneName="floatPane"
                >
                  <div style={{ position: 'absolute', transform: 'translate(-50%,-50%)', pointerEvents: 'none', userSelect: 'none' }}>
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3,
                      fontSize: Math.max(8, Math.min(11, currentZoom - 2)),
                      fontWeight: 800,
                      fontFamily: 'system-ui,-apple-system,sans-serif',
                      letterSpacing: '.03em',
                      lineHeight: 1.35,
                      whiteSpace: 'nowrap',
                      padding: '2px 5px',
                      borderRadius: 4,
                      color: isDark ? 'rgba(248,250,252,0.95)' : 'rgba(15,23,42,0.85)',
                      background: isDark ? 'rgba(15,23,42,0.80)' : 'rgba(255,255,255,0.88)',
                      border: isDark ? '1px solid rgba(255,255,255,0.25)' : '1px solid rgba(0,0,0,0.18)',
                      boxShadow: '0 1px 3px rgba(0,0,0,0.18)',
                    }}>
                      <span style={{ opacity: 0.6, fontSize: '0.85em' }}>hist.</span>
                      {alias}
                    </span>
                  </div>
                </OverlayView>
              );
            });
          })()}

          {/* ── Polígonos de fracciones (desde tabla fracciones) ───── */}
          {showFracciones && fraccionesGeo
            .filter(f => !selectedSeccion || String(f.seccion) === String(selectedSeccion))
            .map((f) => {
            const paths = fraccionPathMap.get(f.fraccion) ?? [];
            if (!paths.length) return null;
            const { fill, stroke } = fracColor(f);
            const isFocused  = focusCoords?.ubt === f.fraccion;
            const isHovered  = hovered?.tipo === 'fraccion' && hovered?.data?.fraccion === f.fraccion;
            const isAssigned = editableLocation != null && assignedFraccion === f.fraccion;
            return (
              <React.Fragment key={`frac-${f.fraccion}`}>
                {paths.map((ring, ri) => (
                  <Polygon
                    key={`frac-${f.fraccion}-${ri}`}
                    paths={ring}
                    options={{
                      fillColor:    isAssigned ? '#DC2626' : fill,
                      strokeColor:  isAssigned ? '#7F1D1D' : isFocused ? '#7B1528' : isHovered ? '#111827' : isMobileMap ? '#1a1a1a' : stroke,
                      fillOpacity:  isAssigned ? 0.55 : isFocused ? 0.65 : isHovered ? 0.70 : isMobileMap ? 0.45 : 0.48,
                      strokeWeight: isAssigned ? 4    : isFocused ? 4  : isHovered ? 3    : isMobileMap ? 2.5 : 2.2,
                      strokeOpacity: isAssigned || isFocused || isHovered ? 1 : isMobileMap ? 0.8 : 1,
                      zIndex:       isAssigned ? 35   : isFocused ? 30   : isHovered ? 25   : 12,
                      clickable:    false,
                    }}
                  />
                ))}
              </React.Fragment>
            );
          })}

          {/* ── Etiquetas de fracción ───────────────────────────────── */}
          {showFracciones && fraccionesGeo
            .filter(f => !selectedSeccion || String(f.seccion) === String(selectedSeccion))
            .map((f) => {
            const paths = fraccionPathMap.get(f.fraccion) ?? [];
            if (!paths.length) return null;
            const center  = getCenter(paths);
            const { fill } = fracColor(f);
            const smName  = f.sm
              ? [f.sm.nombre, f.sm.a_paterno].filter(Boolean).join(' ')
              : null;
            return (
              <OverlayView
                key={`lbl-frac-${f.fraccion}`}
                position={center}
                mapPaneName="floatPane"
              >
                <div style={{ position: 'absolute', transform: 'translate(-50%,-50%)', pointerEvents: 'none', userSelect: 'none', textAlign: 'center' }}>
                  <div style={{
                    display: 'inline-flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 1,
                  }}>
                    <span className="territorial-fraccion-label" data-focused={focusCoords?.ubt === f.fraccion} style={{
                      fontSize: 10,
                      fontWeight: 800,
                      fontFamily: 'system-ui,-apple-system,sans-serif',
                      letterSpacing: '.04em',
                      lineHeight: 1.3,
                      whiteSpace: 'nowrap',
                      padding: '1.5px 5px',
                      borderRadius: 4,
                      color: '#fff',
                      background: fill + 'cc',
                      border: '0.5px solid rgba(0,0,0,0.15)',
                    }}>
                      F-{f.fraccion}
                    </span>
                    {smName && (
                      <span style={{
                        fontSize: 8,
                        fontWeight: 600,
                        fontFamily: 'system-ui,-apple-system,sans-serif',
                        whiteSpace: 'nowrap',
                        padding: '1px 4px',
                        borderRadius: 3,
                        color: isDark ? 'rgba(248,250,252,0.8)' : 'rgba(15,23,42,0.65)',
                        background: isDark ? 'rgba(15,23,42,0.65)' : 'rgba(255,255,255,0.78)',
                        border: isDark ? '0.5px solid rgba(255,255,255,0.1)' : '0.5px solid rgba(0,0,0,0.08)',
                        maxWidth: 80,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}>
                        {smName}
                      </span>
                    )}
                  </div>
                </div>
              </OverlayView>
            );
          })}

          {/* ── Marcadores ciudadanos ────────────────────────────────── */}
          {showCiudadanos && markers.map((c) => (
            <Marker
              key={`mk-${c.id}`}
              position={{ lat: Number(c.latitud), lng: Number(c.longitud) }}
              icon={markerIcon(c.puesto)}
              onClick={() => setActiveMarker(activeMarker?.id === c.id ? null : c)}
              zIndex={30}
            />
          ))}

          {/* ── Card de contacto SM ──────────────────────────────────── */}
          {showCiudadanos && activeMarker && (() => {
            const m = activeMarker;
            const hasPhoto = Boolean(m.url_foto_perfil);
            const fullName = [m.nombre, m.a_paterno, m.a_materno].filter(Boolean).join(' ');
            const accent   = getPuestoColor(m.puesto);
            const cardBg   = isDark ? '#1e293b' : '#ffffff';
            const labelClr = isDark ? '#94a3b8' : '#64748b';
            const valueClr = isDark ? '#f1f5f9' : '#0f172a';
            const divClr   = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)';
            const hdrBg    = isDark
              ? 'linear-gradient(135deg,#0f172a 0%,#1e293b 100%)'
              : 'linear-gradient(135deg,#1e3a5f 0%,#1e40af 100%)';
            return (
              <OverlayView
                key={`card-mk-${m.id}`}
                position={{ lat: Number(m.latitud), lng: Number(m.longitud) }}
                mapPaneName="floatPane"
              >
                <div style={{ position: 'absolute', transform: 'translate(-50%, calc(-100% - 12px))', pointerEvents: 'none' }}>
                  <div style={{
                    width: 192,
                    background: cardBg,
                    borderRadius: 14,
                    boxShadow: '0 8px 32px rgba(0,0,0,0.22), 0 2px 8px rgba(0,0,0,0.14)',
                    overflow: 'hidden',
                    fontFamily: 'system-ui,-apple-system,sans-serif',
                    pointerEvents: 'auto',
                  }}>
                    {/* Header — foto de fondo o placeholder azul */}
                    <div style={{ position: 'relative', height: 130, background: hdrBg, overflow: 'hidden' }}>
                      {hasPhoto && (
                        <img
                          src={m.url_foto_perfil} alt=""
                          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center top', display: 'block' }}
                        />
                      )}
                      {/* Silueta centrada cuando no hay foto */}
                      {!hasPhoto && (
                        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                          <svg width="44" height="44" viewBox="0 0 24 24" fill="none">
                            <circle cx="12" cy="8" r="4.5" fill="rgba(255,255,255,0.22)"/>
                            <path d="M3 21c0-4.5 4-8 9-8s9 3.5 9 8" stroke="rgba(255,255,255,0.22)" strokeWidth="1.8" strokeLinecap="round" fill="none"/>
                          </svg>
                          <span style={{ color: 'rgba(255,255,255,0.38)', fontSize: 9, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase' }}>Sin foto</span>
                        </div>
                      )}
                      {/* Gradiente inferior para legibilidad del texto */}
                      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0.10) 55%, transparent 100%)' }} />
                      {/* Close */}
                      <button type="button"
                        onClick={() => setActiveMarker(null)}
                        style={{
                          position: 'absolute', top: 6, right: 6,
                          width: 22, height: 22, borderRadius: 11,
                          background: 'rgba(0,0,0,0.32)',
                          border: '1px solid rgba(255,255,255,0.22)',
                          color: '#fff', fontSize: 14, fontWeight: 700,
                          cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                          lineHeight: 1, padding: 0,
                        }}
                      >×</button>
                      {/* Nombre + badge sobre la foto */}
                      <div style={{ position: 'absolute', bottom: 8, left: 10, right: 10 }}>
                        <p style={{ color: '#fff', fontWeight: 700, fontSize: 12, lineHeight: 1.3, margin: 0, textShadow: '0 1px 4px rgba(0,0,0,0.6)' }}>{fullName}</p>
                        {m.puesto && (
                          <span style={{
                            display: 'inline-block', marginTop: 4,
                            background: accent, color: '#fff',
                            fontSize: 9, fontWeight: 700, letterSpacing: '0.1em',
                            padding: '2px 8px', borderRadius: 99, textTransform: 'uppercase',
                          }}>{m.puesto}</span>
                        )}
                      </div>
                    </div>
                    {/* Body */}
                    <div style={{ padding: '9px 12px 11px', display: 'flex', flexDirection: 'column', gap: 0 }}>
                      {[
                        { label: 'Sección',   value: m.seccion },
                        { label: 'Fracción',  value: m.ubt },
                        { label: 'Teléfono',  value: m.telefono_1 || '— Hace falta', missing: !m.telefono_1 },
                      ].filter(r => r.value != null).map(({ label, value, missing }, i, arr) => (
                        <div key={label} style={{
                          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                          fontSize: 11, padding: '5px 0',
                          borderBottom: i < arr.length - 1 ? `1px solid ${divClr}` : 'none',
                        }}>
                          <span style={{ color: labelClr }}>{label}</span>
                          <span style={{ color: missing ? '#EF4444' : valueClr, fontWeight: 600, fontStyle: missing ? 'italic' : 'normal' }}>{value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  {/* Flecha */}
                  <div style={{
                    width: 0, height: 0, margin: '0 auto',
                    borderLeft: '7px solid transparent',
                    borderRight: '7px solid transparent',
                    borderTop: `8px solid ${cardBg}`,
                    filter: 'drop-shadow(0 2px 2px rgba(0,0,0,0.12))',
                  }} />
                </div>
              </OverlayView>
            );
          })()}

          {/* ── Casillas PJEM ────────────────────────────────────────── */}
          {casillasVisibles.map((c) => (
            <Marker
              key={`casilla-${c.seccion}`}
              position={{ lat: Number(c.lat), lng: Number(c.lng) }}
              icon={urnaIcon}
              zIndex={40}
              onClick={() => setActiveCasilla(activeCasilla?.seccion === c.seccion ? null : c)}
            />
          ))}

          {/* ── Card Google Maps-style para casilla activa ───────────── */}
          {activeCasilla && (() => {
            const c = activeCasilla;
            const pinH = CASILLA_SIZES[casillaTier][1];
            const parsed = parseCasillaUbicacion(c.ubicacion);
            const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${c.lat},${c.lng}`;
            const dirUrl  = `https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}`;
            const svUrl   = IS_LEAFLET ? null : `https://maps.googleapis.com/maps/api/streetview?size=576x292&location=${c.lat},${c.lng}&fov=80&pitch=5&key=${GOOGLE_API_KEY}`;
            const cardStyle = {
              width: 288,
              background: '#fff',
              borderRadius: 12,
              overflow: 'hidden',
              fontFamily: 'system-ui,-apple-system,sans-serif',
            };
            const btnBase = {
              flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
              padding: '10px 8px', textDecoration: 'none', color: '#1a73e8',
              fontSize: 11, fontWeight: 600, letterSpacing: '0.01em', cursor: 'pointer',
              background: 'transparent', border: 'none',
            };
            return (
              <OverlayView
                key={`gmcard-${c.seccion}`}
                position={{ lat: Number(c.lat), lng: Number(c.lng) }}
                mapPaneName="floatPane"
              >
                <div style={{
                  position: 'absolute',
                  transform: `translate(-50%, calc(-100% - ${pinH + 10}px))`,
                  zIndex: 200,
                  filter: 'drop-shadow(0 4px 18px rgba(0,0,0,0.28))',
                }}>
                  <div style={cardStyle}>

                    {/* ── Foto Street View ── */}
                    <div style={{ position: 'relative', height: 148, background: 'linear-gradient(135deg,#fef3c7,#fde68a)' }}>
                      {svUrl ? <img
                        src={svUrl}
                        alt=""
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                        onError={e => { e.currentTarget.style.display = 'none'; }}
                      /> : <a href={`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${c.lat},${c.lng}`} target="_blank" rel="noopener noreferrer" style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', whiteSpace: 'nowrap', color: '#78350f', fontSize: 13, fontWeight: 600, zIndex: 1 }}>Abrir Street View ↗</a>}
                      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top,rgba(0,0,0,0.38) 0%,transparent 52%)' }} />
                      {/* Casillas badge */}
                      <div style={{
                        position: 'absolute', bottom: 10, left: 10,
                        background: '#F59E0B', color: '#78350f',
                        fontSize: 10, fontWeight: 700, letterSpacing: '0.03em',
                        padding: '3px 8px', borderRadius: 20,
                        boxShadow: '0 1px 4px rgba(0,0,0,0.25)',
                      }}>
                        {c.casillas} {c.casillas === 1 ? 'casilla' : 'casillas'}
                      </div>
                      {/* Sector badge */}
                      {c.poligono && (
                        <div style={{
                          position: 'absolute', bottom: 10, right: 40,
                          background: 'rgba(0,0,0,0.50)', color: '#fff',
                          fontSize: 10, fontWeight: 600,
                          padding: '3px 7px', borderRadius: 20,
                        }}>
                          Sector {c.poligono}
                        </div>
                      )}
                      {/* Close button */}
                      <button type="button"
                        onClick={() => setActiveCasilla(null)}
                        style={{
                          position: 'absolute', top: 8, right: 8,
                          width: 26, height: 26, borderRadius: '50%',
                          background: 'rgba(0,0,0,0.45)', border: 'none',
                          color: '#fff', cursor: 'pointer',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: 12, lineHeight: 1,
                        }}
                        aria-label="Cerrar"
                      >✕</button>
                    </div>

                    {/* ── Cuerpo de información ── */}
                    <div style={{ padding: '12px 14px 6px' }}>
                      <p style={{
                        margin: '0 0 2px', fontSize: 14, fontWeight: 700,
                        color: '#1a1a1a', lineHeight: 1.35,
                        display: '-webkit-box', WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical', overflow: 'hidden',
                      }}>
                        {parsed.nombre || 'Casilla Electoral'}
                      </p>
                      <p style={{ margin: '0 0 10px', fontSize: 11, color: '#70757a', lineHeight: 1.3 }}>
                        Casilla Electoral · Sección {c.seccion}
                      </p>

                      {/* Dirección */}
                      {parsed.calle && (
                        <div style={{ display: 'flex', gap: 8, marginBottom: 6, alignItems: 'flex-start' }}>
                          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0, marginTop: 2 }}>
                            <path d="M8 1.5C5.5 1.5 3.5 3.5 3.5 6c0 3.8 4.5 8.5 4.5 8.5S12.5 9.8 12.5 6c0-2.5-2-4.5-4.5-4.5z" fill="#70757a"/>
                            <circle cx="8" cy="6" r="1.8" fill="white"/>
                          </svg>
                          <div style={{ minWidth: 0 }}>
                            <p style={{ margin: 0, fontSize: 12, color: '#3c4043', lineHeight: 1.4 }}>{parsed.calle}</p>
                            {parsed.colonia && (
                              <p style={{ margin: 0, fontSize: 11, color: '#70757a', lineHeight: 1.35 }}>
                                {parsed.colonia}{parsed.cp ? `, CP ${parsed.cp}` : ''}
                              </p>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Referencia entre calles */}
                      {parsed.referencia && (
                        <div style={{ display: 'flex', gap: 8, marginBottom: 6, alignItems: 'flex-start' }}>
                          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0, marginTop: 2 }}>
                            <circle cx="8" cy="8" r="5.5" stroke="#70757a" strokeWidth="1.5"/>
                            <path d="M8 5v3" stroke="#70757a" strokeWidth="1.5" strokeLinecap="round"/>
                            <circle cx="8" cy="10.5" r="0.75" fill="#70757a"/>
                          </svg>
                          <p style={{ margin: 0, fontSize: 11, color: '#70757a', lineHeight: 1.4, fontStyle: 'italic' }}>
                            {parsed.referencia}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* ── Divisor ── */}
                    <div style={{ height: 1, background: '#e8eaed', margin: '2px 14px 0' }} />

                    {/* ── Botones de acción ── */}
                    <div style={{ display: 'flex' }}>
                      <a href={dirUrl} target="_blank" rel="noopener noreferrer"
                        style={{ ...btnBase, borderRadius: '0 0 0 12px' }}
                        onMouseEnter={e => { e.currentTarget.style.background = '#f0f6ff'; }}
                        onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                          <path d="M12 3L4.5 20 12 16.5 19.5 20 12 3z" fill="#1a73e8"/>
                        </svg>
                        Cómo llegar
                      </a>
                      <div style={{ width: 1, background: '#e8eaed', margin: '8px 0' }} />
                      <a href={mapsUrl} target="_blank" rel="noopener noreferrer"
                        style={{ ...btnBase, borderRadius: '0 0 12px 0' }}
                        onMouseEnter={e => { e.currentTarget.style.background = '#f0f6ff'; }}
                        onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                          <path d="M12 2C8.1 2 5 5.1 5 9c0 5.3 7 13 7 13s7-7.7 7-13c0-3.9-3.1-7-7-7z" fill="#1a73e8"/>
                          <circle cx="12" cy="9" r="2.5" fill="white"/>
                        </svg>
                        Ver en Maps
                      </a>
                    </div>
                  </div>

                  {/* Flecha apuntando al pin */}
                  <div style={{
                    width: 0, height: 0, margin: '0 auto',
                    borderLeft: '9px solid transparent',
                    borderRight: '9px solid transparent',
                    borderTop: '9px solid #fff',
                  }} />
                </div>
              </OverlayView>
            );
          })()}

          {/* ── Etiquetas de sección sobre casilla (zoom ≥ 15) ──────── */}
          {showCasillasPjem && currentZoom >= 15 && casillasVisibles.map((c) => {
            const pinH = CASILLA_SIZES[casillaTier][1];
            return (
              <OverlayView
                key={`lbl-cas-${c.seccion}`}
                position={{ lat: Number(c.lat), lng: Number(c.lng) }}
                mapPaneName="floatPane"
              >
                <div style={{
                  position: 'absolute',
                  transform: `translate(-50%, calc(-100% - ${pinH + 4}px))`,
                  pointerEvents: 'none',
                  userSelect: 'none',
                }}>
                  <span style={{
                    display: 'inline-block',
                    fontSize: 9,
                    fontWeight: 700,
                    fontFamily: 'system-ui,-apple-system,sans-serif',
                    lineHeight: 1,
                    whiteSpace: 'nowrap',
                    padding: '2px 5px',
                    borderRadius: 4,
                    color: '#78350f',
                    background: 'rgba(254,243,199,0.97)',
                    border: '1px solid rgba(217,119,6,0.30)',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.12)',
                  }}>
                    §{c.seccion}
                  </span>
                </div>
              </OverlayView>
            );
          })}

          {/* ── Marcador de enfoque SM seleccionada ─────────────────── */}
          {focusCoords && getMapRuntime() && (
            <Marker
              position={{ lat: focusCoords.lat, lng: focusCoords.lng }}
              icon={{
                path: getMapRuntime().maps.SymbolPath.CIRCLE,
                scale: 16,
                fillColor: '#F59E0B',
                fillOpacity: 0.85,
                strokeColor: '#92400E',
                strokeWeight: 3,
              }}
              zIndex={50}
              onClick={() => onClearFocus?.()}
            />
          )}

          </>}
          {/* ── Marcador editable (arrastrable) ─────────────────────── */}
          {editableLocation && getMapRuntime() && (
            <Marker
              position={editableLocation}
              draggable={!!onEditableLocationChange}
              onDragEnd={handleEditableMarkerDragEnd}
              icon={{
                path: getMapRuntime().maps.SymbolPath.CIRCLE,
                scale: 10,
                fillColor: '#DC2626',
                fillOpacity: 0.95,
                strokeColor: '#ffffff',
                strokeWeight: 2,
              }}
              zIndex={60}
            />
          )}
        </GoogleMap>

        {/* ── Tooltip dinámico de hover ───────────────────────────────── */}
        {hovered && !isMobileMap && !locationOnly && (
          <HoverTooltip
            data={hovered.data}
            tipo={hovered.tipo}
            pos={tooltipPos}
            containerRef={containerRef}
            isDark={isDark}
            seccional={hovered.data?.seccion === selectedSeccion ? seccionalName : null}
            sp={spName}
            sms={hovered.sms ?? []}
            afil={hovered.tipo === 'seccion' ? afiliacionBySec[hovered.data?.seccion] : null}
            mercado={hovered.tipo === 'seccion' && electoralMode === 'semaforo_mercado' ? mercadoBySec[hovered.data?.seccion] : null}
            electoral={electoralMode && electoralMode !== 'semaforo_mercado' && hovered.tipo === 'seccion'
              ? (electoralMode === 'ayu_2021_ieem'    ? getElectoralResultIEEM(hovered.data?.seccion)
               : electoralMode === 'ayu_2024_ieem'    ? getElectoralResult2024IEEM(hovered.data?.seccion)
               : electoralMode === 'senado_2024'      ? getElectoralResultSenado(hovered.data?.seccion)
               : electoralMode === 'dip_2024'         ? getElectoralResultDip2024(hovered.data?.seccion)
               : electoralMode === 'gubernatura_2023' ? getElectoralResultGub2023(hovered.data?.seccion)
               : getElectoralResult(hovered.data?.seccion))
              : null}
          />
        )}
      </div>

      {/* ── Pie: leyenda ────────────────────────────────────────────────── */}
      {!locationOnly && <div role="region" tabIndex={0} aria-label="Leyenda del mapa territorial" className={`territorial-map-legend no-print flex-shrink-0 px-4 py-2.5 border-t flex flex-wrap items-center gap-x-4 gap-y-1.5 ${
        isDark ? 'bg-gray-900 border-gray-700' : 'bg-white border-gray-100'
      }`}>
        {onEditableLocationChange && (
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-sm bg-red-600 border-2 border-red-900 flex-shrink-0" />
            <span className={`text-xs font-semibold ${isDark ? 'text-gray-200' : 'text-gray-700'}`}>
              Domicilio · la asignación se elige en Fracción (UBT)
            </span>
          </div>
        )}

        {isCaminata && (
          <span className={`flex items-center gap-2 text-xs font-semibold ${isDark ? 'text-gray-200' : 'text-slate-700'}`}>
            {caminataPlan?.activeDay !== 2 && <><span className="w-6 border-t-4 border-rose-900" aria-hidden="true" />
              {caminataPlan?.id === 'two_days' ? 'Día 1 · norte' : 'Caminata · a pie'}</>}
            {caminataPlan?.id === 'two_days' && caminataPlan?.activeDay !== 1 && <><span className="w-6 border-t-4 border-teal-700" aria-hidden="true" /> Día 2 · centro y sur</>}
            {caminataPlan?.summary.carLegCount > 0 && <><span className="w-6 border-t-4 border-dashed border-blue-600" aria-hidden="true" /> Auto sugerido</>}
          </span>
        )}
        {electoralMode ? (
          <div className="flex flex-wrap gap-3 items-center">
            {(electoralMode === 'semaforo_cred' || electoralMode === 'semaforo_mercado' || electoralMode === 'semaforo_mov') ? (
              <>
                <span className={`text-xs font-semibold mr-1 ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
                  {electoralMode === 'semaforo_mercado' ? 'Mercado Solidario — cobertura por sección'
                   : electoralMode === 'semaforo_mov' ? `Desdoble Movilizadores — meta ${MGS_META} por fracción`
                   : 'Credenciales — avance de comprobación'}
                </span>
                {[
                  { label: 'Excelente', color: '#16A34A' },
                  { label: 'Bien',      color: '#65A30D' },
                  { label: 'Regular',   color: '#CA8A04' },
                  { label: 'Bajo',      color: '#EA580C' },
                  { label: 'Crítico',   color: '#DC2626' },
                  { label: 'Sin datos', color: '#9CA3AF' },
                ].map(({ label, color }) => (
                  <div key={label} className="flex items-center gap-1.5">
                    <div className="w-3 h-3 rounded-sm flex-shrink-0" style={{ backgroundColor: color }} />
                    <span className={`text-xs ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>{label}</span>
                  </div>
                ))}
              </>
            ) : (
            <span className={`text-xs font-semibold mr-1 ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>
              {electoralMode === 'ayu_2021_ieem'    ? 'Ayuntamiento 2021 — IEEM'
               : electoralMode === 'senado_2024'    ? 'Senaduría 2024 — Mariela Gutiérrez'
               : electoralMode === 'dip_2024'       ? 'Diputación Local 2024 — Interno'
               : electoralMode === 'gubernatura_2023' ? 'Gubernatura Edomex 2023 — IEEM'
               : 'Ayuntamiento 2021 — interno'}
            </span>)}
            {!(electoralMode === 'semaforo_cred' || electoralMode === 'semaforo_mercado' || electoralMode === 'semaforo_mov') && (
              electoralMode === 'senado_2024'
                  ? Object.entries(PARTY_COLORS_SENADO).map(([key, c]) => {
                      const count = Object.values(electoralDataSenado).filter(d => d.ganador === key).length;
                      if (!count) return null;
                      return (
                        <div key={key} className="flex items-center gap-1.5">
                          <div className="w-3 h-3 rounded-sm flex-shrink-0" style={{ backgroundColor: c.fill, border: `1.5px solid ${c.stroke}` }} />
                          <span className={`text-xs ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>{c.label} <span className="opacity-60">({count})</span></span>
                        </div>
                      );
                    })
                  : electoralMode === 'dip_2024'
                    ? Object.entries(PARTY_COLORS_DIP).map(([key, c]) => {
                        const count = Object.values(electoralDataDip2024).filter(d => d.ganador === key).length;
                        if (!count) return null;
                        return (
                          <div key={key} className="flex items-center gap-1.5">
                            <div className="w-3 h-3 rounded-sm flex-shrink-0" style={{ backgroundColor: c.fill, border: `1.5px solid ${c.stroke}` }} />
                            <span className={`text-xs ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>{c.label} <span className="opacity-60">({count})</span></span>
                          </div>
                        );
                      })
                  : electoralMode === 'gubernatura_2023'
                    ? Object.entries(PARTY_COLORS_GUB2023).map(([key, c]) => {
                        const count = Object.values(electoralDataGub2023).filter(d => d.ganador === key).length;
                        if (!count) return null;
                        return (
                          <div key={key} className="flex items-center gap-1.5">
                            <div className="w-3 h-3 rounded-sm flex-shrink-0" style={{ backgroundColor: c.fill, border: `1.5px solid ${c.stroke}` }} />
                            <span className={`text-xs ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>{c.label} <span className="opacity-60">({count})</span></span>
                          </div>
                        );
                      })
                    : Object.entries(PARTY_COLORS).map(([party, c]) => {
                        const dataSource = electoralMode === 'ayu_2021_ieem' ? electoralDataIEEM : electoralData;
                        const count = Object.values(dataSource).filter(d => d.ganador_partido === party).length;
                        if (!count) return null;
                        return (
                          <div key={party} className="flex items-center gap-1.5">
                            <div className="w-3 h-3 rounded-sm flex-shrink-0" style={{ backgroundColor: c.fill, border: `1.5px solid ${c.stroke}` }} />
                            <span className={`text-xs ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>{party} <span className="opacity-60">({count})</span></span>
                          </div>
                        );
                      })
            )}
            {!(electoralMode === 'semaforo_cred' || electoralMode === 'semaforo_mercado' || electoralMode === 'semaforo_mov') &&
              (electoralMode === 'ayu_2021_ieem' || electoralMode === 'senado_2024') && (
              <div className="flex items-center gap-1.5 ml-2">
                <div className="w-3 h-3 rounded-sm flex-shrink-0 bg-gray-400" style={{ border: '2px solid #FFFFFF', outline: '1px solid #9CA3AF' }} />
                <span className={`text-xs ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>Sec. fraccionada</span>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap gap-3">
            {Object.entries(sectorColorMap).map(([sector, color]) => (
              <div key={sector} className="flex items-center gap-1.5">
                <div
                  className="w-3 h-3 rounded-sm flex-shrink-0"
                  style={{ backgroundColor: color.fill, border: `1.5px solid ${color.stroke}` }}
                />
                <span className={`text-xs ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>Sector {sector}</span>
              </div>
            ))}
          </div>
        )}

        {(markers.length > 0 || fraccionesGeo.length > 0) && (
          <div className="flex flex-wrap gap-3 ml-auto items-center">
            {fraccionesGeo.length > 0 && (() => {
              const conUbicacion = fraccionesGeo.filter(f => {
                const lat = Number(f.sm?.latitud); const lng = Number(f.sm?.longitud);
                return f.sm && f.sm.latitud && !isNaN(lat) && lat !== 0;
              }).length;
              const sinUbicacion = fraccionesGeo.filter(f => f.sm && !(() => {
                const lat = Number(f.sm?.latitud);
                return f.sm.latitud && !isNaN(lat) && lat !== 0;
              })()).length;
              const sinSM = fraccionesGeo.filter(f => !f.sm).length;
              return (
                <>
                  {conUbicacion > 0 && (
                    <div className="flex items-center gap-1.5">
                      <div className="w-4 h-3 rounded-sm border-2 border-emerald-500 bg-emerald-200" />
                      <span className={`text-xs ${isDark ? 'text-gray-300' : 'text-gray-500'}`}>{conUbicacion} SM ubicada</span>
                    </div>
                  )}
                  {sinUbicacion > 0 && (
                    <div className="flex items-center gap-1.5">
                      <div className="w-4 h-3 rounded-sm border-2 border-blue-500 bg-blue-200" />
                      <span className={`text-xs ${isDark ? 'text-gray-300' : 'text-gray-500'}`}>{sinUbicacion} SM sin ubicación</span>
                    </div>
                  )}
                  {sinSM > 0 && (
                    <div className="flex items-center gap-1.5">
                      <div className="w-4 h-3 rounded-sm border-2 border-amber-400 bg-amber-100" />
                      <span className={`text-xs ${isDark ? 'text-gray-300' : 'text-gray-500'}`}>{sinSM} sin SM</span>
                    </div>
                  )}
                </>
              );
            })()}
            {markers.length > 0 && (
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded-full bg-blue-500 border-2 border-white shadow-sm" />
                <span className={`text-xs ${isDark ? 'text-gray-300' : 'text-gray-500'}`}>
                  {markers.length} ubicaciones
                </span>
              </div>
            )}
            {showCasillasPjem && casillasVisibles.length > 0 && (
              <div className="flex items-center gap-1.5">
                <span className={`${isDark ? 'text-amber-400' : 'text-amber-600'}`}>
                  <BallotSvg size={13} />
                </span>
                <span className={`text-xs ${isDark ? 'text-gray-300' : 'text-gray-500'}`}>
                  {casillasVisibles.length} casillas PJEM
                </span>
              </div>
            )}
          </div>
        )}
      </div>}
      </div>

      {locationOnly && locationReference.length > 0 && <div className="territorial-location-reference">
        <span>Referencia: <strong>Sección {selectedSeccion}</strong> y sus fracciones</span>
        <button type="button" onClick={() => fitLocationReference(mapRef.current)}>Ver sección y domicilio</button>
      </div>}
      {locationOnly && <div className="territorial-location-help">
        <span aria-hidden="true" />{editableLocation ? 'Arrastra el pin o toca otro punto para ajustar el domicilio.' : 'Acércate y toca el lugar donde vive para colocar el pin.'}
      </div>}

      <PrintFooter ctx={printContext} />
    </div>
  );
};

export default MapTerritorial;

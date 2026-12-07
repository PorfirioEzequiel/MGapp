const asCoordinate = value => {
  if (!['number', 'string'].includes(typeof value) || String(value).trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

export function getCaminataMapLinks(point) {
  const lat = asCoordinate(point?.lat);
  const lon = asCoordinate(point?.lon);
  if (lat === null || lon === null || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const position = `${lat},${lon}`;
  const search = new URLSearchParams({ api: '1', query: position });
  const panorama = new URLSearchParams({ api: '1', map_action: 'pano', viewpoint: position });
  const name = typeof point.name === 'string' ? point.name.trim().slice(0, 120) : '';
  const reference = typeof point.reference === 'string' ? point.reference.trim().slice(0, 300) : '';
  const query = [name, reference, 'Tecámac, Estado de México'].filter(Boolean).join(', ');
  return {
    location: `https://www.google.com/maps/search/?${search}`,
    streetView: `https://www.google.com/maps/@?${panorama}`,
    placeSearch: name ? `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query })}` : null,
  };
}

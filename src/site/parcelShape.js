/** Parcel geometry shared by the app and scripts/fetch-parcel.mjs. No DOM, no Node. */

/**
 * Put a lon/lat ring into plan feet. The lot is centred east-west on the
 * sample footprint's middle (x 38) with its south edge 80 ft south of the
 * house origin, as the sample lot is. `toLonLat` turns plan feet back.
 */
export function localFeet(ringLonLat) {
  const lon0 = ringLonLat.reduce((sum, point) => sum + point[0], 0) / ringLonLat.length;
  const lat0 = ringLonLat.reduce((sum, point) => sum + point[1], 0) / ringLonLat.length;
  const feetPerDegLat = 364000;
  const feetPerDegLon = 364000 * Math.cos((lat0 * Math.PI) / 180);
  const local = ringLonLat.map(([lon, lat]) => ({
    x: (lon - lon0) * feetPerDegLon,
    y: (lat - lat0) * feetPerDegLat,
  }));
  const ys = local.map((point) => point.y);
  const xs = local.map((point) => point.x);
  const dx = 38 - (Math.min(...xs) + Math.max(...xs)) / 2;
  const dy = -80 - Math.min(...ys);
  return {
    origin: { lon: lon0, lat: lat0 },
    ring: local.map((point) => ({ x: round(point.x + dx), y: round(point.y + dy) })),
    toLonLat: (p) => ({ lon: lon0 + (p.x - dx) / feetPerDegLon, lat: lat0 + (p.y - dy) / feetPerDegLat }),
  };
}

export function ringsFromGeoJson(geojson) {
  const features = geojson?.features || [];
  const rings = [];
  for (const feature of features) {
    const geometry = feature.geometry;
    if (!geometry) continue;
    const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.type === "MultiPolygon" ? geometry.coordinates : [];
    for (const polygon of polygons) {
      if (polygon[0]?.length) rings.push(polygon[0].map(([lon, lat]) => [lon, lat]));
    }
  }
  return rings;
}

function round(value) {
  return Math.round(value * 100) / 100;
}

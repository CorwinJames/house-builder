/**
 * Find a Jefferson County lot from the browser by parcel number or street
 * address, and sample the ground's height across it. No DOM.
 *
 * Services (all answer browsers directly; checked 2026-12-04):
 * - WA DNR statewide parcels (Jefferson County is COUNTY_NM '31', FIPS 031)
 * - Esri World Geocoder (address to a point; not stored)
 * - USGS 3DEP Elevation Point Query Service (feet above sea level)
 */
import { localFeet, ringsFromGeoJson } from "./parcelShape.js";

export const PARCELS = "https://gis.dnr.wa.gov/site2/rest/services/Public_Forest_Practices/WADNR_PUBLIC_OCIO_Parcels/MapServer/0/query";
export const GEOCODE = "https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates";
export const ELEVATION = "https://epqs.nationalmap.gov/v1/json";
const JEFFERSON = "31";

/** True when the text looks like a parcel number rather than an address. */
export function looksLikeParcel(text) {
  return /^\s*(031-?)?\d{6,12}\s*$/.test(text || "");
}

export async function geocode(address, fetchImpl = fetch) {
  const params = new URLSearchParams({ SingleLine: address, f: "json", maxLocations: "1", countryCode: "USA" });
  const response = await fetchImpl(`${GEOCODE}?${params}`);
  if (!response.ok) throw new Error(`The address service answered ${response.status}.`);
  const body = await response.json();
  const best = body.candidates?.[0];
  if (!best || best.score < 80) return null;
  return { lon: best.location.x, lat: best.location.y, matched: best.address };
}

export async function findParcel({ parcel, point }, fetchImpl = fetch) {
  const id = String(parcel || "").replace(/[^0-9]/g, "").replace(/^031(?=\d{9}$)/, "");
  const params = new URLSearchParams({
    where: id ? `COUNTY_NM='${JEFFERSON}' AND (ORIG_PARCEL_ID='${id}' OR PARCEL_ID_NR='031-${id}')` : `COUNTY_NM='${JEFFERSON}'`,
    outFields: "ORIG_PARCEL_ID,PARCEL_ID_NR,SITUS_ADDRESS,SITUS_CITY_NM",
    returnGeometry: "true",
    outSR: "4326",
    f: "geojson",
  });
  if (point) {
    params.set("geometry", `${point.lon},${point.lat}`);
    params.set("geometryType", "esriGeometryPoint");
    params.set("inSR", "4326");
    params.set("spatialRel", "esriSpatialRelIntersects");
  }
  const response = await fetchImpl(`${PARCELS}?${params}`);
  if (!response.ok) throw new Error(`The parcel service answered ${response.status}.`);
  return response.json();
}

export async function elevationFeet(lon, lat, fetchImpl = fetch) {
  const response = await fetchImpl(`${ELEVATION}?x=${lon}&y=${lat}&units=Feet&wkid=4326`);
  if (!response.ok) return null;
  const body = await response.json();
  const value = Number(body.value ?? body.elevation);
  return Number.isFinite(value) && value > -1000 ? value : null;
}

/**
 * A 4 x 4 grid of ground heights over the lot's bounding box, in plan feet
 * (the same placement as the ring). Returns a terrain block or null.
 */
export async function terrainGrid(placed, fetchImpl = fetch) {
  const xs = placed.ring.map((p) => p.x);
  const ys = placed.ring.map((p) => p.y);
  const cols = 4;
  const rows = 4;
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  const stepX = (Math.max(...xs) - x0) / (cols - 1) || 1;
  const stepY = (Math.max(...ys) - y0) / (rows - 1) || 1;
  const toLonLat = placed.toLonLat;
  const jobs = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const { lon, lat } = toLonLat({ x: x0 + c * stepX, y: y0 + r * stepY });
      jobs.push(elevationFeet(lon, lat, fetchImpl).catch(() => null));
    }
  }
  const values = await Promise.all(jobs);
  const known = values.filter((v) => v !== null);
  if (known.length < cols * rows * 0.75) return null;
  const mean = known.reduce((s, v) => s + v, 0) / known.length;
  const elevations = values.map((v) => Math.round((v ?? mean) * 10) / 10);
  return {
    source: "USGS 3DEP Elevation Point Query Service",
    note: `${cols} x ${rows} ground heights across the lot (feet above sea level). Coarse: confirm with a survey.`,
    contourFt: 2,
    url: "https://epqs.nationalmap.gov/v1/json",
    checked: new Date().toISOString().slice(0, 10),
    grid: { origin: { x: round(x0), y: round(y0) }, stepX: round(stepX), stepY: round(stepY), cols, rows, elevations },
  };
}

/** Look the lot up and return a site block for house.site, or throw with a plain message. */
export async function lookUpLot(text, fetchImpl = fetch) {
  const query = String(text || "").trim();
  if (!query) throw new Error("Type a parcel number or a street address.");
  let point = null;
  let matched = null;
  if (!looksLikeParcel(query)) {
    const hit = await geocode(/wa|washington/i.test(query) ? query : `${query}, WA`, fetchImpl);
    if (!hit) throw new Error("That address wasn't found. Try the parcel number from the county assessor.");
    point = hit;
    matched = hit.matched;
  }
  const geojson = await findParcel(point ? { point } : { parcel: query }, fetchImpl);
  const rings = ringsFromGeoJson(geojson);
  if (!rings.length) throw new Error(point ? "No Jefferson County parcel sits at that address." : "No Jefferson County parcel has that number.");
  const props = geojson.features?.[0]?.properties || {};
  const placed = localFeet(rings[0]);
  const terrain = await terrainGrid(placed, fetchImpl).catch(() => null);
  const parcelId = props.ORIG_PARCEL_ID || query;
  const address = [props.SITUS_ADDRESS, props.SITUS_CITY_NM].filter(Boolean).join(", ");
  return {
    sample: false,
    label: address || `Parcel ${parcelId}`,
    parcel: {
      ring: placed.ring,
      source: "Jefferson County via WA DNR statewide parcels",
      url: "https://gis.dnr.wa.gov/site2/rest/services/Public_Forest_Practices/WADNR_PUBLIC_OCIO_Parcels/MapServer/0",
      parcelId,
      note: `${matched ? `Matched ${matched}. ` : ""}Boundary from the public parcel layer. Confirm it against the county map.`,
      origin: placed.origin,
    },
    zone: { district: "RR 1:5", roadClass: "local-access", frontFt: 20, sideFt: 5, rearFt: 5, assumed: true },
    terrain: terrain || { source: "missing", note: "The elevation service didn't answer, so the ground is drawn flat.", contourFt: 2, plane: { base: 0, east: 0, north: 0 } },
    soil: { mapUnitName: null, note: "Soil was not looked up from the app." },
    well: null,
    septic: null,
  };
}

/** Which way the ground falls across the lot, from a terrain block: { fallFt, perFt, downhill (azimuth°) } or null. */
export function groundSlope(terrain) {
  const grid = terrain?.grid;
  if (!grid?.elevations?.length) {
    const plane = terrain?.plane;
    if (!plane || (!plane.east && !plane.north)) return null;
    return slopeFrom(plane.east, plane.north);
  }
  // Least-squares plane through the grid.
  let n = 0, sx = 0, sy = 0, sz = 0, sxx = 0, syy = 0, sxz = 0, syz = 0;
  for (let r = 0; r < grid.rows; r += 1) {
    for (let c = 0; c < grid.cols; c += 1) {
      const x = c * grid.stepX;
      const y = r * grid.stepY;
      const z = grid.elevations[r * grid.cols + c];
      n += 1; sx += x; sy += y; sz += z; sxx += x * x; syy += y * y; sxz += x * z; syz += y * z;
    }
  }
  const east = (sxz - (sx * sz) / n) / (sxx - (sx * sx) / n || 1);
  const north = (syz - (sy * sz) / n) / (syy - (sy * sy) / n || 1);
  return slopeFrom(east, north);
}

function slopeFrom(east, north) {
  const perFt = Math.hypot(east, north);
  if (perFt < 1e-6) return null;
  // Downhill is opposite the rise; azimuth clockwise from north.
  const downhill = ((Math.atan2(-east, -north) * 180) / Math.PI + 360) % 360;
  return { perFt, percent: perFt * 100, downhill };
}

function round(value) {
  return Math.round(value * 100) / 100;
}

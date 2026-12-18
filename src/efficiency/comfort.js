/**
 * Sun and heat, room by room and month by month. No DOM.
 *
 * For each heated room and each month: the heat it loses at the indoor
 * temperature, the sun its windows let in, and the heat from people,
 * lights, and cooking; then how much of that free heat it can actually use,
 * which months it runs warm, and what heat is left to supply. It is the
 * monthly balance Keith Sharp designs his "ambient" houses with, done the
 * way ISO 13790's monthly method does it:
 *
 *   heat lost  = H x (indoor - outdoor mean) x hours            (H = UA, Btu/h·°F)
 *   sun in     = glass area x SHGC x 0.9 x shade x sun on that wall that month
 *   gains used = utilization factor x (sun + people/cooking)
 *   utilization = (1 - g^a) / (1 - g^(a+1)),  g = gains / heat lost,  a = 1 + tau / 15 h
 *   tau (h)    = heat capacity / 3600 / H (W/K)
 *
 * g above 1 means more heat comes in than the room loses at the indoor
 * temperature, so on average it warms past it unless a window opens or the
 * glass is shaded. Sources are in COMFORT_SOURCES.
 *
 * What it leaves out (said in the panel): rooms are taken one at a time, as
 * if their doors were shut; the floor loses to outdoor air, not the cooler-
 * than-room but warmer-than-air ground; eave and awning shade is worked out
 * at noon on the 15th and applied to all of a window's sun; skylights, the
 * clerestory band, and greenhouse glass aren't counted yet; walls between
 * the compass points get sun in proportion between the two nearest.
 */
import { wallR } from "./review.js";
import { countsAsHeated } from "../build/areas.js";
import { assemblyById } from "../build/catalog.js";
import { roomWallIds } from "../build/transform.js";
import { pointInPolygon, polygonArea } from "../lib/geom.js";
import { designPlace, wallFacing, windowShades, shadowLine } from "../sun/passive.js";

export const COMFORT_SOURCES = {
  iso13790: { name: "ISO/FDIS 13790:2007, monthly method: gain utilization factor (eq. 53–57, a0 = 1, tau0 = 15 h), heat capacity classes (Table 12), glass factor Fw = 0.9 (11.4.2)", url: "https://www.sysecol2.ethz.ch/OptiControl/LiteratureOC/ISO_07_FDIS_13790_ApprovalDraft.pdf" },
  lbnlWindows: { name: "LBNL-59190, Performance Criteria for Residential Zero Energy Windows: typical whole-window U-factor and SHGC (Efficient Windows Collaborative types 22, 24, 33)", url: "https://eta-publications.lbl.gov/sites/default/files/59190.pdf" },
  cascadia: { name: "Phius certificate W-101146: Cascadia Universal fixed window, triple glazed, fiberglass: U 0.13, SHGC 0.41", url: "https://phius.org/sites/default/files/certificates/window/W-101146_23-Oct-2023.pdf" },
  openMeteoGti: { name: "Open-Meteo historical weather: global tilted irradiance (tilt 90°, azimuth 0° south, −90° east, 90° west, 180° north; 20% ground reflection)", url: "https://open-meteo.com/en/docs" },
  iecc: { name: "2021 IECC R405.4.2: internal gains 17,900 + 23.8 x floor + 4,104 x bedrooms Btu a day; ventilation 0.01 x floor + 7.5 x (bedrooms + 1) cfm", url: "https://codes.iccsafe.org/s/IECC2021P2/chapter-4-re-residential-energy-efficiency/IECC2021P2-RE-Ch04-SecR405.4.2" },
  wsecAir: { name: "2021 WSEC-R R402.4.1.3.1 (WAC 51-11R-40240): at most 4.0 air changes an hour at 50 Pa", url: "https://lawfilesext.leg.wa.gov/Law/WACArchive/2024/htm/WAC%20%2051%20-%2011R%20CHAPTER/WAC%20%2051%20-%2011R-40240.htm" },
  n20: { name: "Sherman (LBL, 1987): natural air changes ≈ air changes at 50 Pa / 20", url: "https://escholarship.org/content/qt7n25v6kd/qt7n25v6kd.pdf" },
  phiHrv: { name: "Passive House Institute: certified ventilation units recover at least 75% of the heat", url: "https://passiv.de/downloads/03_Reqs_and_testing_procedures_ventilation_en.pdf" },
  wsecCeiling: { name: "2021 WSEC-R Table R402.1.3: ceiling R-60, floor R-30", url: "https://app.leg.wa.gov/wac/default.aspx?cite=51-11R-40213" },
  passiveHouse: { name: "Passive house: heating need at most 15 kWh per m² of floor a year", url: "https://en.wikipedia.org/wiki/Passive_house" },
  declination: { name: "Sun's declination (Cooper's formula): 23.44° x sin(360/365 x (284 + day))", url: "https://en.wikipedia.org/wiki/Position_of_the_Sun" },
};

/** Window glass to pick from: whole-window U-factor (Btu/h·ft²·°F) and SHGC, with where the numbers come from. */
export const GLASS = [
  { id: "double-low", label: "Double, low sun gain", detail: "Double-pane low-E, argon, wood or vinyl frame; the common stock window", u: 0.34, shgc: 0.30, source: "lbnlWindows" },
  { id: "double-high", label: "Double, high sun gain", detail: "Double-pane high-solar-gain low-E, argon, wood or vinyl frame; made for passive solar", u: 0.37, shgc: 0.53, source: "lbnlWindows" },
  { id: "triple", label: "Triple", detail: "Triple-pane low-E, krypton, insulated vinyl or fiberglass frame", u: 0.18, shgc: 0.40, source: "lbnlWindows" },
  { id: "triple-ph", label: "Triple, passive house", detail: "Cascadia Universal fixed window, triple-pane, fiberglass frame (Phius certified)", u: 0.13, shgc: 0.41, source: "cascadia" },
];
export const glassById = Object.fromEntries(GLASS.map((g) => [g.id, g]));

export const DEFAULTS = { indoorF: 68, ach50: 4, ventilation: "hrv", ceilingR: 60, floorR: 30 };
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const MID_DAY = [15, 46, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349];
const KWH_M2_TO_BTU_FT2 = 3412.14 / 10.7639;
const BTU_H_F_TO_W_K = 0.5275;
const FT2_TO_M2 = 0.092903;
const FW = 0.9;
const HRV = 0.75;
const AIR = 0.018; // Btu per cu ft per °F
const HEAVY_FLOORS = new Set(["earth", "stone", "tile", "concrete"]);
const EARTH_WALLS = new Set(["rammed-earth", "brick", "timber-infill"]);
const CAPACITY = { light: 110000, medium: 165000, heavy: 260000 }; // J/K per m² of floor (ISO 13790 Table 12)
export const SIDE_AZIMUTH = { north: 0, east: 90, south: 180, west: 270 };
export const GTI_AZIMUTH = { south: 0, east: -90, west: 90, north: 180 };

/** The settings in use: the house's, with the stated defaults filled in. glass stays null until picked. */
export function comfortSettings(house) {
  const e = house?.energy || {};
  const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
  return {
    indoorF: Number.isFinite(Number(e.indoorF)) ? Number(e.indoorF) : DEFAULTS.indoorF,
    glass: glassById[e.glass] || null,
    ach50: num(e.ach50, DEFAULTS.ach50),
    ventilation: e.ventilation === "exhaust" ? "exhaust" : DEFAULTS.ventilation,
    ceilingR: num(e.ceilingR, DEFAULTS.ceilingR),
    floorR: num(e.floorR, DEFAULTS.floorR),
  };
}

/** Monthly means from the archive: daily mean temperatures (°C) and hourly sun (W/m²) per side. */
export function monthlyFromArchive(daily, sides) {
  const tempSum = new Array(12).fill(0);
  const tempN = new Array(12).fill(0);
  (daily?.time || []).forEach((day, i) => {
    const c = daily.temperature_2m_mean?.[i];
    if (!Number.isFinite(c)) return;
    const m = Number(day.slice(5, 7)) - 1;
    tempSum[m] += c * 1.8 + 32;
    tempN[m] += 1;
  });
  const sun = {};
  for (const [side, data] of Object.entries(sides || {})) {
    const whSum = new Array(12).fill(0);
    const months = new Array(12).fill(0).map(() => new Set());
    (data?.time || []).forEach((stamp, i) => {
      const w = data.values?.[i];
      if (!Number.isFinite(w)) return;
      const m = Number(stamp.slice(5, 7)) - 1;
      whSum[m] += w; // one hour at w W/m² = w Wh/m²
      months[m].add(stamp.slice(0, 7));
    });
    sun[side] = whSum.map((wh, m) => (months[m].size ? Math.round((wh / 1000 / months[m].size) * 10) / 10 : null));
  }
  return {
    tempF: tempSum.map((s, m) => (tempN[m] ? Math.round((s / tempN[m]) * 10) / 10 : null)),
    sun,
  };
}

/** Sun on a vertical wall facing `azimuth` (clockwise from north) in month m, kWh/m², between the two nearest compass sides. */
export function wallSun(monthly, azimuth, m) {
  const a = ((azimuth % 360) + 360) % 360;
  const order = ["north", "east", "south", "west", "north"];
  const i = Math.floor(a / 90);
  const t = (a - i * 90) / 90;
  const v0 = monthly.sun?.[order[i]]?.[m];
  const v1 = monthly.sun?.[order[i + 1]]?.[m];
  if (!Number.isFinite(v0) || !Number.isFinite(v1)) return null;
  return v0 * (1 - t) + v1 * t;
}

/** ISO 13790 gain utilization factor. */
export function utilization(gamma, a) {
  if (!(gamma > 0)) return 1;
  if (Math.abs(gamma - 1) < 1e-9) return a / (a + 1);
  return (1 - gamma ** a) / (1 - gamma ** (a + 1));
}

function declination(day) {
  return 23.44 * Math.sin(((360 / 365) * (284 + day) * Math.PI) / 180);
}

/** Share of a window's glass in noon sun on the 15th of each month, after its eave and awning. */
function shadeByMonth(house, opening, wall, facing, glass, lat) {
  const shades = windowShades(house, opening, wall, facing, true);
  const head = glass.sill + glass.height;
  return MID_DAY.map((day) => {
    if (!shades.length || !glass.height) return 1;
    const dec = declination(day);
    const altitude = 90 - Math.abs(lat - dec);
    const sunAz = lat >= dec ? 180 : 0;
    const cos = Math.cos(((sunAz - facing.azimuth) * Math.PI) / 180);
    if (altitude <= 0) return 1;
    if (cos <= 0.02) return 1; // no noon sun on this face: its sun is morning, evening, or sky
    const line = shadowLine(shades, Math.tan((altitude * Math.PI) / 180) / cos);
    return Math.max(0, Math.min(1, (Math.min(head, line) - glass.sill) / glass.height));
  });
}

function glassOf(opening) {
  if (opening.type === "window") return { sill: Number(opening.sill) || 0, height: Number(opening.height) || 0 };
  if (opening.type === "door" && ["sliding", "cased", "folding"].includes(opening.style)) return { sill: 0, height: Number(opening.height) || 0 };
  return null;
}

const isBedroom = (room) => /\bbed(room)?s?\b/i.test(room.name || "");

/** How heavy a room is for storing heat: its floor and the walls around it. The app's reading of ISO 13790's classes. */
export function massClass(house, room) {
  const heavyFloor = HEAVY_FLOORS.has(room.finish);
  const ids = new Set(roomWallIds(house, room));
  const earthWalls = (house.walls || []).some((wall) => ids.has(wall.id) && EARTH_WALLS.has(assemblyById[wall.assemblyId]?.renderAssembly || wall.assembly));
  if (heavyFloor && earthWalls) return "heavy";
  if (heavyFloor || earthWalls) return "medium";
  return "light";
}

/**
 * The balance. Returns null without a place, climate months, or glass;
 * otherwise { settings, rooms: [...], house: {...}, unknownWalls, skipped }.
 */
export function comfortReport(house) {
  const settings = comfortSettings(house);
  const place = designPlace(house);
  const monthly = house?.solar?.climate?.monthly;
  const missing = [];
  if (!place) missing.push("place");
  if (!monthly?.tempF?.length || !monthly?.sun?.south) missing.push("climate");
  if (!settings.glass) missing.push("glass");
  if (missing.length) return { settings, missing };

  const plate = Number(house.roof?.plateHeight) || 10;
  const rooms = (house.rooms || []).filter((room) => countsAsHeated(room) && room.polygon?.length >= 3 && !room.greenhouse);
  const skipped = (house.rooms || []).filter((room) => room.greenhouse && countsAsHeated(room)).map((room) => room.name);
  const roomAt = (p) => rooms.find((room) => pointInPolygon(p, room.polygon)) || null;
  const per = new Map(rooms.map((room) => {
    const area = Math.abs(polygonArea(room.polygon));
    return [room.id, { room, area, wallUA: 0, wallArea: 0, glassArea: 0, glassUA: 0, sun: new Array(12).fill(0), windows: [] }];
  }));
  const unknown = new Map();

  for (const wall of house.walls || []) {
    const facing = wallFacing(house, wall, true);
    if (!facing.exterior) continue;
    const dx = wall.end.x - wall.start.x;
    const dy = wall.end.y - wall.start.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.01) continue;
    const ux = dx / len;
    const uy = dy / len;
    const probe = (Number(wall.thickness) || 0.5) / 2 + 0.6;
    const height = Number(wall.height) || plate;
    const inside = (along) => roomAt({ x: wall.start.x + ux * along - facing.out.x * probe, y: wall.start.y + uy * along - facing.out.y * probe });
    // Wall area by room, sampled every half foot.
    const gross = new Map();
    const step = 0.5;
    for (let s = 0; s < len; s += step) {
      const piece = Math.min(step, len - s);
      const room = inside(s + piece / 2);
      if (room) gross.set(room.id, (gross.get(room.id) || 0) + piece * height);
    }
    // Glass on this wall by room.
    const glassBy = new Map();
    for (const opening of house.openings || []) {
      if (opening.wallId !== wall.id) continue;
      const glass = glassOf(opening);
      if (!glass) continue;
      const room = inside((Number(opening.offset) || 0) + (Number(opening.width) || 0) / 2);
      if (!room) continue;
      const area = (Number(opening.width) || 0) * glass.height;
      glassBy.set(room.id, (glassBy.get(room.id) || 0) + area);
      const entry = per.get(room.id);
      const shade = shadeByMonth(house, opening, wall, facing, glass, place.lat);
      entry.glassArea += area;
      entry.glassUA += area * settings.glass.u;
      entry.windows.push({ id: opening.id, area, azimuth: facing.azimuth, shade });
      for (let m = 0; m < 12; m += 1) {
        const kwh = wallSun(monthly, facing.azimuth, m) || 0;
        entry.sun[m] += area * settings.glass.shgc * FW * shade[m] * kwh * KWH_M2_TO_BTU_FT2;
      }
    }
    const r = wallR(wall);
    for (const [id, area] of gross) {
      const net = Math.max(0, area - (glassBy.get(id) || 0));
      const entry = per.get(id);
      if (r) {
        entry.wallUA += net / r;
        entry.wallArea += net;
      } else {
        const name = assemblyById[wall.assemblyId]?.name || wall.assemblyId || "unknown wall";
        unknown.set(name, (unknown.get(name) || 0) + net);
      }
    }
  }

  const floor = [...per.values()].reduce((sum, e) => sum + e.area, 0);
  const bedrooms = rooms.filter(isBedroom).length;
  const gainPerDay = floor ? 17900 + 23.8 * floor + 4104 * bedrooms : 0;
  const ventCfm = floor ? 0.01 * floor + 7.5 * (bedrooms + 1) : 0;
  const ventUA = ventCfm * 60 * AIR * (settings.ventilation === "hrv" ? 1 - HRV : 1);
  const achNat = settings.ach50 / 20;

  const balance = ({ ua, capacity, sun, internalPerDay }) => {
    const tauHours = ua > 0 ? capacity / 3600 / (ua * BTU_H_F_TO_W_K) : 0;
    const a = 1 + tauHours / 15;
    const months = MONTHS.map((label, m) => {
      const outF = monthly.tempF[m];
      const dt = Number.isFinite(outF) ? Math.max(0, settings.indoorF - outF) : 0;
      const loss = ua * dt * 24 * DAYS[m];
      const internal = internalPerDay * DAYS[m];
      const gains = sun[m] + internal;
      const gamma = loss > 0 ? gains / loss : (gains > 0 ? Infinity : 0);
      const eta = loss > 0 ? utilization(gamma, a) : 0;
      const used = Math.min(loss, eta * gains);
      return {
        label,
        outF,
        loss,
        sun: sun[m],
        internal,
        gamma,
        eta,
        sunUsed: gains > 0 ? used * (sun[m] / gains) : 0,
        internalUsed: gains > 0 ? used * (internal / gains) : 0,
        need: Math.max(0, loss - used),
        warm: gamma > 1,
      };
    });
    const sum = (key) => months.reduce((s, month) => s + month[key], 0);
    const loss = sum("loss");
    return {
      ua,
      tauHours,
      months,
      loss,
      sun: sum("sun"),
      sunUsed: sum("sunUsed"),
      internalUsed: sum("internalUsed"),
      need: sum("need"),
      sunShare: loss > 0 ? sum("sunUsed") / loss : 0,
      internalShare: loss > 0 ? sum("internalUsed") / loss : 0,
      warmMonths: months.filter((month) => month.warm).map((month) => month.label),
    };
  };

  const kwh = (btu) => btu / 3412.14;
  const roomResults = [];
  let houseUA = 0;
  let houseCapacity = 0;
  const houseSun = new Array(12).fill(0);
  for (const e of per.values()) {
    const share = floor ? e.area / floor : 0;
    const volume = e.area * plate;
    const parts = {
      walls: e.wallUA,
      glass: e.glassUA,
      ceiling: e.area / settings.ceilingR,
      floor: e.area / settings.floorR,
      air: volume * achNat * AIR,
      ventilation: ventUA * share,
    };
    const ua = Object.values(parts).reduce((s, v) => s + v, 0);
    const mass = massClass(house, e.room);
    const capacity = CAPACITY[mass] * e.area * FT2_TO_M2;
    const result = balance({ ua, capacity, sun: e.sun, internalPerDay: gainPerDay * share });
    houseUA += ua;
    houseCapacity += capacity;
    for (let m = 0; m < 12; m += 1) houseSun[m] += e.sun[m];
    roomResults.push({
      id: e.room.id,
      name: e.room.name,
      area: e.area,
      mass,
      parts,
      glassArea: e.glassArea,
      glassShare: e.area ? e.glassArea / e.area : 0,
      ...result,
      needKwh: kwh(result.need),
      needPerSqFt: e.area ? kwh(result.need) / e.area : 0,
    });
  }
  const whole = balance({ ua: houseUA, capacity: houseCapacity, sun: houseSun, internalPerDay: gainPerDay });
  const floorM2 = floor * FT2_TO_M2;
  return {
    settings,
    place,
    floor,
    bedrooms,
    achNat,
    ventCfm,
    rooms: roomResults,
    house: { ...whole, needKwh: kwh(whole.need), lossKwh: kwh(whole.loss), perM2: floorM2 ? kwh(whole.need) / floorM2 : 0, passiveLimitKwh: 15 * floorM2 },
    unknownWalls: [...unknown].map(([name, area]) => ({ name, area })),
    skipped,
  };
}

/**
 * Efficiency review: looks at a house and lists edits that would make it
 * use less energy, after the way Amory Lovins built his house in Snowmass
 * (no furnace at 7,100 ft) and the passive-house practice that followed it.
 * No DOM.
 *
 * Each edit is { id, title, summary, why, math: [lines], sources, targets,
 * apply(house) -> new house }. Applying is pure (it clones), so edits can be
 * shown, hidden, stacked, and accepted in any order. Each note is advice the
 * app can't draw as an edit (airtightness, window glass, pipe sizes).
 *
 * The math is the heat-loss arithmetic every energy course uses:
 *   heat lost per hour per °F (UA) = sum of area / R
 *   heat lost per year (Btu) = UA x 24 x heating degree days
 */
import { applyAssembly, cloneHouse, withHeader } from "../build/walls.js";
import { syncRooms } from "../build/rooms.js";
import { openingFits } from "../build/openings.js";
import { assemblyById } from "../build/catalog.js";
import { makeSkylight, refreshSkylight } from "../build/skylights.js";
import { roofAt } from "../build/roofShape.js";
import { rotateSelection, selectionSet, stretchSelection } from "../build/transform.js";
import { pruneJoins } from "../build/clips.js";
import { groundSlope } from "../site/lookup.js";
import { buildableRing } from "../site/design.js";
import { fixtureFromClick, fixtureSpec } from "../plumbing/design.js";
import { designPlace, eaveRangeFor, houseSolar, sideOf, wallFacing, climateClass } from "../sun/passive.js";
import { currentEaves, sunSideKey } from "../ui/solarPanel.js";
import { polygonArea } from "../lib/geom.js";
import { countsAsHeated } from "../build/areas.js";
import { formatFeetFine } from "../lib/format.js";

export const REVIEW_SOURCES = {
  lovinsNEW: { name: "Lovins, 'Not Efficient, Not Beautiful' (RMI): R-40 walls, R-60+ roof, R-5.3 windows, tight construction, heat recovery", url: "https://rmi.org/app/uploads/2017/05/RMI_Document_Repository_Public-Reprts_E91-10_NotEffNotBeautiful.pdf" },
  rmiWalls: { name: "RMI: Amory's private residence, walls (effective R-40)", url: "https://rmi.org/?p=17459" },
  rmiGlass: { name: "RMI: Amory's private residence, 2005–09 reglazing (center-of-glass R-12.5 and R-20)", url: "https://rmi.org/about/office-locations/amory-private-residence/exterior/" },
  lovinsAps: { name: "Lovins, 'Integrative Design for Radical Energy Efficiency' (APS News, 2020)", url: "https://www.aps.org/apsnews/2020/01/the-back-page" },
  motherRmi: { name: "Mother Earth News: Rocky Mountain Institute tour (R-60 ceiling, R-40 walls, under 0.2 air changes per hour)", url: "https://www.motherearthnews.com/sustainable-living/green-homes/rocky-mountain-institute-tour-zmaz84jazloeck/" },
  psuHeatLoss: { name: "Penn State EGEE 102: Calculating annual heat loss (area x HDD x 24 / R)", url: "https://www.e-education.psu.edu/egee102/print/book/export/html/2078" },
  passiveHouse: { name: "Passive house (Passivhaus) criteria: 15 kWh/m² a year heating, 0.6 air changes per hour at 50 Pa", url: "https://en.wikipedia.org/wiki/Passive_house" },
  rammedR: { name: "Mother Earth News: Building rammed earth homes (about R-0.25 per inch)", url: "https://www.motherearthnews.com/sustainable-living/green-homes/building-rammed-earth-homes-zmaz96amzgoe/" },
  hempR: { name: "Hemp and Block: hempcrete about R-2 per inch (the value this app already uses; tests range R-1.9 to 2.5)", url: "https://hempandblock.com/product/hempcrete-blocks/" },
  wsecCeiling: { name: "2021 WSEC-R, WAC 51-11R-40213 Table R402.1.3 (Climate Zone 5 and Marine 4): ceiling R-60, floor R-30", url: "https://app.leg.wa.gov/wac/default.aspx?cite=51-11R-40213" },
  massRule: { name: "GreenBuildingAdvisor: passive solar mass rules of thumb (150 lb of masonry per sq ft of south glass; 4 in. brick pavers store 9 Btu/°F per sq ft)", url: "https://www.greenbuildingadvisor.com/question/what-is-the-the-thermal-mass-heat-storage-capacity-of-1-2-inch-of-sheet-rock" },
  solar7: { name: "Solar365: the 7% rule for direct-gain glass", url: "https://solar365.com/node/15183" },
  daylight: { name: "Daylight rules of thumb examined (ASEE): useful light to about 2.5 x the window head height", url: "https://peer.asee.org/daylight-rules-of-thumb-experimentally-examined.pdf" },
  klein: { name: "Gary Klein: time-to-tap and volume-until-hot (about 2 x the pipe volume comes out before hot water)", url: "https://phius.org/sites/default/files/2022-06/Gary%20Klein%20-%20Why%20Your%20Shower%20Feels%20Wimpy%20v2a.pdf" },
  pexVolume: { name: "GreenBuildingAdvisor: 50 ft of 1/2 in. PEX holds 0.52 gallons", url: "https://greenbuildingadvisor.com/question/plumbing-home-run-remote-manifold-or-other-design" },
  corePlumbing: { name: "PNNL Building America: core and manifold plumbing", url: "https://basc.pnnl.gov/resource-guides/core-and-manifold-plumbing" },
  lovinsGuide: { name: "RMI: Lovins home visitor's guide (2007): 8,700 °F-days, ~99% passive solar heat, R-40 walls, R-60 to R-80 roof, ~1 million lb of mass, north wall bermed", url: "https://rmi.org/app/uploads/2017/04/Locations_LovinsHome_Visitors_Guide_2007-1.pdf" },
  lovins10xE: { name: "RMI: Lovins GreenHome 1.0, Factor Ten Engineering case study (2010): extra insulation and windows paid for by leaving out the furnace and ducts", url: "https://rmi.org/app/uploads/2017/05/RMI_Document_Repository_Public-Reprts_2010-15_LovinsGreenHomeCase.pdf" },
  earthFloor: { name: "Resilience.org: Earthen floors — heat capacity similar to concrete, a natural thermal battery in front of south glass", url: "https://www.resilience.org/stories/2015-06-01/earthern-floors-why-how-and-where/" },
  compact: { name: "Virginia Tech Extension: what the shape of a house has to do with energy (compact shapes have less skin and use less material)", url: "https://pubs.ext.vt.edu/2901/2901-9013.html" },
  formFactor: { name: "NHBC Foundation: The challenge of shape and form (simple compact plans lose less heat and can cost less to build)", url: "https://www.nhbc.co.uk/binaries/content/assets/nhbc/foundation/the-challenge-of-shape-and-form.pdf" },
  elongate: { name: "UFGS 3-440-03 passive solar criteria: elongate east-west, aspect ratio at least 5/3", url: "https://ufgscriteria.tpub.com/3_440_03/3_440_030038.htm" },
  gbaPassive: { name: "GreenBuildingAdvisor: cost-effective passive solar design (stretch east-west, after a tight, well-insulated envelope)", url: "https://greenbuildingadvisor.com/article/cost-effective-passive-solar-design" },
  twoFoot: { name: "U.S. DOE Energy Saver: advanced house framing — design on two-foot modules to cut waste and labor", url: "https://www.energy.gov/energysaver/advanced-house-framing" },
  clayPlaster: { name: "Endeavour Centre materials encyclopedia: clay and earthen plaster, used over natural walls or wooden lath", url: "https://endeavourcentre.org/resources-for-building-green/free-encyclopedia-of-sustainable-building-materials/cladding/12759-2/" },
  dnrParcels: { name: "WA DNR statewide parcels (the lot outline)", url: "https://gis.dnr.wa.gov/site2/rest/services/Public_Forest_Practices/WADNR_PUBLIC_OCIO_Parcels/MapServer/0" },
  usgsElevation: { name: "USGS 3DEP Elevation Point Query Service (ground heights)", url: "https://epqs.nationalmap.gov/v1/json" },
  darcy: { name: "Darcy–Weisbach equation: at a set flow, friction loss grows as length / diameter^5", url: "https://en.wikipedia.org/wiki/Darcy%E2%80%93Weisbach_equation" },
};

const THICK_ID = "hempcrete-exterior-thick";
const R_RAMMED_PER_INCH = 0.25;
const HEMP_R_PER_INCH = 2;
const PEX_HALF_GAL_PER_FT = 0.52 / 50;
const SHOWER_GPM = 2;
// Natural materials only (Sophie's rule): earth, stone, wood, hemp, straw, clay, lime, fired clay, glass,
// and a little cement for footings or stabilized rammed earth. No concrete floors, gypsum board, or foam.
const HEAVY_FLOORS = new Set(["earth", "stone", "tile", "concrete"]);
const CLAY_PARTITION = "clay-plaster-partition";

const ft = (n) => formatFeetFine(n).construction;
const round = (n, d = 0) => {
  const k = 10 ** d;
  return Math.round(n * k) / k;
};
const fmt = (n) => round(n).toLocaleString("en-US");
const wallLength = (wall) => Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);

/** R-value of an outside wall from its assembly, or null when nothing published fits. */
export function wallR(wall) {
  const assembly = assemblyById[wall.assemblyId];
  if (!assembly) return null;
  const hemp = assembly.layers?.find((layer) => layer.name === "hempcrete");
  if (hemp) return hemp.thickness * 12 * HEMP_R_PER_INCH;
  if (assembly.renderAssembly === "rammed-earth") return assembly.thickness * 12 * R_RAMMED_PER_INCH;
  return null;
}

function heatedRooms(house, visible) {
  return (house.rooms || []).filter((room) => countsAsHeated(room) && room.polygon?.length >= 3 && visible(room.phase));
}

function openingArea(house, wall) {
  return (house.openings || []).filter((o) => o.wallId === wall.id).reduce((sum, o) => sum + o.width * (o.height || 0), 0);
}

function netWallArea(house, wall) {
  const height = Number(wall.height) || Number(house.roof?.plateHeight) || 10;
  return Math.max(0, wallLength(wall) * height - openingArea(house, wall));
}

/** Yearly Btu and therms for a change in UA, when the climate's degree days are known. */
function yearly(dUA, hdd) {
  if (!Number.isFinite(hdd)) return null;
  const btu = dUA * 24 * hdd;
  return { btu, kwh: btu / 3412.14, therms: btu / 100000 };
}

function yearlyLine(dUA, hdd) {
  const y = yearly(dUA, hdd);
  if (!y) return "Set the place in the Solar tool to turn this into a yearly number (it needs the heating degree days).";
  return `Per year: ${fmt(dUA)} × 24 h × ${fmt(hdd)} degree days = ${fmt(y.btu)} Btu ≈ ${fmt(y.kwh)} kWh of heat.`;
}

/**
 * The review. `visible(phase)` hides later phases when the view does;
 * `full` matches the Full house view. Returns { edits, notes, place, hdd }.
 */
export function reviewHouse(house, { full = true, visible = () => true } = {}) {
  const place = designPlace(house);
  const hdd = Number(house?.solar?.climate?.hdd65);
  const ctx = { house, full, visible, place, hdd: Number.isFinite(hdd) ? hdd : null };
  const edits = [
    longAxisEdit(ctx),
    stretchEdit(ctx),
    jogEdit(ctx),
    wallsEdit(ctx, "hempcrete-exterior", "walls-r40"),
    wallsEdit(ctx, "rammed-earth-exterior", "rammed-inside"),
    moduleEdit(ctx),
    ceilingEdit(ctx),
    eaveEdit(ctx),
    southGlassEdit(ctx),
    massEdit(ctx),
    skylightEdit(ctx),
    heaterEdit(ctx),
    turnEdit(ctx),
    naturalPartitionEdit(ctx),
    naturalFloorEdit(ctx),
  ].filter(Boolean);
  const notes = [landNote(ctx), bermNote(ctx), airNote(ctx), windowNote(ctx), pipeNote(ctx), deepRoomNote(ctx), shaftNote(ctx), foundationNote(ctx)].filter(Boolean);
  return { edits, notes, place, hdd: ctx.hdd, shape: shapeReport(house, ctx), lot: lotReport(house) };
}

/** Apply edits in order to a copy of the house. */
export function applyEdits(house, edits) {
  let next = house;
  for (const edit of edits) next = edit.apply(next);
  return next;
}

// ---------------------------------------------------------------- walls

function outsideWalls(ctx, assemblyId) {
  return (ctx.house.walls || []).filter((wall) => wall.assemblyId === assemblyId && ctx.visible(wall.phase) && wallFacing(ctx.house, wall, ctx.full).exterior);
}

function wallsEdit(ctx, fromId, id) {
  const walls = outsideWalls(ctx, fromId);
  if (!walls.length || !assemblyById[THICK_ID]) return null;
  const rOld = wallR(walls[0]);
  const rNew = Math.round(wallR({ assemblyId: THICK_ID }));
  if (!rOld || !rNew || rOld >= rNew) return null;
  const area = walls.reduce((sum, wall) => sum + netWallArea(ctx.house, wall), 0);
  const uaOld = area / rOld;
  const uaNew = area / rNew;
  const rammed = fromId.startsWith("rammed");
  const ids = new Set(walls.map((wall) => wall.id));
  return {
    id,
    title: rammed ? "Keep rammed earth inside; wrap the outside in R-40 hempcrete" : "Thicken the outside walls to R-40 hempcrete",
    summary: rammed
      ? `${walls.length} outside rammed-earth wall${walls.length === 1 ? "" : "s"} (about R-${round(rOld, 1)}) become 20 in. hempcrete (R-${rNew}).`
      : `${walls.length} outside wall${walls.length === 1 ? "" : "s"} go from ${round(walls[0].thickness * 12)} in. hempcrete (R-${round(rOld)}) to 20 in. (R-${rNew}).`,
    why: rammed
      ? "Rammed earth stores heat but barely insulates: about R-0.25 per inch, so 18 in. is only about R-4.5. Lovins put his mass inside the insulation, where it soaks up sun and gives it back, and wrapped the outside in R-40. Keep rammed earth for inside walls that get winter sun."
      : "Lovins' house runs with no furnace at -47 °F because the heat can't get out: R-40 walls and an R-60+ roof. Heat loss through a wall is its area divided by its R-value, so doubling the R halves the loss.",
    math: [
      `Net wall area (minus doors and windows): ${fmt(area)} sq ft.`,
      `Heat loss now: ${fmt(area)} / R-${round(rOld, 1)} = ${fmt(uaOld)} Btu per hour per °F.`,
      `After: ${fmt(area)} / R-${rNew} = ${fmt(uaNew)} Btu per hour per °F (${Math.round((1 - uaNew / uaOld) * 100)}% less through these walls).`,
      yearlyLine(uaOld - uaNew, ctx.hdd),
      "The walls get thicker (they grow about equally inside and out), so rooms lose a little floor.",
    ],
    sources: rammed ? ["rammedR", "rmiWalls", "lovinsNEW", "psuHeatLoss"] : ["hempR", "rmiWalls", "lovinsNEW", "psuHeatLoss"],
    targets: { walls: [...ids] },
    apply(house) {
      const next = cloneHouse(house);
      next.walls = next.walls.map((wall) => (ids.has(wall.id) ? applyAssembly(wall, THICK_ID) : wall));
      return syncRooms(next);
    },
  };
}

// ---------------------------------------------------------------- ceiling

function ceilingEdit(ctx) {
  const rooms = heatedRooms(ctx.house, ctx.visible);
  if (!rooms.length) return null;
  const ceiling = Number(ctx.house.energy?.ceilingR);
  const floor = Number(ctx.house.energy?.floorR);
  if (ceiling >= 60 && floor >= 30) return null;
  const area = rooms.reduce((sum, room) => sum + Math.abs(polygonArea(room.polygon)), 0);
  const before = Number.isFinite(ceiling) && ceiling > 0 ? ceiling : 30;
  return {
    id: "ceiling-r60",
    title: "Insulate the roof to R-60 (and the floor to R-30)",
    summary: Number.isFinite(ceiling) && ceiling > 0 ? `Ceiling R-${ceiling} → R-60; floor R-${Number.isFinite(floor) ? floor : "?"} → R-30.` : "Records ceiling R-60 and floor R-30 for this house.",
    why: "Warm air rises, so the roof is the biggest hole in most houses. Lovins used an R-60+ roof; Washington's energy code asks for R-60 ceilings and R-30 floors. The app records the numbers; the plan doesn't draw the insulation.",
    math: [
      `Ceiling area ≈ heated floor ${fmt(area)} sq ft.`,
      `At R-${before}${Number.isFinite(ceiling) && ceiling > 0 ? " (now)" : " (for comparison)"}: ${fmt(area / before)} Btu/h·°F. At R-60: ${fmt(area / 60)} Btu/h·°F.`,
      yearlyLine(area / before - area / 60, ctx.hdd),
    ],
    sources: ["wsecCeiling", "lovinsNEW", "motherRmi", "psuHeatLoss"],
    targets: { rooms: rooms.map((room) => room.id) },
    apply(house) {
      const next = cloneHouse(house);
      next.energy = { ...(next.energy || {}), ceilingR: Math.max(60, Number(next.energy?.ceilingR) || 0), floorR: Math.max(30, Number(next.energy?.floorR) || 0) };
      return next;
    },
  };
}

// ---------------------------------------------------------------- sun

function sunWindows(ctx) {
  if (!ctx.place) return { summary: null, walls: [] };
  const summary = houseSolar(ctx.house, ctx.place, { full: ctx.full, phaseVisible: ctx.visible });
  const walls = (ctx.house.walls || []).filter((wall) => ctx.visible(wall.phase) && wallFacing(ctx.house, wall, ctx.full).exterior
    && summary?.windows.some((info) => info.wall.id === wall.id && info.side === "sun"));
  return { summary, walls };
}

function eaveEdit(ctx) {
  const { walls } = sunWindows(ctx);
  if (!walls.length) return null;
  const climate = climateClass(ctx.house);
  const range = eaveRangeFor(ctx.house, ctx.place, walls, { full: ctx.full, climate });
  if (!range?.ok) return null;
  const side = sunSideKey(ctx.place);
  const now = currentEaves(ctx.house, ctx.full)[side];
  if (Number.isFinite(now) && now >= range.min - 0.05 && now <= range.max + 0.05) return null;
  const depth = Math.ceil(range.min * 12) / 12;
  return {
    id: "sun-eave",
    title: `Set the ${side} eave to ${ft(depth)} so winter sun gets in and summer sun doesn't`,
    summary: `${side[0].toUpperCase()}${side.slice(1)} eave ${Number.isFinite(now) ? ft(now) : "unset"} → ${ft(depth)}.`,
    why: "In Lovins' house the low winter sun reaches deep inside while the high summer sun is kept out by the building's shape. An eave does the same for ordinary windows: the shadow line on the glass is the eave height minus its depth times the tangent of the sun's angle.",
    math: [
      `Shadow line = eave height − depth × tan(noon sun angle, measured across the wall).`,
      `For these windows the eave works from ${ft(range.min)} (summer shade) to ${ft(range.max)} (still full winter sun).`,
      `The shortest that meets summer keeps the most winter sun: ${ft(depth)}.`,
    ],
    sources: ["lovinsAps"],
    targets: { walls: walls.map((wall) => wall.id) },
    apply(house) {
      const next = cloneHouse(house);
      next.roof = { ...next.roof, eaves: { ...currentEaves(house, ctx.full), [side]: depth } };
      for (const item of next.skylights || []) refreshSkylight(next, item);
      return next;
    },
  };
}

function southGlassEdit(ctx) {
  const { summary } = sunWindows(ctx);
  if (!summary || summary.floor <= 0 || summary.sunShare >= 0.07) return null;
  const goal = 0.07 * summary.floor;
  let have = summary.glass.sun;
  const adds = [];
  const openings = [...(ctx.house.openings || [])];
  for (const room of heatedRooms(ctx.house, ctx.visible)) {
    if (have >= goal) break;
    for (const wall of ctx.house.walls || []) {
      if (have >= goal) break;
      if (!ctx.visible(wall.phase)) continue;
      const facing = wallFacing(ctx.house, wall, ctx.full);
      if (!facing.exterior || sideOf(facing.azimuth, ctx.place.lat) !== "sun") continue;
      const stretch = wallStretch(wall, room);
      if (!stretch) continue;
      if (openings.some((o) => o.wallId === wall.id && o.type === "window" && o.offset < stretch[1] && o.offset + o.width > stretch[0])) continue;
      const span = stretch[1] - stretch[0];
      const width = Math.min(6, Math.floor((span - 3) * 2) / 2);
      if (width < 3) continue;
      const offset = Math.round((stretch[0] + (span - width) / 2) * 4) / 4;
      if (!openingFits(wall, openings, offset, width)) continue;
      const opening = withHeader({ id: `win-sun-${room.id}-${wall.id}`, wallId: wall.id, type: "window", offset, width, height: 5, sill: 2, phase: wall.phase });
      openings.push(opening);
      adds.push({ opening, room });
      have += width * 5;
    }
  }
  if (!adds.length) return null;
  return {
    id: "south-glass",
    title: "Add sun-side windows to collect winter heat",
    summary: `${adds.length} new window${adds.length === 1 ? "" : "s"} on sun-side walls; sun-side glass ${(summary.sunShare * 100).toFixed(1)}% → ${((have / summary.floor) * 100).toFixed(1)}% of the floor.`,
    why: "Lovins' house is heated by sun coming through its south windows and stored in the floor and walls. A rule of thumb for direct gain: sun-side glass of about 7% of the floor needs no extra mass; more needs mass to keep from overheating.",
    math: [
      `Heated floor: ${fmt(summary.floor)} sq ft. Sun-side glass now: ${fmt(summary.glass.sun)} sq ft (${(summary.sunShare * 100).toFixed(1)}%).`,
      `Goal 7%: ${fmt(goal)} sq ft. Added: ${adds.map((item) => `${ft(item.opening.width)} × 5 ft in ${item.room.name}`).join(", ")}.`,
    ],
    sources: ["solar7", "lovinsAps"],
    targets: { walls: adds.map((item) => item.opening.wallId) },
    apply(house) {
      const next = cloneHouse(house);
      next.openings = [...(next.openings || [])];
      for (const { opening } of adds) {
        const wall = next.walls.find((item) => item.id === opening.wallId);
        if (wall && openingFits(wall, next.openings, opening.offset, opening.width) && !next.openings.some((o) => o.id === opening.id)) next.openings.push({ ...opening });
      }
      return next;
    },
  };
}

/** Where an opening's middle sits on its wall centerline. */
function openingPoint(wall, opening) {
  const length = wallLength(wall) || 1;
  const t = (opening.offset + opening.width / 2) / length;
  return { x: wall.start.x + (wall.end.x - wall.start.x) * t, y: wall.start.y + (wall.end.y - wall.start.y) * t };
}

/** The stretch of a wall that runs along a room: [from, to] in feet from the wall's start, or null. */
function wallStretch(wall, room) {
  const length = wallLength(wall);
  if (!length) return null;
  const ux = (wall.end.x - wall.start.x) / length;
  const uy = (wall.end.y - wall.start.y) / length;
  const reach = (Number(wall.thickness) || 1) / 2 + 0.35;
  const ts = [];
  for (const p of room.polygon) {
    const dx = p.x - wall.start.x;
    const dy = p.y - wall.start.y;
    if (Math.abs(dx * uy - dy * ux) <= reach) ts.push(dx * ux + dy * uy);
  }
  if (ts.length < 2) return null;
  const from = Math.max(0, Math.min(...ts));
  const to = Math.min(length, Math.max(...ts));
  return to - from > 0.5 ? [from, to] : null;
}

function touchesRoom(wall, room, at = null) {
  const mid = at || { x: (wall.start.x + wall.end.x) / 2, y: (wall.start.y + wall.end.y) / 2 };
  const ring = room.polygon;
  let best = Infinity;
  for (let i = 0; i < ring.length; i += 1) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((mid.x - a.x) * dx + (mid.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(mid.x - (a.x + dx * t), mid.y - (a.y + dy * t)));
  }
  return best <= (Number(wall.thickness) || 1) / 2 + 0.35;
}

function massEdit(ctx) {
  const { summary } = sunWindows(ctx);
  if (!summary) return null;
  const sunny = new Map();
  for (const info of summary.windows) {
    if (info.side !== "sun") continue;
    for (const room of heatedRooms(ctx.house, ctx.visible)) {
      if (touchesRoom(info.wall, room, openingPoint(info.wall, info.opening))) sunny.set(room.id, (sunny.get(room.id) || 0) + info.opening.width * info.glass.height);
    }
  }
  const rooms = heatedRooms(ctx.house, ctx.visible).filter((room) => sunny.has(room.id) && !HEAVY_FLOORS.has(room.finish));
  if (!rooms.length) return null;
  const glass = rooms.reduce((sum, room) => sum + sunny.get(room.id), 0);
  const floor = rooms.reduce((sum, room) => sum + Math.abs(polygonArea(room.polygon)), 0);
  const ids = new Set(rooms.map((room) => room.id));
  return {
    id: "mass-floors",
    title: "Give the sunny rooms an earthen floor to store the heat",
    summary: `${rooms.map((room) => room.name).join(", ")}: ${rooms[0].finish || "wood"} → earthen floor.`,
    why: "Lovins stores the day's sun in about a million pounds of masonry, slab, and earth, so the house coasts through cloudy weeks. His slab is concrete; an earthen (poured adobe) floor does the same job from natural clay, sand, and straw, and stores heat about as well as concrete. A wood floor in a sunny room gives the heat straight back to the air and overheats; a heavy floor soaks it up and gives it back at night.",
    math: [
      `Sun-side glass in these rooms: ${fmt(glass)} sq ft. Rule of thumb: 150 lb of masonry per sq ft of glass = ${fmt(glass * 150)} lb of mass.`,
      `Earthen floor in these rooms: ${fmt(floor)} sq ft. Fired tile or stone on top also count as mass.`,
    ],
    sources: ["massRule", "earthFloor", "lovinsGuide"],
    targets: { rooms: [...ids] },
    apply(house) {
      const next = cloneHouse(house);
      next.rooms = next.rooms.map((room) => (ids.has(room.id) ? { ...room, finish: "earth" } : room));
      return next;
    },
  };
}

// ---------------------------------------------------------------- daylight

function roomHasGlass(house, room, full) {
  return (house.openings || []).some((o) => {
    if (o.type !== "window" && !(o.type === "door" && ["sliding", "folding"].includes(o.style))) return false;
    const wall = (house.walls || []).find((w) => w.id === o.wallId);
    return wall && touchesRoom(wall, room, openingPoint(wall, o)) && wallFacing(house, wall, full).exterior;
  });
}

function centroid(polygon) {
  let x = 0;
  let y = 0;
  for (const p of polygon) { x += p.x; y += p.y; }
  return { x: x / polygon.length, y: y / polygon.length };
}

function skylightEdit(ctx) {
  const adds = [];
  for (const room of heatedRooms(ctx.house, ctx.visible)) {
    const area = Math.abs(polygonArea(room.polygon));
    if (area < 30) continue;
    // Rooms that should stay dark, cool, or sealed don't get a hole in the roof.
    if (/closet|wardrobe|steam|sauna|cool cupboard|pantry|storage|mechanical|gwang|gotgan|cellar|patio|porch|veranda|garage|carport/i.test(room.name || "")) continue;
    if (roomHasGlass(ctx.house, room, ctx.full)) continue;
    if ((ctx.house.skylights || []).some((s) => s.roomId === room.id)) continue;
    const at = centroid(room.polygon);
    const model = area > 120 ? "M04" : "C01";
    if (!roofAt(ctx.house, at, ctx.full)) continue;
    adds.push({ room, at, model });
  }
  if (!adds.length) return null;
  return {
    id: "daylight",
    title: "Bring daylight into rooms with no window",
    summary: `A skylight in ${adds.map((item) => item.room.name).join(", ")}.`,
    why: "Lovins lit his dark hallway with light tubes borrowing sun from the roof, and almost every room sees plants and sky. Rooms with no window need electric light all day. A small skylight (or a light tube, which needs a smaller hole in the roof) does the job for free.",
    math: [
      "A side window lights a room to about 2.5 times its head height; these rooms have no window at all.",
      ...adds.map((item) => `${item.room.name}: VELUX ${item.model} in the middle of the room.`),
    ],
    sources: ["daylight", "lovinsAps"],
    targets: { rooms: adds.map((item) => item.room.id) },
    apply(house) {
      const next = cloneHouse(house);
      next.skylights = [...(next.skylights || [])];
      for (const item of adds) {
        if (next.skylights.some((s) => s.roomId === item.room.id)) continue;
        next.skylights.push(makeSkylight(next, item.at, item.model, `skylight-review-${item.room.id}`));
      }
      return next;
    },
  };
}

// ---------------------------------------------------------------- hot water

function hotFixtures(house, visible) {
  return (house.plumbing?.fixtures || []).filter((f) => !f.ghost && visible(f.phase) && f.kind !== "water-heater" && fixtureSpec(f.kind)?.hot > 0);
}

const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

function waitSeconds(feet) {
  return (2 * feet * PEX_HALF_GAL_PER_FT / SHOWER_GPM) * 60;
}

function heaterEdit(ctx) {
  const heater = (ctx.house.plumbing?.fixtures || []).find((f) => f.kind === "water-heater" && !f.ghost);
  const hot = hotFixtures(ctx.house, ctx.visible);
  if (!heater || hot.length < 2) return null;
  const total = (p) => hot.reduce((sum, f) => sum + manhattan(p, f), 0);
  const now = total(heater);
  // Try each hot fixture's spot and the middle of them all; keep the best that lands on a wall.
  const mid = { x: hot.reduce((s, f) => s + f.x, 0) / hot.length, y: hot.reduce((s, f) => s + f.y, 0) / hot.length };
  let best = null;
  for (const p of [mid, ...hot.map((f) => ({ x: f.x, y: f.y }))]) {
    const placed = fixtureFromClick(ctx.house, p, "water-heater");
    if (!placed?.wallId) continue;
    const t = total(placed);
    if (!best || t < best.total) best = { placed, total: t };
  }
  if (!best || best.total > now * 0.75) return null;
  const worstNow = Math.max(...hot.map((f) => manhattan(heater, f)));
  const worstAfter = Math.max(...hot.map((f) => manhattan(best.placed, f)));
  return {
    id: "heater-core",
    title: "Move the water heater into the middle of the hot taps",
    summary: `Hot pipe ${fmt(now)} ft → ${fmt(best.total)} ft; the longest wait ${round(waitSeconds(worstNow))} s → ${round(waitSeconds(worstAfter))} s.`,
    why: "Lovins saved 97% of his pumping energy with short, fat, straight pipes, and gets most of his hot water from sun stored right under the bedroom. Every foot of hot pipe holds water that goes cold and is run down the drain while you wait. Put the heater in the middle of the taps that use it.",
    math: [
      `Hot pipe, measured along the walls: now ${fmt(now)} ft, after ${fmt(best.total)} ft.`,
      `1/2 in. PEX holds about ${PEX_HALF_GAL_PER_FT.toFixed(4)} gal per ft, and about 2× the pipe volume runs out before hot water arrives.`,
      `Longest run ${fmt(worstNow)} ft → about ${round(waitSeconds(worstNow))} s at ${SHOWER_GPM} gpm; after, ${fmt(worstAfter)} ft → about ${round(waitSeconds(worstAfter))} s.`,
    ],
    sources: ["klein", "pexVolume", "corePlumbing", "lovinsAps"],
    targets: { points: [{ x: heater.x, y: heater.y }, { x: best.placed.x, y: best.placed.y }] },
    apply(house) {
      const next = cloneHouse(house);
      next.plumbing.fixtures = next.plumbing.fixtures.map((f) => (f.id === heater.id ? { ...best.placed, id: f.id, heaterType: f.heaterType, phase: f.phase } : f));
      return next;
    },
  };
}

// ---------------------------------------------------------------- orientation

function turnEdit(ctx) {
  if (!ctx.place) return null;
  const summary = houseSolar(ctx.house, ctx.place, { full: ctx.full, phaseVisible: ctx.visible });
  if (!summary || summary.offSouth === null || summary.offSouth <= 15) return null;
  // The longest sun-side wall's facing, signed: positive means it faces west of the equator.
  let longest = null;
  for (const wall of ctx.house.walls || []) {
    if (!ctx.visible(wall.phase)) continue;
    const facing = wallFacing(ctx.house, wall, ctx.full);
    if (!facing.exterior || sideOf(facing.azimuth, ctx.place.lat) !== "sun") continue;
    const length = wallLength(wall);
    if (!longest || length > longest.length) longest = { length, facing };
  }
  if (!longest) return null;
  const equator = ctx.place.lat >= 0 ? 180 : 0;
  const off = ((((longest.facing.azimuth - equator) % 360) + 540) % 360) - 180;
  const picks = [
    ...(ctx.house.walls || []).map((w) => ({ type: "wall", id: w.id })),
    ...(ctx.house.rooms || []).map((r) => ({ type: "room", id: r.id })),
  ];
  return {
    id: "face-south",
    title: `Turn the house ${Math.abs(round(off))}° so its long side faces ${equator === 180 ? "south" : "north"}`,
    summary: `The long sun-side wall faces ${round(off)}° off; it should be within 15°.`,
    why: "Lovins' house is oriented to the sun for light and heat. A long wall facing the equator catches the most low winter sun and the least hot low summer sun from the east and west.",
    math: [
      `Long sun-side wall faces azimuth ${round(longest.facing.azimuth)}°; due ${equator === 180 ? "south" : "north"} is ${equator}°.`,
      "Within about 15° of due south loses little winter sun.",
    ],
    sources: ["lovinsAps"],
    targets: { walls: (ctx.house.walls || []).map((w) => w.id) },
    apply(house) {
      const set = selectionSet(house, picks);
      // Plan turns are counter-clockwise; azimuth runs clockwise, so turning by `off` brings it back.
      return rotateSelection(house, set, off, null, { detach: false }).house;
    },
  };
}

// ---------------------------------------------------------------- notes

function airNote(ctx) {
  const rooms = heatedRooms(ctx.house, ctx.visible);
  if (!rooms.length) return null;
  const floor = rooms.reduce((sum, room) => sum + Math.abs(polygonArea(room.polygon)), 0);
  const height = Number(ctx.house.roof?.plateHeight) || 10;
  const volume = floor * height;
  return {
    id: "airtight",
    title: "Build it airtight, then bring fresh air in through a heat exchanger",
    why: "Lovins' house leaks less than 0.2 air changes an hour, and his heat-recovery ventilator warms the incoming air with the outgoing air. The passive-house target is 0.6 air changes an hour or less under a 50 Pa blower-door test.",
    math: [
      `This house holds about ${fmt(volume)} cu ft of air. Air carries about 0.018 Btu per cu ft per °F.`,
      `Every 0.1 air change an hour lost costs ${fmt(volume * 0.1 * 0.018)} Btu/h·°F; ${yearly(volume * 0.1 * 0.018, ctx.hdd) ? `${fmt(yearly(volume * 0.1 * 0.018, ctx.hdd).kwh)} kWh a year here.` : "set the place to see it per year."}`,
    ],
    sources: ["motherRmi", "passiveHouse", "lovinsNEW"],
  };
}

function windowNote(ctx) {
  const area = (ctx.house.openings || []).filter((o) => o.type === "window").reduce((sum, o) => sum + o.width * (o.height || 0), 0);
  if (!area) return null;
  return {
    id: "superwindows",
    title: "Buy the best glass you can: windows are the weakest part of the wall",
    why: "Lovins' 1983 windows were R-5.3; his 2009 glass is R-12.5 at the center. Even R-5.3 glass loses about 7 times more heat per sq ft than an R-40 wall, so window quality matters more than almost anything else on the plan. The app doesn't store a window's R-value yet.",
    math: [
      `Windows on the plan: ${fmt(area)} sq ft.`,
      `At R-5.3: ${fmt(area / 5.3)} Btu/h·°F. At R-12.5: ${fmt(area / 12.5)} Btu/h·°F. The same area of R-40 wall: ${fmt(area / 40)}.`,
    ],
    sources: ["lovinsNEW", "rmiGlass"],
  };
}

function pipeNote(ctx) {
  if (!hotFixtures(ctx.house, ctx.visible).length) return null;
  return {
    id: "fat-pipes",
    title: "Short, fat, straight pipes with gentle bends",
    why: "Lovins redesigned his heating loop with fatter pipes, full-port valves, and two 45° sweeps instead of each elbow, and went from seven pumps (2,340 W) to one 43 W pump. Friction falls steeply with pipe size: at a set flow it goes as length over diameter to the fifth power. For hot water to the taps, keep runs short so the wait stays under about 10 seconds.",
    math: [
      "At the same flow, doubling the diameter cuts friction to about 1/32 (2⁵).",
      "Keep the pipe from the heater to each tap to less than about 5 seconds of water.",
    ],
    sources: ["darcy", "klein", "lovinsAps"],
  };
}

function deepRoomNote(ctx) {
  const deep = [];
  for (const room of heatedRooms(ctx.house, ctx.visible)) {
    const windows = (ctx.house.openings || []).filter((o) => o.type === "window").map((o) => ({ o, wall: (ctx.house.walls || []).find((w) => w.id === o.wallId) })).filter((x) => x.wall && touchesRoom(x.wall, room, openingPoint(x.wall, x.o)));
    if (!windows.length) continue;
    const xs = room.polygon.map((p) => p.x);
    const ys = room.polygon.map((p) => p.y);
    const head = Math.max(...windows.map((x) => (x.o.sill || 0) + (x.o.height || 0)));
    // Depth away from the window walls: the room's longer side, as a rough check.
    const across = windows.every((x) => Math.abs(x.wall.end.y - x.wall.start.y) < 0.01) ? Math.max(...ys) - Math.min(...ys) : windows.every((x) => Math.abs(x.wall.end.x - x.wall.start.x) < 0.01) ? Math.max(...xs) - Math.min(...xs) : null;
    if (across && across > 2.5 * head + 0.5) deep.push(`${room.name}: ${ft(across)} deep, windows reach about ${ft(2.5 * head)}`);
  }
  if (!deep.length) return null;
  return {
    id: "deep-rooms",
    title: "Some rooms are deeper than their windows can light",
    why: "A side window lights a room to about 2.5 times the height of its top. Past that, the back of the room needs a skylight, a light tube, a window on another side, or a higher window.",
    math: deep,
    sources: ["daylight"],
  };
}

// ---------------------------------------------------------------- shape (keeps the rooms and who they touch)

function exteriorWalls(house, ctx) {
  return (house.walls || []).filter((wall) => ctx.visible(wall.phase) && wallFacing(house, wall, ctx.full).exterior);
}

function boxOf(walls, outer) {
  if (!walls.length) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const wall of walls) {
    const t = outer ? (Number(wall.thickness) || 0) / 2 : 0;
    for (const p of [wall.start, wall.end]) {
      minX = Math.min(minX, p.x - t); maxX = Math.max(maxX, p.x + t);
      minY = Math.min(minY, p.y - t); maxY = Math.max(maxY, p.y + t);
    }
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, d: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

function segDist(p, wall) {
  const a = wall.start;
  const b = wall.end;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

/** Does this end of `a` meet wall `b` (at b's centerline, face, or end)? Walls here butt into each other. */
function meets(p, b) {
  return segDist(p, b) <= (Number(b.thickness) || 1) / 2 + 0.1;
}

function parallel(a, b) {
  const da = Math.atan2(a.end.y - a.start.y, a.end.x - a.start.x);
  const db = Math.atan2(b.end.y - b.start.y, b.end.x - b.start.x);
  return Math.abs(Math.sin(da - db)) < 0.05;
}

function cornerCount(walls) {
  let corners = 0;
  for (let i = 0; i < walls.length; i += 1) {
    for (let j = i + 1; j < walls.length; j += 1) {
      const a = walls[i];
      const b = walls[j];
      if (parallel(a, b)) continue;
      const endOn = (x, y) => [x.start, x.end].some((p) => meets(p, y) && Math.min(Math.hypot(p.x - y.start.x, p.y - y.start.y), Math.hypot(p.x - y.end.x, p.y - y.end.y)) <= (Number(y.thickness) || 1) + 0.2);
      if (endOn(a, b) || endOn(b, a)) corners += 1;
    }
  }
  return corners;
}

/** Floor, outside wall, corners, and material for the shape as drawn. */
export function shapeReport(house, ctx) {
  const walls = exteriorWalls(house, ctx);
  const rooms = heatedRooms(house, ctx.visible);
  if (!walls.length || !rooms.length) return null;
  const floor = rooms.reduce((sum, room) => sum + Math.abs(polygonArea(room.polygon)), 0);
  const perimeter = walls.reduce((sum, wall) => sum + wallLength(wall), 0);
  const volume = walls.reduce((sum, wall) => sum + netWallArea(house, wall) * (Number(wall.thickness) || 0), 0);
  const box = boxOf(walls, true);
  const aspect = box.w / (box.d || 1);
  const rect = 2 * (Math.sqrt(floor * aspect) + Math.sqrt(floor / aspect));
  return { floor, perimeter, volume, corners: cornerCount(walls), box, aspect, rectPerimeter: rect, per100: (perimeter / floor) * 100 };
}

function shapeLine(before, after) {
  if (!before || !after) return null;
  const d = (a, b, unit) => `${fmt(a)} → ${fmt(b)} ${unit}`;
  return `Outside wall ${d(before.perimeter, after.perimeter, "ft")}; wall material ${d(before.volume, after.volume, "cu ft")}; corners ${before.corners} → ${after.corners}; heated floor ${d(before.floor, after.floor, "sq ft")}.`;
}

function everything(house) {
  const picks = [
    ...(house.walls || []).map((w) => ({ type: "wall", id: w.id })),
    ...(house.rooms || []).map((r) => ({ type: "room", id: r.id })),
    ...(house.columns || []).map((c) => ({ type: "column", id: c.id })),
  ];
  return selectionSet(house, picks);
}

function glassBySide(house, ctx) {
  const out = { north: 0, east: 0, south: 0, west: 0 };
  for (const o of house.openings || []) {
    if (o.type !== "window" && o.style !== "folding" && o.style !== "sliding") continue;
    const wall = (house.walls || []).find((w) => w.id === o.wallId);
    if (!wall || !ctx.visible(wall.phase)) continue;
    const facing = wallFacing(house, wall, ctx.full);
    if (!facing.exterior) continue;
    const az = ((facing.azimuth % 360) + 360) % 360;
    const side = az < 45 || az >= 315 ? "north" : az < 135 ? "east" : az < 225 ? "south" : "west";
    out[side] += o.width * (o.height || 0);
  }
  return out;
}

/** A house drawn long north-south: a quarter turn puts the long side to the sun, rooms unchanged. */
function longAxisEdit(ctx) {
  if (!ctx.place) return null;
  const shape = shapeReport(ctx.house, ctx);
  if (!shape || shape.aspect >= 0.8) return null;
  const glass = glassBySide(ctx.house, ctx);
  const sunSide = ctx.place.lat >= 0 ? "south" : "north";
  // Counter-clockwise 90°: west faces south. Clockwise: east faces south (northern hemisphere).
  const ccw = ctx.place.lat >= 0 ? glass.west >= glass.east : glass.east >= glass.west;
  const turn = ccw ? 90 : -90;
  const goes = ccw ? (ctx.place.lat >= 0 ? "west" : "east") : (ctx.place.lat >= 0 ? "east" : "west");
  return {
    id: "long-east-west",
    title: `Turn the house a quarter turn so its long side faces ${sunSide}`,
    summary: `It is ${ft(shape.box.d)} north-south but only ${ft(shape.box.w)} east-west. Every room stays the same; the ${goes} side (the one with more glass) ends up facing ${sunSide}.`,
    why: "A house long north-south shows its narrow end to the low winter sun and its long sides to the hot low morning and evening summer sun. Passive solar houses are stretched east-west so the long side catches winter sun. Lovins oriented his whole house and greenhouse to the south.",
    math: [
      `Now: ${ft(shape.box.w)} east-west × ${ft(shape.box.d)} north-south (${shape.aspect.toFixed(2)} : 1). After: ${(1 / shape.aspect).toFixed(2)} : 1.`,
      `Glass by side now: north ${fmt(glass.north)}, east ${fmt(glass.east)}, south ${fmt(glass.south)}, west ${fmt(glass.west)} sq ft.`,
      "Nothing is rebuilt: same rooms, walls, and doors, just turned. The walls' outside materials stay as drawn.",
    ],
    sources: ["elongate", "gbaPassive", "lovinsGuide"],
    targets: { walls: exteriorWalls(ctx.house, ctx).map((w) => w.id) },
    apply(house) {
      return rotateSelection(house, everything(house), turn, null, { detach: false }).house;
    },
  };
}

/** A nearly square house: stretch it east-west to about 1.5 : 1, same floor, same rooms. */
function stretchEdit(ctx) {
  if (!ctx.place) return null;
  const shape = shapeReport(ctx.house, ctx);
  if (!shape || shape.aspect < 0.8 || shape.aspect >= 1.3) return null;
  const k = Math.sqrt(1.5 / shape.aspect);
  const after = shapeReport(stretchHouse(ctx.house, ctx, k), ctx);
  return {
    id: "stretch-east-west",
    title: "Stretch the house east-west (about 1.5 : 1), keeping every room",
    summary: `${ft(shape.box.w)} × ${ft(shape.box.d)} → about ${ft(shape.box.w * k)} × ${ft(shape.box.d / k)}. Each room gets longer east-west and shallower north-south; the same rooms touch.`,
    why: "Passive solar guides stretch the house east-west so more of it faces the winter sun and the narrow ends face the summer morning and evening sun. It's a trade: a square is the most compact shape, so stretching adds a little outside wall. In a cloudy winter climate a tight, thick envelope matters more than shape, so judge this one by the numbers below.",
    math: [
      `Aspect now ${shape.aspect.toFixed(2)} : 1; guides ask for 1.5 to 1.7 : 1.`,
      shapeLine(shape, after),
      `Sun-side wall: ${ft(shape.box.w)} → ${ft(shape.box.w * k)}.`,
    ].filter(Boolean),
    sources: ["elongate", "gbaPassive", "compact"],
    targets: { walls: exteriorWalls(ctx.house, ctx).map((w) => w.id) },
    apply(house) {
      return stretchHouse(house, ctx, k);
    },
  };
}

function stretchHouse(house, ctx, kx, ky = 1 / kx, anchor = null) {
  const walls = exteriorWalls(house, ctx);
  const box = boxOf(walls, false);
  const at = anchor ? anchor(box) : (box ? { x: box.cx, y: box.cy } : null);
  const out = stretchSelection(house, everything(house), kx, ky, at, { detach: false }).house;
  return syncRooms(out);
}

/** Round the outside size to whole 2 ft steps (DOE advanced framing), stretching at most a foot each way. */
function moduleEdit(ctx) {
  const walls = exteriorWalls(ctx.house, ctx);
  const outer = boxOf(walls, true);
  const inner = boxOf(walls, false);
  if (!outer || !inner?.w || !inner?.d) return null;
  const W2 = Math.round(outer.w / 2) * 2;
  const D2 = Math.round(outer.d / 2) * 2;
  if (Math.abs(W2 - outer.w) < 0.05 && Math.abs(D2 - outer.d) < 0.05) return null;
  const kx = (W2 - (outer.w - inner.w)) / inner.w;
  const ky = (D2 - (outer.d - inner.d)) / inner.d;
  const shape = shapeReport(ctx.house, ctx);
  const sw = (box) => ({ x: box.minX, y: box.minY });
  const after = shapeReport(stretchHouse(ctx.house, ctx, kx, ky, sw), ctx);
  return {
    id: "two-foot-module",
    title: "Round the outside size to whole 2 ft steps",
    summary: `Outside ${ft(outer.w)} × ${ft(outer.d)} → ${W2} ft × ${D2} ft. Rooms keep their order and neighbors; each grows or shrinks a few inches.`,
    why: "Framing lumber, roof rafters at 24 in., and 4 x 8 ft boards all come in 2 ft steps. A house whose length and width land on 2 ft steps cuts fewer pieces and wastes less, which saves material and labor.",
    math: [
      `East-west ${ft(outer.w)} → ${W2} ft (${W2 >= outer.w ? "+" : "−"}${ft(Math.abs(W2 - outer.w))}); north-south ${ft(outer.d)} → ${D2} ft (${D2 >= outer.d ? "+" : "−"}${ft(Math.abs(D2 - outer.d))}).`,
      shapeLine(shape, after),
      "The southwest corner stays put.",
    ].filter(Boolean),
    sources: ["twoFoot"],
    targets: { walls: walls.map((w) => w.id) },
    apply(house) {
      const ow = boxOf(exteriorWalls(house, ctx), true);
      const iw = boxOf(exteriorWalls(house, ctx), false);
      if (!ow || !iw) return house;
      const W = Math.round(ow.w / 2) * 2;
      const D = Math.round(ow.d / 2) * 2;
      return stretchHouse(house, ctx, (W - (ow.w - iw.w)) / iw.w, (D - (ow.d - iw.d)) / iw.d, sw);
    },
  };
}

const JOG_MAX = 4;
const near = (a, b, tol = 0.05) => Math.abs(a - b) <= tol;

function axisOf(wall) {
  if (near(wall.start.y, wall.end.y, 0.01)) return "x";
  if (near(wall.start.x, wall.end.x, 0.01)) return "y";
  return null;
}

/**
 * Small steps in the outside wall (up to 4 ft): two parallel outside walls
 * facing the same way, on lines up to 4 ft apart, whose ends meet at the step.
 */
function findJogs(house, ctx) {
  const walls = exteriorWalls(house, ctx).filter((w) => axisOf(w));
  const jogs = [];
  const seen = new Set();
  const along = (p, axis) => (axis === "x" ? p.x : p.y);
  const line = (w, axis) => (axis === "x" ? w.start.y : w.start.x);
  for (let i = 0; i < walls.length; i += 1) {
    for (let j = i + 1; j < walls.length; j += 1) {
      const w = walls[i];
      const n = walls[j];
      const axis = axisOf(w);
      if (axisOf(n) !== axis) continue;
      const depth = Math.abs(line(w, axis) - line(n, axis));
      if (depth < 0.3 || depth > JOG_MAX) continue;
      const fw = wallFacing(house, w, ctx.full).azimuth;
      const fn = wallFacing(house, n, ctx.full).azimuth;
      if (Math.cos(((fw - fn) * Math.PI) / 180) < 0.95) continue;
      const [w0, w1] = [along(w.start, axis), along(w.end, axis)].sort((a, b) => a - b);
      const [n0, n1] = [along(n.start, axis), along(n.end, axis)].sort((a, b) => a - b);
      if (Math.min(w1, n1) - Math.max(w0, n0) > 0.5) continue; // they overlap side by side: not a step
      const reach = Math.max(Number(w.thickness) || 1, Number(n.thickness) || 1) + 0.2;
      if (Math.min(Math.abs(w1 - n0), Math.abs(n1 - w0)) > reach) continue; // ends don't meet
      const [move, keep] = wallLength(w) <= wallLength(n) ? [w, n] : [n, w];
      const key = [move.id, keep.id].join("|");
      if (seen.has(key)) continue;
      seen.add(key);
      jogs.push({ move: move.id, keep: keep.id, depth, axis });
    }
  }
  return jogs;
}

/** Slide one wall onto another wall's line; walls teeing into it follow; the short wall left at the step goes. */
function straighten(house, jog) {
  const next = cloneHouse(house);
  const move = next.walls.find((w) => w.id === jog.move);
  const keep = next.walls.find((w) => w.id === jog.keep);
  if (!move || !keep) return house;
  const dx = jog.axis === "y" ? keep.start.x - move.start.x : 0;
  const dy = jog.axis === "x" ? keep.start.y - move.start.y : 0;
  if (Math.abs(dx) + Math.abs(dy) < 0.01) return house;
  const before = { start: { ...move.start }, end: { ...move.end }, thickness: move.thickness };
  const shifted = [];
  for (const wall of next.walls) {
    for (const key of ["start", "end"]) {
      if (wall === move || meets(wall[key], before)) shifted.push([wall, key]);
    }
  }
  for (const [wall, key] of shifted) wall[key] = { x: Math.round((wall[key].x + dx) * 1e4) / 1e4, y: Math.round((wall[key].y + dy) * 1e4) / 1e4 };
  // A short cross wall left at the step (no longer than the walls are thick) goes.
  const stub = Math.max(Number(move.thickness) || 1, Number(keep.thickness) || 1) + 0.1;
  const gone = new Set(next.walls.filter((w) => w !== move && w !== keep && wallLength(w) <= stub && !parallel(w, move) && [w.start, w.end].some((p) => meets(p, move))).map((w) => w.id));
  for (const w of next.walls) if (wallLength(w) < 0.05) gone.add(w.id);
  next.walls = next.walls.filter((w) => !gone.has(w.id));
  next.openings = (next.openings || []).filter((o) => !gone.has(o.wallId));
  for (const f of next.plumbing?.fixtures || []) if (f.wallId === move.id) Object.assign(f, { x: f.x + dx, y: f.y + dy });
  for (const d of next.electrical?.devices || []) if (d.wallId === move.id) Object.assign(d, { x: d.x + dx, y: d.y + dy });
  pruneJoins(next);
  return syncRooms(next);
}

function roomNames(house) {
  return (house.rooms || []).map((r) => r.name).filter(Boolean).sort().join("|");
}

function straightenAll(house, ctx, jogs) {
  let next = house;
  let done = 0;
  for (const jog of jogs) {
    const tried = straighten(next, jog);
    if (tried === next) continue;
    // Keep the rooms: a step that merges, loses, or renames rooms is skipped.
    if (roomNames(tried) !== roomNames(next) || (tried.rooms || []).length !== (next.rooms || []).length) continue;
    next = tried;
    done += 1;
  }
  return { house: next, done };
}

function jogEdit(ctx) {
  const jogs = findJogs(ctx.house, ctx);
  if (!jogs.length) return null;
  const { house: after, done } = straightenAll(ctx.house, ctx, jogs);
  if (!done) return null;
  const before = shapeReport(ctx.house, ctx);
  const later = shapeReport(after, ctx);
  return {
    id: "straighten-jogs",
    title: `Line up ${done} small step${done === 1 ? "" : "s"} in the outside wall`,
    summary: `Steps of ${ft(Math.min(...jogs.map((j) => j.depth)))} to ${ft(Math.max(...jogs.map((j) => j.depth)))} become one straight wall. The shorter wall moves onto the longer one's line; the same rooms touch.`,
    why: "Every step in the outside wall adds two corners, a short extra wall, more roof edge and flashing, and a place for heat and air to leak. Simple compact outlines lose less heat and use less material, and are simpler to build. Lovins' house is one smooth curved shell for the same reason (smooth outside walls also cut wind losses).",
    math: [shapeLine(before, later), "Steps deeper than 4 ft are left alone, so the plan stays close to what you drew."].filter(Boolean),
    sources: ["formFactor", "compact", "lovinsGuide"],
    targets: { walls: [...new Set(jogs.flatMap((j) => [j.move, j.keep]))] },
    apply(house) {
      return straightenAll(house, ctx, findJogs(house, ctx)).house;
    },
  };
}

// ---------------------------------------------------------------- natural materials

function naturalPartitionEdit(ctx) {
  if (!assemblyById[CLAY_PARTITION]) return null;
  const walls = (ctx.house.walls || []).filter((w) => w.assemblyId === "interior-partition" && ctx.visible(w.phase));
  if (!walls.length) return null;
  const ids = new Set(walls.map((w) => w.id));
  const length = walls.reduce((sum, w) => sum + wallLength(w), 0);
  return {
    id: "natural-partitions",
    title: "Inside walls: clay plaster on wood lath instead of gypsum board",
    summary: `${walls.length} inside wall${walls.length === 1 ? "" : "s"} (${fmt(length)} ft) switch to wood studs at 24 in. with lath and clay plaster. Same thickness, nothing moves.`,
    why: "Gypsum board is a factory product with a paper face. Clay plaster (clay, sand, and straw or hemp fiber) on wooden lath is the natural way inside walls were finished before drywall, needs no paint, and evens out indoor humidity. Studs at 24 in. instead of 16 in. use less wood.",
    math: [`Inside walls: ${fmt(length)} ft. Clay plaster about 1 1/4 in. each side; the wall stays about 6 in. thick.`, "Clay plaster and lath are both on the materials list as price needed."],
    sources: ["clayPlaster", "twoFoot"],
    targets: { walls: [...ids] },
    apply(house) {
      const next = cloneHouse(house);
      next.walls = next.walls.map((w) => (ids.has(w.id) && w.assemblyId === "interior-partition" ? applyAssembly(w, CLAY_PARTITION) : w));
      return next;
    },
  };
}

function naturalFloorEdit(ctx) {
  const rooms = (ctx.house.rooms || []).filter((r) => r.finish === "concrete" && ctx.visible(r.phase));
  if (!rooms.length) return null;
  const ids = new Set(rooms.map((r) => r.id));
  return {
    id: "natural-floors",
    title: "Earthen floors instead of concrete",
    summary: `${rooms.map((r) => r.name).join(", ")}: concrete → earthen floor.`,
    why: "Concrete takes cement, which your rule keeps to footings only. An earthen floor (clay, sand, and straw, tamped and oiled) stores heat about as well and can be made from soil on the site.",
    math: [`${fmt(rooms.reduce((s, r) => s + Math.abs(polygonArea(r.polygon)), 0))} sq ft of floor.`],
    sources: ["earthFloor"],
    targets: { rooms: [...ids] },
    apply(house) {
      const next = cloneHouse(house);
      next.rooms = next.rooms.map((r) => (ids.has(r.id) && r.finish === "concrete" ? { ...r, finish: "earth" } : r));
      return next;
    },
  };
}

function shaftNote(ctx) {
  if (!(ctx.house.skylights || []).length) return null;
  return {
    id: "natural-shafts",
    title: "Skylight shafts are drawn with fiberglass, foam board, and drywall",
    why: "The app builds each skylight shaft to the energy code's usual recipe: batts, 2 in. of foam board, and drywall. None of those are natural. A natural shaft would use wood framing, a natural insulation, and lath with clay plaster; the app can't draw that yet, so the cost list still shows the code recipe.",
    math: [`Skylights in the plan: ${(ctx.house.skylights || []).length}.`],
    sources: [],
  };
}

function foundationNote(ctx) {
  if (!heatedRooms(ctx.house, ctx.visible).length) return null;
  return {
    id: "natural-foundation",
    title: "Foundation: keep cement to the footings, insulate the edge",
    why: "The app doesn't draw the foundation yet. Lovins wrapped his foundation in a 6 ft deep skirt of 4 in. foam so the ground under the house stays warm and becomes part of the heat store. Your rule allows a little cement for footings; the skirt would need a natural insulation that can sit in damp ground, which is a question for the engineer.",
    math: ["Lovins: 4 in. foam skirt, 6 ft deep (the usual house then: 3 in., 3.5 ft)."],
    sources: ["lovins10xE"],
  };
}

// ---------------------------------------------------------------- the land

export function lotReport(house) {
  const site = house?.site;
  if (!site?.parcel?.ring?.length || site.sample) return null;
  const slope = groundSlope(site.terrain);
  const ring = buildableRing(site);
  const inside = (p) => {
    let hit = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i], b = ring[j];
      if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y || 1e-9) + a.x) hit = !hit;
    }
    return hit;
  };
  const ends = (house.walls || []).flatMap((w) => [w.start, w.end]);
  const fits = ring.length >= 3 ? ends.every(inside) : null;
  return { label: site.label, parcelId: site.parcel.parcelId, slope, fits };
}

function compass(az) {
  return ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"][Math.round((((az % 360) + 360) % 360) / 45) % 8];
}

function landNote(ctx) {
  const lot = lotReport(ctx.house);
  if (!lot) return null;
  return {
    id: "land",
    title: `Your lot: ${lot.label}`,
    why: "The lot comes from the public parcel layer and the ground heights from USGS. Confirm both against the county map and a survey before building.",
    math: [
      lot.parcelId ? `Parcel ${lot.parcelId}.` : null,
      lot.slope ? `The ground falls about ${lot.slope.percent.toFixed(1)}% toward the ${compass(lot.slope.downhill)}.` : "The ground heights weren't found, so it's drawn flat.",
      lot.fits === false ? "Part of the house is outside the buildable area (inside the setbacks). Move it in the Site layer." : lot.fits ? "The house is inside the buildable area." : null,
    ].filter(Boolean),
    sources: ["dnrParcels", "usgsElevation"],
  };
}

function bermNote(ctx) {
  const lot = lotReport(ctx.house);
  if (!lot?.slope || lot.slope.percent < 5 || !ctx.place) return null;
  const toSun = ctx.place.lat >= 0 ? 180 : 0;
  const off = Math.abs(((lot.slope.downhill - toSun + 540) % 360) - 180);
  if (off > 45) return null;
  return {
    id: "berm-north",
    title: "The ground falls toward the sun: set the north side into the hill",
    why: "Lovins' house is partly underground, with the north wall bermed over, so the cold side faces earth instead of wind and the sunny side opens to the view. A lot that slopes down to the south lets you do the same with less digging.",
    math: [`Slope about ${lot.slope.percent.toFixed(1)}% falling to the ${compass(lot.slope.downhill)}.`, "Earth against a wall needs drainage and a wall built to hold soil; ask the engineer."],
    sources: ["lovinsGuide", "usgsElevation"],
  };
}

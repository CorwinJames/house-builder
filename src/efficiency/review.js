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
import { rotateSelection, selectionSet } from "../build/transform.js";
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
  darcy: { name: "Darcy–Weisbach equation: at a set flow, friction loss grows as length / diameter^5", url: "https://en.wikipedia.org/wiki/Darcy%E2%80%93Weisbach_equation" },
};

const THICK_ID = "hempcrete-exterior-thick";
const R_RAMMED_PER_INCH = 0.25;
const HEMP_R_PER_INCH = 2;
const PEX_HALF_GAL_PER_FT = 0.52 / 50;
const SHOWER_GPM = 2;
const MASS_LB_PER_SQFT_4IN = 48; // 4 in. of concrete at about 145 lb per cubic foot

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
    wallsEdit(ctx, "hempcrete-exterior", "walls-r40"),
    wallsEdit(ctx, "rammed-earth-exterior", "rammed-inside"),
    ceilingEdit(ctx),
    eaveEdit(ctx),
    southGlassEdit(ctx),
    massEdit(ctx),
    skylightEdit(ctx),
    heaterEdit(ctx),
    turnEdit(ctx),
  ].filter(Boolean);
  const notes = [airNote(ctx), windowNote(ctx), pipeNote(ctx), deepRoomNote(ctx)].filter(Boolean);
  return { edits, notes, place, hdd: ctx.hdd };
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
  const rooms = heatedRooms(ctx.house, ctx.visible).filter((room) => sunny.has(room.id) && room.finish !== "concrete" && room.finish !== "stone" && room.finish !== "tile");
  if (!rooms.length) return null;
  const glass = rooms.reduce((sum, room) => sum + sunny.get(room.id), 0);
  const floor = rooms.reduce((sum, room) => sum + Math.abs(polygonArea(room.polygon)), 0);
  const ids = new Set(rooms.map((room) => room.id));
  return {
    id: "mass-floors",
    title: "Give the sunny rooms a heavy floor to store the heat",
    summary: `${rooms.map((room) => room.name).join(", ")}: ${rooms[0].finish || "wood"} → concrete.`,
    why: "Lovins stores the day's sun in hundreds of tons of slab, soil, and stone, so the house coasts through cloudy weeks and feels warm from every surface. A wood floor in a sunny room lets the heat bounce straight back into the air and overheat; a slab soaks it up and gives it back at night.",
    math: [
      `Sun-side glass in these rooms: ${fmt(glass)} sq ft. Rule of thumb: 150 lb of masonry per sq ft of glass = ${fmt(glass * 150)} lb.`,
      `A 4 in. slab weighs about ${MASS_LB_PER_SQFT_4IN} lb per sq ft, so ${fmt(floor)} sq ft of floor ≈ ${fmt(floor * MASS_LB_PER_SQFT_4IN)} lb (${floor * MASS_LB_PER_SQFT_4IN >= glass * 150 ? "enough" : "short; add a mass wall"}).`,
      "Each sq ft of 4 in. masonry stores about 9 Btu for every °F it warms.",
    ],
    sources: ["massRule", "lovinsAps"],
    targets: { rooms: [...ids] },
    apply(house) {
      const next = cloneHouse(house);
      next.rooms = next.rooms.map((room) => (ids.has(room.id) ? { ...room, finish: "concrete" } : room));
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

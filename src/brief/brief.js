/**
 * The room brief: the rooms Sophie wants, and how close the drawing is.
 * No DOM.
 *
 * After Finch (ArchFinch AB), which turns a written brief into plans and
 * scores each plan against it, and says why a brief can't fit. Here the
 * drawing comes first; the brief only scores it.
 *
 * A brief line is { id, name, count, min, max, sun, nextTo: [lineId], doorTo: [lineId], rooms? }.
 * - name finds rooms by name: every word of the line's name appears as a
 *   whole word in the room's name ("Bedroom" finds "Bedroom 2" and
 *   "Primary bedroom", not "Bedrooms"). Exact names are taken first.
 * - rooms, when present, is a hand-picked list of room ids and replaces the
 *   name match.
 * - count is how many rooms the line wants (default 1).
 * - min / max are sq ft of floor inside the walls.
 * - sun is the compass side the room should have glass on: south, east,
 *   west, or north (plan north is taken as true north, as in the Solar tool).
 * - nextTo: the room shares a wall with a room of that line.
 * - doorTo: a door in a wall between the two rooms.
 *
 * Every wanted room counts one check for being drawn, plus one per size,
 * sun, and neighbour check. A missing room fails all of its checks. The
 * score is checks met / checks.
 */
import { polygonArea, pointInPolygon } from "../lib/geom.js";
import { wallFacing } from "../sun/passive.js";
import { areaKind, countsAsHeated } from "../build/areas.js";

export const BRIEF_SOURCES = {
  finch: { name: "Finch (ArchFinch AB): plans generated and scored against a brief's areas and unit mix", url: "https://finch3d.com/product" },
  finchWhy: { name: "Architosh: Finch Generate Floor Plate 2.0 tells you why a mix doesn't fit", url: "https://architosh.com/2024/09/finch3d-advances-ai-based-floor-plan-generator/" },
};

export const SIDES = ["south", "east", "west", "north"];

/** Walls up to this thick (feet) still count two rooms on either side as sharing it. */
const SHARE_GAP = 2.25;
/** Two rooms share a wall when their edges run side by side for at least this far (feet). */
const SHARE_RUN = 2;

const words = (text) => String(text || "").toLowerCase().match(/[a-z0-9]+/g) || [];

/** Does a room's name match a brief line's name? */
export function nameMatches(lineName, roomName) {
  const want = words(lineName);
  if (!want.length) return false;
  const have = new Set(words(roomName));
  return want.every((word) => have.has(word));
}

export function roomArea(room) {
  return Math.abs(polygonArea(room.polygon || []));
}

/** Rooms a brief can point at: anything drawn as a room except site and study areas. */
function candidates(house) {
  return (house.rooms || []).filter((room) => room.polygon?.length >= 3 && !["site", "study"].includes(areaKind(room)));
}

/** Which rooms each line gets: hand-picked first, then exact names, then whole-word names, in brief order. */
export function matchRooms(house, lines) {
  const rooms = candidates(house);
  const byId = new Map(rooms.map((room) => [room.id, room]));
  const taken = new Set();
  const result = new Map(lines.map((line) => [line.id, { rooms: [], manual: Array.isArray(line.rooms) }]));
  for (const line of lines) {
    if (!Array.isArray(line.rooms)) continue;
    for (const id of line.rooms) {
      if (!byId.has(id) || taken.has(id)) continue;
      taken.add(id);
      result.get(line.id).rooms.push(byId.get(id));
    }
  }
  const want = (line) => Math.max(1, Math.round(Number(line.count) || 1));
  const pass = (test) => {
    for (const line of lines) {
      if (Array.isArray(line.rooms)) continue;
      const got = result.get(line.id).rooms;
      for (const room of rooms) {
        if (got.length >= want(line)) break;
        if (taken.has(room.id) || !test(line, room)) continue;
        taken.add(room.id);
        got.push(room);
      }
    }
  };
  pass((line, room) => words(line.name).join(" ") === words(room.name).join(" "));
  pass((line, room) => nameMatches(line.name, room.name));
  // Rooms with the line's name that the count left over, so the panel can say so.
  for (const line of lines) {
    if (Array.isArray(line.rooms)) continue;
    result.get(line.id).extra = rooms.filter((room) => !taken.has(room.id) && nameMatches(line.name, room.name));
  }
  return result;
}

/** Two rooms share a wall: edges parallel, a wall's thickness apart, side by side for at least SHARE_RUN. */
export function sharesWall(a, b) {
  const pa = a.polygon || [];
  const pb = b.polygon || [];
  for (let i = 0; i < pa.length; i += 1) {
    const a0 = pa[i];
    const a1 = pa[(i + 1) % pa.length];
    const dx = a1.x - a0.x;
    const dy = a1.y - a0.y;
    const len = Math.hypot(dx, dy);
    if (len < SHARE_RUN) continue;
    const ux = dx / len;
    const uy = dy / len;
    for (let j = 0; j < pb.length; j += 1) {
      const b0 = pb[j];
      const b1 = pb[(j + 1) % pb.length];
      const ex = b1.x - b0.x;
      const ey = b1.y - b0.y;
      const elen = Math.hypot(ex, ey);
      if (elen < SHARE_RUN) continue;
      // Parallel within about 3 degrees.
      if (Math.abs(ux * ey - uy * ex) / elen > 0.05) continue;
      // Distance from b's ends to a's line.
      const d0 = Math.abs((b0.x - a0.x) * uy - (b0.y - a0.y) * ux);
      const d1 = Math.abs((b1.x - a0.x) * uy - (b1.y - a0.y) * ux);
      if (Math.max(d0, d1) > SHARE_GAP) continue;
      const t0 = (b0.x - a0.x) * ux + (b0.y - a0.y) * uy;
      const t1 = (b1.x - a0.x) * ux + (b1.y - a0.y) * uy;
      const overlap = Math.min(len, Math.max(t0, t1)) - Math.max(0, Math.min(t0, t1));
      if (overlap >= SHARE_RUN) return true;
    }
  }
  return false;
}

function roomAt(rooms, point) {
  return rooms.find((room) => pointInPolygon(point, room.polygon)) || null;
}

/** Pairs of room ids joined by a door: the rooms on both sides of each door's middle. */
export function doorPairs(house) {
  const rooms = candidates(house);
  const pairs = [];
  for (const opening of house.openings || []) {
    if (opening.type !== "door") continue;
    const wall = (house.walls || []).find((item) => item.id === opening.wallId);
    if (!wall) continue;
    const dx = wall.end.x - wall.start.x;
    const dy = wall.end.y - wall.start.y;
    const len = Math.hypot(dx, dy) || 1;
    const along = (Number(opening.offset) || 0) + (Number(opening.width) || 0) / 2;
    const mid = { x: wall.start.x + (dx / len) * along, y: wall.start.y + (dy / len) * along };
    const probe = (Number(wall.thickness) || 0.5) / 2 + 0.6;
    const n = { x: -dy / len, y: dx / len };
    const left = roomAt(rooms, { x: mid.x + n.x * probe, y: mid.y + n.y * probe });
    const right = roomAt(rooms, { x: mid.x - n.x * probe, y: mid.y - n.y * probe });
    if (left && right && left.id !== right.id) pairs.push([left.id, right.id]);
  }
  return pairs;
}

/** Compass side for an azimuth (clockwise from north). */
export function compassSide(azimuth) {
  const a = ((azimuth % 360) + 360) % 360;
  if (a >= 315 || a < 45) return "north";
  if (a < 135) return "east";
  if (a < 225) return "south";
  return "west";
}

function hasGlass(opening) {
  if (opening.type === "window") return true;
  return opening.type === "door" && ["sliding", "cased", "folding"].includes(opening.style);
}

/** The compass sides each room has outside glass on (windows and glass doors). */
export function glassSides(house) {
  const rooms = candidates(house).filter(countsAsHeated);
  const sides = new Map();
  for (const opening of house.openings || []) {
    if (!hasGlass(opening)) continue;
    const wall = (house.walls || []).find((item) => item.id === opening.wallId);
    if (!wall) continue;
    const facing = wallFacing(house, wall, true);
    if (!facing.exterior) continue;
    const dx = wall.end.x - wall.start.x;
    const dy = wall.end.y - wall.start.y;
    const len = Math.hypot(dx, dy) || 1;
    const along = (Number(opening.offset) || 0) + (Number(opening.width) || 0) / 2;
    const probe = (Number(wall.thickness) || 0.5) / 2 + 0.6;
    const inside = {
      x: wall.start.x + (dx / len) * along - facing.out.x * probe,
      y: wall.start.y + (dy / len) * along - facing.out.y * probe,
    };
    const room = roomAt(rooms, inside);
    if (!room) continue;
    if (!sides.has(room.id)) sides.set(room.id, new Set());
    sides.get(room.id).add(compassSide(facing.azimuth));
  }
  return sides;
}

const sqft = (n) => `${Math.round(n).toLocaleString("en-US")} sq ft`;

/**
 * Score the drawing against the brief. Returns
 * { lines: [{ line, rooms, missing, extra, checks: [{ ok, text, roomId? }] }], met, total, score, fit }.
 */
export function scoreBrief(house) {
  const lines = (house.brief?.items || []).filter((line) => String(line.name || "").trim());
  const matched = matchRooms(house, lines);
  const pairs = doorPairs(house);
  const sides = glassSides(house);
  const lineName = new Map(lines.map((line) => [line.id, line.name]));
  const roomsOf = (id) => matched.get(id)?.rooms || [];
  // Neighbour checks run from both lines, so a link set on either line is checked once.
  const links = { nextTo: new Map(), doorTo: new Map() };
  for (const kind of ["nextTo", "doorTo"]) {
    for (const line of lines) {
      for (const other of line[kind] || []) {
        if (!lineName.has(other) || other === line.id) continue;
        const key = [line.id, other].sort().join("|");
        if (!links[kind].has(key)) links[kind].set(key, [line.id, other]);
      }
    }
  }
  const out = [];
  let met = 0;
  let total = 0;
  for (const line of lines) {
    const want = Math.max(1, Math.round(Number(line.count) || 1));
    const rooms = roomsOf(line.id);
    const checks = [];
    const min = Number(line.min);
    const max = Number(line.max);
    const hasMin = Number.isFinite(min) && min > 0;
    const hasMax = Number.isFinite(max) && max > 0;
    const relations = [];
    for (const kind of ["nextTo", "doorTo"]) {
      for (const [a, b] of links[kind].values()) {
        if (a === line.id || b === line.id) relations.push({ kind, other: a === line.id ? b : a });
      }
    }
    const perRoom = 1 + (hasMin || hasMax ? 1 : 0) + (line.sun ? 1 : 0) + relations.length;
    for (const room of rooms) {
      checks.push({ ok: true, text: `${room.name}: drawn`, roomId: room.id });
      const area = roomArea(room);
      if (hasMin || hasMax) {
        if (hasMin && area < min - 0.5) checks.push({ ok: false, text: `${room.name}: ${sqft(area)}, ${sqft(min - area)} under the ${sqft(min)} minimum`, roomId: room.id });
        else if (hasMax && area > max + 0.5) checks.push({ ok: false, text: `${room.name}: ${sqft(area)}, ${sqft(area - max)} over the ${sqft(max)} maximum`, roomId: room.id });
        else checks.push({ ok: true, text: `${room.name}: ${sqft(area)}, in range`, roomId: room.id });
      }
      if (line.sun) {
        const got = sides.get(room.id);
        const ok = !!got?.has(line.sun);
        const have = got?.size ? [...got].join(", ") : "none";
        checks.push({ ok, text: ok ? `${room.name}: has ${line.sun} glass` : `${room.name}: no ${line.sun} glass (outside glass faces: ${have})`, roomId: room.id });
      }
      for (const rel of relations) {
        const others = roomsOf(rel.other);
        const name = lineName.get(rel.other);
        if (!others.length) {
          checks.push({ ok: false, text: `${room.name}: ${name} isn't drawn yet`, roomId: room.id });
          continue;
        }
        const ok = rel.kind === "nextTo"
          ? others.some((other) => sharesWall(room, other))
          : others.some((other) => pairs.some(([a, b]) => (a === room.id && b === other.id) || (b === room.id && a === other.id)));
        const verb = rel.kind === "nextTo"
          ? (ok ? "shares a wall with" : "doesn't share a wall with")
          : (ok ? "has a door to" : "has no door to");
        checks.push({ ok, text: `${room.name}: ${verb} ${name}`, roomId: room.id });
      }
    }
    const missing = Math.max(0, want - rooms.length);
    for (let i = 0; i < missing; i += 1) {
      checks.push({ ok: false, text: rooms.length || i ? `One more ${line.name} isn't drawn (${rooms.length + i + 1} of ${want})` : `${line.name} isn't drawn yet${Array.isArray(line.rooms) ? "" : `: no room is named "${line.name}"`}` });
      // Its other checks can't be met either.
      for (let k = 1; k < perRoom; k += 1) checks.push({ ok: false, hidden: true, text: "" });
    }
    const lineMet = checks.filter((check) => check.ok).length;
    met += lineMet;
    total += checks.length;
    out.push({ line, rooms, missing, extra: matched.get(line.id)?.extra || [], manual: matched.get(line.id)?.manual || false, checks, met: lineMet, total: checks.length });
  }
  return { lines: out, met, total, score: total ? met / total : null, fit: fitNote(house, lines) };
}

/** Why a brief can't fit: its smallest rooms add up to more floor than the heated rooms drawn. */
export function fitNote(house, lines) {
  let need = 0;
  for (const line of lines) {
    const min = Number(line.min);
    if (Number.isFinite(min) && min > 0) need += min * Math.max(1, Math.round(Number(line.count) || 1));
  }
  const drawn = (house.rooms || []).filter((room) => countsAsHeated(room) && room.polygon?.length >= 3).reduce((sum, room) => sum + roomArea(room), 0);
  if (!need) return null;
  return { need, drawn, short: Math.max(0, need - drawn) };
}

/** A new brief line with a fresh id. */
export function newLine(lines, name = "") {
  let n = lines.length + 1;
  const ids = new Set(lines.map((line) => line.id));
  while (ids.has(`brief-${n}`)) n += 1;
  return { id: `brief-${n}`, name, count: 1, nextTo: [], doorTo: [] };
}

import { sunPlace } from "../sun/solar.js";

/**
 * A greenhouse is a room with `greenhouse` set: glass walls in a timber frame
 * and its own glass roof, one slope that faces south (+y is north) and is
 * low on the south side. Heated or not is still the room's areaKind.
 */

export const GREENHOUSE_ASSEMBLY = "greenhouse-glass";

export const GREENHOUSE_SOURCES = {
  rule: { name: "Resilience.org: How we designed our solar greenhouse (latitude + 15° for winter growing; 45–75° all work)", url: "https://www.resilience.org/stories/2011-01-18/how-we-designed-our-solar-greenhouse/" },
  washington: { name: "Washington Energy Extension Service: Attached Solar Greenhouses and Sunspaces (60–90° for heating in Washington; 30° or more for overhead glass)", url: "https://www.aivc.org/sites/default/files/airbase_4104.pdf" },
  yearRound: { name: "PM Engineer: Tilting at collectors (a tilt near the latitude collects the most over a year)", url: "https://www.pmmag.com/articles/94751-tilting-at-collectors" },
};

export const GREENHOUSE_TILTS = [
  { id: "winter", label: "Winter sun", title: "Latitude + 15°: square to the low winter sun, sheds some of the high summer sun", source: "rule" },
  { id: "year-round", label: "Year-round", title: "Tilt equal to the latitude: the most sun over a whole year", source: "yearRound" },
  { id: "low", label: "Low roof", title: "30°: the lowest overhead glass the Washington factsheet says still performs well. Lower peak, more summer heat.", source: "washington" },
];

/** Jefferson County, WA, used when the plan has no lot or sun place yet. */
const FALLBACK = { lat: 48.117, name: "Port Townsend (no lot or place set yet)" };

export function isGreenhouse(room) {
  return !!room?.greenhouse;
}

/** The roof angle from level, degrees, and where the latitude came from. */
export function greenhouseTilt(house, room) {
  const place = sunPlace(house);
  const lat = Math.abs(Number.isFinite(place?.lat) ? place.lat : FALLBACK.lat);
  const placeName = Number.isFinite(place?.lat) ? (place.name || "the lot") : FALLBACK.name;
  const rule = room?.greenhouse?.tilt || "winter";
  let degrees;
  if (rule === "low") degrees = 30;
  else if (rule === "year-round") degrees = lat;
  else degrees = Math.min(75, lat + 15);
  degrees = Math.max(30, Math.min(75, degrees));
  return { degrees, rule, lat, placeName };
}

function boxOf(polygon) {
  const xs = polygon.map((p) => p.x);
  const ys = polygon.map((p) => p.y);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

/** Walls lying along one side of a box, within a wall's thickness. */
function wallsOnSide(house, box, side) {
  const near = (a, b, t) => Math.abs(a - b) <= t;
  return (house.walls || []).filter((wall) => {
    const t = (Number(wall.thickness) || 0.5) / 2 + 0.05;
    const along = side === "south" || side === "north" ? "y" : "x";
    const at = side === "south" ? box.y0 : side === "north" ? box.y1 : side === "west" ? box.x0 : box.x1;
    return near(wall.start[along], at, t) && near(wall.end[along], at, t);
  });
}

/**
 * The glass roof over one greenhouse room: the box over its walls' outer faces,
 * the eave height on the south side, the peak on the north side, and the glass
 * areas (sloped roof, the two triangles on the east and west, and the band on
 * the north side above the wall when that wall is greenhouse glass).
 */
export function greenhouseRoof(house, room) {
  if (!isGreenhouse(room) || !(room.polygon?.length >= 3)) return null;
  const inside = boxOf(room.polygon);
  const sideWalls = {
    south: wallsOnSide(house, inside, "south"),
    north: wallsOnSide(house, inside, "north"),
    east: wallsOnSide(house, inside, "east"),
    west: wallsOnSide(house, inside, "west"),
  };
  const half = (list) => Math.max(0, ...list.map((wall) => (Number(wall.thickness) || 0) / 2));
  const box = {
    x0: inside.x0 - half(sideWalls.west),
    x1: inside.x1 + half(sideWalls.east),
    y0: inside.y0 - half(sideWalls.south),
    y1: inside.y1 + half(sideWalls.north),
  };
  const plateOf = (list) => (list.length ? Math.max(...list.map((wall) => Number(wall.height) || 0)) : 0);
  const eave = plateOf(sideWalls.south) || Number(house.levels?.[0]?.plateHeight) || 8;
  const tilt = greenhouseTilt(house, room);
  const depth = box.y1 - box.y0;
  const width = box.x1 - box.x0;
  const rise = depth * Math.tan((tilt.degrees * Math.PI) / 180);
  const peak = eave + rise;
  const slope = Math.hypot(depth, rise);
  const northGlass = sideWalls.north.some((wall) => wall.assemblyId === GREENHOUSE_ASSEMBLY);
  const northTop = plateOf(sideWalls.north) || eave;
  const northBand = northGlass ? Math.max(0, peak - northTop) * width : 0;
  const gables = 2 * (depth * rise) / 2;
  return {
    ...box,
    eave,
    peak,
    rise,
    tilt,
    northGlass,
    northTop,
    roofArea: width * slope,
    extraGlassArea: gables + northBand,
  };
}

export function greenhouseRoofs(house, shown = () => true) {
  return (house.rooms || []).filter((room) => isGreenhouse(room) && shown(room)).map((room) => ({ room, roof: greenhouseRoof(house, room) })).filter((item) => item.roof);
}

/** Walls along the edges of one room's box. */
export function roomEdgeWallIds(house, room) {
  if (!(room?.polygon?.length >= 3)) return new Set();
  const box = boxOf(room.polygon);
  return new Set(["south", "north", "east", "west"].flatMap((side) => wallsOnSide(house, box, side)).map((wall) => wall.id));
}

/** Walls that belong only to greenhouses: they don't widen the house roof. */
export function greenhouseOnlyWallIds(house) {
  const ids = new Set();
  const greenhouses = (house.rooms || []).filter(isGreenhouse);
  if (!greenhouses.length) return ids;
  const others = (house.rooms || []).filter((room) => !isGreenhouse(room) && room.polygon?.length >= 3);
  const onEdge = (wall, room) => {
    const box = boxOf(room.polygon);
    return ["south", "north", "east", "west"].some((side) => wallsOnSide(house, box, side).includes(wall));
  };
  for (const wall of house.walls || []) {
    if (greenhouses.some((room) => onEdge(wall, room)) && !others.some((room) => onEdge(wall, room))) ids.add(wall.id);
  }
  return ids;
}

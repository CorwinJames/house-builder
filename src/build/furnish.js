/**
 * Furnishings: real-size fixtures, appliances, and a wardrobe to place like
 * The Sims. Each sits with its back to the nearest wall, facing into the
 * room. Fixtures that need water or a 240 V circuit, standing against a
 * wall, are also that plumbing fixture or electrical device: placing, moving, turning, copying, or
 * deleting the piece keeps its point in step (`syncFurnishings`), so pipes,
 * circuits, code checks, and cost follow it.
 *
 * Sizes are common published sizes in inches (width across the front, depth
 * from the wall, height), each from the cited guide. They are not a product
 * and not a price. Stored as plan furniture: { kind, name, x, y, rotation,
 * width, depth, link? }. Local +y is the front; rotation is degrees
 * counter-clockwise from east.
 */
import { nextId } from "./ids.js";
import { fixtureFromClick, nearestWall } from "../plumbing/design.js";
import { deviceFromClick } from "../electrical/design.js";

const SIZES = {
  wayfairBath: { name: "Wayfair: Bathroom layout dimensions", url: "https://www.wayfair.com/sca/ideas-and-advice/rooms/bathroom-layout-dimensions-your-guide-to-bathroom-space-planning-T808" },
  bathtub: { name: "Wayfair: How to choose the right bathtub dimensions (alcove tub 60 × 30 × 16 in.)", url: "https://www.wayfair.com/sca/ideas-and-advice/guides/how-to-choose-the-right-bathtub-dimensions-T11392" },
  showerSize: { name: "Wayfair Canada: Bathroom space planning (shower 36 × 36 in.)", url: "https://www.wayfair.ca/sca/ideas-and-advice/rooms/bathroom-space-planning-guidelines-T808" },
  itemfits: { name: "ItemFits: Furniture and appliance dimensions", url: "https://itemfits.com/blog/furniture-dimensions-database-standard-sizes" },
  desk: { name: "Upgraded Home: standard desk dimensions (29–30 in. tall; 48, 60, or 72 in. wide; 24, 30, or 36 in. deep)", url: "https://upgradedhome.com/desk-dimensions/" },
  chair: { name: "HON Volt task chair: 25 3/4 × 25 3/4 in., 35 3/4–40 in. tall, seat 18–22 1/4 in. high", url: "https://shop.benco.com/Product/4295-121/hon-volt-black-task-chair-with-swivel-base" },
  sauna: { name: "Peak Primal Wellness: home sauna sizes (1–2 people 3×4 to 4×4 ft, 2–3 people 4×6 to 5×5 ft, 4–6 people 6×6 to 6×8 ft; 7–8 ft ceiling)", url: "https://peakprimalwellness.com/blogs/wellness/choosing-the-right-home-sauna" },
  coolCupboard: { name: "Our passive house template's cool cupboard (4 × 12 ft on wall centerlines, vented, flue to the roof)", url: "https://corwinjames.github.io/house-builder/" },
  lamp: { name: "Lighting New York: standing lamp sizes (traditional floor lamps 58–64 in. tall, shades 14–18 in. across)", url: "https://lightingnewyork.com/k/lighting/wall-lights/lamps/standing-lamp-dimensions" },
  dining: { name: "West Elm: what size dining table (about 2 ft per person; 48 in. seats 4, 60–72 in. 6, 80–87 in. 8, 92–108 in. 10, 120 in. 12)", url: "https://www.westelm.com/pages/ideas-and-advice/what-size-dining-table/" },
  diningWidth: { name: "Raymour & Flanigan: dining table size guide (rectangular tables 36–42 in. wide, 30 in. tall)", url: "https://www.raymourflanigan.com/blog/expertise/guides/dining-table-size-guide" },
  sofa: { name: "Chairish: average sofa dimensions (loveseats 52–71 in., 3-seat 70–87 in., most often 84 in.; 35 in. deep)", url: "https://www.chairish.com/blog/what-are-average-sofa-dimensions/" },
  sofaLarge: { name: "Castlery: standard sofa sizes (large 4-seat sofas 90–118 in., 31–39 in. deep)", url: "https://www.castlery.com/us/blog/sofa-sizes-and-dimensions" },
  beds: { name: "Homes & Gardens: mattress size chart (twin 38×75, twin XL 38×80, full 54×75, queen 60×80, king 76×80, California king 72×84 in.)", url: "https://www.homesandgardens.com/interior-design/bedrooms/mattress-size-chart" },
  calQueen: { name: "Sleep Doctor: mattress sizes (California queen usually 60×84 in.)", url: "https://www.thesleepdoctor.com/mattress-sizes/" },
  cabinets: { name: "Epic Home Ideas: base cabinets 24 in. deep, 34½–36 in. tall", url: "https://www.epichomeideas.com/?p=6203" },
};

const inch = (n) => n / 12;

/**
 * Dining tables come with their chairs. Table lengths follow West Elm's
 * guide (about 2 ft per person), 40 in. wide, 30 in. tall; chairs are
 * 20 in. wide and stick out about 18 in. from the table edge, one at each
 * end from 6 seats up. The piece's size includes the chairs.
 */
export const DINING_SEATS = [4, 6, 8, 10, 12];
export const DINING_LENGTHS = { 4: 48, 6: 72, 8: 84, 10: 100, 12: 120 };
export const DINING_TABLE_WIDTH = 40;
export const CHAIR_OUT = 18;
export function diningSpec(seats) {
  const length = DINING_LENGTHS[seats];
  const ends = seats >= 6;
  return {
    kind: `dining-${seats}`,
    group: "Dining",
    name: `Dining table for ${seats}`,
    icon: "🍽",
    w: length + (ends ? 2 * CHAIR_OUT : 0),
    d: DINING_TABLE_WIDTH + 2 * CHAIR_OUT,
    h: 34,
    link: null,
    free: true,
    seats,
    table: { length, width: DINING_TABLE_WIDTH },
    source: "dining",
    note: `A ${length} in. × ${DINING_TABLE_WIDTH} in. table with ${seats} chairs (${ends ? `${(seats - 2) / 2} down each side and one at each end` : "two down each side"}). The size shown includes the chairs. Pick another number of seats on its card.`,
  };
}

/** Where each chair sits around a dining piece, in its own feet (x along, y across), facing the table. */
export function diningChairs(seats) {
  const spec = diningSpec(seats);
  if (!spec.table) return [];
  const L = spec.table.length / 12;
  const T = spec.table.width / 12;
  const ends = seats >= 6;
  const perSide = ends ? (seats - 2) / 2 : seats / 2;
  const chairs = [];
  const out = T / 2 + CHAIR_OUT / 24;
  for (let i = 0; i < perSide; i += 1) {
    const x = -L / 2 + (L / perSide) * (i + 0.5);
    chairs.push({ x, y: -out, facing: 90 }, { x, y: out, facing: -90 });
  }
  if (ends) chairs.push({ x: -L / 2 - CHAIR_OUT / 24, y: 0, facing: 0 }, { x: L / 2 + CHAIR_OUT / 24, y: 0, facing: 180 });
  return chairs;
}

export const FURNISHINGS = [
  { kind: "toilet", group: "Bath", name: "Toilet", icon: "🚽", w: 20, d: 30, h: 30, link: { system: "plumbing", kind: "toilet" }, source: "wayfairBath", note: "20 in. wide, 28–30 in. deep." },
  { kind: "bath-sink", group: "Bath", name: "Bathroom sink", icon: "🚰", w: 30, d: 21, h: 34, link: { system: "plumbing", kind: "lavatory" }, source: "wayfairBath", note: "Vanity 24–72 in. wide, 20–21 in. deep, 32–36 in. tall; 30 in. here." },
  { kind: "bathtub", group: "Bath", name: "Bathtub", icon: "🛁", w: 60, d: 30, h: 16, link: { system: "plumbing", kind: "tub" }, source: "bathtub", note: "Alcove tub 60 × 30 in., 16 in. tall, the most common size. Its long side goes against the wall." },
  { kind: "shower", group: "Bath", name: "Shower", icon: "🚿", w: 36, d: 36, h: 80, link: { system: "plumbing", kind: "shower" }, source: "showerSize", note: "Standing shower 36 × 36 in. inside. The glass height is drawn, not cited." },
  { kind: "kitchen-sink", group: "Kitchen", name: "Kitchen sink", icon: "🍽", w: 36, d: 24, h: 36, link: { system: "plumbing", kind: "kitchen-sink" }, source: "cabinets", note: "Sink base cabinet: 24 in. deep, 36 in. tall; 36 in. wide here." },
  { kind: "stove", group: "Kitchen", name: "Stove", icon: "🔥", w: 30, d: 27, h: 36, link: { system: "electrical", kind: "range" }, source: "itemfits", note: "Range 30 in. wide, 25–28 in. deep, 36 in. tall." },
  { kind: "dishwasher", group: "Kitchen", name: "Dishwasher", icon: "🫧", w: 24, d: 24, h: 34, link: { system: "plumbing", kind: "dishwasher" }, source: "itemfits", note: "24 × 24 in., 34 in. tall." },
  { kind: "fridge", group: "Kitchen", name: "Fridge", icon: "🧊", w: 36, d: 32, h: 70, link: null, source: "itemfits", note: "Standard fridge 30–36 in. wide, 30–35 in. deep, 65–71 in. tall." },
  { kind: "washer", group: "Laundry", name: "Washing machine", icon: "🌀", w: 27, d: 30, h: 38, link: { system: "plumbing", kind: "washer" }, source: "itemfits", note: "27 in. wide, 27–32 in. deep, 36–42 in. tall." },
  { kind: "dryer", group: "Laundry", name: "Dryer", icon: "♨", w: 27, d: 30, h: 38, link: { system: "electrical", kind: "dryer" }, source: "itemfits", note: "27 in. wide, 27–32 in. deep, 36–42 in. tall." },
  { kind: "sofa-2", group: "Living", name: "Loveseat (2 seats)", icon: "🛋", w: 64, d: 35, h: 34, link: null, seats: 2, source: "sofa", note: "64 in. long, 35 in. deep: the middle of the usual loveseat sizes. Its back goes to the nearest wall." },
  { kind: "sofa-3", group: "Living", name: "Sofa (3 seats)", icon: "🛋", w: 84, d: 35, h: 34, link: null, seats: 3, source: "sofa", note: "84 in. long, 35 in. deep: the most common sofa length. Its back goes to the nearest wall." },
  { kind: "sofa-4", group: "Living", name: "Large sofa (4 seats)", icon: "🛋", w: 100, d: 38, h: 34, link: null, seats: 4, source: "sofaLarge", note: "100 in. long, 38 in. deep, for four. Its back goes to the nearest wall." },
  ...DINING_SEATS.map((seats) => diningSpec(seats)),
  { kind: "lamp", group: "Living", name: "Floor lamp", icon: "💡", w: 16, d: 16, h: 62, link: null, free: true, source: "lamp", note: "16 in. shade, 62 in. tall, plugged into an outlet (no circuit of its own). It stands where you put it, not against a wall." },
  { kind: "desk", group: "Office", name: "Desk", icon: "🖥", w: 60, d: 30, h: 30, link: null, source: "desk", note: "60 in. wide, 30 in. deep, 30 in. tall: the middle of the common sizes. Sits against a wall." },
  { kind: "chair", group: "Office", name: "Desk chair", icon: "🪑", w: 26, d: 26, h: 38, link: null, source: "chair", note: "About 26 × 26 in. with arms and a 5-star base, seat 18 in. high, back to 38 in. Near a desk it pulls up to the desk; elsewhere it stands where you put it." },
  { kind: "sauna-small", group: "Sauna and cool store", name: "Sauna, 1–2 people (4 × 4 ft)", icon: "♨", w: 48, d: 48, h: 84, link: null, source: "sauna", note: "4 × 4 ft, 7 ft tall, wood-fired: a small stove by the door with its chimney up through the roof, one bench along the back. The stove and chimney need the clearances in the stove's own listing; the app doesn't check them." },
  { kind: "sauna", group: "Sauna and cool store", name: "Sauna, 2–3 people (4 × 6 ft)", icon: "♨", w: 72, d: 48, h: 84, link: null, source: "sauna", note: "6 ft wide, 4 ft deep, 7 ft tall, wood-fired: a stove by the door with its chimney up through the roof, benches along the back. The stove and chimney need the clearances in the stove's own listing; the app doesn't check them." },
  { kind: "sauna-family", group: "Sauna and cool store", name: "Sauna, 4–6 people (6 × 8 ft)", icon: "♨", w: 96, d: 72, h: 84, link: null, source: "sauna", note: "8 ft wide, 6 ft deep, 7 ft tall, wood-fired: a stove by the door with its chimney up through the roof, an upper and a lower bench along the back. The stove and chimney need the clearances in the stove's own listing; the app doesn't check them." },
  { kind: "cool-cupboard", group: "Sauna and cool store", name: "Cool cupboard (4 × 12 ft)", icon: "❄", w: 144, d: 48, h: 96, link: null, source: "coolCupboard", note: "The cool cupboard from our passive house template: 12 ft long, 4 ft deep. Put it against a north wall. Outside air comes in through a low vent and leaves through a 300 mm (12 in) flue to the roof, past mesh shelves, keeping it around 18 °C (64 °F) without power." },
  ...[
    ["bed-twin", "Twin bed", 38, 75, "beds"],
    ["bed-twin-xl", "Twin XL bed", 38, 80, "beds"],
    ["bed-full", "Full bed", 54, 75, "beds"],
    ["bed-queen", "Queen bed", 60, 80, "beds"],
    ["bed-cal-queen", "California queen bed", 60, 84, "calQueen"],
    ["bed-king", "King bed", 76, 80, "beds"],
    ["bed-cal-king", "California king bed", 72, 84, "beds"],
  ].map(([kind, name, w, d, source]) => ({
    kind, group: "Bedroom", name, icon: "🛏", w, d, h: 24, link: null, source,
    note: `${w} × ${d} in. mattress${kind === "bed-cal-queen" ? " (a queen's width, a California king's length)" : ""}. The head goes to the nearest wall.`,
  })),
  { kind: "wardrobe", group: "Bedroom", name: "Wardrobe", icon: "🚪", w: 42, d: 24, h: 72, link: null, source: "itemfits", note: "Armoire or wardrobe 36–48 in. wide, 20–24 in. deep, 60–72 in. tall." },
];

export const FURNISH_SOURCES = SIZES;

export function furnishing(kind) {
  return FURNISHINGS.find((item) => item.kind === kind) || null;
}

export function isFurnishing(item) {
  return !!furnishing(item?.kind);
}

/** Height in feet, for 3D. */
export function furnishingHeight(kind) {
  const spec = furnishing(kind);
  return spec ? inch(spec.h) : null;
}

/** The nearest wall face within `reach` feet of a point, and which side the point is on. */
function wallFace(house, point, reach) {
  let best = null;
  for (const wall of house.walls || []) {
    const dx = wall.end.x - wall.start.x;
    const dy = wall.end.y - wall.start.y;
    const length = Math.hypot(dx, dy);
    if (length < 0.5) continue;
    const ux = dx / length;
    const uy = dy / length;
    const t = (point.x - wall.start.x) * ux + (point.y - wall.start.y) * uy;
    if (t < -0.25 || t > length + 0.25) continue;
    const side = (point.x - wall.start.x) * -uy + (point.y - wall.start.y) * ux;
    const distance = Math.abs(side) - (Number(wall.thickness) || 0.5) / 2;
    if (distance > reach) continue;
    if (!best || distance < best.distance) {
      const sign = side >= 0 ? 1 : -1;
      best = { wall, t: Math.max(0, Math.min(length, t)), length, ux, uy, nx: -uy * sign, ny: ux * sign, distance };
    }
  }
  return best;
}

/**
 * Where a piece of `kind` sits when the pointer is at `point`: back against
 * the nearest wall within reach, facing into the room, slid along the wall so
 * it stays on it. Away from walls it keeps `rotation`.
 * Returns { x, y, rotation, wallId }.
 */
export function furnishPose(house, kind, point, rotation = 0, reach = 3, ignoreId = null, size = null) {
  const spec = furnishing(kind);
  if (!spec) return { x: point.x, y: point.y, rotation, wallId: null };
  if (kind === "chair") return chairPose(house, point, rotation, ignoreId, size);
  if (spec.free) return { x: round(point.x), y: round(point.y), rotation, wallId: null };
  // A piece given its own size (typed on its card) keeps it.
  const width = Number(size?.width) > 0 ? Number(size.width) : inch(spec.w);
  const depth = Number(size?.depth) > 0 ? Number(size.depth) : inch(spec.d);
  const face = wallFace(house, point, reach + depth / 2);
  if (!face) return { x: point.x, y: point.y, rotation, wallId: null };
  const half = (Number(face.wall.thickness) || 0.5) / 2;
  const t = face.length > width ? Math.max(width / 2, Math.min(face.length - width / 2, face.t)) : face.length / 2;
  const x = face.wall.start.x + face.ux * t + face.nx * (half + depth / 2 + 0.02);
  const y = face.wall.start.y + face.uy * t + face.ny * (half + depth / 2 + 0.02);
  // Local +y (the front) points along the wall's room-side normal.
  const turn = (Math.atan2(-face.nx, face.ny) * 180) / Math.PI;
  return { x: round(x), y: round(y), rotation: round(((turn % 360) + 360) % 360), wallId: face.wall.id };
}

function round(value) {
  return Math.round(value * 1000) / 1000;
}

/**
 * A chair pulls up to the nearest desk within 4 ft of the pointer, centred on
 * the desk's front, facing it, with the seat about 6 in. under the desk edge.
 * Away from desks it stays where it is put, turned by R, not against a wall.
 */
function chairPose(house, point, rotation, ignoreId, size = null) {
  const chair = furnishing("chair");
  const chairDepth = Number(size?.depth) > 0 ? Number(size.depth) : inch(chair.d);
  let best = null;
  for (const desk of house?.furniture || []) {
    if (desk.kind !== "desk" || desk.id === ignoreId) continue;
    const rad = ((desk.rotation || 0) * Math.PI) / 180;
    // The desk's front direction (its local +y) in plan.
    const fx = -Math.sin(rad);
    const fy = Math.cos(rad);
    const reachOut = (desk.depth || 2.5) / 2 + chairDepth / 2 - 0.5;
    const x = desk.x + fx * reachOut;
    const y = desk.y + fy * reachOut;
    const distance = Math.hypot(point.x - x, point.y - y);
    if (distance > 4) continue;
    if (!best || distance < best.distance) best = { x, y, rotation: ((desk.rotation || 0) + 180) % 360, distance };
  }
  if (best) return { x: round(best.x), y: round(best.y), rotation: round(best.rotation), wallId: null };
  return { x: round(point.x), y: round(point.y), rotation, wallId: null };
}

/** A new furnishing as a furniture record. */
export function makeFurnishing(house, kind, point, rotation = 0, id = nextId("furniture")) {
  const spec = furnishing(kind);
  const pose = furnishPose(house, kind, point, rotation);
  return {
    id,
    kind,
    name: spec.name,
    x: pose.x,
    y: pose.y,
    rotation: pose.rotation,
    width: inch(spec.w),
    depth: inch(spec.d),
  };
}

/** The middle of the piece's back edge, where its water or power point goes. */
export function backPoint(item) {
  const rad = ((item.rotation || 0) * Math.PI) / 180;
  const back = (item.depth || 2) / 2;
  return { x: item.x + Math.sin(rad) * back, y: item.y - Math.cos(rad) * back };
}

/**
 * Keep each furnishing's plumbing fixture or 240 V device with it. Makes a
 * point for a piece that has none (or shares one with a copy), moves it to
 * the wall behind the piece, and removes points whose piece is gone. Mutates.
 */
export function syncFurnishings(house) {
  house.plumbing = house.plumbing || { fixtures: [] };
  house.plumbing.fixtures = house.plumbing.fixtures || [];
  house.electrical = house.electrical || { devices: [] };
  house.electrical.devices = house.electrical.devices || [];
  const lists = { plumbing: house.plumbing.fixtures, electrical: house.electrical.devices };
  const claimed = new Set();
  for (const item of house.furniture || []) {
    const spec = furnishing(item.kind);
    if (!spec?.link) {
      delete item.link;
      continue;
    }
    const list = lists[spec.link.system];
    // Only a piece standing against a wall gets its pipe or circuit.
    if (!nearestWall(house, backPoint(item), 1.5)) {
      delete item.link;
      continue;
    }
    let point = item.link ? list.find((entry) => entry.id === item.link.id) : null;
    if (point && (point.furnitureId !== item.id || claimed.has(point.id))) point = null;
    const at = backPoint(item);
    const fresh = spec.link.system === "plumbing"
      ? fixtureFromClick(house, at, spec.link.kind)
      : deviceFromClick(house, at, spec.link.kind);
    if (point) {
      const { id, ...rest } = fresh;
      void id;
      Object.assign(point, rest, { furnitureId: item.id });
    } else {
      fresh.furnitureId = item.id;
      list.push(fresh);
      point = fresh;
    }
    claimed.add(point.id);
    item.link = { system: spec.link.system, id: point.id };
  }
  const alive = new Set((house.furniture || []).map((item) => item.id));
  house.plumbing.fixtures = house.plumbing.fixtures.filter((entry) => !entry.furnitureId || (alive.has(entry.furnitureId) && claimed.has(entry.id)));
  house.electrical.devices = house.electrical.devices.filter((entry) => !entry.furnitureId || (alive.has(entry.furnitureId) && claimed.has(entry.id)));
  return house;
}

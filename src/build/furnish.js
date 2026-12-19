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
  curtainRod: { name: "Wayfair: How to hang curtains (rod 4–6 in. above the frame and 4–6 in. past each side; floor length ½ in. above the floor)", url: "https://www.wayfair.com/sca/ideas-and-advice/guides/how-to-hang-curtains-T616" },
  curtainApron: { name: "Williams-Sonoma: How to choose the right drapes (apron length about 4 in. below the sill)", url: "https://www.williams-sonoma.com/pages/ws-home/design-inspiration/advice/design-essentials/lighting/choose-the-right-drapes/" },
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
  cabinetSizes: { name: "Angi: standard kitchen cabinet sizes (base 34½ in. tall, 24 in. deep; wall 30–42 in. tall, 12 in. deep; tall 84–96 in., 24 in. wide most common)", url: "https://angi.com/articles/standard-kitchen-cabinet-height.htm" },
  wallCabinetHeight: { name: "Homedit: wall cabinets hang 18 in. above the counter, 54 in. from the floor", url: "https://www.homedit.com/rustic-kitchen-cabinets" },
  island: { name: "Angi: kitchen island size (most people prefer about 3 × 6.5 ft)", url: "https://www.angi.com/articles/kitchen-island-size.htm" },
  islandHeight: { name: "Bob Vila: the standard kitchen island is 36 in. tall", url: "https://www.bobvila.com/articles/kitchen-island-size/" },
  hood: { name: "Whirlpool: canopy hoods 30–36 in. wide, 24–26 in. deep, about 28 in. tall, 20–30 in. above the cooktop", url: "https://www.whirlpool.com/blog/kitchen/range-hood-dimensions.html" },
  microwave: { name: "KitchenAid: countertop microwaves 21–25 in. wide, 16–20 in. deep, 12–15 in. tall", url: "https://www.kitchenaid.com/pinch-of-help/major-appliances/microwave-dimensions.html" },
  cookstove: { name: "Woodstoves.net: Pioneer Baker's Choice wood cookstove, 36 in. wide, 28 in. deep (30½ with handles), 53½ in. tall, cooktop at 32 in.", url: "https://woodstoves.net/pioneer-stoves/bakers-choice-cookstove.htm" },
  itemfitsRef: { name: "ItemFits: standard furniture dimensions (coffee table 48 × 24 × 18, TV stand 60 × 18 × 24, bookcase 36 × 12 × 72, nightstand 24 × 18 × 26, dresser 60 × 18 × 34, sideboard 60 × 18 × 34, filing cabinet 15 × 22 × 28 in.)", url: "https://itemfits.com/reference/furniture-dimensions" },
  armchair: { name: "Castlery: standard armchairs 26–40 in. wide and deep, seat 16–19 in. high", url: "https://www3.castlery.com/us/blog/guide-to-choose-perfect-armchair" },
  rugs: { name: "HOM Furniture: living room rugs come down to 5 × 8, 8 × 10, or 9 × 12 ft", url: "https://www.homfurniture.com/blog/area-alert-5b" },
  tv: { name: "Best Buy: a 65 in. TV is about 56.7 in. wide and 32 in. tall", url: "https://blog.bestbuy.ca/tv-audio/tv-home-theatre-tv-audio/how-wide-is-a-65-inch-tv" },
  woodStove: { name: "True Value: US Stove Ashley wood stove, 22.5 in. wide, 21.5 in. deep, 29.8 in. tall", url: "https://www.truevalue.com/product/463993/us-stove-ashley-hearth-products-1-200-sq-ft-wood-stove-463993/" },
  bench: { name: "Home Depot: Welwick solid oak entry bench, 48 in. wide, 16 in. deep, 18 in. tall", url: "https://homedepot.com/p/Welwick-Designs-Rustic-Oak-Solid-Wood-Entry-Bench-with-Angled-Shoe-Storage-Shelf-18-in-H-x-48-in-W-x-16-in-D-HD9213/320505893" },
  piano: { name: "Yamaha P22 upright piano: 59½ in. wide, 24 in. deep, 45¾ in. tall", url: "https://ca.yamaha.com/en/musical-instruments/pianos/products/upright-pianos/p22-2020/specs.html" },
  crib: { name: "CPSC: a full-size crib is 28 in. × 52⅜ in. inside", url: "https://www.cpsc.gov/FAQ/Full-Size-Baby-Cribs" },
  cribHeight: { name: "Wayfair: cribs are about 35–45 in. tall", url: "https://www.wayfair.ca/sca/ideas-and-advice/guides/sizing-your-nursery-furniture-dimensions-fit-guide-T24080" },
  bunk: { name: "ItemFits: a twin-over-twin bunk bed is about 42 × 78 × 65 in.", url: "https://itemfits.com/dimensions/furniture/bunk_bed_bedroom" },
  doubleVanity: { name: "Angi: double vanities 48–72 in. wide, 21 in. deep standard, 30–36 in. tall", url: "https://angi.com/articles/common-vanity-sizes.htm" },
  freestandingTub: { name: "Kingston Brass: the most common freestanding tub is 60 × 32 × 24 in.", url: "https://kingstonbrass.com/blogs/blog/standard-bathtub-dimension-types-guide" },
  laundrySink: { name: "True Value: Mustee Utilatub 19F laundry tub, 20 in. wide, 24 in. front to back", url: "https://www.truevalue.com/product/436460/mustee-utilatub-18-gallon-20-in-w-x-24-in-l-thermoplastic-laundry-tub-436460/" },
  laundrySinkHeight: { name: "Ferguson: Mustee Utilatub floor-mount laundry tray, 34 in. tall", url: "https://m.ferguson.com/product/el-mustee-sons-utilatub-34-x-40-x-24-in-single-floor-mounting-laundry-tray-m19f/_/R-2183" },
  plant: { name: "Pottery Barn: potted fiddle leaf fig, 5 ft: 31 in. wide, 26 in. deep, 65 in. tall", url: "https://www.potterybarn.com/products/faux-floor-standing-fiddle-leaf-tree-su-2013/pip-print.html" },
  patioTable: { name: "Joss & Main: Vienna teak outdoor dining table for six, 72 × 39 in., 29 in. tall", url: "https://www.jossandmain.com/outdoor/pdp/joss-main-vienna-outdoor-dining-table-xsw10099.html" },
  hammock: { name: "Target: double hammock with a 15 ft stand (stand 180 × 48 × 48 in.)", url: "https://www.target.com/p/-/-/A-75519763" },
  firewood: { name: "Home Depot: Pleasant Hearth 4 ft log rack, 49 × 14 × 48 in.", url: "https://homedepot.ca/product/pleasant-hearth-4-ft-log-rack/1001602564" },
  bike: { name: "Guardian Bikes: an adult large bike is 70 × 25 × 44 in.", url: "https://help.guardianbikes.com/en-US/what-are-the-measurements-and-geometry-of-the-bike-itself-(length-height-width)-523734" },
  raisedBed: { name: "Lowe's: cedar raised garden bed, 48 × 96 in., 14 in. tall (Gardenary recommends 4 × 8 ft)", url: "https://www.lowes.com/pd/-/5019486703" },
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
  { kind: "curtain", group: "Windows", name: "Curtains", icon: "🪟", w: 60, d: 5, h: 120, window: true, source: "curtainRod", note: "Hangs on the room side of the nearest window: the rod 4 in. above the window and 6 in. past each side. Pick hemp, cotton, linen, or ramie, and floor or sill length, on its card." },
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
  // Kitchen
  { kind: "base-cabinet", group: "Kitchen", name: "Base cabinet and counter (3 ft)", icon: "🗄", w: 36, d: 24, h: 36, link: null, source: "cabinetSizes", note: "36 in. wide, 24 in. deep, 34½ in. tall plus a 1½ in. counter. Type a width on its card for a longer run." },
  { kind: "counter-run", group: "Kitchen", name: "Counter run (6 ft)", icon: "🗄", w: 72, d: 24, h: 36, link: null, source: "cabinetSizes", note: "Base cabinets 24 in. deep under a 36 in. counter, 6 ft long. Type a width on its card to fit the wall." },
  { kind: "wall-cabinet", group: "Kitchen", name: "Wall cabinet (3 ft)", icon: "🗄", w: 36, d: 12, h: 30, elev: 54, link: null, source: "cabinetSizes", note: "36 in. wide, 12 in. deep, 30 in. tall, hung 54 in. off the floor (18 in. above the counter). Drawn dashed in the plan because it's overhead." },
  { kind: "pantry", group: "Kitchen", name: "Pantry cabinet", icon: "🗄", w: 24, d: 24, h: 84, link: null, source: "cabinetSizes", note: "Tall cabinet 24 in. wide, 24 in. deep, 84 in. tall." },
  { kind: "island", group: "Kitchen", name: "Kitchen island", icon: "🔲", w: 78, d: 36, h: 36, link: null, free: true, source: "island", note: "About 3 × 6½ ft, 36 in. tall. It stands where you put it; leave 42 in. or more around it to walk and work." },
  { kind: "range-hood", group: "Kitchen", name: "Range hood", icon: "🌬", w: 30, d: 24, h: 28, elev: 60, link: null, source: "hood", note: "Canopy hood 30 in. wide, 24 in. deep, about 28 in. tall, its bottom 24 in. above a 36 in. cooktop. Drawn dashed because it's overhead. Put it on the wall over the stove." },
  { kind: "microwave", group: "Kitchen", name: "Microwave (on the counter)", icon: "📦", w: 22, d: 18, h: 13, elev: 36, link: null, source: "microwave", note: "Countertop microwave 22 in. wide, 18 in. deep, 13 in. tall, sitting on a 36 in. counter." },
  { kind: "cookstove", group: "Kitchen", name: "Wood cookstove", icon: "🔥", w: 36, d: 31, h: 54, link: null, source: "cookstove", note: "Pioneer Baker's Choice: 36 in. wide, 30½ in. deep with handles, 53½ in. tall with its warming shelf, cooktop at 32 in., oven beside the firebox. It needs its own chimney and the clearances in its listing; the app doesn't check them." },
  // Living and dining
  { kind: "armchair", group: "Living", name: "Armchair", icon: "💺", w: 33, d: 33, h: 34, link: null, free: true, source: "armchair", note: "33 × 33 in., the middle of the usual 26–40 in. It stands where you put it; R turns it." },
  { kind: "coffee-table", group: "Living", name: "Coffee table", icon: "▭", w: 48, d: 24, h: 18, link: null, free: true, source: "itemfitsRef", note: "48 × 24 in., 18 in. tall. Stands where you put it." },
  { kind: "side-table", group: "Living", name: "Side table", icon: "▫", w: 22, d: 22, h: 24, link: null, free: true, source: "itemfits", note: "22 × 22 in., 24 in. tall (end tables are 18–24 in. across, 22–26 in. tall)." },
  { kind: "rug-5x8", group: "Living", name: "Rug, 5 × 8 ft", icon: "🟫", w: 96, d: 60, h: 0.5, link: null, free: true, rug: true, source: "rugs", note: "5 × 8 ft. Drawn under the furniture." },
  { kind: "rug-8x10", group: "Living", name: "Rug, 8 × 10 ft", icon: "🟫", w: 120, d: 96, h: 0.5, link: null, free: true, rug: true, source: "rugs", note: "8 × 10 ft. Drawn under the furniture." },
  { kind: "rug-9x12", group: "Living", name: "Rug, 9 × 12 ft", icon: "🟫", w: 144, d: 108, h: 0.5, link: null, free: true, rug: true, source: "rugs", note: "9 × 12 ft. Drawn under the furniture." },
  { kind: "bookcase", group: "Living", name: "Bookcase", icon: "📚", w: 36, d: 12, h: 72, link: null, source: "itemfitsRef", note: "36 in. wide, 12 in. deep, 72 in. tall. Sits against a wall." },
  { kind: "tv-stand", group: "Living", name: "TV on a stand (65 in.)", icon: "📺", w: 60, d: 18, h: 56, link: null, source: "itemfitsRef", note: "Stand 60 × 18 in., 24 in. tall, with a 65 in. TV on it (56.7 in. wide, 32 in. tall; Best Buy)." },
  { kind: "wood-stove", group: "Living", name: "Wood stove", icon: "🔥", w: 22.5, d: 21.5, h: 30, link: null, free: true, source: "woodStove", note: "US Stove Ashley: 22½ in. wide, 21½ in. deep, 30 in. tall, with its pipe up through the ceiling. It stands where you put it; it needs a non-combustible hearth and the clearances in its listing, which the app doesn't check." },
  { kind: "bench", group: "Living", name: "Bench", icon: "▬", w: 48, d: 16, h: 18, link: null, free: true, source: "bench", note: "Solid wood bench 48 in. wide, 16 in. deep, 18 in. tall. Stands where you put it." },
  { kind: "piano", group: "Living", name: "Upright piano", icon: "🎹", w: 59.5, d: 24, h: 46, link: null, source: "piano", note: "Yamaha P22: 59½ in. wide, 24 in. deep, 45¾ in. tall. Leave about 2 ft in front for the bench." },
  { kind: "sideboard", group: "Dining", name: "Sideboard", icon: "🗄", w: 60, d: 18, h: 34, link: null, source: "itemfitsRef", note: "60 in. wide, 18 in. deep, 34 in. tall." },
  // Bedroom, office, bath, laundry
  { kind: "nightstand", group: "Bedroom", name: "Nightstand", icon: "▫", w: 24, d: 18, h: 26, link: null, source: "itemfitsRef", note: "24 × 18 in., 26 in. tall." },
  { kind: "dresser", group: "Bedroom", name: "Dresser", icon: "🗄", w: 60, d: 18, h: 34, link: null, source: "itemfitsRef", note: "6-drawer dresser 60 in. wide, 18 in. deep, 34 in. tall." },
  { kind: "crib", group: "Bedroom", name: "Crib", icon: "🧸", w: 55.5, d: 31, h: 40, link: null, source: "crib", note: "A full-size crib is 28 × 52⅜ in. inside (CPSC); the rails are drawn 1½ in. each, which is assumed. About 40 in. tall (cribs are 35–45 in.)." },
  { kind: "bunk-bed", group: "Bedroom", name: "Bunk bed (twin over twin)", icon: "🛏", w: 42, d: 78, h: 65, link: null, source: "bunk", note: "42 in. wide, 78 in. long, 65 in. tall. The head goes to the nearest wall." },
  { kind: "filing-cabinet", group: "Office", name: "Filing cabinet", icon: "🗄", w: 15, d: 22, h: 28, link: null, source: "itemfitsRef", note: "2-drawer, 15 in. wide, 22 in. deep, 28 in. tall." },
  { kind: "double-vanity", group: "Bath", name: "Double vanity", icon: "🚰", w: 72, d: 22, h: 34.5, link: { system: "plumbing", kind: "lavatory" }, source: "doubleVanity", note: "72 in. wide, 22 in. deep, 34½ in. tall, two basins. It's one plumbing point; add a second lavatory with the Water tool if the drains need it." },
  { kind: "freestanding-tub", group: "Bath", name: "Freestanding tub", icon: "🛁", w: 60, d: 32, h: 24, link: { system: "plumbing", kind: "tub" }, source: "freestandingTub", note: "60 × 32 in., 24 in. tall: the most common freestanding size. Its long side goes toward the nearest wall, where its drain and filler are." },
  { kind: "laundry-sink", group: "Laundry", name: "Laundry sink", icon: "🚰", w: 20, d: 24, h: 34, link: { system: "plumbing", kind: "laundry-sink" }, source: "laundrySink", note: "Utility tub 20 in. wide, 24 in. front to back, 34 in. tall." },
  // Outdoor and garden
  { kind: "plant", group: "Outdoor and plants", name: "Potted plant (5 ft)", icon: "🪴", w: 31, d: 26, h: 65, link: null, free: true, source: "plant", note: "A 5 ft fiddle leaf fig: 31 × 26 in. across the leaves, 65 in. tall." },
  { kind: "patio-dining", group: "Outdoor and plants", name: "Outdoor table for 6", icon: "🌳", w: 108, d: 75, h: 34, link: null, free: true, seats: 6, table: { length: 72, width: 39 }, source: "patioTable", note: "Teak table 72 × 39 in. with six chairs (two each side, one at each end). The size shown includes the chairs." },
  { kind: "hammock", group: "Outdoor and plants", name: "Hammock on a stand", icon: "🏝", w: 180, d: 48, h: 48, link: null, free: true, source: "hammock", note: "Double hammock on a 15 ft stand: 180 × 48 in., 48 in. tall." },
  { kind: "firewood-rack", group: "Outdoor and plants", name: "Firewood rack (4 ft)", icon: "🪵", w: 49, d: 14, h: 48, link: null, source: "firewood", note: "Steel log rack 49 × 14 in., 48 in. tall, about a quarter cord." },
  { kind: "bike", group: "Outdoor and plants", name: "Bicycle", icon: "🚲", w: 70, d: 25, h: 44, link: null, free: true, source: "bike", note: "Adult bike 70 in. long, 25 in. across the handlebars, 44 in. tall." },
  { kind: "raised-bed", group: "Outdoor and plants", name: "Raised garden bed (4 × 8 ft)", icon: "🥬", w: 96, d: 48, h: 14, link: null, free: true, source: "raisedBed", note: "Cedar bed 4 × 8 ft, 14 in. tall." },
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

/** How far off the floor the piece's bottom is, in feet (wall cabinets, hoods, a microwave on the counter). */
export function furnishingElevation(kind) {
  const spec = furnishing(kind);
  return spec?.elev ? inch(spec.elev) : 0;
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
  if (spec.window) return curtainPose(house, point, rotation, size);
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

// Curtains: fabric, length, and how they hang (sources: curtainRod, curtainApron).
export const CURTAIN_FABRICS = [
  { id: "hemp", label: "Hemp", color: "#CBBE9C" },
  { id: "cotton", label: "Cotton", color: "#F3EFE6" },
  { id: "linen", label: "Linen", color: "#DCCFB5" },
  { id: "ramie", label: "Ramie", color: "#E3E1D2" },
];
export const CURTAIN_DROPS = [
  { id: "floor", label: "Floor length" },
  { id: "sill", label: "Sill length" },
];
const ROD_ABOVE = 4 / 12; // above the window top
const ROD_PAST = 6 / 12; // past each side of the window
const FLOOR_GAP = 0.5 / 12; // floor length stops this far above the floor
const APRON = 4 / 12; // sill length ends this far below the sill
const CURTAIN_DEPTH = 5 / 12;

export function curtainFabric(id) {
  return CURTAIN_FABRICS.find((item) => item.id === id) || CURTAIN_FABRICS[0];
}

/** A curtain hung on one side of a window. `side` is +1 or -1 along the wall's left normal. */
function curtainFit(house, opening, side, info = {}, keepWidth = null) {
  const wall = (house.walls || []).find((item) => item.id === opening.wallId);
  if (!wall) return null;
  const len = Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y) || 1;
  const ux = (wall.end.x - wall.start.x) / len;
  const uy = (wall.end.y - wall.start.y) / len;
  const nx = -uy * side;
  const ny = ux * side;
  const mid = (Number(opening.offset) || 0) + (Number(opening.width) || 0) / 2;
  const out = (Number(wall.thickness) || 0.5) / 2 + CURTAIN_DEPTH / 2 + 0.02;
  const sill = Number(opening.sill) || 0;
  const drop = info.drop === "sill" ? "sill" : "floor";
  const top = sill + (Number(opening.height) || 4) + ROD_ABOVE;
  const bottom = drop === "sill" ? Math.max(FLOOR_GAP, sill - APRON) : FLOOR_GAP;
  const turn = (Math.atan2(-nx, ny) * 180) / Math.PI;
  return {
    x: round(wall.start.x + ux * mid + nx * out),
    y: round(wall.start.y + uy * mid + ny * out),
    rotation: round(((turn % 360) + 360) % 360),
    width: round(keepWidth || (Number(opening.width) || 3) + 2 * ROD_PAST),
    depth: round(CURTAIN_DEPTH),
    wallId: wall.id,
    curtain: { fabric: curtainFabric(info.fabric).id, drop, openingId: opening.id, side, top: round(top), bottom: round(bottom), ...(keepWidth ? { typed: true } : {}) },
  };
}

/**
 * Curtains snap to the nearest window within 4 ft of the point, on the side of
 * the wall the point is on. A width typed on the card stays while it hangs on
 * the same window. With no window near, it stays at the point and has no
 * `openingId` (placing it then is refused).
 */
function curtainPose(house, point, rotation, size) {
  const info = size?.curtain || {};
  let best = null;
  for (const opening of house?.openings || []) {
    if (opening.type !== "window") continue;
    const wall = (house.walls || []).find((item) => item.id === opening.wallId);
    if (!wall) continue;
    const len = Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y) || 1;
    const ux = (wall.end.x - wall.start.x) / len;
    const uy = (wall.end.y - wall.start.y) / len;
    const along = (point.x - wall.start.x) * ux + (point.y - wall.start.y) * uy;
    const across = -(point.x - wall.start.x) * uy + (point.y - wall.start.y) * ux;
    const a = Number(opening.offset) || 0;
    const b = a + (Number(opening.width) || 0);
    const gap = Math.max(0, a - along, along - b);
    const dist = Math.hypot(gap, across);
    if (dist <= 4 && (!best || dist < best.dist)) best = { opening, dist, side: across >= 0 ? 1 : -1 };
  }
  if (!best) return { x: point.x, y: point.y, rotation, wallId: null, curtain: { ...info, openingId: null } };
  const same = info.typed && info.openingId === best.opening.id && info.side === best.side && Number(size?.width) > 0;
  return curtainFit(house, best.opening, best.side, info, same ? Number(size.width) : null);
}

/** Keep each curtain on its window when the window or wall moves; mutates. */
export function followWindows(house) {
  for (const item of house.furniture || []) {
    const info = item.curtain;
    if (item.kind !== "curtain" || !info?.openingId) continue;
    const opening = (house.openings || []).find((entry) => entry.id === info.openingId);
    if (!opening) {
      item.curtain = { ...info, openingId: null };
      continue;
    }
    const fit = curtainFit(house, opening, info.side || 1, info, info.typed ? item.width : null);
    if (fit) Object.assign(item, { x: fit.x, y: fit.y, rotation: fit.rotation, width: fit.width, curtain: fit.curtain });
  }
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
    width: pose.width || inch(spec.w),
    depth: pose.depth || inch(spec.d),
    ...(pose.curtain ? { curtain: pose.curtain } : {}),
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
  followWindows(house);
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

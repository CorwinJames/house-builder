import assert from "node:assert/strict";
import Ajv from "ajv/dist/2020.js";
import schema from "../schemas/house.schema.json" with { type: "json" };
import sample from "../data/sample-house.json" with { type: "json" };
import { decorateHouse } from "../src/build/walls.js";
import { reviewHouse, applyEdits, wallR, REVIEW_SOURCES } from "../src/efficiency/review.js";
import { selectionSet, rotateSelection, stretchSelection } from "../src/build/transform.js";
import { fixtureFromClick } from "../src/plumbing/design.js";
import { makeWall } from "../src/build/walls.js";
import { syncRooms } from "../src/build/rooms.js";
import { lookUpLot, looksLikeParcel, groundSlope } from "../src/site/lookup.js";

const ajv = new Ajv({ allErrors: true, strict: false });
const validate = ajv.compile(schema);
const base = decorateHouse(structuredClone(sample));
base.solar = { place: { name: "Port Townsend", lat: 48.117, lon: -122.76 }, climate: { hdd65: 5500 } };

// R-values the app uses: hempcrete R-2 per inch, rammed earth R-0.25 per inch.
assert.equal(wallR({ assemblyId: "hempcrete-exterior" }), 18, "12 in hempcrete (9 in core) is R-18");
assert.equal(Math.round(wallR({ assemblyId: "hempcrete-exterior-thick" })), 40, "thick hempcrete is R-40");
assert.equal(wallR({ assemblyId: "rammed-earth-exterior" }), 4.5, "18 in rammed earth is R-4.5");

const review = reviewHouse(base);
const ids = review.edits.map((e) => e.id);
for (const want of ["walls-r40", "rammed-inside", "ceiling-r60", "sun-eave", "mass-floors", "natural-partitions"]) assert.ok(ids.includes(want), `sample gets ${want}`);
for (const edit of review.edits) {
  assert.ok(edit.title && edit.summary && edit.why && edit.math.length, `${edit.id} explains itself`);
  for (const src of edit.sources) assert.ok(REVIEW_SOURCES[src]?.url?.startsWith("https://"), `${edit.id} source ${src} has a URL`);
  const next = edit.apply(base);
  assert.notEqual(next, base, `${edit.id} returns a new house`);
  assert.ok(validate(next), `${edit.id} result matches the schema: ${JSON.stringify(validate.errors?.slice(0, 2))}`);
}
// Yearly numbers appear when the climate is known.
assert.ok(review.edits.find((e) => e.id === "walls-r40").math.some((l) => l.startsWith("Per year")), "yearly line with HDD");
// Applying does not change the original.
const before = JSON.stringify(base);
applyEdits(base, review.edits);
assert.equal(JSON.stringify(base), before, "original house untouched");
// After accepting all, the review has nothing left to suggest.
const all = applyEdits(base, review.edits);
assert.deepEqual(reviewHouse(all).edits.map((e) => e.id), [], "accepting all leaves nothing");
assert.ok(all.walls.filter((w) => w.assemblyId === "hempcrete-exterior-thick").length >= 6, "outside walls are R-40");
assert.equal(all.energy.ceilingR, 60);
// Every accepted edit still makes a file the app can open (south glass once added
// a phase field to windows, which made Sophie's saved plan unreadable).
assert.ok(validate(decorateHouse(structuredClone(all))), `accepted edits match the schema: ${JSON.stringify(validate.errors?.slice(0, 2))}`);
for (const edit of review.edits) assert.ok(validate(decorateHouse(edit.apply(base))), `${edit.id} matches the schema: ${JSON.stringify(validate.errors?.slice(0, 2))}`);
const bare = structuredClone(base);
bare.openings = bare.openings.filter((o) => o.type !== "window");
const southGlass = reviewHouse(bare).edits.find((e) => e.id === "south-glass");
assert.ok(southGlass, "a plan with no windows is offered south glass");
assert.ok(validate(decorateHouse(southGlass.apply(bare))), `south glass matches the schema: ${JSON.stringify(validate.errors?.slice(0, 2))}`);
// Each edit alone also clears itself.
for (const edit of review.edits) assert.ok(!reviewHouse(edit.apply(base)).edits.some((e) => e.id === edit.id), `${edit.id} clears itself`);
// Notes are advice with sources.
assert.ok(review.notes.some((n) => n.id === "airtight"));
assert.ok(review.notes.some((n) => n.id === "superwindows"));

// A house turned 30° off south gets a turn suggestion that brings it back.
const picks = [...base.walls.map((w) => ({ type: "wall", id: w.id })), ...base.rooms.map((r) => ({ type: "room", id: r.id }))];
const turned = rotateSelection(base, selectionSet(base, picks), 30, null, { detach: false }).house;
const turn = reviewHouse(turned).edits.find((e) => e.id === "face-south");
assert.ok(turn, "turned house gets face-south");
assert.ok(!reviewHouse(turn.apply(turned)).edits.some((e) => e.id === "face-south"), "turn edit faces it south");

// No place: no sun suggestions, but the walls still.
const noPlace = structuredClone(base);
delete noPlace.solar;
const plain = reviewHouse(noPlace).edits.map((e) => e.id);
assert.ok(plain.includes("walls-r40") && !plain.includes("sun-eave"), "without a place, no sun edits");

// Water heater far from the taps gets moved toward them.
const centre = (r) => ({ x: r.polygon.reduce((s, p) => s + p.x, 0) / r.polygon.length, y: r.polygon.reduce((s, p) => s + p.y, 0) / r.polygon.length });
const pipes = structuredClone(base);
const bath = pipes.rooms.find((r) => /bath/i.test(r.name));
const kitchen = pipes.rooms.find((r) => /kitchen/i.test(r.name));
const far = pipes.rooms.filter((r) => r.phase === "future").sort((a, b) => centre(b).x - centre(a).x)[0] || pipes.rooms[0];
pipes.plumbing = { ...(pipes.plumbing || {}), fixtures: [
  { ...fixtureFromClick(pipes, centre(bath), "lavatory"), id: "t-lav" },
  { ...fixtureFromClick(pipes, centre(kitchen), "kitchen-sink"), id: "t-sink" },
  { ...fixtureFromClick(pipes, centre(far), "water-heater"), id: "t-wh" },
] };
const heater = reviewHouse(pipes).edits.find((e) => e.id === "heater-core");
if (heater) {
  const moved = heater.apply(pipes).plumbing.fixtures.find((f) => f.id === "t-wh");
  assert.equal(moved.kind, "water-heater");
  assert.ok(moved.x !== pipes.plumbing.fixtures[2].x || moved.y !== pipes.plumbing.fixtures[2].y, "heater moved");
}

// Natural materials only: no suggestion puts concrete or gypsum in.
const natural = applyEdits(base, review.edits);
assert.ok(!natural.rooms.some((r) => r.finish === "concrete"), "no concrete floors after accepting all");
assert.ok(!natural.walls.some((w) => w.assemblyId === "interior-partition"), "no gypsum partitions after accepting all");
assert.ok(natural.rooms.some((r) => r.finish === "earth"), "sunny rooms get earthen floors");

// A drawn house with a 2 ft step: the step is lined up, the same rooms stay.
let drawn = decorateHouse({ ...structuredClone(sample), sample: false, site: undefined, walls: [], rooms: [], openings: [], joins: [], plumbing: { fixtures: [] }, electrical: { devices: [] }, furniture: [], skylights: [], constraints: [], images: [], groups: [], columns: [] });
const seg = (a, b, ext = true) => drawn.walls.push({ ...makeWall({ x: a[0], y: a[1] }, { x: b[0], y: b[1] }, ext ? "hempcrete-exterior" : "interior-partition"), id: `w${drawn.walls.length}` });
seg([0, 0], [20, 0]); seg([20, -2], [34, -2]); seg([20, -2], [20, 0]); seg([34, -2], [34, 16]); seg([34, 16], [34, 30]); seg([34, 30], [0, 30]); seg([0, 30], [0, 16]); seg([0, 16], [0, 0]);
seg([20, 0], [20, 16], false); seg([0, 16], [20, 16], false); seg([20, 16], [34, 16], false);
drawn = syncRooms(decorateHouse(drawn));
drawn.rooms.forEach((r, i) => (r.name = `Room ${i}`));
drawn.solar = base.solar;
const drawnReview = reviewHouse(drawn);
assert.equal(drawnReview.shape.corners, 6, "the step makes six corners");
const jog = drawnReview.edits.find((e) => e.id === "straighten-jogs");
assert.ok(jog, "step found");
const flat = jog.apply(drawn);
assert.equal(reviewHouse(flat).shape.corners, 4, "lined up: four corners");
assert.deepEqual(flat.rooms.map((r) => r.name).sort(), drawn.rooms.map((r) => r.name).sort(), "same rooms after lining up");
const stretch = drawnReview.edits.find((e) => e.id === "stretch-east-west");
assert.ok(stretch, "a nearly square house gets the east-west stretch");
assert.ok(reviewHouse(stretch.apply(drawn)).shape.aspect >= 1.45, "stretched to about 1.5 : 1");
const mod = drawnReview.edits.find((e) => e.id === "two-foot-module");
assert.ok(mod, "35 x 33 ft gets rounded to 2 ft steps");
const box = reviewHouse(mod.apply(drawn)).shape.box;
assert.ok(Math.abs(box.w - 36) < 0.02 && Math.abs(box.d - 34) < 0.02, `outside 36 x 34 ft, got ${box.w} x ${box.d}`);
// A house long north-south gets a quarter turn, not a rebuild.
const tall = syncRooms(stretchSelection(drawn, selectionSet(drawn, [...drawn.walls.map((w) => ({ type: "wall", id: w.id })), ...drawn.rooms.map((r) => ({ type: "room", id: r.id }))]), 0.6, 1.6, null, { detach: false }).house);
assert.ok(reviewHouse(tall).shape.aspect < 0.8, "test house is long north-south");
const longEdit = reviewHouse(tall).edits.find((e) => e.id === "long-east-west");
assert.ok(longEdit, "long north-south house gets a quarter turn");
const turnedTall = longEdit.apply(tall);
assert.ok(reviewHouse(turnedTall).shape.aspect > 1.25, "after the turn it is long east-west");
assert.deepEqual(turnedTall.rooms.map((r) => r.name).sort(), tall.rooms.map((r) => r.name).sort(), "same rooms after the turn");

// Finding the lot: parcel number vs address, and the services' answers turned into a site.
assert.ok(looksLikeParcel("001161002") && looksLikeParcel("031-001161002") && !looksLikeParcel("76 S 8th St, Port Townsend"));
const ring = [[-122.8070, 48.0965], [-122.8060, 48.0965], [-122.8060, 48.0975], [-122.8070, 48.0975], [-122.8070, 48.0965]];
const calls = [];
const fakeFetch = async (url) => {
  calls.push(url);
  const ok = (body) => ({ ok: true, json: async () => body });
  if (url.includes("GeocodeServer")) return ok({ candidates: [{ address: "76 S 8th St, Port Townsend, WA", score: 100, location: { x: -122.8065, y: 48.097 } }] });
  if (url.includes("WADNR")) return ok({ features: [{ properties: { ORIG_PARCEL_ID: "001161002", SITUS_ADDRESS: "76 S 8TH ST", SITUS_CITY_NM: "PORT TOWNSEND" }, geometry: { type: "MultiPolygon", coordinates: [[ring]] } }] });
  if (url.includes("epqs")) { const y = Number(new URL(url).searchParams.get("y")); return ok({ value: 100 + (y - 48.0965) * 364000 * 0.1 }); }
  return { ok: false, json: async () => ({}) };
};
const lot = await lookUpLot("76 S 8th St, Port Townsend", fakeFetch);
assert.equal(lot.parcel.parcelId, "001161002");
assert.ok(calls.some((u) => u.includes("COUNTY_NM") || u.includes("geometry=")), "parcel asked by point");
assert.equal(lot.terrain.grid.elevations.length, 16);
const slope = groundSlope(lot.terrain);
assert.ok(Math.abs(slope.percent - 10) < 0.5 && (slope.downhill > 170 && slope.downhill < 190), `falls 10% to the south, got ${slope.percent} toward ${slope.downhill}`);
const byNumber = await lookUpLot("001161002", fakeFetch);
assert.ok(calls.at(-17).includes("ORIG_PARCEL_ID%3D%27001161002%27"), "parcel asked by number");
assert.equal(byNumber.label, "76 S 8TH ST, PORT TOWNSEND");
const onLot = { ...structuredClone(base), site: lot };
const lotReview = reviewHouse(onLot);
assert.ok(lotReview.notes.some((n) => n.id === "land"), "lot note");
assert.ok(lotReview.notes.some((n) => n.id === "berm-north"), "falls to the south: berm the north side");
assert.ok(validate(onLot), `site matches the schema: ${JSON.stringify(validate.errors?.slice(0, 2))}`);

console.log(`review: ${review.edits.length} edits, ${review.notes.length} notes on the sample; all checks pass`);

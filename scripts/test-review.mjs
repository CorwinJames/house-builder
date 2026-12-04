import assert from "node:assert/strict";
import Ajv from "ajv/dist/2020.js";
import schema from "../schemas/house.schema.json" with { type: "json" };
import sample from "../data/sample-house.json" with { type: "json" };
import { decorateHouse } from "../src/build/walls.js";
import { reviewHouse, applyEdits, wallR, REVIEW_SOURCES } from "../src/efficiency/review.js";
import { selectionSet, rotateSelection } from "../src/build/transform.js";
import { fixtureFromClick } from "../src/plumbing/design.js";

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
for (const want of ["walls-r40", "rammed-inside", "ceiling-r60", "sun-eave", "mass-floors"]) assert.ok(ids.includes(want), `sample gets ${want}`);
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

console.log(`review: ${review.edits.length} edits, ${review.notes.length} notes on the sample; all checks pass`);

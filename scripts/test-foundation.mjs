import assert from "node:assert/strict";
import Ajv from "ajv/dist/2020.js";
import schema from "../schemas/house.schema.json" with { type: "json" };
import sample from "../data/sample-house.json" with { type: "json" };
import prices from "../data/prices.json" with { type: "json" };
import { decorateHouse } from "../src/build/walls.js";
import { applyFix, evaluateRules } from "../src/rules/index.js";
import { takeoff } from "../src/cost/takeoff.js";
import { FOUNDATION_TYPES, boltSpots, foundationPlan, foundationQuantities, foundationWarnings, tableFooting } from "../src/foundation/foundation.js";

const ajv = new Ajv({ allErrors: true, strict: false });
const validate = ajv.compile(schema);
const base = decorateHouse(structuredClone(sample));
const withF = (foundation, extra = {}) => ({ ...structuredClone(base), foundation, ...extra });
const ids = (house) => foundationWarnings(house).map((f) => f.id);

// No foundation chosen: nothing drawn, no findings, the allowance stays in the cost list.
assert.equal(foundationPlan(base), null);
assert.equal(foundationWarnings(base).length, 0);
assert.ok(takeoff(base).some((row) => row.id === "allowance-foundation"));

// Every type validates, cites sources, and draws a footing under every outside wall.
const outside = base.walls.filter((w) => w.role === "exterior").length;
for (const type of FOUNDATION_TYPES) {
  const house = withF({ type: type.id });
  assert.ok(validate(house), `${type.id}: ${JSON.stringify(validate.errors)}`);
  assert.equal(foundationPlan(house).runs.length, outside, type.id);
  assert.ok(type.sources.length, type.id);
}
assert.ok(!validate(withF({ type: "rubble-stone-wall" })), "rubble stone walls aren't offered");

// Table R403.1(1): 1,500 psf, first snow band.
assert.deepEqual(tableFooting(1, "crawl", 1500), { widthIn: 12, thickIn: 6 });
assert.deepEqual(tableFooting(2, "crawl", 1500), { widthIn: 15, thickIn: 6 });
assert.deepEqual(tableFooting(2, "slab", 1500), { widthIn: 13, thickIn: 6 });
assert.deepEqual(tableFooting(2, "crawl", 2000), { widthIn: 12, thickIn: 6 });

// Anchor bolts: within 12 in. of each end, at most 6 ft apart, at least two.
for (const len of [3, 6, 13, 36.5]) {
  const spots = boltSpots(len);
  assert.ok(spots.length >= 2, `${len}`);
  assert.ok(spots[0] <= 1 + 1e-9 && len - spots.at(-1) <= 1 + 1e-9, `${len} ends`);
  for (let i = 1; i < spots.length; i += 1) assert.ok(spots[i] - spots[i - 1] <= 6 + 1e-9, `${len} gap`);
}

// Code checks with fixes that the app can apply.
const small = withF({ type: "stem-crawl", stories: 2, footingWidthIn: 12, footingThickIn: 5, depthIn: 10, aboveGradeIn: 4, crawlIn: 12, drains: false });
const found = ids(small);
for (const id of ["foundation-footing-width", "foundation-footing-thickness", "foundation-footing-depth", "foundation-stem-height", "foundation-sill-clearance", "foundation-crawl-clearance", "foundation-drains", "foundation-soil-test", "foundation-heavy-walls"]) assert.ok(found.includes(id), id);
let fixed = small;
for (const finding of evaluateRules(small).filter((f) => f.fix?.id === "foundation-set")) fixed = applyFix(fixed, finding) || fixed;
const left = ids(fixed);
for (const id of ["foundation-footing-width", "foundation-footing-thickness", "foundation-footing-depth", "foundation-crawl-clearance", "foundation-drains"]) assert.ok(!left.includes(id), `${id} fixed`);
assert.equal(fixed.foundation.footingWidthIn, 15);

// Engineer types say so; the slab type checks its R-10.
assert.ok(ids(withF({ type: "rubble-trench" })).includes("foundation-engineer"));
assert.ok(ids(withF({ type: "helical" })).includes("foundation-engineer"));
assert.ok(!ids(withF({ type: "stem-crawl" })).includes("foundation-engineer"));
assert.ok(ids(withF({ type: "slab-glass", glassIn: 4 })).includes("foundation-slab-insulation"));
assert.ok(!ids(withF({ type: "slab-glass", glassIn: 6 })).includes("foundation-slab-insulation"));

// Under the 2024 edition, sections other than R403.1.3 are marked to confirm.
const depth = foundationWarnings(small).find((f) => f.id === "foundation-footing-depth");
assert.equal(depth.citation.code, "2024 IRC");
assert.equal(depth.citation.confirmSection, true);
assert.equal(foundationWarnings({ ...small, code: { edition: "2021" } }).find((f) => f.id === "foundation-footing-depth").citation.confirmSection, false);

// A slope steeper than 1 in 10 along a wall asks for a stepped footing (R403.1.5).
const sloped = withF({ type: "stem-crawl" }, { site: { ...(base.site || {}), sample: false, terrain: { plane: { base: 0, east: 0.2, north: 0 } } } });
assert.ok(foundationWarnings(sloped).some((f) => f.ruleId === "foundation.step"));

// Cost: quantities replace the allowance; prices exist for every row; only Glavel has an amount.
const glass = withF({ type: "slab-glass" });
const rows = foundationQuantities(glass, "full");
assert.deepEqual(rows.map((r) => r.id), ["foundation-concrete", "foundation-rebar", "anchor-bolt", "foamed-glass-gravel"]);
for (const row of [...rows, ...foundationQuantities(withF({ type: "rubble-trench" })), ...foundationQuantities(withF({ type: "helical" }))]) {
  const record = prices.records.find((p) => p.id === row.id);
  assert.ok(record, row.id);
  if (record.amount != null) assert.ok(record.url, row.id);
}
assert.ok(!takeoff(glass).some((row) => row.id === "allowance-foundation"));

console.log(`foundation ok: ${FOUNDATION_TYPES.length} types, ${outside} footing runs on the sample, ${rows[0].quantity} cu yd of concrete for the slab type`);

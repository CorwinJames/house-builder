import assert from "node:assert/strict";
import Ajv from "ajv/dist/2020.js";
import schema from "../schemas/house.schema.json" with { type: "json" };
import sample from "../data/sample-house.json" with { type: "json" };
import { decorateHouse } from "../src/build/walls.js";
import { buildableRing } from "../src/site/design.js";
import { FACT_QUESTIONS, frontSetback, openFacts, permitList, publishedPermitFees } from "../src/permits/permits.js";

const ajv = new Ajv({ allErrors: true, strict: false });
const validate = ajv.compile(schema);
const base = decorateHouse(structuredClone(sample));
const withFacts = (facts, status) => ({ ...structuredClone(base), permits: { facts, ...(status ? { status } : {}) } });

// With nothing answered, every question is open and the site-dependent permits say "answer first".
assert.equal(openFacts(base).length, FACT_QUESTIONS.length - 1, "road class waits for the road");
const blank = permitList(base);
assert.equal(blank.find((p) => p.id === "road-approach").needed, null);
assert.equal(blank.find((p) => p.id === "building").needed, true);
// The county's order: water, septic, address and road approach before the building permit.
const order = blank.map((p) => p.id);
for (const first of ["water", "septic", "address", "road-approach"]) assert.ok(order.indexOf(first) < order.indexOf("building"), first);
// The sample has hempcrete walls, so the alternative material approval is listed.
assert.ok(order.includes("alternative-material"));

// Every permit cites at least one source with a URL, and every step list is non-empty.
for (const permit of blank) {
  assert.ok(permit.sources.length && permit.sources.every((src) => /^https:\/\//.test(src.url)), permit.id);
  assert.ok(permit.steps.length, permit.id);
}

// County road: road approach needed, with the published $236 fee; front setback by road class.
const county = withFacts({ road: "county", roadClass: "major-collector", water: "well", sewage: "septic", address: "needs", shore: "none", wetSlope: "no", electrical: "owner" });
assert.ok(validate(county), JSON.stringify(validate.errors));
assert.equal(openFacts(county).length, 0);
const list = permitList(county);
assert.equal(list.find((p) => p.id === "road-approach").needed, true);
assert.deepEqual(publishedPermitFees(county).map((f) => [f.id, f.amount]), [["road-approach", 236]]);
assert.equal(frontSetback(county.permits.facts), 30);
assert.equal(list.find((p) => p.id === "critical-areas").needed, false);
assert.match(list.find((p) => p.id === "electrical").title, /Owner/);
assert.match(list.find((p) => p.id === "water").steps.join(" "), /72 hours/);

// Private road: no approach permit, no front setback from a road class.
const priv = withFacts({ road: "private" });
assert.equal(permitList(priv).find((p) => p.id === "road-approach").needed, false);
assert.equal(frontSetback(priv.permits.facts), null);

// Water within 300 ft: critical areas review with the 160 ft buffer and setback.
const shore = permitList(withFacts({ shore: "marine" })).find((p) => p.id === "critical-areas");
assert.equal(shore.needed, true);
assert.match(shore.steps.join(" "), /160 ft/);

// A water system and sewer swap the well and septic steps.
const town = permitList(withFacts({ water: "purveyor", sewage: "sewer" }));
assert.match(town.find((p) => p.id === "water").steps.join(" "), /Water Availability Notification/);
assert.equal(town.find((p) => p.id === "septic").title, "Sewer commitment letter");

// Status and number are saved and read back.
const tracked = withFacts({}, { septic: { status: "submitted", number: "SEP26-0001" } });
assert.ok(validate(tracked), JSON.stringify(validate.errors));
const septic = permitList(tracked).find((p) => p.id === "septic");
assert.equal(septic.status, "submitted");
assert.equal(septic.number, "SEP26-0001");
assert.ok(!validate(withFacts({ road: "freeway" })));

// The site's front setback narrows the buildable area when it's applied.
const lot = { parcel: { ring: [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 200 }, { x: 0, y: 200 }] } };
const minY = (ring) => Math.min(...ring.map((p) => p.y));
assert.equal(Math.round(minY(buildableRing(lot))), 20);
assert.equal(Math.round(minY(buildableRing({ ...lot, zone: { frontFt: 50 } }))), 50);

console.log(`permits ok: ${list.length} permits for a county-road lot with a well and septic`);

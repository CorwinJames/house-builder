import assert from "node:assert/strict";
import Ajv from "ajv/dist/2020.js";
import schema from "../schemas/house.schema.json" with { type: "json" };
import sample from "../data/sample-house.json" with { type: "json" };
import { decorateHouse } from "../src/build/walls.js";
import { scoreBrief, nameMatches, sharesWall, doorPairs, glassSides, matchRooms, newLine } from "../src/brief/brief.js";

const ajv = new Ajv({ allErrors: true, strict: false });
const validate = ajv.compile(schema);
const base = decorateHouse(structuredClone(sample));
const room = (name) => base.rooms.find((r) => r.name === name);

// Names: every word of the line, as whole words.
assert.ok(nameMatches("Bedroom", "Bedroom 2"));
assert.ok(nameMatches("bedroom", "Primary bedroom"));
assert.ok(!nameMatches("Bath", "Bathroom"));
assert.ok(nameMatches("Bath", "Hall bath"));

// Exact names are taken before partial ones, and a room only goes to one line.
const lines = [
  { id: "a", name: "Bedroom", count: 3 },
  { id: "b", name: "Primary bedroom" },
];
const matched = matchRooms(base, lines);
assert.deepEqual(matched.get("b").rooms.map((r) => r.name), ["Primary bedroom"], "exact line keeps its room");
assert.deepEqual(matched.get("a").rooms.map((r) => r.name).sort(), ["Bedroom", "Bedroom 2"], "the rest go to Bedroom");

// Neighbours: kitchen and living room share a wall; kitchen and garage don't.
assert.ok(sharesWall(room("Kitchen"), room("Living room")), "kitchen beside living room");
assert.ok(!sharesWall(room("Office"), room("Garage")), "office not beside garage");

// Doors join rooms on both sides.
const pairs = doorPairs(base);
assert.ok(pairs.length > 0, "some interior doors join rooms");

// The living room has south glass in the sample.
assert.ok(glassSides(base).get(room("Living room").id)?.has("south"), "living room has south glass");

// A full brief.
const house = structuredClone(base);
house.brief = { items: [
  { id: "l1", name: "Living room", min: 100, max: 2000, sun: "south", nextTo: ["l2"] },
  { id: "l2", name: "Kitchen", min: 5000 },
  { id: "l3", name: "Bedroom", count: 4 },
  { id: "l4", name: "Sauna", min: 30 },
] };
assert.ok(validate(house), JSON.stringify(validate.errors?.slice(0, 3)));
const score = scoreBrief(house);
const byId = Object.fromEntries(score.lines.map((l) => [l.line.id, l]));
assert.ok(byId.l1.checks.every((c) => c.ok), `living room meets everything: ${JSON.stringify(byId.l1.checks)}`);
assert.ok(byId.l2.checks.some((c) => !c.ok && /under the 5,000 sq ft minimum/.test(c.text)), "kitchen too small, says by how much");
assert.ok(byId.l2.checks.some((c) => c.ok && /shares a wall with Living room/.test(c.text)), "the link set on the living room is checked from the kitchen too");
assert.equal(byId.l3.missing, 1, "three bedrooms drawn, four wanted");
assert.equal(byId.l4.missing, 1, "no sauna drawn");
assert.ok(byId.l4.checks.every((c) => !c.ok), "a missing room fails all its checks");
assert.equal(byId.l4.total, 2, "drawn + size");
assert.ok(score.score > 0 && score.score < 1);
assert.ok(score.fit.need >= 5000 + 100 + 30, "fit adds up the minimums");
assert.ok(score.fit.short > 0, "the brief needs more floor than is drawn");

// Hand-picked rooms replace the name match.
house.brief.items[3].rooms = [room("Office").id];
const picked = scoreBrief(house).lines.find((l) => l.line.id === "l4");
assert.equal(picked.rooms[0].name, "Office");
assert.equal(picked.missing, 0);

// New lines get fresh ids.
assert.equal(newLine([{ id: "brief-1" }]).id, "brief-2");

console.log("brief ok");

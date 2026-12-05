import assert from "node:assert/strict";
import Ajv from "ajv/dist/2020.js";
import schema from "../schemas/house.schema.json" with { type: "json" };
import sample from "../data/sample-house.json" with { type: "json" };
import { addRoomRectangle, decorateHouse } from "../src/build/walls.js";
import { syncRooms } from "../src/build/rooms.js";
import { GREENHOUSE_ASSEMBLY, greenhouseRoof, greenhouseTilt } from "../src/build/greenhouse.js";
import { makeGreenhouse, unmakeGreenhouse } from "../src/build/greenhouseEdit.js";
import { roofFootprints } from "../src/build/roofShape.js";
import { takeoff } from "../src/cost/takeoff.js";
import { countsAsHeated } from "../src/build/areas.js";

const validate = new Ajv({ allErrors: true, strict: false }).compile(schema);
const base = decorateHouse(structuredClone(sample));
const roofBefore = JSON.stringify(roofFootprints(base, true));

// A greenhouse on the sample's south wall (its centerline is y = 0.75).
const drawn = syncRooms(addRoomRectangle(base, { x: 30, y: 0.75 }, { x: 46, y: -7 }, GREENHOUSE_ASSEMBLY).house);
const room = drawn.rooms.find((r) => r.polygon.every((p) => p.y < 1));
assert.ok(room, "the rectangle makes a room");
const house = makeGreenhouse(drawn, room.id, { heated: false });
const gh = house.rooms.find((r) => r.id === room.id);
assert.deepEqual(gh.greenhouse, { tilt: "winter" });
assert.equal(gh.areaKind, "covered", "unheated by default");
assert.equal(gh.name, "Greenhouse");
assert.ok(!countsAsHeated(gh), "an unheated greenhouse isn't heated floor");
assert.equal(house.walls.filter((w) => w.assemblyId === GREENHOUSE_ASSEMBLY).length, 3, "three glass walls");
assert.equal(house.walls.find((w) => w.id === "wall-s-p1").assemblyId, "rammed-earth-exterior", "the house wall it shares stays");
assert.ok(validate(decorateHouse(structuredClone(house))), `matches the schema: ${JSON.stringify(validate.errors?.slice(0, 2))}`);

// Roof: no lot, so Port Townsend, 48.1 + 15 = 63 degrees; slope rises to the north.
const tilt = greenhouseTilt(house, gh);
assert.equal(Math.round(tilt.degrees), 63);
const roof = greenhouseRoof(house, gh);
assert.ok(roof.peak > roof.eave, "high side is higher");
assert.ok(Math.abs((roof.peak - roof.eave) / (roof.y1 - roof.y0) - Math.tan((63.117 * Math.PI) / 180)) < 0.01, "rise = depth x tan(tilt)");
const low = makeGreenhouse(house, gh.id, { tilt: "low" });
assert.equal(greenhouseTilt(low, low.rooms.find((r) => r.id === gh.id)).degrees, 30);
const year = makeGreenhouse(house, gh.id, { tilt: "year-round" });
assert.equal(Math.round(greenhouseTilt(year, year.rooms.find((r) => r.id === gh.id)).degrees), 48);
const placed = structuredClone(house);
placed.solar = { place: { name: "Tucson", lat: 32.2, lon: -110.9 } };
assert.equal(Math.round(greenhouseTilt(placed, gh).degrees), 47, "the plan's own place sets the angle");

// The house roof doesn't grow over the greenhouse.
assert.equal(JSON.stringify(roofFootprints(house, true)), roofBefore, "house roof unchanged");

// Heated, then back to a room.
const warm = makeGreenhouse(house, gh.id, { heated: true });
assert.ok(countsAsHeated(warm.rooms.find((r) => r.id === gh.id)), "heated greenhouse counts as heated");
const plain = unmakeGreenhouse(warm, gh.id);
const back = plain.rooms.find((r) => r.id === gh.id);
assert.ok(!back.greenhouse && countsAsHeated(back));
assert.equal(plain.walls.filter((w) => w.assemblyId === GREENHOUSE_ASSEMBLY).length, 0, "glass walls go back to the default");

// Resizing keeps it a greenhouse (rooms keep their settings when walls move).
const moved = structuredClone(house);
for (const wall of moved.walls) for (const end of ["start", "end"]) if (Math.abs(wall[end].y + 7) < 0.01) wall[end].y = -12;
const resized = syncRooms(moved).rooms.find((r) => r.greenhouse);
assert.ok(resized, "still a greenhouse after a wall moves");
assert.ok(Math.min(...resized.polygon.map((p) => p.y)) < -11.5, "and it grew");

// Cost: glass walls plus the glass roof, price needed.
const glazing = takeoff(house).find((row) => row.id === "greenhouse-glazing");
assert.ok(glazing && glazing.quantity > roof.roofArea, "glazing counts walls and roof");

console.log(`greenhouse ok: ${Math.round(tilt.degrees)}° roof, peak ${roof.peak.toFixed(1)} ft, ${Math.round(glazing.quantity)} sq ft of glass`);

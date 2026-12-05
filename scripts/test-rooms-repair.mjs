import assert from "node:assert/strict";
import sample from "../data/sample-house.json" with { type: "json" };
import { decorateHouse, makeWall } from "../src/build/walls.js";
import { syncRooms } from "../src/build/rooms.js";
import { areaReport, unionArea } from "../src/build/areas.js";

// Two walls in a straight line with different thicknesses, one a hair off
// level (as in Sophie's plan): the room must step at the joint, not run off
// toward infinity.
let h = decorateHouse({ ...structuredClone(sample), walls: [], rooms: [], openings: [], joins: [], furniture: [], skylights: [], constraints: [], images: [], groups: [], columns: [], plumbing: { fixtures: [] }, electrical: { devices: [] } });
const add = (a, b, id) => h.walls.push({ ...makeWall(a, b, id), id: `w${h.walls.length}` });
add({ x: 0, y: 0 }, { x: 12.75, y: 0 }, "hempcrete-exterior");
add({ x: 8.75, y: 0.0000002 }, { x: 21.5, y: 0.0000002 }, "interior-partition");
add({ x: 12.8, y: 0 }, { x: 12.8, y: 12 }, "hempcrete-exterior");
add({ x: 12.8, y: 12 }, { x: 0, y: 12 }, "hempcrete-exterior");
add({ x: 0, y: 12 }, { x: 0, y: 0 }, "hempcrete-exterior");
h = syncRooms(decorateHouse(h));
for (const room of h.rooms) {
  for (const p of room.polygon) assert.ok(Math.abs(p.x) < 100 && Math.abs(p.y) < 100, `room point stays near the walls: ${JSON.stringify(p)}`);
}

// A saved plan that already holds a broken room (20 million ft long) is
// repaired when it opens, and measuring areas can never take forever.
const broken = structuredClone(sample);
broken.rooms[0] = { ...broken.rooms[0], polygon: [...broken.rooms[0].polygon.slice(0, 2), { x: 20280326, y: broken.rooms[0].polygon[1].y }, ...broken.rooms[0].polygon.slice(2)] };
const opened = decorateHouse(broken);
assert.ok(opened.rooms.every((room) => room.polygon.every((p) => Math.abs(p.x) < 1000)), "broken room repaired on open");
assert.ok(opened.rooms.some((room) => room.name === sample.rooms[0].name), "the repaired room keeps its name");
const t = performance.now();
unionArea([[{ x: 0, y: 0 }, { x: 2e7, y: 0 }, { x: 2e7, y: 10 }, { x: 0, y: 10 }], [{ x: 5, y: 5 }, { x: 15, y: 5 }, { x: 15, y: 15 }, { x: 5, y: 15 }]]);
assert.ok(performance.now() - t < 3000, "area of a huge outline is bounded in time");
assert.ok(areaReport(opened).heated > 0);
console.log("room repair ok");

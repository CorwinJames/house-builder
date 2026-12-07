import assert from "node:assert/strict";
import Ajv from "ajv/dist/2020.js";
import schema from "../schemas/house.schema.json" with { type: "json" };
import sample from "../data/sample-house.json" with { type: "json" };
import { TEMPLATES, templateGeometry, templateGhost, placeTemplate, templateClashes } from "../src/build/templates.js";
import { decorateHouse } from "../src/build/walls.js";
import { roofFootprints, roofAt, roofSpec, roofLines } from "../src/build/roofShape.js";
import { takeoff } from "../src/cost/takeoff.js";
import { selectionSet, rotateSelection, duplicateSelection } from "../src/build/transform.js";
import { polygonArea } from "../src/lib/geom.js";
import { evaluateRules } from "../src/rules/index.js";

const ajv = new Ajv({ allErrors: true, strict: false });
const validate = ajv.compile(schema);
const base = decorateHouse(sample);
let n = 0;
const id = (p) => `${p}-t${++n}`;

assert.ok(TEMPLATES.length >= 12, "twelve templates");
for (const group of ["China", "Japan", "Korea"]) assert.ok(TEMPLATES.filter((t) => t.group === group).length >= 3, `${group} has at least three`);

for (const template of TEMPLATES) {
  const g = templateGeometry(template);
  assert.deepEqual(g.warnings, [], `${template.id}: every door and window found a wall`);
  assert.ok(g.walls.length >= 4, `${template.id}: has walls`);
  for (const room of g.rooms) assert.ok(Math.abs(polygonArea(room.polygon)) > 4, `${template.id}: ${room.name} has floor`);
  // No two walls on top of each other.
  for (let i = 0; i < g.walls.length; i += 1) {
    for (let j = i + 1; j < g.walls.length; j += 1) {
      const a = g.walls[i];
      const b = g.walls[j];
      const same = (p, q) => Math.hypot(p.x - q.x, p.y - q.y) < 0.01;
      assert.ok(!((same(a.start, b.start) && same(a.end, b.end)) || (same(a.start, b.end) && same(a.end, b.start))), `${template.id}: duplicate wall`);
    }
  }
  for (const turns of [0, 1]) {
    const at = { x: 200, y: 200 };
    const ghost = templateGhost(template, at, turns);
    assert.equal(templateClashes(base, ghost).length, 0, `${template.id}: clear spot`);
    const { house, picks } = placeTemplate(base, template, at, turns, id);
    assert.ok(validate(house), `${template.id}: schema ${JSON.stringify(validate.errors?.slice(0, 3))}`);
    assert.ok(picks.length > 5);
    const mine = new Set(Object.keys(house.buildings).filter((key) => house.buildings[key].template === template.id));
    const boxes = roofFootprints(house, true).filter((box) => mine.has(box.building));
    assert.equal(boxes.length, mine.size, `${template.id}: one roof per building`);
    for (const box of boxes) {
      const mid = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
      assert.ok(roofAt(house, mid, true).height > house.roof.plateHeight, `${template.id}: roof rises`);
      assert.ok(roofLines(box).length >= 1);
    }
    assert.ok(takeoff(house).length > 0);
    const fit = evaluateRules(house).filter((rule) => rule.id.startsWith("fit-"));
    assert.deepEqual(fit.map((rule) => rule.message), [], `${template.id}: doors and windows fit`);
  }
}

// Ridge follows a quarter turn.
const sihe = TEMPLATES.find((t) => t.id === "cn-siheyuan");
const turned = placeTemplate(base, sihe, { x: 200, y: 200 }, 1, id).house;
const wing = Object.entries(turned.buildings).find(([, b]) => b.name.startsWith("West wing"));
assert.equal(wing[1].ridge, "east-west", "a wing's N-S ridge turns E-W with the template");
// The courtyard is a yard, not heated.
assert.ok(turned.rooms.some((room) => room.name === "Courtyard" && room.areaKind === "site"));
assert.ok(!turned.rooms.some((room) => room.name === "Room" && room.conditioned), "no stray heated rooms");

// Roof forms.
const hall = placeTemplate(base, TEMPLATES[0], { x: 200, y: 200 }, 0, id).house;
const hallId = Object.keys(hall.buildings).find((key) => hall.buildings[key].template === "cn-three-bay");
assert.equal(roofSpec(hall, hallId).style, "flush-gable");
const box = roofFootprints(hall, true).find((b) => b.building === hallId);
assert.equal(box.ridge, "x");
// Flush gable: the ends stop at the wall face, the sides keep their eaves.
assert.ok(box.inner && Math.abs(box.x0 - box.inner.x0) < 0.01, "flush gable ends at the wall face");
assert.ok(box.inner.y0 - box.y0 > 1, "eaves on the long sides");
// Turning the hall 90° swaps its ridge.
const set = selectionSet(hall, hall.rooms.filter((r) => r.building === hallId).map((r) => ({ type: "room", id: r.id })));
assert.ok(set.pieces.some((p) => p.type === "column"), "gallery posts come with the rooms");
const spun = rotateSelection(hall, set, 90).house;
assert.equal(spun.buildings[hallId].ridge, "north-south");
// Duplicating makes a new building with its own roof.
const dup = duplicateSelection(hall, set, 60, 0, id).house;
assert.equal(Object.keys(dup.buildings).length, Object.keys(hall.buildings).length + 1);

// Curved roof: corners turn up.
const hanok = placeTemplate(base, TEMPLATES.find((t) => t.id === "kr-straight"), { x: 200, y: 200 }, 0, id).house;
const hb = roofFootprints(hanok, true).find((b) => hanok.buildings[b.building]?.template === "kr-straight");
const corner = roofAt(hanok, { x: hb.x0 + 0.05, y: hb.y0 + 0.05 }, true).height;
const middle = roofAt(hanok, { x: (hb.x0 + hb.x1) / 2, y: hb.y0 + 0.05 }, true).height;
assert.ok(corner > middle + 0.5, `eave corner turns up (${corner} vs ${middle})`);

// Cost picks up the new wall types and posts as priced-needed lines.
const rows = takeoff(placeTemplate(base, TEMPLATES.find((t) => t.id === "jp-minka"), { x: 200, y: 200 }, 0, id).house);
for (const rowId of ["paper-screen", "earth-infill", "timber-column", "raised-floor"]) assert.ok(rows.some((r) => r.id === rowId && r.quantity > 0), `cost row ${rowId}`);

console.log(`templates: ${TEMPLATES.length} templates place, roof, turn, and cost`);

// Melliodora and the Pagosa Springs ambient house.
{
  const { default: Ajv } = await import("ajv/dist/2020.js");
  const { default: schema } = await import("../schemas/house.schema.json", { with: { type: "json" } });
  const { decorateHouse } = await import("../src/build/walls.js");
  const { greenhouseRoof } = await import("../src/build/greenhouse.js");
  const validate = new Ajv({ allErrors: true, strict: false }).compile(schema);
  assert.ok(!TEMPLATES.some((t) => t.id === "ours-passive"), "Ours is gone");

  const mell = TEMPLATES.find((t) => t.id === "melliodora");
  assert.equal(templateGeometry(mell).warnings.length, 0, `Melliodora openings all land: ${templateGeometry(mell).warnings}`);
  const m = placeTemplate(base, mell, { x: 300, y: 300 }, 0, id).house;
  assert.ok(validate(decorateHouse(structuredClone(m))), `Melliodora matches the schema: ${JSON.stringify(validate.errors?.slice(0, 2))}`);
  const gh = m.rooms.find((room) => room.greenhouse);
  assert.ok(gh && gh.areaKind === "covered", "Melliodora's greenhouse is an unheated greenhouse");
  assert.ok(greenhouseRoof(m, gh), "with its own glass roof");
  const baseIds = new Set(base.walls.map((wall) => wall.id));
  const mine = m.walls.filter((wall) => !baseIds.has(wall.id));
  assert.equal(mine.filter((wall) => wall.assemblyId === "greenhouse-glass").length, 3, "greenhouse: glass on three sides");
  const ghSouth = Math.max(...gh.polygon.map((p) => p.y));
  const shared = mine.filter((wall) => Math.abs(wall.start.y - wall.end.y) < 0.01 && Math.abs(wall.start.y - (ghSouth + 0.5)) < 0.6);
  assert.ok(shared.length && shared.every((wall) => wall.assemblyId === "mudbrick-exterior"), `the house wall behind the greenhouse stays mudbrick: ${shared.map((w) => w.assemblyId)}`);
  assert.ok(mine.some((wall) => wall.assemblyId === "mudbrick-interior"), "an inside mudbrick heat wall");
  const mRows = takeoff(m);
  assert.ok(mRows.some((r) => r.id === "mudbrick" && r.quantity > 0), "mudbrick is a cost line");
  assert.ok(mRows.some((r) => r.id === "greenhouse-glazing" && r.quantity > 0), "greenhouse glass is a cost line");

  const sharp = TEMPLATES.find((t) => t.id === "sharp-ambient");
  const sg = templateGeometry(sharp);
  assert.equal(sg.warnings.length, 0, `Sharp openings all land: ${sg.warnings}`);
  const s = placeTemplate(base, sharp, { x: 300, y: 300 }, 0, id).house;
  assert.ok(validate(decorateHouse(structuredClone(s))), `Sharp matches the schema: ${JSON.stringify(validate.errors?.slice(0, 2))}`);
  const floor = sg.rooms.filter((room) => room.kind === "heated").reduce((sum, room) => sum + Math.abs(polygonArea(room.polygon)), 0);
  // Unshaded south glass, gross: about 6% of the floor (the tour).
  const sMine = s.walls.filter((wall) => !baseIds.has(wall.id));
  const southY = Math.min(...sMine.filter((wall) => wall.assemblyId === "larsen-truss-exterior").map((wall) => Math.min(wall.start.y, wall.end.y)));
  const southGlass = s.openings.filter((o) => o.type === "window").filter((o) => {
    const wall = sMine.find((w) => w.id === o.wallId);
    return wall && Math.abs(wall.start.y - southY) < 0.01 && Math.abs(wall.end.y - southY) < 0.01 && Math.min(wall.start.x, wall.end.x) < 300 + 44;
  }).reduce((sum, o) => sum + o.width * o.height, 0);
  const share = southGlass / floor;
  assert.ok(share > 0.05 && share < 0.07, `south glass about 6% of the floor (${(share * 100).toFixed(1)}%)`);
  assert.ok(takeoff(s).some((r) => r.id === "larsen-truss-wall" && r.quantity > 0), "Larsen-truss wall is a cost line");
  // Barndominium Life's eleven H-shaped plans.
  const { BARNDO_PLANS } = await import("../src/build/barndoPlans.js");
  const barndos = TEMPLATES.filter((t) => t.group === "Barndominium (H-shaped)");
  assert.equal(barndos.length, 11, "all eleven ranked plans");
  for (const plan of BARNDO_PLANS) {
    for (let i = 0; i < plan.rooms.length; i += 1) for (let j = i + 1; j < plan.rooms.length; j += 1) {
      const [a, b] = [plan.rooms[i], plan.rooms[j]];
      assert.ok(!(a[2] < b[4] - 0.01 && b[2] < a[4] - 0.01 && a[3] < b[5] - 0.01 && b[3] < a[5] - 0.01), `${plan.id}: ${a[0]} and ${b[0]} overlap`);
    }
  }
  for (const t of barndos) {
    const g = templateGeometry(t);
    assert.equal(g.warnings.length, 0, `${t.id} openings all land: ${g.warnings}`);
    const placed = placeTemplate(base, t, { x: 300, y: 300 }, 0, id).house;
    assert.ok(validate(decorateHouse(structuredClone(placed))), `${t.id} matches the schema: ${JSON.stringify(validate.errors?.slice(0, 2))}`);
    assert.equal(placed.rooms.length - base.rooms.length, g.rooms.length, `${t.id} keeps every room`);
    const { evaluateRules } = await import("../src/rules/index.js");
    const narrow = evaluateRules(decorateHouse(structuredClone(placed))).filter((r) => r.id.startsWith("hall-") && placed.rooms.some((room) => room.id === r.target?.id && !base.rooms.some((b) => b.id === room.id)));
    assert.equal(narrow.length, 0, `${t.id}: no hall under 3 ft wide (${narrow.map((r) => r.title)})`);
  }
  // HB-40501 publishes 4,593 heated sq ft; the measured rooms should agree within 3%.
  const bernice = BARNDO_PLANS.find((p) => p.id === "HB-40501");
  const heated = bernice.rooms.filter((r) => !r[6]?.kind && !/Garage/.test(r[1])).reduce((sum, r) => sum + (r[4] - r[2]) * (r[5] - r[3]), 0);
  assert.ok(Math.abs(heated - 4593) / 4593 < 0.03, `HB-40501 heated ${Math.round(heated)} vs 4,593 sq ft`);
  console.log(`passive solar templates: Melliodora with a glass greenhouse; Sharp ${Math.round(floor)} sq ft, south glass ${(share * 100).toFixed(1)}% of floor`);
}

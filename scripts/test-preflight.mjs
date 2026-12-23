import assert from "node:assert/strict";
import Ajv from "ajv/dist/2020.js";
import schema from "../schemas/house.schema.json" with { type: "json" };
import sample from "../data/sample-house.json" with { type: "json" };
import { decorateHouse } from "../src/build/walls.js";
import { applyFix, CODE_RULES, evaluateRules, ruleFor } from "../src/rules/index.js";
import { editionGaps, editionOf, preflight } from "../src/export/preflight.js";

const ajv = new Ajv({ allErrors: true, strict: false });
const validate = ajv.compile(schema);
const base = decorateHouse(structuredClone(sample));

// The edition defaults to 2024 (James and Sophie apply on or after May 3, 2027) and is stored on the house.
assert.equal(editionOf(base), "2024");
const old = { ...structuredClone(base), code: { edition: "2021" } };
assert.equal(editionOf(old), "2021");
assert.ok(validate(old), JSON.stringify(validate.errors));
assert.ok(!validate({ ...structuredClone(base), code: { edition: "2018" } }));

// Every blocker or warning lands in exactly one group.
const report = preflight(base);
const open = evaluateRules(base).filter((item) => item.severity === "blocker" || item.severity === "warning");
assert.equal(report.fix.length + report.choice.length, open.length);
for (const finding of report.fix) assert.ok(applyFix(base, finding), `${finding.id} should apply`);

// The 2024 edition lists every rule still citing 2021 text; the 2021 edition lists none.
// Only the two plumbing tips whose section was never found in either edition are left.
assert.deepEqual(editionGaps("2024").map((gap) => gap.id).sort(), ["upc.hose-sleeve", "upc.mass-wall"]);
assert.ok(editionGaps("2024").every((gap) => gap.advice), "both are advice with no code section");
assert.equal(editionGaps("2021").length, 0);
assert.ok(CODE_RULES.length > 19);

// Hempcrete and rammed earth walls call for the engineer and the hemp-lime approval.
const ids = report.pro.map((item) => item.id);
assert.ok(ids.includes("pro-structure") && ids.includes("pro-hemp"));
assert.ok(ids.includes("pro-septic") && ids.includes("pro-water"));
const framed = structuredClone(base);
framed.walls = framed.walls.map((wall) => ({ ...wall, assemblyId: "framed-partition", assembly: "framed" }));
const framedIds = preflight(framed).pro.map((item) => item.id);
assert.ok(!framedIds.includes("pro-hemp") && !framedIds.includes("pro-structure"));

// Every rule that cites a 2021 model code has a 2024 reading, except those two.
for (const rule of CODE_RULES) {
  const now = ruleFor(rule, "2024");
  if (/^2021 /.test(rule.citation?.code || "") && !["upc.hose-sleeve", "upc.mass-wall"].includes(rule.id)) {
    assert.match(now.citation.code, /^2024 /, rule.id);
    assert.ok(now.citation.url && now.citation.checked, rule.id);
  }
}

console.log(`preflight ok: ${report.fix.length} fixes, ${report.choice.length} choices, ${report.pro.length} professional, ${report.gaps.length} rules to re-check for 2024`);

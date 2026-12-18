import assert from "node:assert/strict";
import Ajv from "ajv/dist/2020.js";
import schema from "../schemas/house.schema.json" with { type: "json" };
import sample from "../data/sample-house.json" with { type: "json" };
import { decorateHouse } from "../src/build/walls.js";
import { comfortReport, utilization, wallSun, monthlyFromArchive, massClass, GLASS, COMFORT_SOURCES } from "../src/efficiency/comfort.js";

const ajv = new Ajv({ allErrors: true, strict: false });
const validate = ajv.compile(schema);

// Port Townsend, Open-Meteo archive 2021–2025 (looked up 2026-12-18 through the app's own request):
// monthly mean °F, and kWh/m² a month on vertical walls facing each way.
const monthly = {
  tempF: [40.6, 40.1, 43.4, 47, 52.8, 58.2, 62.2, 63.1, 58.5, 51.5, 44.9, 41.1],
  sun: {
    south: [65, 65, 92, 94, 90, 85, 101, 108, 108, 89, 60, 46],
    east: [24, 32, 59, 77, 92, 99, 110, 94, 69, 45, 24, 17],
    west: [24, 33, 59, 82, 99, 106, 124, 103, 77, 48, 24, 18],
    north: [12, 17, 30, 40, 53, 60, 59, 44, 31, 22, 13, 10],
  },
  years: "2021–2025",
};

// Utilization: no gains used past 1, all of a small gain used.
assert.ok(Math.abs(utilization(0.01, 3) - 1) < 1e-3);
assert.ok(utilization(1, 3) === 0.75);
assert.ok(utilization(2, 3) < 0.5);
assert.ok(utilization(0.5, 10) > utilization(0.5, 2), "heavier rooms use more of their gains");

// Between compass points: halfway is the average.
assert.equal(wallSun(monthly, 180, 0), 65);
assert.equal(wallSun(monthly, 135, 0), (24 + 65) / 2);

// Parsing the archive.
const parsed = monthlyFromArchive(
  { time: ["2024-01-01", "2024-01-02", "2024-07-01"], temperature_2m_mean: [0, 10, 20] },
  { south: { time: ["2024-01-01T12:00", "2024-01-01T13:00", "2025-01-01T12:00"], values: [500, 300, 200] } },
);
assert.equal(parsed.tempF[0], 41);
assert.equal(parsed.tempF[6], 68);
assert.equal(parsed.sun.south[0], 0.5, "(0.8 + 0.2) kWh over two Januaries");

const base = decorateHouse(structuredClone(sample));
base.solar = { place: { name: "Port Townsend", lat: 48.117, lon: -122.76 }, climate: { hdd65: 5500, monthly } };

// Needs glass before it answers.
assert.deepEqual(comfortReport(base).missing, ["glass"]);

for (const glass of GLASS) assert.ok(COMFORT_SOURCES[glass.source]?.url, `${glass.id} cites a source`);

const house = { ...base, energy: { glass: "double-high", indoorF: 68 } };
assert.ok(validate(house), JSON.stringify(validate.errors?.slice(0, 3)));
const report = comfortReport(house);
assert.ok(report.rooms.length >= 8, "heated rooms are checked");
const living = report.rooms.find((r) => r.name === "Living room");
const bath = report.rooms.find((r) => r.name === "Bathroom");
assert.ok(living.glassArea > 0 && living.sun > 0, "living room gets sun");
assert.ok(living.sunShare > bath.sunShare, "the sunny living room covers more of its heat with sun than the bathroom");
assert.ok(report.house.need < report.house.loss, "free heat covers some of the loss");
assert.ok(report.house.sunShare > 0 && report.house.sunShare < 1);
assert.ok(report.house.months[0].need > report.house.months[6].need, "January needs more heat than July");
assert.equal(report.house.months.length, 12);
// Kitchen has a tile floor next to rammed earth: heavier than a wood bedroom.
assert.equal(massClass(house, house.rooms.find((r) => r.name === "Kitchen")), "heavy");

// Better glass loses less; warmer inside loses more.
const triple = comfortReport({ ...house, energy: { glass: "triple-ph", indoorF: 68 } });
assert.ok(triple.house.lossKwh < report.house.lossKwh);
const warmer = comfortReport({ ...house, energy: { glass: "double-high", indoorF: 72 } });
assert.ok(warmer.house.needKwh > report.house.needKwh);
// Exhaust-only ventilation loses more than heat recovery.
const exhaust = comfortReport({ ...house, energy: { glass: "double-high", ventilation: "exhaust" } });
assert.ok(exhaust.house.lossKwh > report.house.lossKwh);

console.log("comfort ok", Math.round(report.house.needKwh), "kWh need,", Math.round(report.house.sunShare * 100) + "% sun");

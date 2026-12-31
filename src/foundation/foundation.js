import { codeEdition } from "../rules/code.js";
import { elevationAt } from "../site/design.js";

/**
 * Foundations for a house in Port Townsend / Jefferson County, WA.
 *
 * Six foundation types built mostly from stone, glass, wood and less concrete,
 * each tagged with its code path: "prescriptive" (drawn from the IRC tables,
 * no engineer) or "engineer" (a Washington engineer must design it). The
 * footing follows the outside walls; sizes are checked against IRC Chapter 4
 * and the Washington energy code. Every number cites a source. Read 2026-12-30.
 *
 * Section numbers are from the 2021 IRC as adopted in Washington (WAC 51-51)
 * and read in the 2021 Seattle Residential Code text; the 2024 IRC keeps
 * Chapter 4's numbering (R403.1.3 confirmed in the 2024 text), so under the
 * 2024 edition the others are marked confirmSection until read in 2024 text.
 */

export const FOUNDATION_CHECKED = "2026-12-30";

export const FOUNDATION_SOURCES = {
  irc4: {
    label: "2021 IRC Chapter 4 (Seattle Residential Code 2021 text): R401.3, R401.4.1, R403.1.1–R403.1.6, R404.1.2.1, R404.1.6, R405.1, R408",
    url: "https://seattle.gov/documents/departments/sdci/codes/seattleresidentialcode/2021srcchapter4.pdf",
  },
  irc2024: {
    label: "2024 IRC Chapter 4: R403.1.3 footing and stem wall reinforcing in SDC D0–D2",
    url: "https://codes.iccsafe.org/content/IRC2024V1.1/chapter-4-foundations",
  },
  footingTable: {
    label: "Table R403.1(1), 2021 IRC: light-frame footing widths (20 psf roof live / 25 psf ground snow band)",
    url: "https://www.myconcretecalc.com/learn/concrete-footing-size-chart",
  },
  r317: {
    label: "IRC R317.1: joists 18 in. and girders 12 in. above crawl-space ground, wood on foundation walls 8 in. above exposed ground",
    url: "https://seattle.gov/documents/departments/sdci/inspections/residentialsubfloorinspectionquicksheet.pdf",
  },
  plateWasher: {
    label: "Seattle subfloor inspection sheet: 3 × 3 × 1/4 in. plate washers, anchor bolts 2 per plate, 6 ft o.c., 12 in. from ends",
    url: "https://seattle.gov/documents/departments/sdci/inspections/residentialsubfloorinspectionquicksheet.pdf",
  },
  county: {
    label: "Jefferson County Building Permit Checklist: frost depth 12 in., seismic design category D2",
    url: "https://www.co.jefferson.wa.us/DocumentCenter/View/544/Building-Permit-Checklist-PDF",
  },
  wsecSlab: {
    label: "WAC 51-11R-40213, Table R402.1.3: slab R-10 for 4 ft; R-10 under the whole of a heated slab; floor R-30",
    url: "https://lawfilesext.leg.wa.gov/Law/WACArchive/2024/pdf/WAC%20%2051%20-%2011R%20CHAPTER/WAC%20%2051%20-%2011R-40213.pdf",
  },
  townsendSoil: {
    label: "USDA soil series TOWNSEND: perched water table as high as 45 cm from November to March",
    url: "https://soilseries.sc.egov.usda.gov/OSD_Docs/T/TOWNSEND.html",
  },
  rubbleTrench: {
    label: "Fine Homebuilding: rubble-trench foundations (compacted stone capped with a concrete grade beam)",
    url: "https://www.finehomebuilding.com/project-guides/foundations/rubble-trench-foundations",
  },
  rubbleD2: {
    label: "Building Code Forum, quoting the IRC: crushed stone footings limited to SDC A, B and C",
    url: "https://www.thebuildingcodeforum.com/forum/threads/rubble-trench-foundation.32519/latest",
  },
  foamGlass: {
    label: "JLC: Glavel foamed glass gravel, R-1.7 per compacted inch, replaces gravel and foam under slabs",
    url: "https://www.jlconline.com/products-tools/foundations-framing/foam-glass-aggregate_o",
  },
  foamGlassGba: {
    label: "Green Building Advisor: foamed glass aggregate as drainage, capillary break and insulation",
    url: "https://greenbuildingadvisor.com/article/foamed-glass-aggregate",
  },
  plc: {
    label: "ACI PRC-225.2-25: Type IL portland-limestone cement, up to 10% lower CO2, a direct replacement",
    url: "https://www.concrete.org/Portals/0/Files/PDF/Previews/225.2-25_preview.pdf",
  },
  helical: {
    label: "ICC-ES ESR-1559: under the IRC, helical piles need an engineered design (R301.1.3)",
    url: "https://icc-es.org/wp-content/uploads/report-directory/ESR-1559.pdf",
  },
  zPanel: {
    label: "ICC-ES ESR-5073 (hempcrete Z Panel): walls at foundations at least 8 in. above exposed earth",
    url: "https://icc-es.org/wp-content/uploads/report-directory/ESR-5073.pdf",
  },
};

/** Presumptive soil bearing, Table R401.4.1. */
export const SOILS = [
  { id: "unknown", label: "Not tested", psf: 1500, note: "Without a soil test the footing is sized for 1,500 psf." },
  { id: "clay-silt", label: "Clay or silt", detail: "CL, ML, MH, CH", psf: 1500 },
  { id: "sand", label: "Sand", detail: "Sand, silty or clayey gravel: SW, SP, SM, SC, GM, GC", psf: 2000 },
  { id: "gravel", label: "Clean gravel", detail: "GW, GP", psf: 3000 },
  { id: "rock", label: "Rock", detail: "Sedimentary and foliated rock", psf: 4000 },
];

/**
 * Table R403.1(1), 2021 IRC, first snow band (20 psf roof live load or 25 psf
 * ground snow), [width, thickness] in inches. 2,000 psf and better: 12 × 6.
 */
const FOOTING_1500 = {
  1: { slab: [12, 6], crawl: [12, 6] },
  2: { slab: [13, 6], crawl: [15, 6] },
};

export const FOUNDATION_TYPES = [
  {
    id: "stem-crawl",
    name: "Stem wall over a crawl space",
    floor: "crawl",
    path: "prescriptive",
    materials: "Low-carbon concrete footing and short stem wall (Type IL cement), raised wood floor with hemp or wood-fiber insulation between the joists",
    fit: "Lifts the wood floor and the hemp walls well clear of Port Townsend's wet winter ground. A ground cover and a footing drain handle the perched water.",
    pros: ["Drawn from the code tables: no engineer", "Floor framing stays dry and easy to inspect", "Pipes and wires run under the floor"],
    cons: ["Most concrete of the low-concrete options", "Floor needs R-30 between the joists", "Crawl space needs vents or conditioning"],
    defaults: { footingWidthIn: 12, footingThickIn: 6, depthIn: 18, aboveGradeIn: 18, stemThickIn: 8, crawlIn: 18 },
    sources: ["irc4", "footingTable", "r317", "plc"],
  },
  {
    id: "slab-glass",
    name: "Slab on foamed-glass gravel",
    floor: "slab",
    path: "prescriptive",
    materials: "Thickened-edge concrete footing (Type IL), recycled foamed-glass gravel under the floor in place of crushed stone and foam board, earthen or lime finish floor on top",
    fit: "The glass gravel drains, breaks capillary water and insulates in one layer, which suits wet glacial till. The slab adds heat-storing mass inside the house.",
    pros: ["No foam board", "Heat storage in the floor for passive sun", "Footing from the code tables"],
    cons: ["Pipes are cast under the floor", "The edge must rise 8 in. so hemp and wood stay off the ground", "Foamed glass ships from out of state"],
    defaults: { footingWidthIn: 12, footingThickIn: 6, depthIn: 12, aboveGradeIn: 8, glassIn: 6 },
    sources: ["irc4", "footingTable", "foamGlass", "foamGlassGba", "wsecSlab", "plc"],
  },
  {
    id: "stone-stem",
    name: "Stone-faced stem wall",
    floor: "crawl",
    path: "prescriptive",
    materials: "Concrete footing and stem wall with a fieldstone face laid on the outside",
    fit: "Gives the look of a stone plinth under the hemp walls. Solid rubble-stone foundation walls aren't allowed in seismic category D2, so the stone is a facing on a reinforced core.",
    pros: ["Looks like a stone foundation", "Core drawn from the code tables", "Local stone can be used"],
    cons: ["More labor than plain concrete", "Stone adds width to the footing", "Same concrete core as a stem wall"],
    defaults: { footingWidthIn: 16, footingThickIn: 6, depthIn: 18, aboveGradeIn: 18, stemThickIn: 8, crawlIn: 18 },
    sources: ["irc4", "footingTable", "r317"],
  },
  {
    id: "rubble-trench",
    name: "Rubble trench with a grade beam",
    floor: "crawl",
    path: "engineer",
    materials: "Trench of compacted clean stone below the frost line, a small reinforced concrete grade beam on top",
    fit: "The stone trench drains the wet ground and uses much less concrete. In seismic category D2 the IRC doesn't allow crushed-stone footings by table, so an engineer must design it.",
    pros: ["Much less concrete", "The trench is its own footing drain", "Stone from local quarries"],
    cons: ["Engineer required in D2", "Wind uplift and earthquake forces have to be checked", "Few local builders know it"],
    defaults: { footingWidthIn: 16, footingThickIn: 12, depthIn: 24, aboveGradeIn: 18, stemThickIn: 8, crawlIn: 18 },
    sources: ["rubbleTrench", "rubbleD2", "irc4"],
  },
  {
    id: "helical",
    name: "Helical piles with a grade beam",
    floor: "crawl",
    path: "engineer",
    materials: "Steel screw piles turned into the ground, a reinforced concrete grade beam across their tops",
    fit: "Little digging, so the site and its drainage stay undisturbed. Good on slopes and soft ground; an engineer sizes the piles.",
    pros: ["Least excavation", "Works on slopes", "Installed in a day or two"],
    cons: ["Engineer required", "Steel piles, not a natural material", "Needs an installer with a torque rig"],
    defaults: { footingWidthIn: 12, footingThickIn: 12, depthIn: 12, aboveGradeIn: 18, stemThickIn: 8, crawlIn: 18, pileSpacingFt: 6 },
    sources: ["helical", "irc4"],
  },
];

export const FOUNDATION_TYPE_IDS = FOUNDATION_TYPES.map((type) => type.id);

export function foundationType(id) {
  return FOUNDATION_TYPES.find((type) => type.id === id) || null;
}

/** The house's foundation with every default filled in, or null when none is chosen. */
export function foundationOf(house) {
  const raw = house?.foundation;
  const type = foundationType(raw?.type);
  if (!type) return null;
  return { stories: 1, soil: "unknown", drains: true, ...type.defaults, ...raw, type: type.id };
}

export function soilFor(id) {
  return SOILS.find((soil) => soil.id === id) || SOILS[0];
}

/** Table R403.1(1) minimum [width, thickness] in inches for light-frame walls. */
export function tableFooting(stories, floor, psf) {
  if (psf >= 2000) return { widthIn: 12, thickIn: 6 };
  const row = FOOTING_1500[stories >= 2 ? 2 : 1][floor === "slab" ? "slab" : "crawl"];
  return { widthIn: row[0], thickIn: row[1] };
}

function heavyWalls(house) {
  return (house?.walls || []).filter((wall) => /hemp|rammed|mudbrick|brick|timber-infill|earth/i.test(`${wall.assemblyId || ""} ${wall.assembly || ""}`) && (wall.role === "exterior" || /exterior/.test(wall.assemblyId || "")));
}

function footingWalls(house) {
  return (house?.walls || []).filter((wall) => wall.role === "exterior" || /exterior/.test(wall.assemblyId || ""));
}

function wallLen(wall) {
  return Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y);
}

/** Anchor bolt spots along a run: one within 12 in. of each end, at most 6 ft apart (R403.1.6). */
export function boltSpots(length) {
  if (!(length > 0)) return [];
  const end = Math.min(1, length / 2);
  const span = Math.max(0, length - 2 * end);
  const gaps = Math.max(1, Math.ceil(span / 6 - 1e-9));
  return Array.from({ length: gaps + 1 }, (_, i) => end + (span * i) / gaps);
}

/**
 * The footing as drawn on the plan: one run per outside wall, centred on the
 * wall, with its anchor bolts and the ground change along it when a lot exists.
 */
export function foundationPlan(house) {
  const found = foundationOf(house);
  if (!found) return null;
  const terrain = house.site?.terrain && !house.site?.sample ? house.site.terrain : null;
  const runs = footingWalls(house).map((wall) => {
    const length = wallLen(wall);
    const ux = (wall.end.x - wall.start.x) / (length || 1);
    const uy = (wall.end.y - wall.start.y) / (length || 1);
    const bolts = boltSpots(length).map((t) => ({ x: wall.start.x + ux * t, y: wall.start.y + uy * t }));
    let drop = 0;
    if (terrain) {
      const samples = Array.from({ length: 9 }, (_, i) => elevationAt(terrain, wall.start.x + ux * length * i / 8, wall.start.y + uy * length * i / 8));
      drop = Math.max(...samples) - Math.min(...samples);
    }
    return { wallId: wall.id, phase: wall.phase, start: wall.start, end: wall.end, length, widthFt: found.footingWidthIn / 12, bolts, dropFt: drop };
  });
  return { found, type: foundationType(found.type), runs };
}

/** Quantities for the cost list. Amounts are priced in data/prices.json. */
export function foundationQuantities(house, phase) {
  const plan = foundationPlan(house);
  if (!plan) return [];
  const { found, type } = plan;
  const runs = plan.runs.filter((run) => phase !== "phase1" || run.phase !== "future");
  const feet = runs.reduce((sum, run) => sum + run.length, 0);
  const footingCuFt = feet * (found.footingWidthIn / 12) * (found.footingThickIn / 12);
  const stemHeightFt = Math.max(0, (found.depthIn - found.footingThickIn + found.aboveGradeIn) / 12);
  const stemCuFt = type.floor === "slab" ? 0 : feet * ((found.stemThickIn || 8) / 12) * stemHeightFt;
  const out = [];
  out.push({ id: "foundation-concrete", quantity: (footingCuFt + stemCuFt) / 27, unit: "cubic yard", basis: `${Math.round(feet)} ft of footing ${found.footingWidthIn} × ${found.footingThickIn} in.${stemCuFt ? `, stem ${found.stemThickIn || 8} in. thick and ${Math.round(stemHeightFt * 12)} in. tall` : ""}` });
  // R403.1.3: two continuous No. 4 bars (top and bottom of a turned-down slab, or near the top and bottom of a stem wall), plus vertical No. 4 at 4 ft in stem walls.
  const verticals = type.floor === "slab" ? 0 : runs.reduce((sum, run) => sum + Math.ceil(run.length / 4) + 1, 0);
  out.push({ id: "foundation-rebar", quantity: feet * 2 + verticals * (stemHeightFt + 14 / 12), unit: "linear foot", basis: "Two continuous No. 4 bars, plus No. 4 verticals at 4 ft in a stem wall (R403.1.3)" });
  out.push({ id: "anchor-bolt", quantity: runs.reduce((sum, run) => sum + run.bolts.length, 0), unit: "each", basis: "1/2 in. bolts with 3 × 3 in. plate washers, 6 ft apart and 12 in. from ends (R403.1.6)" });
  if (type.id === "slab-glass") {
    const area = (house.rooms || []).filter((room) => room.areaKind !== "site" && room.areaKind !== "covered" && (phase !== "phase1" || room.phase !== "future")).reduce((sum, room) => sum + Math.abs(polyArea(room.polygon || [])), 0);
    out.push({ id: "foamed-glass-gravel", quantity: (area * (found.glassIn || 6) / 12) / 27, unit: "cubic yard", basis: `${Math.round(area)} sq ft of floor × ${found.glassIn || 6} in. compacted` });
  }
  if (type.id === "rubble-trench") {
    const trenchCuFt = feet * (found.footingWidthIn / 12) * Math.max(0, (found.depthIn - found.footingThickIn) / 12);
    out.push({ id: "rubble-stone", quantity: trenchCuFt / 27, unit: "cubic yard", basis: "Clean crushed stone in the trench below the grade beam" });
  }
  if (type.id === "helical") {
    out.push({ id: "helical-pile", quantity: runs.reduce((sum, run) => sum + Math.ceil(run.length / (found.pileSpacingFt || 6)) + 1, 0), unit: "each", basis: `One pile every ${found.pileSpacingFt || 6} ft until the engineer sets the spacing` });
  }
  return out.map((row) => ({ ...row, quantity: Math.round(row.quantity * 10) / 10 }));
}

function polyArea(points) {
  let area = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}

function cite(house, section, source, extra = {}) {
  const edition = codeEdition(house);
  const confirmed = section.startsWith("R403.1.3");
  return {
    code: `${edition} IRC`,
    section,
    adoption: "WAC 51-51",
    url: (edition === "2024" && confirmed ? FOUNDATION_SOURCES.irc2024 : source).url,
    adoptionUrl: "https://app.leg.wa.gov/wac/default.aspx?cite=51-51",
    confirmSection: edition === "2024" && !confirmed,
    checked: FOUNDATION_CHECKED,
    ...extra,
  };
}

/** Findings for evaluateRules: foundation sizes, clearances, slab insulation, engineer flags. */
export function foundationWarnings(house) {
  const plan = foundationPlan(house);
  if (!plan) return [];
  const { found, type } = plan;
  const soil = soilFor(found.soil);
  const min = tableFooting(found.stories, type.floor, soil.psf);
  const first = plan.runs[0];
  const target = first ? { type: "wall", id: first.wallId } : null;
  const hits = [];
  const add = (item) => hits.push({ code: `foundation.${item.id}`, ruleId: `foundation.${item.id}`, target, ...item, id: `foundation-${item.id}`, fix: item.fix ? { id: "foundation-set", ...item.fix } : undefined });

  if (type.path === "engineer") {
    add({ id: "engineer", severity: "warning", title: `${type.name} needs an engineer`, why: type.id === "helical" ? "Under the IRC, helical piles need an engineered design." : "The IRC allows crushed-stone footings by table only in seismic categories A to C; Jefferson County is D2.", citation: { code: "IRC", section: type.id === "helical" ? "R301.1.3" : "R403.4.1", adoption: "WAC 51-51", url: FOUNDATION_SOURCES[type.id === "helical" ? "helical" : "rubbleD2"].url, confirmSection: type.id !== "helical", checked: FOUNDATION_CHECKED } });
  }
  if (type.path === "prescriptive" && heavyWalls(house).length) {
    add({ id: "heavy-walls", severity: "warning", title: "Heavy walls are outside the footing table", why: "Table R403.1(1) sizes footings for light-frame walls. Hempcrete, rammed earth, brick and earth infill are heavier, so their footings need an engineer's sizing.", citation: cite(house, "R403.1.1", FOUNDATION_SOURCES.footingTable) });
  }
  if (found.footingWidthIn < min.widthIn) {
    add({ id: "footing-width", severity: "blocker", title: `Footing narrower than ${min.widthIn} in.`, why: `Table R403.1(1) asks for ${min.widthIn} × ${min.thickIn} in. for ${found.stories} ${found.stories === 1 ? "story" : "stories"} on ${soil.psf.toLocaleString()} psf soil (${type.floor === "slab" ? "slab on grade" : "crawl space"}).`, citation: cite(house, "R403.1.1, Table R403.1(1)", FOUNDATION_SOURCES.footingTable), fix: { label: "Set to the minimum", foundation: { footingWidthIn: min.widthIn } } });
  }
  if (found.footingThickIn < Math.max(6, min.thickIn)) {
    add({ id: "footing-thickness", severity: "blocker", title: "Footing thinner than 6 in.", why: "Footings are at least 12 in. wide and 6 in. thick.", citation: cite(house, "R403.1.1", FOUNDATION_SOURCES.irc4), fix: { label: "Make it 6 in.", foundation: { footingThickIn: 6 } } });
  }
  if (found.depthIn < 12) {
    add({ id: "footing-depth", severity: "blocker", title: "Footing less than 12 in. below ground", why: "Outside footings go at least 12 in. below undisturbed ground, which is also Jefferson County's frost depth.", citation: cite(house, "R403.1.4", FOUNDATION_SOURCES.irc4), fix: { label: "Make it 12 in.", foundation: { depthIn: 12 } } });
  }
  if (type.floor !== "slab" && found.aboveGradeIn < 6) {
    add({ id: "stem-height", severity: "blocker", title: "Foundation wall less than 6 in. above grade", why: "Foundation walls rise at least 6 in. above finished grade (4 in. behind masonry veneer).", citation: cite(house, "R404.1.6", FOUNDATION_SOURCES.irc4), fix: { label: "Make it 8 in.", foundation: { aboveGradeIn: 8 } } });
  }
  if (found.aboveGradeIn < 8) {
    add({ id: "sill-clearance", severity: "warning", title: "Wood or hemp less than 8 in. above the ground", why: "Wood framing on a foundation closer than 8 in. to the ground must be treated or naturally durable, and the hempcrete panel report asks for 8 in. above exposed earth.", citation: cite(house, "R317.1 item 2", FOUNDATION_SOURCES.r317), fix: { label: "Raise it to 8 in.", foundation: { aboveGradeIn: 8 } } });
  }
  if (type.floor === "crawl" && found.crawlIn < 18) {
    add({ id: "crawl-clearance", severity: "warning", title: "Floor joists less than 18 in. above the crawl-space ground", why: "Joists closer than 18 in. (girders 12 in.) to the ground must be treated or naturally durable, and it's hard to inspect and repair.", citation: cite(house, "R317.1 item 1", FOUNDATION_SOURCES.r317), fix: { label: "Make it 18 in.", foundation: { crawlIn: 18 } } });
  }
  if (type.id === "slab-glass") {
    const r = (found.glassIn || 0) * 1.7;
    if (r < 10) {
      add({ id: "slab-insulation", severity: "warning", title: `Floor insulation about R-${r.toFixed(1)}, under R-10`, why: "Washington asks for R-10 at the slab edge (4 ft) and R-10 under the whole of a heated slab. Foamed-glass gravel gives about R-1.7 per compacted inch, so about 6 in.", citation: { code: "WSEC-R", section: "Table R402.1.3", adoption: "WAC 51-11R", url: FOUNDATION_SOURCES.wsecSlab.url, confirmSection: false, checked: FOUNDATION_CHECKED }, fix: { label: "Make it 6 in.", foundation: { glassIn: 6 } } });
    }
  }
  if (found.soil === "unknown") {
    add({ id: "soil-test", severity: "tip", title: "Footings sized for untested soil", why: "Without a soil test the code takes 1,500 psf. Sand or gravel found in a test hole can allow the 12 in. minimum.", citation: cite(house, "R401.4.1", FOUNDATION_SOURCES.irc4) });
  }
  if ((found.soil === "unknown" || found.soil === "clay-silt") && !found.drains) {
    add({ id: "drains", severity: "tip", title: "Add a footing drain", why: "Townsend-series soils carry a perched water table as high as 45 cm from November to March. The IRC asks for drains only around below-grade living space, but a drain keeps a crawl space or slab dry.", citation: { code: "USDA soil survey", section: "Townsend series", adoption: "Not a code rule", url: FOUNDATION_SOURCES.townsendSoil.url, confirmSection: false, checked: FOUNDATION_CHECKED }, fix: { label: "Add drains", foundation: { drains: true } } });
  }
  for (const run of plan.runs) {
    if (run.length > 0 && run.dropFt / run.length > 0.1) {
      hits.push({ id: `foundation-step-${run.wallId}`, code: "foundation.step", ruleId: "foundation.step", target: { type: "wall", id: run.wallId }, severity: "warning", title: "Step the footing on this slope", why: `The ground falls ${run.dropFt.toFixed(1)} ft along this ${run.length.toFixed(0)} ft wall. Footing bottoms can't slope more than 1 in 10, so the footing steps down.`, citation: cite(house, "R403.1.5", FOUNDATION_SOURCES.irc4) });
    }
  }
  return hits;
}

/** Plain-language guidance for the panel: what the inspector looks for in D2 here. */
export function foundationGuidance(house) {
  const found = foundationOf(house);
  const type = foundationType(found?.type);
  const items = [
    { id: "frost", text: "Footing bottoms at least 12 in. below undisturbed ground; that is also Jefferson County's frost depth (R403.1.4).", source: "county" },
    { id: "rebar", text: "Seismic category D2 asks for No. 4 bars in footings and stem walls: in a stem wall, one bar within 12 in. of the top and one 3–4 in. above the footing bottom, and vertical bars at most 4 ft apart reaching 14 in. into the wall (R403.1.3).", source: "irc4" },
    { id: "anchors", text: "Sill plates bolted with 1/2 in. anchor bolts at most 6 ft apart, 7 in. into the concrete, one within 12 in. of each end, at least two per plate, with 3 × 3 × 1/4 in. plate washers (R403.1.6).", source: "plateWasher" },
    { id: "continuous", text: "In D2, outside walls sit on continuous concrete or fully grouted masonry footings, not separate piers (R403.1.2).", source: "irc4" },
    { id: "grade", text: "Grade the ground to fall at least 6 in. in the first 10 ft away from the house (R401.3).", source: "irc4" },
    { id: "rubble", text: "Solid rubble-stone foundation walls aren't allowed in D2 (R404.1.2.1). Stone works as a facing on a reinforced core.", source: "irc4" },
    { id: "water", text: "Port Townsend's glacial soils often hold water above a dense layer from November to March: plan a footing drain and a ground cover in any crawl space.", source: "townsendSoil" },
    { id: "cement", text: "Ask the ready-mix plant for Type IL (portland-limestone) cement: up to 10% less CO2 and a direct replacement.", source: "plc" },
  ];
  if (type?.floor === "crawl") items.push({ id: "crawl", text: "Crawl space: 6-mil ground cover, an 18 × 24 in. access, vents through the foundation or a conditioned crawl space (R408), and R-30 in the floor.", source: "irc4" });
  if (type?.floor === "slab") items.push({ id: "slab", text: "Slab: R-10 at the edge for 4 ft, and under the whole slab if it is heated (WSEC-R Table R402.1.3).", source: "wsecSlab" });
  return items.map((item) => ({ ...item, source: FOUNDATION_SOURCES[item.source] }));
}

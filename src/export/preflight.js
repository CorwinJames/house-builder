import { CODE_RULES, DIRECT_FIX_IDS, codeEdition, evaluateRules, ruleFor } from "../rules/index.js";

/**
 * The check that runs before Export. It sorts every open problem into three groups:
 *   fix    - the app can change the house; each fix is shown and accepted one by one
 *   choice - only James and Sophie can decide (a room to grow or rename, a door to place)
 *   pro    - a licensed person settles it (engineer, septic designer, well driller)
 * It also lists the code rules that still cite the 2021 text when the house is drawn
 * to the 2024 codes, so nothing is passed off as checked when it was not.
 * Checked 2026-12-19.
 */

export const EDITIONS = [
  {
    id: "2021",
    label: "2021 codes",
    note: "In force in Washington since March 15, 2024. Applies to permits applied for before May 3, 2027.",
  },
  {
    id: "2024",
    label: "2024 codes",
    note: "Take effect in Washington on May 3, 2027. Applies to permits applied for on or after that date.",
  },
];

export const PREFLIGHT_SOURCES = {
  editionDate: {
    label: "WSR 26-10-071, WAC 51-51-008: the 2024 IRC takes effect May 3, 2027",
    url: "https://lawfilesext.leg.wa.gov/law/wsr/2026/10/26-10-071.htm",
  },
  checklist: {
    label: "Jefferson County DCD Building Permit Checklist: plans must meet the prescriptive IRC or be engineered; seismic design category D2",
    url: "https://www.co.jefferson.wa.us/DocumentCenter/View/544/Building-Permit-Checklist-PDF",
  },
  brochure: {
    label: "Jefferson County DCD Brochure #30: water, septic design, address and road approach come before the building permit",
    url: "https://co.jefferson.wa.us/DocumentCenter/View/627/Single-Family-Residence-PDF?bidId=",
  },
  hempBL: {
    label: "SBCC IRC TAG, Feb 10, 2026: proposal 24-GP1-017 to adopt Appendix BL (hemp-lime) tabled indefinitely",
    url: "https://sbcc.wa.gov/sites/default/files/2026-02/sm_IRCTAG_02102026rg.pdf",
  },
};

export function editionOf(house) {
  return codeEdition(house);
}

const DIRECT = new Set(DIRECT_FIX_IDS);

function wallKinds(house) {
  const walls = house?.walls || [];
  const text = (wall) => `${wall.assemblyId || ""} ${wall.assembly || ""}`.toLowerCase();
  return {
    hemp: walls.filter((wall) => text(wall).includes("hemp")).length,
    earth: walls.filter((wall) => text(wall).includes("rammed")).length,
  };
}

function proItems(house) {
  const { hemp, earth } = wallKinds(house);
  const items = [];
  if (hemp || earth) {
    const kinds = [hemp ? `${hemp} hempcrete wall${hemp === 1 ? "" : "s"}` : "", earth ? `${earth} rammed earth wall${earth === 1 ? "" : "s"}` : ""].filter(Boolean).join(" and ");
    items.push({
      id: "pro-structure",
      who: "Washington-licensed structural engineer",
      title: "Structure has to be engineered",
      why: `The house has ${kinds}. The IRC's prescriptive wall tables do not cover these walls, and Jefferson County requires engineering when plans do not meet the prescriptive code. The county is in seismic design category D2. The engineer sizes the frame, bracing and foundation and wet-stamps those sheets.`,
      source: PREFLIGHT_SOURCES.checklist,
    });
  }
  if (hemp) {
    items.push({
      id: "pro-hemp",
      who: "Engineer, then the DCD building official",
      title: "Hemp-lime walls need an alternative material approval",
      why: "Washington has not adopted IRC Appendix BL for hemp-lime: the state advisory group tabled it in February 2026. The walls go to the building official as an alternative material, with the engineer's letter and published test data.",
      source: PREFLIGHT_SOURCES.hempBL,
    });
  }
  items.push({
    id: "pro-septic",
    who: "Licensed septic designer, then Jefferson County Public Health",
    title: "Septic design must be approved first",
    why: "The county issues a house permit only after a septic design is approved (or a sewer commitment letter is filed). The designer evaluates the soil and draws the system for the bedroom count in this plan.",
    source: PREFLIGHT_SOURCES.brochure,
  });
  items.push({
    id: "pro-water",
    who: "Licensed well driller, or the water purveyor",
    title: "Drinking water must be proven first",
    why: "The building permit needs the Determination of Adequate Potable Water form: a well log and lab test for a well, or a signed water availability notice from a purveyor.",
    source: PREFLIGHT_SOURCES.brochure,
  });
  return items;
}

/** Rules whose citation still names a 2021 model code when the house is drawn to 2024. */
export function editionGaps(edition, rules = CODE_RULES) {
  if (edition !== "2024") return [];
  return rules
    .map((rule) => ruleFor(rule, edition))
    .filter((rule) => /^2021 /.test(rule.citation?.code || "") && !rule.citation?.checked2024)
    .map((rule) => ({
      id: rule.id,
      title: rule.title,
      severity: rule.severity,
      // A check written as the app's own advice, with no code section behind it in either edition.
      advice: rule.citation.section === "confirm section",
      citation: `${rule.citation.code} ${rule.citation.section}`,
    }));
}

export function preflight(house) {
  const edition = editionOf(house);
  const findings = evaluateRules(house).filter((item) => item.severity === "blocker" || item.severity === "warning");
  const fix = [];
  const choice = [];
  for (const finding of findings) {
    if (finding.fix?.id && DIRECT.has(finding.fix.id)) fix.push(finding);
    else choice.push(finding);
  }
  const pro = proItems(house);
  const gaps = editionGaps(edition);
  return {
    edition,
    fix,
    choice,
    pro,
    gaps,
    // A rule still reading 2021 text holds up export, unless it is the app's own advice with no code section.
    ready: !fix.length && !choice.some((item) => item.severity === "blocker") && !gaps.some((gap) => !gap.advice),
  };
}

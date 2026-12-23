/**
 * Permits for a single-family house in unincorporated Jefferson County, WA, in the
 * order the county asks for them, with who issues each one, who prepares it, the
 * steps, what to bring, and a fee only where one is published.
 *
 * Read from Jefferson County DCD's Brochure #30 and Building Permit Checklist, the
 * county code, Ecology, and L&I. Checked 2026-12-23. Never add a fee without a
 * source; the county quotes building permit fees by email (see FAQ below).
 */

export const PERMIT_CHECKED = "2026-12-23";

export const PERMIT_SOURCES = {
  brochure30: {
    label: "Jefferson County DCD, Brochure #30: Single Family Residence",
    url: "https://www.co.jefferson.wa.us/DocumentCenter/View/627/Single-Family-Residence-PDF",
  },
  checklist: {
    label: "Jefferson County DCD, Building Permit Checklist",
    url: "https://www.co.jefferson.wa.us/DocumentCenter/View/544/Building-Permit-Checklist-PDF",
  },
  permitsPage: {
    label: "Jefferson County DCD, Building Permits (forms and intake appointments)",
    url: "https://www.co.jefferson.wa.us/283/Building-Permits",
  },
  feeFaq: {
    label: "Jefferson County FAQ: email DCD the square footage, cost and description for a fee estimate",
    url: "https://www.co.jefferson.wa.us/Faq.aspx?QID=337",
  },
  healthFaq: {
    label: "Jefferson County Public Health FAQ: septic and water, (360) 385-9444",
    url: "https://jeffersoncountypublichealth.org/Faq.aspx?TID=69,47",
  },
  septicCode: {
    label: "Jefferson County Code 8.15, on-site sewage",
    url: "https://www.codepublishing.com/WA/JeffersonCounty/html/JeffersonCounty08/JeffersonCounty0815.html",
  },
  septicDesigner: {
    label: "ORIA permit handbook: designs by a designer licensed under RCW 18.210 or an engineer under RCW 18.43",
    url: "https://www.oria.wa.gov/site/alias__oria/mid__12357/403/handbook-entry?ItemID=95",
  },
  wellNoi: {
    label: "Ecology: well construction notice of intent, 72 hours before drilling",
    url: "https://ecology.wa.gov/Regulations-Permits/Reporting-requirements/well-construction-notice-of-intent",
  },
  wellRcw: {
    label: "RCW 18.104.048: owner or agent notifies Ecology 72 hours before work",
    url: "https://lawfilesext.leg.wa.gov/law/RCW/RCW%20%2018%20%20TITLE/RCW%20%2018%20.104%20%20CHAPTER/RCW%20%2018%20.104%20.048.htm",
  },
  roadApproachCode: {
    label: "Jefferson County Code 12.05: approaches to county roads",
    url: "https://www.codepublishing.com/WA/JeffersonCounty/html/JeffersonCounty12/JeffersonCounty1205.html",
  },
  roadApproachFee: {
    label: "Jefferson County fee schedule, Appendix IV-010: road approach permit $236.00 (4 hours), $59.00 an hour after",
    url: "https://codepublishing.com/WA/JeffersonCounty/html/JeffersonCountyAX/JeffersonCountyAX04.html",
  },
  criticalAreas: {
    label: "Jefferson County Code 18.22, critical areas (maps on the county GIS site)",
    url: "https://codepublishing.com/WA/JeffersonCounty/html/JeffersonCounty18/JeffersonCounty1822.html",
  },
  lniOwner: {
    label: "L&I Property Owner Electrical Work Permit Application (F500-094-000)",
    url: "https://www.lni.wa.gov:443/forms-publications/F500-094-000.pdf",
  },
  lniAffidavit: {
    label: "L&I owner affidavit: a new house you will live in for at least 24 months, doing the work yourself",
    url: "https://secure.lni.wa.gov/epispub/affidavit.aspx",
  },
  lniPermits: {
    label: "L&I: buy permits and request inspections; permits are good for 1 year",
    url: "https://lni.wa.gov/licensing-permits/electrical/electrical-permits-fees-and-inspections/purchase-permits-request-inspections",
  },
  hempBL: {
    label: "SBCC IRC TAG, Feb 10, 2026: Appendix BL (hemp-lime) tabled",
    url: "https://sbcc.wa.gov/sites/default/files/2026-02/sm_IRCTAG_02102026rg.pdf",
  },
};

const DCD = "Department of Community Development, 621 Sheridan St, Port Townsend · 360-379-4450 · dcd@co.jefferson.wa.us";
const HEALTH = "Jefferson County Public Health, Environmental Health · (360) 385-9444";
const WORKS = "Jefferson County Public Works, 623 Sheridan St, Port Townsend · 360-385-9160";
const WSDOT = "WSDOT access permits · 360-357-2736";
const LNI = "L&I Port Angeles, 1605 E Front St, Suite C · 360-417-2700";

/** Road setbacks in a residential zone, from the edge of the right-of-way (Brochure #30). */
export const ROAD_CLASSES = [
  { id: "local", label: "Local or minor collector", frontFt: 20 },
  { id: "major-collector", label: "Major collector", frontFt: 30 },
  { id: "minor-arterial", label: "Minor arterial", frontFt: 35 },
  { id: "principal-arterial", label: "Principal arterial", frontFt: 50 },
];

/** Shoreline buffer plus building setback from the ordinary high water mark (Brochure #30). */
export const SHORE_BUFFERS = {
  marine: { bufferFt: 150, setbackFt: 10, label: "Saltwater or a stream" },
  lake: { bufferFt: 100, setbackFt: 10, label: "A lake" },
};

/** The questions about the site, in the order the panel asks them. */
export const FACT_QUESTIONS = [
  {
    id: "road",
    question: "What road does the driveway meet?",
    options: [
      { id: "county", label: "County road" },
      { id: "state", label: "State highway" },
      { id: "private", label: "Private road" },
    ],
  },
  { id: "roadClass", question: "What kind of road is it?", showIf: (facts) => facts.road === "county" || facts.road === "state", options: ROAD_CLASSES.map(({ id, label }) => ({ id, label })) },
  {
    id: "water",
    question: "Where will drinking water come from?",
    options: [
      { id: "well", label: "Our own well" },
      { id: "purveyor", label: "A water system" },
    ],
  },
  {
    id: "sewage",
    question: "Septic or sewer?",
    options: [
      { id: "septic", label: "Septic on the lot" },
      { id: "sewer", label: "Public sewer" },
    ],
  },
  {
    id: "address",
    question: "Does the lot have a 911 address?",
    options: [
      { id: "has", label: "Yes" },
      { id: "needs", label: "Not yet" },
    ],
  },
  {
    id: "shore",
    question: "Is there water within 300 ft of where the house goes?",
    options: [
      { id: "none", label: "No" },
      { id: "marine", label: "Saltwater or a stream" },
      { id: "lake", label: "A lake" },
      { id: "unsure", label: "Not sure" },
    ],
  },
  {
    id: "wetSlope",
    question: "Any wetland or steep slope nearby?",
    options: [
      { id: "no", label: "No" },
      { id: "yes", label: "Yes" },
      { id: "unsure", label: "Not sure" },
    ],
  },
  {
    id: "electrical",
    question: "Who will do the wiring?",
    options: [
      { id: "owner", label: "We will" },
      { id: "electrician", label: "An electrician" },
    ],
  },
];

export const STATUSES = [
  { id: "todo", label: "Not started" },
  { id: "working", label: "Working on it" },
  { id: "submitted", label: "Submitted" },
  { id: "approved", label: "Approved" },
];

export function permitFacts(house) {
  return { ...(house?.permits?.facts || {}) };
}

function hasHemp(house) {
  return (house?.walls || []).some((wall) => `${wall.assemblyId || ""} ${wall.assembly || ""}`.toLowerCase().includes("hemp"));
}

function shoreText(facts) {
  const shore = SHORE_BUFFERS[facts.shore];
  if (!shore) return "";
  return `${shore.label}: keep the house ${shore.bufferFt + shore.setbackFt} ft from the ordinary high water mark (${shore.bufferFt} ft buffer plus ${shore.setbackFt} ft setback). Where the lot can't fit that, JCC 18.22 may allow a reduction.`;
}

/**
 * Every permit or approval, in the order the county wants them. `needed` is
 * true, false, or null when a site question is still unanswered.
 */
export function permitList(house) {
  const facts = permitFacts(house);
  const list = [];

  const nearWater = facts.shore && facts.shore !== "none";
  const critical = nearWater || facts.wetSlope === "yes" || facts.wetSlope === "unsure";
  list.push({
    id: "critical-areas",
    title: "Critical areas review",
    agency: DCD,
    prepares: "You, and a consultant if the planner asks for a report",
    needed: facts.shore == null && facts.wetSlope == null ? null : critical,
    why: critical
      ? "Water, wetland or a steep slope may be near the house, so the building permit gets a critical areas review. Ask a planner before you submit."
      : "No water, wetland or steep slope nearby, so no separate review is expected. The county still checks its critical area maps with the building permit.",
    steps: [
      "Look the parcel up on the county's critical area maps (linked from JCC 18.22).",
      "Before submitting, talk to a DCD planner: the checklist asks for this whenever you suspect critical areas.",
      ...(nearWater ? [shoreText(facts) || "Saltwater and streams: 150 ft buffer plus 10 ft setback; lakes: 100 ft plus 10 ft."] : []),
      "If the planner asks for one, hire a consultant for a wetland or geologically hazardous area report.",
      "Draw the buffers on the site plan.",
    ],
    bring: ["Parcel number", "Site plan with the house, well, septic and any water or slope marked"],
    fee: { amount: null, text: "No fee printed; ask the planner." },
    sources: [PERMIT_SOURCES.checklist, PERMIT_SOURCES.brochure30, PERMIT_SOURCES.criticalAreas],
  });

  if (facts.water === "purveyor") {
    list.push({
      id: "water",
      title: "Proof of drinking water (water system)",
      agency: "Your water system (purveyor), then DCD",
      prepares: "The water system signs; you file it",
      needed: true,
      why: "The county issues a house permit only after drinking water is proven.",
      steps: [
        "Ask the water system for a Water Availability Notification and have it completed and signed.",
        "Fill in, sign and date the Determination of Adequate Potable Water form.",
        "Submit both with the building permit application.",
      ],
      bring: ["Signed Water Availability Notification", "Determination of Adequate Potable Water form"],
      fee: { amount: null, text: "Set by the water system; none printed by the county." },
      sources: [PERMIT_SOURCES.checklist, PERMIT_SOURCES.brochure30, PERMIT_SOURCES.permitsPage],
    });
  } else {
    list.push({
      id: "water",
      title: facts.water === "well" ? "Well and proof of drinking water" : "Proof of drinking water",
      agency: "WA Department of Ecology (well notice), then DCD",
      prepares: "A licensed well driller; you file the water form",
      needed: facts.water == null ? null : true,
      why: "The county issues a house permit only after drinking water is proven.",
      steps: [
        "Hire a licensed well driller. Check the county's well rules with Environmental Health first.",
        "At least 72 hours before drilling, the owner or the driller files a notice of intent (start card) with Ecology, with its fee. It is not a water right or permit to use the water.",
        "After drilling, get the well log and a lab analysis of the water.",
        "Fill in, sign and date the Determination of Adequate Potable Water form, and attach the well log and lab results.",
        "Submit it with the building permit application.",
      ],
      bring: ["Well log", "Water lab analysis", "Determination of Adequate Potable Water form"],
      fee: { amount: null, text: "Ecology's notice of intent fee is set in WAC 173-160-151; the driller will know the current amount." },
      sources: [PERMIT_SOURCES.wellNoi, PERMIT_SOURCES.wellRcw, PERMIT_SOURCES.checklist, PERMIT_SOURCES.permitsPage],
    });
  }

  if (facts.sewage === "sewer") {
    list.push({
      id: "septic",
      title: "Sewer commitment letter",
      agency: "The sewer utility, then DCD",
      prepares: "The sewer utility",
      needed: true,
      why: "Where sewer is available, the county takes a sewer commitment letter instead of a septic design.",
      steps: ["Ask the sewer utility for a sewer commitment letter.", "Submit it with the building permit application."],
      bring: ["Sewer commitment letter"],
      fee: { amount: null, text: "Set by the utility." },
      sources: [PERMIT_SOURCES.brochure30],
    });
  } else {
    list.push({
      id: "septic",
      title: "Septic design approval",
      agency: HEALTH,
      prepares: "A licensed septic designer (or a professional engineer)",
      needed: facts.sewage == null ? null : true,
      why: "A septic application must be on file with Environmental Health before the building application goes in.",
      steps: [
        "Optional first: Environmental Health takes septic and water questions weekday mornings, and DCD suggests bringing a rough site plan.",
        "Hire a licensed septic designer. They evaluate the soil and draw the system for the number of bedrooms in this plan.",
        "Keep the drainfield 5 ft from property lines and 10 ft from the foundation (30 ft if the house is downhill of it), and the tank 5 ft from the foundation.",
        "The designer submits the design; you sign the application with Environmental Health.",
        "Write the septic permit number on the building permit application.",
      ],
      bring: ["Septic design (scale site plan)", "Septic permit application", "Bedroom count"],
      fee: { amount: null, text: "No fee printed in the county brochures; ask Environmental Health." },
      sources: [PERMIT_SOURCES.brochure30, PERMIT_SOURCES.checklist, PERMIT_SOURCES.healthFaq, PERMIT_SOURCES.septicCode, PERMIT_SOURCES.septicDesigner],
    });
  }

  list.push({
    id: "address",
    title: "911 address",
    agency: DCD,
    prepares: "You",
    needed: facts.address == null ? null : facts.address === "needs",
    why: facts.address === "has" ? "The lot already has an address. Post it on site with a red fire sign." : "Apply for a 911 emergency locator address if the lot has none.",
    steps: [
      "Fill in the address application (Building Permit Application – Address) from DCD's forms page.",
      "Show the driveway and travel path on the site plan.",
      "Post the address on site with a red fire sign.",
    ],
    bring: ["Address application", "Site plan with the driveway"],
    fee: { amount: null, text: "See the application form." },
    sources: [PERMIT_SOURCES.brochure30, PERMIT_SOURCES.checklist, PERMIT_SOURCES.permitsPage],
  });

  const road = facts.road;
  list.push({
    id: "road-approach",
    title: road === "state" ? "WSDOT access permit" : "Road approach permit",
    agency: road === "state" ? WSDOT : WORKS,
    prepares: "You",
    needed: road == null ? null : road !== "private",
    why: road === "private"
      ? "A driveway onto a private road needs no approach permit."
      : road === "state"
        ? "A driveway onto a state highway needs a WSDOT access permit."
        : "A new driveway onto a county road needs a road approach permit. It must be inspected and finaled before the house's final inspection.",
    steps: road === "state"
      ? ["Call WSDOT access permits about the driveway location.", "Apply and get the permit before building the driveway."]
      : [
        "Apply to Public Works with the driveway location marked on a site plan.",
        "Public Works reviews it against county road standards (WSDOT Design Manual or AASHTO).",
        "Build the approach as approved and have Public Works inspect and final it before the house's final inspection.",
      ],
    bring: ["Site plan with the driveway", "Application form"],
    fee: road === "county"
      ? { amount: 236, unit: "application", text: "$236.00 covers 4 hours of review; $59.00 an hour after that.", source: PERMIT_SOURCES.roadApproachFee }
      : { amount: null, text: road === "state" ? "Set by WSDOT." : "No permit for a private road." },
    sources: road === "state" ? [PERMIT_SOURCES.brochure30, PERMIT_SOURCES.checklist] : [PERMIT_SOURCES.brochure30, PERMIT_SOURCES.checklist, PERMIT_SOURCES.roadApproachCode, PERMIT_SOURCES.roadApproachFee],
  });

  const hemp = hasHemp(house);
  if (hemp) {
    list.push({
      id: "alternative-material",
      title: "Hemp-lime alternative material approval",
      agency: `Building official at ${DCD}`,
      prepares: "Your structural engineer",
      needed: true,
      why: "Washington has not adopted the code's hemp-lime appendix, so hempcrete walls are approved one house at a time as an alternative material.",
      steps: [
        "Ask the engineer to write a letter on the hemp-lime walls: what they carry, how they're built, and the tests they rely on.",
        "Gather the test data for the hempcrete mix and binder.",
        "Submit it with the building permit and ask the building official to approve the walls as an alternative material.",
      ],
      bring: ["Engineer's letter", "Test data for the mix", "Wall section drawings"],
      fee: { amount: null, text: "No separate fee printed." },
      sources: [PERMIT_SOURCES.hempBL, PERMIT_SOURCES.checklist],
    });
  }

  list.push({
    id: "building",
    title: "Building permit",
    agency: DCD,
    prepares: "You, with the engineer's stamped sheets",
    needed: true,
    why: "The house permit. Water, septic, address and road approach come first. A new house's permit covers its mechanical and plumbing work.",
    steps: [
      "Make an intake appointment with DCD. Every item must be complete; the permit technician can't fill in forms for you.",
      "Bring the permit application and the single-family supplemental application, signed and dated by the owner.",
      "Bring the water form, the septic permit number, and the road approach and address applications.",
      "Bring the drawings: site plan (3 copies, at most 11 × 17 in.), floor plan (2 copies, at most 11 × 17 in., every room labeled, unheated spaces shown), and building plans (2 sets, at least 1/4 in. = 1 ft on 24 × 36 in. sheets). Engineered sheets carry a Washington wet stamp.",
      "Bring the Energy Code Calculation Worksheet and the stormwater calculation worksheet (Stormwater Management Manual for Western Washington).",
      "Pay the plan review fee. For an estimate first, email DCD the square footage, the estimated cost, and a description.",
    ],
    bring: ["Permit application", "Single-family supplemental application", "Water form", "Septic permit number", "Site plan ×3", "Floor plan ×2", "Building plans ×2", "Energy worksheet", "Stormwater worksheet"],
    fee: { amount: null, text: "DCD quotes it by email from the size and estimated cost.", source: PERMIT_SOURCES.feeFaq },
    sources: [PERMIT_SOURCES.checklist, PERMIT_SOURCES.brochure30, PERMIT_SOURCES.permitsPage, PERMIT_SOURCES.feeFaq],
  });

  list.push({
    id: "electrical",
    title: facts.electrical === "owner" ? "Owner's electrical permit (L&I)" : "Electrical permit (L&I)",
    agency: LNI,
    prepares: facts.electrical === "owner" ? "You" : "Your electrical contractor",
    needed: true,
    why: facts.electrical === "owner"
      ? "Owners may wire their own new house if they will live in it at least 24 months afterward and do the work themselves."
      : "Electrical work needs an L&I permit. A hired electrical contractor buys its own permit.",
    steps: facts.electrical === "owner"
      ? [
        "Fill in the Property Owner Electrical Work Permit Application (F500-094-000) and sign the owner's affidavit.",
        "Buy the permit online, by mail, or at the Port Angeles office before starting.",
        "Request each inspection from L&I. The permit is good for 1 year.",
      ]
      : [
        "Hire a licensed electrical contractor; they buy the permit.",
        "They request the L&I inspections.",
      ],
    bring: facts.electrical === "owner" ? ["F500-094-000 application", "Deed showing your name"] : ["Contractor's license number"],
    fee: { amount: null, text: "L&I prices permits by the work; its fee calculator is on the permits page." },
    sources: [PERMIT_SOURCES.lniPermits, PERMIT_SOURCES.lniOwner, PERMIT_SOURCES.lniAffidavit, PERMIT_SOURCES.brochure30],
  });

  return list.map((permit, index) => ({ ...permit, order: index + 1, status: house?.permits?.status?.[permit.id]?.status || "todo", number: house?.permits?.status?.[permit.id]?.number || "" }));
}

/** Questions still to answer, for the panel's prompt. */
export function openFacts(house) {
  const facts = permitFacts(house);
  return FACT_QUESTIONS.filter((item) => (!item.showIf || item.showIf(facts)) && facts[item.id] == null);
}

/** Front setback from the road class (Brochure #30), or null if unknown. */
export function frontSetback(facts) {
  if (facts.road === "private") return null;
  return ROAD_CLASSES.find((item) => item.id === facts.roadClass)?.frontFt ?? null;
}

/** Published fees in the list, for the price stage. */
export function publishedPermitFees(house) {
  return permitList(house).filter((permit) => permit.needed && Number.isFinite(permit.fee?.amount)).map((permit) => ({ id: permit.id, title: permit.title, amount: permit.fee.amount, source: permit.fee.source }));
}

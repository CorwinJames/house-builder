import schema from "../../schemas/house.schema.json" with { type: "json" };
import Ajv from "ajv/dist/2020.js";
import {
  assemblies,
  assemblyById,
  catalogForTool,
  DEFAULT_EXTERIOR_ID,
  foldingPanels,
  headerForSpan,
  openingItems,
  suggestAssemblyId,
} from "../build/catalog.js";
import {
  addRoomRectangle,
  addWall,
  cloneHouse,
  decorateHouse,
  moveEnd,
  clipTouching,
  placeOpening,
  inLineRun,
  mergeRun,
  resizeOpening,
  setWallAssembly,
  translateWalls,
  resolveJunctions,
  splitWall,
} from "../build/walls.js";
import { syncRooms } from "../build/rooms.js";
import { nextId } from "../build/ids.js";
import { clearLanding, duplicateSelection, freeOffset, flipSelection, isEmptySet, nudgeSelection, rotateSelection, selectionBounds, selectionSet, separateSelection, shiftContents, scaleSelection, stretchSelection } from "../build/transform.js";
import { clipToOne, clipTogether, detachWalls, endsAt, partnersOf, pruneJoins, unclipEnd } from "../build/clips.js";
import { SCALE_FIGURES, makeFigure, scaleFigure } from "../build/scaleFigures.js";
import { CLIMATE_RULES, climateClass, compassName, degreeDays, designPlace, noonSun, wallFacing, windowSolar } from "../sun/passive.js";
import { clerestoryBox, clerestoryEaveRange, clerestoryGeometry } from "../build/clerestory.js";
import { ASSEMBLY_2D } from "../theme.js";
import { ROOF_STYLES, roofFootprints, roofSpec } from "../build/roofShape.js";
import { addTracedPlan, imageCorners, imagePxPerFt, makeImage, pointOnImage, rescaleImage, segmentsToFeet } from "../build/images.js";
import { planFromSegments, rasterSegments, sizedSvg, svgSegments } from "../build/trace.js";
import { ALIGNMENTS, alignSelection, selectionUnits } from "../build/align.js";
import { groupMembers, groupOf, isWholeGroup, makeGroup, pruneGroups, ungroup } from "../build/groups.js";
import { CURTAIN_DROPS, CURTAIN_FABRICS, DINING_SEATS, FURNISHINGS, FURNISH_SOURCES, curtainFabric, diningSpec, furnishPose, furnishing, isFurnishing, makeFurnishing, syncFurnishings } from "../build/furnish.js";
import { BAYS, TEMPLATES, TEMPLATE_SOURCES, placeTemplate, templateById, templateClashes, templateGeometry, templateGhost } from "../build/templates.js";
import { currentEaves, solarPanelHtml, sunSideKey } from "./solarPanel.js";
import { SKYLIGHT_MODELS, makeSkylight, modelLabel, refreshSkylight, roomUnder, skylightBuild, skylightFootprint, skylightNotes } from "../build/skylights.js";
import { previewPlacement, suggestionNote } from "../build/placement.js";
import { pointInRing } from "../build/space.js";
import { openingFits, snapOpeningOffset } from "../build/openings.js";
import { alignTargets, snapPoint, snapScale } from "../build/alignSnap.js";
import { REVIEW_SOURCES, applyEdits, reviewHouse } from "../efficiency/review.js";
import { lookUpLot } from "../site/lookup.js";
import { drawFurnishingThumb } from "../render/furnishSymbols.js";
import { BRIEF_SOURCES, SIDES, newLine, roomArea, scoreBrief } from "../brief/brief.js";
import { COMFORT_SOURCES, GLASS, GTI_AZIMUTH, MONTHS, comfortReport, monthlyFromArchive } from "../efficiency/comfort.js";
import { FINE_GRID_FT, placePoint, projectOntoWall, snapAngleNear, snapToGrid, snapTranslation } from "../build/snap.js";
import { tidyHouse, wallsTouchingRoom } from "../build/tidy.js";
import {
  describeWall,
  formatHeading,
  formatDegrees,
  freeEndName,
  parseAngle,
  parseLength,
  plainFeet,
  pointAt,
  setWallMeasure,
} from "../build/angle.js";
import { applyFix, evaluateRules, warningTargets } from "../rules/index.js";
import { EDITIONS, PREFLIGHT_SOURCES, preflight } from "../export/preflight.js";
import { FACT_QUESTIONS, STATUSES, frontSetback, openFacts, permitFacts, permitList } from "../permits/permits.js";
import { FOUNDATION_SOURCES, FOUNDATION_TYPES, SOILS, foundationGuidance, foundationOf, foundationPlan, foundationType, soilFor, tableFooting } from "../foundation/foundation.js";
import { isFutureShown, isPhaseVisible } from "../render/visibility.js";
import { formatArea, formatFeet, formatFeetFine } from "../lib/format.js";
import { pointAlong, polygonArea, wallLength } from "../lib/geom.js";
import { furnitureFootprint } from "../build/annotations.js";
import { areaKind } from "../build/areas.js";
import { GREENHOUSE_ASSEMBLY, GREENHOUSE_SOURCES, GREENHOUSE_TILTS, greenhouseRoof } from "../build/greenhouse.js";
import { makeGreenhouse, unmakeGreenhouse } from "../build/greenhouseEdit.js";
import { findRatio, ratioValue, roomProportion } from "../build/ratios.js";
import { ROOM_SHAPES, WALL_RATIOS, ratioWallEnd, shapedRoomCorner } from "../build/shapeTools.js";
import { lockPhrase, releaseEditedLocks, resizeRoom, snapRoomToRatio, solveConstraints, unlink } from "../build/constraints.js";
import { deviceCostHtml, fixtureCostHtml, selectionCostHtml } from "./costs.js";
import {
  PLACE_OPTIONS as FIXTURE_OPTIONS,
  entryFromClick,
  fixtureFromClick,
  fixtureSpec,
  hitPlumbing,
  laborAssumption as plumbingLabor,
  suggestPlacements as suggestFixtures,
  buildPlumbing,
} from "../plumbing/design.js";
import { fieldFootprint, hitSite, placeSite, suggestSite } from "../site/design.js";
import { budgetPhrase, gameHead, issueCards, issueRows, quietDelete, statTiles, statusChip, groupByRoom } from "./gamecard.js";
import { costReport } from "../cost/list.js";
import { siteInspectorHtml, siteOptionsHtml } from "./sitePanel.js";
import {
  APPLIANCES,
  DROP_WHY,
  PLACE_OPTIONS,
  applyDeviceKind,
  buildElectrical,
  deviceFromClick,
  devicePoint,
  deviceSpec,
  hitElectrical,
  plainCircuitLine,
  plainPlaceLabel,
  laborAssumption,
  panelFromClick,
  panelPoint,
  suggestPanel,
  suggestPlacements,
  wallMethod,
} from "../electrical/design.js";

const DOC_KEY = "house-builder.document.v2";
const ajv = new Ajv({ allErrors: true, strict: false });
const strictCheck = ajv.compile(schema);
// A second checker drops fields the schema doesn't know (a stray field from an
// older or newer version), so one extra field never makes a whole plan unreadable.
const repairCheck = new Ajv({ allErrors: true, strict: false, removeAdditional: true }).compile(schema);
let lastRepairs = 0;
function validate(doc) {
  lastRepairs = 0;
  if (strictCheck(doc)) return true;
  const extra = (strictCheck.errors || []).filter((error) => error.keyword === "additionalProperties").length;
  if (!extra || !repairCheck(doc)) return false;
  lastRepairs = extra;
  return true;
}

const TOOLS = [
  { id: "select", label: "Select", icon: "↖", tip: "Click a wall, room, or part" },
  { id: "wall", label: "Wall", icon: "▬", tip: "Drag a wall. It follows the cursor." },
  { id: "room", label: "Room", icon: "▢", tip: "Drag a rectangle of walls" },
  { id: "templates", label: "Templates", icon: "⛩", tip: "Whole traditional buildings from China, Japan, and Korea: pick one, then click to place it" },
  { id: "door", label: "Door", icon: "⌂", tip: "Drag a door along a wall" },
  { id: "window", label: "Window", icon: "▦", tip: "Drag a window along a wall" },
  { id: "skylight", label: "Skylight", icon: "◫", tip: "Click inside a room to put a skylight in its roof" },
  { id: "column", label: "Column", icon: "◉", tip: "Timber posts for verandas, galleries, and open halls" },
  { id: "furnish", label: "Furnish", icon: "🛋", tip: "Toilet, sinks, shower, stove, dishwasher, fridge, washer, dryer, and wardrobe at real size" },
  { id: "roof", label: "Roof", icon: "△", tip: "Roof shape, pitch, eaves, and a clerestory band of high glass" },
  { id: "solar", label: "Solar", icon: "☀", tip: "Passive solar: sun angles, eaves, awnings, and roof pitch" },
  { id: "improve", label: "Improve", icon: "✦", tip: "Suggested edits to make the house use less energy: see each one, turn it on and off, accept it" },
  { id: "brief", label: "Brief", icon: "☰", tip: "The rooms you want, and how close the drawing is: sizes, sun, neighbours, doors" },
  { id: "warmth", label: "Warmth", icon: "🌡", tip: "Sun and heat month by month: which rooms run cold or warm, and how much the sun heats the house" },
  { id: "foundation", label: "Foundation", icon: "⊔", tip: "Pick and size the foundation: natural and low-concrete types for Port Townsend, checked against the code" },
  { id: "export", label: "Export", icon: "⇩", tip: "Check the house before export: fixes to accept, choices to make, and what a licensed professional must settle" },
  { id: "electrical", label: "Power", icon: "⚡", tip: "Place outlets, lights, and the panel" },
  { id: "plumbing", label: "Water", icon: "💧", tip: "Place sinks, toilets, and the entry" },
  { id: "site", label: "Site", icon: "🌳", tip: "Place the well, tank, and field" },
  { id: "erase", label: "Delete", icon: "✕", tip: "Click something to remove it" },
];

/** Raised floor heights: on grade, a step, a maru or tatami floor, a high hanok floor. */
const FLOOR_LEVELS = [[0, "On grade"], [0.5, "6 in"], [1.5, "1 ft 6 in"], [2.5, "2 ft 6 in"]];

/** Small pictures for the line-up buttons: a guide line and two boxes against it. */
function alignIcon(id) {
  const box = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1" fill="currentColor" opacity="0.55"/>`;
  const line = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="currentColor" stroke-width="1.6"/>`;
  const shapes = {
    left: line(2, 1, 2, 17) + box(4, 3, 10, 4) + box(4, 10, 6, 5),
    center: line(9, 1, 9, 17) + box(3, 3, 12, 4) + box(5, 10, 8, 5),
    right: line(16, 1, 16, 17) + box(4, 3, 10, 4) + box(8, 10, 6, 5),
    top: line(1, 2, 17, 2) + box(3, 4, 4, 10) + box(10, 4, 5, 6),
    middle: line(1, 9, 17, 9) + box(3, 3, 4, 12) + box(10, 5, 5, 8),
    bottom: line(1, 16, 17, 16) + box(3, 4, 4, 10) + box(10, 8, 5, 6),
  };
  return `<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">${shapes[id] || ""}</svg>`;
}

const COLUMN_SIZES = [[0.5, "6 in"], [0.75, "9 in"], [1, "12 in"], [1.25, "15 in"]];

const DOOR_STYLES = [["swing", "Swing"], ["sliding", "Sliding glass"], ["folding", "Folding glass"], ["cased", "Open"], ["overhead", "Garage"]];

/** Plan pieces that sit at a point: their house key, for move, copy, and paste. */
const PIECE_KEYS = { furniture: "furniture", siteFeature: "siteFeatures", planLabel: "planLabels", skylight: "skylights", column: "columns", image: "images" };

/** What an in-app copy puts on the system clipboard, so a later paste knows to paste it (and not an older picture). */
const COPY_MARK = "house-builder:copied-items";

const TOOL_HINTS = {
  select: "Click anything to open its card.",
  wall: "Drag to draw a wall. The label shows the length and the angle. Tab types both.",
  room: "Drag a rectangle. The south side suggests rammed earth.",
  door: "Pick a size, then drag along a wall.",
  window: "Pick a size, then drag along a wall.",
  furnish: "Pick a piece, move it near a wall, and click. Its back goes to the wall (a desk chair pulls up to the nearest desk instead). R turns it away from walls. Shift-click to keep placing.",
  templates: "Pick a template, move it over the plan, and click to place it. R turns it. Then edit it like anything you drew.",
  column: "Click to place a post. Row: drag along a line and posts go in at the spacing you picked.",
  roof: "Click a roof to pick it. Each building has its own form, ridge, curve, and platform. Clerestory adds a band of high glass between a low roof and a raised one.",
  solar: "Pick a place, then click a window to see its noon sun through the year. The panel suggests eaves, awnings, and roof pitch.",
    improve: "Each suggestion can be shown on the plan and in 3D, hidden again to compare, and accepted. Nothing changes until you accept.",
  brief: "List the rooms you want. Each one is found by name in the drawing and checked: size, sun, which rooms it sits beside, and doors. Click a room on the plan to select it.",
  foundation: "Pick a foundation type, then type its sizes. The footing follows every outside wall; red rows are code problems.",
  export: "Accept each fix the app can make, settle the choices, and see what needs a licensed professional. Click a problem to see it on the plan.",
  warmth: "Pick the window glass. Then each room shows how much of its heat the sun covers, the months it runs warm, and the heat still needed. Click a room or a row to select it.",
  skylight: "Pick a size, then click inside a room. Turn on Sun and shade to see the light it lets in.",
  electrical: "Click a wall to place a device. Other systems fade.",
  plumbing: "Click a wall to place a fixture. Other systems fade.",
  site: "",
  erase: "Click the thing you want gone.",
};

const TUTORIAL = [
  "Drag on the plan to draw a wall. The label shows the length and the angle. Tab types both.",
  "Room draws a rectangle of walls. The south side suggests rammed earth. The other sides suggest hempcrete.",
  "Door shows only doors. Window shows only windows. Set the size, then drag along a wall.",
  "Select a wall and drag a round handle. Tab or the card sets the length and the angle. Snap to grid lines it up.",
  "Electrical places outlets, lights, switches, and the panel. Suggest placements draws ghost outlets you can accept.",
];

// The first-plan checklist. Module level: the editor now opens in Build, so
// the checklist is painted during start-up, before code further down runs.
const GUIDE_STEPS = [
  { id: "room", label: "Room", next: "Draw a room." },
  { id: "door", label: "Door", next: "Add a door." },
  { id: "panel", label: "Panel", next: "Place the breaker panel." },
  { id: "outlet", label: "Outlet", next: "Add an outlet." },
  { id: "sink", label: "Sink", next: "Add a kitchen sink." },
];

export function attachEditor({ plan, model, sample, getViewState, patchViewState, onChange, onDocument }) {
  const saved = readSaved();
  const startRepairs = saved.fromSave ? lastRepairs : 0;
  let house = saved.doc;
  let fromSave = saved.fromSave;
  const past = [];
  const future = [];
  const undoNotes = [];
  const redoNotes = [];
  // The page opens in Build: Sophie found View mode had no use on its own.
  let mode = "build";
  let tool = "select";
  let assemblyId = DEFAULT_EXTERIOR_ID;
  let assemblyExplicit = false;
  let grid = FINE_GRID_FT;
  let catalogId = "door-30";
  // Proportion for the Room tool (width : depth inside) and the Wall tool (× the wall it starts from).
  let roomShape = "free";
  // Room tool: draw an ordinary room or a greenhouse (glass walls, glass roof).
  let roomKind = "room";
  let greenhouseWarm = false;
  let wallRatio = "free";
  let snapOn = false;
  // Alignment snapping: dragged corners click onto other things' edges and sizes. On unless turned off.
  // Improve tool: which suggestions are shown on the plan, and which were set aside.
  const improveUi = { shown: new Set(), dismissed: new Set(), open: null, showDismissed: false, lotQuery: "", lotBusy: false, lotNote: "" };

  /** Find the lot by parcel number or address and make it the plan's site. */
  function findLot(text) {
    if (improveUi.lotBusy) return;
    improveUi.lotQuery = text;
    improveUi.lotBusy = true;
    improveUi.lotNote = "Looking up the lot…";
    optionsKey = "";
    publish();
    lookUpLot(text)
      .then((site) => {
        const next = cloneHouse(house);
        const keep = house.site && !house.site.sample ? house.site : null;
        next.site = { ...site, well: keep?.well || null, septic: keep?.septic || null };
        commit(next, house, "finding the lot");
        improveUi.lotNote = `Found ${site.label}. ${site.terrain?.grid ? "Ground heights from USGS." : "Ground heights weren't found."} Confirm it against the county map.`;
        announce(`Lot set: ${site.label}.`);
        fetchClimate(true);
      })
      .catch((error) => {
        improveUi.lotNote = error?.message || "The lot couldn't be found.";
      })
      .finally(() => {
        improveUi.lotBusy = false;
        optionsKey = "";
        publish();
      });
  }

  function lotFinderHtml() {
    const site = house.site;
    const real = site?.parcel?.ring && !site.sample;
    return `<div class="lot-finder">
      <p class="fine">${real ? `Lot: <strong>${escapeHtml(site.label || "your parcel")}</strong>${site.parcel.parcelId ? ` (parcel ${escapeHtml(site.parcel.parcelId)})` : ""}.` : "No real lot yet: the sample lot is a 5 acre rectangle. Find yours to design for its sun, slope, and setbacks."}</p>
      <form class="lot-form" data-lot-form>
        <input type="text" name="lot" placeholder="Jefferson County parcel number or street address" value="${escapeAttr(improveUi.lotQuery)}" aria-label="Parcel number or address" ${improveUi.lotBusy ? "disabled" : ""}>
        <button type="submit" class="chip" ${improveUi.lotBusy ? "disabled" : ""}>${real ? "Change lot" : "Find lot"}</button>
      </form>
      ${improveUi.lotNote ? `<p class="fine">${escapeHtml(improveUi.lotNote)}</p>` : ""}
    </div>`;
  }

  function wireLotFinder(box) {
    box.querySelector("[data-lot-form]")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const value = event.currentTarget.querySelector("input[name=lot]")?.value || "";
      findLot(value);
    });
  }
  const reviewCache = new WeakMap();
  let previewShown = null;
  function reviewFor(doc) {
    const view = getViewState();
    const key = `${isFutureShown(view)}|${view.phase}`;
    const hit = reviewCache.get(doc);
    if (hit && hit.key === key) return hit.review;
    const review = reviewHouse(doc, { full: isFutureShown(view), visible: (phase) => isPhaseVisible(phase, view) });
    reviewCache.set(doc, { key, review });
    return review;
  }
  /** The house with every shown suggestion applied, or null when none are shown. */
  function previewHouse() {
    if (mode !== "build" || tool !== "improve" || !improveUi.shown.size) return null;
    const edits = reviewFor(house).edits.filter((edit) => improveUi.shown.has(edit.id) && !improveUi.dismissed.has(edit.id));
    if (!edits.length) return null;
    const key = edits.map((edit) => edit.id).join(",");
    if (previewShown && previewShown.base === house && previewShown.key === key) return previewShown.doc;
    let doc;
    try {
      doc = applyEdits(house, edits);
    } catch (error) {
      console.warn("Preview failed", error);
      return null;
    }
    previewShown = { base: house, key, doc };
    return doc;
  }
  let previewOnScreen = null;
  /** Put the preview (or the real house) on the plan and in 3D. */
  function syncReviewPreview() {
    const doc = previewHouse();
    const want = doc || house;
    if (previewOnScreen === want) return;
    const wasPreview = previewOnScreen && previewOnScreen !== house;
    previewOnScreen = want;
    if (!doc && !wasPreview) return;
    plan.setHouse(want, { silent: true });
    model.setHouse?.(want);
    plan.setOverlay(makeOverlay());
  }
  let alignOn = (() => {
    try {
      return localStorage.getItem("house-builder.alignSnap") !== "off";
    } catch {
      return true;
    }
  })();
  let shiftHeld = false;
  // Lay on (default): walls that touch stay separate pieces. Clip on: they become one.
  // Holding Option (Alt) flips it for one drag.
  let clipOn = false;
  let altHeld = false;
  let guidesOn = false;
  let selection = null;
  let picks = [];
  // Where the pointer last was over the plan or the 3D floor. Paste lands here.
  let pointerWorld = null;
  // In-app clipboard for Copy and Paste: copies of items plus the point they were copied around.
  let clipboard = null;
  let foldedFor = "";
  let gesture = null;
  let measureOpen = false;
  let measureTold = false;
  let warnings = [];
  let tutorialStep = 0;
  let longTimer = 0;
  let spaceHeld = false;
  let hoverPlace = null;
  let optionsKey = "";
  let optionsOpen = false;
  const draftSize = {};
  let deviceKind = "receptacle";
  let pumpSupply = "240";
  let fixtureKind = "kitchen-sink";
  let siteKind = "well";
  let figureKind = "person";
  let skylightModelId = "C06";
  // Templates tool: which one is picked, how many quarter turns, and where the ghost sits.
  let templateId = null;
  let templateTurns = 0;
  let templateAt = null;
  // Column tool and the Roof tool's chosen building.
  let columnSize = 0.75;
  let columnShape = "round";
  let columnRow = false;
  let columnSpacing = 8;
  let roofBuilding = null;
  // Furnish tool: the piece in hand, its turn away from walls, and where its ghost sits.
  let furnishKind = null;
  let furnishTurn = 0;
  let furnishAt = null;
  // Pictures: setting a scale (two clicks, then a length), and a trace waiting to be kept.
  let scaleMeasure = null;
  let tracePreview = null;
  let traceDoors = true;
  let pasteTimer = 0;
  let copiedAt = 0;
  // A group you clicked into: its members then select one at a time until you click outside it.
  let enteredGroup = null;
  // The Solar tool's panel state (not saved in the house file).
  const solarUi = { focusId: null, results: [], query: "", searchNote: "", searching: false, climateBusy: false, climateNote: "", climateTriedFor: "" };
  // The Brief and Warmth tools' panel state (not saved in the house file).
  const briefUi = { open: null, picking: null, adding: "" };
  const warmthUi = { busy: false, note: "", triedFor: "", room: null };
  const houseStamps = new WeakMap();
  let houseStampNext = 1;
  const houseStamp = (doc) => {
    if (!houseStamps.has(doc)) houseStamps.set(doc, houseStampNext++);
    return houseStamps.get(doc);
  };
  let siteGhosts = [];
  let hoverWorld = null;
  let advancedOn = false;
  let suggestKind = null;
  let suggestNote = "";
  let panelGhost = null;
  let suggestPreview = null;
  let lastPreview = null;
  const history = [];
  let coachKey = "";
  let guideHideTimer = 0;

  const hud = document.querySelector("#build-hud");
  const inspector = document.querySelector("#inspector");
  // "1 issue" on a card opens what's wrong and the way to fix it.
  inspector.addEventListener("click", (event) => {
    const chip = event.target.closest("[data-show-issues]");
    if (!chip) return;
    const list = inspector.querySelector(".card-issues");
    const fold = inspector.querySelector(".issues-fold");
    const cards = inspector.querySelector(".issue-card");
    let open = true;
    if (list) {
      list.hidden = !list.hidden;
      open = !list.hidden;
    } else if (fold) {
      fold.open = !fold.open;
      open = fold.open;
    }
    chip.setAttribute("aria-expanded", String(open));
    const shown = list || fold || cards;
    if (open && shown) shown.scrollIntoView({ block: "nearest", behavior: "smooth" });
  });
  const tutorial = document.querySelector("#build-tutorial");
  document.querySelector("#tool-row").innerHTML = TOOLS.map((item) => (
    `<button type="button" class="tool" data-tool="${item.id}" title="${item.tip}"><span class="tool-icon" aria-hidden="true">${item.icon}</span><span>${item.label}</span></button>`
  )).join("");

  const buildHooks = {
    down: onDown,
    move: onMove,
    up: onUp,
    hover: onHover,
    label: onLabel,
    cancel: () => {
      window.clearTimeout(longTimer);
      if (measureOpen) return;
      gesture = null;
    },
  };
  plan.setBuildHooks(buildHooks);
  model.setBuildHooks?.(buildHooks);
  model.setOnPick?.((pick, event) => {
    if (mode !== "build") return;
    const item = typeof pick === "string" ? { type: "wall", id: pick } : pickItem(pick);
    if (event?.shiftKey && tool === "select" && item) togglePick(item);
    else choose(item);
    publish();
  });

  document.querySelector("#mode-seg").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-mode]");
    if (!button) return;
    mode = button.dataset.mode;
    if (mode === "build") document.dispatchEvent(new CustomEvent("prefer-place"));
    if (mode === "build" && !getViewState().buildTutorialDone) tutorialStep = 0;
    publish();
    onChange();
  });
  document.querySelector("#tool-row").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-tool]");
    if (!button) return;
    tool = button.dataset.tool;
    if (tool !== "select") document.dispatchEvent(new CustomEvent("prefer-place"));
    if (tool === "site" || tool === "electrical" || tool === "plumbing" || tool === "scale" || tool === "skylight" || tool === "solar" || tool === "roof" || tool === "templates" || tool === "column" || tool === "furnish" || tool === "improve" || tool === "brief" || tool === "warmth" || tool === "export" || tool === "foundation") optionsOpen = true;
    publish();
    onChange();
    if (tool === "site") {
      plan.fit();
      model.frameParcel?.();
    }
  });
  hud.addEventListener("click", onHudClick);
  document.querySelector("#options-toggle").addEventListener("click", () => {
    optionsOpen = !optionsOpen;
    setOptionsOpen(optionsOpen);
  });

  /** The options panel slides open and closed. It is never redrawn just to open it. */
  function setOptionsOpen(open) {
    document.querySelector("#options-shell")?.classList.toggle("is-open", open);
    const box = document.querySelector("#tool-options");
    if (box) box.inert = !open;
    document.querySelector("#options-toggle")?.setAttribute("aria-expanded", String(open));
  }
  hud.addEventListener("change", onHudChange);
  hud.addEventListener("input", onHudInput);
  document.querySelector("#undo").addEventListener("click", undo);
  document.querySelector("#redo").addEventListener("click", redo);
  document.querySelector("#export-json").addEventListener("click", exportJson);
  document.querySelector("#import-json").addEventListener("click", () => document.querySelector("#import-file").click());
  document.querySelector("#import-file").addEventListener("change", importJson);
  document.querySelector("#reset-sample").addEventListener("click", () => {
    if (!window.confirm("Replace your edits with the sample house?")) return;
    past.length = 0;
    future.length = 0;
    fromSave = false;
    window.clearTimeout(saveTimer);
    saveTimer = 0;
    localStorage.removeItem(DOC_KEY);
    house = decorateHouse(sample);
    choose(null);
    warnings = [];
    publish();
    onDocument?.("reset");
    document.dispatchEvent(new CustomEvent("app-toast", { detail: { text: "Sample house restored" } }));
  });
  tutorial.addEventListener("click", (event) => {
    if (!event.target.closest("[data-dismiss-hint]")) return;
    const dismissed = { ...(getViewState().dismissedHints || {}), [tool]: true };
    patchViewState({ dismissedHints: dismissed, buildTutorialDone: true });
    paintTutorial();
  });
  document.addEventListener("show-finding", (event) => showFinding(event.detail));
  document.querySelector("#wall-measure")?.addEventListener("submit", (event) => {
    event.preventDefault();
    applyMeasure();
  });
  document.querySelector("#measure-cancel")?.addEventListener("click", () => cancelMeasure());
  document.querySelector("#wall-measure")?.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    cancelMeasure();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Shift") {
      shiftHeld = true;
      paintSnapButton();
    }
    if (event.key === "Alt") {
      altHeld = true;
      paintJoinButtons();
    }
    if (event.key === "Tab" && mode === "build" && !measureOpen && !typingTarget(event.target) && measureTarget()) {
      event.preventDefault();
      openMeasure();
      return;
    }
    if (typingTarget(event.target)) return;
    const meta = event.metaKey || event.ctrlKey;
    if (event.code === "Space") {
      spaceHeld = true;
      event.preventDefault();
      return;
    }
    if (meta && event.key.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
    } else if (!meta && event.shiftKey && event.key.toLowerCase() === "z") {
      event.preventDefault();
      redo();
    } else if (meta && event.key.toLowerCase() === "y") {
      event.preventDefault();
      redo();
    } else if (meta && event.key.toLowerCase() === "c" && mode === "build" && !event.shiftKey && !event.altKey) {
      if (!picks.length) return;
      // The copy event that follows marks the system clipboard as ours.
      copySelection();
      copiedAt = Date.now();
    } else if (meta && event.key.toLowerCase() === "v" && !event.shiftKey && !event.altKey) {
      // The paste event decides: a picture from another app, or our own copy.
      // Browsers that send no paste event here still get our own copy.
      window.clearTimeout(pasteTimer);
      if (mode === "build") pasteTimer = window.setTimeout(() => pasteClipboard(), 150);
    } else if (meta && event.key.toLowerCase() === "d" && mode === "build" && tool === "select" && picks.length) {
      event.preventDefault();
      duplicateBeside();
    } else if (meta && event.key.toLowerCase() === "a" && mode === "build" && tool === "select") {
      event.preventDefault();
      selectAllVisible();
    } else if (!meta && !event.altKey && event.key.toLowerCase() === "r" && mode === "build" && tool === "furnish" && furnishKind) {
      event.preventDefault();
      furnishTurn = (furnishTurn + (event.shiftKey ? 90 : 270)) % 360;
      refreshOverlay();
    } else if (!meta && !event.altKey && event.key.toLowerCase() === "r" && mode === "build" && tool === "templates" && templateId) {
      event.preventDefault();
      turnTemplate(event.shiftKey ? 1 : -1);
    } else if (!meta && !event.altKey && event.key.toLowerCase() === "r" && mode === "build" && tool === "select" && picks.length) {
      event.preventDefault();
      rotateBy(event.shiftKey ? 90 : -90);
    } else if (!meta && event.shiftKey && (event.key === "H" || event.key === "V") && mode === "build" && tool === "select" && picks.length) {
      event.preventDefault();
      flipBy(event.key === "H" ? "horizontal" : "vertical");
    } else if (!meta && event.key.startsWith("Arrow") && mode === "build" && tool === "select" && picks.length && !gesture) {
      event.preventDefault();
      const step = event.shiftKey ? 1 : 1 / 12;
      const dx = event.key === "ArrowRight" ? step : event.key === "ArrowLeft" ? -step : 0;
      const dy = event.key === "ArrowUp" ? step : event.key === "ArrowDown" ? -step : 0;
      nudgeBy(dx, dy);
    } else if (mode === "build" && tool === "select" && (event.key === "Delete" || event.key === "Backspace") && picks.length && !typingTarget(event.target)) {
      event.preventDefault();
      eraseSelection();
    } else if (event.key === "Escape") {
      if (measureOpen) {
        event.preventDefault();
        cancelMeasure();
        return;
      }
      event.preventDefault();
      cancelLive();
      if (gesture?.snapshot) {
        house = gesture.snapshot;
        plan.setHouse(house);
        model.setHouse?.(house);
      }
      gesture = null;
      hoverWorld = null;
      hoverPlace = null;
      lastPreview = null;
      if (scaleMeasure || tracePreview) {
        scaleMeasure = null;
        tracePreview = null;
        refreshOverlay();
        publish();
        return;
      }
      if (tool === "furnish" && furnishKind) {
        furnishKind = null;
        furnishAt = null;
        optionsKey = "";
        publish();
        return;
      }
      if (tool !== "select") {
        tool = "select";
        optionsOpen = false;
        announce("Select tool. Esc canceled the last tool.", false);
      } else choose(null);
      publish();
    }
  });
  document.addEventListener("keyup", (event) => {
    if (event.code === "Space") spaceHeld = false;
    if (event.key === "Shift") {
      shiftHeld = false;
      paintSnapButton();
    }
    if (event.key === "Alt") {
      altHeld = false;
      paintJoinButtons();
    }
  });
  window.addEventListener("blur", () => {
    altHeld = false;
    paintJoinButtons();
  });

  // Copy marks the system clipboard as ours, so a later paste is ours and not an older picture.
  document.addEventListener("copy", (event) => {
    if (typingTarget(event.target) || Date.now() - copiedAt > 1000) return;
    event.clipboardData?.setData("text/plain", COPY_MARK);
    event.preventDefault();
  });
  // Paste: a picture or SVG from another app (Affinity Designer) becomes a picture on the plan.
  document.addEventListener("paste", (event) => {
    if (typingTarget(event.target)) return;
    window.clearTimeout(pasteTimer);
    const data = event.clipboardData;
    const text = data?.getData("text/plain") || "";
    if (text === COPY_MARK) {
      event.preventDefault();
      if (mode === "build") pasteClipboard();
      return;
    }
    const svg = data?.getData("image/svg+xml") || (/<svg[\s>]/i.test(text) ? text : "") || (/<svg[\s>]/i.test(data?.getData("text/html") || "") ? data.getData("text/html") : "");
    const file = [...(data?.items || [])].find((item) => item.kind === "file" && item.type.startsWith("image/"))?.getAsFile();
    if (svg || file) {
      event.preventDefault();
      importPicture({ svg: svg ? svg.slice(svg.search(/<svg[\s>]/i)) : "", file: svg ? null : file, name: "Pasted picture" });
      return;
    }
    if (mode === "build" && clipboard) {
      event.preventDefault();
      pasteClipboard();
    }
  });
  // Drop a picture file on the plan.
  const planBox = document.querySelector("#plan-canvas")?.parentElement || document.body;
  planBox.addEventListener("dragover", (event) => {
    if ([...(event.dataTransfer?.items || [])].some((item) => item.kind === "file")) event.preventDefault();
  });
  planBox.addEventListener("drop", (event) => {
    const file = [...(event.dataTransfer?.files || [])].find((item) => item.type.startsWith("image/") || /\.svg$/i.test(item.name));
    if (!file) return;
    event.preventDefault();
    readPictureFile(file);
  });
  document.querySelector("#add-picture")?.addEventListener("click", () => {
    document.querySelector("#file-menu").open = false;
    document.querySelector("#picture-file").click();
  });
  document.querySelector("#picture-file")?.addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) readPictureFile(file);
  });

  function readPictureFile(file) {
    if (file.type === "image/svg+xml" || /\.svg$/i.test(file.name)) {
      file.text().then((svg) => importPicture({ svg, name: file.name }));
      return;
    }
    importPicture({ file, name: file.name });
  }

  function loadImage(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("That picture could not be read."));
      img.src = url;
    });
  }

  /**
   * Store a picture in the plan: shrunk to at most 1600 px across (so the
   * plan stays small enough to save), kept as PNG unless that is large.
   * An SVG also keeps its straight lines for an exact trace.
   */
  async function importPicture({ svg = "", file = null, name = "Picture" }) {
    try {
      let img;
      let lines = null;
      let url = "";
      const MAX = 1600;
      if (svg) {
        const parsed = svgSegments(svg);
        if (!parsed.box) throw new Error("That SVG has nothing to draw.");
        const k = MAX / Math.max(parsed.box.w, parsed.box.h);
        url = URL.createObjectURL(new Blob([sizedSvg(svg, parsed.box.w * k, parsed.box.h * k)], { type: "image/svg+xml" }));
        img = await loadImage(url);
        lines = parsed.segments.map((seg) => [seg.a.u, seg.a.v, seg.b.u, seg.b.v].map((n) => Math.round(n * 1e5) / 1e5));
      } else {
        url = URL.createObjectURL(file);
        img = await loadImage(url);
      }
      const natW = img.naturalWidth || img.width;
      const natH = img.naturalHeight || img.height;
      if (!natW || !natH) throw new Error("That picture has no size.");
      const k = Math.min(1, MAX / Math.max(natW, natH));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(natW * k));
      canvas.height = Math.max(1, Math.round(natH * k));
      const g = canvas.getContext("2d");
      g.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      let src = canvas.toDataURL("image/png");
      if (src.length > 1500000) {
        // A photo: JPEG on white is far smaller than PNG.
        const flat = document.createElement("canvas");
        flat.width = canvas.width;
        flat.height = canvas.height;
        const fg = flat.getContext("2d");
        fg.fillStyle = "#ffffff";
        fg.fillRect(0, 0, flat.width, flat.height);
        fg.drawImage(canvas, 0, 0);
        src = flat.toDataURL("image/jpeg", 0.82);
      }
      const camera = plan.getCamera();
      const planCanvas = document.querySelector("#plan-canvas");
      const viewFeet = (planCanvas?.clientWidth || 800) / (camera?.pxPerFt || 8);
      const at = pointerWorld || { x: camera?.cx || 0, y: camera?.cy || 0 };
      const width = Math.round(Math.max(10, Math.min(120, viewFeet * 0.5)));
      const picture = makeImage({ src, pxWidth: canvas.width, pxHeight: canvas.height, name, lines }, at, width);
      const next = cloneHouse(house);
      next.images = [...(next.images || []), picture];
      mode = "build";
      tool = "select";
      optionsOpen = false;
      setOptionsOpen(false);
      commit(next, house, "adding a picture");
      choose({ type: "image", id: picture.id });
      announce(lines?.length
        ? `Added the drawing with ${lines.length} lines. Set its scale on its card, then Turn into walls.`
        : "Added the picture. Set its scale on its card. A clean line drawing can then turn into walls.");
      publish();
      onChange();
    } catch (error) {
      announce(error.message || "That picture could not be added.", false);
    }
  }

  /** Lines of a picture: an SVG's own lines, or strokes found in its pixels. */
  async function pictureSegments(picture) {
    if (picture.lines?.length) {
      return picture.lines.map(([u1, v1, u2, v2]) => ({ a: { u: u1, v: v1 }, b: { u: u2, v: v2 }, thick: 0 }));
    }
    const img = await loadImage(picture.src);
    const canvas = document.createElement("canvas");
    canvas.width = picture.pxWidth || img.naturalWidth;
    canvas.height = picture.pxHeight || img.naturalHeight;
    const g = canvas.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    return rasterSegments(g.getImageData(0, 0, canvas.width, canvas.height), { pxPerFt: imagePxPerFt(picture) });
  }

  async function startTrace(picture) {
    announce("Tracing…", false);
    try {
      const segments = await pictureSegments(picture);
      const traced = planFromSegments(segmentsToFeet(picture, segments), { doors: traceDoors });
      if (!traced.walls.length) {
        tracePreview = null;
        announce("No walls found. A clean line drawing with straight walls works best; set the scale first so wall sizes make sense.", false);
      } else {
        tracePreview = { imageId: picture.id, plan: traced };
        announce(`Found ${traced.walls.length} wall${traced.walls.length === 1 ? "" : "s"}${traceDoors ? ` and ${traced.openings.length} door${traced.openings.length === 1 ? "" : "s"} or opening${traced.openings.length === 1 ? "" : "s"}` : ""}. Keep them on the picture's card.`, false);
      }
    } catch (error) {
      tracePreview = null;
      announce(error.message || "That picture could not be traced.", false);
    }
    refreshOverlay();
    publish();
  }

  function keepTrace() {
    if (!tracePreview) return;
    const result = addTracedPlan(house, tracePreview.plan);
    const picture = (house.images || []).find((entry) => entry.id === tracePreview.imageId);
    makeGroup(result.house, result.picks, `Traced ${picture?.name || "drawing"}`, nextId("group"));
    tracePreview = null;
    holdCamera();
    commit(result.house, house, "turning a picture into walls");
    applyPicks(result.picks);
    const c = result.counts;
    const many = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
    announce(`Added ${many(c.walls, "wall")}, ${many(c.doors, "door")}${c.openings ? `, ${many(c.openings, "wide opening")}` : ""}, and ${many(c.rooms, "room")}. They are selected: drag, turn, or click any part to change it.`);
    publish();
  }

  function paintImageInspector() {
    const item = (house.images || []).find((entry) => entry.id === selection.id);
    if (!item) {
      inspector.hidden = true;
      inspector.innerHTML = "";
      return;
    }
    const measuring = scaleMeasure?.imageId === item.id;
    const ready = measuring && scaleMeasure.a && scaleMeasure.b;
    const previewing = tracePreview?.imageId === item.id;
    const opacity = Number.isFinite(item.opacity) ? item.opacity : 0.6;
    inspector.innerHTML = `
      ${gameHead(item.name || "Picture", [])}
      <p>${escapeHtml(plainFeet(item.width))} × ${escapeHtml(plainFeet(item.height))} on the plan${item.lines?.length ? `, ${item.lines.length} vector lines` : ""}. Drag it to move it; the Arrange bar turns it.</p>
      <div class="measure-tiles op-tiles"><label class="measure-tile"><input id="img-width" value="${escapeAttr(plainFeet(item.width))}" autocomplete="off" inputmode="decimal" /><span>Width</span></label></div>
      <p class="opt-label">See-through</p>
      <div class="swatch-row">${[[1, "Solid"], [0.6, "60%"], [0.3, "30%"]].map(([value, label]) => `<button type="button" class="chip" data-img-opacity="${value}" aria-pressed="${Math.abs(opacity - value) < 0.01}">${label}</button>`).join("")}</div>
      <section class="card-section">
        <p class="opt-label">Scale</p>
        ${ready
          ? `<p class="fine">How long is the line you drew?</p><div class="measure-tiles op-tiles"><label class="measure-tile"><input id="img-scale-len" autocomplete="off" inputmode="decimal" placeholder="12 ft" /><span>Real length</span></label></div><div class="swatch-row"><button type="button" class="chip" id="img-scale-apply">Apply</button><button type="button" class="chip" id="img-scale-cancel">Cancel</button></div>`
          : measuring
            ? `<p class="fine">Click the two ends of something on the picture whose real length you know (a wall, a scale bar).</p><button type="button" class="chip" id="img-scale-cancel">Cancel</button>`
            : `<button type="button" class="chip" id="img-scale">Set the scale</button>${item.scaled ? "" : `<p class="fine">Not set yet: walls traced now may be the wrong size.</p>`}`}
      </section>
      <section class="card-section">
        <p class="opt-label">Turn into walls</p>
        <div class="seg"><button type="button" data-trace-doors="0" aria-pressed="${!traceDoors}">Walls only</button><button type="button" data-trace-doors="1" aria-pressed="${traceDoors}">Walls and doors</button></div>
        ${previewing
          ? `<p class="fine">${tracePreview.plan.walls.length} walls${traceDoors ? `, ${tracePreview.plan.openings.length} doors or openings` : ""}, shown in blue.</p><div class="swatch-row"><button type="button" class="chip" id="trace-keep">Keep them</button><button type="button" class="chip" id="trace-cancel">Cancel</button></div>`
          : `<button type="button" class="chip" id="trace-go">Trace the drawing</button>`}
        <p class="fine">${item.lines?.length ? "Uses the drawing's own lines, at any angle." : "Finds straight lines running across and down the picture. For walls at an angle, copy from Affinity with Settings → General → Copy items as SVG turned on."} Gaps 1 ft 10 in to 8 ft wide become doors (wider than 4 ft, an open doorway).</p>
      </section>
      ${quietDelete("Delete picture")}
    `;
    const save = (fn, note) => {
      const next = cloneHouse(house);
      const target = (next.images || []).find((entry) => entry.id === item.id);
      if (!target) return;
      fn(target);
      commit(next, house, note);
      publish();
    };
    const widthInput = inspector.querySelector("#img-width");
    widthInput?.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        widthInput.blur();
      }
    });
    widthInput?.addEventListener("change", () => {
      const value = parseLength(widthInput.value);
      if (!(value > 0)) return publish();
      save((target) => {
        target.height = target.height * (value / target.width);
        target.width = value;
        target.scaled = true;
      }, "sizing a picture");
    });
    inspector.querySelectorAll("[data-img-opacity]").forEach((button) => {
      button.addEventListener("click", () => save((target) => { target.opacity = Number(button.dataset.imgOpacity); }, "changing how see-through a picture is"));
    });
    inspector.querySelector("#img-scale")?.addEventListener("click", () => {
      scaleMeasure = { imageId: item.id, a: null, b: null };
      tracePreview = null;
      announce("Click the two ends of something whose real length you know.", false);
      publish();
    });
    inspector.querySelector("#img-scale-cancel")?.addEventListener("click", () => {
      scaleMeasure = null;
      refreshOverlay();
      publish();
    });
    const lenInput = inspector.querySelector("#img-scale-len");
    const applyScale = () => {
      const feet = parseLength(lenInput?.value || "");
      if (!(feet > 0)) {
        announce("Type a length, like 12 ft or 12' 6\".", false);
        return;
      }
      const { a, b } = scaleMeasure;
      scaleMeasure = null;
      save((target) => {
        Object.assign(target, rescaleImage(target, a, b, feet));
        target.scaled = true;
      }, "setting a picture's scale");
      refreshOverlay();
      announce(`Scaled the picture: that line is now ${plainFeet(feet)}.`);
    };
    lenInput?.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        applyScale();
      }
    });
    if (lenInput) window.setTimeout(() => lenInput.focus(), 0);
    inspector.querySelector("#img-scale-apply")?.addEventListener("click", applyScale);
    inspector.querySelectorAll("[data-trace-doors]").forEach((button) => {
      button.addEventListener("click", () => {
        traceDoors = button.dataset.traceDoors === "1";
        if (tracePreview?.imageId === item.id) startTrace(item);
        else publish();
      });
    });
    inspector.querySelector("#trace-go")?.addEventListener("click", () => startTrace(item));
    inspector.querySelector("#trace-keep")?.addEventListener("click", keepTrace);
    inspector.querySelector("#trace-cancel")?.addEventListener("click", () => {
      tracePreview = null;
      refreshOverlay();
      publish();
    });
    inspector.querySelector("#edit-delete").addEventListener("click", eraseSelection);
  }

  refreshWarnings();
  pushViews();
  if (startRepairs) window.setTimeout(() => announce(repairText(startRepairs), false), 0);

  /** Room card: Room or Greenhouse, and for a greenhouse its heat and roof angle. */
  function roomTypeHtml(room) {
    const glass = !!room.greenhouse;
    const kinds = `<div class="swatch-row">
      <button type="button" class="chip" data-card-room-kind="room" aria-pressed="${!glass}">Room</button>
      <button type="button" class="chip" data-card-room-kind="greenhouse" aria-pressed="${glass}">🌱 Greenhouse</button>
    </div>`;
    if (!glass) return `<section class="card-section"><p class="opt-label">Type</p>${kinds}</section>`;
    const roof = greenhouseRoof(house, room);
    const warm = areaKind(room) === "heated";
    const tilt = roof?.tilt;
    const rule = GREENHOUSE_TILTS.find((item) => item.id === (tilt?.rule || "winter"));
    const source = GREENHOUSE_SOURCES[rule?.source];
    return `<section class="card-section">
      <p class="opt-label">Type</p>${kinds}
      <div class="swatch-row">
        <button type="button" class="chip" data-card-warm="false" aria-pressed="${!warm}">Unheated sunspace</button>
        <button type="button" class="chip" data-card-warm="true" aria-pressed="${warm}">Heated</button>
      </div>
      <p class="opt-label">Glass roof angle</p>
      <div class="swatch-row">${GREENHOUSE_TILTS.map((item) => `<button type="button" class="chip" data-card-tilt="${item.id}" aria-pressed="${item.id === tilt?.rule}" title="${escapeAttr(item.title)}">${item.label}</button>`).join("")}</div>
      ${roof ? `<p class="fine">${Math.round(tilt.degrees)}° from level at ${escapeHtml(tilt.placeName)} (${tilt.lat.toFixed(1)}° N), low side south. ${plainFeet(roof.eave)} at the south wall, ${plainFeet(roof.peak)} at the north side. ${escapeHtml(rule?.title || "")}. Source: <a href="${escapeAttr(source?.url || "")}" target="_blank" rel="noopener">${escapeHtml(source?.name || "")}</a></p>` : ""}
    </section>`;
  }

  function repairText(count) {
    return `This plan had ${count === 1 ? "a field" : `${count} fields`} the app doesn't use, such as one an earlier bug wrote onto new windows. ${count === 1 ? "It was" : "They were"} dropped so the plan opens; nothing you drew changed.`;
  }

  function readSaved() {
    try {
      const raw = localStorage.getItem(DOC_KEY);
      if (!raw) return { doc: decorateHouse(sample), fromSave: false };
      const decorated = decorateHouse(JSON.parse(raw));
      if (!validate(decorated)) {
        keepUnreadable(raw);
        return { doc: decorateHouse(sample), fromSave: false };
      }
      return { doc: decorated, fromSave: true };
    } catch {
      keepUnreadable(localStorage.getItem(DOC_KEY));
      return { doc: decorateHouse(sample), fromSave: false };
    }
  }

  /** A saved plan that won't open is copied aside first, so a later save can't write over it. */
  function keepUnreadable(raw) {
    if (!raw) return;
    try {
      localStorage.setItem(`${DOC_KEY}.unreadable`, raw);
    } catch {
      // The browser store is full; the original stays under DOC_KEY until the next save.
    }
  }

  function outwardForWall(start, end) {
    let cx = (house.footprint?.width || 0) / 2;
    let cy = (house.footprint?.depth || 0) / 2;
    if (house.walls.length) {
      let sx = 0;
      let sy = 0;
      for (const wall of house.walls) {
        sx += (wall.start.x + wall.end.x) / 2;
        sy += (wall.start.y + wall.end.y) / 2;
      }
      cx = sx / house.walls.length;
      cy = sy / house.walls.length;
    }
    return {
      x: (start.x + end.x) / 2 - cx,
      y: (start.y + end.y) / 2 - cy,
    };
  }

  function activeRatio() {
    const id = house.proportion?.ratioId || "golden";
    if (id === "custom") {
      const custom = (house.customRatios || [])[0];
      return custom || { id: "custom", name: "Custom", symbol: "custom", value: custom?.value || 1.5 };
    }
    return findRatio(id, house.customRatios) || findRatio("golden");
  }

  function shapeChoice(list, id) {
    const item = list.find((entry) => entry.id === id);
    if (!item || item.id === "free") return null;
    const value = item.value || ratioValue(findRatio(item.id, house.customRatios || []));
    return value > 0 ? { ...item, value } : null;
  }

  /** Room tool with a shape picked: the far corner keeps that width : depth, inside the walls. */
  function shapeRoom(start, end) {
    const shape = shapeChoice(ROOM_SHAPES, roomShape);
    if (!shape || !end) return end;
    const thickness = (outward) => {
      const id = roomKind === "greenhouse" ? GREENHOUSE_ASSEMBLY : suggestAssemblyId(start, end, assemblyExplicit ? assemblyId : DEFAULT_EXTERIOR_ID, assemblyExplicit, outward);
      return Number(assemblyById[id]?.thickness) || 0;
    };
    const corner = shapedRoomCorner(start, end, shape.value, thickness);
    const long = Math.max(corner.insideWidth, corner.insideDepth);
    const short = Math.min(corner.insideWidth, corner.insideDepth);
    return {
      x: corner.x,
      y: corner.y,
      snapped: "shape",
      label: `${shape.label} · ${formatFeetFine(long).construction} × ${formatFeetFine(short).construction} inside`,
    };
  }

  /** The wall that already ends where a new wall starts. The newest one wins. */
  function wallEndingAt(point) {
    const walls = house.walls || [];
    for (let i = walls.length - 1; i >= 0; i -= 1) {
      const wall = walls[i];
      if (Math.hypot(wall.start.x - point.x, wall.start.y - point.y) < 0.05) return wall;
      if (Math.hypot(wall.end.x - point.x, wall.end.y - point.y) < 0.05) return wall;
    }
    return null;
  }

  /** Wall tool with a ratio picked: the new wall is that wall × or ÷ the ratio. */
  function ratioWall(start, end, event) {
    const ratio = shapeChoice(WALL_RATIOS, wallRatio);
    if (!ratio || !end) return end;
    const ref = wallEndingAt(start);
    if (!ref) return { ...end, label: "Start on a wall end to match it", ratioLabel: true };
    const refLength = wallLength(ref);
    let direction = null;
    if (snapping(event)) {
      const squared = snapAngleNear(start, end, 0);
      if (squared) {
        const len = Math.hypot(squared.x - start.x, squared.y - start.y) || 1;
        direction = { x: (squared.x - start.x) / len, y: (squared.y - start.y) / len };
      }
    }
    const next = ratioWallEnd(start, end, refLength, ratio.value, direction);
    const refText = formatFeetFine(refLength).construction;
    const lenText = formatFeetFine(next.length).construction;
    const label = next.relation === "same"
      ? `Same as ${refText}`
      : next.relation === "times"
        ? `${ratio.label} × ${refText} = ${lenText}`
        : `${refText} ÷ ${ratio.label} = ${lenText}`;
    return { x: next.x, y: next.y, length: next.length, snapped: "ratio", label, ratioLabel: true };
  }

  function catalogItem() {
    let base = openingItems.find((item) => item.id === catalogId) || openingItems[0];
    if ((tool === "door" || tool === "window") && base.type !== tool) {
      base = openingItems.find((item) => item.type === tool) || base;
      catalogId = base.id;
    }
    const sized = draftSize[base.type] || {};
    return { ...base, ...sized, type: base.type };
  }

  function visibleWall(wall) {
    const view = getViewState();
    if (wall.phase === "future" && !isFutureShown(view)) return false;
    const layer = wall.assembly === "framed" ? "framing" : "infill";
    return view.layers[layer] !== false;
  }

  /** Things on the plan a dragged corner can line up with: only what's shown. */
  function alignVisible(pick) {
    const view = getViewState();
    if (pick.type === "wall") {
      const wall = (house.walls || []).find((item) => item.id === pick.id);
      return !!wall && visibleWall(wall);
    }
    if (pick.type === "room") {
      const room = (house.rooms || []).find((item) => item.id === pick.id);
      return !!room && (room.phase !== "future" || isFutureShown(view));
    }
    if (pick.type === "image") return view.layers.images !== false;
    return true;
  }

  /** About 8 screen pixels, in feet. Ctrl or Cmd held: no alignment snapping for that move. */
  function alignTolerance(event) {
    if (!alignOn || event?.ctrlKey || event?.metaKey) return 0;
    const scale = plan.getCamera()?.pxPerFt || 8;
    return 8 / scale;
  }

  function magnetRadius() {
    const camera = plan.getCamera();
    return Math.max(0.55, 16 / (camera.pxPerFt || 8));
  }

  function snapping(event) {
    return snapOn || !!(event && event.shiftKey);
  }

  function magnetFeet() {
    const scale = plan.getCamera()?.pxPerFt || 8;
    return Math.min(1.25, 12 / scale);
  }

  /**
   * Where a wall end goes. `constrain`: Shift is held while drawing or
   * dragging a wall end, so it stays on the nearest 0/45/90° line from
   * `origin` (Affinity-style), and the length is free unless Snap is on.
   */
  function aim(world, event, origin, walls, constrain = false) {
    const locked = constrain && !!event?.shiftKey && !!origin;
    return placePoint(world, {
      snap: locked ? snapOn : snapping(event),
      grid,
      walls: walls || [],
      origin: origin || null,
      magnetFeet: snapping(event) ? magnetFeet() : 0,
      endMagnetFeet: endMagnetFeet(),
      constrain: locked,
    });
  }

  /** About 10 screen pixels: close enough that a wall end clicks onto another wall end. */
  function endMagnetFeet() {
    const scale = plan.getCamera()?.pxPerFt || 8;
    return Math.min(1.25, 10 / scale);
  }

  function movedEnough(from, to) {
    const scale = plan.getCamera()?.pxPerFt || 8;
    return Math.hypot(to.x - from.x, to.y - from.y) * scale >= 3;
  }

  function snapInches() {
    const inches = Math.round(grid * 12);
    return inches === 1 ? "1 inch" : `${inches} inches`;
  }

  function hitTest(world) {
    const edgePicture = hitImageEdge(world);
    if (edgePicture) return edgePicture;
    const reach = magnetRadius();
    // An end handle is grabbed only on the drawn dot (about 11 screen pixels),
    // so the rest of a short wall still drags the whole wall.
    const handle = 11 / (plan.getCamera()?.pxPerFt || 8);
    if (selection?.type === "wall") {
      const wall = house.walls.find((item) => item.id === selection.id);
      if (wall) {
        if (Math.hypot(world.x - wall.start.x, world.y - wall.start.y) <= handle) {
          return { type: "endpoint", wallId: wall.id, point: { ...wall.start } };
        }
        if (Math.hypot(world.x - wall.end.x, world.y - wall.end.y) <= handle) {
          return { type: "endpoint", wallId: wall.id, point: { ...wall.end } };
        }
      }
    }
    // Only what you can see can be clicked: a hidden layer's pieces are skipped,
    // unless you are using that layer's own tool.
    const layers = getViewState().layers || {};
    const electricalHit = layers.electrical !== false || tool === "electrical" ? hitElectrical(house, world, Math.max(1.1, reach)) : null;
    const plumbingHit = layers.plumbing !== false || tool === "plumbing" ? hitPlumbing(house, world, Math.max(1.1, reach)) : null;
    const siteLimit = tool === "site" || tool === "select" ? Math.max(8, 22 / (plan.getCamera().pxPerFt || 8)) : 1.6;
    const siteHit = layers.site !== false || tool === "site" ? hitSite(house, world, siteLimit) : null;
    if (tool === "site" && siteHit) return siteHit;
    if (tool === "plumbing" && plumbingHit) return plumbingHit;
    if (tool === "electrical" && electricalHit) return electricalHit;
    if (plumbingHit && electricalHit) {
      return (plumbingHit.distance ?? 0) <= (electricalHit.distance ?? 0) ? plumbingHit : electricalHit;
    }
    if (siteHit && (tool === "select" || tool === "site")) return siteHit;
    if (plumbingHit) return plumbingHit;
    if (electricalHit) return electricalHit;
    if (tool === "select" || tool === "erase") {
      const piece = hitPiece(world);
      if (piece) return piece;
    }
    let bestWall = null;
    for (const wall of house.walls) {
      if (!visibleWall(wall)) continue;
      const hit = projectOntoWall(world, wall);
      if (!hit) continue;
      const limit = wall.thickness / 2 + 0.35;
      if (hit.distance > limit) continue;
      if (!bestWall || hit.distance < bestWall.hit.distance) bestWall = { wall, hit };
    }
    if (bestWall) {
      const opening = house.openings.find((item) => (
        item.wallId === bestWall.wall.id
        && bestWall.hit.offset >= item.offset - 0.2
        && bestWall.hit.offset <= item.offset + item.width + 0.2
      ));
      if (opening) return { type: "opening", id: opening.id, wallId: bestWall.wall.id };
      return { type: "wall", id: bestWall.wall.id };
    }
    const room = hitRoom(world);
    if (room) return room;
    const picture = hitImage(world);
    if (picture) return picture;
    return null;
  }

  /** Its outline is a handle: a click right on a picture's edge picks it, even over rooms. */
  function hitImageEdge(world) {
    if (getViewState().layers?.images === false) return null;
    const tol = 6 / (plan.getCamera()?.pxPerFt || 8);
    const list = house.images || [];
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const corners = imageCorners(list[i]);
      const near = corners.some((a, k) => {
        const b = corners[(k + 1) % 4];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const t = Math.max(0, Math.min(1, ((world.x - a.x) * dx + (world.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(world.x - (a.x + dx * t), world.y - (a.y + dy * t)) <= tol;
      });
      if (near) return { type: "image", id: list[i].id };
    }
    return null;
  }

  /** A picture is hit last, so walls, rooms, and pieces drawn over it still win. */
  function hitImage(world) {
    if (getViewState().layers?.images === false) return null;
    const list = house.images || [];
    for (let i = list.length - 1; i >= 0; i -= 1) {
      if (pointOnImage(list[i], world)) return { type: "image", id: list[i].id };
    }
    return null;
  }

  function hitPiece(world) {
    let best = null;
    const consider = (type, id, area) => {
      if (!best || area < best.area) best = { type, id, area };
    };
    for (const item of house.furniture || []) {
      const footprint = furnitureFootprint(item);
      if (!inside(world, footprint)) continue;
      consider("furniture", item.id, Math.abs(polygonArea(footprint)) || 1);
    }
    for (const skylight of house.skylights || []) {
      if (!phaseOk(skylight)) continue;
      const footprint = skylightFootprint(skylight, house, isFutureShown(getViewState()));
      if (!inside(world, footprint)) continue;
      // Skylights sit over furniture on the plan, so they win ties.
      consider("skylight", skylight.id, (Math.abs(polygonArea(footprint)) || 1) * 0.5);
    }
    for (const column of house.columns || []) {
      if (!phaseOk(column)) continue;
      const radius = Math.max(0.9, (Number(column.size) || 0.75) / 2 + 0.3);
      if (Math.hypot(world.x - column.x, world.y - column.y) > radius) continue;
      // Posts are small and sit on room edges, so they win over what is around them.
      consider("column", column.id, 0.01);
    }
    for (const feature of house.siteFeatures || []) {
      const radius = Math.max(1.5, (feature.size || 6) / 2);
      if (Math.hypot(world.x - feature.x, world.y - feature.y) > radius) continue;
      consider("siteFeature", feature.id, Math.PI * radius * radius);
    }
    for (const label of house.planLabels || []) {
      const radius = Math.max(1.4, Math.min(8, String(label.text || "").length * 0.45));
      if (Math.hypot(world.x - label.x, world.y - label.y) > radius) continue;
      consider("planLabel", label.id, radius * radius);
    }
    if (!best) return null;
    return { type: best.type, id: best.id };
  }

  function hitRoom(world) {
    const hits = [];
    for (const room of house.rooms) {
      if (room.phase === "future" && !isFutureShown(getViewState())) continue;
      if (inside(world, room.polygon || [])) hits.push(room);
    }
    if (!hits.length) return null;
    const overlay = new Set(["study", "site", "covered"]);
    const real = hits.filter((room) => !overlay.has(areaKind(room)));
    const pool = real.length ? real : hits;
    const heated = pool.filter((room) => areaKind(room) === "heated");
    const choose = (heated.length ? heated : pool)
      .slice()
      .sort((a, b) => polygonArea(a.polygon || []) - polygonArea(b.polygon || []));
    return { type: "room", id: choose[0].id };
  }

  function pointFor(activeTool, world, extra) {
    if (activeTool === "site" || activeTool === "room" || activeTool === "wall" || activeTool === "scale" || activeTool === "skylight" || activeTool === "templates" || activeTool === "column" || activeTool === "furnish") return world || extra?.surface || null;
    return extra?.surface || world || null;
  }

  function draggedEndName(current) {
    const wall = (current?.snapshot || house).walls.find((item) => item.id === current?.hit?.wallId);
    if (!wall) return "end";
    const startDist = Math.hypot(wall.start.x - current.hit.point.x, wall.start.y - current.hit.point.y);
    return startDist < 0.2 ? "start" : "end";
  }

  function measureTarget() {
    if (mode !== "build") return null;
    if (gesture?.kind === "marquee") return null;
    if (gesture?.kind === "wall" && gesture.start) return { kind: "draft", start: { ...gesture.start } };
    if (gesture?.kind === "endpoint" && gesture.hit) {
      return {
        kind: "wall",
        id: gesture.hit.wallId,
        endName: draggedEndName(gesture),
        baseline: gesture.snapshot,
      };
    }
    if (gesture?.kind === "select" && gesture.hit?.type === "wall") {
      const wall = (gesture.snapshot || house).walls.find((item) => item.id === gesture.hit.id);
      if (!wall) return null;
      return {
        kind: "wall",
        id: wall.id,
        endName: freeEndName(wall, gesture.snapshot || house),
        baseline: gesture.snapshot,
      };
    }
    if (gesture) return null;
    if (selection?.type === "wall" && picks.length === 1) {
      const wall = house.walls.find((item) => item.id === selection.id);
      if (!wall) return null;
      return { kind: "wall", id: wall.id, endName: freeEndName(wall, house), baseline: null };
    }
    return null;
  }

  function fromWallMeasure(wall, was) {
    const info = describeWall(wall.start, wall.end, house, wall.id);
    info.at = { x: (wall.start.x + wall.end.x) / 2, y: (wall.start.y + wall.end.y) / 2 };
    if (was != null) info.text = `${info.text} · was ${plainFeet(was)}`;
    return info;
  }

  function wallMeasure() {
    if (mode !== "build") return null;
    if (gesture?.kind === "wall" && gesture.end) {
      const info = describeWall(gesture.start, gesture.end, house, null);
      info.at = {
        x: (gesture.start.x + gesture.end.x) / 2,
        y: (gesture.start.y + gesture.end.y) / 2,
      };
      return info;
    }
    if (gesture?.kind === "endpoint" && gesture.hit) {
      const source = gesture.moved ? house : (gesture.snapshot || house);
      const wall = source.walls.find((item) => item.id === gesture.hit.wallId);
      return wall ? fromWallMeasure(wall, null) : null;
    }
    if (gesture?.kind === "select" && gesture.hit?.type === "wall") {
      const wall = house.walls.find((item) => item.id === gesture.hit.id);
      return wall ? fromWallMeasure(wall, gesture.moved ? gesture.wasLength : null) : null;
    }
    if (gesture) return null;
    if (selection?.type === "wall" && picks.length === 1) {
      const wall = house.walls.find((item) => item.id === selection.id);
      return wall ? fromWallMeasure(wall, null) : null;
    }
    return null;
  }

  function hideMeasure() {
    const form = document.querySelector("#wall-measure");
    if (form) form.hidden = true;
    measureOpen = false;
  }

  function placeMeasureForm() {
    const form = document.querySelector("#wall-measure");
    if (!form || form.hidden) return;
    const box = plan.measureLabelBox?.();
    const planCanvas = document.querySelector("#plan-canvas");
    const modelCanvas = document.querySelector("#model-canvas");
    const view = getViewState().view;
    const planVisible = planCanvas && planCanvas.clientWidth > 20 && view !== "model";
    const anchor = (view === "model" ? modelCanvas : planCanvas)?.getBoundingClientRect();
    const boxOnScreen = planVisible && box && box.width > 0
      && box.left < window.innerWidth - 8
      && box.top < window.innerHeight - 8
      && box.left + box.width > 8
      && box.top + box.height > 8;
    const left = boxOnScreen ? box.left + box.width + 8 : (anchor?.left || 16) + 16;
    const top = boxOnScreen ? box.top : (anchor?.top || 16) + 16;
    form.style.left = `${Math.max(8, Math.min(left, window.innerWidth - 296))}px`;
    form.style.top = `${Math.max(8, Math.min(top, window.innerHeight - 220))}px`;
  }

  function openMeasure() {
    const target = measureTarget();
    const info = wallMeasure();
    const form = document.querySelector("#wall-measure");
    if (!target || !info || !form) return false;
    form.querySelector("#measure-length").value = plainFeet(info.length);
    form.querySelector("#measure-angle").value = formatHeading(info.angle).replace("°", "");
    form.querySelector("#measure-join").textContent = info.joinAngle == null
      ? "0° points east. The angle turns counterclockwise."
      : `${formatDegrees(info.joinAngle)} from the wall it meets. 0° points east. The angle turns counterclockwise.`;
    form.hidden = false;
    measureOpen = true;
    placeMeasureForm();
    requestAnimationFrame(() => placeMeasureForm());
    const lengthInput = form.querySelector("#measure-length");
    lengthInput.focus();
    lengthInput.select();
    if (!measureTold) {
      measureTold = true;
      announce("Type the length and the angle, then press Enter. 0° points east, and the angle turns counterclockwise. Esc cancels.", false);
    }
    return true;
  }

  function onLabel() {
    if (mode !== "build") return false;
    if (measureOpen) {
      document.querySelector("#measure-length")?.focus();
      return true;
    }
    return openMeasure();
  }

  function cancelMeasure() {
    hideMeasure();
    cancelLive();
    if (gesture?.snapshot) {
      house = gesture.snapshot;
      plan.setHouse(house);
      model.setHouse?.(house);
    }
    gesture = null;
    publish();
  }

  function finishWall(current) {
    const chosen = suggestAssemblyId(current.start, current.end, assemblyId, assemblyExplicit, outwardForWall(current.start, current.end));
    const before = house;
    const laid = addWall(before, current.start, current.end, chosen, "phase1", { clip: false });
    const added = addWall(before, current.start, current.end, chosen, "phase1", { clip: true });
    if (added.house !== before && laid.house !== before) {
      const contact = contactAt(laid.house, [{ wall: laid.createdId, end: "start" }, { wall: laid.createdId, end: "end" }], [laid.createdId]);
      const useClip = current.clip !== false && contact;
      const pick = useClip ? added : laid;
      if (pick.createdId) choose({ type: "wall", id: pick.createdId });
      commitJoinChoice({
        before,
        lay: syncRooms(laid.house),
        clip: syncRooms(added.house),
        contact,
        clipped: useClip,
        what: "Drew a wall",
      });
    } else {
      warnings = added.warnings;
      announce(added.warnings?.[0]?.message || "That wall wasn't drawn.", false);
      publish();
    }
  }

  function commitWallMeasure(length, angle, target) {
    if (!target || length == null || !(length > 0) || angle == null || Number.isNaN(angle)) {
      announce("Type a length, such as 12 ft 4 in, and an angle, such as 37.", false);
      return false;
    }
    if (length < 0.45) {
      announce("That wall is too short to keep.", false);
      return false;
    }
    if (target.kind === "draft") {
      const end = pointAt(target.start, length, angle);
      const current = gesture;
      hideMeasure();
      gesture = null;
      cancelLive();
      if (!current) return false;
      current.end = { ...(current.end || {}), x: end.x, y: end.y, length };
      current.moved = true;
      finishWall(current);
      return true;
    }
    flushLive();
    const source = target.baseline && gesture?.moved ? house : (target.baseline || house);
    const baseline = target.baseline;
    const next = setWallMeasure(source, target.id, length, angle, target.endName);
    hideMeasure();
    gesture = null;
    cancelLive();
    const changed = commit(syncRooms(next), baseline, "setting the length and angle");
    if (changed) announce("Set the length and angle.");
    else announce("That length and angle are already set.", false);
    publish();
    return changed;
  }

  function applyMeasure() {
    const form = document.querySelector("#wall-measure");
    if (!form) return;
    commitWallMeasure(
      parseLength(form.querySelector("#measure-length").value),
      parseAngle(form.querySelector("#measure-angle").value),
      measureTarget(),
    );
  }

  function onDown(event, world, extra) {
    notePointer(world, extra);
    if (measureOpen) cancelMeasure();
    world = pointFor(tool, world, extra);
    if (!world || mode !== "build" || spaceHeld || event.button === 1 || event.button === 2) return false;
    window.clearTimeout(longTimer);
    if (scaleMeasure) {
      if (!scaleMeasure.a || scaleMeasure.b) scaleMeasure = { imageId: scaleMeasure.imageId, a: { ...world }, b: null };
      else {
        scaleMeasure.b = { ...world };
        announce("Now type how long that line really is on the picture's card.", false);
      }
      choose({ type: "image", id: scaleMeasure.imageId });
      refreshOverlay();
      publish();
      return true;
    }
    const armPan = () => {
      window.clearTimeout(longTimer);
      longTimer = window.setTimeout(() => {
        if (gesture?.moved) return;
        gesture = null;
        plan.beginPan(event);
      }, 480);
    };
    const corner = tool === "select" && world ? scaleHandleAt(world) : null;
    if (corner) {
      gesture = {
        kind: "scale",
        snapshot: cloneHouse(corner.frame.house),
        set: corner.frame.set,
        box: corner.frame.box,
        anchor: corner.anchor,
        start: Math.max(0.5, Math.hypot(corner.at.x - corner.anchor.x, corner.at.y - corner.anchor.y)),
        from: {
          x: corner.anchor.x === corner.frame.box.x1 ? corner.frame.box.x0 : corner.frame.box.x1,
          y: corner.anchor.y === corner.frame.box.y1 ? corner.frame.box.y0 : corner.frame.box.y1,
        },
        targets: null,
        alignGuides: [],
        before: house,
        k: 1,
        moved: false,
        clientX: event.clientX,
        clientY: event.clientY,
      };
      publish();
      return true;
    }
    if (tool === "select" && world && onRotateHandle(world)) {
      const frame = selectionFrame();
      gesture = {
        kind: "rotate",
        snapshot: cloneHouse(frame.house),
        set: frame.set,
        pivot: { x: frame.box.cx, y: frame.box.cy },
        start: Math.atan2(world.y - frame.box.cy, world.x - frame.box.cx),
        before: house,
        angle: 0,
        moved: false,
        clientX: event.clientX,
        clientY: event.clientY,
      };
      publish();
      return true;
    }
    if (tool === "select") {
      const pickedPiece = pieceSelection(extra?.pick);
      const hit = pickedPiece || hitTest(world) || extra?.pick || null;
      const item = pickItem(hit);
      if (!item) enteredGroup = null;
      if (event.shiftKey || !item) {
        gesture = {
          kind: "marquee",
          start: world,
          end: world,
          origin: world,
          additive: !!event.shiftKey,
          moved: false,
          base: event.shiftKey ? picks.map((pick) => ({ ...pick })) : [],
          toggleHit: event.shiftKey ? item : null,
          downX: event.clientX,
          downY: event.clientY,
          clientX: event.clientX,
          clientY: event.clientY,
        };
        return true;
      }
      // A grouped thing selects its whole group first. Clicking again on a member
      // of the selected group goes into the group and picks just that member.
      const group = hit?.type !== "endpoint" ? groupOf(house, item) : null;
      if (!group || enteredGroup !== group.id) enteredGroup = null;
      let freshGroup = false;
      if (group && !enteredGroup) {
        if (isWholeGroup(house, group, picks)) {
          // Second press on the selected group: a plain click (no drag) goes in.
          enteredGroup = null;
        } else {
          applyPicks(groupMembers(house, group));
          freshGroup = true;
        }
      }
      // Pressing on something that is already part of a multi-selection keeps the
      // whole selection, so dragging moves it all as one piece.
      const inGroup = hit?.type !== "endpoint" && picks.length > 1 && picks.some((pick) => pick.type === item.type && pick.id === item.id);
      if (!inGroup) choose(item);
      const selectedWall = hit.type === "wall" || hit.type === "endpoint"
        ? house.walls.find((wall) => wall.id === item.id)
        : null;
      const groupPicks = inGroup ? picks : (item.type === "room" && !movablePiece(item) ? [item] : null);
      // Moving a room on its own takes only its stretch of any wall it shares with a neighbour.
      const separated = groupPicks ? separateSelection(house, groupPicks).house : house;
      gesture = {
        kind: hit?.type === "endpoint" ? "endpoint" : "select",
        hit,
        origin: world,
        moved: false,
        snapshot: cloneHouse(separated),
        wasLength: selectedWall ? wallLength(selectedWall) : null,
        group: groupPicks ? groupFrom(groupPicks, separated) : null,
        clickItem: inGroup && !freshGroup ? item : null,
        enterGroup: group && !freshGroup && !enteredGroup ? group.id : null,
        clientX: event.clientX,
        clientY: event.clientY,
      };
      publish();
      armPan();
      return true;
    }
    if (tool === "improve") {
      publish();
      return true;
    }
    if (tool === "brief" || tool === "warmth" || tool === "export" || tool === "foundation") {
      const room = world ? roomUnderPoint(world) : null;
      if (room) choose({ type: "room", id: room.id });
      publish();
      return true;
    }
    if (tool === "solar") {
      const hit = world ? hitTest(world) : null;
      if (hit?.type === "opening") {
        solarUi.focusId = hit.id;
        choose({ type: "opening", id: hit.id });
      }
      publish();
      return true;
    }
    if (tool === "skylight") {
      if (!world) return true;
      const piece = hitPiece(world);
      if (piece?.type === "skylight") {
        choose(piece);
        publish();
        return true;
      }
      if (!roomUnder(house, world)) {
        announce("Skylights go in the roof over a room. Click inside a room.", false);
        return true;
      }
      const skylight = makeSkylight(house, world, skylightModelId, nextId("skylight"));
      const next = cloneHouse(house);
      next.skylights = [...(next.skylights || []), skylight];
      commit(next, house, "adding a skylight");
      choose({ type: "skylight", id: skylight.id });
      const room = house.rooms.find((item) => item.id === skylight.roomId);
      const problem = skylightBuild(next, skylight).problems[0];
      announce(problem
        ? `Added a VELUX ${skylight.model} skylight, but ${problem.text.charAt(0).toLowerCase()}${problem.text.slice(1)}`
        : `Added a VELUX ${skylight.model} skylight${room?.name ? ` over the ${room.name.toLowerCase()}` : ""}. Its card shows the shaft and framing.`);
      publish();
      return true;
    }
    if (tool === "scale") {
      if (!world) return true;
      const figure = makeFigure(figureKind, world, nextId("figure"));
      const next = cloneHouse(house);
      next.furniture = [...(next.furniture || []), figure];
      commit(next, house, "placing a scale figure");
      choose({ type: "furniture", id: figure.id });
      announce(`Placed a ${scaleFigure(figureKind).label.toLowerCase()}. Use Select to drag it.`);
      publish();
      return true;
    }
    if (tool === "templates") {
      if (!world) return true;
      placeChosenTemplate(world);
      return true;
    }
    if (tool === "furnish") {
      if (!world) return true;
      const piece = hitPiece(world);
      if (!furnishKind) {
        if (piece) {
          choose(piece);
          publish();
        } else {
          announce("Pick a piece in the options first.", false);
          optionsOpen = true;
          setOptionsOpen(true);
        }
        return true;
      }
      placeFurnishing(world, event.shiftKey);
      return true;
    }
    if (tool === "roof") {
      if (!world) return true;
      const boxes = roofFootprints(house, isFutureShown(getViewState()))
        .filter((box) => world.x >= box.x0 && world.x <= box.x1 && world.y >= box.y0 && world.y <= box.y1)
        .sort((a, b) => (a.x1 - a.x0) * (a.y1 - a.y0) - (b.x1 - b.x0) * (b.y1 - b.y0));
      if (boxes.length) {
        roofBuilding = boxes[0].building;
        optionsKey = "";
        optionsOpen = true;
        setOptionsOpen(true);
        publish();
      }
      return true;
    }
    if (tool === "column") {
      if (!world) return true;
      const piece = hitPiece(world);
      if (piece?.type === "column") {
        choose(piece);
        publish();
        return true;
      }
      const start = snapping(event) ? { x: snapToGrid(world.x, grid), y: snapToGrid(world.y, grid) } : { x: world.x, y: world.y };
      if (!columnRow) {
        addColumns([start]);
        return true;
      }
      gesture = { kind: "columnRow", start, end: start, origin: world, snapshot: cloneHouse(house), clientX: event.clientX, clientY: event.clientY };
      publish();
      return true;
    }
    if (tool === "erase") {
      const hit = pieceSelection(extra?.pick) || hitTest(world) || extra?.pick || null;
      const item = pickItem(hit);
      if (item) deleteItems([item]);
      return true;
    }
    if (tool === "wall" || tool === "room") {
      const start = aim(world, event, null, house.walls);
      gesture = { kind: tool, start, origin: world, snapshot: cloneHouse(house), clientX: event.clientX, clientY: event.clientY };
      armPan();
      return true;
    }
    if (tool === "electrical" || tool === "plumbing") {
      const preview = previewPlacement(house, world, {
        system: tool,
        kind: tool === "electrical" ? deviceKind : fixtureKind,
        supply: pumpSupply,
      });
      lastPreview = preview;
      if (!preview.ok) {
        announce(preview.reason, false);
        publish();
        return true;
      }
      const next = cloneHouse(house);
      if (tool === "electrical" && deviceKind === "panel") {
        next.electrical.panel = {
          id: "panel-main",
          x: preview.x,
          y: preview.y,
          wallId: preview.wallId,
          offset: preview.offset,
          height: 5,
          phase: preview.phase || "phase1",
        };
        choose({ type: "panel", id: "panel" });
        panelGhost = null;
      } else if (tool === "electrical") {
        const device = deviceFromClick(next, { x: preview.x, y: preview.y }, deviceKind, { supply: pumpSupply });
        device.x = preview.x;
        device.y = preview.y;
        device.wallId = preview.wallId;
        device.offset = preview.offset;
        next.electrical.devices.push(device);
        choose({ type: "device", id: device.id });
      } else if (fixtureKind === "entry") {
        next.plumbing.entry = {
          id: "water-entry",
          x: preview.x,
          y: preview.y,
          wallId: preview.wallId,
          offset: preview.offset,
          phase: preview.phase || "phase1",
        };
        choose({ type: "entry", id: "entry" });
      } else {
        const fixture = fixtureFromClick(next, { x: preview.x, y: preview.y }, fixtureKind);
        fixture.x = preview.x;
        fixture.y = preview.y;
        fixture.wallId = preview.wallId;
        fixture.offset = preview.offset;
        next.plumbing.fixtures.push(fixture);
        choose({ type: "fixture", id: fixture.id });
      }
      commit(next);
      announce(preview.placed);
      return true;
    }
    if (tool === "site") {
      const placed = placeSite(house, world, siteKind);
      choose(placed.selection);
      commit(placed.house);
      announce(`Placed ${siteKind.replaceAll("-", " ")}.`);
      return true;
    }
    if (tool === "door" || tool === "window") {
      const place = openingSpot(world);
      gesture = { kind: "opening", place, snapshot: cloneHouse(house), clientX: event.clientX, clientY: event.clientY };
      armPan();
      publish();
      return true;
    }
    return false;
  }

  function onMove(event, world, extra) {
    notePointer(world, extra);
    world = pointFor(tool, world, extra);
    if (measureOpen) return;
    if (!gesture || !world) return;
    if (Math.hypot(event.clientX - (gesture.clientX || event.clientX), event.clientY - (gesture.clientY || event.clientY)) > 8) {
      window.clearTimeout(longTimer);
    }
    gesture.clientX = event.clientX;
    gesture.clientY = event.clientY;
    if (gesture.kind === "columnRow") {
      let end = snapping(event) ? { x: snapToGrid(world.x, grid), y: snapToGrid(world.y, grid) } : { x: world.x, y: world.y };
      // Rows run straight along x or y unless held off with Alt.
      if (!event.altKey) {
        if (Math.abs(end.x - gesture.start.x) >= Math.abs(end.y - gesture.start.y)) end = { x: end.x, y: gesture.start.y };
        else end = { x: gesture.start.x, y: end.y };
      }
      gesture.end = end;
      gesture.moved = true;
      const overlay = makeOverlay();
      plan.setOverlay(overlay);
      model.setOverlay?.(overlay);
      return;
    }
    if (gesture.kind === "scale") {
      // Bigger or smaller, keeping proportions; whole percent steps (Shift: 5%).
      const now = Math.hypot(world.x - gesture.anchor.x, world.y - gesture.anchor.y);
      const step = event.shiftKey ? 0.05 : 0.01;
      const raw = now / gesture.start;
      let k = Math.max(0.05, Math.min(20, Math.round(raw / step) * step));
      if (!gesture.moved && Math.abs(k - 1) < 0.005) return;
      // Alignment: the corner clicks onto other things' edges, or the same width or depth.
      const tolerance = alignTolerance(event);
      gesture.alignGuides = [];
      gesture.alignSaid = "";
      if (tolerance) {
        if (!gesture.targets) gesture.targets = alignTargets(gesture.snapshot, gesture.set, { visible: alignVisible });
        const snap = snapScale({ anchor: gesture.anchor, from: gesture.from, box: gesture.box, k: raw, targets: gesture.targets, tolerance });
        if (snap.guides.length) {
          k = Math.max(0.05, Math.min(20, snap.k));
          gesture.alignGuides = snap.guides;
          gesture.alignSaid = snap.said;
        }
      }
      gesture.moved = true;
      gesture.k = k;
      scheduleLive(scaleSelection(gesture.snapshot, gesture.set, k, gesture.anchor).house);
      return;
    }
    if (gesture.kind === "rotate") {
      window.clearTimeout(longTimer);
      let angle = ((Math.atan2(world.y - gesture.pivot.y, world.x - gesture.pivot.x) - gesture.start) * 180) / Math.PI;
      angle = ((angle + 540) % 360) - 180;
      // Shift: steps of 15°. Otherwise free, but it clicks onto 15° steps when close.
      const step = Math.round(angle / 15) * 15;
      if (event.shiftKey || Math.abs(angle - step) < 3) angle = step;
      else angle = Math.round(angle * 10) / 10;
      if (!gesture.moved && Math.abs(angle) < 0.5) return;
      gesture.moved = true;
      gesture.angle = angle;
      scheduleLive(rotateSelection(gesture.snapshot, gesture.set, angle, gesture.pivot).house);
      return;
    }
    if (gesture.kind === "marquee") {
      window.clearTimeout(longTimer);
      const screen = Math.hypot(event.clientX - gesture.downX, event.clientY - gesture.downY);
      if (screen > 6) gesture.moved = true;
      gesture.end = world;
      publish();
      return;
    }
    if (gesture.kind === "wall" || gesture.kind === "room") {
      window.clearTimeout(longTimer);
      gesture.end = aim(world, event, gesture.start, house.walls, gesture.kind === "wall");
      gesture.end = gesture.kind === "room" ? shapeRoom(gesture.start, gesture.end) : ratioWall(gesture.start, gesture.end, event);
      gesture.moved = true;
      scheduleLive();
      return;
    }
    if (gesture.kind === "opening") {
      window.clearTimeout(longTimer);
      gesture.place = openingSpot(world, openingStep(event));
      gesture.moved = true;
      scheduleLive();
      return;
    }
    if (gesture.kind === "endpoint" && gesture.hit) {
      if (!gesture.moved && !movedEnough(gesture.origin, world)) return;
      window.clearTimeout(longTimer);
      gesture.moved = true;
      const wall = gesture.snapshot.walls.find((item) => item.id === gesture.hit.wallId);
      const other = wall && Math.hypot(wall.start.x - gesture.hit.point.x, wall.start.y - gesture.hit.point.y) < 0.2
        ? wall.end
        : wall?.start;
      const others = gesture.snapshot.walls.filter((item) => item.id !== gesture.hit.wallId);
      let snapped = aim(world, event, other || null, others, true);
      // Alignment: unless the end already clicked onto another wall's end, line it up with other things' edges or sizes.
      gesture.alignGuides = [];
      gesture.alignSaid = "";
      const tolerance = alignTolerance(event);
      const onEnd = others.some((item) => [item.start, item.end].some((p) => Math.hypot(p.x - snapped.x, p.y - snapped.y) < 0.01));
      // Shift keeps the end on its 0/45/90° line; alignment would pull it off.
      if (tolerance && !onEnd && !(event.shiftKey && other)) {
        if (!gesture.alignTargets) {
          const moving = { walls: new Set([gesture.hit.wallId]), rooms: new Set(), pieces: new Set() };
          gesture.alignTargets = alignTargets(gesture.snapshot, moving, { visible: alignVisible });
        }
        const snap = snapPoint({ point: snapped, other: other || null, targets: gesture.alignTargets, tolerance });
        if (snap.guides.length) {
          snapped = { ...snapped, x: snap.point.x, y: snap.point.y };
          gesture.alignGuides = snap.guides;
          gesture.alignSaid = snap.said;
        }
      }
      const endName = wall && Math.hypot(wall.start.x - gesture.hit.point.x, wall.start.y - gesture.hit.point.y) < 0.2 ? "start" : "end";
      gesture.movedEnd = { wall: gesture.hit.wallId, end: endName };
      gesture.endTo = { x: snapped.x, y: snapped.y };
      // Lay on: only the end you grabbed moves; it comes off the corner.
      // Clip on (or Option): the clipped corner moves with it.
      let base = gesture.snapshot;
      gesture.detached = 0;
      if (!clipping(event)) {
        const partners = partnersOf(base, gesture.hit.wallId, endName);
        if (partners.length) {
          base = cloneHouse(base);
          unclipEnd(base, gesture.hit.wallId, endName);
          gesture.detached = partners.length;
        }
      }
      scheduleLive(moveEnd(base, gesture.hit.wallId, endName, snapped));
      return;
    }
    if (gesture.kind === "select" && (gesture.hit?.type === "wall" || gesture.group?.walls.length || gesture.group?.pieces.length > 1)) {
      const dx = world.x - gesture.origin.x;
      const dy = world.y - gesture.origin.y;
      if (!gesture.moved && !movedEnough(gesture.origin, world)) return;
      window.clearTimeout(longTimer);
      gesture.moved = true;
      const step = snapping(event) ? grid : 0;
      const sdx = step ? snapToGrid(dx, step) : dx;
      const sdy = step ? snapToGrid(dy, step) : dy;
      const ids = gesture.group ? gesture.group.walls : [gesture.hit.id];
      // Lay on: the wall you drag comes off whatever it was clipped to.
      // Clip on (or Option): clipped neighbours stretch along, as one piece.
      const detach = !clipping(event);
      let base = gesture.snapshot;
      gesture.detached = 0;
      if (detach) {
        base = cloneHouse(gesture.snapshot);
        gesture.detached = detachWalls(base, ids);
      }
      const move = snapPieceMove(base, ids, sdx, sdy, event);
      gesture.joined = move.snapped;
      gesture.movedWalls = ids;
      gesture.delta = { dx: move.dx, dy: move.dy };
      let next = translateWalls(base, ids, move.dx, move.dy);
      if (gesture.group?.set) next = shiftContents(next, gesture.group.set, move.dx, move.dy);
      scheduleLive(next);
      return;
    }
    if (gesture.kind === "select" && (["fixture", "device", "panel", "entry", "well", "septic", "drainfield", "reserve"].includes(gesture.hit?.type) || movablePiece(gesture.hit, gesture.snapshot))) {
      const dx = world.x - gesture.origin.x;
      const dy = world.y - gesture.origin.y;
      if (!gesture.moved && Math.hypot(dx, dy) < 0.35) return;
      window.clearTimeout(longTimer);
      gesture.moved = true;
      const step = snapping(event) ? grid : 0;
      scheduleLive(movablePiece(gesture.hit, gesture.snapshot)
        ? movePiece(gesture.snapshot, gesture.hit, dx, dy, step)
        : relocate(gesture.snapshot, gesture.hit, world));
      return;
    }
    if (gesture.kind === "select" && gesture.hit?.type === "opening") {
      const opening = gesture.snapshot.openings.find((item) => item.id === gesture.hit.id);
      const wall = opening && gesture.snapshot.walls.find((item) => item.id === opening.wallId);
      if (!wall) return;
      window.clearTimeout(longTimer);
      gesture.moved = true;
      const next = cloneHouse(gesture.snapshot);
      const target = next.openings.find((item) => item.id === opening.id);
      // Near another wall, the door or window jumps onto it. Otherwise it slides along its own wall.
      const spot = wallSpotFor(gesture.snapshot, world, opening.width, opening.id, openingStep(event));
      if (target && spot?.ok) {
        target.wallId = spot.wall.id;
        target.offset = spot.offset;
        gesture.jumped = spot.wall.id !== wall.id;
      } else {
        const hit = projectOntoWall(world, wall);
        if (!hit) return;
        const slid = snapOpeningOffset(wall, gesture.snapshot.openings, hit.offset - opening.width / 2, opening.width, openingStep(event), opening.id);
        if (target && slid.ok) {
          target.wallId = wall.id;
          target.offset = slid.offset;
          gesture.jumped = false;
        }
      }
      scheduleLive(next);
    }
  }

  function onUp(event, world) {
    window.clearTimeout(longTimer);
    if (measureOpen) return;
    flushLive();
    const current = gesture;
    gesture = null;
    if (!current) return;
    current.clip = clipping(event);
    if (current.kind === "columnRow") {
      const points = rowPoints(current.start, current.end || current.start);
      addColumns(points);
      return;
    }
    if (current.kind === "scale") {
      if (current.moved && Math.abs(current.k - 1) > 1e-6) {
        const result = scaleSelection(current.snapshot, current.set, current.k, current.anchor);
        holdCamera();
        commit(syncRooms(result.house), current.before, "resizing");
        prunePicks();
        announce(`${current.alignSaid ? `${current.alignSaid} ` : ""}Resized to ${Math.round(current.k * 100)}%. Walls keep their thickness; doors, windows, and furniture keep their real size.${detachNote(result.detached)}`);
      } else {
        house = current.before;
        plan.setHouse(house);
        model.setHouse?.(house);
      }
      publish();
      return;
    }
    if (current.kind === "rotate") {
      if (current.moved && current.angle) {
        const result = rotateSelection(current.snapshot, current.set, current.angle, current.pivot);
        holdCamera();
        commit(syncRooms(result.house), current.before, "turning");
        prunePicks();
        announce(`Turned ${formatTurn(current.angle)}.${detachNote(result.detached)}`);
      } else {
        house = current.before;
        plan.setHouse(house);
        model.setHouse?.(house);
      }
      publish();
      return;
    }
    if (current.kind === "marquee") {
      finishMarquee(current);
      publish();
      return;
    }
    if (current.kind === "wall" && current.moved && current.end) {
      finishWall(current);
    } else if (current.kind === "room" && current.moved && current.end) {
      const before = house;
      const glass = roomKind === "greenhouse";
      const id = glass ? GREENHOUSE_ASSEMBLY : (assemblyExplicit ? assemblyId : DEFAULT_EXTERIOR_ID);
      const laid = addRoomRectangle(before, current.start, current.end, id, { clip: false });
      const added = addRoomRectangle(before, current.start, current.end, id, { clip: true });
      if (added.house !== before && laid.house !== before) {
        const fresh = laid.house.walls.filter((wall) => !before.walls.some((old) => old.id === wall.id)).map((wall) => wall.id);
        const contact = contactAt(laid.house, fresh.flatMap((wall) => [{ wall, end: "start" }, { wall, end: "end" }]), fresh);
        const centre = { x: (current.start.x + current.end.x) / 2, y: (current.start.y + current.end.y) / 2 };
        const asDrawn = (next) => {
          if (!glass) return next;
          const room = (next.rooms || []).find((item) => item.polygon?.length >= 3 && inside(centre, item.polygon));
          return room ? makeGreenhouse(next, room.id, { heated: greenhouseWarm }) : next;
        };
        commitJoinChoice({
          before,
          lay: asDrawn(syncRooms(laid.house)),
          clip: asDrawn(syncRooms(added.house)),
          contact,
          clipped: current.clip !== false && contact,
          what: glass ? "Drew a greenhouse" : "Drew a room",
        });
      } else {
        warnings = added.warnings;
        announce(added.warnings?.[0]?.message || "Drag a room at least 2 feet on each side.", false);
      }
    } else if (current.kind === "opening" && current.place?.ok) {
      // A spot that spans wall pieces in one line joins them into one wall first.
      const base = current.place.run ? mergeRun(house, current.place.run) : house;
      const wallId = current.place.run ? current.place.run.ids[0] : current.place.wall.id;
      const placed = placeOpening(base, wallId, catalogItem(), current.place.offset);
      if (placed.createdId) {
        choose({ type: "opening", id: placed.createdId });
        commit(placed.house);
        announce(`Placed a ${catalogItem().type === "window" ? "window" : "door"}.`);
      } else {
        warnings = placed.warnings;
        announce(placed.warnings?.[0]?.message || "That spot can't take the opening.", false);
      }
    } else if (current.kind === "opening") {
      announce(current.place ? "Slide onto a clear stretch of wall." : "Click a wall to place the opening.", false);
    } else if (current.kind === "select" && !current.moved && current.clickItem) {
      // A plain click inside a multi-selection picks just that item.
      choose(current.clickItem);
      if (current.enterGroup) {
        enteredGroup = current.enterGroup;
        announce("Inside the group: click its parts one at a time. Click outside it to leave.", false);
      }
    } else if ((current.kind === "endpoint" || current.kind === "select") && current.moved) {
      const pieceMove = movablePiece(current.hit, current.snapshot) && !current.group?.walls.length;
      const wallDrop = current.movedWalls?.length || current.movedEnd;
      if (wallDrop) {
        finishWallDrop(current);
        publish();
        return;
      }
      commit(pieceMove ? house : syncRooms(house), current.snapshot);
      if (current.hit?.type === "opening") {
        const moved = house.openings.find((item) => item.id === current.hit.id);
        announce(current.jumped ? `Moved the ${moved?.type === "window" ? "window" : "door"} to another wall.` : `Slid the ${moved?.type === "window" ? "window" : "door"}.`);
      } else {
        announce("Moved it.");
      }
    }
    publish();
  }

  function placeGhostAt(point) {
    if (tool === "site") {
      const labels = { well: "Well", tank: "Septic tank", drainfield: "Drain field", reserve: "Reserve" };
      const ghost = { kind: siteKind, label: labels[siteKind] || siteKind, x: point.x, y: point.y };
      if (siteKind === "drainfield" || siteKind === "reserve") {
        const field = fieldFootprint(house);
        ghost.width = field.width;
        ghost.depth = field.depth;
      }
      return ghost;
    }
    if (tool === "electrical" || tool === "plumbing") {
      const kind = tool === "electrical" ? deviceKind : fixtureKind;
      return {
        ...previewPlacement(house, point, { system: tool, kind, supply: pumpSupply }),
        kind,
      };
    }
    return null;
  }

  function pieceSelection(pick) {
    if (!pick?.type || !pick.id) return null;
    if (pick.type !== "furniture" && pick.type !== "siteFeature" && pick.type !== "planLabel" && pick.type !== "skylight" && pick.type !== "column" && pick.type !== "image") return null;
    return { type: pick.type, id: pick.id };
  }

  /**
   * Do these wall ends touch a wall that is not moving? "end" when one sits on
   * another wall's end, "line" when one sits along another wall, else null.
   */
  function contactAt(doc, refs, movingIds) {
    let found = null;
    for (const ref of refs) {
      const wall = doc.walls.find((item) => item.id === ref.wall);
      const point = wall?.[ref.end];
      if (!point) continue;
      if (endsAt(doc, point, { exclude: movingIds }).length) return "end";
      for (const other of doc.walls) {
        if (movingIds.includes(other.id)) continue;
        const hit = projectOntoWall(point, other);
        if (hit && hit.distance <= 0.05 && hit.t > 0.01 && hit.t < 0.99) found = "line";
      }
    }
    return found;
  }

  /** The clip-on version of a drop: tee into walls it lands on and clip touching ends. */
  /**
   * The clip-on version of a drop. A moved wall (or group) clips every end that
   * now touches something. A dropped end clips only that end: the wall's other
   * end keeps whatever it had (laid on stays laid on).
   */
  function clipVersion(doc, refs, wallIds, { endOnly = false } = {}) {
    const next = cloneHouse(doc);
    if (endOnly) {
      const ref = refs[0];
      const wall = next.walls.find((item) => item.id === ref.wall);
      const point = wall?.[ref.end];
      if (!point) return doc;
      // Landing on the middle of a wall: cut that wall there so the end can clip to it.
      if (!endsAt(next, point, { exclude: [ref.wall] }).length) {
        for (const other of next.walls) {
          if (other.id === ref.wall) continue;
          const hit = projectOntoWall(point, other);
          if (hit && hit.distance <= 0.05 && hit.t > 0.01 && hit.t < 0.99) {
            splitWall(next, other.id, hit.offset);
            break;
          }
        }
      }
      clipToOne(next, ref, { skip: [ref.wall] });
      return pruneJoins(next);
    }
    try { resolveJunctions(next, wallIds); } catch { return doc; }
    clipTouching(next, next.walls.filter((wall) => wallIds.includes(wall.id) || !doc.walls.some((old) => old.id === wall.id)).map((wall) => wall.id));
    for (const ref of refs) clipToOne(next, ref, { skip: wallIds });
    return pruneJoins(next);
  }

  /**
   * Commit the drop as laid on or clipped on, and offer the other one in the toast.
   * The other choice replaces this one as a single step, so Undo still goes back
   * to before the drop.
   */
  function commitJoinChoice({ before, lay, clip, contact, clipped, what }) {
    commit(clipped ? clip : lay, before);
    const committed = house;
    if (!contact) {
      announce(`${what}.`);
      return;
    }
    const where = contact === "end" ? "the wall end" : "the wall";
    const text = clipped
      ? `${what}, clipped on to ${where}. They move as one piece now.`
      : `${what}, laid on ${where}. Each still moves on its own.`;
    announce(text, true, {
      label: clipped ? "Lay on instead" : "Clip on instead",
      run: () => {
        if (house !== committed) return;
        undo();
        commit(clipped ? lay : clip, before);
        announce(clipped
          ? `Laid on instead. Each wall still moves on its own.`
          : `Clipped on instead. They move as one piece now.`);
        publish();
      },
    });
  }

  /** A wall end, a wall, or a group of walls was dropped. Lay it on or clip it on. */
  function finishWallDrop(current) {
    const ids = current.movedWalls?.length ? current.movedWalls : [current.movedEnd.wall];
    const refs = current.movedWalls?.length
      ? ids.flatMap((wall) => [{ wall, end: "start" }, { wall, end: "end" }])
      : [current.movedEnd, ...partnersOf(house, current.movedEnd.wall, current.movedEnd.end)];
    const lay = cloneHouse(house);
    const contact = contactAt(lay, refs, current.movedWalls?.length ? ids : refs.map((ref) => ref.wall));
    const clip = contact ? clipVersion(lay, refs, ids, { endOnly: !current.movedWalls?.length }) : lay;
    const count = current.movedWalls?.length || 0;
    const what = count > 1 ? `Moved ${count} walls` : count === 1 ? "Moved the wall" : "Moved the wall end";
    if (current.detached && (current.delta || current.endTo) && !current.clip) {
      // It came off its clipped neighbours. Offer to keep it clipped instead,
      // which brings those neighbours along, as one piece.
      commit(syncRooms(lay), current.snapshot, "moving a wall off its corner");
      const committed = house;
      const kept = syncRooms(current.delta
        ? translateWalls(current.snapshot, ids, current.delta.dx, current.delta.dy)
        : moveEnd(current.snapshot, current.movedEnd.wall, current.movedEnd.end, current.endTo));
      const n = current.detached;
      announce(`${what} and unclipped ${count > 1 ? "them" : "it"} from ${n} wall${n === 1 ? "" : "s"}.`, true, {
        label: "Keep it clipped",
        run: () => {
          if (house !== committed) return;
          undo();
          commit(kept, current.snapshot, "moving clipped walls");
          announce("Kept it clipped. The walls it was clipped to moved along.");
          publish();
        },
      });
      return;
    }
    commitJoinChoice({
      before: current.snapshot,
      lay: syncRooms(lay),
      clip: syncRooms(clip),
      contact,
      clipped: !!current.clip && !!contact,
      what,
    });
  }

  /** Length locks on this wall: one it follows, or walls that follow it. Each can be unlocked. */
  function wallLocksHtml(wall) {
    const custom = house.customRatios || [];
    const fmt = (n) => formatFeetFine(n).construction;
    const mine = (house.constraints || []).filter((item) => item.targetId === wall.id);
    const followers = (house.constraints || []).filter((item) => item.referenceId === wall.id);
    if (!mine.length && !followers.length) return "";
    const rows = mine.map((item) => `<div class="end-row"><span>Length locked to <strong>${escapeHtml(lockPhrase(house, item, custom, fmt))}</strong></span><button type="button" class="btn-quiet" data-unlock="${escapeAttr(item.targetId)}">Unlock</button></div>`);
    if (followers.length) {
      rows.push(`<div class="end-row"><span>${followers.length} wall${followers.length === 1 ? " follows" : "s follow"} this length</span><button type="button" class="btn-quiet" data-unlock="${escapeAttr(followers.map((item) => item.targetId).join(","))}">Unlock ${followers.length === 1 ? "it" : "them"}</button></div>`);
    }
    return `<div class="wall-ends"><p class="opt-label">Length lock</p>${rows.join("")}</div>`;
  }

  /** The wall card's "Ends" rows: clipped on, laid on, or free, with a button to switch. */
  function wallEndsHtml(wall) {
    const rows = ["start", "end"].map((endName) => {
      const label = endName === "start" ? "First end" : "Second end";
      const partners = partnersOf(house, wall.id, endName).length;
      const touching = endsAt(house, wall[endName], { exclude: [wall.id] }).length;
      if (partners) {
        return `<div class="end-row"><span>${label}: <span class="end-state clipped">clipped to ${partners} wall${partners === 1 ? "" : "s"}</span></span><button type="button" class="btn-quiet" data-unclip="${endName}">Unclip</button></div>`;
      }
      if (touching) {
        return `<div class="end-row"><span>${label}: <span class="end-state laid">laid on ${touching} wall${touching === 1 ? "" : "s"}</span></span><button type="button" class="btn-quiet" data-clip="${endName}">Clip on</button></div>`;
      }
      return `<div class="end-row"><span>${label}: <span class="end-state">free</span></span></div>`;
    });
    const anyClipped = ["start", "end"].some((endName) => partnersOf(house, wall.id, endName).length);
    const detach = anyClipped ? `<button type="button" id="detach-wall" class="pill-primary">Detach this wall</button>` : "";
    return `<div class="wall-ends"><p class="opt-label">Ends</p>${rows.join("")}${detach}</div>`;
  }

  /**
   * What a drag moves together: rooms bring their walls and everything inside
   * them (furniture, skylights, labels, outlets and fixtures), walls bring
   * what is mounted on them, and loose pieces come on their own.
   */
  function groupFrom(list, doc = house) {
    const set = selectionSet(doc, list);
    return { walls: [...set.walls], pieces: set.pieces, set };
  }

  /**
   * Snap a whole wall, or a group of walls, onto the walls that stay put:
   * a moving end clicks onto a nearby wall end (always), or onto the middle of a
   * wall when Snap to grid is on. Walls that stretch with the move are skipped.
   */
  function snapPieceMove(snapshot, ids, dx, dy, event) {
    const moving = new Set(ids);
    const ends = [];
    for (const wall of snapshot.walls) {
      if (moving.has(wall.id)) ends.push(wall.start, wall.end);
    }
    const near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) <= 0.25;
    const still = snapshot.walls.filter((wall) => !moving.has(wall.id)
      && visibleWall(wall)
      && !ends.some((end) => near(end, wall.start) || near(end, wall.end)));
    return snapTranslation(ends, still, dx, dy, { radius: endMagnetFeet(), lines: snapping(event) });
  }

  function movablePiece(hit, doc = house) {
    if (!hit?.type) return false;
    if (hit.type === "furniture" || hit.type === "siteFeature" || hit.type === "planLabel" || hit.type === "skylight" || hit.type === "column" || hit.type === "image") return true;
    if (hit.type !== "room") return false;
    const room = (doc?.rooms || house.rooms || []).find((item) => item.id === hit.id);
    const kind = areaKind(room || {});
    return kind === "study" || kind === "site";
  }

  function movePiece(snapshot, hit, dx, dy, step = 0) {
    const next = cloneHouse(snapshot);
    const shift = step ? snapToGrid(dx, step) : dx;
    const nudge = step ? snapToGrid(dy, step) : dy;
    if (hit.type === "room") {
      const room = next.rooms.find((item) => item.id === hit.id);
      if (!room) return next;
      for (const point of room.polygon || []) {
        point.x += shift;
        point.y += nudge;
      }
      if (room.labelAt) {
        room.labelAt.x += shift;
        room.labelAt.y += nudge;
      }
      return next;
    }
    const key = PIECE_KEYS[hit.type] || "planLabels";
    const item = (next[key] || []).find((entry) => entry.id === hit.id);
    if (!item) return next;
    item.x += shift;
    item.y += nudge;
    if (hit.type === "skylight") refreshSkylight(next, item);
    if (hit.type === "furniture" && isFurnishing(item)) {
      const base = (snapshot.furniture || []).find((entry) => entry.id === hit.id) || item;
      Object.assign(item, furnishPose(next, item.kind, { x: item.x, y: item.y }, base.rotation || 0, 3, item.id, item));
      delete item.wallId;
    }
    return next;
  }

  function relocate(snapshot, hit, world) {
    if (hit.type === "well" || hit.type === "septic" || hit.type === "drainfield" || hit.type === "reserve") {
      const kind = hit.type === "septic" ? "tank" : hit.type;
      return placeSite(snapshot, world, kind).house;
    }
    const next = cloneHouse(snapshot);
    if (hit.type === "fixture") {
      const current = next.plumbing?.fixtures?.find((item) => item.id === hit.id);
      if (!current) return next;
      const preview = previewPlacement(next, world, { system: "plumbing", kind: current.kind });
      if (!preview.ok) return snapshot;
      Object.assign(current, fixtureFromClick(next, { x: preview.x, y: preview.y }, current.kind), {
        id: current.id,
        ghost: false,
        x: preview.x,
        y: preview.y,
        wallId: preview.wallId,
        offset: preview.offset,
      });
    } else if (hit.type === "device") {
      const current = next.electrical?.devices?.find((item) => item.id === hit.id);
      if (!current) return next;
      const preview = previewPlacement(next, world, { system: "electrical", kind: current.kind, supply: current.supply });
      if (!preview.ok) return snapshot;
      Object.assign(current, deviceFromClick(next, { x: preview.x, y: preview.y }, current.kind, { supply: current.supply }), {
        id: current.id,
        ghost: false,
        x: preview.x,
        y: preview.y,
        wallId: preview.wallId,
        offset: preview.offset,
      });
    } else if (hit.type === "panel" && next.electrical?.panel) {
      const preview = previewPlacement(next, world, { system: "electrical", kind: "panel" });
      if (!preview.ok) return snapshot;
      next.electrical.panel = {
        ...next.electrical.panel,
        x: preview.x,
        y: preview.y,
        wallId: preview.wallId,
        offset: preview.offset,
      };
    } else if (hit.type === "entry") {
      const preview = previewPlacement(next, world, { system: "plumbing", kind: "entry" });
      if (!preview.ok) return snapshot;
      next.plumbing.entry = {
        ...(next.plumbing.entry || {}),
        x: preview.x,
        y: preview.y,
        wallId: preview.wallId,
        offset: preview.offset,
      };
    }
    return next;
  }

  function startSiteSuggest() {
    siteGhosts = suggestSite(house);
    optionsKey = "";
    announce(siteGhosts.note || "Suggested a well and a drain field. Accept the ones you want.", false);
    publish();
  }

  function acceptSiteGhosts(kinds) {
    const keep = new Set(kinds);
    let next = house;
    for (const ghost of siteGhosts) {
      if (!keep.has(ghost.kind)) continue;
      const placed = placeSite(next, { x: ghost.x, y: ghost.y }, ghost.kind);
      next = placed.house;
      choose(placed.selection);
    }
    siteGhosts = siteGhosts.filter((ghost) => !keep.has(ghost.kind));
    optionsKey = "";
    commit(next);
  }

  function skipSiteGhosts(kinds) {
    const drop = new Set(kinds);
    siteGhosts = siteGhosts.filter((ghost) => !drop.has(ghost.kind));
    optionsKey = "";
    publish();
  }

  function notePointer(world, extra) {
    const point = world || extra?.surface || null;
    if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) pointerWorld = { x: point.x, y: point.y };
  }

  function onHover(event, world, extra) {
    notePointer(world, extra);
    if (mode !== "build" || gesture) return;
    const point = world ? pointFor(tool, world, extra) : null;
    if (!point) {
      hoverWorld = null;
      hoverPlace = null;
      lastPreview = null;
      const overlay = makeOverlay();
      plan.setOverlay(overlay);
      model.setOverlay?.(overlay);
      paintCoach();
      return;
    }
    hoverPlace = tool === "door" || tool === "window" ? openingSpot(point) : null;
    templateAt = tool === "templates" && templateId ? { x: Math.round(point.x), y: Math.round(point.y) } : null;
    furnishAt = tool === "furnish" && furnishKind ? { x: point.x, y: point.y } : null;
    hoverWorld = tool === "site" || tool === "electrical" || tool === "plumbing" ? point : null;
    lastPreview = hoverWorld && (tool === "electrical" || tool === "plumbing") ? placeGhostAt(hoverWorld) : null;
    paintCoach();
    const overlay = makeOverlay();
    plan.setOverlay(overlay);
    model.setOverlay?.(overlay);
  }

  function openingStep(event) {
    return snapping(event) ? grid : 1 / 48;
  }

  /**
   * Where a new door or window goes: the nearest wall within reach that can
   * take it. A wall that's too short is skipped for one further away that
   * fits (it used to win just by being nearest). A wall split into pieces
   * in one straight line counts as one wall when nothing joins at the seams,
   * and placing there joins the pieces (`run`). With nowhere to fit, the
   * nearest wall comes back with ok: false so the ghost shows red.
   */
  function openingSpot(world, step = grid) {
    const item = catalogItem();
    let best = null;
    let fallback = null;
    for (const wall of house.walls) {
      if (!visibleWall(wall)) continue;
      const hit = projectOntoWall(world, wall);
      if (!hit || hit.distance > wall.thickness / 2 + magnetRadius()) continue;
      let spot = null;
      const slid = snapOpeningOffset(wall, house.openings, hit.offset - item.width / 2, item.width, step);
      if (slid.ok) spot = { wall, offset: slid.offset, width: item.width, ok: true, distance: hit.distance };
      else {
        const run = inLineRun(house, wall.id);
        if (run && run.ids.every((id) => visibleWall(house.walls.find((w) => w.id === id)))) {
          const merged = { ...wall, id: `run:${run.ids.join(",")}`, start: run.start, end: run.end };
          const mapped = mergedOpenings(run, merged);
          const runHit = projectOntoWall(world, merged);
          const slidRun = snapOpeningOffset(merged, mapped, runHit.offset - item.width / 2, item.width, step);
          if (slidRun.ok) spot = { wall: merged, run, offset: slidRun.offset, width: item.width, ok: true, distance: hit.distance };
        }
      }
      if (spot && (!best || spot.distance < best.distance)) best = spot;
      if (!fallback || hit.distance < fallback.distance) fallback = { wall, offset: slid.offset, width: item.width, ok: false, distance: hit.distance };
    }
    return best || fallback;
  }

  /** The openings of an in-line run, moved onto one stand-in wall `merged`. */
  function mergedOpenings(run, merged) {
    const joined = mergeRun(house, run);
    const keep = joined.walls.find((wall) => wall.id === run.ids[0]);
    return (joined.openings || []).filter((o) => o.wallId === keep?.id).map((o) => ({ ...o, wallId: merged.id }));
  }

  /**
   * The clear stretch of wall nearest `world` that can take an opening this wide.
   * `ignoreId` is the opening being moved, so it does not block itself.
   */
  function wallSpotFor(doc, world, width, ignoreId = null, step = grid) {
    let best = null;
    for (const wall of doc.walls || []) {
      if (!visibleWall(wall)) continue;
      const hit = projectOntoWall(world, wall);
      if (!hit || hit.distance > wall.thickness / 2 + magnetRadius()) continue;
      const slid = snapOpeningOffset(wall, doc.openings || [], hit.offset - width / 2, width, step, ignoreId);
      if (!slid.ok) continue;
      if (!best || hit.distance < best.distance) best = { wall, offset: slid.offset, ok: true, distance: hit.distance };
    }
    return best;
  }

  function moneyOf(doc) {
    const phase = getViewState().phase === "phase1" ? "phase1" : "full";
    const report = costReport(doc, { phase, diyFinish: doc.cost?.diyFinish !== false });
    return { priced: report.pricedTotal, unpriced: report.unpricedCount };
  }

  function preview(next) {
    house = next;
    refreshWarnings();
    pushViews();
  }

  let pendingHouse = null;
  let liveFrame = 0;

  function scheduleLive(nextHouse) {
    if (nextHouse) pendingHouse = nextHouse;
    if (liveFrame) return;
    liveFrame = requestAnimationFrame(() => {
      liveFrame = 0;
      if (pendingHouse) {
        house = syncRooms(pendingHouse);
        pendingHouse = null;
        plan.setHouse(house, { silent: true });
        model.setHouse?.(house);
      }
      const overlayNow = makeOverlay();
      plan.setOverlay(overlayNow);
      model.setOverlay?.(overlayNow);
    });
  }

  function flushLive() {
    if (liveFrame) {
      cancelAnimationFrame(liveFrame);
      liveFrame = 0;
    }
    if (pendingHouse) {
      house = syncRooms(pendingHouse);
      pendingHouse = null;
    }
  }

  function cancelLive() {
    if (liveFrame) cancelAnimationFrame(liveFrame);
    liveFrame = 0;
    pendingHouse = null;
  }

  // Said once, after the next message, when an edit lets go of a length lock.
  let lockNote = "";

  function commit(next, baseline = null, note = "the last change") {
    // Changing a locked wall's length yourself releases the lock, instead of
    // the lock snapping the wall straight back.
    const freed = releaseEditedLocks(baseline || house, next, next.customRatios || []);
    if (freed.released.length) {
      next = freed.house;
      const before = baseline || house;
      const phrases = freed.released.map((item) => lockPhrase(before, item, before.customRatios || [], (n) => formatFeetFine(n).construction));
      lockNote = freed.released.length === 1
        ? `Its length lock (${phrases[0]}) was released.`
        : `${freed.released.length} length locks were released.`;
    }
    const solved = solveConstraints(next);
    next = solved.house;
    if (next.groups?.length) pruneGroups(next);
    // Furnishings keep their plumbing and power points with them.
    if ((next.furniture || []).some(isFurnishing) || (next.plumbing?.fixtures || []).some((item) => item.furnitureId) || (next.electrical?.devices || []).some((item) => item.furnitureId)) {
      next = syncFurnishings(cloneHouse(next));
    }
    // Forget clips to walls that were deleted or cut apart.
    if (Array.isArray(next.joins)) next = pruneJoins(cloneHouse(next));
    const previous = baseline || house;
    if (sameDocument(previous, next)) {
      house = previous;
      refreshWarnings();
      pushViews();
      return false;
    }
    past.push(previous);
    undoNotes.push(note);
    redoNotes.length = 0;
    if (past.length > 60) {
      past.shift();
      undoNotes.shift();
    }
    future.length = 0;
    house = next;
    fromSave = true;
    warnings = [...solved.warnings, ...evaluateRules(house)];
    const phrase = budgetPhrase(moneyOf(previous), moneyOf(house));
    if (phrase) document.dispatchEvent(new CustomEvent("budget-delta", { detail: { text: phrase.text } }));
    const local = document.querySelector("#save-status");
    if (local && local.hidden) {
      local.hidden = false;
      local.textContent = "Saved on this device";
    }
    saveLocal();
    pushViews();
    onDocument?.("edit");
    return true;
  }

  // Long strings (picture data) are compared by length and ending, so a
  // plan with pictures isn't serialized in full twice on every edit.
  function docKey(doc) {
    return JSON.stringify(doc, (key, value) => (typeof value === "string" && value.length > 4096 ? `\u0000${value.length}:${value.slice(-256)}` : value));
  }
  function sameDocument(a, b) {
    return a === b || docKey(a) === docKey(b);
  }

  function selectionExists(sel, doc) {
    if (!sel?.type || !sel.id) return false;
    if (sel.type === "room") return (doc.rooms || []).some((item) => item.id === sel.id);
    if (sel.type === "wall") return (doc.walls || []).some((item) => item.id === sel.id);
    if (sel.type === "opening") return (doc.openings || []).some((item) => item.id === sel.id);
    if (sel.type === "device") return (doc.electrical?.devices || []).some((item) => item.id === sel.id);
    if (sel.type === "panel") return !!doc.electrical?.panel;
    if (sel.type === "fixture") return (doc.plumbing?.fixtures || []).some((item) => item.id === sel.id);
    if (sel.type === "well") return !!doc.site?.well;
    if (sel.type === "septic") return !!doc.site?.septic?.tank;
    if (sel.type === "drainfield") return !!doc.site?.septic?.drainfield;
    if (sel.type === "reserve") return !!doc.site?.septic?.reserve;
    if (sel.type === "furniture") return (doc.furniture || []).some((item) => item.id === sel.id);
    if (sel.type === "siteFeature") return (doc.siteFeatures || []).some((item) => item.id === sel.id);
    if (sel.type === "planLabel") return (doc.planLabels || []).some((item) => item.id === sel.id);
    if (sel.type === "skylight") return (doc.skylights || []).some((item) => item.id === sel.id);
    if (sel.type === "column") return (doc.columns || []).some((item) => item.id === sel.id);
    if (sel.type === "image") return (doc.images || []).some((item) => item.id === sel.id);
    if (sel.type === "entry") return !!doc.plumbing?.entry;
    return false;
  }

  function choose(next) {
    const item = pickItem(next);
    applyPicks(item ? [item] : []);
  }

  function applyPicks(next) {
    const seen = new Set();
    picks = [];
    for (const item of next || []) {
      const picked = pickItem(item);
      if (!picked) continue;
      const key = `${picked.type}:${picked.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      picks.push(picked);
    }
    selection = picks.length === 1 ? { ...picks[0] } : null;
  }

  function togglePick(hit) {
    const item = pickItem(hit);
    if (!item) return;
    // Shift-click on a grouped thing adds or removes its whole group.
    const group = enteredGroup ? null : groupOf(house, item);
    const members = group ? groupMembers(house, group) : [item];
    const has = (m) => picks.some((pick) => pick.type === m.type && pick.id === m.id);
    const next = members.every(has)
      ? picks.filter((pick) => !members.some((m) => m.type === pick.type && m.id === pick.id))
      : [...picks, ...members.filter((m) => !has(m))];
    applyPicks(next);
  }

  function prunePicks() {
    applyPicks(picks.filter((item) => selectionExists(item, house)));
  }

  function pickItem(hit) {
    if (!hit || typeof hit !== "object") return null;
    if (hit.type === "endpoint" && hit.wallId) return { type: "wall", id: hit.wallId };
    if (hit.type && hit.id != null && hit.id !== "") return { type: hit.type, id: hit.id };
    return null;
  }

  function typingTarget(target) {
    return !!target?.matches?.("input, textarea, select") || !!target?.isContentEditable;
  }

  function holdCamera() {
    document.dispatchEvent(new CustomEvent("preserve-view"));
  }

  function normRect(a, b) {
    return {
      minX: Math.min(a.x, b.x),
      maxX: Math.max(a.x, b.x),
      minY: Math.min(a.y, b.y),
      maxY: Math.max(a.y, b.y),
    };
  }

  function pointInRect(point, rect, pad = 0) {
    return point.x >= rect.minX - pad && point.x <= rect.maxX + pad && point.y >= rect.minY - pad && point.y <= rect.maxY + pad;
  }

  function segmentsCross(a, b, c, d) {
    const cross = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    const d1 = cross(c, d, a);
    const d2 = cross(c, d, b);
    const d3 = cross(a, b, c);
    const d4 = cross(a, b, d);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
  }

  function segHitsRect(a, b, rect) {
    if (pointInRect(a, rect) || pointInRect(b, rect)) return true;
    const corners = [
      { x: rect.minX, y: rect.minY },
      { x: rect.maxX, y: rect.minY },
      { x: rect.maxX, y: rect.maxY },
      { x: rect.minX, y: rect.maxY },
    ];
    for (let i = 0; i < 4; i += 1) {
      if (segmentsCross(a, b, corners[i], corners[(i + 1) % 4])) return true;
    }
    return false;
  }

  function polyHitsRect(points, rect) {
    if (!points?.length) return false;
    if (points.some((point) => pointInRect(point, rect))) return true;
    for (let i = 0; i < points.length; i += 1) {
      if (segHitsRect(points[i], points[(i + 1) % points.length], rect)) return true;
    }
    return false;
  }

  function rectsTouch(a, rect) {
    if (!a || !Number.isFinite(a.x) || !Number.isFinite(a.y)) return false;
    const width = a.width || a.depth || 0;
    const depth = a.depth || a.height || a.width || 0;
    return a.x <= rect.maxX && a.x + width >= rect.minX && a.y <= rect.maxY && a.y + depth >= rect.minY;
  }

  function phaseOk(item) {
    return isPhaseVisible(item?.phase, getViewState());
  }

  function itemsInBox(start, end) {
    const rect = normRect(start, end);
    const found = [];
    const add = (type, id) => {
      if (id == null || id === "") return;
      found.push({ type, id });
    };
    for (const wall of house.walls || []) {
      if (!phaseOk(wall)) continue;
      if (segHitsRect(wall.start, wall.end, rect)) add("wall", wall.id);
    }
    for (const opening of house.openings || []) {
      if (!phaseOk(opening)) continue;
      const wall = (house.walls || []).find((item) => item.id === opening.wallId);
      if (!wall) continue;
      const a = pointAlong(wall, opening.offset || 0);
      const b = pointAlong(wall, (opening.offset || 0) + (opening.width || 0));
      if (segHitsRect(a, b, rect)) add("opening", opening.id);
    }
    for (const room of house.rooms || []) {
      if (!phaseOk(room)) continue;
      if (polyHitsRect(room.polygon, rect)) add("room", room.id);
    }
    for (const item of house.furniture || []) {
      if (!phaseOk(item)) continue;
      if (polyHitsRect(furnitureFootprint(item), rect)) add("furniture", item.id);
    }
    for (const item of house.skylights || []) {
      if (!phaseOk(item)) continue;
      if (polyHitsRect(skylightFootprint(item, house, isFutureShown(getViewState())), rect)) add("skylight", item.id);
    }
    for (const item of house.siteFeatures || []) {
      if (!phaseOk(item)) continue;
      if (pointInRect(item, rect, Math.max(1.5, (item.size || 3) / 2))) add("siteFeature", item.id);
    }
    for (const item of house.columns || []) {
      if (!phaseOk(item)) continue;
      if (pointInRect(item, rect, (Number(item.size) || 0.75) / 2)) add("column", item.id);
    }
    // A picture joins a box selection only when the box takes in all of it.
    if (getViewState().layers?.images !== false) {
      for (const item of house.images || []) {
        if (imageCorners(item).every((corner) => pointInRect(corner, rect, 0))) add("image", item.id);
      }
    }
    for (const item of house.planLabels || []) {
      if (pointInRect(item, rect, 2)) add("planLabel", item.id);
    }
    for (const item of house.electrical?.devices || []) {
      if (!phaseOk(item)) continue;
      if (pointInRect(devicePoint(house, item), rect, 1.5)) add("device", item.id);
    }
    const panel = panelPoint(house);
    if (panel && pointInRect(panel, rect, 2)) add("panel", "panel");
    for (const item of house.plumbing?.fixtures || []) {
      if (!phaseOk(item)) continue;
      if (pointInRect(devicePoint(house, item), rect, 1.5)) add("fixture", item.id);
    }
    if (house.plumbing?.entry && pointInRect(devicePoint(house, house.plumbing.entry), rect, 2)) add("entry", "entry");
    if (house.site?.well && pointInRect(house.site.well, rect, 3)) add("well", house.site.well.id || "well");
    const tank = house.site?.septic?.tank;
    if (tank && pointInRect(tank, rect, 3)) add("septic", "tank");
    if (rectsTouch(house.site?.septic?.drainfield, rect)) add("drainfield", "drainfield");
    if (rectsTouch(house.site?.septic?.reserve, rect)) add("reserve", "reserve");
    return found;
  }

  function finishMarquee(current) {
    if (!current.moved) {
      if (current.toggleHit) togglePick(current.toggleHit);
      else if (!current.additive) choose(null);
      return;
    }
    const found = itemsInBox(current.start, current.end || current.start);
    if (!current.additive) {
      applyPicks(found);
      return;
    }
    const merged = current.base.map((item) => ({ ...item }));
    for (const item of found) {
      if (!merged.some((pick) => pick.type === item.type && pick.id === item.id)) merged.push(item);
    }
    applyPicks(merged);
  }

  function itemLabel(item) {
    if (item.type === "wall") return "wall";
    if (item.type === "opening") return "opening";
    if (item.type === "room") {
      const room = (house.rooms || []).find((entry) => entry.id === item.id);
      return areaKind(room || {}) === "heated" ? "room" : "drawing";
    }
    if (item.type === "furniture") return "furniture";
    if (item.type === "skylight") return "skylight";
    if (item.type === "column") return "column";
    if (item.type === "image") return "picture";
    if (item.type === "siteFeature") return "site mark";
    if (item.type === "planLabel") return "note";
    if (item.type === "device") return "device";
    if (item.type === "panel") return "breaker panel";
    if (item.type === "fixture") return "fixture";
    if (item.type === "entry") return "water entry";
    if (item.type === "well") return "well";
    if (item.type === "septic" || item.type === "drainfield" || item.type === "reserve") return "septic";
    return "item";
  }

  function idsOf(items, type) {
    return new Set(items.filter((item) => item.type === type).map((item) => item.id));
  }

  function dropIds(list, ids) {
    return (list || []).filter((item) => !ids.has(item.id));
  }

  function syncSuggestOverlay() {
    const electricalGhosts = (house.electrical?.devices || []).some((item) => item.ghost);
    const plumbingGhosts = (house.plumbing?.fixtures || []).some((item) => item.ghost);
    if (!electricalGhosts) panelGhost = null;
    if (!electricalGhosts && !plumbingGhosts) {
      suggestKind = null;
      suggestNote = "";
    }
  }

  function undo() {
    if (!past.length) return;
    const note = undoNotes.pop() || "the last change";
    redoNotes.push(note);
    future.push(house);
    house = past.pop();
    holdCamera();
    prunePicks();
    syncSuggestOverlay();
    refreshWarnings();
    saveLocal();
    pushViews();
    publish();
    onDocument?.("edit");
    announce(`Undid ${note}.`, false);
  }

  function redo() {
    if (!future.length) return;
    const note = redoNotes.pop() || "the last change";
    undoNotes.push(note);
    past.push(house);
    house = future.pop();
    holdCamera();
    prunePicks();
    syncSuggestOverlay();
    refreshWarnings();
    saveLocal();
    pushViews();
    publish();
    onDocument?.("edit");
    announce(`Redid ${note}.`, false);
  }

  const COPY_KEYS = PIECE_KEYS;

  function openingCenter(doc, opening) {
    const wall = (doc.walls || []).find((item) => item.id === opening.wallId);
    return wall ? pointAlong(wall, opening.offset + opening.width / 2) : null;
  }

  function nameOf(type, item) {
    if (type === "opening") return item.type === "window" ? "window" : "door";
    if (type === "furniture") return String(item.name || "figure").toLowerCase();
    if (type === "planLabel") return "label";
    if (type === "skylight") return "skylight";
    if (type === "column") return "column";
    if (type === "image") return "picture";
    return String(item.kind || "mark").toLowerCase();
  }

  /** Copy doors, windows, figures, labels, and site marks. Walls, rooms, power, and water stay put. */
  function copySelection() {
    if (picks.some((pick) => pick.type === "room" || pick.type === "wall")) {
      const frame = selectionFrame() || (() => {
        const set = selectionSet(house, picks);
        const box = selectionBounds(house, set);
        return box ? { set, box } : null;
      })();
      if (!frame) return;
      clipboard = { design: true, picks: picks.map((pick) => ({ ...pick })), anchor: { x: frame.box.cx, y: frame.box.cy } };
      const key = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘V" : "Ctrl+V";
      announce(`Copied ${selectionSummary(frame.set)}. Point where its middle goes and press ${key}.`, false);
      return;
    }
    const items = [];
    let skipped = 0;
    for (const pick of picks) {
      if (pick.type === "opening") {
        const opening = house.openings.find((item) => item.id === pick.id);
        const at = opening && openingCenter(house, opening);
        if (at) items.push({ type: "opening", data: structuredClone(opening), at });
        continue;
      }
      const key = COPY_KEYS[pick.type];
      const found = key && (house[key] || []).find((item) => item.id === pick.id);
      if (found) items.push({ type: pick.type, data: structuredClone(found), at: { x: found.x, y: found.y } });
      else skipped += 1;
    }
    if (!items.length) {
      announce("Select something to copy first.", false);
      return;
    }
    const anchor = {
      x: items.reduce((sum, item) => sum + item.at.x, 0) / items.length,
      y: items.reduce((sum, item) => sum + item.at.y, 0) / items.length,
    };
    clipboard = { items, anchor };
    const what = items.length === 1 ? `the ${nameOf(items[0].type, items[0].data)}` : `${items.length} items`;
    const key = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘V" : "Ctrl+V";
    announce(`Copied ${what}${skipped ? ` (${skipped} can't be copied)` : ""}. Point where it goes and press ${key}.`, false);
  }

  /** Paste at the pointer. A door or window lands on the clear wall nearest the pointer. */
  function pasteClipboard() {
    if (clipboard?.design) {
      const still = clipboard.picks.filter((pick) => selectionExists(pick, house));
      const source = separateSelection(house, still).house;
      const set = selectionSet(source, still);
      if (isEmptySet(set)) {
        announce("What you copied has since been deleted.", false);
        return;
      }
      const target = pointerWorld || { x: clipboard.anchor.x + 4, y: clipboard.anchor.y };
      const step = snapOn ? grid : 0.25;
      // Land at the pointer if the ground is clear, else the clear spot nearest it.
      const landing = clearLanding(source, set,
        Math.round((target.x - clipboard.anchor.x) / step) * step,
        Math.round((target.y - clipboard.anchor.y) / step) * step,
        Math.max(step, 1));
      const { dx, dy } = landing;
      const result = duplicateSelection(source, set, dx, dy, nextId);
      holdCamera();
      commit(syncRooms(result.house), house, "pasting");
      applyPicks(result.picks);
      prunePicks();
      announce(landing.moved
        ? `Pasted ${selectionSummary(set)} on the clear ground nearest the pointer, so it doesn't join what's there. Drag it where you want it.`
        : `Pasted ${selectionSummary(set)}.`);
      publish();
      return;
    }
    if (!clipboard?.items?.length) {
      announce("Select a door or window and press ⌘C first.", false);
      return;
    }
    const target = pointerWorld || { x: clipboard.anchor.x + 2, y: clipboard.anchor.y - 2 };
    const dx = target.x - clipboard.anchor.x;
    const dy = target.y - clipboard.anchor.y;
    const next = cloneHouse(house);
    const made = [];
    let missed = 0;
    for (const entry of clipboard.items) {
      const point = { x: entry.at.x + dx, y: entry.at.y + dy };
      if (entry.type === "opening") {
        const spot = wallSpotFor(next, point, entry.data.width, null, grid);
        if (!spot) {
          missed += 1;
          continue;
        }
        const copy = { ...structuredClone(entry.data), id: nextId(entry.data.type), wallId: spot.wall.id, offset: spot.offset };
        next.openings.push(copy);
        made.push({ type: "opening", id: copy.id });
        continue;
      }
      const key = COPY_KEYS[entry.type];
      if (!key) continue;
      const copy = { ...structuredClone(entry.data), id: nextId(entry.type === "planLabel" ? "label" : entry.type), x: point.x, y: point.y };
      if (entry.type === "skylight") refreshSkylight(next, copy);
      next[key] = [...(next[key] || []), copy];
      made.push({ type: entry.type, id: copy.id });
    }
    if (!made.length) {
      announce(clipboard.items.length === 1 && clipboard.items[0].type === "opening"
        ? `Point at a clear stretch of wall, then paste the ${nameOf("opening", clipboard.items[0].data)}.`
        : "Nothing fit there. Point somewhere else and paste again.", false);
      return;
    }
    holdCamera();
    commit(next, house, "pasting");
    applyPicks(made);
    const what = made.length === 1 && clipboard.items.length === 1 ? `the ${nameOf(clipboard.items[0].type, clipboard.items[0].data)}` : `${made.length} items`;
    announce(`Pasted ${what}${missed ? `. ${missed} needed a clear wall and were skipped` : ""}.`);
    publish();
  }

  function eraseSelection(hit) {
    if (!hit || typeof hit.preventDefault === "function") {
      deleteItems(picks);
      return;
    }
    const item = pickItem(hit);
    if (item) deleteItems([item]);
  }

  function deleteItems(list) {
    const items = [];
    const seen = new Set();
    for (const raw of list || []) {
      const item = pickItem(raw);
      if (!item) continue;
      const key = `${item.type}:${item.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push(item);
    }
    if (!items.length) return;
    holdCamera();
    const walls = idsOf(items, "wall");
    const openings = idsOf(items, "opening");
    const rooms = idsOf(items, "room");
    const furniture = idsOf(items, "furniture");
    const features = idsOf(items, "siteFeature");
    const labels = idsOf(items, "planLabel");
    const skylights = idsOf(items, "skylight");
    const columns = idsOf(items, "column");
    const pictures = idsOf(items, "image");
    const devices = idsOf(items, "device");
    const fixtures = idsOf(items, "fixture");
    // A sink, toilet, stove, or other furnished piece is one object with its
    // pipe or circuit point. Deleting the point alone did nothing: the piece
    // still stood at the wall, so the next sync put the point straight back.
    // Delete the piece too.
    for (const entry of house.plumbing?.fixtures || []) {
      if (fixtures.has(entry.id) && entry.furnitureId) furniture.add(entry.furnitureId);
    }
    for (const entry of house.electrical?.devices || []) {
      if (devices.has(entry.id) && entry.furnitureId) furniture.add(entry.furnitureId);
    }
    let next = cloneHouse(house);
    if (walls.size) next.walls = dropIds(next.walls, walls);
    if (walls.size || openings.size) {
      next.openings = (next.openings || []).filter((opening) => !openings.has(opening.id) && !walls.has(opening.wallId));
    }
    if (rooms.size) next.rooms = dropIds(next.rooms, rooms);
    if (furniture.size) next.furniture = dropIds(next.furniture, furniture);
    if (features.size) next.siteFeatures = dropIds(next.siteFeatures, features);
    if (labels.size) next.planLabels = dropIds(next.planLabels, labels);
    if (skylights.size) next.skylights = dropIds(next.skylights, skylights);
    if (columns.size) next.columns = dropIds(next.columns, columns);
    if (pictures.size) next.images = dropIds(next.images, pictures);
    if (rooms.size) pruneBuildings(next);
    if (devices.size && next.electrical) next.electrical.devices = dropIds(next.electrical.devices, devices);
    if (idsOf(items, "panel").size && next.electrical) next.electrical.panel = null;
    if (fixtures.size && next.plumbing) next.plumbing.fixtures = dropIds(next.plumbing.fixtures, fixtures);
    if (idsOf(items, "entry").size && next.plumbing) next.plumbing.entry = null;
    if (idsOf(items, "well").size && next.site) next.site.well = null;
    if ((idsOf(items, "septic").size || idsOf(items, "drainfield").size || idsOf(items, "reserve").size) && next.site) {
      next.site.septic = null;
    }
    if (walls.size) next = syncRooms(next);
    const count = items.length;
    const note = count === 1 ? "deleting 1 item" : `deleting ${count} items`;
    const changed = commit(next, null, note);
    if (!changed) return;
    choose(null);
    announce(count === 1 ? `Deleted ${itemLabel(items[0])}.` : `Deleted ${count} items.`);
    publish();
  }

  /** A building whose rooms are all gone takes its settings and its posts with it. */
  function pruneBuildings(doc) {
    if (!doc.buildings) return;
    const used = new Set((doc.rooms || []).map((room) => room.building).filter(Boolean));
    for (const id of Object.keys(doc.buildings)) {
      if (used.has(id)) continue;
      delete doc.buildings[id];
      doc.columns = (doc.columns || []).filter((column) => column.building !== id);
    }
  }

  /** Save on this device. Pictures can fill the browser's store; say so instead of failing quietly. */
  let storeFullTold = false;
  // Saving writes the whole plan (pictures too) to the browser store, which
  // blocks the page. It waits until edits pause, and always runs before the
  // page closes or hides.
  let saveTimer = 0;
  function saveLocal() {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(saveLocalNow, 400);
  }
  window.addEventListener("pagehide", () => saveTimer && saveLocalNow());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && saveTimer) saveLocalNow();
  });
  function saveLocalNow() {
    window.clearTimeout(saveTimer);
    saveTimer = 0;
    try {
      localStorage.setItem(DOC_KEY, JSON.stringify(house));
      storeFullTold = false;
    } catch {
      if (storeFullTold) return;
      storeFullTold = true;
      window.setTimeout(() => announce("This browser's storage is full, so this plan isn't saved on this device. Save it to Drive or Export JSON, or delete a picture.", false), 0);
    }
  }

  function refreshWarnings() {
    warnings = evaluateRules(house);
  }

  function pushViews() {
    const shown = previewHouse() || house;
    previewOnScreen = shown;
    plan.setHouse(shown);
    model.setHouse?.(shown);
    model.setSelected?.(selection?.type === "wall" ? selection.id : null);
    plan.setOverlay(makeOverlay());
    publish();
    onChange();
  }

  /** What each shown suggestion changes, to outline on the plan. */
  function reviewMarks() {
    if (mode !== "build" || tool !== "improve") return [];
    const review = reviewFor(house);
    const ids = new Set([...improveUi.shown]);
    if (improveUi.open) ids.add(improveUi.open);
    return review.edits.filter((edit) => ids.has(edit.id) && !improveUi.dismissed.has(edit.id)).map((edit) => ({ ...edit.targets, on: improveUi.shown.has(edit.id) }));
  }

  function makeOverlay() {
    const targets = warningTargets(warnings);
    const measure = wallMeasure();
    const draftAssembly = gesture?.kind === "wall" && gesture.end
      ? assemblyById[suggestAssemblyId(gesture.start, gesture.end, assemblyId, assemblyExplicit, outwardForWall(gesture.start, gesture.end))]
      : null;
    return {
      warningWalls: [...targets.walls],
      warningOpenings: [...targets.openings],
      selection: mode === "build" ? selection : null,
      picks: mode === "build" ? picks.map((item) => ({ ...item })) : [],
      marquee: gesture?.kind === "marquee" && gesture.moved && gesture.end ? {
        x0: gesture.start.x,
        y0: gesture.start.y,
        x1: gesture.end.x,
        y1: gesture.end.y,
      } : null,
      draft: gesture?.kind === "wall" && gesture.end ? {
        start: gesture.start,
        end: gesture.end,
        color: draftAssembly?.swatch,
        lengthLabel: (gesture.end.ratioLabel ? gesture.end.label : "") || measure?.text || gesture.end.label || formatFeetFine(gesture.end.length || Math.hypot(gesture.end.x - gesture.start.x, gesture.end.y - gesture.start.y)).construction,
        ticks: gesture.end.ticks || [],
      } : null,
      guides: guidesOn ? guideBoxes() : [],
      alignGuides: (gesture?.kind === "scale" || gesture?.kind === "endpoint") && gesture.moved ? gesture.alignGuides || [] : [],
      reviewMarks: reviewMarks(),
      foundation: mode === "build" && tool === "foundation" ? foundationOverlay() : null,
      rect: gesture?.kind === "room" && gesture.end ? {
        x0: gesture.start.x,
        y0: gesture.start.y,
        x1: gesture.end.x,
        y1: gesture.end.y,
        label: gesture.end.label || `${formatFeetFine(Math.abs(gesture.end.x - gesture.start.x)).construction} × ${formatFeetFine(Math.abs(gesture.end.y - gesture.start.y)).construction}`,
      } : null,
      placeGhost: hoverWorld && !gesture ? placeGhostAt(hoverWorld) : null,
      suggestMarks: panelGhost ? [panelGhost] : [],
      suggestFocus: suggestPreview,
      siteGhosts,
      ghostOpening: (gesture?.kind === "opening" && gesture.place) || hoverPlace ? {
        wallId: (gesture?.place || hoverPlace).wall.id,
        // A spot across joined pieces has a stand-in wall the plan doesn't hold.
        wall: (gesture?.place || hoverPlace).run ? (gesture?.place || hoverPlace).wall : null,
        offset: (gesture?.place || hoverPlace).offset,
        width: catalogItem().width,
        ok: (gesture?.place || hoverPlace).ok,
      } : null,
      measure,
      moveLabel: moveLabel(measure),
      frame: frameOverlay(),
      templateGhost: tracePreview && selection?.id === tracePreview.imageId ? traceGhost() : scaleMeasure?.a ? scaleGhost() : templateOverlay(),
      furnishGhost: mode === "build" && tool === "furnish" && furnishKind && furnishing(furnishKind) && furnishAt && !gesture
        ? makeFurnishing(house, furnishKind, furnishAt, furnishTurn, "ghost")
        : null,
    };
  }

  function scaleGhost() {
    const a = scaleMeasure.a;
    const b = scaleMeasure.b || pointerWorld || a;
    return { walls: [{ start: a, end: b, thickness: 0.12 }], columns: [{ ...a, size: 0.4 }, { ...b, size: 0.4 }], label: "" };
  }

  /** The traced walls before they are kept, with the doors left as gaps. */
  function traceGhost() {
    const { plan: traced } = tracePreview;
    const walls = [];
    traced.walls.forEach((wall, index) => {
      const len = Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y) || 1;
      const at = (t) => ({ x: wall.start.x + ((wall.end.x - wall.start.x) * t) / len, y: wall.start.y + ((wall.end.y - wall.start.y) * t) / len });
      const gaps = traced.openings.filter((item) => item.wall === index).sort((p, q) => p.offset - q.offset);
      let from = 0;
      for (const gap of gaps) {
        walls.push({ start: at(from), end: at(gap.offset), thickness: 0.7 });
        from = gap.offset + gap.width;
      }
      walls.push({ start: at(from), end: at(len), thickness: 0.7 });
    });
    return { walls, ok: true, label: "" };
  }

  function refreshOverlay() {
    const overlay = makeOverlay();
    plan.setOverlay(overlay);
    model.setOverlay?.(overlay);
  }

  function placeFurnishing(world, keep) {
    // The size-check pieces that used to be the Scale tool: a person, a queen
    // bed, a sofa, a table for six, a car. They stand where they're put.
    if (furnishKind?.startsWith("figure:")) {
      const kind = furnishKind.slice("figure:".length);
      const figure = makeFigure(kind, world, nextId("figure"));
      const next = cloneHouse(house);
      next.furniture = [...(next.furniture || []), figure];
      commit(next, house, `placing a ${scaleFigure(kind).label.toLowerCase()}`);
      choose({ type: "furniture", id: figure.id });
      announce(`Placed a ${scaleFigure(kind).label.toLowerCase()}. Drag it to move it; R turns it.`);
      if (!keep) {
        furnishKind = null;
        furnishAt = null;
        optionsKey = "";
      }
      publish();
      return;
    }
    const spec = furnishing(furnishKind);
    if (!spec) return;
    const item = makeFurnishing(house, furnishKind, world, furnishTurn);
    // Curtains hang on a window: none near, nothing placed.
    if (spec.window && !item.curtain?.openingId) {
      announce("Curtains hang on a window. Move the pointer next to a window (within 4 ft) on the side you want them, then click.", false);
      return;
    }
    const next = cloneHouse(house);
    next.furniture = [...(next.furniture || []), item];
    commit(next, house, `placing a ${spec.name.toLowerCase()}`);
    choose({ type: "furniture", id: item.id });
    const placed = house.furniture.find((entry) => entry.id === item.id);
    const linked = placed?.link
      ? (placed.link.system === "plumbing" ? " Its plumbing point came with it." : " Its 240 V outlet came with it.")
      : spec.link ? " Put it against a wall to connect its plumbing or power." : "";
    announce(spec.window
      ? "Hung curtains on the window. Pick hemp, cotton, linen, or ramie and floor or sill length on its card."
      : `Placed a ${spec.name.toLowerCase()}.${linked} Drag it to move it; R turns it.`);
    if (!keep) {
      furnishKind = null;
      furnishAt = null;
      optionsKey = "";
    }
    publish();
  }

  function paintFurnishOptions(box) {
    // Furnishings plus the old Scale tool's pieces, in one list by room.
    const figureGroup = { bed: "Bedroom", sofa: "Living", table: "Living", person: "People and cars", car: "People and cars" };
    const cards = [
      ...FURNISHINGS.map((item) => ({ key: item.kind, group: item.group, icon: item.icon, name: item.name, size: item.rug || item.w >= 96 ? `${formatFeetFine(item.w / 12).construction} × ${formatFeetFine(item.d / 12).construction}` : `${item.w} × ${item.d} in`, note: item.note, spec: item })),
      // Beds, sofas, and dining tables now come in real sizes above; the
      // person and the car stay for judging size.
      ...SCALE_FIGURES.filter((item) => item.kind === "person" || item.kind === "car").map((item) => ({ key: `figure:${item.kind}`, group: figureGroup[item.kind] || "People and cars", icon: item.icon, name: item.name, size: `${formatFeetFine(item.width).construction} × ${formatFeetFine(item.depth).construction}`, note: "To judge size. Stands where you put it and doesn't count in the cost." })),
    ];
    const order = ["Living", "Dining", "Bedroom", "Office", "Kitchen", "Bath", "Laundry", "Windows", "Sauna and cool store", "Outdoor and plants", "People and cars"];
    const groups = [...new Set(cards.map((item) => item.group))].sort((a, b) => (order.indexOf(a) + 99) % 99 - (order.indexOf(b) + 99) % 99);
    const picked = cards.find((item) => item.key === furnishKind);
    const free = furnishKind?.startsWith("figure:") || furnishing(furnishKind)?.free;
    box.innerHTML = `<div class="solar-panel tpl-panel">
      <p class="fine">${picked ? `${free ? "Click where it goes" : furnishing(furnishKind)?.window ? "Move near a window and click" : "Move near a wall and click"} to place the ${escapeHtml(picked.name.toLowerCase())}. Shift-click keeps it in hand. Esc puts it back.` : "Pick a piece. Most sit with their back to the nearest wall; tables, chairs, rugs, lamps, plants, and outdoor pieces stand where you put them."}</p>
      ${groups.map((group) => `<p class="opt-label">${group}</p>
        <div class="tpl-grid">${cards.filter((item) => item.group === group).map((item) => `
          <button type="button" class="tpl-card furn-card" data-furnish="${item.key}" aria-pressed="${item.key === furnishKind}" title="${escapeAttr(item.note)}">
            ${item.spec ? `<canvas class="furn-thumb" data-thumb="${item.key}" aria-hidden="true"></canvas>` : `<span class="furn-icon" aria-hidden="true">${item.icon}</span>`}<span>${escapeHtml(item.name)}</span><span class="fine">${item.size}</span>
          </button>`).join("")}</div>`).join("")}
      <p class="fine">Toilet, sinks, vanities, shower, tubs, dishwasher, washer, and laundry sink are also their plumbing points; stove and dryer are their 240 V outlets. Moving one moves its point. Wall cabinets and the hood are drawn dashed because they hang overhead.</p>
      <details class="tech"><summary>Sizes from</summary>${Object.values(FURNISH_SOURCES).map((src) => `<p class="fine"><a href="${escapeAttr(src.url)}" target="_blank" rel="noopener">${escapeHtml(src.name)}</a></p>`).join("")}</details>
    </div>`;
    box.querySelectorAll("canvas[data-thumb]").forEach((canvas) => {
      const spec = furnishing(canvas.dataset.thumb);
      if (spec) drawFurnishingThumb(canvas, spec);
    });
    box.querySelectorAll("[data-furnish]").forEach((button) => {
      button.addEventListener("click", () => {
        furnishKind = button.dataset.furnish === furnishKind ? null : button.dataset.furnish;
        furnishTurn = 0;
        optionsKey = "";
        publish();
      });
    });
  }

  /** The ghost under the pointer: the chosen template, or a row of posts being dragged. */
  function templateOverlay() {
    if (mode !== "build") return null;
    if (gesture?.kind === "columnRow") {
      return { columns: rowPoints(gesture.start, gesture.end || gesture.start).map((point) => ({ ...point, size: columnSize })) };
    }
    const template = tool === "templates" && templateId && templateAt ? templateById(templateId) : null;
    if (!template) return null;
    const ghost = templateGhost(template, templateAt, templateTurns);
    const clashes = templateClashes(house, ghost);
    return { ...ghost, ok: !clashes.length, label: clashes.length ? `${template.name}: lands on walls` : `${template.name} · click to place` };
  }

  function rowPoints(start, end) {
    const length = Math.hypot(end.x - start.x, end.y - start.y);
    if (length < 0.5) return [start];
    const gaps = Math.max(1, Math.round(length / columnSpacing));
    const points = [];
    for (let i = 0; i <= gaps; i += 1) {
      points.push({ x: start.x + ((end.x - start.x) * i) / gaps, y: start.y + ((end.y - start.y) * i) / gaps });
    }
    return points;
  }

  function addColumns(points) {
    const next = cloneHouse(house);
    next.columns = [...(next.columns || [])];
    const made = [];
    for (const point of points) {
      const column = { id: nextId("column"), x: Math.round(point.x * 1000) / 1000, y: Math.round(point.y * 1000) / 1000, size: columnSize, shape: columnShape, phase: "phase1" };
      const room = roomUnder(next, point);
      if (room?.building) column.building = room.building;
      next.columns.push(column);
      made.push({ type: "column", id: column.id });
    }
    commit(next, house, made.length === 1 ? "adding a column" : "adding a row of columns");
    applyPicks(made);
    announce(made.length === 1 ? "Added a column. Drag it to move it." : `Added ${made.length} columns, ${plainFeet(columnSpacing)} apart.`);
    publish();
  }

  function turnTemplate(step) {
    templateTurns = (((templateTurns + step) % 4) + 4) % 4;
    const overlay = makeOverlay();
    plan.setOverlay(overlay);
    model.setOverlay?.(overlay);
  }

  function placeChosenTemplate(world) {
    const template = templateId ? templateById(templateId) : null;
    if (!template) {
      announce("Pick a template in the options first.", false);
      optionsOpen = true;
      setOptionsOpen(true);
      return;
    }
    const at = { x: Math.round(world.x), y: Math.round(world.y) };
    const ghost = templateGhost(template, at, templateTurns);
    if (templateClashes(house, ghost).length) {
      announce(`The ${template.name} would land on walls you already have. Move it to open ground.`, false);
      return;
    }
    const placed = placeTemplate(house, template, at, templateTurns);
    makeGroup(placed.house, placed.picks, template.name, nextId("group"));
    holdCamera();
    commit(placed.house, house, `placing ${template.name}`);
    tool = "select";
    templateAt = null;
    optionsOpen = false;
    setOptionsOpen(false);
    applyPicks(placed.picks);
    announce(`Placed the ${template.name}. It is selected: drag it, turn it (R), or click any part to change it.`);
    publish();
    onChange();
  }

  /* ---------- Design-software arranging: frame, rotate, flip, nudge, duplicate ---------- */

  /** The selection that can be turned, flipped, and duplicated, with its box. Null when there is none. */
  let frameCache = { doc: null, key: "", frame: null };
  function selectionFrame() {
    if (mode !== "build" || tool !== "select" || !picks.length) return null;
    const usable = picks.filter((pick) => pick.type !== "opening" && pick.type !== "endpoint");
    if (!usable.length) return null;
    const key = usable.map((pick) => `${pick.type}:${pick.id}`).join("|");
    if (frameCache.doc === house && frameCache.key === key) return frameCache.frame;
    // Rooms picked on their own take only their own stretch of shared walls.
    const doc = separateSelection(house, usable).house;
    const set = selectionSet(doc, usable);
    const box = isEmptySet(set) ? null : selectionBounds(doc, set);
    const frame = box ? { house: doc, set, box } : null;
    frameCache = { doc: house, key, frame };
    return frame;
  }

  function rotateHandleAt(box) {
    const scale = plan.getCamera()?.pxPerFt || 8;
    return { x: box.cx, y: box.y1 + 34 / scale };
  }

  function onRotateHandle(world) {
    if (gesture) return false;
    const frame = selectionFrame();
    if (!frame) return false;
    const handle = rotateHandleAt(frame.box);
    const scale = plan.getCamera()?.pxPerFt || 8;
    return Math.hypot(world.x - handle.x, world.y - handle.y) * scale <= 12;
  }

  function frameOverlay() {
    if (gesture && gesture.kind !== "rotate" && gesture.kind !== "scale") return null;
    if (gesture?.kind === "scale") {
      const box = scaledBox(gesture.box, gesture.k, gesture.anchor);
      return { box, corners: true, label: `${Math.round(gesture.k * 100)}% · ${plainFeet(box.x1 - box.x0)} × ${plainFeet(box.y1 - box.y0)}` };
    }
    const frame = selectionFrame();
    if (!frame) return null;
    const active = gesture?.kind === "rotate";
    return {
      box: frame.box,
      handle: rotateHandleAt(frame.box),
      corners: true,
      active,
      label: active && gesture.moved ? formatTurn(gesture.angle) : "",
    };
  }

  function scaledBox(box, k, anchor) {
    const x0 = anchor.x + (box.x0 - anchor.x) * k;
    const x1 = anchor.x + (box.x1 - anchor.x) * k;
    const y0 = anchor.y + (box.y0 - anchor.y) * k;
    const y1 = anchor.y + (box.y1 - anchor.y) * k;
    return { x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1) };
  }

  /** The frame's corner squares: grab one to resize, the opposite corner stays put. */
  function scaleHandleAt(world) {
    if (gesture) return null;
    const frame = selectionFrame();
    if (!frame) return null;
    const scale = plan.getCamera()?.pxPerFt || 8;
    const pad = 6 / scale;
    const { x0, y0, x1, y1 } = frame.box;
    const corners = [
      { at: { x: x0 - pad, y: y0 - pad }, anchor: { x: x1, y: y1 } },
      { at: { x: x1 + pad, y: y0 - pad }, anchor: { x: x0, y: y1 } },
      { at: { x: x1 + pad, y: y1 + pad }, anchor: { x: x0, y: y0 } },
      { at: { x: x0 - pad, y: y1 + pad }, anchor: { x: x1, y: y0 } },
    ];
    const hit = corners.find((corner) => Math.hypot(world.x - corner.at.x, world.y - corner.at.y) * scale <= 10);
    return hit ? { frame, ...hit } : null;
  }

  /** How big the selection is now compared with its size before: "40 ft" sets the width, "150%" or "150" a percentage. */
  function sizeFactor(text, box) {
    const raw = String(text || "").trim();
    if (!raw) return null;
    if (/%\s*$/.test(raw) || /^\d+(\.\d+)?$/.test(raw)) {
      const pct = Number(raw.replace("%", "").trim());
      return pct > 0 ? pct / 100 : null;
    }
    const feet = parseLength(raw);
    const width = box.x1 - box.x0;
    return feet > 0 && width > 0 ? feet / width : null;
  }

  function scaleBy(k, anchor = null) {
    if (!(k > 0) || Math.abs(k - 1) < 1e-6) return;
    arrange((frame) => scaleSelection(frame.house, frame.set, k, anchor), "resizing", `Resized to ${Math.round(k * 1000) / 10}%. Walls keep their thickness; doors, windows, and furniture keep their real size.`);
  }

  /** "90° clockwise", "12.5° counter-clockwise". */
  function formatTurn(angle) {
    const size = Math.abs(Math.round(angle * 10) / 10);
    return `${String(size).replace(/\.0$/, "")}° ${angle < 0 ? "clockwise" : "counter-clockwise"}`;
  }

  function detachNote(count) {
    return count ? ` It let go of ${count} wall end${count > 1 ? "s" : ""} it was clipped to outside the selection.` : "";
  }

  /** Run one arranging step on the selection and keep it selected. */
  function arrange(fn, note, said) {
    const frame = selectionFrame();
    if (!frame) {
      announce("Select a room, a wall, or a piece first. Shift-click or drag a box to pick more.", false);
      return;
    }
    const result = fn(frame);
    if (!result || result.house === house) return;
    holdCamera();
    commit(syncRooms(result.house), house, note);
    if (result.picks) applyPicks(result.picks);
    prunePicks();
    if (said) announce(`${said}${detachNote(result.detached)}`);
    publish();
  }

  function rotateBy(degrees) {
    arrange((frame) => rotateSelection(frame.house, frame.set, degrees), "turning", `Turned ${formatTurn(degrees)}.`);
  }

  function flipBy(axis) {
    arrange((frame) => flipSelection(frame.house, frame.set, axis), "flipping", axis === "horizontal" ? "Flipped left to right." : "Flipped top to bottom.");
  }

  function nudgeBy(dx, dy) {
    arrange((frame) => nudgeSelection(frame.house, frame.set, dx, dy), "nudging", "");
  }

  /** Stretch the selection so its width (x) or depth (y) is `feet`, the southwest corner fixed. */
  function stretchSelectionTo(axis, feet) {
    const frame = selectionFrame();
    if (!frame) return;
    const size = (box) => (axis === "x" ? box.width : (box.depth ?? box.height));
    const now = size(frame.box);
    if (!(now > 0)) return;
    const anchor = { x: frame.box.x0, y: frame.box.y0 };
    let k = feet / now;
    let result = null;
    // Walls keep their thickness, so the outside grows a little less than the
    // centerlines; measure and correct once.
    for (let pass = 0; pass < 3; pass += 1) {
      result = stretchSelection(frame.house, frame.set, axis === "x" ? k : 1, axis === "y" ? k : 1, anchor);
      const set = selectionSet(result.house, picks);
      const box = selectionBounds(result.house, set);
      const got = box ? size(box) : feet;
      if (Math.abs(got - feet) < 0.005 || !(got > 0)) break;
      k *= feet / got;
    }
    if (!result || result.house === house) return;
    holdCamera();
    commit(syncRooms(result.house), house, axis === "x" ? "changing the width" : "changing the depth");
    prunePicks();
    announce(`${axis === "x" ? "Width" : "Depth"} is now ${formatFeetFine(feet).construction}. Walls, doors, and furniture keep their real size.${detachNote(result.detached)}`);
    publish();
  }

  /** Copy the selection beside itself (to the east), and select the copy. */
  function duplicateBeside() {
    const group = picks.length ? groupOf(house, picks[0]) : null;
    const whole = group && isWholeGroup(house, group, picks);
    let side = null;
    arrange((frame) => {
      // The copy goes to the first clear spot beside the original, so it never
      // lands on (and fuses with) other rooms.
      const spot = freeOffset(frame.house, frame.set);
      side = spot.side;
      const result = duplicateSelection(frame.house, frame.set, spot.dx, spot.dy, nextId);
      if (whole) makeGroup(result.house, result.picks, `${group.name || "Group"} copy`, nextId("group"));
      return result;
    }, "duplicating", "");
    if (side) announce(`Duplicated it to the ${side}, on clear ground. Drag it where you want it.`);
  }

  /** Line the selection up with the first thing picked. */
  function alignBy(how) {
    const spec = ALIGNMENTS.find((item) => item.id === how);
    const result = alignSelection(house, picks, how);
    if (!result.moved) {
      announce(result.units < 2 ? "Pick two or more things to line up: click one, then Shift-click the others." : "They already line up.", false);
      return;
    }
    holdCamera();
    commit(syncRooms(result.house), house, "lining up");
    prunePicks();
    announce(`Lined up the ${spec.label.toLowerCase()}. The first thing picked stayed still.${detachNote(result.detached)}`);
    publish();
  }

  function groupSelection(name = "Group") {
    const next = cloneHouse(house);
    const made = makeGroup(next, picks, typeof name === "string" ? name : "Group", nextId("group"));
    if (!made) {
      announce("Pick two or more things to group.", false);
      return;
    }
    commit(next, house, "grouping");
    announce("Grouped. One click now selects them all; click again to pick one part.");
    publish();
  }

  function selectAllVisible() {
    const view = getViewState();
    const all = [];
    for (const wall of house.walls || []) if (isPhaseVisible(wall.phase, view)) all.push({ type: "wall", id: wall.id });
    for (const room of house.rooms || []) if (isPhaseVisible(room.phase, view)) all.push({ type: "room", id: room.id });
    for (const [type, key] of Object.entries(PIECE_KEYS)) for (const item of house[key] || []) if (isPhaseVisible(item.phase, view)) all.push({ type, id: item.id });
    applyPicks(all);
    announce(`Selected ${all.length} things. Drag the round handle to turn them, or drag any of them to move them all.`, false);
    publish();
  }

  /** What the selection holds, in words, for the bar and the card. */
  function selectionSummary(set) {
    const parts = [];
    const count = (n, one, many = `${one}s`) => n && parts.push(`${n} ${n === 1 ? one : many}`);
    const rooms = [...set.rooms].map((id) => house.rooms.find((room) => room.id === id)).filter(Boolean);
    if (rooms.length === 1 && set.rooms.size === 1 && !set.pieces.length) return rooms[0].name || "Room";
    count(rooms.length, "room");
    count(set.walls.size, "wall");
    const openings = (house.openings || []).filter((item) => set.walls.has(item.wallId)).length;
    count(openings, "door or window", "doors and windows");
    count(set.pieces.length, "piece");
    count(set.devices.size + set.fixtures.size, "outlet or fixture", "outlets and fixtures");
    return parts.join(", ");
  }

  /** The floating Arrange bar over the plan. */
  function paintArrangeBar() {
    const bar = document.querySelector("#arrange-bar");
    if (!bar) return;
    const frame = gesture ? null : selectionFrame();
    if (!frame) {
      bar.hidden = true;
      bar.dataset.key = "";
      return;
    }
    // Sit just above the build dock and any tip over it, so neither covers the other.
    window.requestAnimationFrame(() => {
      const hudBox = hud && !hud.hidden ? hud.getBoundingClientRect() : null;
      const parentBox = bar.offsetParent?.getBoundingClientRect();
      bar.style.bottom = hudBox && parentBox && hudBox.height ? `${Math.max(10, parentBox.bottom - hudBox.top + 8)}px` : "";
    });
    const summary = selectionSummary(frame.set);
    const group = picks.length ? groupOf(house, picks[0]) : null;
    const whole = group && isWholeGroup(house, group, picks);
    const canGroup = !whole && picks.filter((pick) => pick.type !== "opening").length > 1;
    const units = selectionUnits(frame.house, picks);
    const key = `${summary}|${picks.length}|${whole ? group.id : ""}|${canGroup}|${Math.round(frame.box.x1 - frame.box.x0)}|${units.length}`;
    bar.hidden = false;
    if (bar.dataset.key === key) return;
    bar.dataset.key = key;
    const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    const cmd = mac ? "⌘" : "Ctrl+";
    bar.innerHTML = `
      <span class="arrange-what" title="${escapeAttr(summary)}">${escapeHtml(summary)}</span>
      <button type="button" data-arrange="ccw" title="Turn 90° counter-clockwise (Shift+R)">⟲ 90°</button>
      <button type="button" data-arrange="cw" title="Turn 90° clockwise (R)">⟳ 90°</button>
      <label class="arrange-angle" title="Turn by any angle (counter-clockwise; use a minus for clockwise)"><input id="arrange-angle" placeholder="Turn °" inputmode="decimal" autocomplete="off" /></label>
      <button type="button" data-arrange="flip-h" title="Flip left to right (Shift+H)">⇆ Flip</button>
      <button type="button" data-arrange="flip-v" title="Flip top to bottom (Shift+V)">⇅ Flip</button>
      <button type="button" data-arrange="dup" title="Duplicate (${cmd}D)">Duplicate</button>
      <label class="arrange-angle arrange-size" title="Now ${escapeAttr(plainFeet(frame.box.x1 - frame.box.x0))} wide. Make it bigger or smaller, keeping its shape: 150% or a width like 40 ft. Or drag a corner square."><input id="arrange-size" placeholder="Size %" inputmode="decimal" autocomplete="off" /></label>
      ${whole ? `<button type="button" data-arrange="ungroup" title="Let the parts select on their own">Ungroup</button>` : canGroup ? `<button type="button" data-arrange="group" title="Keep these together: one click selects them all">Group</button>` : ""}
      ${units.length > 1 ? `<span class="arrange-break" aria-hidden="true"></span><span class="arrange-what" title="The first thing you picked stays still; the others move to line up with it.">Line up ${units.length} with the first picked:</span>${ALIGNMENTS.map((item) => `<button type="button" class="align-btn" data-align="${item.id}" title="${escapeAttr(item.label)}" aria-label="${escapeAttr(item.label)}">${alignIcon(item.id)}</button>`).join("")}` : ""}`;
    bar.querySelector('[data-arrange="ccw"]').addEventListener("click", () => rotateBy(90));
    bar.querySelector('[data-arrange="cw"]').addEventListener("click", () => rotateBy(-90));
    bar.querySelector('[data-arrange="flip-h"]').addEventListener("click", () => flipBy("horizontal"));
    bar.querySelector('[data-arrange="flip-v"]').addEventListener("click", () => flipBy("vertical"));
    bar.querySelector('[data-arrange="dup"]').addEventListener("click", duplicateBeside);
    bar.querySelector('[data-arrange="group"]')?.addEventListener("click", groupSelection);
    bar.querySelectorAll("[data-align]").forEach((button) => button.addEventListener("click", () => alignBy(button.dataset.align)));
    bar.querySelector('[data-arrange="ungroup"]')?.addEventListener("click", () => {
      const next = cloneHouse(house);
      ungroup(next, group.id);
      commit(next, house, "ungrouping");
      enteredGroup = null;
      announce("Ungrouped. Each part now selects on its own.");
      publish();
    });
    const sizeInput = bar.querySelector("#arrange-size");
    sizeInput.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      const k = sizeFactor(sizeInput.value, frame.box);
      sizeInput.value = "";
      sizeInput.blur();
      if (k) scaleBy(k);
      else announce("Type a size like 150% or a width like 40 ft.", false);
    });
    const input = bar.querySelector("#arrange-angle");
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      const value = Number(String(input.value).replace("°", "").trim());
      input.value = "";
      input.blur();
      if (Number.isFinite(value) && value) rotateBy(value);
    });
  }

  function moveLabel(measure) {
    if (!measure?.at || gesture?.kind === "wall") return null;
    return { x: measure.at.x, y: measure.at.y, text: measure.text };
  }

  function publish() {
    plan.setRoofEdges?.(mode === "build" && (tool === "solar" || tool === "roof"));
    try { paintArrangeBar(); } catch (error) { console.error(error); }
    const focus = mode === "build" && (tool === "electrical" || tool === "plumbing" || tool === "site") ? tool : null;
    const issues = evaluateRules(house);
    patchViewState({
      focus,
      issueDeviceIds: issues.filter((item) => item.target?.type === "device").map((item) => item.target.id),
      issueFixtureIds: issues.filter((item) => item.target?.type === "fixture").map((item) => item.target.id),
    });
    hud.hidden = mode !== "build";
    document.querySelector("#mode-seg").querySelectorAll("button").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
    });
    document.querySelectorAll("#tool-row button").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.tool === tool));
    });
    paintSnapButton();
    paintJoinButtons();
    document.querySelector("#undo").disabled = past.length === 0;
    document.querySelector("#redo").disabled = future.length === 0;
    paintToolOptions();
    paintInspector();
    paintTutorial();
    const overlay = mode === "build" ? makeOverlay() : null;
    plan.setOverlay(overlay);
    model.setOverlay?.(overlay);
    model.setSelection?.(mode === "build" ? picks.map((item) => ({ ...item })) : null);
    model.setSelected?.(mode === "build" && picks.length === 1 && picks[0].type === "wall" ? picks[0].id : null);
    plan.setCursor?.(mode === "build" && ["site", "wall", "room", "door", "window", "electrical", "plumbing", "scale", "skylight", "solar"].includes(tool) ? "crosshair" : "");
    paintCoach();
  }

  function nextInstruction() {
    if (mode !== "build") return "View mode. Switch to Build to draw and place.";
    const orbitNote = getViewState().view !== "plan" && document.body.dataset.orbit === "true"
      && ["electrical", "plumbing", "door", "window", "wall", "room", "site"].includes(tool)
      ? " Press Orbit when you want to look around. A click places."
      : "";
    if (lastPreview && !lastPreview.ok && (tool === "electrical" || tool === "plumbing")) return `${toolName()} ${lastPreview.reason}${orbitNote}`;
    if (tool === "electrical") {
      if (deviceKind === "panel") return `Power tool. Click a wall to place the breaker panel.${orbitNote}`;
      const name = plainPlaceLabel(deviceKind).toLowerCase();
      const where = deviceSpec(deviceKind, pumpSupply).mount === "ceiling" ? "inside a room" : "a wall";
      return `Power tool. Click ${where} to place the ${name}.${orbitNote}`;
    }
    if (tool === "plumbing") {
      if (fixtureKind === "entry") return `Water tool. Click a wall to place the water entry.${orbitNote}`;
      return `Water tool. Click a wall to place the ${fixtureSpec(fixtureKind).name.toLowerCase()}.${orbitNote}`;
    }
    const lines = {
      select: "Select tool. Drag a wall handle and it follows the cursor. The label shows the length and the angle. Tab or the card types both. Snap to grid lines it up. Drag a box on empty plan to choose several items. Hold Shift and drag to add. Shift-click adds or removes one. Delete removes the selection.",
      wall: "Wall tool. Drag to draw a wall. The label shows the length and the angle. Tab types both. It lands where you let go.",
      room: "Room tool. Drag a rectangle.",
      door: "Door tool. Click a wall to place a door.",
      window: "Window tool. Click a wall to place a window.",
      erase: "Delete tool. Click something to remove it.",
      site: "Site tool. Click the lot to place the item under the pointer.",
      scale: "Scale tool. Click to drop a person, bed, sofa, table, or car, so you can judge how big a room is. Use Select to drag it.",
    };
    return `${lines[tool] || "Build mode."}${orbitNote}`;
  }

  function toolName() {
    if (tool === "electrical") return "Power tool.";
    if (tool === "plumbing") return "Water tool.";
    return "";
  }


  function guideProgress() {
    if (house.sample || getViewState().guideSkipped || mode !== "build") return null;
    const done = {
      room: (house.rooms || []).some((room) => (room.polygon || []).length >= 3 && !room.outdoor),
      door: (house.openings || []).some((item) => item.type === "door"),
      panel: !!house.electrical?.panel,
      outlet: (house.electrical?.devices || []).some((item) => !item.ghost && ["receptacle", "gfci", "wr-receptacle"].includes(item.kind)),
      sink: (house.plumbing?.fixtures || []).some((item) => !item.ghost && item.kind === "kitchen-sink"),
    };
    const steps = GUIDE_STEPS.map((step) => ({ ...step, done: !!done[step.id] }));
    const next = steps.find((step) => !step.done) || null;
    return { steps, next, complete: !next };
  }

  function scheduleGuideHide() {
    if (guideHideTimer) return;
    guideHideTimer = window.setTimeout(() => {
      guideHideTimer = 0;
      if (!guideProgress()?.complete) return;
      patchViewState({ guideSkipped: true });
      coachKey = "";
      paintCoach();
    }, 4200);
  }

  function paintCoach() {
    const line = document.querySelector("#coach-line");
    const list = document.querySelector("#history-list");
    if (!line) return;
    const progress = guideProgress();
    const next = nextInstruction();
    const guideKey = !progress
      ? ""
      : progress.complete
        ? "done"
        : `${progress.steps.map((step) => (step.done ? "1" : "0")).join("")}:${progress.next.id}`;
    const key = `${guideKey}|${next}|${history.join("\n")}`;
    if (key === coachKey) return;
    coachKey = key;
    const summary = document.querySelector("#guide-card summary");
    if (summary) summary.textContent = progress && !progress.complete ? `Guide · ${progress.next.next}` : "Guide";
    const pill = document.querySelector("#guide-toggle");
    if (pill) pill.textContent = progress && !progress.complete ? `Guide · ${progress.next.next}` : "Guide";
    line.replaceChildren();
    if (progress?.complete) {
      const strong = document.createElement("strong");
      strong.textContent = "All five steps are done.";
      line.append(strong, " ");
      scheduleGuideHide();
    } else if (progress) {
      const strong = document.createElement("strong");
      strong.textContent = `Next: ${progress.next.next}`;
      const skip = document.createElement("button");
      skip.type = "button";
      skip.className = "coach-skip";
      skip.textContent = "Skip guide";
      skip.addEventListener("click", () => {
        patchViewState({ guideSkipped: true });
        coachKey = "";
        paintCoach();
      });
      const steps = document.createElement("ol");
      steps.className = "guide-steps";
      for (const step of progress.steps) {
        const item = document.createElement("li");
        item.className = step.done ? "is-done" : step.id === progress.next.id ? "is-next" : "";
        item.textContent = step.label;
        steps.append(item);
      }
      line.append(strong, " ", skip, " ", steps, " ");
    }
    line.append(document.createTextNode(next));
    if (!list) return;
    list.replaceChildren();
    for (const item of history) {
      const row = document.createElement("li");
      row.textContent = item;
      list.append(row);
    }
  }

  function announce(text, undo = true, action = null) {
    if (!text) return;
    if (lockNote) {
      text = `${text} ${lockNote}`;
      lockNote = "";
    }
    history.unshift(text);
    if (history.length > 12) history.length = 12;
    coachKey = "";
    document.dispatchEvent(new CustomEvent("app-toast", { detail: { text, undo, action } }));
    paintCoach();
  }

  function paintToolOptions() {
    const box = document.querySelector("#tool-options");
    setOptionsOpen(optionsOpen);
    document.querySelector("#options-toggle")?.setAttribute("aria-expanded", String(optionsOpen));
    if (tool === "door" || tool === "window") catalogItem();
    const rates = laborAssumption(house);
    const pipeRates = plumbingLabor(house);
    const ghostCount = (house.electrical?.devices || []).filter((item) => item.ghost).length;
    const fixtureGhosts = (house.plumbing?.fixtures || []).filter((item) => item.ghost).length;
    const key = `${tool === "site" ? `${improveUi.lotBusy}|${improveUi.lotNote}|${house.site?.label || ""}|` : ""}${mode}|${tool}|${selection?.type || ""}|${selection?.id || ""}|${catalogId}|${roomShape}|${roomKind}|${greenhouseWarm}|${wallRatio}|${figureKind}|${guidesOn}|${deviceKind}|${pumpSupply}|${rates.perDevice}|${rates.panel}|${rates.perFoot}|${ghostCount}|${fixtureKind}|${fixtureGhosts}|${pipeRates.perFixture}|${house.plumbing?.supplyMethod || "manifold"}|${siteKind}|${siteGhosts.map((item) => item.kind).join(",")}|${house.site?.well?.kind || ""}|${house.site?.septic?.kind || ""}|${suggestNote}|${panelGhost ? "panel" : ""}|${suggestKind || ""}|${templateId}|${templateTurns}|${furnishKind}|${columnSize}|${columnShape}|${columnRow}|${columnSpacing}|${roofBuilding}|${tool === "solar" || tool === "roof" ? `${houseStamp(house)}|${JSON.stringify(solarUi)}|${getViewState().phase}|${getViewState().layers?.future}` : ""}`;
    syncReviewPreview();
    if (tool === "improve") {
      const improveKey = `improve|${houseStamp(house)}|${[...improveUi.shown].join(",")}|${[...improveUi.dismissed].join(",")}|${improveUi.open}|${improveUi.showDismissed}|${improveUi.lotBusy}|${improveUi.lotNote}|${getViewState().phase}|${getViewState().layers?.future}`;
      if (improveKey === optionsKey && box.childElementCount) return;
      optionsKey = improveKey;
      paintImproveOptions(box);
      return;
    }
    if (tool === "foundation") {
      const panelKey = `foundation|${houseStamp(house)}|${foundationUi.open}`;
      if (panelKey === optionsKey && box.childElementCount) return;
      optionsKey = panelKey;
      paintFoundationOptions(box);
      return;
    }
    if (tool === "export") {
      const panelKey = `export|${houseStamp(house)}|${exportUi.showGaps}|${exportUi.view}|${exportUi.open}`;
      if (panelKey === optionsKey && box.childElementCount) return;
      optionsKey = panelKey;
      paintExportOptions(box);
      return;
    }
    if (tool === "brief" || tool === "warmth") {
      const sel = selection?.type === "room" ? selection.id : "";
      const panelKey = `${tool}|${houseStamp(house)}|${sel}|${JSON.stringify(tool === "brief" ? briefUi : warmthUi)}`;
      if (panelKey === optionsKey && box.childElementCount) return;
      optionsKey = panelKey;
      if (tool === "brief") paintBriefOptions(box);
      else paintWarmthOptions(box);
      return;
    }
    if (key === optionsKey && box.childElementCount) {
      box.querySelector("[data-warn]")?.replaceChildren(document.createTextNode(warnings[0]?.message || ""));
      return;
    }
    optionsKey = key;
    if (tool === "solar") {
      paintSolarOptions(box);
      return;
    }
    if (tool === "roof") {
      paintRoofOptions(box);
      return;
    }
    if (tool === "templates") {
      paintTemplateOptions(box);
      return;
    }
    if (tool === "furnish") {
      paintFurnishOptions(box);
      return;
    }
    if (tool === "column") {
      paintColumnOptions(box);
      return;
    }
    if (tool === "electrical") {
      paintElectricalOptions(box, rates);
      return;
    }
    if (tool === "plumbing") {
      paintPlumbingOptions(box, pipeRates);
      return;
    }
    if (tool === "site") {
      box.innerHTML = `${siteOptionsHtml(siteKind, siteGhosts)}<section class="opt-section"><p class="opt-label">Your lot</p>${lotFinderHtml()}</section>`;
      wireLotFinder(box);
      box.querySelectorAll("[data-site]").forEach((button) => {
        button.addEventListener("click", () => {
          siteKind = button.dataset.site;
          optionsKey = "";
          publish();
        });
      });
      box.querySelector("#suggest-site")?.addEventListener("click", startSiteSuggest);
      box.querySelector("#accept-all-site")?.addEventListener("click", () => acceptSiteGhosts(siteGhosts.map((item) => item.kind)));
      box.querySelectorAll("[data-accept-site]").forEach((button) => {
        button.addEventListener("click", () => acceptSiteGhosts([button.dataset.acceptSite]));
      });
      box.querySelectorAll("[data-skip-site]").forEach((button) => {
        button.addEventListener("click", () => skipSiteGhosts([button.dataset.skipSite]));
      });
      return;
    }
    if (tool === "skylight") {
      box.innerHTML = `
        <section class="opt-section">
          <p class="opt-label">VELUX FS fixed skylight (rough opening)</p>
          <div class="swatch-row">${SKYLIGHT_MODELS.map((item) => `<button type="button" class="chip" data-skylight-size="${item.id}" aria-pressed="${item.id === skylightModelId}">${modelLabel(item.id)}</button>`).join("")}</div>
          <p class="fine opt-hint">Click inside a room. It sits on the roof face above, the long way down the slope, with a shaft down to the ceiling.</p>
        </section>`;
      box.querySelectorAll("[data-skylight-size]").forEach((button) => {
        button.addEventListener("click", () => {
          skylightModelId = button.dataset.skylightSize;
          publish();
        });
      });
      return;
    }
    if (tool === "scale") {
      const figure = scaleFigure(figureKind);
      const size = `${formatFeetFine(figure.width).construction} × ${formatFeetFine(figure.depth).construction}${figure.kind === "person" ? ", 5 ft 9 in tall" : ""}`;
      box.innerHTML = `
        <section class="opt-section">
          <p class="opt-label">Scale figure</p>
          <div class="swatch-row">${SCALE_FIGURES.map((item) => `<button type="button" class="chip" data-figure="${item.kind}" aria-pressed="${item.kind === figureKind}"><span aria-hidden="true">${item.icon}</span>${item.label}</button>`).join("")}</div>
          <p class="fine opt-hint">${figure.label}: ${size}. Click the plan or the 3D floor to drop one. They're only for judging size and don't count in the cost.</p>
        </section>`;
      return;
    }
    if (tool === "wall" || tool === "room") {
      const note = assemblyById[assemblyId]?.note || "";
      const isRoom = tool === "room";
      const shapes = isRoom ? ROOM_SHAPES : WALL_RATIOS;
      const current = isRoom ? roomShape : wallRatio;
      const chosen = shapeChoice(shapes, current);
      const hint = isRoom
        ? (chosen
          ? `Rooms you drag keep ${chosen.label === "Square" ? "a square shape" : `${chosen.label} (${chosen.value.toFixed(3).replace(/0+$/, "").replace(/\.$/, "")} : 1)`}, measured inside the walls. Drag the long side and the short side follows.`
          : "Drag any size.")
        : (chosen
          ? (chosen.id === "1-1"
            ? "Start on a wall end. The new wall matches that wall's length."
            : `Start on a wall end. The new wall is ${chosen.label} × that wall, or that wall ÷ ${chosen.label}, whichever is nearer your cursor.`)
          : "Drag any length.");
      const typeHtml = isRoom ? `
        <section class="opt-section">
          <p class="opt-label">Room type</p>
          <div class="swatch-row">
            <button type="button" class="chip" data-room-kind="room" aria-pressed="${roomKind === "room"}">Room</button>
            <button type="button" class="chip" data-room-kind="greenhouse" aria-pressed="${roomKind === "greenhouse"}">🌱 Greenhouse</button>
          </div>
          ${roomKind === "greenhouse" ? `<div class="swatch-row">
            <button type="button" class="chip" data-greenhouse-warm="false" aria-pressed="${!greenhouseWarm}">Unheated sunspace</button>
            <button type="button" class="chip" data-greenhouse-warm="true" aria-pressed="${greenhouseWarm}">Heated, inside the house</button>
          </div>
          <p class="fine opt-hint">Glass walls in a timber frame and a glass roof that slopes down to the south at the sun angle. A wall it shares with the house stays as it is. Drag its walls or type a size on its card to resize.</p>` : ""}
        </section>` : "";
      box.innerHTML = `${typeHtml}
        <section class="opt-section"${isRoom && roomKind === "greenhouse" ? " hidden" : ""}>
          <p class="opt-label">Wall type</p>
          <div class="swatch-row">${assemblies.map((item) => `<button type="button" class="chip" data-assembly="${item.id}" aria-pressed="${item.id === assemblyId}"><span class="swatch" style="background:${item.swatch}"></span>${item.short}</button>`).join("")}
            <button type="button" class="info-btn" id="assembly-info" aria-expanded="false" aria-label="About this wall type">i</button>
          </div>
          <p id="assembly-note" class="info-note" hidden>${note}</p>
        </section>
        <section class="opt-section">
          <p class="opt-label">${isRoom ? "Shape" : "Length from the wall you start on"}</p>
          <div class="swatch-row" id="shape-row">${shapes.map((item) => `<button type="button" class="chip" data-shape="${item.id}" aria-pressed="${item.id === current}"${item.title ? ` title="${escapeAttr(item.title)}"` : ""}>${item.label}</button>`).join("")}</div>
          <p class="fine opt-hint">${hint}</p>
        </section>
        <button type="button" class="adv-toggle" id="advanced-toggle" aria-expanded="${advancedOn}" aria-controls="adv-shell"><span>More options</span><span class="chev" aria-hidden="true">›</span></button>
        <div class="adv-shell${advancedOn ? " is-open" : ""}" id="adv-shell">
          <div class="adv-inner">
            <div class="option-line">
              <label>Snap step <select id="grid-size"><option value="0.08333333333333333">1 in</option><option value="0.25">3 in</option><option value="0.5">6 in</option><option value="1">12 in</option>${BAYS.filter((bay) => bay.feet).map((bay) => `<option value="${bay.feet}">${bay.label} bay</option>`).join("")}</select></label>
              <button type="button" id="guides-toggle" class="chip" aria-pressed="${guidesOn}">Proportion guides</button>
            </div>
            <p class="fine opt-hint">Snap step is how far wall ends move when Snap to grid is on. A bay step (jian, kan, ken) draws that bay grid on the plan. Proportion guides outline the selected room's nearest ratio.</p>
          </div>
        </div>
        ${warnings[0]?.message ? `<p class="warn-line" data-warn>${warnings[0].message}</p>` : `<p class="warn-line" data-warn hidden></p>`}`;
      box.querySelector("#grid-size").value = String(grid);
      box.querySelector("#advanced-toggle")?.addEventListener("click", () => {
        // Open in place so the panel grows smoothly instead of being redrawn.
        advancedOn = !advancedOn;
        box.querySelector("#adv-shell")?.classList.toggle("is-open", advancedOn);
        box.querySelector("#advanced-toggle")?.setAttribute("aria-expanded", String(advancedOn));
      });
      return;
    }
    if (tool === "door" || tool === "window") {
      let kind = tool === "window" ? "window" : "door";
      let selectedOpening = null;
      if (selection?.type === "opening") {
        const found = house.openings.find((item) => item.id === selection.id);
        if (tool !== "door" && tool !== "window") {
          selectedOpening = found;
          kind = found?.type === "window" ? "window" : "door";
        } else if (found?.type === tool) {
          selectedOpening = found;
          kind = tool;
        }
      }
      const draft = selectedOpening || { ...catalogItem(), ...(draftSize[kind] || {}) };
      const choices = catalogForTool(kind);
      const hint = selectedOpening
        ? `Selected ${kind}. Header ${selectedOpening.header?.label || "placeholder"}. ${selectedOpening.header?.note || ""}`
        : "Drag along a wall. The opening snaps and stays off the corners.";
      box.innerHTML = `
        <div class="swatch-row">${choices.map((item) => `<button type="button" class="chip" data-opening="${item.id}" aria-pressed="${item.id === (selectedOpening ? "" : catalogId)}">${item.name}</button>`).join("")}
          <button type="button" class="info-btn" id="assembly-info" aria-expanded="false" aria-label="About this opening">i</button>
        </div>
        <div class="option-line">
          <label>Width <input id="open-width" type="number" min="1" max="16" step="0.5" value="${draft.width}" /> ft</label>
          <label>Height <input id="open-height" type="number" min="1" max="10" step="0.1" value="${draft.height}" /> ft</label>
          ${kind === "window" ? `<label>Sill <input id="open-sill" type="number" min="0" max="8" step="0.1" value="${draft.sill || 0}" /> ft</label>` : ""}
          <span class="opening-preview" aria-hidden="true"><span style="width:${Math.min(80, draft.width * 8)}%"></span></span>
        </div>
        <p id="assembly-note" class="info-note" hidden>${hint}</p>
        ${warnings[0]?.message ? `<p class="warn-line" data-warn>${warnings[0].message}</p>` : `<p class="warn-line" data-warn hidden></p>`}`;
      return;
    }
    box.innerHTML = `<p class="fine">Drag a wall handle and it follows the cursor. Snap to grid lines it up. Tidy up shape squares the selection.</p>`;
  }

  function onHudClick(event) {
    const kindChip = event.target.closest("button[data-room-kind]");
    if (kindChip) {
      roomKind = kindChip.dataset.roomKind;
      optionsKey = "";
      announce(roomKind === "greenhouse" ? "Greenhouse: drag a rectangle. Glass walls, glass roof facing the sun." : "Room: drag a rectangle.", false);
      publish();
      return;
    }
    const warmChip = event.target.closest("button[data-greenhouse-warm]");
    if (warmChip) {
      greenhouseWarm = warmChip.dataset.greenhouseWarm === "true";
      optionsKey = "";
      publish();
      return;
    }
    const assembly = event.target.closest("button[data-assembly]");
    if (assembly) {
      assemblyId = assembly.dataset.assembly;
      assemblyExplicit = true;
      optionsKey = "";
      if (selection?.type === "wall") commit(syncRooms(setWallAssembly(house, selection.id, assemblyId)));
      publish();
      return;
    }
    const opening = event.target.closest("button[data-opening]");
    if (opening) {
      catalogId = opening.dataset.opening;
      const item = openingItems.find((entry) => entry.id === catalogId);
      tool = item.type === "window" ? "window" : "door";
      draftSize[item.type] = { width: item.width, height: item.height, sill: item.sill || 0 };
      optionsKey = "";
      publish();
      return;
    }
    const info = event.target.closest("#assembly-info");
    if (info) {
      const note = document.querySelector("#assembly-note");
      if (note) {
        note.hidden = !note.hidden;
        info.setAttribute("aria-expanded", String(!note.hidden));
      }
      return;
    }
    if (event.target.closest("#align-toggle")) {
      alignOn = !alignOn;
      try {
        localStorage.setItem("house-builder.alignSnap", alignOn ? "on" : "off");
      } catch {
        // Private mode: it still works for this visit.
      }
      paintSnapButton();
      announce(alignOn
        ? "Align snap is on. A corner you drag clicks onto the edges of other rooms, walls, and pictures, or to the same width or depth, with a line to show it. Hold Ctrl (⌘ on Mac) to drag freely."
        : "Align snap is off.", false);
      return;
    }
    if (event.target.closest("#snap-toggle")) {
      snapOn = !snapOn;
      paintSnapButton();
      announce(snapOn
        ? `Snap to grid is on. Ends line up to ${snapInches()}, to a nearby wall, or to a square corner. Hold Shift to snap for one drag.`
        : "Snap is off. The wall end follows your cursor.", false);
      return;
    }
    const join = event.target.closest("#join-mode [data-join]");
    if (join) {
      clipOn = join.dataset.join === "clip";
      paintJoinButtons();
      announce(clipOn
        ? "Clip on. Walls you drop onto another wall become one piece, and dragging a wall brings its clipped walls along. Hold Option for the other way."
        : "Lay on. Walls you drop onto another wall touch but stay separate, and dragging a wall pulls it off its clips. Hold Option for the other way.", false);
      return;
    }
    if (event.target.closest("#tidy-shape")) {
      tidySelection();
      return;
    }
    const figureButton = event.target.closest("button[data-figure]");
    if (figureButton) {
      figureKind = figureButton.dataset.figure;
      optionsKey = "";
      publish();
      return;
    }
    const shape = event.target.closest("button[data-shape]");
    if (shape) {
      const list = tool === "room" ? ROOM_SHAPES : WALL_RATIOS;
      const item = list.find((entry) => entry.id === shape.dataset.shape);
      if (tool === "room") roomShape = shape.dataset.shape;
      else wallRatio = shape.dataset.shape;
      optionsKey = "";
      publish();
      if (item) {
        const text = item.id === "free"
          ? (tool === "room" ? "Rooms are free size again." : "Walls are free length again.")
          : (tool === "room" ? `Rooms now keep ${item.label}.` : `New walls now use ${item.label} from the wall they start on.`);
        announce(text, false);
      }
      return;
    }
    if (event.target.closest("#guides-toggle")) {
      guidesOn = !guidesOn;
      optionsKey = "";
      publish();
    }
  }

  /** Option flips Lay on / Clip on. A pointer event says for itself whether Option is down, so a missed key-up can't leave it stuck. */
  function clipping(event) {
    const option = event && typeof event.altKey === "boolean" ? event.altKey : altHeld;
    return clipOn !== option;
  }

  function paintJoinButtons() {
    const on = clipping();
    for (const button of document.querySelectorAll("#join-mode [data-join]")) {
      button.setAttribute("aria-pressed", String((button.dataset.join === "clip") === on));
    }
  }

  function paintSnapButton() {
    const button = document.querySelector("#snap-toggle");
    if (!button) return;
    button.setAttribute("aria-pressed", String(snapOn || shiftHeld));
    document.querySelector("#align-toggle")?.setAttribute("aria-pressed", String(alignOn));
  }

  function tidySelection() {
    const ids = new Set();
    for (const pick of picks) {
      if (pick.type === "wall") ids.add(pick.id);
      if (pick.type === "room") {
        const room = (house.rooms || []).find((item) => item.id === pick.id);
        for (const id of wallsTouchingRoom(house, room)) ids.add(id);
      }
    }
    if (!ids.size) {
      announce("Select a wall or a room, then tidy the shape.", false);
      return;
    }
    const changed = commit(syncRooms(tidyHouse(house, [...ids])), house, "tidying the shape");
    if (!changed) announce("Those walls are already tidy.", false);
    else announce("Tidied the shape. Lengths use 3 inch steps, and near-square corners are square.");
  }

  function readOpeningFields() {
    const width = Number(document.querySelector("#open-width")?.value);
    const height = Number(document.querySelector("#open-height")?.value);
    const sillField = document.querySelector("#open-sill");
    const sill = sillField ? Number(sillField.value) : 0;
    if (!(width > 0) || !(height > 0)) return null;
    return { width, height, sill };
  }

  function onHudChange(event) {
    if (event.target.id === "grid-size") {
      grid = Number(event.target.value);
      plan.setBayGrid?.(grid >= 4 ? grid : 0);
    }
    if (event.target.id === "open-width" || event.target.id === "open-height" || event.target.id === "open-sill") {
      applyOpeningFields();
    }
    publish();
  }

  function onHudInput(event) {
    if (event.target.id !== "open-width" && event.target.id !== "open-height" && event.target.id !== "open-sill") return;
    const fields = readOpeningFields();
    if (!fields) return;
    const kind = tool === "window" || (selection?.type === "opening" && house.openings.find((item) => item.id === selection.id)?.type === "window")
      ? "window"
      : "door";
    draftSize[kind] = fields;
    const preview = document.querySelector(".opening-preview span");
    if (preview) preview.style.width = `${Math.min(80, fields.width * 8)}%`;
    if (hoverPlace) plan.setOverlay(makeOverlay());
  }

  function applyOpeningFields() {
    const fields = readOpeningFields();
    if (!fields) return;
    if (selection?.type === "opening") {
      const result = resizeOpening(house, selection.id, fields);
      if (result.warnings.length) warnings = result.warnings;
      else commit(result.house);
      return;
    }
    const kind = tool === "window" ? "window" : "door";
    draftSize[kind] = fields;
  }

  function syncSelectionLayout() {
    const panel = document.querySelector("#layer-panel");
    const fold = document.querySelector("#layer-fold");
    const showing = !inspector.hidden;
    panel.classList.toggle("showing-selection", showing);
    const key = !showing
      ? ""
      : picks.length > 1
        ? `multi:${picks.map((item) => `${item.type}:${item.id}`).join("|")}`
        : `${selection?.type}:${selection?.id}`;
    // The selection card is its own glass card now, so the layer list stays open.
    // Hide it with the panel's Layers button instead.
    fold.open = true;
    foldedFor = showing ? key : "";
    document.dispatchEvent(new CustomEvent("house-selection", { detail: { showing } }));
  }

  function startSuggest(kind) {
    suggestKind = kind;
    suggestPreview = null;
    optionsOpen = true;
    optionsKey = "";
    const note = suggestionNote(house);
    if (note) {
      suggestNote = note;
      panelGhost = null;
      announce(note, false);
      publish();
      return;
    }
    const next = cloneHouse(house);
    let committed = false;
    let shown = 0;
    if (kind === "electrical") {
      const ghosts = suggestPlacements(next);
      next.electrical.devices = next.electrical.devices.filter((item) => !item.ghost);
      next.electrical.devices.push(...ghosts);
      const rawPanel = suggestPanel(next);
      const panelPreview = rawPanel ? previewPlacement(next, rawPanel, { system: "electrical", kind: "panel" }) : null;
      panelGhost = panelPreview?.ok ? { ...panelPreview, kind: "panel" } : null;
      shown = ghosts.length + (panelGhost ? 1 : 0);
      suggestNote = shown ? "" : (ghosts.note || "Nothing new to suggest.");
      if (ghosts.length) {
        commit(next);
        committed = true;
      }
    } else {
      const ghosts = suggestFixtures(next);
      next.plumbing.fixtures = next.plumbing.fixtures.filter((item) => !item.ghost);
      next.plumbing.fixtures.push(...ghosts);
      panelGhost = null;
      shown = ghosts.length;
      suggestNote = shown ? "" : (ghosts.note || "Nothing new to suggest.");
      if (ghosts.length) {
        commit(next);
        committed = true;
      }
    }
    announce(suggestNote || `Showing ${shown} suggestions. Accept the ones you want.`, committed);
    publish();
  }

  function acceptPanelGhost(announceIt = true) {
    if (!panelGhost) return;
    const next = cloneHouse(house);
    next.electrical.panel = {
      id: "panel-main",
      x: panelGhost.x,
      y: panelGhost.y,
      wallId: panelGhost.wallId,
      offset: panelGhost.offset,
      height: 5,
      phase: panelGhost.phase || "phase1",
    };
    panelGhost = null;
    choose({ type: "panel", id: "panel" });
    commit(next);
    if (announceIt) announce("Placed breaker panel from the suggestion.");
  }

  function acceptAllSuggestions() {
    const next = cloneHouse(house);
    if (suggestKind === "electrical") {
      next.electrical.devices = next.electrical.devices.map((item) => (item.ghost ? { ...item, ghost: false } : item));
      if (panelGhost) {
        next.electrical.panel = {
          id: "panel-main",
          x: panelGhost.x,
          y: panelGhost.y,
          wallId: panelGhost.wallId,
          offset: panelGhost.offset,
          height: 5,
          phase: panelGhost.phase || "phase1",
        };
        panelGhost = null;
      }
    } else {
      next.plumbing.fixtures = next.plumbing.fixtures.map((item) => (item.ghost ? { ...item, ghost: false } : item));
    }
    suggestKind = null;
    suggestNote = "";
    commit(next);
    announce("Accepted the suggestions.");
  }

  function nearRing(point, ring, limit) {
    if (!point || !(ring || []).length) return false;
    if (pointInRing(point, ring)) return true;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const a = ring[j];
      const b = ring[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len2 = dx * dx + dy * dy || 1;
      const t = Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / len2));
      if (Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t)) <= limit) return true;
    }
    return false;
  }

  function issuesForRoom(room) {
    const ring = room.polygon || [];
    const wallIds = new Set((house.walls || []).filter((wall) => {
      const mid = { x: (wall.start.x + wall.end.x) / 2, y: (wall.start.y + wall.end.y) / 2 };
      return nearRing(mid, ring, (wall.thickness || 1) + 0.8);
    }).map((wall) => wall.id));
    const rank = { blocker: 0, warning: 1, tip: 2 };
    return warnings.filter((item) => {
      if (item.target?.type === "room" && item.target.id === room.id) return true;
      if (item.target?.type === "wall" && wallIds.has(item.target.id)) return true;
      return !!(item.point && nearRing(item.point, ring, 1.5));
    }).sort((a, b) => (rank[a.severity] ?? 1) - (rank[b.severity] ?? 1));
  }

  function showFinding(finding) {
    if (!finding) return;
    const point = finding.point;
    if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
      plan.focus(point.x, point.y);
      model.focus?.(point.x, point.y);
    }
    if (finding.target?.type && finding.target.type !== "house" && finding.target.id) {
      choose({ type: finding.target.type, id: finding.target.id });
    } else if (point) {
      const room = (house.rooms || []).find((item) => inside(point, item.polygon || []));
      if (room) choose({ type: "room", id: room.id });
    }
    const how = finding.fix?.explain || "Select the highlighted item and change it with the tool named on its card.";
    announce(`${finding.title}. ${finding.why || ""} How to fix it: ${how}`, false);
    publish();
  }

  function runFindingFix(finding) {
    if (!finding) return;
    if (!finding.fix?.id || finding.fix.id === "show-wall") {
      showFinding(finding);
      return;
    }
    if (finding.fix.id === "guide-door") {
      tool = "door";
      optionsOpen = true;
      optionsKey = "";
      document.dispatchEvent(new CustomEvent("prefer-place"));
      announce(finding.fix.explain || "Door tool. Click a wall to add a door.", false);
      publish();
      return;
    }
    if (finding.fix.id === "guide-outlets") {
      startSuggest("electrical");
      return;
    }
    if (finding.fix.id === "pick-material") {
      choose({ type: "wall", id: finding.target.id });
      publish();
      const field = inspector.querySelector("#wall-material");
      if (field) {
        field.classList.add("flash-field");
        field.focus();
        field.scrollIntoView({ block: "nearest", behavior: "smooth" });
        window.setTimeout(() => field.classList.remove("flash-field"), 2400);
      }
      announce(finding.fix.explain, false);
      return;
    }
    if (finding.fix.id === "select-other-wall") {
      const other = house.walls.find((item) => item.id === finding.fix.wallId);
      if (!other) return;
      plan.focus((other.start.x + other.end.x) / 2, (other.start.y + other.end.y) / 2);
      choose({ type: "wall", id: other.id });
      announce(finding.fix.result, false);
      publish();
      return;
    }
    const next = applyFix(house, finding);
    if (!next) {
      showFinding(finding);
      return;
    }
    const result = finding.fix.result || finding.fix.explain || finding.title;
    commit(next, null, finding.fix.undo || result);
    announce(result);
    publish();
  }

  function bindFindingFixes(box) {
    box.querySelectorAll("[data-fix-finding]").forEach((button) => {
      button.addEventListener("click", () => {
        runFindingFix(warnings.find((item) => item.id === button.dataset.fixFinding));
      });
    });
  }

  function setSuggestPreview(id) {
    suggestPreview = id || null;
    const overlay = makeOverlay();
    plan.setOverlay(overlay);
    model.setOverlay?.(overlay);
    document.querySelectorAll("[data-preview-id]").forEach((row) => {
      row.classList.toggle("is-preview", row.dataset.previewId === suggestPreview);
    });
  }

  function suggestHtml() {
    const items = suggestKind === "electrical"
      ? (house.electrical?.devices || []).filter((item) => item.ghost)
      : suggestKind === "plumbing"
        ? (house.plumbing?.fixtures || []).filter((item) => item.ghost)
        : [];
    const groups = groupByRoom(items, house.rooms);
    const panelRow = panelGhost
      ? `<div class="suggest-row${suggestPreview === "panel" ? " is-preview" : ""}" data-preview-id="panel"><button type="button" class="suggest-label">Breaker panel</button><button type="button" class="hud-pill" data-accept-panel>Accept</button><button type="button" class="hud-pill" data-skip-panel>Skip</button></div>`
      : "";
    if (!groups.length && !panelRow) return `<p class="fine">${escapeAttr(suggestNote || "Nothing new to suggest.")}</p>`;
    return `<div class="suggest-list">
      <div class="suggest-head"><strong>Suggestions</strong><button type="button" class="hud-pill pill-primary" data-accept-all>Accept all</button></div>
      ${panelRow}
      ${groups.map((group) => {
        const label = groups.length > 1 ? `${group.name} · ${group.label}` : group.label;
        return `<div class="suggest-row${suggestPreview === group.id ? " is-preview" : ""}" data-preview-id="${escapeAttr(group.id)}"><button type="button" class="suggest-label">${escapeAttr(label)}</button>
        <button type="button" class="hud-pill" data-accept-room="${escapeAttr(group.id)}">Accept</button>
        <button type="button" class="hud-pill" data-skip-room="${escapeAttr(group.id)}">Skip</button></div>`;
      }).join("")}
      ${suggestNote ? `<p class="fine">${escapeAttr(suggestNote)}</p>` : ""}
    </div>`;
  }

  function bindSuggest(box) {
    box.querySelectorAll("[data-accept-room]").forEach((button) => {
      button.addEventListener("click", () => acceptSuggestRoom(button.dataset.acceptRoom));
    });
    box.querySelectorAll("[data-skip-room]").forEach((button) => {
      button.addEventListener("click", () => skipSuggestRoom(button.dataset.skipRoom));
    });
    box.querySelectorAll("[data-accept-all]").forEach((button) => {
      button.addEventListener("click", acceptAllSuggestions);
    });
    box.querySelectorAll("[data-accept-panel]").forEach((button) => {
      button.addEventListener("click", () => acceptPanelGhost());
    });
    box.querySelectorAll("[data-skip-panel]").forEach((button) => {
      button.addEventListener("click", () => {
        panelGhost = null;
        optionsKey = "";
        announce("Skipped the breaker panel.", false);
        publish();
      });
    });
    box.querySelectorAll("[data-preview-id]").forEach((row) => {
      const id = row.dataset.previewId;
      row.addEventListener("pointerenter", () => setSuggestPreview(id));
      row.addEventListener("pointerleave", (event) => {
        if (row.contains(event.relatedTarget)) return;
        if (suggestPreview === id) setSuggestPreview(null);
      });
      row.querySelector(".suggest-label")?.addEventListener("click", () => {
        setSuggestPreview(suggestPreview === id ? null : id);
      });
    });
  }

  function acceptSuggestRoom(roomId) {
    const next = cloneHouse(house);
    const list = suggestKind === "electrical" ? next.electrical.devices : next.plumbing.fixtures;
    for (const item of list) {
      if (item.ghost && item.roomId === roomId) item.ghost = false;
    }
    commit(next);
    publish();
  }

  function skipSuggestRoom(roomId) {
    const next = cloneHouse(house);
    if (suggestKind === "electrical") {
      next.electrical.devices = next.electrical.devices.filter((item) => !(item.ghost && item.roomId === roomId));
    } else {
      next.plumbing.fixtures = next.plumbing.fixtures.filter((item) => !(item.ghost && item.roomId === roomId));
    }
    commit(next);
    publish();
  }

  function paintPlumbingOptions(box, rates) {
    const groups = [...new Set(FIXTURE_OPTIONS.map((item) => item.group))];
    const options = groups.map((group) => `<optgroup label="${group}">${FIXTURE_OPTIONS.filter((item) => item.group === group).map((item) => `<option value="${item.id}" ${item.id === fixtureKind ? "selected" : ""}>${item.label}</option>`).join("")}</optgroup>`).join("");
    const spec = fixtureKind === "entry" ? null : fixtureSpec(fixtureKind);
    box.innerHTML = `
      <div class="option-line">
        <label>Place <select id="fixture-kind" class="pill-select">${options}</select></label>
        <button type="button" class="hud-pill" id="suggest-fixtures">Suggest placements</button>
      </div>
      <p class="fine">${escapeAttr(spec?.name || "Click the water entry, where the main shutoff goes.")} Pipe stays out of hempcrete and rammed earth. An exterior wall can take a furred chase. A plumber and the inspector need to confirm that.</p>
      ${suggestKind === "plumbing" ? suggestHtml() : ""}`;
    box.querySelector("#fixture-kind").addEventListener("change", (event) => {
      fixtureKind = event.target.value;
      publish();
    });
    box.querySelector("#suggest-fixtures").addEventListener("click", () => startSuggest("plumbing"));
    box.querySelector("#accept-fixtures")?.addEventListener("click", () => acceptFixtures());
    box.querySelector("#dismiss-fixtures")?.addEventListener("click", () => dismissFixtures());
    bindSuggest(box);
  }

  function acceptFixtures(onlyId = null) {
    const next = cloneHouse(house);
    next.plumbing.fixtures = next.plumbing.fixtures.map((item) => {
      if (!item.ghost) return item;
      if (onlyId && item.id !== onlyId) return item;
      return { ...item, ghost: false };
    });
    if (onlyId) choose({ type: "fixture", id: onlyId });
    commit(next);
    publish();
  }

  function dismissFixtures(onlyId = null) {
    const next = cloneHouse(house);
    next.plumbing.fixtures = next.plumbing.fixtures.filter((item) => !item.ghost || (onlyId && item.id !== onlyId));
    if (onlyId && selection?.id === onlyId) choose(null);
    commit(next);
    publish();
  }

  function paintElectricalOptions(box, rates) {
    const groups = [...new Set(PLACE_OPTIONS.map((item) => item.group))];
    const options = groups.map((group) => `<optgroup label="${group}">${PLACE_OPTIONS.filter((item) => item.group === group).map((item) => `<option value="${item.id}" ${item.id === deviceKind ? "selected" : ""}>${item.label}</option>`).join("")}</optgroup>`).join("");
    const spec = deviceKind === "panel" ? null : deviceSpec(deviceKind, pumpSupply);
    box.innerHTML = `
      <div class="option-line">
        <label>Place <select id="device-kind" class="pill-select">${options}</select></label>
        ${deviceKind === "well-pump" ? `<label>Supply <select id="pump-supply" class="pill-select"><option value="240" ${pumpSupply === "240" ? "selected" : ""}>240V</option><option value="120" ${pumpSupply === "120" ? "selected" : ""}>120V</option></select></label>` : ""}
        <button type="button" class="hud-pill" id="suggest-outlets">Suggest placements</button>
      </div>
      <p class="fine" title="Outlets: wires run in a pipe (conduit) on these walls instead of being buried in hempcrete or rammed earth. Your electrician and inspector will confirm.">${deviceKind === "receptacle" || deviceKind === "gfci" || deviceKind === "wr-receptacle" ? "Outlets: wires run in a pipe (conduit) on these walls instead of being buried in hempcrete or rammed earth. Your electrician and inspector will confirm." : escapeAttr(spec?.note || "Click a wall to place this. On hempcrete and rammed earth the wire runs in a pipe (conduit). Your electrician and inspector will confirm.")}</p>
      ${suggestKind === "electrical" ? suggestHtml() : ""}`;
    box.querySelector("#device-kind").addEventListener("change", (event) => {
      deviceKind = event.target.value;
      publish();
    });
    box.querySelector("#pump-supply")?.addEventListener("change", (event) => {
      pumpSupply = event.target.value;
      publish();
    });
    box.querySelector("#suggest-outlets").addEventListener("click", () => startSuggest("electrical"));
    box.querySelector("#accept-ghosts")?.addEventListener("click", () => acceptGhosts());
    box.querySelector("#dismiss-ghosts")?.addEventListener("click", () => dismissGhosts());
    bindSuggest(box);
  }

  function acceptGhosts(onlyId = null) {
    const next = cloneHouse(house);
    next.electrical.devices = next.electrical.devices.map((item) => {
      if (!item.ghost) return item;
      if (onlyId && item.id !== onlyId) return item;
      return { ...item, ghost: false };
    });
    if (onlyId) choose({ type: "device", id: onlyId });
    commit(next);
    publish();
  }

  function dismissGhosts(onlyId = null) {
    const next = cloneHouse(house);
    next.electrical.devices = next.electrical.devices.filter((item) => !item.ghost || (onlyId && item.id !== onlyId));
    if (onlyId && selection?.id === onlyId) choose(null);
    commit(next);
    publish();
  }

  function paintDeviceInspector() {
    if (selection.type === "panel") {
      const panel = house.electrical?.panel;
      if (!panel) {
        inspector.hidden = true;
        inspector.innerHTML = "";
        return;
      }
      const design = buildElectrical(house);
      const spaces = design.circuits.reduce((sum, circuit) => sum + circuit.breakerPoles, 0);
      inspector.innerHTML = `
        <h2>Main panel</h2>
        <p>Load calc recommends ${design.load.service}A. ${spaces} breaker spaces are used.</p>
        <p class="fine">${escapeAttr(design.load.adoption)}</p>
        <label>Height, feet <input id="device-height" type="number" min="0" max="10" step="0.25" value="${panel.height || 5}" /></label>
        <button type="button" id="suggest-outlets">Suggest placements</button>
        ${suggestKind === "electrical" || suggestNote ? suggestHtml() : ""}
        <button type="button" id="edit-delete">Delete panel</button>`;
      inspector.querySelector("#device-height").addEventListener("change", (event) => {
        const next = cloneHouse(house);
        next.electrical.panel.height = Number(event.target.value);
        commit(next);
        publish();
      });
      inspector.querySelector("#suggest-outlets").addEventListener("click", () => startSuggest("electrical"));
      inspector.querySelector("#edit-delete").addEventListener("click", eraseSelection);
      bindSuggest(inspector);
      return;
    }
    const device = (house.electrical?.devices || []).find((item) => item.id === selection.id);
    if (!device) {
      inspector.hidden = true;
      inspector.innerHTML = "";
      return;
    }
    const design = buildElectrical(house);
    const circuit = design.circuits.find((item) => item.deviceIds.includes(device.id));
    const warningsForDevice = warnings.filter((item) => item.target?.type === "device" && item.target.id === device.id && item.citation);
    const groups = [...new Set(PLACE_OPTIONS.filter((item) => item.id !== "panel").map((item) => item.group))];
    const options = groups.map((group) => `<optgroup label="${group}">${PLACE_OPTIONS.filter((item) => item.group === group && item.id !== "panel").map((item) => `<option value="${item.id}" ${item.id === device.kind ? "selected" : ""}>${item.label}</option>`).join("")}</optgroup>`).join("");
    const spec = deviceSpec(device.kind, device.supply);
    const wall = house.walls.find((item) => item.id === device.wallId);
    inspector.innerHTML = `
      ${gameHead(device.ghost ? `Suggested ${plainPlaceLabel(device.kind)}` : plainPlaceLabel(device.kind), warningsForDevice)}
      ${circuit ? `<p class="fine" title="${escapeAttr(DROP_WHY)}">${escapeAttr(plainCircuitLine(circuit))}</p>` : ""}
      ${statTiles([
        circuit ? { icon: "A", value: `${circuit.amps}A`, label: "Breaker", title: "The switch in the panel that protects this wire." } : { icon: "A", value: "—", label: "Breaker", title: "The switch in the panel that protects this wire." },
        circuit ? { icon: "%", value: `${circuit.voltageDrop.percent}%`, label: "Wire loss", title: DROP_WHY } : null,
        circuit ? { icon: "↔", value: `${circuit.length} ft`, label: "Wire length", title: "How far the wire runs from the panel to this outlet." } : null,
      ])}
      ${device.ghost ? `<p>Suggested. Accept keeps it.</p>
        <button type="button" id="accept-one">Accept</button>
        <button type="button" id="dismiss-one">Skip</button>` : ""}
      ${issueCards(warningsForDevice)}
      <label>Device <select id="device-kind">${options}</select></label>
      ${device.kind === "well-pump" ? `<label>Supply <select id="pump-supply"><option value="240" ${device.supply !== "120" ? "selected" : ""}>240V · 20A</option><option value="120" ${device.supply === "120" ? "selected" : ""}>120V · 20A</option></select></label>` : ""}
      <label>Height, feet <input id="device-height" type="number" min="0" max="12" step="0.25" value="${device.height}" /></label>
      ${device.ghost ? "" : deviceCostHtml(house, device)}
      ${circuit ? `<details class="tech"><summary>Technical details</summary><p>Circuit ${circuit.number} · ${escapeAttr(circuit.name)}${circuit.gfci ? " · GFCI" : ""}${circuit.afci ? " · AFCI" : ""}. ${escapeAttr(spec.note || "")}</p></details>` : `<p class="fine">${escapeAttr(spec.note || "")}</p>`}
      ${quietDelete("Delete device")}`;
    inspector.querySelector("#accept-one")?.addEventListener("click", () => acceptGhosts(device.id));
    inspector.querySelector("#dismiss-one")?.addEventListener("click", () => dismissGhosts(device.id));
    inspector.querySelector("#device-kind").addEventListener("change", (event) => {
      const next = cloneHouse(house);
      const target = next.electrical.devices.find((item) => item.id === device.id);
      const supply = target.kind === "well-pump" ? target.supply : pumpSupply;
      Object.assign(target, applyDeviceKind(target, event.target.value, supply));
      commit(next);
      publish();
    });
    inspector.querySelector("#pump-supply")?.addEventListener("change", (event) => {
      const next = cloneHouse(house);
      const target = next.electrical.devices.find((item) => item.id === device.id);
      Object.assign(target, applyDeviceKind(target, "well-pump", event.target.value));
      commit(next);
      publish();
    });
    inspector.querySelector("#device-height").addEventListener("change", (event) => {
      const next = cloneHouse(house);
      next.electrical.devices.find((item) => item.id === device.id).height = Number(event.target.value);
      commit(next);
      publish();
    });
    inspector.querySelector("#suggest-outlets")?.addEventListener("click", () => startSuggest("electrical"));
    inspector.querySelector("#edit-delete").addEventListener("click", eraseSelection);
    inspector.querySelectorAll("[data-method]").forEach((button) => {
      button.addEventListener("click", () => {
        if (!device.wallId) return;
        const next = cloneHouse(house);
        next.electrical.wallMethods[device.wallId] = button.dataset.method;
        commit(next);
        publish();
      });
    });
  }

  function paintFixtureInspector() {
    if (selection.type === "entry") {
      const entry = house.plumbing?.entry;
      if (!entry) {
        inspector.hidden = true;
        inspector.innerHTML = "";
        return;
      }
      const well = (house.electrical?.devices || []).find((item) => !item.ghost && item.kind === "well-pump");
      inspector.innerHTML = `
        <h2>Water entry</h2>
        <p>Main shutoff. ${well ? "Tied to the stage 5 well-pump circuit." : "No well-pump circuit yet. Place one in Electrical. The pressure tank is a hook until the well is sited."}</p>
        <p class="fine">The well and the septic tank are later. This point is where the water comes into the house.</p>
        <button type="button" id="suggest-fixtures">Suggest placements</button>
        <button type="button" id="edit-delete">Delete entry</button>`;
      inspector.querySelector("#suggest-fixtures").addEventListener("click", () => startSuggest("plumbing"));
      inspector.querySelector("#edit-delete").addEventListener("click", eraseSelection);
      return;
    }
    const fixture = (house.plumbing?.fixtures || []).find((item) => item.id === selection.id);
    if (!fixture) {
      inspector.hidden = true;
      inspector.innerHTML = "";
      return;
    }
    const spec = fixtureSpec(fixture.kind);
    const warningsForFixture = warnings.filter((item) => item.target?.type === "fixture" && item.target.id === fixture.id && item.citation);
    const wall = house.walls.find((item) => item.id === fixture.wallId);
    const mass = wall && (wall.assemblyId || "").match(/hemp|rammed/);
    const design = buildPlumbing(house);
    const arm = design.dwv.find((item) => item.fixtureId === fixture.id);
    inspector.innerHTML = `
      ${gameHead(fixture.ghost ? `Suggested ${spec.name}` : spec.name, warningsForFixture)}
      ${statTiles([
        arm ? { icon: "⌀", value: `${arm.size} in`, label: "Drain" } : null,
        { icon: "↘", value: `${design.building.slope?.inchesPerFoot ?? "—"} in/ft`, label: "Slope" },
        arm ? { icon: "↔", value: `${arm.length} ft`, label: "Length" } : null,
        { icon: "↓", value: `${design.building.slope?.inches ?? "—"} in`, label: "Drop at septic" },
      ])}
      ${fixture.ghost ? `<p>Suggested. Accept keeps it.</p>
        <button type="button" id="accept-one">Accept</button>
        <button type="button" id="dismiss-one">Skip</button>` : ""}
      ${issueCards(warningsForFixture, mass ? `<button type="button" id="toggle-chase">${fixture.chase ? "Chase added" : "Add a furred chase"}</button>` : "")}
      ${fixture.ghost ? "" : fixtureCostHtml(house, fixture)}
      ${quietDelete("Delete fixture")}`;
    inspector.querySelector("#accept-one")?.addEventListener("click", () => acceptFixtures(fixture.id));
    inspector.querySelector("#dismiss-one")?.addEventListener("click", () => dismissFixtures(fixture.id));
    inspector.querySelector("#toggle-chase")?.addEventListener("click", () => {
      const next = cloneHouse(house);
      const target = next.plumbing.fixtures.find((item) => item.id === fixture.id);
      target.chase = !target.chase;
      commit(next);
      publish();
    });
    inspector.querySelectorAll("[data-supply]").forEach((button) => {
      button.addEventListener("click", () => {
        const next = cloneHouse(house);
        next.plumbing.supplyMethod = button.dataset.supply;
        commit(next);
        publish();
      });
    });
    inspector.querySelectorAll("[data-heater]").forEach((button) => {
      button.addEventListener("click", () => {
        const next = cloneHouse(house);
        const target = next.plumbing.fixtures.find((item) => item.id === fixture.id);
        target.heaterType = button.dataset.heater;
        commit(next);
        publish();
      });
    });
    inspector.querySelector("#suggest-fixtures")?.addEventListener("click", () => startSuggest("plumbing"));
    inspector.querySelector("#edit-delete").addEventListener("click", eraseSelection);
  }

  /**
   * A typed size tile: Enter or clicking away applies it; Escape puts the old
   * value back. `apply(feet)` gets the parsed length in feet.
   */
  function typedSize(input, apply) {
    if (!input) return;
    const start = input.value;
    let done = false;
    const run = () => {
      if (done || input.value === start) return;
      const feet = parseLength(input.value);
      if (!(feet > 0)) {
        announce("Type a length, like 12, 12' 6\", or 3.8 m.", false);
        input.value = start;
        return;
      }
      done = true;
      apply(feet);
    };
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        input.value = start;
        input.blur();
      }
      if (event.key !== "Enter") return;
      event.preventDefault();
      run();
      input.blur();
    });
    input.addEventListener("change", run);
  }

  function paintInspector() {
    const active = document.activeElement;
    if (active && ["wall-length", "wall-angle", "wall-height", "edit-name", "room-width", "room-depth", "piece-width", "piece-depth", "sel-width", "sel-depth", "col-size"].includes(active.id) && inspector.contains(active)) return;
    if (mode !== "build" || !picks.length) {
      inspector.hidden = true;
      inspector.innerHTML = "";
      syncSelectionLayout();
      return;
    }
    inspector.hidden = false;
    if (picks.length > 1) {
      inspector.innerHTML = `
        <header class="game-head"><h2>${picks.length} selected</h2></header>
        ${selectionFrame() ? `<div class="measure-tiles">
          <label class="measure-tile" title="Stretches everything picked east-west; walls keep their thickness"><input id="sel-width" value="${escapeAttr(plainFeet(selectionFrame().box.width))}" autocomplete="off" inputmode="decimal" /><span>Width ↔</span></label>
          <label class="measure-tile" title="Stretches everything picked north-south; walls keep their thickness"><input id="sel-depth" value="${escapeAttr(plainFeet(selectionFrame().box.depth ?? selectionFrame().box.height))}" autocomplete="off" inputmode="decimal" /><span>Depth ↕</span></label>
        </div>` : ""}
        <p>${escapeHtml(selectionFrame() ? `Moves together: ${selectionSummary(selectionFrame().set)}.` : "")}</p>
        <p class="fine">Drag any of them to move them all. Drag the round handle above to turn them. Shift-click adds or removes one; drag a box on empty floor to pick more.</p>
        ${quietDelete("Delete selected")}
      `;
      inspector.querySelector("#edit-delete").addEventListener("click", eraseSelection);
      for (const [field, axis] of [["#sel-width", "x"], ["#sel-depth", "y"]]) {
        typedSize(inspector.querySelector(field), (feet) => stretchSelectionTo(axis, feet));
      }
      syncSelectionLayout();
      return;
    }
    if (selection.type === "wall") {
      const wall = house.walls.find((item) => item.id === selection.id);
      if (!wall) { inspector.hidden = true; syncSelectionLayout(); return; }
      const assembly = assemblyById[wall.assemblyId];
      const detail = formatFeetFine(wallLength(wall));
      const info = describeWall(wall.start, wall.end, house, wall.id);
      const angleHelp = info.joinAngle == null
        ? "0° points east and the angle turns counterclockwise."
        : `${formatDegrees(info.joinAngle)} from the wall it meets. 0° points east and the angle turns counterclockwise.`;
      inspector.innerHTML = `
        ${gameHead("Wall", warnings.filter((item) => item.target?.id === wall.id), { list: true })}
        <label class="card-field material-field">
          <span class="swatch" style="background:${escapeAttr(assembly?.swatch || "#ccc")}"></span>
          <select id="wall-material" aria-label="Material">${assemblies.map((item) => `<option value="${item.id}" ${item.id === wall.assemblyId ? "selected" : ""}>${escapeHtml(item.name || item.short)}</option>`).join("")}</select>
        </label>
        <div class="measure-tiles">
          <label class="measure-tile"><input id="wall-length" value="${escapeAttr(plainFeet(info.length))}" autocomplete="off" inputmode="decimal" /><span>Length</span></label>
          <label class="measure-tile"><input id="wall-angle" value="${escapeAttr(formatHeading(info.angle).replace("°", ""))}" autocomplete="off" inputmode="decimal" /><span>Angle °
            <button type="button" class="info-dot" id="angle-help-toggle" aria-expanded="false" aria-label="How angles are measured">?</button></span></label>
          <label class="measure-tile"><input id="wall-height" value="${escapeAttr(plainFeet(wall.height))}" autocomplete="off" inputmode="decimal" /><span>Height</span></label>
        </div>
        <p class="fine card-help" id="angle-help" hidden>${escapeHtml(angleHelp)}</p>
        ${wallEndsHtml(wall)}
        ${wallLocksHtml(wall)}
        <div class="card-row">
          <label class="card-field"><span>Phase</span>
            <select id="edit-phase">
              <option value="phase1" ${wall.phase === "phase1" ? "selected" : ""}>Phase 1</option>
              <option value="future" ${wall.phase === "future" ? "selected" : ""}>Later</option>
            </select>
          </label>
          <label class="card-field"><span>Wiring</span>
            <select id="wire-method">
              <option value="stud-bay" ${wallMethod(house, wall) === "stud-bay" ? "selected" : ""}>Stud bay</option>
              <option value="conduit" ${wallMethod(house, wall) === "conduit" ? "selected" : ""}>Conduit</option>
              <option value="raceway" ${wallMethod(house, wall) === "raceway" ? "selected" : ""}>Surface raceway</option>
            </select>
          </label>
        </div>
        ${selectionCostHtml(house, selection)}
        ${quietDelete("Delete wall")}
      `;
      bindFindingFixes(inspector);
      inspector.querySelector("#angle-help-toggle")?.addEventListener("click", (event) => {
        event.preventDefault();
        const help = inspector.querySelector("#angle-help");
        help.hidden = !help.hidden;
        event.currentTarget.setAttribute("aria-expanded", String(!help.hidden));
      });
      inspector.querySelector("#wall-material")?.addEventListener("change", (event) => {
        assemblyId = event.target.value;
        assemblyExplicit = true;
        commit(syncRooms(setWallAssembly(house, wall.id, event.target.value)), house, "changing the material");
        announce(`Changed the wall to ${assemblyById[event.target.value]?.name || "that material"}.`);
        publish();
      });
      inspector.querySelectorAll("[data-unlock]").forEach((button) => {
        button.addEventListener("click", () => {
          let next = house;
          for (const target of button.dataset.unlock.split(",")) next = unlink(next, target);
          commit(next, house, "unlocking a length");
          announce("Unlocked. The wall's length is free now.");
          publish();
        });
      });
      inspector.querySelector("#detach-wall")?.addEventListener("click", () => {
        const next = cloneHouse(house);
        const n = detachWalls(next, [wall.id]);
        commit(next, house, "detaching a wall");
        announce(`Detached. The wall let go of ${n} wall${n === 1 ? "" : "s"} and now moves on its own.`);
        publish();
      });
      inspector.querySelectorAll("[data-unclip]").forEach((button) => {
        button.addEventListener("click", () => {
          const next = cloneHouse(house);
          unclipEnd(next, wall.id, button.dataset.unclip);
          commit(next, house, "unclipping a wall end");
          announce("Unclipped. That end now lies on the other wall and moves on its own.");
          publish();
        });
      });
      inspector.querySelectorAll("[data-clip]").forEach((button) => {
        button.addEventListener("click", () => {
          const next = cloneHouse(house);
          clipTogether(next, endsAt(next, wall[button.dataset.clip]));
          commit(next, house, "clipping a wall end");
          announce("Clipped on. Those walls now move as one piece at that corner.");
          publish();
        });
      });
      const applyFromInspector = () => {
        const lengthInput = inspector.querySelector("#wall-length");
        const angleInput = inspector.querySelector("#wall-angle");
        const length = parseLength(lengthInput.value);
        const angle = parseAngle(angleInput.value);
        const live = measureTarget();
        const target = live?.kind === "wall" && live.id === wall.id
          ? live
          : { kind: "wall", id: wall.id, endName: freeEndName(wall, house), baseline: null };
        lengthInput.blur();
        angleInput.blur();
        commitWallMeasure(length, angle, target);
      };
      // Type a value and press Enter (or click away) to apply it.
      for (const field of ["#wall-length", "#wall-angle"]) {
        const input = inspector.querySelector(field);
        const start = input?.value;
        input?.addEventListener("keydown", (event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          applyFromInspector();
        });
        input?.addEventListener("change", () => {
          if (input.value !== start) applyFromInspector();
        });
      }
      const heightInput = inspector.querySelector("#wall-height");
      const applyHeight = () => {
        const height = parseLength(heightInput.value);
        if (!(height > 0) || Math.abs(height - wall.height) < 1e-6) {
          heightInput.value = plainFeet(wall.height);
          return;
        }
        const next = cloneHouse(house);
        next.walls.find((item) => item.id === wall.id).height = height;
        heightInput.blur();
        commit(next, house, "changing the wall height");
        announce(`Wall height set to ${plainFeet(height)}.`);
        publish();
      };
      heightInput?.addEventListener("keydown", (event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        applyHeight();
      });
      heightInput?.addEventListener("change", applyHeight);
      inspector.querySelector("#edit-phase").addEventListener("change", (event) => {
        const next = cloneHouse(house);
        const target = next.walls.find((item) => item.id === wall.id);
        target.phase = event.target.value;
        commit(next);
        publish();
      });
      inspector.querySelector("#wire-method").addEventListener("change", (event) => {
        const next = cloneHouse(house);
        next.electrical.wallMethods[wall.id] = event.target.value;
        commit(next);
        publish();
      });
    } else if (selection.type === "skylight") {
      paintSkylightInspector();
      syncSelectionLayout();
      return;
    } else if (selection.type === "column") {
      paintColumnInspector();
      syncSelectionLayout();
      return;
    } else if (selection.type === "image") {
      paintImageInspector();
      syncSelectionLayout();
      return;
    } else if (selection.type === "furniture" || selection.type === "siteFeature" || selection.type === "planLabel") {
      paintPieceInspector();
      syncSelectionLayout();
      return;
    } else if (selection.type === "room") {
      const room = house.rooms.find((item) => item.id === selection.id);
      if (!room) { inspector.hidden = true; syncSelectionLayout(); return; }
      if (areaKind(room) === "study" || areaKind(room) === "site") {
        const title = areaKind(room) === "study" ? (room.name || "Study") : (room.name || "Site");
        inspector.innerHTML = `
          ${gameHead(title, [])}
          <p>This is a drawing on the plan. It is not a room that gets built. Drag it to move it.</p>
          ${quietDelete("Delete drawing")}
        `;
        inspector.querySelector("#edit-delete").addEventListener("click", eraseSelection);
        syncSelectionLayout();
        return;
      }
      const proportion = roomProportion(room, house.customRatios || []);
      const issues = issuesForRoom(room);
      const ratio = proportion.width && proportion.depth ? Math.max(proportion.width, proportion.depth) / Math.min(proportion.width, proportion.depth) : 0;
      const shapes = ROOM_SHAPES.filter((item) => item.id !== "free" && findRatio(item.id, house.customRatios || []));
      const shapeChips = shapes.map((item) => {
        const value = ratioValue(findRatio(item.id, house.customRatios || []));
        const near = value && Math.abs(ratio / value - 1) < 0.005;
        return `<button type="button" class="chip" data-reshape="${item.id}" aria-pressed="${near}" title="${escapeAttr(`Move one wall so the inside is ${item.label}`)}">${item.label}</button>`;
      }).join("");
      inspector.innerHTML = `
        <header class="game-head room-head">
          <input id="edit-name" class="name-input" value="${escapeAttr(room.name || "Room")}" aria-label="Room name" autocomplete="off" />
          ${statusChip(issues)}
        </header>
        <div class="measure-tiles">
          <div class="measure-tile is-static"><strong>${formatArea(polygonArea(room.polygon))}</strong><span>Area, sq ft</span></div>
          <label class="measure-tile" title="Type a size and press Enter: one wall moves"><input id="room-width" value="${escapeAttr(plainFeet(proportion.width))}" autocomplete="off" inputmode="decimal" /><span>Width inside ↔</span></label>
          <label class="measure-tile" title="Type a size and press Enter: one wall moves"><input id="room-depth" value="${escapeAttr(plainFeet(proportion.depth))}" autocomplete="off" inputmode="decimal" /><span>Depth inside ↕</span></label>
        </div>
        <section class="card-section">
          <p class="opt-label">Shape <span class="shape-now">${escapeHtml(ratio ? `now ${ratio.toFixed(2)} : 1` : "")}</span></p>
          <div class="swatch-row">${shapeChips}</div>
        </section>
        ${roomTypeHtml(room)}
        <section class="card-section">
          <p class="opt-label">Floor height</p>
          <div class="swatch-row">${FLOOR_LEVELS.map(([level, label]) => `<button type="button" class="chip" data-floor-level="${level}" aria-pressed="${Math.abs((Number(room.floorLevel) || 0) - level) < 0.01}">${label}</button>`).join("")}</div>
          <div class="measure-tiles op-tiles"><label class="measure-tile"><input id="edit-floor" value="${escapeAttr(plainFeet(Number(room.floorLevel) || 0))}" autocomplete="off" inputmode="decimal" /><span>Above the ground</span></label></div>
          ${room.building && house.buildings?.[room.building]?.name ? `<p class="fine">Part of ${escapeHtml(house.buildings[room.building].name)}. Its roof and platform are in the Roof tool.</p>` : ""}
        </section>
        <section class="card-section">
          <p class="opt-label">Fill this room</p>
          <div class="swatch-row">
            <button type="button" class="chip" id="suggest-room-power">⚡ Suggest outlets</button>
            <button type="button" class="chip" id="suggest-room-water">💧 Suggest a sink</button>
          </div>
          ${suggestKind || suggestNote ? suggestHtml() : ""}
        </section>
        <div class="card-row">
          <label class="card-field"><span>Phase</span>
            <select id="edit-phase">
              <option value="phase1" ${room.phase === "phase1" ? "selected" : ""}>Phase 1</option>
              <option value="future" ${room.phase === "future" ? "selected" : ""}>Later</option>
            </select>
          </label>
        </div>
        ${issues.length ? `<details class="issues-fold"><summary>Issues and tips (${issues.length})</summary>${issueRows(issues)}</details>` : ""}
        ${room.groundLevel ? `<p class="fine">Ground: ${escapeHtml(room.groundLevel)}</p>` : ""}
        ${room.note ? `<p class="fine">${escapeHtml(room.note)}</p>` : ""}
        ${selectionCostHtml(house, selection)}
        ${quietDelete("Remove room label")}
      `;
      inspector.querySelectorAll("[data-reshape]").forEach((button) => {
        button.addEventListener("click", () => {
          const result = snapRoomToRatio(house, room.id, button.dataset.reshape, house.customRatios || []);
          warnings = result.warnings;
          const label = shapes.find((item) => item.id === button.dataset.reshape)?.label || "that shape";
          if (result.house !== house) {
            commit(result.house, house, "reshaping the room");
            announce(`Reshaped ${room.name || "the room"} to ${label} by moving one wall.`);
          } else {
            announce(result.warnings?.[0]?.message || "That room couldn't be reshaped.", false);
          }
          publish();
        });
      });
      inspector.querySelector("#suggest-room-power").addEventListener("click", () => startSuggest("electrical"));
      inspector.querySelector("#suggest-room-water").addEventListener("click", () => startSuggest("plumbing"));
      bindSuggest(inspector);
      bindFindingFixes(inspector);
      const setFloor = (value) => {
        if (!Number.isFinite(value) || value < 0 || value > 12) {
          announce("A floor height goes from 0 to 12 ft.", false);
          publish();
          return;
        }
        const next = cloneHouse(house);
        const target = next.rooms.find((item) => item.id === room.id);
        if (!target) return;
        if (value > 0) target.floorLevel = Math.round(value * 1000) / 1000;
        else delete target.floorLevel;
        commit(next, house, "changing a floor height");
        publish();
      };
      inspector.querySelectorAll("[data-card-room-kind]").forEach((button) => button.addEventListener("click", () => {
        const glass = button.dataset.cardRoomKind === "greenhouse";
        if (glass === !!room.greenhouse) return;
        const next = glass ? makeGreenhouse(house, room.id, { heated: false }) : unmakeGreenhouse(house, room.id);
        commit(next, house, glass ? "making it a greenhouse" : "making it a room again");
        announce(glass
          ? "Now a greenhouse: its own walls are glass, and it has a glass roof facing the sun. A wall it shares with the house stays as it is."
          : "Now an ordinary heated room. Its glass walls went back to the default outside wall.");
        publish();
      }));
      inspector.querySelectorAll("[data-card-warm]").forEach((button) => button.addEventListener("click", () => {
        const heated = button.dataset.cardWarm === "true";
        commit(makeGreenhouse(house, room.id, { heated }), house, heated ? "heating the greenhouse" : "making the greenhouse unheated");
        announce(heated ? "Heated: it counts in the heated floor area." : "Unheated sunspace: it doesn't count in the heated floor area.");
        publish();
      }));
      inspector.querySelectorAll("[data-card-tilt]").forEach((button) => button.addEventListener("click", () => {
        commit(makeGreenhouse(house, room.id, { tilt: button.dataset.cardTilt }), house, "changing the glass roof angle");
        const roof = greenhouseRoof(house, house.rooms.find((item) => item.id === room.id));
        if (roof) announce(`Glass roof at ${Math.round(roof.tilt.degrees)}°: ${plainFeet(roof.peak)} at its high side.`);
        publish();
      }));
      inspector.querySelectorAll("[data-floor-level]").forEach((button) => {
        button.addEventListener("click", () => setFloor(Number(button.dataset.floorLevel)));
      });
      // Typed inside sizes: one wall of the room moves (an outside wall first).
      for (const [field, axis] of [["#room-width", "x"], ["#room-depth", "y"]]) {
        typedSize(inspector.querySelector(field), (feet) => {
          const result = resizeRoom(house, room.id, axis, feet);
          if (result.warnings.length) {
            announce(result.warnings[0].message, false);
            paintInspector();
            return;
          }
          holdCamera();
          commit(result.house, house, axis === "x" ? "changing a room's width" : "changing a room's depth");
          announce(`${axis === "x" ? "Width" : "Depth"} inside is now ${formatFeetFine(feet).construction}. The ${{ x1: "east", x0: "west", y1: "north", y0: "south" }[result.side] || ""} wall moved.`);
          publish();
        });
      }
      const floorInput = inspector.querySelector("#edit-floor");
      floorInput?.addEventListener("keydown", (event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        floorInput.blur();
      });
      floorInput?.addEventListener("change", () => setFloor(parseLength(floorInput.value)));
      inspector.querySelector("#edit-name").addEventListener("keydown", (event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      });
      inspector.querySelector("#edit-name").addEventListener("change", (event) => {
        const next = cloneHouse(house);
        next.rooms.find((item) => item.id === room.id).name = event.target.value.trim() || "Room";
        commit(next);
        publish();
      });
      inspector.querySelector("#edit-phase").addEventListener("change", (event) => {
        const next = cloneHouse(house);
        next.rooms.find((item) => item.id === room.id).phase = event.target.value;
        commit(next);
        publish();
      });
    } else if (selection.type === "well" || selection.type === "septic" || selection.type === "drainfield" || selection.type === "reserve") {
      inspector.innerHTML = siteInspectorHtml(house, selection);
      inspector.querySelector("#well-kind")?.addEventListener("change", (event) => {
        const next = cloneHouse(house);
        next.site.well.kind = event.target.value;
        commit(next);
        publish();
      });
      inspector.querySelector("#septic-kind")?.addEventListener("change", (event) => {
        const next = cloneHouse(house);
        next.site.septic.kind = event.target.value;
        commit(next);
        publish();
      });
      inspector.querySelector("#edit-delete")?.addEventListener("click", eraseSelection);
    } else if (selection.type === "fixture" || selection.type === "entry") {
      paintFixtureInspector();
      syncSelectionLayout();
      return;
    } else if (selection.type === "device" || selection.type === "panel") {
      paintDeviceInspector();
      syncSelectionLayout();
      return;
    } else if (selection.type === "opening") {
      paintOpeningInspector();
      syncSelectionLayout();
      return;
    }
    inspector.querySelector("#edit-delete")?.addEventListener("click", eraseSelection);
    syncSelectionLayout();
  }

  function paintPieceInspector() {
    const kind = selection.type;
    const list = kind === "furniture" ? house.furniture : kind === "siteFeature" ? house.siteFeatures : house.planLabels;
    const item = (list || []).find((entry) => entry.id === selection.id);
    if (!item) {
      inspector.hidden = true;
      inspector.innerHTML = "";
      return;
    }
    const title = kind === "planLabel" ? "Note" : (item.name || plainPiece(item.kind));
    const spec = kind === "furniture" ? furnishing(item.kind) : null;
    const detail = kind === "planLabel"
      ? item.text
      : spec
        ? item.kind === "curtain"
          ? `${curtainFabric(item.curtain?.fabric).label}, ${(item.curtain?.drop || "floor") === "sill" ? "sill length" : "floor length"}${item.curtain?.top ? `, rod ${plainFeet(item.curtain.top)} up` : ""}. The rod sits 4 in. above the window and reaches 6 in. past each side; floor length stops ½ in. above the floor, sill length 4 in. below the sill. It follows its window when the window moves. Drag it to another window to move it.`
          : `${spec.w} × ${spec.d} in, ${spec.h} in tall. ${spec.note} ${item.kind === "chair" ? "Drag it to move it; near a desk it pulls up to it." : spec.free ? "Drag it to move it; it stands where you put it." : "Drag it to move it; it sits back against the nearest wall."} R or the Arrange bar turns it.${item.link ? (item.link.system === "plumbing" ? " It is also its plumbing point, so pipes, code checks, and cost follow it." : " It is also its 240 V outlet, so its circuit and cost follow it.") : ""}`
        : `${plainPiece(item.kind)}. Drag it on the plan to move it.`;
    const unlinked = spec?.link && !item.link ? " Not against a wall, so it has no plumbing or power point yet." : "";
    const remove = kind === "furniture" ? "Delete furniture" : kind === "siteFeature" ? "Delete this" : "Delete note";
    const sized = kind === "furniture" && Number(item.width) > 0 && Number(item.depth) > 0;
    inspector.innerHTML = `
      ${gameHead(title, [])}
      ${sized ? `<div class="measure-tiles">
        <label class="measure-tile"><input id="piece-width" value="${escapeAttr(plainFeet(item.width))}" autocomplete="off" inputmode="decimal" /><span>Width ↔</span></label>
        <label class="measure-tile"><input id="piece-depth" value="${escapeAttr(plainFeet(item.depth))}" autocomplete="off" inputmode="decimal" /><span>Depth ↕</span></label>
      </div>` : ""}
      ${kind === "furniture" && item.kind === "curtain" ? `<p class="opt-label">Fabric</p><div class="swatch-row">${CURTAIN_FABRICS.map((f) => `<button type="button" class="chip" data-fabric="${f.id}" aria-pressed="${curtainFabric(item.curtain?.fabric).id === f.id}"><span class="swatch-dot" style="background:${f.color}"></span>${f.label}</button>`).join("")}</div>
        <p class="opt-label">Length</p><div class="swatch-row">${CURTAIN_DROPS.map((d) => `<button type="button" class="chip" data-drop="${d.id}" aria-pressed="${(item.curtain?.drop || "floor") === d.id}">${d.label}</button>`).join("")}</div>
        ${item.curtain?.openingId ? "" : `<p class="fine">Not on a window: drag it next to one.</p>`}` : ""}
      ${kind === "furniture" && /^dining-\d+$/.test(item.kind || "") ? `<p class="opt-label">Seats</p><div class="swatch-row">${DINING_SEATS.map((n) => `<button type="button" class="chip" data-seats="${n}" aria-pressed="${item.kind === `dining-${n}`}">${n}</button>`).join("")}</div>` : ""}
      <p>${escapeHtml(detail + (unlinked || ""))}</p>
      ${quietDelete(remove)}
    `;
    inspector.querySelector("#edit-delete").addEventListener("click", eraseSelection);
    // Curtains: fabric and length.
    for (const [attr, key] of [["data-fabric", "fabric"], ["data-drop", "drop"]]) {
      inspector.querySelectorAll(`[${attr}]`).forEach((button) => button.addEventListener("click", () => {
        const next = cloneHouse(house);
        const target = next.furniture.find((entry) => entry.id === item.id);
        if (!target) return;
        target.curtain = { ...(target.curtain || {}), [key]: button.getAttribute(attr) };
        Object.assign(target, furnishPose(next, target.kind, { x: target.x, y: target.y }, target.rotation || 0, 3, target.id, target));
        delete target.wallId;
        commit(next, house, key === "fabric" ? "changing the curtain fabric" : "changing the curtain length");
        announce(key === "fabric" ? `${curtainFabric(target.curtain.fabric).label} curtains.` : target.curtain.drop === "sill" ? "Sill length: they end 4 in. below the sill." : "Floor length: they stop ½ in. above the floor.");
        publish();
      }));
    }
    // A dining table's seat count: a longer or shorter table with that many chairs.
    inspector.querySelectorAll("[data-seats]").forEach((button) => button.addEventListener("click", () => {
      const seats = Number(button.dataset.seats);
      const spec = diningSpec(seats);
      const next = cloneHouse(house);
      const target = next.furniture.find((entry) => entry.id === item.id);
      if (!target) return;
      Object.assign(target, { kind: spec.kind, name: spec.name, width: spec.w / 12, depth: spec.d / 12 });
      commit(next, house, `seating ${seats} at the table`);
      announce(`The table now seats ${seats}: ${spec.table.length} × ${spec.table.width} in.`);
      publish();
    }));
    if (sized) {
      for (const [field, key] of [["#piece-width", "width"], ["#piece-depth", "depth"]]) {
        typedSize(inspector.querySelector(field), (feet) => {
          const next = cloneHouse(house);
          const target = next.furniture.find((entry) => entry.id === item.id);
          if (!target) return;
          target[key] = feet;
          // A typed curtain width stays put instead of following its window.
          if (target.kind === "curtain" && key === "width") target.curtain = { ...(target.curtain || {}), typed: true };
          // A furnishing keeps its back to the wall at its new size.
          if (isFurnishing(target)) Object.assign(target, furnishPose(next, target.kind, { x: target.x, y: target.y }, target.rotation || 0, 3, target.id, target));
          delete target.wallId;
          commit(next, house, `changing the ${key} of ${title.toLowerCase()}`);
          publish();
        });
      }
    }
  }

  /** The smallest room under a plan point (rooms drawn inside rooms win). */
  function roomUnderPoint(world) {
    let best = null;
    for (const room of house.rooms || []) {
      if (!(room.polygon?.length >= 3) || !pointInRing(world, room.polygon)) continue;
      const area = roomArea(room);
      if (!best || area < best.area) best = { room, area };
    }
    return best?.room || null;
  }

  /** A typed number box: Enter or clicking away applies, Escape puts it back. Empty clears when allowed. */
  function typedNumber(input, apply, { allowEmpty = false, min = 0 } = {}) {
    if (!input) return;
    const start = input.value;
    let done = false;
    const run = () => {
      if (done || input.value === start) return;
      const text = input.value.trim();
      if (!text && allowEmpty) {
        done = true;
        apply(null);
        return;
      }
      const value = Number(text.replace(/,/g, ""));
      if (!Number.isFinite(value) || value < min) {
        announce("Type a number.", false);
        input.value = start;
        return;
      }
      done = true;
      apply(value);
    };
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        input.value = start;
        input.blur();
      }
      if (event.key !== "Enter") return;
      event.preventDefault();
      run();
      input.blur();
    });
    input.addEventListener("change", run);
  }

  const sourceList = (sources, ids) => ids.map((id) => sources[id]).filter(Boolean)
    .map((src) => `<li><a href="${escapeAttr(src.url)}" target="_blank" rel="noopener">${escapeHtml(src.name)}</a></li>`).join("");

  /** Change the brief: `edit(items)` returns the new list of lines. */
  function editBrief(edit, note) {
    const next = cloneHouse(house);
    const items = edit((house.brief?.items || []).map((line) => ({ ...line, nextTo: [...(line.nextTo || [])], doorTo: [...(line.doorTo || [])] })));
    next.brief = { items };
    commit(next, house, note);
    publish();
  }

  /**
   * The Brief tool: the rooms wanted (name, how many, size range, sun side,
   * neighbours, doors) and how the drawing scores against them, after Finch.
   */
  function paintBriefOptions(box) {
    const report = scoreBrief(house);
    const lines = house.brief?.items || [];
    const pct = report.score === null ? null : Math.round(report.score * 100);
    const linked = (a, b, kind) => (a[kind] || []).includes(b.id) || (b[kind] || []).includes(a.id);
    const allRooms = (house.rooms || []).filter((room) => room.polygon?.length >= 3 && !["site", "study"].includes(room.areaKind));
    const selectedRoom = selection?.type === "room" ? selection.id : null;
    const card = (entry) => {
      const { line } = entry;
      const open = briefUi.open === line.id;
      const others = lines.filter((other) => other.id !== line.id && String(other.name || "").trim());
      const failed = entry.checks.filter((check) => !check.ok && !check.hidden);
      const passed = entry.checks.filter((check) => check.ok);
      const mark = entry.total && entry.met === entry.total ? "✓" : "✗";
      const holdsSelected = selectedRoom && entry.rooms.some((room) => room.id === selectedRoom);
      const roomsText = entry.rooms.length
        ? `${entry.manual ? "Picked" : "Found by name"}: ${entry.rooms.map((room) => `<button type="button" class="link-btn" data-brief-room="${escapeAttr(room.id)}">${escapeHtml(room.name)}</button>`).join(", ")}`
        : (entry.manual ? "No rooms picked." : `No room is named "${escapeHtml(line.name)}" yet.`);
      const extra = entry.extra?.length ? ` <span class="fine">(${entry.extra.length} more room${entry.extra.length === 1 ? "" : "s"} with this name than the brief asks for: ${entry.extra.map((room) => escapeHtml(room.name)).join(", ")})</span>` : "";
      const chips = (kind) => others.map((other) => `<button type="button" class="chip" data-brief-link="${kind}" data-a="${escapeAttr(line.id)}" data-b="${escapeAttr(other.id)}" aria-pressed="${linked(line, other, kind)}">${escapeHtml(other.name)}</button>`).join("") || `<span class="fine">Add another room first.</span>`;
      return `<article class="improve-card brief-card${holdsSelected ? " is-on" : ""}" data-line="${escapeAttr(line.id)}">
        <div class="improve-head">
          <button type="button" class="improve-title" data-brief-open="${escapeAttr(line.id)}" aria-expanded="${open}">${mark} ${escapeHtml(line.name)}${(Number(line.count) || 1) > 1 ? ` × ${Number(line.count)}` : ""}</button>
          <span class="fine">${entry.met} of ${entry.total}</span>
        </div>
        <p class="fine">${roomsText}${extra}</p>
        ${failed.length ? `<ul class="improve-math brief-fails">${failed.map((check) => `<li>✗ ${escapeHtml(check.text)}</li>`).join("")}</ul>` : ""}
        ${open ? `<div class="improve-why brief-edit">
          ${passed.length ? `<ul class="improve-math">${passed.map((check) => `<li>✓ ${escapeHtml(check.text)}</li>`).join("")}</ul>` : ""}
          <div class="brief-row">
            <label>Name <input type="text" data-brief-field="name" value="${escapeAttr(line.name)}" size="14"></label>
            <label>How many <input type="number" min="1" step="1" data-brief-field="count" value="${escapeAttr(Number(line.count) || 1)}" style="width:4em"></label>
          </div>
          <div class="brief-row">
            <label>Size from <input type="text" inputmode="decimal" data-brief-field="min" value="${Number(line.min) > 0 ? escapeAttr(line.min) : ""}" placeholder="any" style="width:5em"></label>
            <label>to <input type="text" inputmode="decimal" data-brief-field="max" value="${Number(line.max) > 0 ? escapeAttr(line.max) : ""}" placeholder="any" style="width:5em"> sq ft</label>
          </div>
          <p class="opt-label">Glass on the</p>
          <div class="seg">${[["", "Any side"], ...SIDES.map((side) => [side, side[0].toUpperCase() + side.slice(1)])].map(([side, label]) => `<button type="button" class="chip" data-brief-sun="${side}" aria-pressed="${(line.sun || "") === side}">${label}</button>`).join("")}</div>
          <p class="opt-label">Shares a wall with</p>
          <div class="chip-row">${chips("nextTo")}</div>
          <p class="opt-label">Has a door to</p>
          <div class="chip-row">${chips("doorTo")}</div>
          <p class="opt-label">Rooms</p>
          <div class="chip-row">
            <button type="button" class="chip" data-brief-byname aria-pressed="${!Array.isArray(line.rooms)}">Find by name</button>
            <button type="button" class="chip" data-brief-pick aria-pressed="${briefUi.picking === line.id}">Pick rooms</button>
          </div>
          ${briefUi.picking === line.id ? `<div class="chip-row">${allRooms.map((room) => `<button type="button" class="chip" data-brief-toggle-room="${escapeAttr(room.id)}" aria-pressed="${entry.rooms.some((r) => r.id === room.id)}">${escapeHtml(room.name)}</button>`).join("")}</div>` : ""}
          <button type="button" class="chip" data-brief-remove>Remove from the brief</button>
        </div>` : ""}
      </article>`;
    };
    const fit = report.fit;
    box.innerHTML = `<div class="solar-panel improve-panel brief-panel">
      <section class="solar-sec">
        <p class="opt-label">Brief: ${pct === null ? "no rooms listed yet" : `${pct}% met (${report.met} of ${report.total} checks)`}</p>
        <p class="fine">List the rooms you want. Each line finds its rooms by name in the drawing and checks the size, which side its glass faces, the rooms it sits beside, and its doors. After Finch, which scores plans against a brief.</p>
        ${fit && fit.short > 0 ? `<p class="fine brief-short">The brief's smallest sizes add up to ${Math.round(fit.need).toLocaleString()} sq ft; the heated rooms drawn add up to ${Math.round(fit.drawn).toLocaleString()} sq ft, ${Math.round(fit.short).toLocaleString()} short (halls and walls not counted).</p>` : ""}
        ${fit && fit.short === 0 ? `<p class="fine">The brief's smallest sizes add up to ${Math.round(fit.need).toLocaleString()} sq ft of the ${Math.round(fit.drawn).toLocaleString()} sq ft of heated rooms drawn.</p>` : ""}
        <div class="brief-row">
          <input type="text" id="brief-add-name" placeholder="Room name, like Bedroom" value="${escapeAttr(briefUi.adding)}" size="18">
          <button type="button" class="chip" id="brief-add">Add to the brief</button>
        </div>
        ${!lines.length && allRooms.length ? `<button type="button" class="chip" id="brief-from-drawing">Start from the rooms drawn</button>` : ""}
      </section>
      ${report.lines.length ? `<section class="solar-sec improve-list">${report.lines.map(card).join("")}</section>` : ""}
      <section class="solar-sec"><ul class="improve-src">${sourceList(BRIEF_SOURCES, Object.keys(BRIEF_SOURCES))}</ul></section>
    </div>`;

    const add = () => {
      const input = box.querySelector("#brief-add-name");
      const name = input.value.trim();
      if (!name) {
        announce("Type a room name first.", false);
        return;
      }
      briefUi.adding = "";
      const line = newLine(lines, name);
      briefUi.open = line.id;
      editBrief((items) => [...items, line], `adding ${name} to the brief`);
    };
    box.querySelector("#brief-add")?.addEventListener("click", add);
    box.querySelector("#brief-add-name")?.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        add();
      }
    });
    box.querySelector("#brief-add-name")?.addEventListener("input", (event) => { briefUi.adding = event.target.value; });
    box.querySelector("#brief-from-drawing")?.addEventListener("click", () => {
      // One line per distinct room name, counted, with no sizes: a starting point to edit.
      const counts = new Map();
      for (const room of allRooms) {
        const name = String(room.name || "").replace(/\s+\d+$/, "").trim();
        if (name) counts.set(name, (counts.get(name) || 0) + 1);
      }
      editBrief(() => {
        const items = [];
        for (const [name, count] of counts) items.push({ ...newLine(items, name), count });
        return items;
      }, "starting the brief from the rooms drawn");
      announce("Started the brief from the rooms drawn. Add sizes, sun, and neighbours to each line.");
    });
    box.querySelectorAll("[data-brief-open]").forEach((button) => button.addEventListener("click", () => {
      briefUi.open = briefUi.open === button.dataset.briefOpen ? null : button.dataset.briefOpen;
      briefUi.picking = null;
      optionsKey = "";
      publish();
    }));
    box.querySelectorAll("[data-brief-room]").forEach((button) => button.addEventListener("click", () => {
      choose({ type: "room", id: button.dataset.briefRoom });
      publish();
    }));
    box.querySelectorAll("[data-brief-link]").forEach((button) => button.addEventListener("click", () => {
      const { briefLink: kind, a, b } = button.dataset;
      const on = button.getAttribute("aria-pressed") === "true";
      const names = Object.fromEntries(lines.map((line) => [line.id, line.name]));
      editBrief((items) => items.map((line) => {
        if (line.id !== a && line.id !== b) return line;
        const other = line.id === a ? b : a;
        const list = (line[kind] || []).filter((id) => id !== other);
        // A link is stored once, on the line it was set from; turning it off clears both.
        if (!on && line.id === a) list.push(other);
        return { ...line, [kind]: list };
      }), `${on ? "unlinking" : "linking"} ${names[a]} and ${names[b]}`);
    }));
    box.querySelectorAll(".brief-card").forEach((cardEl) => {
      const id = cardEl.dataset.line;
      const change = (patch, note) => editBrief((items) => items.map((line) => (line.id === id ? patch(line) : line)), note);
      typedNumber(cardEl.querySelector('[data-brief-field="min"]'), (value) => change((line) => {
        const next = { ...line };
        if (value) next.min = value; else delete next.min;
        return next;
      }, "changing a brief size"), { allowEmpty: true });
      typedNumber(cardEl.querySelector('[data-brief-field="max"]'), (value) => change((line) => {
        const next = { ...line };
        if (value) next.max = value; else delete next.max;
        return next;
      }, "changing a brief size"), { allowEmpty: true });
      typedNumber(cardEl.querySelector('[data-brief-field="count"]'), (value) => change((line) => ({ ...line, count: Math.max(1, Math.round(value)) }), "changing how many"), { min: 1 });
      const nameInput = cardEl.querySelector('[data-brief-field="name"]');
      nameInput?.addEventListener("change", () => {
        const name = nameInput.value.trim();
        if (!name) {
          announce("A brief line needs a name.", false);
          return;
        }
        change((line) => ({ ...line, name }), "renaming a brief line");
      });
      nameInput?.addEventListener("keydown", (event) => { if (event.key === "Enter") nameInput.blur(); });
      cardEl.querySelectorAll("[data-brief-sun]").forEach((button) => button.addEventListener("click", () => change((line) => {
        const next = { ...line };
        if (button.dataset.briefSun) next.sun = button.dataset.briefSun; else delete next.sun;
        return next;
      }, "choosing the sun side")));
      cardEl.querySelector("[data-brief-byname]")?.addEventListener("click", () => {
        briefUi.picking = null;
        change((line) => {
          const next = { ...line };
          delete next.rooms;
          return next;
        }, "finding rooms by name");
      });
      cardEl.querySelector("[data-brief-pick]")?.addEventListener("click", () => {
        briefUi.picking = briefUi.picking === id ? null : id;
        const entry = report.lines.find((item) => item.line.id === id);
        // Picking starts from the rooms found by name.
        if (briefUi.picking && !Array.isArray(entry?.line.rooms)) change((line) => ({ ...line, rooms: entry.rooms.map((room) => room.id) }), "picking rooms by hand");
        else {
          optionsKey = "";
          publish();
        }
      });
      cardEl.querySelectorAll("[data-brief-toggle-room]").forEach((button) => button.addEventListener("click", () => {
        const roomId = button.dataset.briefToggleRoom;
        editBrief((items) => items.map((line) => {
          const rooms = (line.rooms || []).filter((rid) => rid !== roomId);
          if (line.id === id && button.getAttribute("aria-pressed") !== "true") rooms.push(roomId);
          return Array.isArray(line.rooms) || line.id === id ? { ...line, rooms } : line;
        }), "picking a room for the brief");
      }));
      cardEl.querySelector("[data-brief-remove]")?.addEventListener("click", () => {
        const name = lines.find((line) => line.id === id)?.name || "the line";
        briefUi.open = null;
        editBrief((items) => items.filter((line) => line.id !== id).map((line) => ({
          ...line,
          nextTo: (line.nextTo || []).filter((other) => other !== id),
          doorTo: (line.doorTo || []).filter((other) => other !== id),
        })), `removing ${name} from the brief`);
      });
    });
  }

  /** Look up the monthly temperatures and wall sun for the Warmth check, once per place. */
  function maybeFetchMonthly(force = false) {
    const place = designPlace(house);
    if (!place || warmthUi.busy) return;
    const stored = house.solar?.climate?.monthly;
    const key = `${place.lat.toFixed(2)},${place.lon.toFixed(2)}`;
    if (!force && stored && Math.abs(stored.lat - place.lat) < 0.05 && Math.abs(stored.lon - place.lon) < 0.05) return;
    if (!force && warmthUi.triedFor === key) return;
    warmthUi.triedFor = key;
    warmthUi.busy = true;
    warmthUi.note = "";
    const endYear = new Date().getFullYear() - 1;
    const startYear = endYear - 4;
    const base = `https://archive-api.open-meteo.com/v1/archive?latitude=${place.lat}&longitude=${place.lon}&start_date=${startYear}-01-01&end_date=${endYear}-12-31&timezone=auto`;
    const get = (url) => fetch(url).then((response) => {
      if (!response.ok) throw new Error(String(response.status));
      return response.json();
    });
    const sides = Object.entries(GTI_AZIMUTH);
    Promise.all([
      get(`${base}&daily=temperature_2m_mean`),
      ...sides.map(([, azimuth]) => get(`${base}&hourly=global_tilted_irradiance&tilt=90&azimuth=${azimuth}`)),
    ])
      .then(([daily, ...hourly]) => {
        const data = monthlyFromArchive(daily.daily, Object.fromEntries(sides.map(([side], i) => [side, { time: hourly[i].hourly?.time, values: hourly[i].hourly?.global_tilted_irradiance }])));
        if (data.tempF.some((v) => !Number.isFinite(v)) || Object.values(data.sun).some((list) => list.some((v) => !Number.isFinite(v)))) throw new Error("short");
        const next = cloneHouse(house);
        next.solar = {
          ...(next.solar || {}),
          climate: {
            ...(next.solar?.climate || {}),
            monthly: {
              ...data,
              years: `${startYear}–${endYear}`,
              lat: place.lat,
              lon: place.lon,
              source: "Open-Meteo historical weather (ERA5): daily mean temperature, and hourly global tilted irradiance on vertical walls facing south, east, west, and north",
              url: "https://open-meteo.com/en/docs/historical-weather-api",
              checked: new Date().toISOString().slice(0, 10),
            },
          },
        };
        commit(next, house, "looking up the monthly sun and temperatures");
      })
      .catch(() => {
        warmthUi.note = "Couldn't reach the weather data. Try again in a moment.";
      })
      .finally(() => {
        warmthUi.busy = false;
        optionsKey = "";
        publish();
      });
  }

  // Foundation tool.
  const foundationUi = { open: "" };

  function foundationOverlay() {
    const plan = foundationPlan(house);
    if (!plan) return null;
    const stepped = new Set(warnings.filter((item) => item.ruleId === "foundation.step").map((item) => item.target?.id));
    return { runs: plan.runs.map((run) => ({ ...run, stepped: stepped.has(run.wallId) })), floor: plan.type.floor };
  }

  function setFoundation(patch, note) {
    const next = cloneHouse(house);
    if (patch === null) delete next.foundation;
    else next.foundation = { ...(next.foundation || {}), ...patch };
    commit(next, house, note);
    plan.setOverlay(makeOverlay());
    publish();
  }

  function pickFoundation(id) {
    const type = foundationType(id);
    if (!type) return;
    const keep = foundationOf(house);
    // A new type brings its own sizes; soil, stories and drains carry over.
    setFoundation({ type: id, ...type.defaults, soil: keep?.soil || "unknown", stories: keep?.stories || 1, drains: keep?.drains ?? true }, `choosing ${type.name.toLowerCase()}`);
    foundationUi.open = id;
  }

  /** A to-scale section through the outside wall, with its sizes. */
  function foundationSection(found, type) {
    const k = 3; // px per inch
    const w = 300;
    const grade = Math.max(120, found.aboveGradeIn * k + 95);
    const footW = found.footingWidthIn * k;
    const footT = found.footingThickIn * k;
    const bottom = grade + found.depthIn * k;
    const above = found.aboveGradeIn * k;
    const stemW = (type.floor === "slab" ? found.footingWidthIn : found.stemThickIn || 8) * k;
    const cx = 110;
    const top = grade - above;
    const h = Math.max(bottom + 30, 200);
    const label = (x, y, text, anchor = "start") => `<text x="${x}" y="${y}" font-size="11" text-anchor="${anchor}" fill="currentColor">${escapeHtml(text)}</text>`;
    const glass = type.id === "slab-glass" ? `<rect x="${cx + footW / 2}" y="${top + 12}" width="${w - cx - footW / 2 - 6}" height="${(found.glassIn || 0) * k}" fill="#cfe3e6" stroke="#7aa"/>${label(cx + footW / 2 + 6, top + 12 + (found.glassIn || 0) * k - 3, `glass gravel ${found.glassIn || 0} in.`)}` : "";
    const crawl = type.floor === "crawl" ? `<line x1="${cx + stemW / 2}" y1="${top - 8}" x2="${w - 6}" y2="${top - 8}" stroke="#8a6d3b" stroke-width="6"/>${label(cx + stemW / 2 + 8, top - 14, "wood floor")}<line x1="${w - 30}" y1="${top - 5}" x2="${w - 30}" y2="${top - 5 + found.crawlIn * k}" stroke="currentColor" stroke-dasharray="3 3"/>${label(w - 34, top + found.crawlIn * k / 2, `${found.crawlIn} in. crawl`, "end")}<line x1="${cx + stemW / 2}" y1="${top - 5 + found.crawlIn * k}" x2="${w - 6}" y2="${top - 5 + found.crawlIn * k}" stroke="#6b5b45" stroke-dasharray="4 3"/>${label(w - 8, top + 8 + found.crawlIn * k, "crawl ground", "end")}` : "";
    const stone = type.id === "rubble-trench" ? `<rect x="${cx - footW / 2}" y="${grade + footT}" width="${footW}" height="${Math.max(0, bottom - grade - footT)}" fill="url(#rubble)" stroke="#888"/>` : "";
    const footY = type.id === "rubble-trench" ? grade : bottom - footT;
    return `<svg class="found-section" viewBox="0 0 ${w} ${h}" role="img" aria-label="Section through the foundation">
      <defs><pattern id="rubble" width="10" height="10" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="2.5" fill="#b9b2a5"/><circle cx="8" cy="8" r="2" fill="#a39b8c"/></pattern></defs>
      <rect x="0" y="${grade}" width="${w}" height="${h - grade}" fill="#e9dfcf"/>
      <line x1="0" y1="${grade}" x2="${w}" y2="${grade}" stroke="#6b5b45" stroke-width="1.5"/>${label(4, grade - 4, "ground")}
      ${stone}
      ${type.floor === "slab" ? "" : `<rect x="${cx - footW / 2}" y="${footY}" width="${footW}" height="${footT}" fill="#bdbab3" stroke="#555"/>`}
      ${type.floor === "slab" ? "" : `<rect x="${cx - stemW / 2}" y="${top}" width="${stemW}" height="${footY - top}" fill="#cfcac0" stroke="#555"/>`}
      ${type.id === "stone-stem" ? `<rect x="${cx - stemW / 2 - 12}" y="${top}" width="12" height="${grade - top + 6}" fill="url(#rubble)" stroke="#777"/>` : ""}
      ${type.floor === "slab" ? `<path d="M${cx - footW / 2} ${top} H${w - 6} V${top + 12} H${cx + footW / 2} V${bottom} H${cx - footW / 2} Z" fill="#cfcac0" stroke="#555"/>${label(w - 8, top + 24 + (found.glassIn || 0) * k, "thickened-edge slab", "end")}` : ""}
      ${glass}${crawl}
      <rect x="${cx - 18}" y="${top - 70}" width="36" height="70" fill="#e7d6a8" stroke="#9a8650"/>${label(cx, top - 74, "wall", "middle")}
      ${label(cx + footW / 2 + 6, (type.floor === "slab" ? bottom - 4 : footY + footT / 2 + 4), `footing ${found.footingWidthIn} × ${found.footingThickIn} in.`)}
      <line x1="16" y1="${grade}" x2="16" y2="${bottom}" stroke="currentColor"/>${label(20, (grade + bottom) / 2 + 4, `${found.depthIn} in. deep`)}
      <line x1="40" y1="${top}" x2="40" y2="${grade}" stroke="currentColor"/>${label(44, top + 10, `${found.aboveGradeIn} in. up`)}
    </svg>`;
  }

  function paintFoundationOptions(box) {
    const found = foundationOf(house);
    const type = foundationType(found?.type);
    const cards = FOUNDATION_TYPES.map((item) => {
      const picked = item.id === type?.id;
      const open = picked || foundationUi.open === item.id;
      return `<div class="found-card ${picked ? "is-picked" : ""}">
        <button type="button" class="suggest-label found-head" data-found-open="${item.id}" aria-expanded="${open}">
          <strong>${escapeHtml(item.name)}</strong>
          <span class="found-badge ${item.path === "engineer" ? "is-eng" : ""}">${item.path === "engineer" ? "Needs an engineer" : "From the code tables"}</span>
        </button>
        ${open ? `<div class="found-body">
          <p class="fine">${escapeHtml(item.materials)}</p>
          <p class="fine"><strong>Here:</strong> ${escapeHtml(item.fit)}</p>
          <p class="fine"><strong>Good:</strong> ${item.pros.map(escapeHtml).join(" · ")}<br><strong>Watch:</strong> ${item.cons.map(escapeHtml).join(" · ")}</p>
          <p class="fine">Sources: ${item.sources.map((key) => `<a href="${escapeAttr(FOUNDATION_SOURCES[key].url)}" target="_blank" rel="noopener">${escapeHtml(FOUNDATION_SOURCES[key].label)}</a>`).join(" · ")}</p>
          ${picked ? "" : `<button type="button" class="hud-pill pill-primary" data-found-pick="${item.id}">Use this foundation</button>`}
        </div>` : ""}
      </div>`;
    }).join("");
    let sizes = "";
    let checks = "";
    if (found && type) {
      const soil = soilFor(found.soil);
      const min = tableFooting(found.stories, type.floor, soil.psf);
      const field = (key, label, unit = "in.") => `<label class="found-field">${escapeHtml(label)} <input type="text" inputmode="decimal" data-found-field="${key}" value="${escapeAttr(String(found[key] ?? ""))}"> ${unit}</label>`;
      const mine = warnings.filter((item) => String(item.ruleId || "").startsWith("foundation."));
      sizes = `<section class="solar-sec">
        <p class="opt-label">Soil</p>
        <div class="seg">${SOILS.map((item) => `<button type="button" class="chip" data-found-soil="${item.id}" aria-pressed="${found.soil === item.id}" title="${escapeAttr(`${item.detail ? `${item.detail} · ` : ""}${item.psf.toLocaleString()} psf`)}">${escapeHtml(item.label)}</button>`).join("")}</div>
        <p class="fine">Sized for ${soil.psf.toLocaleString()} psf (IRC Table R401.4.1).</p>
        <p class="opt-label">Stories</p>
        <div class="seg">${[1, 2].map((n) => `<button type="button" class="chip" data-found-stories="${n}" aria-pressed="${found.stories === n}">${n}</button>`).join("")}</div>
      </section>
      <section class="solar-sec">
        <p class="opt-label">Sizes</p>
        <div class="found-fields">
          ${field("footingWidthIn", "Footing width")}${field("footingThickIn", "Footing thickness")}
          ${field("depthIn", "Bottom below ground")}${field("aboveGradeIn", "Top above ground")}
          ${type.floor === "crawl" ? field("stemThickIn", "Stem wall thickness") + field("crawlIn", "Crawl space height") : ""}
          ${type.id === "slab-glass" ? field("glassIn", "Glass gravel depth") : ""}
          ${type.id === "helical" ? field("pileSpacingFt", "Pile spacing", "ft") : ""}
        </div>
        <p class="fine">Code table minimum for ${found.stories} ${found.stories === 1 ? "story" : "stories"} on this soil: ${min.widthIn} × ${min.thickIn} in. <button type="button" class="chip" data-found-min>Use it</button></p>
        <p class="fine">Table R403.1(1) is printed by snow band; this uses the lowest band (25 psf ground snow). Jefferson County lists a 25 psf roof snow load, 30 psf in Brinnon and the West End: confirm the band with the county.</p>
        <button type="button" class="chip" data-found-drains aria-pressed="${!!found.drains}">Footing drain ${found.drains ? "on" : "off"}</button>
        ${stemNote(type)}
      </section>
      <section class="solar-sec">${foundationSection(found, type)}</section>
      <section class="solar-sec"><p class="opt-label">Checks (${mine.length})</p>
        ${mine.length ? mine.map((item) => `<div class="suggest-row export-row">
          <button type="button" class="suggest-label" data-found-show="${escapeAttr(item.id)}" title="${escapeAttr(item.why || "")}"><span class="sev sev-${escapeAttr(item.severity)}">${item.severity === "blocker" ? "Must fix" : item.severity === "tip" ? "Tip" : "Check"}</span> ${escapeHtml(item.title)}</button>
          ${item.fix?.id ? `<button type="button" class="hud-pill" data-fix-finding="${escapeAttr(item.id)}">${escapeHtml(item.fix.label || "Fix")}</button>` : ""}
          <p class="fine">${escapeHtml(item.why || "")} <span class="fine">${escapeHtml(`${item.citation?.code || ""} ${item.citation?.section || ""}${item.citation?.confirmSection ? " · confirm section" : ""}`)}</span></p>
        </div>`).join("") : `<p class="fine">No code problems with these sizes.</p>`}
      </section>
      <section class="solar-sec"><p class="opt-label">What the inspector looks for here</p>
        <ul class="fine found-guide">${foundationGuidance(house).map((item) => `<li>${escapeHtml(item.text)} <a href="${escapeAttr(item.source.url)}" target="_blank" rel="noopener">Source</a></li>`).join("")}</ul>
        <button type="button" class="chip" data-found-remove>Remove the foundation</button>
      </section>`;
    }
    box.innerHTML = `<div class="solar-panel improve-panel export-panel found-panel">
      <p class="fine">Port Townsend: footings at least 12 in. deep (the frost depth), seismic category D2, wet glacial soils in winter. ${type ? `Using: <strong>${escapeHtml(type.name)}</strong>.` : "Pick a type to draw it under the outside walls."}</p>
      <section class="solar-sec">${cards}</section>
      ${sizes}${checks}
    </div>`;
    box.querySelectorAll("[data-found-open]").forEach((button) => button.addEventListener("click", () => {
      foundationUi.open = foundationUi.open === button.dataset.foundOpen ? "" : button.dataset.foundOpen;
      optionsKey = "";
      publish();
    }));
    box.querySelectorAll("[data-found-pick]").forEach((button) => button.addEventListener("click", () => pickFoundation(button.dataset.foundPick)));
    box.querySelectorAll("[data-found-soil]").forEach((button) => button.addEventListener("click", () => setFoundation({ soil: button.dataset.foundSoil }, "setting the soil")));
    box.querySelectorAll("[data-found-stories]").forEach((button) => button.addEventListener("click", () => setFoundation({ stories: Number(button.dataset.foundStories) }, "setting the stories")));
    box.querySelectorAll("[data-found-field]").forEach((input) => {
      input.addEventListener("keydown", (event) => event.stopPropagation());
      typedNumber(input, (value) => setFoundation({ [input.dataset.foundField]: value }, "changing a foundation size"), { min: 0 });
    });
    box.querySelector("[data-found-min]")?.addEventListener("click", () => {
      const min = tableFooting(found.stories, type.floor, soilFor(found.soil).psf);
      setFoundation({ footingWidthIn: Math.max(found.footingWidthIn, min.widthIn), footingThickIn: Math.max(found.footingThickIn, min.thickIn) }, "using the table footing");
    });
    box.querySelector("[data-found-drains]")?.addEventListener("click", () => setFoundation({ drains: !found.drains }, found.drains ? "removing the footing drain" : "adding a footing drain"));
    box.querySelector("[data-found-remove]")?.addEventListener("click", () => setFoundation(null, "removing the foundation"));
    box.querySelectorAll("[data-found-show]").forEach((button) => button.addEventListener("click", () => showFinding(warnings.find((item) => item.id === button.dataset.foundShow))));
    bindFindingFixes(box);
  }

  function stemNote(type) {
    if (type.floor === "slab") return `<p class="fine">The slab edge has to rise 8 in. above the ground so wood and hemp stay dry (IRC R317.1; hempcrete panel report ESR-5073).</p>`;
    return "";
  }

  // Export tool: the pre-flight check.
  const exportUi = { showGaps: false, view: "check", open: "" };

  function setEdition(id) {
    const next = cloneHouse(house);
    next.code = { ...(next.code || {}), edition: id };
    commit(next, house, `drawing to the ${id} codes`);
    publish();
  }

  /** Accept every fix the app can make, one commit, so one Undo puts them back. */
  function acceptAllFixes() {
    let next = house;
    let count = 0;
    for (const finding of preflight(house).fix) {
      const again = evaluateRules(next).find((item) => item.id === finding.id);
      if (!again) continue;
      const changed = applyFix(next, again);
      if (changed) { next = changed; count += 1; }
    }
    if (!count) return;
    commit(next, house, `accepting ${count} fix${count === 1 ? "" : "es"}`);
    announce(`Accepted ${count} fix${count === 1 ? "" : "es"}. Undo puts them back.`);
    publish();
  }

  function setPermitFact(id, value) {
    const next = cloneHouse(house);
    const facts = { ...permitFacts(next), [id]: value };
    if (id === "road" && value === "private") delete facts.roadClass;
    next.permits = { ...(next.permits || {}), facts };
    // The front setback follows the road (Brochure #30); only a lot that exists gets it.
    if (next.site && (id === "road" || id === "roadClass")) {
      const frontFt = frontSetback(facts);
      const zone = { ...(next.site.zone || {}) };
      if (frontFt == null) delete zone.frontFt;
      else zone.frontFt = frontFt;
      next.site = { ...next.site, zone };
    }
    const question = FACT_QUESTIONS.find((item) => item.id === id);
    commit(next, house, `answering "${question?.question || id}"`);
    publish();
  }

  function setPermitStatus(id, patch) {
    const next = cloneHouse(house);
    const status = { ...(next.permits?.status || {}) };
    status[id] = { ...(status[id] || {}), ...patch };
    if (!status[id].number) delete status[id].number;
    next.permits = { ...(next.permits || {}), status };
    commit(next, house, "updating a permit's progress");
    publish();
  }

  function paintPermitView(box, viewChips) {
    const facts = permitFacts(house);
    const permits = permitList(house);
    const open = openFacts(house);
    const questions = FACT_QUESTIONS.filter((item) => !item.showIf || item.showIf(facts)).map((item) => `<div class="permit-q">
        <p class="opt-label">${escapeHtml(item.question)}</p>
        <div class="seg">${item.options.map((option) => `<button type="button" class="chip" data-fact="${item.id}" data-value="${option.id}" aria-pressed="${facts[item.id] === option.id}">${escapeHtml(option.label)}</button>`).join("")}</div>
      </div>`).join("");
    const front = frontSetback(facts);
    const rows = permits.map((permit) => {
      const off = permit.needed === false;
      const unknown = permit.needed === null;
      const isOpen = exportUi.open === permit.id;
      const fee = permit.fee || {};
      return `<div class="permit-row ${off ? "is-off" : ""}">
        <button type="button" class="suggest-label permit-head" data-permit-open="${permit.id}" aria-expanded="${isOpen}">
          <span class="permit-n">${permit.order}</span> ${escapeHtml(permit.title)}
          <span class="fine">· ${off ? "not needed" : unknown ? "answer the questions above" : escapeHtml(STATUSES.find((item) => item.id === permit.status)?.label || "")}</span>
        </button>
        ${isOpen ? `<div class="permit-body">
          <p class="fine">${escapeHtml(permit.why)}</p>
          <p class="fine"><strong>Issued by:</strong> ${escapeHtml(permit.agency)}<br><strong>Prepared by:</strong> ${escapeHtml(permit.prepares)}</p>
          ${off ? "" : `<ol class="permit-steps">${permit.steps.map((step) => `<li>${escapeHtml(step)}</li>`).join("")}</ol>
          <p class="fine"><strong>Bring:</strong> ${permit.bring.map(escapeHtml).join(" · ")}</p>
          <p class="fine"><strong>Fee:</strong> ${escapeHtml(fee.text || "")}</p>
          <div class="seg">${STATUSES.map((item) => `<button type="button" class="chip" data-permit-status="${permit.id}" data-value="${item.id}" aria-pressed="${permit.status === item.id}">${escapeHtml(item.label)}</button>`).join("")}</div>
          <label class="fine">Permit number <input type="text" class="permit-number" data-permit-number="${permit.id}" value="${escapeAttr(permit.number)}" placeholder="When you have one"></label>`}
          <p class="fine">Sources: ${permit.sources.map((src) => `<a href="${escapeAttr(src.url)}" target="_blank" rel="noopener">${escapeHtml(src.label)}</a>`).join(" · ")}</p>
        </div>` : ""}
      </div>`;
    }).join("");
    box.innerHTML = `<div class="solar-panel improve-panel export-panel">
      ${viewChips}
      <section class="solar-sec"><p class="opt-label">About the site${open.length ? ` (${open.length} to answer)` : ""}</p>${questions}
        ${front != null ? `<p class="fine">Front setback from the road: ${front} ft${house.site ? " (applied to the lot)" : ""}.</p>` : ""}</section>
      <section class="solar-sec"><p class="opt-label">Permits, in the order the county asks for them</p>${rows}</section>
    </div>`;
    box.querySelectorAll("[data-export-view]").forEach((button) => button.addEventListener("click", () => { exportUi.view = button.dataset.exportView; optionsKey = ""; publish(); }));
    box.querySelectorAll("[data-fact]").forEach((button) => button.addEventListener("click", () => setPermitFact(button.dataset.fact, button.dataset.value)));
    box.querySelectorAll("[data-permit-open]").forEach((button) => button.addEventListener("click", () => {
      exportUi.open = exportUi.open === button.dataset.permitOpen ? "" : button.dataset.permitOpen;
      optionsKey = "";
      publish();
    }));
    box.querySelectorAll("[data-permit-status]").forEach((button) => button.addEventListener("click", () => setPermitStatus(button.dataset.permitStatus, { status: button.dataset.value })));
    box.querySelectorAll("[data-permit-number]").forEach((input) => {
      const save = () => {
        const id = input.dataset.permitNumber;
        const value = input.value.trim();
        if (value !== (house.permits?.status?.[id]?.number || "")) setPermitStatus(id, { number: value });
      };
      input.addEventListener("change", save);
      input.addEventListener("keydown", (event) => { if (event.key === "Enter") input.blur(); event.stopPropagation(); });
    });
  }

  function paintExportOptions(box) {
    const viewChips = `<div class="seg export-views">${[["check", "Check"], ["permits", "Permits"]].map(([id, label]) => `<button type="button" class="chip" data-export-view="${id}" aria-pressed="${exportUi.view === id}">${label}</button>`).join("")}</div>`;
    if (exportUi.view === "permits") {
      paintPermitView(box, viewChips);
      return;
    }
    const report = preflight(house);
    const edition = EDITIONS.find((item) => item.id === report.edition);
    const row = (finding, action) => `<div class="suggest-row export-row" data-export-show="${escapeAttr(finding.id)}">
        <button type="button" class="suggest-label" title="${escapeAttr(finding.why || "")}"><span class="sev sev-${escapeAttr(finding.severity)}">${finding.severity === "blocker" ? "Must fix" : "Check"}</span> ${escapeHtml(finding.title)}</button>
        ${action ? `<button type="button" class="hud-pill" data-fix-finding="${escapeAttr(finding.id)}">${escapeHtml(action)}</button>` : ""}
      </div>`;
    const fixHtml = report.fix.length
      ? `<div class="suggest-head"><strong>The app can fix (${report.fix.length})</strong><button type="button" class="hud-pill pill-primary" data-export-accept-all>Accept all</button></div>
        ${report.fix.map((finding) => row(finding, finding.fix?.label || "Accept")).join("")}`
      : `<p class="fine">Nothing left that the app can fix by itself.</p>`;
    const choiceHtml = report.choice.length
      ? report.choice.map((finding) => row(finding, finding.fix?.label || "Show me")).join("")
      : `<p class="fine">No choices waiting.</p>`;
    const proHtml = report.pro.map((item) => `<details class="export-pro"><summary><strong>${escapeHtml(item.title)}</strong> <span class="fine">· ${escapeHtml(item.who)}</span></summary>
        <p class="fine">${escapeHtml(item.why)}</p>
        <p class="fine">Source: <a href="${escapeAttr(item.source.url)}" target="_blank" rel="noopener">${escapeHtml(item.source.label)}</a></p></details>`).join("");
    const gapsHtml = report.gaps.length
      ? `<section class="solar-sec"><p class="opt-label">Not matched to a 2024 code section (${report.gaps.length})</p>
        <p class="fine">${report.gaps.every((gap) => gap.advice) ? "These are the app's own plumbing advice. No code section was found for them in either edition, so they don't hold up export." : "These checks still read the 2021 text. Each one has to be re-read against the 2024 code and Washington's amendments before Export can say the house passes."}</p>
        <button type="button" class="chip" data-export-gaps aria-pressed="${exportUi.showGaps}">${exportUi.showGaps ? "Hide the list" : "Show the list"}</button>
        ${exportUi.showGaps ? `<ul class="fine">${report.gaps.map((gap) => `<li>${escapeHtml(gap.title)} · ${escapeHtml(gap.citation)}</li>`).join("")}</ul>` : ""}</section>`
      : "";
    box.innerHTML = `<div class="solar-panel improve-panel export-panel">
      ${viewChips}
      <section class="solar-sec">
        <p class="opt-label">Draw to</p>
        <div class="seg">${EDITIONS.map((item) => `<button type="button" class="chip" data-edition="${item.id}" aria-pressed="${item.id === report.edition}">${escapeHtml(item.label)}</button>`).join("")}</div>
        <p class="fine">${escapeHtml(edition.note)} <a href="${escapeAttr(PREFLIGHT_SOURCES.editionDate.url)}" target="_blank" rel="noopener">Source</a></p>
        ${report.edition === "2024" ? `<p class="fine">Washington's 2024 changes are read from the proposed rules; the final rules weren't published when they were checked (Dec 23, 2026).</p>` : ""}
      </section>
      <p class="export-status ${report.ready ? "is-ready" : ""}">${report.ready ? "The drawing has no problems left for you or the app. The licensed steps below still apply." : "Not ready to export yet: settle the lists below."}</p>
      <section class="solar-sec suggest-list">${fixHtml}</section>
      <section class="solar-sec"><p class="opt-label">Your choice (${report.choice.length})</p><div class="suggest-list">${choiceHtml}</div></section>
      <section class="solar-sec"><p class="opt-label">Needs a licensed professional (${report.pro.length})</p>${proHtml}</section>
      ${gapsHtml}
    </div>`;
    box.querySelectorAll("[data-export-view]").forEach((button) => button.addEventListener("click", () => { exportUi.view = button.dataset.exportView; optionsKey = ""; publish(); }));
    box.querySelectorAll("[data-edition]").forEach((button) => button.addEventListener("click", () => setEdition(button.dataset.edition)));
    box.querySelector("[data-export-accept-all]")?.addEventListener("click", acceptAllFixes);
    box.querySelector("[data-export-gaps]")?.addEventListener("click", () => { exportUi.showGaps = !exportUi.showGaps; optionsKey = ""; publish(); });
    box.querySelectorAll("[data-export-show] .suggest-label").forEach((button) => button.addEventListener("click", () => {
      const id = button.closest("[data-export-show]").dataset.exportShow;
      showFinding(warnings.find((item) => item.id === id));
    }));
    bindFindingFixes(box);
  }

  function editEnergy(patch, note) {
    const next = cloneHouse(house);
    next.energy = { ...(next.energy || {}), ...patch };
    for (const [key, value] of Object.entries(patch)) if (value === null) delete next.energy[key];
    commit(next, house, note);
    publish();
  }

  /**
   * The Warmth tool: the monthly balance of heat lost, sun in, and people and
   * cooking, room by room, with the settings it rests on.
   */
  function paintWarmthOptions(box) {
    maybeFetchMonthly();
    const report = comfortReport(house);
    const s = report.settings;
    const e = house.energy || {};
    const missing = report.missing || [];
    const kwh = (n) => `${Math.round(n).toLocaleString()} kWh`;
    const pct = (n) => `${Math.round(n * 100)}%`;
    const monthsText = (list) => {
      if (!list.length) return "none";
      // Runs of months read as Jun–Sep.
      const idx = list.map((m) => MONTHS.indexOf(m));
      const parts = [];
      let start = idx[0];
      for (let i = 1; i <= idx.length; i += 1) {
        if (idx[i] === idx[i - 1] + 1) continue;
        const end = idx[i - 1];
        parts.push(start === end ? MONTHS[start] : `${MONTHS[start]}–${MONTHS[end]}`);
        start = idx[i];
      }
      return parts.join(", ");
    };
    const settingsHtml = `<section class="solar-sec">
      <p class="opt-label">Window glass</p>
      <div class="chip-row">${GLASS.map((g) => `<button type="button" class="chip" data-glass="${g.id}" aria-pressed="${s.glass?.id === g.id}" title="${escapeAttr(g.detail)}">${escapeHtml(g.label)} <span class="fine">U ${g.u} · sun ${g.shgc}</span></button>`).join("")}</div>
      ${s.glass ? `<p class="fine">${escapeHtml(s.glass.detail)}: loses ${s.glass.u} Btu an hour per sq ft per °F and lets in ${Math.round(s.glass.shgc * 100)}% of the sun that hits it.</p>` : `<p class="fine">Pick the glass to see the numbers. Glass decides most of the answer: it loses the most heat per sq ft and lets in all the sun.</p>`}
      <div class="brief-row">
        <label>Keep it at <input type="text" inputmode="decimal" id="warmth-indoor" value="${escapeAttr(s.indoorF)}" style="width:4em"> °F</label>
        <label>Airtight to <input type="text" inputmode="decimal" id="warmth-ach" value="${escapeAttr(s.ach50)}" style="width:4em"> air changes at 50 Pa</label>
      </div>
      <p class="fine">${Number.isFinite(Number(e.ach50)) ? "" : "4.0 is the most Washington's energy code allows; a passive house tests at 0.6. "}That leaks about ${report.settings.ach50 / 20 < 0.1 ? (report.settings.ach50 / 20).toFixed(2) : (report.settings.ach50 / 20).toFixed(1)} air changes an hour on a normal day (÷ 20).</p>
      <p class="opt-label">Fresh air</p>
      <div class="seg">
        <button type="button" class="chip" data-vent="hrv" aria-pressed="${s.ventilation === "hrv"}">Heat-recovery ventilator</button>
        <button type="button" class="chip" data-vent="exhaust" aria-pressed="${s.ventilation === "exhaust"}">Exhaust fan only</button>
      </div>
      <div class="brief-row">
        <label>Roof R-<input type="text" inputmode="decimal" id="warmth-ceiling" value="${escapeAttr(s.ceilingR)}" style="width:3.5em"></label>
        <label>Floor R-<input type="text" inputmode="decimal" id="warmth-floor" value="${escapeAttr(s.floorR)}" style="width:3.5em"></label>
      </div>
      <p class="fine">Until you type them, the roof and floor use Washington's code values (R-60 and R-30). Walls use their wall type.</p>
    </section>`;
    let body = "";
    if (missing.includes("place")) body = `<section class="solar-sec"><p class="fine">Set where the house is first: open the Solar tool and pick the lot or a place.</p></section>`;
    else if (missing.includes("climate")) {
      body = `<section class="solar-sec"><p class="fine">${warmthUi.busy ? "Looking up five years of monthly sun and temperatures…" : escapeHtml(warmthUi.note || "No monthly weather yet.")} ${warmthUi.busy ? "" : `<button type="button" class="btn-quiet" id="warmth-fetch">Look it up</button>`}</p></section>`;
    } else if (report.rooms) {
      const h = report.house;
      const maxBar = Math.max(...h.months.map((m) => m.loss), 1);
      const bars = h.months.map((m) => {
        const pctOf = (v) => `${Math.max(0, (v / maxBar) * 100).toFixed(1)}%`;
        return `<div class="warmth-month" title="${escapeAttr(`${m.label}: outside ${m.outF} °F. Heat lost ${kwh(m.loss / 3412.14)}; sun used ${kwh(m.sunUsed / 3412.14)}; people and cooking ${kwh(m.internalUsed / 3412.14)}; still needed ${kwh(m.need / 3412.14)}${m.warm ? "; more free heat than it loses (runs warm)" : ""}`)}">
          <div class="warmth-bar">
            <span class="w-need" style="height:${pctOf(m.need)}"></span><span class="w-people" style="height:${pctOf(m.internalUsed)}"></span><span class="w-sun" style="height:${pctOf(m.sunUsed)}"></span>
          </div>
          <span class="warmth-label${m.warm ? " is-warm" : ""}">${m.label[0]}</span>
        </div>`;
      }).join("");
      const rooms = [...report.rooms].sort((a, b) => b.needPerSqFt - a.needPerSqFt);
      const selected = selection?.type === "room" ? selection.id : null;
      const focus = report.rooms.find((room) => room.id === selected);
      const row = (room) => `<tr data-warmth-room="${escapeAttr(room.id)}" class="${room.id === selected ? "is-on" : ""}">
        <td>${escapeHtml(room.name)}</td>
        <td>${pct(room.sunShare)}</td>
        <td>${Math.round(room.needKwh).toLocaleString()}</td>
        <td>${room.needPerSqFt.toFixed(1)}</td>
        <td>${escapeHtml(monthsText(room.warmMonths))}</td>
      </tr>`;
      const partNames = { walls: "Walls", glass: "Glass", ceiling: "Roof", floor: "Floor", air: "Air leaks", ventilation: "Fresh air" };
      body = `<section class="solar-sec">
        <p class="opt-label">The house in a year</p>
        <p class="fine">At ${s.indoorF} °F it loses ${kwh(h.lossKwh)} of heat. The sun through the windows covers ${pct(h.sunShare)} of that, people, lights, and cooking ${pct(h.internalShare)}, and ${kwh(h.needKwh)} is left for the stove or heater (${h.perM2.toFixed(0)} kWh per m² of floor; a passive house needs at most 15, which here would be ${kwh(h.passiveLimitKwh)}).</p>
        <div class="warmth-chart" aria-label="Heat by month">${bars}</div>
        <p class="fine warmth-key"><span class="w-sun"></span> sun used <span class="w-people"></span> people and cooking <span class="w-need"></span> still needed · bar height = heat lost; <span class="is-warm">underlined</span> months get more free heat than the house loses, so it runs warm unless windows open or glass is shaded.</p>
        <p class="fine">Five years of weather, ${escapeHtml(house.solar.climate.monthly.years || "")}: coldest month ${Math.min(...house.solar.climate.monthly.tempF).toFixed(0)} °F on average. Holds heat for about ${Math.round(h.tauHours)} hours (the house's time constant).</p>
      </section>
      ${focus ? `<section class="solar-sec">
        <p class="opt-label">${escapeHtml(focus.name)}</p>
        <p class="fine">${Math.round(focus.area)} sq ft, ${focus.glassArea ? `${Math.round(focus.glassArea)} sq ft of outside glass (${pct(focus.glassShare)} of the floor)` : "no outside glass"}, ${focus.mass} for storing heat (${focus.mass === "heavy" ? "earthen, stone, or tile floor and earth or brick walls" : focus.mass === "medium" ? "a heavy floor or earth or brick walls" : "wood floor, no earth or brick walls"}). Sun covers ${pct(focus.sunShare)} of its heat; ${kwh(focus.needKwh)} a year still needed. Runs warm: ${escapeHtml(monthsText(focus.warmMonths))}.</p>
        <p class="fine">Where its heat goes, per °F: ${Object.entries(focus.parts).filter(([, v]) => v > 0.05).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${partNames[k]} ${v.toFixed(1)}`).join(", ")} Btu an hour.</p>
      </section>` : ""}
      <section class="solar-sec">
        <p class="opt-label">Rooms, most heat needed per sq ft first</p>
        <table class="warmth-table">
          <thead><tr><th>Room</th><th>Sun</th><th>kWh</th><th>per sq ft</th><th>Runs warm</th></tr></thead>
          <tbody>${rooms.map(row).join("")}</tbody>
        </table>
        <p class="fine">Sun = share of the room's yearly heat loss the sun covers. Click a row or a room on the plan for more.</p>
        ${report.unknownWalls.length ? `<p class="fine brief-short">No R-value yet for ${report.unknownWalls.map((w) => `${escapeHtml(w.name)} (${Math.round(w.area)} sq ft)`).join(", ")}: those walls aren't counted, so the loss reads low.</p>` : ""}
        ${report.skipped.length ? `<p class="fine">Greenhouses aren't checked yet: ${report.skipped.map(escapeHtml).join(", ")}.</p>` : ""}
      </section>
      <section class="solar-sec">
        <details class="improve-note"><summary>How it works, and what it leaves out</summary>
          <p>Each month: heat lost = (walls ÷ R + glass × U + roof ÷ R + floor ÷ R + air leaks + fresh air) × (${s.indoorF} °F − the month's average outside) × hours. Sun in = glass × its sun gain × 0.9 × the share of the glass in noon sun under its eave or awning × the sun on a wall facing that way. People, lights, and cooking: the energy code's ${Math.round(17900 + 23.8 * report.floor + 4104 * report.bedrooms).toLocaleString()} Btu a day for ${Math.round(report.floor).toLocaleString()} sq ft and ${report.bedrooms} bedroom${report.bedrooms === 1 ? "" : "s"}, shared by floor area. Fresh air: ${Math.round(report.ventCfm)} cfm${s.ventilation === "hrv" ? " with 75% of its heat recovered" : ", none recovered"}. Only part of the free heat helps: heavy rooms that hold heat longer use more of it (ISO 13790's monthly method).</p>
          <p>Left out: rooms are taken one at a time as if their doors were shut; the floor counts as losing to outside air, though the ground is warmer, so floor loss reads high; eave and awning shade is from noon on the 15th of each month; skylights, the clerestory band, and greenhouse glass aren't counted yet; walls between the compass points get sun in proportion between the two nearest; solid doors count as wall.</p>
          <ul class="improve-src">${sourceList(COMFORT_SOURCES, Object.keys(COMFORT_SOURCES))}</ul>
        </details>
      </section>`;
    }
    box.innerHTML = `<div class="solar-panel improve-panel warmth-panel">
      <section class="solar-sec">
        <p class="opt-label">Warmth: sun and heat, month by month</p>
        <p class="fine">How much of each room's heat the sun covers, which months it runs warm, and the heat still needed. The monthly balance Keith Sharp designs his houses with.</p>
      </section>
      ${settingsHtml}
      ${body}
    </div>`;
    box.querySelectorAll("[data-glass]").forEach((button) => button.addEventListener("click", () => {
      const glass = GLASS.find((g) => g.id === button.dataset.glass);
      editEnergy({ glass: glass.id }, `choosing ${glass.label.toLowerCase()} glass`);
    }));
    box.querySelectorAll("[data-vent]").forEach((button) => button.addEventListener("click", () => editEnergy({ ventilation: button.dataset.vent }, "choosing the fresh air")));
    typedNumber(box.querySelector("#warmth-indoor"), (value) => editEnergy({ indoorF: value }, "setting the indoor temperature"), { min: 40 });
    typedNumber(box.querySelector("#warmth-ach"), (value) => editEnergy({ ach50: value }, "setting the airtightness"), { min: 0.05 });
    typedNumber(box.querySelector("#warmth-ceiling"), (value) => editEnergy({ ceilingR: value }, "setting the roof insulation"), { min: 1 });
    typedNumber(box.querySelector("#warmth-floor"), (value) => editEnergy({ floorR: value }, "setting the floor insulation"), { min: 1 });
    box.querySelector("#warmth-fetch")?.addEventListener("click", () => maybeFetchMonthly(true));
    box.querySelectorAll("[data-warmth-room]").forEach((rowEl) => rowEl.addEventListener("click", () => {
      choose({ type: "room", id: rowEl.dataset.warmthRoom });
      publish();
    }));
  }

  /** The Solar tool panel: place, climate, the section, roof, windows, and checks. */
  function paintImproveOptions(box) {
    const review = reviewFor(house);
    const live = review.edits.filter((edit) => !improveUi.dismissed.has(edit.id));
    const setAside = review.edits.filter((edit) => improveUi.dismissed.has(edit.id));
    // Forget shown ids that no longer apply (accepted, or the house changed).
    for (const id of [...improveUi.shown]) if (!live.some((edit) => edit.id === id)) improveUi.shown.delete(id);
    const allShown = live.length && live.every((edit) => improveUi.shown.has(edit.id));
    const sourceLinks = (ids) => ids.map((id) => REVIEW_SOURCES[id]).filter(Boolean)
      .map((src) => `<li><a href="${escapeAttr(src.url)}" target="_blank" rel="noopener">${escapeHtml(src.name)}</a></li>`).join("");
    const card = (edit, aside = false) => {
      const on = improveUi.shown.has(edit.id);
      const open = improveUi.open === edit.id;
      return `<article class="improve-card${on ? " is-on" : ""}" data-edit="${edit.id}">
        <div class="improve-head">
          <button type="button" class="improve-title" data-open="${edit.id}" aria-expanded="${open}">${escapeHtml(edit.title)}</button>
        </div>
        <p class="fine">${escapeHtml(edit.summary)}</p>
        <div class="improve-actions">
          ${aside ? `<button type="button" class="chip" data-restore="${edit.id}">Bring back</button>` : `
          <button type="button" class="chip improve-toggle" data-show="${edit.id}" aria-pressed="${on}" title="Turn this change on and off on the plan and in 3D">${on ? "Showing change" : "Show change"}</button>
          <button type="button" class="chip improve-accept" data-accept="${edit.id}">Accept</button>
          <button type="button" class="chip" data-dismiss="${edit.id}" title="Set this suggestion aside">Not now</button>`}
          <button type="button" class="chip" data-open="${edit.id}">${open ? "Less" : "Why and the math"}</button>
        </div>
        ${open ? `<div class="improve-why">
          <p>${escapeHtml(edit.why)}</p>
          <ul class="improve-math">${edit.math.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>
          <ul class="improve-src">${sourceLinks(edit.sources)}</ul>
        </div>` : ""}
      </article>`;
    };
    const notes = review.notes.map((note) => `<details class="improve-note">
        <summary>${escapeHtml(note.title)}</summary>
        <p>${escapeHtml(note.why)}</p>
        <ul class="improve-math">${note.math.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>
        <ul class="improve-src">${sourceLinks(note.sources)}</ul>
      </details>`).join("");
    box.innerHTML = `<div class="solar-panel improve-panel">
      <section class="solar-sec">
        <p class="opt-label">Improve: ${live.length ? `${live.length} suggested edit${live.length === 1 ? "" : "s"}` : "nothing left to suggest"}</p>
        <p class="fine">Draw the rooms and the way you want to live; these suggestions reshape it toward the simplest, cheapest, most efficient house that stays close to what you drew (same rooms, same neighbors), using natural materials only. After Amory Lovins' house in Snowmass (no furnace at 7,100 ft) and passive-house practice. Show a change to see it on the plan and in 3D; turn it off to see your version again. Nothing changes until you accept.</p>
        ${review.shape ? `<p class="fine improve-shape">Your shape: ${Math.round(review.shape.floor).toLocaleString()} sq ft heated, ${Math.round(review.shape.perimeter)} ft of outside wall (${review.shape.per100.toFixed(1)} ft per 100 sq ft; a plain rectangle of the same floor and proportions needs about ${Math.round(review.shape.rectPerimeter)} ft), ${review.shape.corners} outside corners, ${Math.round(review.shape.volume).toLocaleString()} cu ft of outside wall material.</p>` : ""}
      </section>
      <section class="solar-sec">
        <p class="opt-label">The land</p>
        ${lotFinderHtml()}
        ${review.place ? "" : `<p class="fine">Set a place in the Solar tool for the sun suggestions (eaves, glass, mass, facing) and yearly numbers.</p>`}
        ${review.place && !review.hdd ? `<p class="fine">Yearly numbers need the climate: open the Solar tool once to look it up.</p>` : ""}
        ${live.length ? `<div class="improve-actions">
          <button type="button" class="chip" data-show-all aria-pressed="${allShown}">${allShown ? "Show my version" : "Show all changes"}</button>
          <button type="button" class="chip improve-accept" data-accept-all>Accept all (${live.length})</button>
        </div>` : ""}
      </section>
      ${live.length ? `<section class="solar-sec improve-list">${live.map((edit) => card(edit)).join("")}</section>` : ""}
      ${setAside.length ? `<section class="solar-sec">
        <button type="button" class="chip" data-show-aside aria-expanded="${improveUi.showDismissed}">${improveUi.showDismissed ? "Hide" : "Show"} ${setAside.length} set aside</button>
        ${improveUi.showDismissed ? setAside.map((edit) => card(edit, true)).join("") : ""}
      </section>` : ""}
      ${notes ? `<section class="solar-sec"><p class="opt-label">Advice the plan can't draw yet</p>${notes}</section>` : ""}
    </div>`;
    const repaint = () => {
      optionsKey = "";
      syncReviewPreview();
      plan.setOverlay(makeOverlay());
      publish();
    };
    const accept = (edits, note) => {
      if (!edits.length) return;
      for (const edit of edits) improveUi.shown.delete(edit.id);
      const next = applyEdits(house, edits);
      commit(next, house, note);
      announce(edits.length === 1 ? `Accepted: ${edits[0].title}. Undo takes it back.` : `Accepted ${edits.length} suggestions. Undo takes them all back.`);
      repaint();
    };
    box.querySelectorAll("[data-show]").forEach((button) => button.addEventListener("click", () => {
      const id = button.dataset.show;
      if (improveUi.shown.has(id)) improveUi.shown.delete(id);
      else improveUi.shown.add(id);
      repaint();
    }));
    box.querySelector("[data-show-all]")?.addEventListener("click", () => {
      if (allShown) improveUi.shown.clear();
      else for (const edit of live) improveUi.shown.add(edit.id);
      repaint();
    });
    box.querySelectorAll("[data-accept]").forEach((button) => button.addEventListener("click", () => {
      const edit = live.find((item) => item.id === button.dataset.accept);
      if (edit) accept([edit], `accepting "${edit.title}"`);
    }));
    box.querySelector("[data-accept-all]")?.addEventListener("click", () => accept(live, "accepting all suggestions"));
    box.querySelectorAll("[data-dismiss]").forEach((button) => button.addEventListener("click", () => {
      improveUi.dismissed.add(button.dataset.dismiss);
      improveUi.shown.delete(button.dataset.dismiss);
      repaint();
    }));
    box.querySelectorAll("[data-restore]").forEach((button) => button.addEventListener("click", () => {
      improveUi.dismissed.delete(button.dataset.restore);
      repaint();
    }));
    box.querySelectorAll("[data-open]").forEach((button) => button.addEventListener("click", () => {
      improveUi.open = improveUi.open === button.dataset.open ? null : button.dataset.open;
      repaint();
    }));
    box.querySelector("[data-show-aside]")?.addEventListener("click", () => {
      improveUi.showDismissed = !improveUi.showDismissed;
      repaint();
    });
    wireLotFinder(box);
  }

  function paintSolarOptions(box) {
    const view = getViewState();
    const full = isFutureShown(view);
    if (selection?.type === "opening") solarUi.focusId = selection.id;
    box.innerHTML = solarPanelHtml(house, {
      ...solarUi,
      full,
      phaseVisible: (phase) => isPhaseVisible(phase, view),
    });
    maybeFetchClimate();
    const save = (fn, note) => {
      const next = cloneHouse(house);
      fn(next);
      commit(next, house, note);
      optionsKey = "";
      publish();
    };
    box.querySelector("#place-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const query = box.querySelector("#place-query").value.trim();
      solarUi.query = query;
      const pair = query.match(/^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/);
      if (pair) {
        const lat = Number(pair[1]);
        const lon = Number(pair[2]);
        if (Math.abs(lat) > 90 || Math.abs(lon) > 180) {
          solarUi.searchNote = "Latitude goes to 90 and longitude to 180.";
          optionsKey = "";
          publish();
          return;
        }
        pickPlace({ name: `${lat.toFixed(3)}, ${lon.toFixed(3)}`, lat, lon });
        return;
      }
      if (query.length < 2) return;
      solarUi.searchNote = "Searching…";
      solarUi.results = [];
      optionsKey = "";
      publish();
      fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=en&format=json`)
        .then((response) => response.json())
        .then((data) => {
          solarUi.results = (data.results || []).map((item) => ({
            name: [item.name, item.admin1, item.country_code].filter(Boolean).join(", "),
            label: [item.name, item.admin1, item.country].filter(Boolean).join(", "),
            lat: item.latitude,
            lon: item.longitude,
          }));
          solarUi.searchNote = solarUi.results.length ? "" : "Nothing found. Try a nearby town, or type lat, lon.";
        })
        .catch(() => { solarUi.searchNote = "Couldn't reach the place search. Type lat, lon instead (for example 48.12, -122.76)."; })
        .finally(() => { optionsKey = ""; publish(); });
    });
    box.querySelectorAll("[data-place-pick]").forEach((button) => {
      button.addEventListener("click", () => {
        const item = solarUi.results[Number(button.dataset.placePick)];
        if (item) pickPlace(item);
      });
    });
    box.querySelector("#place-clear")?.addEventListener("click", () => {
      solarUi.searching = true;
      optionsKey = "";
      publish();
    });
    box.querySelectorAll("[data-climate]").forEach((button) => {
      button.addEventListener("click", () => save((next) => {
        next.solar = { ...(next.solar || {}), climateChoice: button.dataset.climate };
      }, "choosing the climate"));
    });
    box.querySelector("#climate-fetch")?.addEventListener("click", () => fetchClimate(true));
    box.querySelectorAll("[data-eave]").forEach((button) => {
      button.addEventListener("click", () => {
        const place = designPlace(house);
        const side = sunSideKey(place);
        const depth = Number(button.dataset.eave);
        save((next) => {
          next.roof = { ...next.roof, eaves: { ...currentEaves(house, full), [side]: depth } };
          for (const item of next.skylights || []) refreshSkylight(next, item);
        }, "setting the eave");
        announce(`The ${side} eave now sticks out ${plainFeet(depth)} past the wall.`);
      });
    });
    box.querySelectorAll("[data-pitch]").forEach((button) => {
      button.addEventListener("click", () => {
        const deg = Number(button.dataset.pitch);
        const rise = Math.tan((deg * Math.PI) / 180);
        save((next) => {
          next.roof = { ...next.roof, pitchRiseOverRun: Math.round(rise * 10000) / 10000, pitch: `${(rise * 12).toFixed(1).replace(/\.0$/, "")}:12` };
          for (const item of next.skylights || []) refreshSkylight(next, item);
        }, "changing the roof pitch");
        announce(`Roof pitch set to ${(rise * 12).toFixed(1).replace(/\.0$/, "")}:12 (${deg.toFixed(0)}°).`);
      });
    });
    box.querySelectorAll("[data-focus]").forEach((button) => {
      button.addEventListener("click", () => {
        solarUi.focusId = button.dataset.focus;
        choose({ type: "opening", id: button.dataset.focus });
        optionsKey = "";
        publish();
      });
    });
    box.querySelectorAll("[data-awning]").forEach((button) => {
      button.addEventListener("click", () => {
        const place = designPlace(house);
        const target = house.openings.find((item) => item.id === button.dataset.awning);
        const info = target && windowSolar(house, { ...target, awning: null }, place, { full });
        if (!info?.suggestion) return;
        const depth = Math.ceil(info.suggestion.depth * 12) / 12;
        save((next) => {
          const item = next.openings.find((entry) => entry.id === target.id);
          item.awning = { depth, gap: Math.floor(info.suggestion.gap * 24) / 24, extend: depth };
        }, "adding an awning");
        solarUi.focusId = target.id;
        announce(`Added a ${plainFeet(depth)} awning, ${plainFeet(Math.floor(info.suggestion.gap * 24) / 24)} above the window top.`);
      });
    });
  }

  /**
   * The Roof tool: shape (hip and gable, or clerestory), pitch, the four
   * eaves, and for a clerestory where the glass sits, how tall it is, and
   * the high roof's eave over it, with the sun numbers when there is a place.
   */
  /** A small plan of a template for its button: rooms filled, walls drawn, north up. */
  function templateThumb(template) {
    const g = templateGeometry(template);
    const pad = 2;
    const w = g.box.x1 - g.box.x0 + pad * 2;
    const h = g.box.y1 - g.box.y0 + pad * 2;
    const X = (x) => (x - g.box.x0 + pad).toFixed(2);
    const Y = (y) => (g.box.y1 - y + pad).toFixed(2);
    const fill = (kind) => (kind === "site" ? "#E7E0CF" : kind === "covered" ? "#EADBC0" : "#F4E7CF");
    const rooms = g.rooms.map((room) => `<polygon points="${room.polygon.map((p) => `${X(p.x)},${Y(p.y)}`).join(" ")}" fill="${fill(room.kind)}" />`).join("");
    const walls = g.walls.map((wall) => `<line x1="${X(wall.start.x)}" y1="${Y(wall.start.y)}" x2="${X(wall.end.x)}" y2="${Y(wall.end.y)}" stroke="${(ASSEMBLY_2D[assemblyById[wall.assemblyId]?.renderAssembly] || ASSEMBLY_2D.framed).stroke}" stroke-width="${Math.max(0.6, wall.thickness)}" />`).join("");
    const posts = g.columns.map((c) => `<circle cx="${X(c.x)}" cy="${Y(c.y)}" r="${Math.max(0.5, c.size / 2)}" fill="#6B3A26" />`).join("");
    return `<svg viewBox="0 0 ${w.toFixed(1)} ${h.toFixed(1)}" class="tpl-thumb" aria-hidden="true">${rooms}${walls}${posts}</svg>`;
  }

  function paintTemplateOptions(box) {
    const chosen = templateId ? templateById(templateId) : null;
    const groups = ["Passive solar", "Barndominium (H-shaped)", "China", "Japan", "Korea"].filter((group) => TEMPLATES.some((item) => item.group === group)).map((group) => `
      <p class="opt-label">${group}</p>
      <div class="tpl-grid">${TEMPLATES.filter((item) => item.group === group).map((item) => `
        <button type="button" class="tpl-card" data-template="${item.id}" aria-pressed="${item.id === templateId}" title="${escapeAttr(item.about)}">
          ${templateThumb(item)}<span>${escapeHtml(item.name)}</span>
        </button>`).join("")}</div>`).join("");
    const g = chosen ? templateGeometry(chosen) : null;
    const size = g ? `${plainFeet(g.box.x1 - g.box.x0)} × ${plainFeet(g.box.y1 - g.box.y0)}` : "";
    box.innerHTML = `<div class="solar-panel tpl-panel">
      ${chosen ? `<section class="solar-sec tpl-chosen">
        <p class="opt-label">${escapeHtml(chosen.name)} · ${escapeHtml(size)}</p>
        <p class="fine">${escapeHtml(chosen.about)}</p>
        <div class="seg"><button type="button" data-tpl-turn="1">⟲ Turn</button><button type="button" data-tpl-turn="-1">⟳ Turn</button></div>
        <p class="fine">Move over the plan and click to place it. R turns it. It lands as ordinary walls, rooms, doors, windows, and posts, with its own roofs.</p>
        <details class="tech"><summary>Sources</summary>${chosen.sources.map((id) => TEMPLATE_SOURCES[id]).filter(Boolean).map((src) => `<p class="fine"><a href="${escapeAttr(src.url)}" target="_blank" rel="noopener">${escapeHtml(src.name)}</a></p>`).join("")}<p class="fine">Bay sizes follow each tradition's module. Platform and floor heights are placeholders to adjust.</p></details>
      </section>` : `<p class="fine">Pick a building. A see-through copy follows the pointer until you click.</p>`}
      ${groups}
    </div>`;
    box.querySelectorAll("[data-template]").forEach((button) => {
      button.addEventListener("click", () => {
        templateId = button.dataset.template === templateId ? null : button.dataset.template;
        templateTurns = 0;
        optionsKey = "";
        publish();
      });
    });
    box.querySelectorAll("[data-tpl-turn]").forEach((button) => {
      button.addEventListener("click", () => {
        turnTemplate(Number(button.dataset.tplTurn));
      });
    });
  }

  function paintColumnOptions(box) {
    const spacings = [...BAYS.filter((bay) => bay.feet).map((bay) => [bay.feet, bay.label]), [4, "4 ft"]];
    box.innerHTML = `<div class="solar-panel">
      <section class="solar-sec">
        <p class="opt-label">Post size</p>
        <div class="swatch-row">${COLUMN_SIZES.map(([size, label]) => `<button type="button" class="chip" data-col-size="${size}" aria-pressed="${Math.abs(columnSize - size) < 0.01}">${label}</button>`).join("")}</div>
        <div class="seg">${["round", "square"].map((shape) => `<button type="button" data-col-shape="${shape}" aria-pressed="${columnShape === shape}">${shape === "round" ? "Round" : "Square"}</button>`).join("")}</div>
      </section>
      <section class="solar-sec">
        <p class="opt-label">Place</p>
        <div class="seg"><button type="button" data-col-row="0" aria-pressed="${!columnRow}">One at a time</button><button type="button" data-col-row="1" aria-pressed="${columnRow}">A row</button></div>
        ${columnRow ? `<p class="opt-label">Spacing</p><div class="swatch-row">${spacings.map(([feet, label]) => `<button type="button" class="chip" data-col-spacing="${feet}" aria-pressed="${Math.abs(columnSpacing - feet) < 0.01}">${escapeHtml(label)}</button>`).join("")}</div><p class="fine">Drag along a veranda edge. Posts go at both ends and evenly between, as close to the spacing as fits.</p>` : ""}
        <p class="fine">Posts carry the roof over verandas (engawa, toenmaru) and front galleries. Each runs from a stone base up to the roof. placeholder: needs engineer/code verification.</p>
      </section>
    </div>`;
    const set = (fn) => {
      fn();
      optionsKey = "";
      publish();
    };
    box.querySelectorAll("[data-col-size]").forEach((b) => b.addEventListener("click", () => set(() => { columnSize = Number(b.dataset.colSize); })));
    box.querySelectorAll("[data-col-shape]").forEach((b) => b.addEventListener("click", () => set(() => { columnShape = b.dataset.colShape; })));
    box.querySelectorAll("[data-col-row]").forEach((b) => b.addEventListener("click", () => set(() => { columnRow = b.dataset.colRow === "1"; })));
    box.querySelectorAll("[data-col-spacing]").forEach((b) => b.addEventListener("click", () => set(() => { columnSpacing = Number(b.dataset.colSpacing); })));
  }

  /** The Roof tool's per-building block: which roof, its form, ridge, curve, platform, and pitch. */
  function buildingRoofHtml(boxes) {
    const ids = boxes.map((box) => box.building);
    if (!ids.includes(roofBuilding)) roofBuilding = ids[0] || "main";
    const nameOf = (id) => house.buildings?.[id]?.name || (id === "main" ? "Main house" : id);
    const spec = roofSpec(house, roofBuilding);
    const own = house.buildings?.[roofBuilding] || {};
    const pitchOwn = Number(own.pitch) > 0 ? Number(own.pitch) : null;
    const picker = ids.length > 1
      ? `<p class="opt-label">Roof of</p><div class="swatch-row">${ids.map((id) => `<button type="button" class="chip" data-roof-of="${escapeAttr(id)}" aria-pressed="${id === roofBuilding}">${escapeHtml(nameOf(id))}</button>`).join("")}</div><p class="fine">Or click a roof on the plan.</p>`
      : "";
    return `<section class="solar-sec">
      ${picker}
      <p class="opt-label">Form${ids.length > 1 ? ` · ${escapeHtml(nameOf(roofBuilding))}` : ""}</p>
      <div class="swatch-row">${ROOF_STYLES.map(([id, label]) => `<button type="button" class="chip" data-b-style="${id}" aria-pressed="${spec.style === id}">${label}</button>`).join("")}</div>
      <p class="opt-label">Ridge runs</p>
      <div class="seg">${[["east-west", "East–west"], ["north-south", "North–south"], ["auto", "Long way"]].map(([id, label]) => `<button type="button" data-b-ridge="${id}" aria-pressed="${spec.ridge === id}">${label}</button>`).join("")}</div>
      <p class="opt-label">Eave curve</p>
      <div class="swatch-row">${[[0, "Straight"], [0.2, "Gentle"], [0.4, "Chinese"], [0.6, "Korean"], [1, "Strong"]].map(([value, label]) => `<button type="button" class="chip" data-b-curve="${value}" aria-pressed="${Math.abs(spec.curve - value) < 0.01}">${label}</button>`).join("")}</div>
      <p class="opt-label">Platform under it</p>
      <div class="swatch-row">${[[0, "None"], [1, "1 ft"], [1.5, "1 ft 6 in"], [2, "2 ft"], [3, "3 ft"]].map(([value, label]) => `<button type="button" class="chip" data-b-platform="${value}" aria-pressed="${Math.abs(spec.platform - value) < 0.01}">${label}</button>`).join("")}</div>
      <p class="opt-label">Pitch of this roof</p>
      <div class="swatch-row"><button type="button" class="chip" data-b-pitch="0" aria-pressed="${!pitchOwn}">Same as house</button>${[4, 6, 8, 10, 12].map((n) => `<button type="button" class="chip" data-b-pitch="${n}" aria-pressed="${!!pitchOwn && Math.abs(pitchOwn * 12 - n) < 0.05}">${n}:12</button>`).join("")}</div>
      <p class="fine">Hip and gable: Chinese xieshan, Japanese irimoya, Korean paljak. Hip: wudian, yosemune. Gable runs past the end walls (xuanshan, kirizuma). Flush gable stops at them (yingshan). A platform raises the floors on it to its top.</p>
    </section>`;
  }

  function bindBuildingRoof(box, save) {
    const edit = (fn, note) => save((next) => {
      next.buildings = { ...(next.buildings || {}) };
      const entry = { ...(next.buildings[roofBuilding] || {}) };
      if (!entry.name) entry.name = roofBuilding === "main" ? "Main house" : roofBuilding;
      fn(entry, next);
      next.buildings[roofBuilding] = entry;
    }, note);
    box.querySelectorAll("[data-roof-of]").forEach((b) => b.addEventListener("click", () => {
      roofBuilding = b.dataset.roofOf;
      optionsKey = "";
      publish();
    }));
    box.querySelectorAll("[data-b-style]").forEach((b) => b.addEventListener("click", () => edit((entry) => { entry.style = b.dataset.bStyle; }, "changing a roof form")));
    box.querySelectorAll("[data-b-ridge]").forEach((b) => b.addEventListener("click", () => edit((entry) => { entry.ridge = b.dataset.bRidge; }, "turning a ridge")));
    box.querySelectorAll("[data-b-curve]").forEach((b) => b.addEventListener("click", () => edit((entry) => { entry.curve = Number(b.dataset.bCurve); }, "changing the eave curve")));
    box.querySelectorAll("[data-b-pitch]").forEach((b) => b.addEventListener("click", () => edit((entry) => {
      const n = Number(b.dataset.bPitch);
      if (n > 0) entry.pitch = Math.round((n / 12) * 10000) / 10000;
      else delete entry.pitch;
    }, "changing a roof pitch")));
    box.querySelectorAll("[data-b-platform]").forEach((b) => b.addEventListener("click", () => edit((entry, next) => {
      const value = Number(b.dataset.bPlatform);
      const old = Number(entry.platform) || 0;
      if (value > 0) entry.platform = value;
      else delete entry.platform;
      // Floors that sat on the old platform top (or on the ground) move to the new top.
      for (const room of next.rooms || []) {
        if ((room.building || "main") !== roofBuilding) continue;
        const level = Number(room.floorLevel) || 0;
        if (Math.abs(level - old) > 0.01) continue;
        if (value > 0) room.floorLevel = value;
        else delete room.floorLevel;
      }
    }, "changing a platform")));
  }

  function paintRoofOptions(box) {
    const view = getViewState();
    const full = isFutureShown(view);
    const roof = house.roof || {};
    const place = designPlace(house);
    const eaves = currentEaves(house, full);
    const rise = Number(roof.pitchRiseOverRun) || 0.5;
    const pitchText = (r) => `${(r * 12).toFixed(1).replace(/\.0$/, "")}:12`;
    const tile = (id, value, label) => `<label class="measure-tile"><input id="${id}" value="${escapeAttr(value)}" autocomplete="off" inputmode="decimal" /><span>${label}</span></label>`;
    const c = roof.clerestory;
    const g = c ? clerestoryGeometry(house, clerestoryBox(roofFootprints(house, full)), full) : null;
    let clerestoryHtml = "";
    if (g) {
      const notes = [];
      const upper = g.upperPitch * 12;
      notes.push(`High roof ${upper.toFixed(1)}:12. ${Math.round(g.glassArea)} sq ft of glass, ${plainFeet(g.glassX1 - g.glassX0)} long, its bottom ${plainFeet(g.sill)} above the floor.`);
      if (upper < 2) notes.push("The high roof is very flat (under 2:12). Make the glass shorter or move it back.");
      if (upper > 12) notes.push("The high roof is steeper than 12:12. Move the glass forward or make it taller only if you want that look.");
      let eaveHtml = "";
      if (place) {
        const sun = noonSun(place);
        const winter = sun.find((d) => d.id === "winter");
        const climate = climateClass(house);
        const rule = CLIMATE_RULES[climate.kind];
        const summer = sun.find((d) => d.id === rule.summerDay);
        const faceAz = g.face === "south" ? 180 : 0;
        const tanOf = (d) => {
          const cos = Math.cos(((d.azimuth - faceAz) * Math.PI) / 180);
          return cos > 0.02 ? Math.tan((d.altitude * Math.PI) / 180) / cos : null;
        };
        const tw = tanOf(winter);
        const ts = tanOf(summer);
        if (tw) {
          const line = Math.min(g.glassTop, g.eaveHeight - g.eave * tw);
          const room = Math.abs(g.backFace - g.stepY);
          if (line <= g.sill) notes.push("The high roof's eave keeps the Dec 21 noon sun off the glass. Shorten the eave.");
          else if (g.sill / tw <= room) notes.push(`Dec 21 noon sun reaches the floor ${plainFeet(g.sill / tw)} to ${plainFeet(Math.min(room, line / tw))} past the glass${line / tw > room ? ", and climbs the back wall" : ""} (if nothing is in the way).`);
          else notes.push(`Dec 21 noon sun crosses the house and lands on the back wall, ${plainFeet(Math.max(0, g.sill - room * tw))} to ${plainFeet(line - room * tw)} up (if nothing is in the way). That is what thermal mass on that wall is for.`);
        } else {
          notes.push("This glass faces away from the sun: steady daylight, no direct winter sun.");
        }
        if (tw && ts) {
          const target = rule.target === "middle" ? g.sill + g.glass / 2 : g.sill;
          const range = clerestoryEaveRange(g, target, ts, tw);
          if (range.ok && Number.isFinite(range.min)) {
            const use = Math.ceil(range.min * 12) / 12;
            eaveHtml = `<p class="fine">For ${escapeHtml(rule.label.toLowerCase())} climate rules, the high roof's eave works from ${escapeHtml(plainFeet(range.min))}${Number.isFinite(range.max) ? ` to ${escapeHtml(plainFeet(range.max))}` : " up"}.</p><button type="button" class="chip" data-cl-eave="${use}">Use ${escapeHtml(plainFeet(use))}</button>`;
          } else {
            eaveHtml = `<p class="fine">No eave depth both shades this glass at summer noon and leaves it in full winter sun. Shorter glass helps.</p>`;
          }
        }
      } else {
        notes.push("Pick a place in the Solar tool to see where the sun lands and get an eave size.");
      }
      clerestoryHtml = `
        <p class="opt-label">Clerestory glass faces</p>
        <div class="seg">${["south", "north"].map((face) => `<button type="button" data-cl-face="${face}" aria-pressed="${g.face === face}">${face === "south" ? "South" : "North"}</button>`).join("")}</div>
        <div class="measure-tiles op-tiles">
          ${tile("cl-glass", plainFeet(g.glass), "Glass height")}
          ${tile("cl-setback", plainFeet(g.setback), `Back from ${g.face} wall`)}
          ${tile("cl-eave", plainFeet(g.eave), "High roof eave")}
        </div>
        ${notes.map((note) => `<p class="fine">${escapeHtml(note)}</p>`).join("")}
        ${eaveHtml}`;
    }
    const roofBoxes = roofFootprints(house, full);
    box.innerHTML = `<div class="solar-panel roof-panel">
      ${c ? "" : buildingRoofHtml(roofBoxes)}
      <section class="solar-sec">
        <p class="opt-label">Roof shape</p>
        <div class="seg">
          <button type="button" data-roof-shape="hip" aria-pressed="${!c}">Hip and gable</button>
          <button type="button" data-roof-shape="clerestory" aria-pressed="${!!c}">Clerestory</button>
        </div>
        ${clerestoryHtml}
      </section>
      <section class="solar-sec">
        <p class="opt-label">${g ? "Low roof pitch" : "Pitch"} · ${escapeHtml(pitchText(g ? g.pitch : rise))} (${(Math.atan(g ? g.pitch : rise) * 180 / Math.PI).toFixed(1)}°)</p>
        <div class="swatch-row">${[2, 3, 4, 6, 8, 10, 12].map((n) => `<button type="button" class="chip" data-roof-pitch="${n}" aria-pressed="${Math.abs((g ? g.pitch : rise) * 12 - n) < 0.05}">${n}:12</button>`).join("")}</div>
        ${g ? `<p class="fine">The high roof's pitch follows from the glass height and where the glass sits.</p>` : ""}
      </section>
      <section class="solar-sec">
        <p class="opt-label">Eaves past the walls</p>
        <div class="measure-tiles op-tiles">
          ${["south", "north", "east", "west"].map((side) => tile(`eave-${side}`, plainFeet(eaves[side]), side[0].toUpperCase() + side.slice(1))).join("")}
        </div>
        <p class="fine">The Solar tool suggests the sun-side eave. The roof is still placeholder massing, not a framed roof.</p>
      </section>
    </div>`;
    const save = (fn, note) => {
      const next = cloneHouse(house);
      fn(next);
      for (const item of next.skylights || []) refreshSkylight(next, item);
      commit(next, house, note);
      optionsKey = "";
      publish();
    };
    bindBuildingRoof(box, save);
    const bind = (id, apply) => {
      const input = box.querySelector(`#${id}`);
      if (!input) return;
      const run = () => {
        const value = parseLength(input.value);
        if (!Number.isFinite(value) || value < 0) {
          optionsKey = "";
          publish();
          return;
        }
        apply(value);
      };
      input.addEventListener("keydown", (event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        input.blur();
      });
      input.addEventListener("change", run);
    };
    box.querySelectorAll("[data-roof-shape]").forEach((button) => {
      button.addEventListener("click", () => save((next) => {
        if (button.dataset.roofShape === "hip") {
          delete next.roof.clerestory;
          return;
        }
        if (next.roof.clerestory) return;
        next.roof.clerestory = { face: place && place.lat < 0 ? "north" : "south", setback: 0, glass: 3, eave: 2, lowPitch: 0.25 };
        const made = clerestoryGeometry(next, clerestoryBox(roofFootprints(next, full)), full);
        if (made) next.roof.clerestory.setback = Math.round(made.setback * 4) / 4;
      }, "changing the roof shape"));
    });
    box.querySelectorAll("[data-cl-face]").forEach((button) => {
      button.addEventListener("click", () => save((next) => { next.roof.clerestory.face = button.dataset.clFace; }, "turning the clerestory"));
    });
    bind("cl-glass", (value) => save((next) => { next.roof.clerestory.glass = Math.max(0.5, value); }, "changing the clerestory glass"));
    bind("cl-setback", (value) => save((next) => { next.roof.clerestory.setback = Math.max(1, value); }, "moving the clerestory"));
    bind("cl-eave", (value) => save((next) => { next.roof.clerestory.eave = value; }, "changing the clerestory eave"));
    box.querySelector("[data-cl-eave]")?.addEventListener("click", (event) => {
      const value = Number(event.currentTarget.dataset.clEave);
      save((next) => { next.roof.clerestory.eave = value; }, "sizing the clerestory eave");
    });
    box.querySelectorAll("[data-roof-pitch]").forEach((button) => {
      button.addEventListener("click", () => {
        const n = Number(button.dataset.roofPitch);
        save((next) => {
          if (next.roof.clerestory) {
            next.roof.clerestory.lowPitch = n / 12;
            return;
          }
          next.roof.pitchRiseOverRun = n / 12;
          next.roof.pitch = `${n}:12`;
        }, "changing the roof pitch");
      });
    });
    for (const side of ["south", "north", "east", "west"]) {
      bind(`eave-${side}`, (value) => save((next) => {
        next.roof.eaves = { ...currentEaves(house, full), [side]: value };
      }, "changing an eave"));
    }
  }

  function pickPlace(item) {
    const next = cloneHouse(house);
    next.solar = { ...(next.solar || {}), place: { name: item.name, lat: Math.round(item.lat * 10000) / 10000, lon: Math.round(item.lon * 10000) / 10000 } };
    solarUi.results = [];
    solarUi.searching = false;
    solarUi.searchNote = "";
    commit(next, house, "choosing a reference place");
    optionsKey = "";
    announce(`Using ${item.name} for the sun.`);
    publish();
    fetchClimate(true);
  }

  /** Look up the climate once for a new place (the lot or a reference place). */
  function maybeFetchClimate() {
    const place = designPlace(house);
    if (!place || solarUi.climateBusy) return;
    const stored = house.solar?.climate;
    const key = `${place.lat.toFixed(2)},${place.lon.toFixed(2)}`;
    if (stored && Math.abs(stored.lat - place.lat) < 0.05 && Math.abs(stored.lon - place.lon) < 0.05) return;
    if (solarUi.climateTriedFor === key) return;
    fetchClimate(false);
  }

  /**
   * Ten full years of daily mean temperature from Open-Meteo's historical
   * archive, turned into heating (65 °F) and cooling (75 °F) degree days.
   */
  function fetchClimate(force) {
    const place = designPlace(house);
    if (!place || solarUi.climateBusy) return;
    const key = `${place.lat.toFixed(2)},${place.lon.toFixed(2)}`;
    if (!force && solarUi.climateTriedFor === key) return;
    solarUi.climateTriedFor = key;
    solarUi.climateBusy = true;
    solarUi.climateNote = "";
    const endYear = new Date().getFullYear() - 1;
    const startYear = endYear - 9;
    const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${place.lat}&longitude=${place.lon}&start_date=${startYear}-01-01&end_date=${endYear}-12-31&daily=temperature_2m_mean&timezone=auto`;
    fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json();
      })
      .then((data) => {
        const means = data?.daily?.temperature_2m_mean || [];
        if (means.length < 365 * 5) throw new Error("short");
        const days = degreeDays(means, means.length / 365.25);
        const next = cloneHouse(house);
        next.solar = {
          ...(next.solar || {}),
          climate: {
            ...days,
            years: `${startYear}–${endYear}`,
            lat: place.lat,
            lon: place.lon,
            source: "Open-Meteo historical weather (ERA5 reanalysis), daily mean temperature",
            url: "https://open-meteo.com/en/docs/historical-weather-api",
            checked: new Date().toISOString().slice(0, 10),
          },
        };
        commit(next, house, "looking up the climate");
      })
      .catch(() => {
        solarUi.climateNote = "Couldn't reach the climate data, so it uses Moderate. Pick the climate below if you know it.";
      })
      .finally(() => {
        solarUi.climateBusy = false;
        optionsKey = "";
        publish();
      });
  }

  /** Which compass end of a wall its start (or end) point is. */
  function endName(wall, which) {
    const dx = wall.end.x - wall.start.x;
    const dy = wall.end.y - wall.start.y;
    const startIs = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? "west" : "east") : (dy > 0 ? "south" : "north");
    const opposite = { west: "east", east: "west", south: "north", north: "south" };
    return which === "start" ? startIs : opposite[startIs];
  }

  /**
   * The door or window card: width, height, sill, and head as typed tiles, and
   * where it sits along the wall (from either end, or centered). Windows also
   * get their noon sun through the year and an awning.
   */
  function paintOpeningInspector() {
    const opening = house.openings.find((item) => item.id === selection.id);
    const wall = opening && house.walls.find((item) => item.id === opening.wallId);
    if (!opening || !wall) {
      inspector.hidden = true;
      inspector.innerHTML = "";
      return;
    }
    const isWindow = opening.type === "window";
    const length = wallLength(wall);
    const wallTop = Number(wall.height) || 10;
    const headerHeight = Number(opening.header?.height) || 0;
    const head = (opening.sill || 0) + opening.height;
    const facing = wallFacing(house, wall, isFutureShown(getViewState()) || wall.phase === "future");
    const startEnd = endName(wall, "start");
    const otherEnd = endName(wall, "end");
    const fromOther = length - opening.offset - opening.width;
    const place = designPlace(house);
    const solar = isWindow && place ? windowSolar(house, opening, place, { full: isFutureShown(getViewState()) }) : null;
    const sunLine = solar
      ? `<p class="fine sun-line">Noon sun on the glass: ${solar.days.map((day) => `${day.label} <strong>${day.direct ? `${Math.round(day.litShare * 100)}%` : "none"}</strong>`).join(" · ")}</p>`
      : "";
    const awning = opening.awning;
    const suggestion = solar?.suggestion;
    const tile = (id, value, label) => `<label class="measure-tile"><input id="${id}" value="${escapeAttr(plainFeet(value))}" autocomplete="off" inputmode="decimal" /><span>${label}</span></label>`;
    inspector.innerHTML = `
      ${gameHead(`${isWindow ? "Window" : opening.style === "folding" ? "Folding glass wall" : "Door"} · ${compassName(facing.azimuth)} wall`, warnings.filter((item) => item.target?.id === opening.id), { list: true })}
      ${isWindow ? "" : `<div class="swatch-row">${DOOR_STYLES.map(([id, label]) => `<button type="button" class="chip" data-door-style="${id}" aria-pressed="${(opening.style || "swing") === id}">${label}</button>`).join("")}</div>`}
      ${opening.style === "folding" ? `<p class="fine">${foldingPanels(opening.width)} glass panels, about ${escapeHtml(plainFeet(opening.width / foldingPanels(opening.width)))} each, that fold and stack to the sides. Over 16 ft the header becomes a beam the engineer sizes.</p>` : ""}
      <div class="measure-tiles op-tiles">
        ${tile("op-width", opening.width, "Width")}
        ${tile("op-height", opening.height, "Height")}
        ${isWindow ? tile("op-sill", opening.sill || 0, "Sill") : ""}
        ${isWindow ? tile("op-head", head, "Top") : ""}
      </div>
      <div class="measure-tiles op-tiles">
        ${tile("op-from-start", opening.offset, `From ${startEnd} end`)}
        ${tile("op-from-end", fromOther, `From ${otherEnd} end`)}
        <button type="button" class="chip op-center" id="op-center">Center</button>
      </div>
      <p class="fine">Heights are from the floor. The header (${escapeHtml(opening.header?.label || "placeholder")}) needs ${escapeHtml(plainFeet(headerHeight))} above the top, so the top can go up to ${escapeHtml(plainFeet(wallTop - headerHeight))} on this ${escapeHtml(plainFeet(wallTop))} wall.</p>
      ${sunLine}
      ${isWindow ? `<details class="tech awning-box" ${awning ? "open" : ""}>
        <summary>Awning${awning ? ` · ${escapeHtml(plainFeet(awning.depth))} deep` : ""}</summary>
        ${awning ? `<div class="measure-tiles">
          ${tile("aw-depth", awning.depth, "Sticks out")}
          ${tile("aw-gap", awning.gap, "Above top")}
          ${tile("aw-extend", awning.extend || 0, "Past sides")}
        </div>` : `<p class="fine">A fixed shade over the window, on the outside of the wall.</p>`}
        <div class="card-row">
          ${suggestion ? `<button type="button" class="chip" id="aw-suggest" title="${escapeAttr(`${solar.rule.text}; all sun at Dec 21 noon`)}">${awning ? "Use" : "Add"} suggested: ${escapeHtml(plainFeet(suggestion.depth))} out, ${escapeHtml(plainFeet(suggestion.gap))} above</button>` : ""}
          ${!awning && !suggestion ? `<button type="button" class="chip" id="aw-add">Add awning</button>` : ""}
          ${awning ? `<button type="button" class="btn-quiet" id="aw-remove">Remove</button>` : ""}
        </div>
        ${suggestion?.capped ? `<p class="fine">The wall isn't tall enough to mount it high enough for full winter sun; the top ${escapeHtml(plainFeet(suggestion.winterShareLost))} of glass loses some Dec 21 noon sun.</p>` : ""}
        ${!place ? `<p class="fine">Pick a place in the Solar tool to get a suggested size.</p>` : ""}
      </details>` : ""}
      ${quietDelete(isWindow ? "Delete window" : "Delete door")}
    `;
    const change = (fn, note) => {
      const next = cloneHouse(house);
      const target = next.openings.find((item) => item.id === opening.id);
      const targetWall = next.walls.find((item) => item.id === opening.wallId);
      if (!target || !targetWall) return;
      const problem = fn(target, targetWall, next);
      if (problem) {
        announce(problem, false);
        paintInspector();
        return;
      }
      target.header = headerForSpan(target.width);
      const top = (target.sill || 0) + target.height;
      if (top + (target.header?.height || 0) > (Number(targetWall.height) || 10) + 1e-6) {
        announce(`The top would be ${plainFeet(top)}, but the header needs ${plainFeet(target.header.height)} above it on a ${plainFeet(Number(targetWall.height) || 10)} wall. Lower it or raise the wall.`, false);
        paintInspector();
        return;
      }
      if ((target.sill || 0) < -1e-6) {
        announce("The sill can't go below the floor.", false);
        paintInspector();
        return;
      }
      const fit = openingFits(targetWall, next.openings, target.offset, target.width, target.id);
      if (!fit.ok) {
        announce(fit.reason === "corner" ? "That would sit too close to the wall's end." : "That would overlap another door or window.", false);
        paintInspector();
        return;
      }
      commit(next, house, note);
      publish();
    };
    const bind = (id, apply) => {
      const input = inspector.querySelector(`#${id}`);
      if (!input) return;
      const run = () => {
        const value = parseLength(input.value);
        if (!Number.isFinite(value)) {
          paintInspector();
          return;
        }
        input.blur();
        apply(value);
      };
      input.addEventListener("keydown", (event) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        run();
      });
      input.addEventListener("change", run);
    };
    bind("op-width", (value) => change((t) => {
      if (!(value > 0)) return "The width has to be more than zero.";
      t.width = value;
    }, "changing the width"));
    bind("op-height", (value) => change((t) => {
      if (!(value > 0)) return "The height has to be more than zero.";
      t.height = value;
    }, "changing the height"));
    bind("op-sill", (value) => change((t) => { t.sill = value; }, "changing the sill height"));
    bind("op-head", (value) => change((t) => {
      t.sill = value - t.height;
    }, "moving the window up or down"));
    bind("op-from-start", (value) => change((t) => { t.offset = value; }, "moving it along the wall"));
    bind("op-from-end", (value) => change((t, w) => { t.offset = wallLength(w) - value - t.width; }, "moving it along the wall"));
    inspector.querySelectorAll("[data-door-style]").forEach((button) => {
      button.addEventListener("click", () => change((t) => {
        t.style = button.dataset.doorStyle;
        if (t.style === "folding" && t.height < 7) t.height = 8;
        delete t.hinge;
        delete t.swingSide;
        if (t.style === "swing") { t.hinge = "start"; t.swingSide = "left"; }
      }, "changing the door style"));
    });
    inspector.querySelector("#op-center")?.addEventListener("click", () => change((t, w) => {
      t.offset = (wallLength(w) - t.width) / 2;
    }, "centering it on the wall"));
    const setAwning = (patch, note) => change((t) => {
      t.awning = { depth: 2, gap: 0.5, extend: 1, ...(t.awning || {}), ...patch };
      if (!(t.awning.depth > 0)) return "An awning has to stick out more than zero.";
      if (t.awning.gap < 0 || t.awning.extend < 0) return "Use zero or more.";
    }, note);
    bind("aw-depth", (value) => setAwning({ depth: value }, "changing the awning"));
    bind("aw-gap", (value) => setAwning({ gap: value }, "changing the awning"));
    bind("aw-extend", (value) => setAwning({ extend: value }, "changing the awning"));
    inspector.querySelector("#aw-add")?.addEventListener("click", () => setAwning({}, "adding an awning"));
    inspector.querySelector("#aw-suggest")?.addEventListener("click", () => setAwning({
      depth: Math.ceil(suggestion.depth * 12) / 12,
      gap: Math.floor(suggestion.gap * 24) / 24,
      extend: awning?.extend ?? Math.ceil(suggestion.depth * 12) / 12,
    }, "sizing the awning for the sun"));
    inspector.querySelector("#aw-remove")?.addEventListener("click", () => change((t) => { delete t.awning; }, "removing the awning"));
    inspector.querySelector("#edit-delete").addEventListener("click", eraseSelection);
  }

  function paintColumnInspector() {
    const item = (house.columns || []).find((entry) => entry.id === selection.id);
    if (!item) {
      inspector.hidden = true;
      inspector.innerHTML = "";
      return;
    }
    const owner = item.building ? house.buildings?.[item.building]?.name : "";
    inspector.innerHTML = `
      ${gameHead("Column", [])}
      <p>${owner ? `A post of the ${escapeHtml(owner.toLowerCase())}. ` : ""}It runs from a stone base up to the underside of the roof. Drag it to move it.</p>
      <p class="opt-label">Size</p>
      <div class="swatch-row">${COLUMN_SIZES.map(([size, label]) => `<button type="button" class="chip" data-col-size="${size}" aria-pressed="${Math.abs((Number(item.size) || 0.75) - size) < 0.01}">${label}</button>`).join("")}</div>
      <div class="measure-tiles"><label class="measure-tile"><input id="col-size" value="${escapeAttr(plainFeet(Number(item.size) || 0.75))}" autocomplete="off" inputmode="decimal" /><span>Across</span></label></div>
      <div class="seg">${["round", "square"].map((shape) => `<button type="button" data-col-shape="${shape}" aria-pressed="${(item.shape || "round") === shape}">${shape === "round" ? "Round" : "Square"}</button>`).join("")}</div>
      <p class="fine">placeholder: needs engineer/code verification. Post size and base are not engineered.</p>
      ${selectionCostHtml(house, selection)}
      ${quietDelete("Delete column")}
    `;
    const save = (fn, note) => {
      const next = cloneHouse(house);
      const target = (next.columns || []).find((entry) => entry.id === item.id);
      if (!target) return;
      fn(target);
      commit(next, house, note);
      publish();
    };
    typedSize(inspector.querySelector("#col-size"), (feet) => save((target) => { target.size = feet; }, "changing a column size"));
    inspector.querySelectorAll("[data-col-size]").forEach((button) => {
      button.addEventListener("click", () => save((target) => { target.size = Number(button.dataset.colSize); }, "changing a column size"));
    });
    inspector.querySelectorAll("[data-col-shape]").forEach((button) => {
      button.addEventListener("click", () => save((target) => { target.shape = button.dataset.colShape; }, "changing a column shape"));
    });
    inspector.querySelector("#edit-delete").addEventListener("click", eraseSelection);
  }

  function paintSkylightInspector() {
    const item = (house.skylights || []).find((entry) => entry.id === selection.id);
    if (!item) {
      inspector.hidden = true;
      inspector.innerHTML = "";
      return;
    }
    const build = skylightBuild(house, item, isFutureShown(getViewState()));
    const room = build.room;
    const notes = skylightNotes(build);
    const problems = build.problems.map((problem) => `<p class="sky-problem">${escapeHtml(problem.text)}</p>`).join("");
    inspector.innerHTML = `
      ${gameHead(`Skylight · ${build.model.id}`, [])}
      <p>${room?.name ? `Over the ${escapeHtml(room.name.toLowerCase())}` : "Not over a room"}${build.roof ? `, ${escapeHtml(build.roof.face)} roof at ${build.pitchDeg.toFixed(1)}°` : ""}. Drag it to move it.</p>
      ${problems}
      <div class="swatch-row">${SKYLIGHT_MODELS.map((model) => `<button type="button" class="chip" data-sky-size="${model.id}" aria-pressed="${model.id === build.model.id}" title="${escapeHtml(modelLabel(model.id))}">${model.id}</button>`).join("")}</div>
      <details class="tech sky-build">
        <summary>How it's built</summary>
        ${notes.map((note) => `<p class="fine">${escapeHtml(note)}</p>`).join("")}
      </details>
      ${selectionCostHtml(house, selection)}
      ${quietDelete("Delete skylight")}
    `;
    inspector.querySelectorAll("[data-sky-size]").forEach((button) => {
      button.addEventListener("click", () => {
        const next = cloneHouse(house);
        const target = (next.skylights || []).find((entry) => entry.id === item.id);
        if (!target) return;
        target.model = button.dataset.skySize;
        refreshSkylight(next, target);
        commit(next, house, "changing a skylight size");
        publish();
      });
    });
    inspector.querySelector("#edit-delete").addEventListener("click", eraseSelection);
  }

  function paintTutorial() {
    const dismissed = getViewState().dismissedHints || {};
    const text = mode === "build" ? (tool === "room" && roomKind === "greenhouse" ? "Drag a rectangle. Its walls and roof are glass; the roof slopes down to the south." : TOOL_HINTS[tool]) : "";
    tutorial.hidden = !text || dismissed[tool];
    if (tutorial.hidden) return;
    tutorial.className = "tool-hint";
    tutorial.innerHTML = `<span>${text}</span><button type="button" data-dismiss-hint>Got it</button>`;
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(house, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "house.json";
    link.click();
    URL.revokeObjectURL(link.href);
  }

  function importJson(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const decorated = decorateHouse(JSON.parse(String(reader.result)));
        if (!validate(decorated)) {
          warnings = [{ id: "import", severity: "warn", message: "That file doesn't match the house schema.", target: null }];
          publish();
          return;
        }
        const repairs = lastRepairs;
        past.push(house);
        future.length = 0;
        house = decorated;
        document.dispatchEvent(new CustomEvent("plan-imported"));
        fromSave = true;
        choose(null);
        saveLocal();
        refreshWarnings();
        pushViews();
        publish();
        plan.fit();
        model.frameHouse?.();
        if (repairs) announce(repairText(repairs), false);
        onDocument?.("import");
      } catch {
        warnings = [{ id: "import", severity: "warn", message: "That file isn't JSON this app can read.", target: null }];
        publish();
      }
    };
    reader.readAsText(file);
  }

  function guideBoxes() {
    const ratio = activeRatio();
    const boxes = [{
      x0: 0,
      y0: 0,
      x1: house.footprint.width,
      y1: house.footprint.depth,
      label: `${ratio.symbol || ratio.name} footprint`,
    }];
    if (selection?.type === "room") {
      const room = house.rooms.find((item) => item.id === selection.id);
      if (room) {
        const box = roomProportion(room, house.customRatios || []);
        boxes.push({ x0: box.x0, y0: box.y0, x1: box.x1, y1: box.y1, label: box.phrase });
      }
    }
    return boxes;
  }

  function areas() {
    let phase1 = 0;
    let all = 0;
    for (const room of house.rooms) {
      const area = polygonArea(room.polygon);
      all += area;
      if (room.phase === "phase1") phase1 += area;
    }
    return { phase1, all };
  }

  /** `keepView` is for a change to the same plan (a code-check fix): the camera stays put. */
  function loadHouse(doc, { keepView = false } = {}) {
    let decorated;
    try {
      decorated = decorateHouse(doc);
    } catch {
      return false;
    }
    if (!validate(decorated)) return false;
    const repairs = lastRepairs;
    past.push(house);
    undoNotes.push(keepView ? "a code-check fix" : "opening a saved plan");
    redoNotes.length = 0;
    if (past.length > 60) {
      past.shift();
      undoNotes.shift();
    }
    future.length = 0;
    house = decorated;
    choose(null);
    fromSave = true;
    if (!keepView) document.dispatchEvent(new CustomEvent("plan-imported"));
    try {
      saveLocal();
    } catch {
      // The Drive copy is still the one that was just read.
    }
    refreshWarnings();
    pushViews();
    if (repairs) announce(repairText(repairs), false);
    return true;
  }

  function setCost(partial) {
    const next = cloneHouse(house);
    next.cost = { ...(next.cost || {}), ...partial };
    commit(next);
  }

  function applySite(site) {
    if (!site?.parcel?.ring) return false;
    const next = cloneHouse(house);
    next.site = site;
    commit(next);
    return true;
  }

  function replaceDocument(doc) {
    past.length = 0;
    future.length = 0;
    siteGhosts = [];
    panelGhost = null;
    suggestNote = "";
    suggestKind = null;
    lastPreview = null;
    hoverWorld = null;
    hoverPlace = null;
    gesture = null;
    choose(null);
    if (!doc.sample && !(doc.rooms || []).length) patchViewState({ guideSkipped: false });
    house = decorateHouse(doc);
    fromSave = false;
    try {
      saveLocal();
    } catch {
      // Export still works if the browser store is full.
    }
    refreshWarnings();
    pushViews();
    publish();
    plan.fit();
  }

  function setDesignName(name) {
    const trimmed = String(name || "").trim();
    if (!trimmed || trimmed === house.name) return;
    const next = cloneHouse(house);
    next.name = trimmed;
    commit(next);
  }

  const laborDialog = document.querySelector("#labor-dialog");
  document.querySelector("#labor-open")?.addEventListener("click", () => {
    const rates = laborAssumption(house);
    const pipes = plumbingLabor(house);
    laborDialog.querySelector("#labor-device").value = rates.perDevice;
    laborDialog.querySelector("#labor-panel").value = rates.panel;
    laborDialog.querySelector("#labor-foot").value = rates.perFoot;
    laborDialog.querySelector("#plumb-fixture").value = pipes.perFixture;
    laborDialog.querySelector("#plumb-foot").value = pipes.perFoot;
  });
  const saveLaborDialog = () => {
    const next = cloneHouse(house);
    next.electrical.labor = {
      perDevice: Number(laborDialog.querySelector("#labor-device").value),
      panel: Number(laborDialog.querySelector("#labor-panel").value),
      perFoot: Number(laborDialog.querySelector("#labor-foot").value),
    };
    next.plumbing.labor = {
      perFixture: Number(laborDialog.querySelector("#plumb-fixture").value),
      perFoot: Number(laborDialog.querySelector("#plumb-foot").value),
    };
    commit(next);
  };
  for (const id of ["#labor-device", "#labor-panel", "#labor-foot", "#plumb-fixture", "#plumb-foot"]) {
    laborDialog.querySelector(id)?.addEventListener("change", saveLaborDialog);
  }

  return {
    house: () => house,
    areas,
    mode: () => mode,
    loadHouse,
    replaceDocument,
    isDirty: () => past.length > 0 || future.length > 0,
    applySite,
    setDesignName,
    setCost,
    selection: () => selection,
    /** Set the reference place the sun is worked out from (no real lot yet). */
    setSolarPlace: (item) => pickPlace(item),
  };
}

function plainPiece(kind) {
  const name = String(kind || "piece").replaceAll("-", " ");
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function inside(point, polygon) {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i];
    const b = polygon[j];
    const cross = (a.y > point.y) !== (b.y > point.y)
      && point.x < ((b.x - a.x) * (point.y - a.y)) / ((b.y - a.y) || 1e-9) + a.x;
    if (cross) hit = !hit;
  }
  return hit;
}

function escapeAttr(value) {
  return String(value).replace(/"/g, "&quot;");
}

function escapeHtml(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

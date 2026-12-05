import { wallLength } from "../lib/geom.js";
import { wallsOverlap } from "../build/walls.js";
import { openingFits } from "../build/openings.js";

/** Geometry-only checks. Stage 7 adds code rules through the same shape. */
export function geometryWarnings(house) {
  const warnings = [];
  for (let i = 0; i < house.walls.length; i += 1) {
    const wall = house.walls[i];
    if (wallLength(wall) < 0.4) {
      warnings.push({
        id: `short-${wall.id}`,
        severity: "warn",
        code: "geometry.short-wall",
        message: "This wall is too short.",
        why: "It's under 5 in. long, which is usually a leftover from a click or a drag.",
        target: { type: "wall", id: wall.id },
        fix: { id: "show-wall", label: "Show me", explain: "Delete it with Delete wall at the bottom of the wall card. Undo brings it back." },
      });
    }
    for (let j = i + 1; j < house.walls.length; j += 1) {
      const other = house.walls[j];
      if (!wallsOverlap(wall, other)) continue;
      warnings.push({
        id: `overlap-${wall.id}-${other.id}`,
        severity: "warn",
        code: "geometry.overlap",
        message: "Two walls overlap.",
        why: "Another wall is drawn on top of this one along the same line, so the plan counts the wall twice.",
        target: { type: "wall", id: wall.id },
        fix: {
          id: "select-other-wall",
          wallId: other.id,
          label: "Show the other wall",
          explain: "Select the wall on top of this one. If it's a copy, delete it with Delete wall at the bottom of its card.",
          result: "This is the other wall on the same line. If it's a copy, Delete wall at the bottom of this card removes it, and Undo brings it back.",
        },
      });
    }
  }
  for (const opening of house.openings) {
    const wall = house.walls.find((item) => item.id === opening.wallId);
    if (!wall) {
      warnings.push({
        id: `lost-${opening.id}`,
        severity: "warn",
        code: "geometry.opening-wall",
        message: "An opening is not on a wall.",
        target: { type: "opening", id: opening.id },
      });
      continue;
    }
    const fit = openingFits(wall, house.openings, opening.offset, opening.width, opening.id);
    if (!fit.ok) {
      warnings.push({
        id: `fit-${opening.id}`,
        severity: "warn",
        code: fit.reason === "corner" ? "geometry.corner-clearance" : "geometry.opening-overlap",
        message: fit.reason === "corner"
          ? "This opening is too close to a corner."
          : "This opening overlaps another opening.",
        target: { type: "opening", id: opening.id },
      });
    }
  }
  return warnings;
}

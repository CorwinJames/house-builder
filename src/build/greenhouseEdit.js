import { applyAssembly, cloneHouse } from "./walls.js";
import { DEFAULT_EXTERIOR_ID } from "./catalog.js";
import { GREENHOUSE_ASSEMBLY, greenhouseOnlyWallIds, roomEdgeWallIds } from "./greenhouse.js";

const PLAIN_NAMES = new Set(["", "Room", "Greenhouse"]);

/** This room's walls that no other (non-greenhouse) room uses. */
function ownWallIds(house, room) {
  const own = greenhouseOnlyWallIds(house);
  return [...roomEdgeWallIds(house, room)].filter((id) => own.has(id));
}

/**
 * Make a room a greenhouse: glass walls where the walls are its own (a wall it
 * shares with the house stays as it is), its own glass roof, heated or not.
 */
export function makeGreenhouse(house, roomId, { heated, tilt } = {}) {
  const next = cloneHouse(house);
  const room = next.rooms.find((item) => item.id === roomId);
  if (!room) return house;
  const wasGreenhouse = !!room.greenhouse;
  room.greenhouse = { tilt: tilt || room.greenhouse?.tilt || "winter" };
  const warm = heated ?? (wasGreenhouse ? room.areaKind !== "covered" : false);
  room.areaKind = warm ? "heated" : "covered";
  if (PLAIN_NAMES.has(String(room.name || "").trim())) room.name = "Greenhouse";
  if (!wasGreenhouse) room.finish = "earth";
  for (const id of ownWallIds(next, room)) {
    const index = next.walls.findIndex((wall) => wall.id === id);
    if (next.walls[index].assemblyId !== GREENHOUSE_ASSEMBLY) next.walls[index] = applyAssembly(next.walls[index], GREENHOUSE_ASSEMBLY);
  }
  return next;
}

/** Back to an ordinary heated room: its own glass walls become the default outside wall. */
export function unmakeGreenhouse(house, roomId) {
  const next = cloneHouse(house);
  const room = next.rooms.find((item) => item.id === roomId);
  if (!room?.greenhouse) return house;
  const ids = ownWallIds(next, room);
  delete room.greenhouse;
  delete room.areaKind;
  if (room.name === "Greenhouse") room.name = "Room";
  for (const id of ids) {
    const index = next.walls.findIndex((wall) => wall.id === id);
    if (next.walls[index].assemblyId === GREENHOUSE_ASSEMBLY) next.walls[index] = applyAssembly(next.walls[index], DEFAULT_EXTERIOR_ID);
  }
  return next;
}

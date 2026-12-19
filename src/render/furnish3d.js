import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { DINING_LENGTHS, curtainFabric, diningChairs, furnishing, furnishingElevation, furnishingHeight } from "../build/furnish.js";

/**
 * Furniture and fixtures in 3D at their real size, modelled from simple
 * parts so they read as what they are: rounded cushions and mattresses,
 * legs, drawer fronts and handles, basins, burners, wood, linen, ceramic,
 * and steel. Built in the piece's own frame (front is plan +y, which is
 * Three.js −Z; the back, against the wall, is plan −y), then turned and
 * moved into place. Materials are shared across rebuilds.
 */
const FURN_MATS = {};
function furnMat(color, { opacity = 1, rough = 0.6, metal = 0 } = {}) {
  const key = `${color}:${opacity}:${rough}:${metal}`;
  if (!FURN_MATS[key]) {
    FURN_MATS[key] = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
    FURN_MATS[key].userData.shared = true; // kept across rebuilds
  }
  return FURN_MATS[key];
}

const M = {
  oak: [0xc9a27c, { rough: 0.55 }],
  oakLight: [0xdcc09a, { rough: 0.55 }],
  walnut: [0x7a5236, { rough: 0.5 }],
  teak: [0xb07f52, { rough: 0.6 }],
  cedar: [0xc9965f, { rough: 0.7 }],
  linen: [0xefe8dc, { rough: 0.9 }],
  fabric: [0xc9bba6, { rough: 0.95 }],
  fabricDeep: [0xa8957c, { rough: 0.95 }],
  duvet: [0xdcd2c2, { rough: 0.95 }],
  white: [0xf7f5f0, { rough: 0.25 }],
  ceramic: [0xfbfaf7, { rough: 0.15 }],
  water: [0xbfe0ec, { rough: 0.1, opacity: 0.85 }],
  steel: [0xc9cdd1, { rough: 0.3, metal: 0.6 }],
  chrome: [0xdfe3e6, { rough: 0.15, metal: 0.9 }],
  black: [0x2b2a29, { rough: 0.4 }],
  iron: [0x3a3836, { rough: 0.7, metal: 0.3 }],
  glass: [0xbfe0ec, { rough: 0.05, opacity: 0.3 }],
  counter: [0xe9e4dc, { rough: 0.35 }],
  leaf: [0x5e8c4a, { rough: 0.8 }],
  leafDeep: [0x456f38, { rough: 0.8 }],
  soil: [0x5a4632, { rough: 1 }],
  terracotta: [0xb86b45, { rough: 0.8 }],
  rug: [0xd9c7ae, { rough: 1 }],
  rugBorder: [0xa98d6c, { rough: 1 }],
  shade: [0xf2e2b6, { rough: 0.9, opacity: 0.95 }],
  screen: [0x111111, { rough: 0.2, metal: 0.2 }],
  canvas: [0xe6d3a8, { rough: 0.95 }],
  bike: [0x3f6e8c, { rough: 0.4, metal: 0.4 }],
};
const mat = (name) => furnMat(M[name][0], M[name][1]);

export function furnishingModel(item) {
  const W = item.width || 2;
  const D = item.depth || 2;
  const H = furnishingHeight(item.kind) || 3;
  const E = furnishingElevation(item.kind);
  const group = new THREE.Group();
  const kind = item.kind || "";
  // Parts are placed by plan coordinates in the piece's frame: x across, y (plan) front-back, z up.
  const add = (geometry, material, x, z, y) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, z, -y);
    mesh.castShadow = material.transparent !== true;
    mesh.receiveShadow = true;
    mesh.userData.pick = { type: "furniture", id: item.id };
    group.add(mesh);
    return mesh;
  };
  const m = (name) => (typeof name === "string" ? mat(name) : name);
  // A box from z0 up by h, centred at (x, y).
  const box = (w, h, d, x, z0, y, name) => add(new THREE.BoxGeometry(Math.max(0.01, w), Math.max(0.01, h), Math.max(0.01, d)), m(name), x, z0 + h / 2, y);
  const soft = (w, h, d, x, z0, y, name, r = 0.12) => add(new RoundedBoxGeometry(Math.max(0.02, w), Math.max(0.02, h), Math.max(0.02, d), 2, Math.min(r, w / 2.2, h / 2.2, d / 2.2)), m(name), x, z0 + h / 2, y);
  const cyl = (r, h, x, z0, y, name, rTop = r, seg = 24) => add(new THREE.CylinderGeometry(rTop, r, h, seg), m(name), x, z0 + h / 2, y);
  const disc = (r, x, z, y, name) => cyl(r, 0.02, x, z, y, name);
  const legs = (w, d, h, inset, name, r = 0.07, y0 = 0, x0 = 0) => {
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cyl(r, h, x0 + sx * (w / 2 - inset), 0, y0 + sy * (d / 2 - inset), name, r * 0.8, 10);
  };
  const handle = (w, x, z, y) => box(w, 0.04, 0.05, x, z, y + 0.03, "chrome");
  const front = D / 2;
  const back = -D / 2;

  const bed = (z = 0, Wb = W, Db = D) => {
    const head = Math.min(0.25, Db * 0.05);
    soft(Wb, 0.5, Db - head, 0, z + 0.35, head / 2, "oak", 0.06); // frame
    legs(Wb, Db - head, 0.35, 0.15, "walnut", 0.08, head / 2);
    soft(Wb - 0.2, 0.75, Db - head - 0.2, 0, z + 0.8, head / 2, "linen", 0.15); // mattress
    const pillows = Wb >= 4 ? 2 : 1;
    const pw = (Wb - 0.5 - (pillows - 1) * 0.25) / pillows;
    for (let i = 0; i < pillows; i += 1) soft(pw, 0.35, 1.1, -Wb / 2 + 0.25 + pw / 2 + i * (pw + 0.25), z + 1.5, -Db / 2 + head + 0.8, "ceramic", 0.15);
    soft(Wb - 0.1, 0.15, Db - head - 2, 0, z + 1.5, -Db / 2 + head + 1.75 + (Db - head - 2) / 2, "duvet", 0.07);
    soft(Wb - 0.1, 0.22, 0.5, 0, z + 1.5, -Db / 2 + head + 1.6, "duvet", 0.1); // the fold
    if (z === 0) box(Wb, H + 0.3, head, 0, 0, -Db / 2 + head / 2, "walnut"); // headboard
  };
  const seating = (seats) => {
    const armW = Math.min(0.55, W * 0.15);
    const backD = Math.min(0.75, D * 0.25);
    legs(W, D, 0.35, 0.2, "walnut", 0.06);
    soft(W, 0.75, D, 0, 0.35, 0, "fabricDeep", 0.15);
    soft(W - 2 * armW, H - 1.1, backD, 0, 1.1, back + backD / 2, "fabricDeep", 0.2);
    soft(armW, 1.1, D, -W / 2 + armW / 2, 0.75, 0, "fabricDeep", 0.2);
    soft(armW, 1.1, D, W / 2 - armW / 2, 0.75, 0, "fabricDeep", 0.2);
    const cw = (W - 2 * armW) / seats;
    for (let i = 0; i < seats; i += 1) {
      const cx = -W / 2 + armW + cw * (i + 0.5);
      soft(cw - 0.05, 0.4, D - backD - 0.05, cx, 1.1, back + backD + (D - backD) / 2, "fabric", 0.15);
      soft(cw - 0.1, 1.15, 0.45, cx, 1.45, back + backD + 0.15, "fabric", 0.18);
    }
  };
  const chairAt = (x, y, facing, seatName = "oakLight", frameName = "walnut") => {
    const a = (facing * Math.PI) / 180;
    const cg = new THREE.Group();
    const parts = [];
    const push = (geometry, material, px, pz, py) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(px, pz, -py);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.pick = { type: "furniture", id: item.id };
      parts.push(mesh);
    };
    // Facing +x in its own frame: the back on −x.
    push(new RoundedBoxGeometry(1.45, 0.15, 1.45, 2, 0.05), m(seatName), 0, 1.5, 0);
    push(new RoundedBoxGeometry(0.12, 1.45, 1.4, 2, 0.04), m(frameName), -0.68, 2.3, 0);
    for (const [lx, ly] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) push(new THREE.CylinderGeometry(0.045, 0.04, 1.45, 8), m(frameName), lx, 0.725, ly);
    for (const p of parts) cg.add(p);
    cg.position.set(x, 0, -y);
    cg.rotation.y = a;
    group.add(cg);
  };
  const diningTable = (L, T, wood) => {
    soft(L, 0.15, T, 0, 2.35, 0, wood, 0.04);
    legs(L, T, 2.35, 0.3, "walnut", 0.08);
  };
  const cabinet = (w, h, d, x, z0, y, name = "oak", doors = Math.max(1, Math.round(w / 1.5))) => {
    box(w, h, d, x, z0, y, name);
    const dw = w / doors;
    for (let i = 0; i < doors; i += 1) {
      const dx = x - w / 2 + dw * (i + 0.5);
      box(dw - 0.04, h - 0.12, 0.03, dx, z0 + 0.06, y + d / 2 + 0.015, name === "oak" ? "oakLight" : name);
      box(0.04, 0.35, 0.05, dx + (i % 2 ? -1 : 1) * (dw / 2 - 0.15), z0 + h - 0.5, y + d / 2 + 0.05, "chrome");
    }
  };
  const counterRun = () => {
    box(W, 0.33, D - 0.25, 0, 0, -0.125, "black"); // toe kick
    cabinet(W, 2.55, D - 0.1, 0, 0.33, -0.05);
    box(W, 0.12, D, 0, 2.88, 0, "counter");
  };

  if (kind.startsWith("bed-")) bed();
  else if (kind.startsWith("sofa-")) seating(Number(kind.slice(5)) || 3);
  else if (kind === "armchair") seating(1);
  else if (kind.startsWith("dining-")) {
    const seats = Number(kind.slice(7)) || 6;
    diningTable((DINING_LENGTHS[seats] || 72) / 12, 40 / 12, "oak");
    for (const chair of diningChairs(seats)) chairAt(chair.x, chair.y, chair.facing);
  } else if (kind === "patio-dining") {
    const spec = furnishing(kind);
    const L = spec.table.length / 12;
    const T = spec.table.width / 12;
    diningTable(L, T, "teak");
    const out = T / 2 + 0.75;
    for (const x of [-L / 4, L / 4]) {
      chairAt(x, -out, 90, "teak", "teak");
      chairAt(x, out, -90, "teak", "teak");
    }
    chairAt(-L / 2 - 0.75, 0, 0, "teak", "teak");
    chairAt(L / 2 + 0.75, 0, 180, "teak", "teak");
  } else switch (kind) {
    case "toilet": {
      const tank = Math.min(0.7, D * 0.27);
      soft(W * 0.9, 1.25, tank, 0, H - 1.25, back + tank / 2, "ceramic", 0.08);
      cyl(0.06, 0.05, 0, H, back + tank / 2, "chrome");
      const pedestal = cyl(W * 0.22, 1.1, 0, 0, back + tank + (D - tank) * 0.4, "ceramic", W * 0.28);
      pedestal.scale.z = 1.3;
      const bowl = cyl(W * 0.36, 0.45, 0, 1.0, back + tank + (D - tank) / 2, "ceramic", W * 0.4, 28);
      bowl.scale.z = ((D - tank) / 2) / (W * 0.4);
      const seat = cyl(W * 0.4, 0.05, 0, 1.45, back + tank + (D - tank) / 2, "white", W * 0.4, 28);
      seat.scale.z = ((D - tank) / 2) / (W * 0.4);
      break;
    }
    case "bath-sink":
    case "double-vanity": {
      legs(W, D, 0.5, 0.15, "walnut", 0.05);
      cabinet(W, H - 0.62, D, 0, 0.5, 0);
      box(W, 0.12, D, 0, H - 0.12, 0, "counter");
      const basins = kind === "double-vanity" ? [-W / 4, W / 4] : [0];
      for (const cx of basins) {
        const b = cyl(Math.min(0.75, W * 0.18), 0.32, cx, H - 0.3, 0.05, "ceramic", Math.min(0.8, W * 0.2), 28);
        b.scale.z = 0.75;
        const w = disc(Math.min(0.62, W * 0.15), cx, H + 0.025, 0.05, "water");
        w.scale.z = 0.75;
        cyl(0.04, 0.22, cx, H, back + 0.2, "chrome");
        box(0.07, 0.05, 0.35, cx, H + 0.17, back + 0.37, "chrome");
      }
      break;
    }
    case "kitchen-sink": {
      counterRun();
      for (const cx of [-W * 0.22, W * 0.22]) box(W * 0.36, 0.02, D * 0.55, cx, 3.0, 0.05, "steel");
      cyl(0.05, 0.3, 0, 3.0, back + 0.25, "chrome");
      box(0.07, 0.07, 0.5, 0, 3.25, back + 0.45, "chrome");
      break;
    }
    case "laundry-sink": {
      legs(W, D, H - 0.9, 0.08, "steel", 0.04);
      soft(W, 0.9, D, 0, H - 0.9, 0, "white", 0.08);
      box(W - 0.3, 0.02, D - 0.5, 0, H, 0.12, "water");
      cyl(0.04, 0.3, 0, H, back + 0.15, "chrome");
      break;
    }
    case "shower": {
      box(W, 0.25, D, 0, 0, 0, "white");
      box(W, H - 0.25, 0.04, 0, 0.25, front, "glass");
      box(0.04, H - 0.25, D, W / 2, 0.25, 0, "glass");
      box(0.06, 0.06, 0.6, 0, H - 0.7, back + 0.3, "chrome");
      disc(0.3, 0, H - 0.75, back + 0.6, "chrome");
      break;
    }
    case "bathtub": {
      soft(W, H, D, 0, 0, 0, "ceramic", 0.12);
      soft(W - 0.6, 0.05, D - 0.45, 0.1, H - 0.06, 0.03, "water", 0.2);
      cyl(0.05, 0.3, -W / 2 + 0.25, H, back + 0.3, "chrome");
      break;
    }
    case "freestanding-tub": {
      const tub = cyl(D / 2 - 0.12, H, 0, 0, 0, "ceramic", D / 2, 40);
      tub.scale.x = W / D;
      const water = cyl(D / 2 - 0.2, 0.03, 0, H - 0.15, 0, "water", D / 2 - 0.2, 40);
      water.scale.x = (W - 0.4) / (D - 0.4);
      box(0.3, 0.06, 0.06, -W / 2 + 0.3, H, 0, "chrome"); // the filler spout on the rim
      break;
    }
    case "stove": {
      soft(W, H - 0.06, D, 0, 0, 0, "steel", 0.04);
      box(W, 0.06, D - 0.3, 0, H - 0.06, -0.15, "black");
      for (const [bx, by] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        disc(Math.min(W, D) * 0.15, bx * W * 0.24, H, -0.15 + by * D * 0.2, "iron");
        disc(Math.min(W, D) * 0.08, bx * W * 0.24, H + 0.01, -0.15 + by * D * 0.2, "black");
      }
      box(W * 0.8, H * 0.42, 0.03, 0, H * 0.15, front + 0.015, "glass");
      handle(W * 0.75, 0, H * 0.62, front);
      for (let i = 0; i < 4; i += 1) {
        const k = cyl(0.06, 0.08, -W * 0.3 + i * W * 0.2, H - 0.32, front + 0.04, "black");
        k.rotation.x = Math.PI / 2;
      }
      break;
    }
    case "cookstove": {
      soft(W, 2.65, D - 0.2, 0, 0.2, -0.1, "iron", 0.05);
      legs(W - 0.1, D - 0.3, 0.25, 0.12, "black", 0.07, -0.1);
      box(W, 0.08, D - 0.2, 0, 2.85, -0.1, "black"); // cooktop
      disc(0.38, -W * 0.22, 2.93, -0.1, "steel");
      disc(0.32, W * 0.15, 2.93, -0.1, "steel");
      box(W, H - 3.4, 0.6, 0, 3.4, back + 0.3, "iron"); // warming shelf
      box(W * 0.4, 1.2, 0.03, W * 0.22, 0.8, front - 0.2, "black"); // oven door
      box(W * 0.28, 0.9, 0.03, -W * 0.25, 1.2, front - 0.2, "black"); // firebox door
      handle(W * 0.9, 0, 2.7, front - 0.2);
      cyl(0.25, 0.4, W / 2 - 0.45, H - 0.4, back + 0.65, "black"); // flue collar (the chimney isn't drawn)
      break;
    }
    case "dishwasher": {
      soft(W, H, D, 0, 0, 0, "steel", 0.03);
      handle(W * 0.75, 0, H - 0.35, front);
      box(W * 0.9, 0.2, 0.02, 0, H - 0.25, front + 0.01, "black");
      break;
    }
    case "fridge": {
      soft(W, H, D, 0, 0, 0, "steel", 0.06);
      box(0.02, H * 0.6, 0.02, 0, H * 0.38, front + 0.01, "black");
      box(W - 0.05, 0.02, 0.02, 0, H * 0.37, front + 0.01, "black");
      box(0.05, H * 0.3, 0.06, -0.12, H * 0.55, front + 0.05, "chrome");
      box(0.05, H * 0.3, 0.06, 0.12, H * 0.55, front + 0.05, "chrome");
      handle(W * 0.5, 0, H * 0.3, front);
      break;
    }
    case "washer":
    case "dryer": {
      soft(W, H, D, 0, 0, 0, "white", 0.06);
      box(W - 0.1, 0.45, 0.03, 0, H - 0.5, front + 0.015, "steel");
      const door = add(new THREE.TorusGeometry(W * 0.28, 0.06, 10, 32), m("chrome"), 0, H * 0.45, front + 0.03);
      door.rotation.x = 0;
      const glass = add(new THREE.CylinderGeometry(W * 0.27, W * 0.27, 0.03, 32), m(kind === "washer" ? "glass" : "steel"), 0, H * 0.45, front + 0.02);
      glass.rotation.x = Math.PI / 2;
      const dial = add(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 16), m("chrome"), W / 2 - 0.4, H - 0.28, front + 0.04);
      dial.rotation.x = Math.PI / 2;
      break;
    }
    case "microwave": {
      soft(W, H, D, 0, E, 0, "steel", 0.04);
      box(W * 0.62, H * 0.7, 0.02, -W * 0.12, E + H * 0.15, front + 0.01, "black");
      box(W * 0.2, H * 0.7, 0.02, W * 0.35, E + H * 0.15, front + 0.01, "screen");
      break;
    }
    case "base-cabinet":
    case "counter-run":
      counterRun();
      break;
    case "wall-cabinet":
      cabinet(W, H, D, 0, E, 0);
      break;
    case "range-hood": {
      const geo = new THREE.CylinderGeometry(Math.SQRT1_2 * 0.5, Math.SQRT1_2, 1, 4, 1);
      geo.rotateY(Math.PI / 4);
      const hood = add(geo, m("steel"), 0, E + 0.5, 0);
      hood.scale.set(W, 1, D);
      box(W * 0.35, H - 1, D * 0.4, 0, E + 1, back + D * 0.2, "steel");
      break;
    }
    case "pantry":
      cabinet(W, H, D, 0, 0, 0, "oak", 2);
      break;
    case "island": {
      box(W - 0.3, 0.33, D - 1.25, 0, 0, -0.55, "black");
      cabinet(W - 0.1, 2.55, D - 1.1, 0, 0.33, -0.5);
      box(W, 0.12, D, 0, 2.88, 0, "counter");
      break;
    }
    case "coffee-table": {
      soft(W, 0.15, D, 0, H - 0.15, 0, "oak", 0.05);
      legs(W, D, H - 0.15, 0.2, "walnut", 0.07);
      box(W * 0.9, 0.06, D * 0.9, 0, 0.35, 0, "oakLight"); // lower shelf
      soft(W * 0.22, 0.12, D * 0.35, -W * 0.25, H, 0, "white", 0.02); // books
      cyl(D * 0.16, 0.18, W * 0.25, H, 0, "terracotta", D * 0.2);
      break;
    }
    case "side-table": {
      cyl(W / 2, 0.12, 0, H - 0.12, 0, "oak", W / 2, 32);
      cyl(0.08, H - 0.12, 0, 0, 0, "walnut");
      cyl(W * 0.3, 0.06, 0, 0, 0, "walnut");
      cyl(0.15, 0.3, 0, H, 0, "terracotta", 0.1);
      break;
    }
    case "rug-5x8":
    case "rug-8x10":
    case "rug-9x12": {
      box(W, 0.035, D, 0, 0, 0, "rugBorder");
      box(W - 0.8, 0.045, D - 0.8, 0, 0, 0, "rug");
      for (const sx of [-1, 1]) box(0.2, 0.02, D - 0.1, sx * (W / 2 - 0.1), 0.035, 0, "linen");
      break;
    }
    case "bookcase": {
      const t = 0.07;
      box(W, H, t, 0, 0, back + t / 2, "walnut");
      box(t, H, D, -W / 2 + t / 2, 0, 0, "walnut");
      box(t, H, D, W / 2 - t / 2, 0, 0, "walnut");
      const shelves = 5;
      const colors = [0xb24c3f, 0x3f6e8c, 0xd8b38a, 0x5e8c4a, 0xc7b9a1, 0x8a6f9e];
      for (let s = 0; s <= shelves; s += 1) {
        const z = (H - t) * (s / shelves);
        box(W - 2 * t, t, D - t, 0, z, t / 2, "walnut");
        if (s === shelves) break;
        let x = -W / 2 + t + 0.05;
        let i = s;
        while (x < W / 2 - t - 0.2) {
          const bw = 0.08 + ((i * 37) % 5) * 0.025;
          const bh = (H / shelves) * (0.6 + ((i * 13) % 4) * 0.08);
          box(bw, bh, D * 0.75, x + bw / 2, z + t, 0, furnMat(colors[i % colors.length], { rough: 0.8 }));
          x += bw + 0.01;
          i += 1;
        }
      }
      break;
    }
    case "tv-stand": {
      cabinet(W, 1.85, D, 0, 0.15, 0, "walnut", 3);
      legs(W, D, 0.15, 0.2, "black", 0.05);
      const tvW = 56.7 / 12;
      const tvH = 32 / 12;
      box(0.8, 0.03, 0.6, 0, 2, back + 0.5, "black");
      soft(tvW, tvH, 0.12, 0, 2.03, back + 0.5, "black", 0.02);
      box(tvW - 0.1, tvH - 0.1, 0.01, 0, 2.08, back + 0.57, "screen");
      break;
    }
    case "wood-stove": {
      soft(W, H - 0.6, D, 0, 0.6, 0, "iron", 0.08);
      legs(W - 0.2, D - 0.2, 0.6, 0.1, "black", 0.06);
      box(W * 0.6, (H - 0.6) * 0.55, 0.03, 0, 0.85, front + 0.01, furnMat(0xff8a3c, { rough: 0.5, opacity: 0.85 }));
      handle(W * 0.4, 0, H - 0.4, front);
      cyl(0.25, 0.3, 0, H - 0.3, back + D * 0.32, "black"); // flue collar (the pipe isn't drawn)
      break;
    }
    case "bench": {
      soft(W, 0.15, D, 0, H - 0.15, 0, "oak", 0.03);
      for (const sx of [-1, 1]) box(0.12, H - 0.15, D - 0.15, sx * (W / 2 - 0.25), 0, 0, "walnut");
      box(W - 0.6, 0.08, 0.1, 0, 0.4, 0, "walnut");
      break;
    }
    case "piano": {
      const bodyD = D - 0.8;
      soft(W, H, bodyD, 0, 0, back + bodyD / 2, "black", 0.05);
      box(W - 0.5, 0.25, 0.8, 0, 2.15, back + bodyD + 0.4, "black"); // key bed
      box(W - 0.6, 0.05, 0.5, 0, 2.4, back + bodyD + 0.45, "ceramic"); // keys
      for (let x = -W / 2 + 0.4; x < W / 2 - 0.35; x += 0.22) box(0.06, 0.05, 0.28, x, 2.43, back + bodyD + 0.35, "black");
      break;
    }
    case "sideboard":
    case "dresser": {
      legs(W, D, 0.4, 0.15, "walnut", 0.06);
      box(W, H - 0.4, D, 0, 0.4, 0, "oak");
      const rows = kind === "dresser" ? 3 : 1;
      const cols = kind === "dresser" ? 2 : 3;
      const fh = (H - 0.5) / rows;
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const cx = -W / 2 + (W / cols) * (c + 0.5);
          const z = 0.45 + fh * r;
          box(W / cols - 0.05, fh - 0.05, 0.03, cx, z, front + 0.015, "oakLight");
          handle(0.4, cx, z + fh / 2, front);
        }
      }
      break;
    }
    case "nightstand": {
      legs(W, D, 0.5, 0.12, "walnut", 0.05);
      box(W, H - 0.5, D, 0, 0.5, 0, "oak");
      box(W - 0.08, 0.5, 0.03, 0, H - 0.6, front + 0.015, "oakLight");
      handle(0.35, 0, H - 0.35, front);
      soft(0.6, 0.12, 0.45, -0.1, H, -0.1, "white", 0.02); // a book
      break;
    }
    case "filing-cabinet": {
      box(W, H, D, 0, 0, 0, "steel");
      for (let r = 0; r < 2; r += 1) {
        box(W - 0.06, H / 2 - 0.06, 0.03, 0, r * (H / 2) + 0.03, front + 0.015, "chrome");
        handle(0.4, 0, r * (H / 2) + H / 2 - 0.35, front);
      }
      break;
    }
    case "wardrobe": {
      cabinet(W, H - 0.3, D, 0, 0.3, 0, "oak", 2);
      legs(W, D, 0.3, 0.12, "walnut", 0.06);
      box(W, 0.15, D - 0.1, 0, H - 0.15, -0.05, "walnut");
      break;
    }
    case "desk": {
      const top = 0.1;
      soft(W, top, D, 0, H - top, 0, "oak", 0.03);
      legs(W, D, H - top, 0.12, "walnut", 0.07);
      const dw = Math.min(1.25, W * 0.3);
      box(dw, 0.5, D - 0.3, W / 2 - dw / 2 - 0.15, H - top - 0.5, 0, "oakLight");
      handle(0.4, W / 2 - dw / 2 - 0.15, H - top - 0.25, (D - 0.3) / 2);
      soft(1.15, 0.05, 0.8, 0, H, back + 0.65, "steel", 0.01); // a closed laptop
      break;
    }
    case "chair": {
      const seatY = 1.5;
      soft(W * 0.7, 0.28, D * 0.65, 0, seatY - 0.28, 0.02, "fabricDeep", 0.1);
      soft(W * 0.66, H - seatY - 0.1, 0.18, 0, seatY + 0.1, back + 0.12, "fabricDeep", 0.08);
      for (const sx of [-1, 1]) {
        box(0.12, 0.08, D * 0.45, sx * W * 0.38, seatY + 0.6, 0, "black");
        box(0.1, 0.6, 0.1, sx * W * 0.38, seatY, 0, "black");
      }
      cyl(0.07, seatY - 0.4, 0, 0.12, 0, "chrome");
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2;
        const leg = add(new THREE.BoxGeometry(W * 0.45, 0.07, 0.1), m("black"), Math.cos(a) * W * 0.22, 0.12, Math.sin(a) * W * 0.22);
        leg.rotation.y = -a;
        add(new THREE.SphereGeometry(0.07, 10, 8), m("black"), Math.cos(a) * W * 0.44, 0.07, Math.sin(a) * W * 0.44);
      }
      break;
    }
    case "lamp": {
      cyl(Math.min(W, D) * 0.36, 0.1, 0, 0, 0, "walnut");
      cyl(0.04, H - 1.1, 0, 0.1, 0, "chrome");
      cyl(Math.min(W, D) / 2, 1.0, 0, H - 1.0, 0, "shade", Math.min(W, D) * 0.4);
      break;
    }
    case "crib": {
      const rail = 0.12;
      legs(W, D, H, 0.06, "white", 0.06);
      box(W - 0.2, 0.4, D - 0.2, 0, 1.2, 0, "linen"); // mattress
      for (const sy of [-1, 1]) {
        box(W, 0.12, rail, 0, H - 0.12, sy * (D / 2 - rail / 2), "white");
        for (let x = -W / 2 + 0.25; x < W / 2 - 0.15; x += 0.22) cyl(0.03, H - 1.2, x, 1.1, sy * (D / 2 - rail / 2), "white", 0.03, 6);
      }
      for (const sx of [-1, 1]) box(rail, H - 1.1, D, sx * (W / 2 - rail / 2), 1.1, 0, "white");
      break;
    }
    case "bunk-bed": {
      bed(0);
      bed(3.2);
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(0.25, H, 0.25, sx * (W / 2 - 0.12), 0, sy * (D / 2 - 0.12), "oak");
      box(W, 0.4, 0.1, 0, H - 0.6, -D / 2 + 0.05, "oak");
      box(0.1, 0.4, D - 0.5, W / 2 - 0.05, H - 0.6, 0, "oak");
      for (const ly of [D / 2 - 2.2, D / 2 - 0.6]) box(0.1, H - 0.5, 0.1, W / 2 - 0.05, 0, ly, "oak");
      for (let z = 0.8; z < H - 0.5; z += 0.9) box(0.1, 0.08, 1.6, W / 2 - 0.05, z, D / 2 - 1.4, "oak");
      break;
    }
    case "plant": {
      cyl(Math.min(W, D) * 0.22, 1.1, 0, 0, 0, "terracotta", Math.min(W, D) * 0.27);
      disc(Math.min(W, D) * 0.25, 0, 1.08, 0, "soil");
      cyl(0.06, H * 0.6, 0, 1.1, 0, "walnut");
      const leaves = 26;
      for (let i = 0; i < leaves; i += 1) {
        const a = i * 2.39996;
        const t = i / leaves;
        const r = (W / 2 - 0.2) * (0.25 + 0.75 * Math.sin(Math.PI * t));
        const z = 1.6 + (H - 1.8) * t;
        const leaf = add(new THREE.SphereGeometry(0.42, 10, 6), m(i % 3 ? "leaf" : "leafDeep"), Math.cos(a) * r * 0.75, z, Math.sin(a) * r * (D / W) * 0.75);
        leaf.scale.set(1, 0.18, 0.62);
        leaf.rotation.set(0.3, -a, 0.25);
      }
      break;
    }
    case "hammock": {
      const bedL = 83 / 12;
      for (const sy of [-1, 1]) box(W, 0.15, 0.15, 0, 0, sy * (D / 2 - 0.1), "iron");
      // A rod between two points in the x–z plane (plan y = 0).
      const rod = (xa, za, xb, zb, r, name) => {
        const len = Math.hypot(xb - xa, zb - za);
        const piece = add(new THREE.CylinderGeometry(r, r, len, 8), m(name), (xa + xb) / 2, (za + zb) / 2, 0);
        piece.rotation.z = -Math.atan2(xb - xa, zb - za);
      };
      for (const sx of [-1, 1]) {
        box(0.15, 0.15, D, sx * (W / 2 - 0.1), 0, 0, "iron");
        // Each end of the stand rises from its foot inward to the hook.
        rod(sx * (W / 2 - 0.1), 0.1, sx * (bedL / 2 + 1.6), H - 0.08, 0.08, "iron");
        rod(sx * (bedL / 2 + 1.6), H - 0.15, sx * bedL / 2, 2.85, 0.02, "linen");
      }
      // The bed hangs in a curve: 1.6 ft up in the middle, 2.8 ft at the spreader bars.
      const segs = 16;
      const sagAt = (u) => 1.6 + 1.2 * 4 * u * u; // u from −0.5 to 0.5 along the bed
      for (let i = 0; i < segs; i += 1) {
        const u0 = i / segs - 0.5;
        const u1 = u0 + 1 / segs;
        const xa = u0 * bedL;
        const xb = u1 * bedL;
        const za = sagAt(u0);
        const zb = sagAt(u1);
        const piece = add(new THREE.BoxGeometry(Math.hypot(xb - xa, zb - za) + 0.02, 0.05, D * 0.8), m("canvas"), (xa + xb) / 2, (za + zb) / 2, 0);
        piece.rotation.z = Math.atan2(zb - za, xb - xa);
      }
      for (const sx of [-1, 1]) box(0.08, 0.08, D * 0.85, sx * bedL / 2, 2.8, 0, "walnut");
      break;
    }
    case "firewood-rack": {
      for (const sx of [-1, 1]) {
        box(0.08, H, 0.08, sx * (W / 2 - 0.04), 0, -D / 2 + 0.04, "iron");
        box(0.08, H, 0.08, sx * (W / 2 - 0.04), 0, D / 2 - 0.04, "iron");
      }
      box(W, 0.08, 0.08, 0, 0.3, -D / 2 + 0.04, "iron");
      box(W, 0.08, 0.08, 0, 0.3, D / 2 - 0.04, "iron");
      const rows = Math.floor((H - 0.6) / 0.42);
      const perRow = Math.floor((W - 0.2) / 0.42);
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < perRow; c += 1) {
          const log = add(new THREE.CylinderGeometry(0.2, 0.2, D - 0.05, 9), furnMat([0xb98a5e, 0xa87b52, 0xc79b6e][(r + c) % 3], { rough: 0.95 }), -W / 2 + 0.3 + c * 0.42 + (r % 2) * 0.1, 0.6 + r * 0.4, 0);
          log.rotation.x = Math.PI / 2;
        }
      }
      break;
    }
    case "bike": {
      const wheelR = 13 / 12;
      for (const sx of [-1, 1]) {
        const wheel = add(new THREE.TorusGeometry(wheelR, 0.07, 8, 32), m("black"), sx * (W / 2 - wheelR - 0.05), wheelR + 0.07, 0);
        wheel.rotation.y = 0;
      }
      const frame = [[-(W / 2 - wheelR - 0.05), wheelR, 0.3, wheelR + 1.4], [0.3, wheelR, W / 2 - wheelR - 0.6, wheelR + 1.5]];
      for (const [xa, za, xb, zb] of frame) {
        const len = Math.hypot(xb - xa, zb - za);
        const tube = add(new THREE.CylinderGeometry(0.06, 0.06, len, 8), m("bike"), (xa + xb) / 2, (za + zb) / 2, 0);
        tube.rotation.z = -Math.atan2(xb - xa, zb - za);
      }
      box(W * 0.55, 0.08, 0.08, -0.1, wheelR + 1.45, 0, "bike");
      soft(0.8, 0.12, 0.4, -0.6, wheelR + 1.7, 0, "black", 0.05);
      box(0.1, 0.1, D - 0.1, W / 2 - wheelR - 0.6, H - 0.1, 0, "black");
      break;
    }
    case "raised-bed": {
      const t = 0.15;
      for (const sy of [-1, 1]) box(W, H, t, 0, 0, sy * (D / 2 - t / 2), "cedar");
      for (const sx of [-1, 1]) box(t, H, D, sx * (W / 2 - t / 2), 0, 0, "cedar");
      box(W - 2 * t, H - 0.12, D - 2 * t, 0, 0, 0, "soil");
      for (let x = -W / 2 + 0.6; x < W / 2 - 0.4; x += 0.9) {
        for (let y = -D / 2 + 0.6; y < D / 2 - 0.4; y += 0.9) {
          const plant = add(new THREE.SphereGeometry(0.3, 10, 8), m((Math.round(x + y) % 2) ? "leaf" : "leafDeep"), x, H + 0.1, y);
          plant.scale.y = 0.7;
        }
      }
      break;
    }
    case "curtain": {
      // Fabric in soft folds from the rod down to the floor or just below the sill.
      const top = Math.min(H, item.curtain?.top ?? 7.5);
      const bottom = Math.max(0, item.curtain?.bottom ?? 0.05);
      const color = parseInt(curtainFabric(item.curtain?.fabric).color.slice(1), 16);
      const fabric = furnMat(color, { rough: 0.95 });
      const folds = Math.max(4, Math.round(W / 0.35));
      const step = W / folds;
      for (let i = 0; i < folds; i += 1) {
        const fold = add(new THREE.CylinderGeometry(step * 0.55, step * 0.55, top - bottom - 0.12, 10, 1, false, 0, Math.PI), fabric, -W / 2 + step * (i + 0.5), bottom + (top - bottom - 0.12) / 2, i % 2 ? 0.02 : -0.02);
        fold.rotation.y = i % 2 ? Math.PI : 0;
        fold.scale.z = 0.45;
      }
      const rod = add(new THREE.CylinderGeometry(0.04, 0.04, W, 10), m("walnut"), 0, top - 0.06, back + 0.1);
      rod.rotation.z = Math.PI / 2;
      break;
    }
    case "sauna":
    case "sauna-small":
    case "sauna-family": {
      // Cedar box with a door on the front, benches at the back, and a
      // wood stove by the door with its chimney running up out of the top.
      const t = 0.17;
      box(W, H, t, 0, 0, back + t / 2, "cedar");
      box(t, H, D, -W / 2 + t / 2, 0, 0, "cedar");
      box(t, H, D, W / 2 - t / 2, 0, 0, "cedar");
      const door = Math.min(2, W * 0.4);
      box(0.3, H, t, -W / 2 + 0.15, 0, front - t / 2, "cedar");
      box(W - 0.3 - door - 0.3, H, t, (-W / 2 + 0.3 + door + W / 2) / 2, 0, front - t / 2, "cedar");
      box(door, H - 6.5, t, -W / 2 + 0.3 + door / 2, 6.5, front - t / 2, "cedar");
      box(door - 0.1, 6.3, 0.05, -W / 2 + 0.3 + door / 2, 0.1, front - t / 2, "glass");
      box(W - 2 * t, t, D - 2 * t, 0, H - t, 0, "cedar");
      const bench = Math.min(1.75, (D - 2 * t) * 0.45);
      for (let x = -W / 2 + t + 0.2; x < W / 2 - t; x += 0.35) box(0.3, 0.12, bench, x + 0.1, 1.5, back + t + bench / 2, furnMat(0xd5a877, { rough: 0.7 }));
      if (kind === "sauna-family") box(W - 2 * t, 0.15, 1.25, 0, 3, back + t + bench + 0.625, furnMat(0xd5a877, { rough: 0.7 }));
      const stove = Math.min(1.5, W * 0.3);
      const sx = W / 2 - t - stove / 2;
      const sz = front - t - stove / 2;
      soft(stove, 2.5, stove, sx, 0, sz, "iron", 0.05);
      for (let i = 0; i < 8; i += 1) add(new THREE.SphereGeometry(0.15, 8, 6), furnMat(0x8d8a85, { rough: 1 }), sx + ((i % 3) - 1) * 0.3, 2.6, sz + (Math.floor(i / 3) - 1) * 0.3);
      cyl(stove * 0.18, H - 2.5, sx, 2.5, sz - stove * 0.25, "black");
      break;
    }
    case "cool-cupboard": {
      const t = 0.2;
      const panel = furnMat(0xcfe0e6, { rough: 0.8 });
      box(W, H, t, 0, 0, back + t / 2, panel);
      box(t, H, D, -W / 2 + t / 2, 0, 0, panel);
      box(t, H, D, W / 2 - t / 2, 0, 0, panel);
      box(W - 2.6, H, t, 1.3, 0, front - t / 2, panel);
      for (const z of [1.5, 3, 4.5, 6]) box(W - 2 * t, 0.06, 1.2, 0, z, back + t + 0.6, furnMat(0x9fb8c2, { rough: 0.6, metal: 0.3 }));
      cyl(0.5, 1, W / 2 - t - 0.6, H - 1, front - t - 0.6, furnMat(0x9fb8c2, { rough: 0.6, metal: 0.3 }));
      break;
    }
    default:
      soft(W, H, D, 0, E, 0, furnMat(0xd9cfc2), 0.05);
  }
  group.position.set(item.x, 0, -item.y);
  group.rotation.y = ((item.rotation || 0) * Math.PI) / 180;
  group.userData.pick = { type: "furniture", id: item.id };
  return group;
}

import * as THREE from "three";
import { DINING_LENGTHS, curtainFabric, diningChairs, furnishingHeight } from "../build/furnish.js";

const FURN_MATS = {};
function furnMat(color, opacity = 1) {
  const key = `${color}:${opacity}`;
  if (!FURN_MATS[key]) {
    FURN_MATS[key] = new THREE.MeshStandardMaterial({ color, roughness: 0.55, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
    FURN_MATS[key].userData.shared = true; // kept across rebuilds
  }
  return FURN_MATS[key];
}

/**
 * A fixture or appliance in 3D at its real size: simple shapes that read
 * as what they are. Built in the piece's own frame (front is plan +y,
 * which is Three.js −Z), then turned and moved into place.
 */
export function furnishingModel(item) {
  const W = item.width || 2;
  const D = item.depth || 2;
  const H = furnishingHeight(item.kind) || 3;
  const group = new THREE.Group();
  const add = (geometry, material, x, y, planY) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, -planY);
    mesh.castShadow = material.transparent !== true;
    mesh.receiveShadow = true;
    mesh.userData.pick = { type: "furniture", id: item.id };
    group.add(mesh);
    return mesh;
  };
  const block = (w, h, d, x, y0, planY, color, opacity = 1) => add(new THREE.BoxGeometry(w, h, d), furnMat(color, opacity), x, y0 + h / 2, planY);
  const disc = (r, h, x, y0, planY, color) => add(new THREE.CylinderGeometry(r, r, h, 24), furnMat(color), x, y0 + h / 2, planY);
  const back = -D / 2;
  const white = 0xf6f6f2;
  const steel = 0xc9cdd1;
  const kindName = item.kind || "";
  if (kindName.startsWith("bed-")) {
    // Frame, mattress, pillows at the head (back), a headboard.
    block(W, 0.9, D, 0, 0, 0, 0x8d6640);
    block(W - 0.1, 0.8, D - 0.1, 0, 0.9, 0, 0xf4efe6);
    const pillows = W >= 4 ? 2 : 1;
    const pw = (W - 0.4 - (pillows - 1) * 0.2) / pillows;
    for (let i = 0; i < pillows; i += 1) block(pw, 0.3, 1, -W / 2 + 0.2 + pw / 2 + i * (pw + 0.2), 1.7, back + 0.7, 0xffffff);
    block(W - 0.1, 0.1, D - 2, 0, 1.7, back + 1 + (D - 2) / 2, 0xd8c4a8);
    block(W, H - 0.1, 0.2, 0, 0, back + 0.1, 0x8d6640);
  } else if (kindName.startsWith("sofa-")) {
    const seats = Number(kindName.slice(5)) || 3;
    block(W, 1.4, D, 0, 0, 0, 0x9e8b73);
    block(W, H - 1.4, 0.6, 0, 1.4, back + 0.3, 0x9e8b73);
    block(0.5, 0.75, D, -W / 2 + 0.25, 1.4, 0, 0x9e8b73);
    block(0.5, 0.75, D, W / 2 - 0.25, 1.4, 0, 0x9e8b73);
    const cw = (W - 1) / seats;
    for (let i = 0; i < seats; i += 1) block(cw - 0.05, 0.3, D - 0.7, -W / 2 + 0.5 + cw * (i + 0.5), 1.4, back + 0.6 + (D - 0.7) / 2, 0xc9b89f);
  } else if (kindName.startsWith("dining-")) {
    // Table top on four legs; chairs with a seat and a back, facing the table.
    const seats = Number(kindName.slice(7)) || 6;
    const L = (DINING_LENGTHS[seats] || 72) / 12;
    const T = 40 / 12;
    block(L, 0.15, T, 0, 2.35, 0, 0xc79a6b);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) block(0.2, 2.35, 0.2, sx * (L / 2 - 0.25), 0, sy * (T / 2 - 0.25), 0x8d6640);
    for (const chair of diningChairs(seats)) {
      const a = (chair.facing * Math.PI) / 180;
      const bx = chair.x - Math.cos(a) * 0.7;
      const by = chair.y - Math.sin(a) * 0.7;
      block(1.5, 0.12, 1.5, chair.x, 1.45, chair.y, 0xe2c9a6);
      block(Math.abs(Math.cos(a)) > 0.5 ? 0.12 : 1.5, 1.4, Math.abs(Math.cos(a)) > 0.5 ? 1.5 : 0.12, bx, 1.57, by, 0x8e6a4a);
      for (const [lx, ly] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) block(0.1, 1.45, 0.1, chair.x + lx, 0, chair.y + ly, 0x8e6a4a);
    }
  } else switch (item.kind) {
    case "toilet": {
      const tank = Math.min(0.75, D * 0.28);
      block(W * 0.9, H, tank, 0, 0, back + tank / 2, white);
      const bowl = add(new THREE.CylinderGeometry(W * 0.36, W * 0.28, 1.25, 24), furnMat(white), 0, 0.625, back + tank + (D - tank) / 2);
      bowl.scale.set(1, 1, ((D - tank) / 2) / (W * 0.36));
      break;
    }
    case "bath-sink":
      block(W, H - 0.1, D, 0, 0, 0, 0xe9dfcf);
      block(W, 0.1, D, 0, H - 0.1, 0, white);
      disc(Math.min(W, D) * 0.28, 0.02, 0, H, 0.05, 0xb8cdd6);
      break;
    case "kitchen-sink":
      block(W, H - 0.12, D, 0, 0, 0, 0xe4c79a);
      block(W, 0.12, D, 0, H - 0.12, 0, 0xd9d4ca);
      block(W * 0.4, 0.02, D * 0.6, -W * 0.22, H, 0.05, 0xa9b4ba);
      block(W * 0.4, 0.02, D * 0.6, W * 0.22, H, 0.05, 0xa9b4ba);
      break;
    case "curtain": {
      // Fabric in soft folds from the rod down to the floor or just below the sill.
      const top = Math.min(H, item.curtain?.top ?? 7.5);
      const bottom = Math.max(0, item.curtain?.bottom ?? 0.05);
      const color = parseInt(curtainFabric(item.curtain?.fabric).color.slice(1), 16);
      const folds = Math.max(4, Math.round(W / 0.35));
      const step = W / folds;
      for (let i = 0; i < folds; i += 1) {
        const deep = i % 2 === 0;
        block(step * 1.02, top - bottom - 0.12, deep ? D * 0.5 : D * 0.3, -W / 2 + step * (i + 0.5), bottom, deep ? D * 0.05 : D * 0.15, color);
      }
      block(W, 0.07, 0.07, 0, top - 0.09, back + 0.1, 0x5f5040);
      break;
    }
    case "bathtub":
      // The tub, the water-blue basin sunk into its top, and the tap on the end wall side.
      block(W, H - 0.02, D, 0, 0, 0, white);
      block(W - 0.5, 0.02, D - 0.4, 0.1, H - 0.02, 0.05, 0xbfe0ec);
      disc(0.08, 0.2, -W / 2 + 0.25, H, back + 0.35, steel);
      break;
    case "shower":
      block(W, 0.25, D, 0, 0, 0, white);
      block(W, H - 0.25, 0.04, 0, 0.25, D / 2, 0xbfe0ec, 0.3);
      block(0.04, H - 0.25, D, W / 2, 0.25, 0, 0xbfe0ec, 0.3);
      disc(0.25, 0.05, 0, H - 0.6, back + 0.4, steel);
      break;
    case "stove":
      block(W, H - 0.05, D, 0, 0, 0, steel);
      block(W, 0.05, D, 0, H - 0.05, 0, 0x2d2d2d);
      for (const [bx, by] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) disc(Math.min(W, D) * 0.15, 0.02, bx * W * 0.24, H, by * D * 0.22, 0x555555);
      block(W * 0.9, H * 0.45, 0.03, 0, H * 0.15, D / 2, 0x2d2d2d);
      break;
    case "dishwasher":
      block(W, H, D, 0, 0, 0, steel);
      block(W * 0.8, 0.06, 0.08, 0, H - 0.35, D / 2 + 0.04, 0x6b6b6b);
      break;
    case "fridge":
      block(W, H, D, 0, 0, 0, 0xeef1f3);
      block(0.02, H * 0.98, 0.02, 0, 0, D / 2 + 0.01, 0x9aa1a7);
      block(0.06, H * 0.35, 0.08, -0.15, H * 0.4, D / 2 + 0.04, 0x9aa1a7);
      block(0.06, H * 0.35, 0.08, 0.15, H * 0.4, D / 2 + 0.04, 0x9aa1a7);
      break;
    case "washer":
    case "dryer": {
      block(W, H, D, 0, 0, 0, 0xf2f4f6);
      const door = add(new THREE.CylinderGeometry(W * 0.3, W * 0.3, 0.05, 28), furnMat(item.kind === "washer" ? 0x9fc3d3 : 0xc9c2b4), 0, H * 0.45, D / 2 + 0.025);
      door.rotation.x = Math.PI / 2;
      break;
    }
    case "desk": {
      // Natural wood top on four legs, a drawer box under the right side.
      const top = 0.1;
      block(W, top, D, 0, H - top, 0, 0xb88b5e);
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) block(0.15, H - top, 0.15, sx * (W / 2 - 0.12), 0, sy * (D / 2 - 0.12), 0x8d6640);
      block(Math.min(1.25, W * 0.3), 0.5, D - 0.3, W / 2 - Math.min(1.25, W * 0.3) / 2 - 0.15, H - top - 0.5, 0, 0xa77c51);
      break;
    }
    case "chair": {
      // Seat about 18 in. up, a back at the rear, arms, a post and a 5-star base.
      const seatY = 1.5;
      block(W * 0.7, 0.25, D * 0.65, 0, seatY - 0.25, 0.02, 0x6f5644);
      block(W * 0.66, H - seatY - 0.1, 0.15, 0, seatY + 0.1, -D / 2 + 0.075, 0x6f5644);
      block(0.12, 0.08, D * 0.45, -W * 0.38, seatY + 0.6, 0, 0x3b3631);
      block(0.12, 0.08, D * 0.45, W * 0.38, seatY + 0.6, 0, 0x3b3631);
      block(0.12, 0.6, 0.12, -W * 0.38, seatY, 0, 0x3b3631);
      block(0.12, 0.6, 0.12, W * 0.38, seatY, 0, 0x3b3631);
      disc(0.08, seatY - 0.33, 0, 0.08, 0, 0x3b3631);
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2;
        const leg = add(new THREE.BoxGeometry(W * 0.45, 0.08, 0.1), furnMat(0x3b3631), Math.cos(a) * W * 0.22, 0.04, Math.sin(a) * W * 0.22);
        leg.rotation.y = -a;
      }
      break;
    }
    case "sauna":
    case "sauna-small":
    case "sauna-family": {
      // Cedar box with a door gap on the front, benches at the back, and a
      // wood stove by the door with its chimney running up out of the top.
      const t = 0.17;
      const cedar = 0xc9965f;
      block(W, H, t, 0, 0, -D / 2 + t / 2, cedar);
      block(t, H, D, -W / 2 + t / 2, 0, 0, cedar);
      block(t, H, D, W / 2 - t / 2, 0, 0, cedar);
      const door = Math.min(2, W * 0.4);
      block(0.3, H, t, -W / 2 + 0.15, 0, D / 2 - t / 2, cedar);
      block(W - 0.3 - door - 0.3, H, t, (-W / 2 + 0.3 + door + W / 2) / 2, 0, D / 2 - t / 2, cedar);
      block(door, H - 6.5, t, -W / 2 + 0.3 + door / 2, 6.5, D / 2 - t / 2, cedar);
      block(W - 2 * t, t, D - 2 * t, 0, H - t, 0, cedar);
      const bench = Math.min(1.75, (D - 2 * t) * 0.45);
      block(W - 2 * t, 0.15, bench, 0, 1.5, -D / 2 + t + bench / 2, 0xd5a877);
      if (item.kind === "sauna-family") block(W - 2 * t, 0.15, 1.25, 0, 3, -D / 2 + t + bench + 0.625, 0xd5a877);
      const stove = Math.min(1.5, W * 0.3);
      const sx = W / 2 - t - stove / 2;
      const sz = D / 2 - t - stove / 2;
      block(stove, 2.5, stove, sx, 0, sz, 0x55504a);
      disc(stove * 0.22, H - 2.5, sx, 2.5, sz, 0x2e2a26);
      break;
    }
    case "lamp": {
      // Round base, a thin pole, and a drum shade at the top.
      disc(Math.min(W, D) * 0.36, 0.1, 0, 0, 0, 0x6b5a48);
      disc(0.04, H - 1.1, 0, 0.1, 0, 0x6b5a48);
      disc(Math.min(W, D) / 2, 0.9, 0, H - 1.0, 0, 0xf2e2b6);
      break;
    }
    case "cool-cupboard": {
      // A small vented room: walls, a door on the front, mesh shelves, a flue up through the top.
      const t = 0.2;
      const panel = 0xcfe0e6;
      block(W, H, t, 0, 0, -D / 2 + t / 2, panel);
      block(t, H, D, -W / 2 + t / 2, 0, 0, panel);
      block(t, H, D, W / 2 - t / 2, 0, 0, panel);
      block(W - 2.6, H, t, 1.3, 0, D / 2 - t / 2, panel);
      for (const y of [1.5, 3, 4.5, 6]) block(W - 2 * t, 0.06, 1.2, 0, y, -D / 2 + t + 0.6, 0x9fb8c2);
      disc(0.5, 1, W / 2 - t - 0.6, H - 1, D / 2 - t - 0.6, 0x9fb8c2);
      break;
    }
    case "wardrobe":
      block(W, H, D, 0, 0, 0, 0xb38a5e);
      block(0.03, H * 0.95, 0.03, 0, H * 0.02, D / 2 + 0.01, 0x6e4b32);
      break;
    default:
      block(W, H, D, 0, 0, 0, 0xd9cfc2);
  }
  group.position.set(item.x, 0, -item.y);
  group.rotation.y = ((item.rotation || 0) * Math.PI) / 180;
  group.userData.pick = { type: "furniture", id: item.id };
  return group;
}

/**
 * Top-down furniture symbols, drawn the way architects (and Finch) draw
 * them: crisp ink outlines with soft fills and the details that make a
 * piece readable at a glance (pillows and a folded-back duvet, burner rings,
 * a tub's basin and drain, drawer lines, door swings for overhead units
 * shown dashed).
 *
 * `drawFurnishingSymbol(ctx, item, k)` draws in the piece's own frame:
 * feet, origin at its centre, local −y is the back (against the wall),
 * +y the front. The caller has already translated, rotated, and scaled the
 * context (k = screen pixels per foot), so line widths are divided by k.
 * Used by the plan and by the Furnish tool's picker thumbnails.
 */
import { DINING_LENGTHS, curtainFabric, diningChairs, furnishing } from "../build/furnish.js";

const INK = "#3B3129";
const SOFT = "#6F6257";
const C = {
  white: "#FBFAF6",
  water: "#DCEAF0",
  steel: "#E3E6E9",
  dark: "#3D3A37",
  oak: "#E7D3B4",
  oakDeep: "#D2B48C",
  walnut: "#B08A63",
  linen: "#EFE8DC",
  fabric: "#DDD2C2",
  fabricDeep: "#CDBFAB",
  counter: "#EEE9E1",
  cedar: "#DDB68C",
  leaf: "#A9C48F",
  leafDeep: "#7FA066",
  soil: "#9A8066",
  rug: "#E9DCCB",
  rugBorder: "#C9B59B",
  teak: "#C99A6B",
};

export function drawFurnishingSymbol(ctx, item, k) {
  const W = item.width || 2;
  const D = item.depth || 2;
  const kind = item.kind || "";
  const px = (n) => n / k; // n screen pixels in feet
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const stroke = (width = 1.1, color = INK, dash = null) => {
    ctx.lineWidth = px(width);
    ctx.strokeStyle = color;
    ctx.setLineDash(dash ? dash.map(px) : []);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  const fill = (color) => {
    if (!color) return;
    ctx.fillStyle = color;
    ctx.fill();
  };
  const rrPath = (x0, y0, x1, y1, r = 0) => {
    const w = x1 - x0;
    const h = y1 - y0;
    const rad = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
    ctx.beginPath();
    if (ctx.roundRect && rad > 0) ctx.roundRect(x0, y0, w, h, rad);
    else ctx.rect(x0, y0, w, h);
  };
  const rr = (x0, y0, x1, y1, r, color, width = 1.1, dash = null, ink = INK) => {
    rrPath(x0, y0, x1, y1, r);
    fill(color);
    stroke(width, ink, dash);
  };
  const ell = (cx, cy, rx, ry, color, width = 1.1, dash = null, ink = INK) => {
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(0.005, rx), Math.max(0.005, ry), 0, 0, Math.PI * 2);
    fill(color);
    stroke(width, ink, dash);
  };
  const ln = (x0, y0, x1, y1, width = 0.9, ink = INK, dash = null) => {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    stroke(width, ink, dash);
  };
  const poly = (points, color, width = 1.1, ink = INK, dash = null) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    fill(color);
    stroke(width, ink, dash);
  };
  const x0 = -W / 2;
  const x1 = W / 2;
  const y0 = -D / 2;
  const y1 = D / 2;
  const r2 = (n) => Math.min(n, W / 4, D / 4);

  // Pieces that share a look.
  const bed = (frameColor = C.oakDeep) => {
    const head = Math.min(0.35, D * 0.06);
    rr(x0, y0, x1, y1, r2(0.12), frameColor);
    rr(x0, y0, x1, y0 + head, 0.06, C.walnut);
    const m = 0.12;
    rr(x0 + m, y0 + head, x1 - m, y1 - m, 0.25, C.linen, 0.9);
    const pillows = W >= 4 ? 2 : 1;
    const gap = 0.25;
    const pw = (W - 2 * m - 0.3 - (pillows - 1) * gap) / pillows;
    for (let i = 0; i < pillows; i += 1) {
      const px0 = x0 + m + 0.15 + i * (pw + gap);
      rr(px0, y0 + head + 0.2, px0 + pw, y0 + head + 1.35, 0.35, C.white, 0.9);
      ln(px0 + pw * 0.2, y0 + head + 0.77, px0 + pw * 0.8, y0 + head + 0.77, 0.6, SOFT);
    }
    // The duvet, folded back at the top with one corner turned down.
    const top = y0 + head + 1.75;
    rr(x0 + m, top, x1 - m, y1 - m, 0.25, C.fabric, 0.9);
    ln(x0 + m, top + 0.45, x1 - m, top + 0.45, 0.7, SOFT);
    const f = Math.min(1.6, W * 0.35);
    poly([[x1 - m - f, y1 - m], [x1 - m, y1 - m - f], [x1 - m, y1 - m]], C.fabricDeep, 0.9);
  };
  const seating = (seats) => {
    const back = Math.min(0.75, D * 0.24);
    const arm = Math.min(0.55, W * 0.14);
    rr(x0, y0, x1, y1, 0.3, C.fabricDeep);
    rr(x0 + arm, y0, x1 - arm, y0 + back, 0.2, C.fabricDeep, 0.9);
    rr(x0, y0 + 0.05, x0 + arm, y1, 0.22, C.fabricDeep, 0.9);
    rr(x1 - arm, y0 + 0.05, x1, y1, 0.22, C.fabricDeep, 0.9);
    const cw = (W - 2 * arm) / seats;
    for (let i = 0; i < seats; i += 1) {
      const cx0 = x0 + arm + i * cw;
      rr(cx0 + 0.04, y0 + back - 0.05, cx0 + cw - 0.04, y1 - 0.06, 0.22, C.fabric, 0.9);
      rr(cx0 + 0.08, y0 + 0.12, cx0 + cw - 0.08, y0 + back - 0.08, 0.15, C.fabric, 0.7);
    }
  };
  const diningSet = (seats, L, T, wood) => {
    for (const chair of seats) {
      ctx.save();
      ctx.translate(chair.x, chair.y);
      ctx.rotate((chair.facing * Math.PI) / 180);
      rr(-0.72, -0.75, 0.72, 0.72, 0.25, C.oak, 0.9);
      rr(-0.78, -0.75, -0.55, 0.75, 0.1, C.walnut, 0.9);
      ctx.restore();
    }
    rr(-L / 2, -T / 2, L / 2, T / 2, 0.15, wood);
    rr(-L / 2 + 0.12, -T / 2 + 0.12, L / 2 - 0.12, T / 2 - 0.12, 0.1, null, 0.6, null, SOFT);
  };
  const burner = (cx, cy, r) => {
    ell(cx, cy, r, r, C.dark, 0.9);
    ell(cx, cy, r * 0.55, r * 0.55, null, 0.7, null, "#8C8782");
  };
  const counterTop = (color = C.counter) => {
    rr(x0, y0, x1, y1, 0.04, color);
    ln(x0, y1 - 0.12, x1, y1 - 0.12, 0.6, SOFT);
    // Cabinet doors under the counter, about every 18 in.
    const doors = Math.max(1, Math.round(W / 1.5));
    for (let i = 1; i < doors; i += 1) ln(x0 + (W * i) / doors, y1 - 0.12, x0 + (W * i) / doors, y1 - 0.45, 0.6, SOFT);
  };
  const overhead = (color) => {
    rr(x0, y0, x1, y1, 0.03, color, 1, [5, 3]);
    ln(x0, y0, x1, y1, 0.7, SOFT, [5, 3]);
    ln(x0, y1, x1, y0, 0.7, SOFT, [5, 3]);
  };

  if (kind.startsWith("bed-")) bed();
  else if (kind.startsWith("sofa-")) seating(Number(kind.slice(5)) || 3);
  else if (kind === "armchair") seating(1);
  else if (kind.startsWith("dining-")) {
    const seats = Number(kind.slice(7)) || 6;
    diningSet(diningChairs(seats), (DINING_LENGTHS[seats] || 72) / 12, 40 / 12, C.oakDeep);
  } else if (kind === "patio-dining") {
    const spec = furnishing(kind);
    const L = spec.table.length / 12;
    const T = spec.table.width / 12;
    const out = T / 2 + 0.75;
    const seats = [];
    for (const x of [-L / 4, L / 4]) seats.push({ x, y: -out, facing: 90 }, { x, y: out, facing: -90 });
    seats.push({ x: -L / 2 - 0.75, y: 0, facing: 0 }, { x: L / 2 + 0.75, y: 0, facing: 180 });
    diningSet(seats, L, T, C.teak);
    for (let x = -L / 2 + 0.4; x < L / 2 - 0.2; x += 0.4) ln(x, -T / 2 + 0.12, x, T / 2 - 0.12, 0.5, SOFT);
    ell(0, 0, 0.12, 0.12, C.white, 0.7);
  } else switch (kind) {
    case "toilet": {
      const tank = Math.min(0.7, D * 0.27);
      rr(x0 + 0.05, y0, x1 - 0.05, y0 + tank, 0.12, C.white);
      ell(0, y0 + tank / 2, 0.07, 0.07, C.steel, 0.6);
      const bowlTop = y0 + tank - 0.05;
      const bowlLen = y1 - bowlTop;
      ctx.beginPath();
      ctx.moveTo(x0 + W * 0.12, bowlTop);
      ctx.bezierCurveTo(x0 + W * 0.02, bowlTop + bowlLen * 0.7, -W * 0.22, y1, 0, y1);
      ctx.bezierCurveTo(W * 0.22, y1, x1 - W * 0.02, bowlTop + bowlLen * 0.7, x1 - W * 0.12, bowlTop);
      ctx.closePath();
      fill(C.white);
      stroke();
      ell(0, bowlTop + bowlLen * 0.52, W * 0.22, bowlLen * 0.33, C.water, 0.8);
      break;
    }
    case "bath-sink":
    case "double-vanity": {
      rr(x0, y0, x1, y1, 0.08, C.oak);
      rr(x0 + 0.06, y0 + 0.06, x1 - 0.06, y1 - 0.06, 0.06, C.counter, 0.8);
      const basins = kind === "double-vanity" ? [-W / 4, W / 4] : [0];
      for (const cx of basins) {
        ell(cx, 0.08, Math.min(0.75, W * 0.18), D * 0.27, C.white, 0.9);
        ell(cx, 0.1, Math.min(0.6, W * 0.14), D * 0.2, C.water, 0.7);
        ell(cx, 0.1, 0.05, 0.05, SOFT, 0.5);
        rr(cx - 0.05, y0 + 0.1, cx + 0.05, y0 + 0.45, 0.03, C.steel, 0.7);
      }
      break;
    }
    case "kitchen-sink": {
      counterTop();
      const bw = (W - 0.9) / 2;
      for (const cx of [-bw / 2 - 0.1, bw / 2 + 0.1]) {
        rr(cx - bw / 2, y0 + 0.4, cx + bw / 2, y1 - 0.35, 0.18, C.steel, 0.9);
        ell(cx, 0.1, 0.07, 0.07, SOFT, 0.5);
      }
      ln(0, y0 + 0.12, 0, y0 + 0.4, 1.6, "#8C8782");
      ctx.beginPath();
      ctx.arc(0, y0 + 0.25, 0.3, 0.2 * Math.PI, 0.8 * Math.PI);
      stroke(0.7, SOFT);
      break;
    }
    case "laundry-sink": {
      rr(x0, y0, x1, y1, 0.1, C.white);
      rr(x0 + 0.15, y0 + 0.4, x1 - 0.15, y1 - 0.15, 0.2, C.water, 0.8);
      ell(0, (y0 + y1) / 2 + 0.2, 0.06, 0.06, SOFT, 0.5);
      ln(0, y0 + 0.1, 0, y0 + 0.4, 1.4, "#8C8782");
      break;
    }
    case "shower": {
      rr(x0, y0, x1, y1, 0.05, C.water);
      rr(x0 + 0.12, y0 + 0.12, x1 - 0.12, y1 - 0.12, 0.05, null, 0.6, null, SOFT);
      ln(x0 + 0.12, y0 + 0.12, x1 - 0.12, y1 - 0.12, 0.5, SOFT);
      ln(x0 + 0.12, y1 - 0.12, x1 - 0.12, y0 + 0.12, 0.5, SOFT);
      ell(0, 0, 0.13, 0.13, C.white, 0.7);
      ln(x0, y1, x1, y1, 1.6, "#8FB3C2");
      break;
    }
    case "bathtub": {
      rr(x0, y0, x1, y1, 0.15, C.white);
      rr(x0 + 0.3, y0 + 0.22, x1 - 0.2, y1 - 0.22, Math.min(0.9, D * 0.4), C.water, 0.9);
      ell(x0 + 0.55, 0, 0.08, 0.08, SOFT, 0.6);
      rr(x0 + 0.05, -0.1, x0 + 0.25, 0.1, 0.03, C.steel, 0.6);
      break;
    }
    case "freestanding-tub": {
      rr(x0, y0, x1, y1, D / 2, C.white);
      rr(x0 + 0.25, y0 + 0.22, x1 - 0.25, y1 - 0.22, D / 2 - 0.22, C.water, 0.9);
      ell(0, 0, 0.08, 0.08, SOFT, 0.6);
      break;
    }
    case "stove": {
      rr(x0, y0, x1, y1, 0.06, C.steel);
      rr(x0 + 0.08, y0 + 0.08, x1 - 0.08, y1 - 0.4, 0.05, "#2F2D2B", 0.7);
      const r = Math.min(W, D) * 0.15;
      for (const [bx, by] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) burner(bx * W * 0.23, (y0 + y1 - 0.4) / 2 + by * (D - 0.5) * 0.22, r);
      for (let i = 0; i < 4; i += 1) ell(x0 + W * (0.2 + i * 0.2), y1 - 0.2, 0.07, 0.07, C.white, 0.6);
      break;
    }
    case "cookstove": {
      rr(x0, y0, x1, y1, 0.08, "#4A4643");
      rr(x0 + 0.1, y0 + 0.1, x1 - 0.1, y0 + 0.55, 0.05, "#5C5854", 0.7); // warming shelf
      rr(x0 + 0.1, y0 + 0.65, x1 - 0.1, y1 - 0.35, 0.05, "#2E2B29", 0.8); // cooktop
      ell(x0 + W * 0.3, (y0 + 0.65 + y1 - 0.35) / 2, Math.min(0.45, W * 0.13), Math.min(0.45, W * 0.13), null, 0.8, null, "#9A948E");
      ell(x0 + W * 0.62, (y0 + 0.65 + y1 - 0.35) / 2, Math.min(0.4, W * 0.11), Math.min(0.4, W * 0.11), null, 0.8, null, "#9A948E");
      ell(x1 - 0.45, y0 + 0.33, 0.25, 0.25, "#2E2B29", 0.8);
      ln(x0 + 0.2, y1 - 0.15, x1 - 0.2, y1 - 0.15, 1.4, "#C9C3BC");
      break;
    }
    case "dishwasher": {
      rr(x0, y0, x1, y1, 0.05, C.steel);
      rr(x0 + 0.15, y0 + 0.15, x1 - 0.15, y1 - 0.3, 0.04, null, 0.6, [3, 2], SOFT);
      ln(x0 + 0.2, y1 - 0.12, x1 - 0.2, y1 - 0.12, 1.6, "#8C8782");
      break;
    }
    case "fridge": {
      rr(x0, y0, x1, y1, 0.08, "#EEF1F3");
      ln(0, y1 - 0.15, 0, y0 + 0.4, 0.7, SOFT);
      ln(-0.12, y1 - 0.06, -0.12, y1 - 0.5, 1.8, "#8C8782");
      ln(0.12, y1 - 0.06, 0.12, y1 - 0.5, 1.8, "#8C8782");
      ln(x0 + 0.05, y1 - 0.12, x1 - 0.05, y1 - 0.12, 0.6, SOFT);
      // The doors' swing, dashed.
      ctx.beginPath();
      ctx.arc(x0, y1, W / 2, 0, Math.PI / 2);
      stroke(0.5, SOFT, [3, 3]);
      ctx.beginPath();
      ctx.arc(x1, y1, W / 2, Math.PI / 2, Math.PI);
      stroke(0.5, SOFT, [3, 3]);
      break;
    }
    case "washer":
    case "dryer": {
      rr(x0, y0, x1, y1, 0.12, C.white);
      rr(x0 + 0.08, y0 + 0.06, x1 - 0.08, y0 + 0.4, 0.06, C.steel, 0.6);
      ell(x1 - 0.4, y0 + 0.23, 0.1, 0.1, C.white, 0.6);
      const r = Math.min(W, D) * 0.32;
      ell(0, 0.18, r, r, kind === "washer" ? "#CFE3EC" : "#EAE4D8", 0.9);
      ell(0, 0.18, r * 0.72, r * 0.72, null, 0.7, null, SOFT);
      break;
    }
    case "microwave": {
      rr(x0, y0, x1, y1, 0.06, C.steel);
      rr(x0 + 0.1, y0 + 0.15, x1 - 0.5, y1 - 0.1, 0.04, "#3A3836", 0.7);
      ln(x1 - 0.3, y0 + 0.2, x1 - 0.3, y1 - 0.2, 0.6, SOFT);
      break;
    }
    case "base-cabinet":
    case "counter-run":
      counterTop();
      break;
    case "island": {
      rr(x0, y0, x1, y1, 0.08, C.counter);
      rr(x0 + 0.1, y0 + 0.1, x1 - 0.1, y1 - 1.1, 0.05, null, 0.6, [4, 3], SOFT); // cabinets under, a 12 in. overhang in front for stools
      break;
    }
    case "wall-cabinet":
      overhead("rgba(231, 211, 180, 0.35)");
      break;
    case "range-hood": {
      rr(x0, y0, x1, y1, 0.04, "rgba(227, 230, 233, 0.4)", 1, [5, 3]);
      poly([[x0 + W * 0.3, y0], [x1 - W * 0.3, y0], [x1 - W * 0.3, y0 + D * 0.4], [x0 + W * 0.3, y0 + D * 0.4]], null, 0.7, SOFT, [5, 3]);
      ln(x0, y1, x0 + W * 0.3, y0 + D * 0.4, 0.7, SOFT, [5, 3]);
      ln(x1, y1, x1 - W * 0.3, y0 + D * 0.4, 0.7, SOFT, [5, 3]);
      break;
    }
    case "pantry": {
      rr(x0, y0, x1, y1, 0.04, C.oak);
      ln(x0, y0, x1, y1, 0.6, SOFT);
      ln(0, y1 - 0.1, 0, y1, 1.4, INK);
      break;
    }
    case "coffee-table": {
      rr(x0, y0, x1, y1, 0.2, C.oakDeep);
      rr(x0 + 0.15, y0 + 0.15, x1 - 0.15, y1 - 0.15, 0.12, null, 0.6, null, SOFT);
      rr(x0 + W * 0.15, y0 + D * 0.3, x0 + W * 0.38, y1 - D * 0.3, 0.05, C.white, 0.6); // a book
      ell(x1 - W * 0.25, 0, D * 0.18, D * 0.18, "#E0D6C6", 0.6); // a bowl
      break;
    }
    case "side-table": {
      ell(0, 0, W / 2, D / 2, C.oakDeep);
      ell(0, 0, W / 2 - 0.12, D / 2 - 0.12, null, 0.6, null, SOFT);
      ell(0, 0, W * 0.2, W * 0.2, "#F6E7B8", 0.7); // a lamp
      break;
    }
    case "rug-5x8":
    case "rug-8x10":
    case "rug-9x12": {
      rr(x0, y0, x1, y1, 0.05, C.rug, 0.9, null, C.rugBorder);
      rr(x0 + 0.45, y0 + 0.45, x1 - 0.45, y1 - 0.45, 0.05, null, 0.8, null, C.rugBorder);
      rr(x0 + 0.75, y0 + 0.75, x1 - 0.75, y1 - 0.75, 0.05, null, 0.6, [2, 3], C.rugBorder);
      for (let y = y0 + 0.2; y < y1 - 0.1; y += 0.25) {
        ln(x0 - 0.2, y, x0, y, 0.6, C.rugBorder);
        ln(x1, y, x1 + 0.2, y, 0.6, C.rugBorder);
      }
      break;
    }
    case "bookcase": {
      rr(x0, y0, x1, y1, 0.03, C.walnut);
      const colors = ["#C9A27C", "#9DB2A2", "#D8B38A", "#A9978A", "#C7B9A1", "#8FA6B8"];
      let x = x0 + 0.08;
      let i = 0;
      while (x < x1 - 0.12) {
        const w = 0.08 + ((i * 37) % 5) * 0.02;
        rr(x, y0 + 0.1, Math.min(x1 - 0.08, x + w), y1 - 0.06, 0.01, colors[i % colors.length], 0.4);
        x += w + 0.01;
        i += 1;
      }
      break;
    }
    case "tv-stand": {
      rr(x0, y0, x1, y1, 0.05, C.walnut);
      ln(-W / 6, y0 + 0.1, -W / 6, y1, 0.6, SOFT);
      ln(W / 6, y0 + 0.1, W / 6, y1, 0.6, SOFT);
      rr(-56.7 / 24, y0 + 0.35, 56.7 / 24, y0 + 0.55, 0.03, "#262626", 0.8);
      rr(-0.6, y0 + 0.55, 0.6, y0 + 0.85, 0.04, "#3A3836", 0.6);
      break;
    }
    case "wood-stove": {
      rr(x0, y0, x1, y1, 0.1, "#4A4643");
      rr(x0 + 0.12, y0 + 0.12, x1 - 0.12, y1 - 0.12, 0.08, "#3A3735", 0.7);
      ell(0, y0 + D * 0.32, W * 0.16, W * 0.16, "#2E2B29", 0.8);
      ln(x0 + 0.2, y1 - 0.1, x1 - 0.2, y1 - 0.1, 1.4, "#C9C3BC");
      break;
    }
    case "bench": {
      rr(x0, y0, x1, y1, 0.08, C.oakDeep);
      for (let i = 1; i < 3; i += 1) ln(x0 + 0.05, y0 + (D * i) / 3, x1 - 0.05, y0 + (D * i) / 3, 0.5, SOFT);
      break;
    }
    case "piano": {
      rr(x0, y0, x1, y1 - 0.45, 0.06, "#2B2826");
      rr(x0 + 0.25, y1 - 0.6, x1 - 0.25, y1, 0.03, C.white, 0.8);
      for (let x = x0 + 0.35; x < x1 - 0.3; x += 0.14) ln(x, y1 - 0.6, x, y1 - 0.32, 1.2, "#2B2826");
      break;
    }
    case "sideboard":
    case "dresser": {
      rr(x0, y0, x1, y1, 0.05, C.oakDeep);
      const cols = kind === "dresser" ? 3 : 3;
      for (let c = 1; c < cols; c += 1) ln(x0 + (W * c) / cols, y0 + 0.08, x0 + (W * c) / cols, y1, 0.6, SOFT);
      for (let c = 0; c < cols; c += 1) ln(x0 + (W * c) / cols + (W / cols) * 0.3, y1 - 0.1, x0 + (W * c) / cols + (W / cols) * 0.7, y1 - 0.1, 1.4, INK);
      break;
    }
    case "nightstand": {
      rr(x0, y0, x1, y1, 0.06, C.oakDeep);
      ell(0, -0.05, Math.min(W, D) * 0.28, Math.min(W, D) * 0.28, "#F6E7B8", 0.7);
      ell(0, -0.05, Math.min(W, D) * 0.08, Math.min(W, D) * 0.08, "#E8B93C", 0.5);
      ln(-0.25, y1 - 0.08, 0.25, y1 - 0.08, 1.4, INK);
      break;
    }
    case "filing-cabinet": {
      rr(x0, y0, x1, y1, 0.03, C.steel);
      ln(-0.25, y1 - 0.08, 0.25, y1 - 0.08, 1.4, INK);
      break;
    }
    case "wardrobe": {
      rr(x0, y0, x1, y1, 0.04, C.oakDeep);
      ln(0, y1 - 0.06, 0, y1, 1.2, INK);
      ln(x0 + 0.15, 0, x1 - 0.15, 0, 0.7, SOFT, [4, 3]); // the rail
      for (let x = x0 + 0.35; x < x1 - 0.2; x += 0.3) ln(x - 0.06, -D * 0.3, x + 0.06, D * 0.3, 0.6, SOFT); // hangers
      ln(x0, y1 - 0.04, x1, y1 - 0.04, 0.6, SOFT);
      break;
    }
    case "desk": {
      rr(x0, y0, x1, y1, 0.06, C.oakDeep);
      rr(x1 - Math.min(1.4, W * 0.3), y0 + 0.08, x1 - 0.08, y1 - 0.08, 0.04, null, 0.6, [4, 3], SOFT);
      rr(-0.6, y0 + 0.25, 0.6, y0 + 1.05, 0.05, "#C9CDD1", 0.7); // a laptop
      ln(-0.55, y0 + 1.05, 0.55, y0 + 1.05, 1.2, SOFT);
      break;
    }
    case "chair": {
      const r = Math.min(W, D) / 2;
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
        ln(0, 0, Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92, 0.7, SOFT);
        ell(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92, 0.05, 0.05, SOFT, 0.5);
      }
      rr(-W * 0.32, -D * 0.28, W * 0.32, D * 0.34, 0.25, "#8C7A68");
      rr(-W * 0.34, -D * 0.42, W * 0.34, -D * 0.24, 0.12, "#5E4E40", 0.9);
      rr(-W * 0.42, -D * 0.2, -W * 0.33, D * 0.18, 0.05, "#5E4E40", 0.8);
      rr(W * 0.33, -D * 0.2, W * 0.42, D * 0.18, 0.05, "#5E4E40", 0.8);
      break;
    }
    case "lamp": {
      const r = Math.min(W, D) / 2;
      ell(0, 0, r, r, "#F6E7B8");
      ell(0, 0, r * 0.62, r * 0.62, null, 0.6, null, SOFT);
      ell(0, 0, r * 0.18, r * 0.18, "#E8B93C", 0.6);
      break;
    }
    case "crib": {
      rr(x0, y0, x1, y1, 0.06, C.white);
      rr(x0 + 0.12, y0 + 0.12, x1 - 0.12, y1 - 0.12, 0.08, "#EAF1F4", 0.8);
      for (let x = x0 + 0.25; x < x1 - 0.15; x += 0.2) {
        ln(x, y0, x, y0 + 0.12, 0.6, SOFT);
        ln(x, y1 - 0.12, x, y1, 0.6, SOFT);
      }
      rr(x0 + 0.4, y0 + 0.35, x0 + 1.3, y1 - 0.35, 0.3, C.white, 0.7);
      break;
    }
    case "bunk-bed": {
      bed();
      rr(x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.02, 0.1, null, 0.8, [5, 3]); // the upper bunk
      const lx = x1 - 0.05;
      ln(lx, y1 - 2.2, lx, y1 - 0.5, 1.4, C.walnut);
      for (let y = y1 - 2.1; y < y1 - 0.5; y += 0.3) ln(lx - 0.15, y, lx + 0.15, y, 1, C.walnut);
      break;
    }
    case "plant": {
      ell(0, 0, Math.min(W, D) * 0.2, Math.min(W, D) * 0.2, C.cedar, 0.9);
      ell(0, 0, Math.min(W, D) * 0.15, Math.min(W, D) * 0.15, C.soil, 0.6);
      const leaves = 9;
      for (let i = 0; i < leaves; i += 1) {
        const a = (i / leaves) * Math.PI * 2 + 0.3;
        const rx = (W / 2) * (0.75 + 0.25 * ((i * 7) % 3) / 2);
        const ry = (D / 2) * (0.75 + 0.25 * ((i * 5) % 3) / 2);
        const cx = Math.cos(a) * rx * 0.55;
        const cy = Math.sin(a) * ry * 0.55;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(a);
        ell(0, 0, Math.min(W, D) * 0.2, Math.min(W, D) * 0.11, i % 2 ? C.leaf : C.leafDeep, 0.7);
        ln(-Math.min(W, D) * 0.18, 0, Math.min(W, D) * 0.18, 0, 0.5, "#5E7F4A");
        ctx.restore();
      }
      break;
    }
    case "hammock": {
      ln(x0, y0 + 0.15, x1, y0 + 0.15, 1.6, "#55504A");
      ln(x0, y1 - 0.15, x1, y1 - 0.15, 1.6, "#55504A");
      ln(x0 + 0.1, y0, x0 + 0.1, y1, 1.6, "#55504A");
      ln(x1 - 0.1, y0, x1 - 0.1, y1, 1.6, "#55504A");
      const bedL = 83 / 12;
      const bedW = 55 / 12 * 0.75;
      ctx.beginPath();
      ctx.moveTo(-bedL / 2, -bedW / 2);
      ctx.quadraticCurveTo(0, -bedW * 0.7, bedL / 2, -bedW / 2);
      ctx.lineTo(bedL / 2, bedW / 2);
      ctx.quadraticCurveTo(0, bedW * 0.7, -bedL / 2, bedW / 2);
      ctx.closePath();
      fill("#E6D3A8");
      stroke(0.9);
      for (let y = -bedW / 2 + 0.3; y < bedW / 2; y += 0.35) ln(-bedL / 2 + 0.2, y, bedL / 2 - 0.2, y, 0.4, "#C6A970");
      ln(-bedL / 2, -bedW / 2 - 0.1, -bedL / 2, bedW / 2 + 0.1, 1.6, C.walnut);
      ln(bedL / 2, -bedW / 2 - 0.1, bedL / 2, bedW / 2 + 0.1, 1.6, C.walnut);
      ln(x0 + 0.1, 0, -bedL / 2, -bedW / 2, 0.5, SOFT);
      ln(x0 + 0.1, 0, -bedL / 2, bedW / 2, 0.5, SOFT);
      ln(x1 - 0.1, 0, bedL / 2, -bedW / 2, 0.5, SOFT);
      ln(x1 - 0.1, 0, bedL / 2, bedW / 2, 0.5, SOFT);
      break;
    }
    case "firewood-rack": {
      rr(x0, y0, x1, y1, 0.03, null, 1.4, null, "#3A3735");
      const logs = Math.max(6, Math.round(W / 0.33));
      for (let i = 0; i < logs; i += 1) {
        const x = x0 + 0.12 + (i * (W - 0.24)) / (logs - 1);
        rr(x - 0.12, y0 + 0.05, x + 0.12, y1 - 0.05, 0.1, i % 3 === 0 ? "#B98A5E" : i % 3 === 1 ? "#A87B52" : "#C79B6E", 0.5);
      }
      break;
    }
    case "bike": {
      const wheel = 26 / 12;
      rr(x0 + 0.1, -0.06, x0 + 0.1 + wheel, 0.06, 0.05, "#2B2826", 1);
      rr(x1 - 0.1 - wheel, -0.06, x1 - 0.1, 0.06, 0.05, "#2B2826", 1);
      ln(x0 + 0.1 + wheel / 2, 0, x1 - 0.1 - wheel / 2, 0, 2, "#3F6E8C");
      ln(x1 - 0.1 - wheel / 2 - 0.3, y0 + 0.1, x1 - 0.1 - wheel / 2 - 0.3, y1 - 0.1, 2, "#2B2826");
      rr(x0 + wheel * 0.8, -0.18, x0 + wheel * 0.8 + 0.7, 0.18, 0.12, "#3A3735", 0.6);
      break;
    }
    case "raised-bed": {
      rr(x0, y0, x1, y1, 0.04, C.cedar);
      rr(x0 + 0.15, y0 + 0.15, x1 - 0.15, y1 - 0.15, 0.03, C.soil, 0.7);
      for (let x = x0 + 0.6; x < x1 - 0.4; x += 0.9) {
        for (let y = y0 + 0.6; y < y1 - 0.4; y += 0.9) ell(x, y, 0.22, 0.22, (Math.round(x + y) % 2) ? C.leaf : C.leafDeep, 0.5);
      }
      break;
    }
    case "curtain": {
      ctx.fillStyle = curtainFabric(item.curtain?.fabric).color;
      ctx.beginPath();
      const waves = Math.max(4, Math.round(W / 0.4));
      ctx.moveTo(x0, 0);
      for (let i = 0; i <= waves; i += 1) {
        const xa = x0 + (W * i) / waves;
        ctx.quadraticCurveTo(xa - W / waves / 2, i % 2 ? D / 2 : -D / 2, xa, 0);
      }
      ctx.lineTo(x1, 0);
      ctx.closePath();
      fill(curtainFabric(item.curtain?.fabric).color);
      stroke(0.9, "#7A6A55");
      ln(x0, -D / 2, x1, -D / 2, 1, "#5F5040");
      break;
    }
    case "sauna":
    case "sauna-small":
    case "sauna-family": {
      const wallT = Math.min(0.33, W * 0.08);
      rr(x0, y0, x1, y1, 0.04, "#D9B38C");
      rr(x0 + wallT, y0 + wallT, x1 - wallT, y1 - wallT, 0.03, "#F0DCC0", 0.8);
      const benchD = Math.min(1.75, (D - 2 * wallT) * 0.45);
      rr(x0 + wallT, y0 + wallT, x1 - wallT, y0 + wallT + benchD, 0.03, "#C9965F", 0.8);
      for (let x = x0 + wallT + 0.35; x < x1 - wallT; x += 0.35) ln(x, y0 + wallT, x, y0 + wallT + benchD, 0.4, SOFT);
      if (kind === "sauna-family") rr(x0 + wallT, y0 + wallT + benchD, x1 - wallT, y0 + wallT + benchD + 1.25, 0.03, "#D5A877", 0.8);
      const stove = Math.min(1.5, W * 0.3);
      rr(x1 - wallT - stove, y1 - wallT - stove, x1 - wallT, y1 - wallT, 0.06, "#55504A", 0.8);
      ell(x1 - wallT - stove / 2, y1 - wallT - stove / 2, stove * 0.22, stove * 0.22, "#2E2A26", 0.7);
      const door = Math.min(2, W * 0.4);
      ctx.fillStyle = "#F0DCC0";
      ctx.fillRect(x0 + wallT + 0.3, y1 - wallT - 0.01, door, wallT + 0.02);
      ctx.beginPath();
      ctx.arc(x0 + wallT + 0.3, y1, door, 0, Math.PI / 2);
      stroke(0.5, SOFT, [3, 3]);
      break;
    }
    case "cool-cupboard": {
      const wallT = 0.25;
      rr(x0, y0, x1, y1, 0.03, "#CFE0E6");
      rr(x0 + wallT, y0 + wallT, x1 - wallT, y1 - wallT, 0.03, "#EEF5F7", 0.8);
      const shelf = Math.min(1.25, (D - 2 * wallT) * 0.4);
      rr(x0 + wallT, y0 + wallT, x1 - wallT, y0 + wallT + shelf, 0.02, null, 0.7);
      for (let x = x0 + wallT + 0.5; x < x1 - wallT; x += 0.5) ln(x, y0 + wallT, x, y0 + wallT + shelf, 0.5, SOFT, [2, 2]);
      ell(x1 - wallT - 0.6, y1 - wallT - 0.6, 0.5, 0.5, "#9FB8C2", 0.8);
      ln(x0 + wallT + 0.3, y0 + 0.08, x0 + wallT + 1.6, y0 + 0.08, 0.7);
      ln(x0 + wallT + 0.3, y0 + 0.16, x0 + wallT + 1.6, y0 + 0.16, 0.7);
      break;
    }
    default:
      rr(x0, y0, x1, y1, 0.05, "#E7DDD0");
  }
}

/** Draw a piece into a small canvas, fitted, for the Furnish tool's picker. */
export function drawFurnishingThumb(canvas, spec) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const ratio = window.devicePixelRatio || 1;
  const cssW = canvas.clientWidth || 64;
  const cssH = canvas.clientHeight || 44;
  canvas.width = Math.round(cssW * ratio);
  canvas.height = Math.round(cssH * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  const W = spec.w / 12;
  const D = spec.d / 12;
  // Some symbols reach a little past their box (chairs pulled out, fringes, a bench).
  const k = Math.min((cssW - 8) / (W * 1.15), (cssH - 8) / (D * 1.3));
  ctx.save();
  ctx.translate(cssW / 2, cssH / 2);
  ctx.scale(k, -k);
  const item = { kind: spec.kind, width: W, depth: D, curtain: spec.window ? { fabric: "linen" } : undefined };
  drawFurnishingSymbol(ctx, item, k);
  ctx.restore();
}

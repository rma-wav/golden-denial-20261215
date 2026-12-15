// golden-denial-20261215 — an editorial cartoon drawn entirely from code.
// A golden retriever sits proudly in the exploded remains of a sofa cushion,
// wearing the calm of a dog who is certain nothing happened. No external
// assets, no downloads: every shape below is rasterised by this file and
// encoded as a PNG with Node's built-in zlib.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const W = 1024;
const H = 1024;
const SS = 2; // supersampling factor, box-downsampled for anti-aliasing
const SW = W * SS;
const SH = H * SS;

type RGB = [number, number, number];
const hex = (s: string): RGB => [
  parseInt(s.slice(1, 3), 16),
  parseInt(s.slice(3, 5), 16),
  parseInt(s.slice(5, 7), 16),
];

// Warm, punchy, limited palette: cream wall, teal sofa, rust cushion, gold dog.
const C = {
  wall: hex("#f6e3c2"),
  wallShade: hex("#eed3a8"),
  floor: hex("#b57e4e"),
  floorDark: hex("#9a683c"),
  rug: hex("#c8553d"),
  rugRing: hex("#e9b44c"),
  sofa: hex("#17707c"),
  sofaDark: hex("#0e4a53"),
  sofaLight: hex("#238a97"),
  cushion: hex("#c8553d"),
  cushionDark: hex("#9c3d2a"),
  hole: hex("#4a241c"),
  fluff: hex("#fffaf0"),
  fluffShade: hex("#e8dcc8"),
  fluffLine: hex("#c9b48f"),
  ink: hex("#3a2418"),
  gold: hex("#e8a83e"),
  goldDark: hex("#c47f2e"),
  goldDeep: hex("#a8681f"),
  cream: hex("#fdf0d5"),
  nose: hex("#2e1c12"),
  blush: hex("#f2a65a"),
  bubble: hex("#ffffff"),
};

// ---- tiny raster canvas -------------------------------------------------
const buf = new Uint8Array(SW * SH * 3);

function px(x: number, y: number, col: RGB, alpha = 1): void {
  if (x < 0 || y < 0 || x >= SW || y >= SH) return;
  const i = (y * SW + x) * 3;
  if (alpha >= 1) {
    buf[i] = col[0]; buf[i + 1] = col[1]; buf[i + 2] = col[2];
  } else {
    buf[i] = buf[i] * (1 - alpha) + col[0] * alpha;
    buf[i + 1] = buf[i + 1] * (1 - alpha) + col[1] * alpha;
    buf[i + 2] = buf[i + 2] * (1 - alpha) + col[2] * alpha;
  }
}

// Fill every supersampled pixel whose centre (in output coordinates)
// satisfies `inside`, scanning only the given bounding box.
function fillBox(
  x0: number, y0: number, x1: number, y1: number,
  inside: (x: number, y: number) => boolean,
  col: RGB, alpha = 1,
): void {
  const sx0 = Math.max(0, Math.floor(x0 * SS));
  const sy0 = Math.max(0, Math.floor(y0 * SS));
  const sx1 = Math.min(SW - 1, Math.ceil(x1 * SS));
  const sy1 = Math.min(SH - 1, Math.ceil(y1 * SS));
  for (let sy = sy0; sy <= sy1; sy++) {
    const y = (sy + 0.5) / SS;
    for (let sx = sx0; sx <= sx1; sx++) {
      const x = (sx + 0.5) / SS;
      if (inside(x, y)) px(sx, sy, col, alpha);
    }
  }
}

function ellipse(cx: number, cy: number, rx: number, ry: number, col: RGB, rot = 0, alpha = 1): void {
  const r = Math.max(rx, ry);
  const cos = Math.cos(rot), sin = Math.sin(rot);
  fillBox(cx - r, cy - r, cx + r, cy + r, (x, y) => {
    const dx = x - cx, dy = y - cy;
    const u = (dx * cos + dy * sin) / rx;
    const v = (-dx * sin + dy * cos) / ry;
    return u * u + v * v <= 1;
  }, col, alpha);
}
const circle = (cx: number, cy: number, r: number, col: RGB, alpha = 1) =>
  ellipse(cx, cy, r, r, col, 0, alpha);

// Ellipse with a confident ink outline: draw the outline colour a few
// pixels larger first, then the fill on top.
function outlinedEllipse(cx: number, cy: number, rx: number, ry: number, col: RGB, rot = 0, line = 5): void {
  ellipse(cx, cy, rx + line, ry + line, C.ink, rot);
  ellipse(cx, cy, rx, ry, col, rot);
}

function rrect(x: number, y: number, w: number, h: number, r: number, col: RGB, alpha = 1): void {
  fillBox(x, y, x + w, y + h, (pxx, pyy) => {
    const qx = Math.max(x + r - pxx, 0, pxx - (x + w - r));
    const qy = Math.max(y + r - pyy, 0, pyy - (y + h - r));
    return qx * qx + qy * qy <= r * r;
  }, col, alpha);
}
function outlinedRRect(x: number, y: number, w: number, h: number, r: number, col: RGB, line = 5): void {
  rrect(x - line, y - line, w + line * 2, h + line * 2, r + line, C.ink);
  rrect(x, y, w, h, r, col);
}

type Pt = [number, number];
function poly(pts: Pt[], col: RGB, alpha = 1): void {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  fillBox(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), (x, y) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }, col, alpha);
}

function capsule(x1: number, y1: number, x2: number, y2: number, width: number, col: RGB, alpha = 1): void {
  const r = width / 2;
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  fillBox(Math.min(x1, x2) - r, Math.min(y1, y2) - r, Math.max(x1, x2) + r, Math.max(y1, y2) + r,
    (x, y) => {
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / len2));
      const ex = x1 + t * dx - x, ey = y1 + t * dy - y;
      return ex * ex + ey * ey <= r * r;
    }, col, alpha);
}

function strokePath(pts: Pt[], width: number, col: RGB, alpha = 1): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    capsule(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], width, col, alpha);
  }
  for (const [x, y] of pts) circle(x, y, width / 2, col, alpha);
}

function outlinedPoly(pts: Pt[], col: RGB, line = 5): void {
  poly(pts, col);
  strokePath([...pts, pts[0]], line, C.ink);
}

// Points along an elliptical arc, angles in radians.
function arcPts(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 28): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  return pts;
}

// Deterministic RNG so both grading runs produce byte-identical output.
let seed = 20261215;
function rnd(): number {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// ---- cushion fluff ------------------------------------------------------
// A puff of stuffing: a cluster of overlapping circles, shaded underneath
// and outlined softly so it reads as white fluff against any background.
function puff(cx: number, cy: number, r: number): void {
  const lobes: Pt[] = [[0, 0], [-0.62, 0.18], [0.62, 0.15], [-0.3, -0.42], [0.34, -0.4], [0, 0.42]];
  for (const [ox, oy] of lobes) circle(cx + ox * r, cy + oy * r + 3, r * 0.62, C.fluffLine);
  for (const [ox, oy] of lobes) circle(cx + ox * r, cy + oy * r, r * 0.62, C.fluff);
  ellipse(cx - r * 0.18, cy - r * 0.3, r * 0.4, r * 0.22, C.bubble, -0.4);
  ellipse(cx + r * 0.25, cy + r * 0.38, r * 0.42, r * 0.2, C.fluffShade, 0.2, 0.55);
}

// A drift / mound of fluff: many puffs along a shallow arc.
function drift(cx: number, cy: number, width: number, count: number, rBase: number): void {
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const x = cx + (t - 0.5) * width + (rnd() - 0.5) * 26;
    const lift = Math.sin(t * Math.PI) * rBase * 0.9;
    const y = cy - lift + (rnd() - 0.5) * 18;
    puff(x, y, rBase * (0.75 + rnd() * 0.55));
  }
}

// ---- stroke lettering for the speech bubble -----------------------------
// Minimal uppercase stroke font: each glyph is a list of polylines in a
// unit box (y down). Only the letters the gag needs.
const GLYPHS: Record<string, Pt[][]> = {
  W: [[[0, 0], [0.24, 1], [0.5, 0.32], [0.76, 1], [1, 0]]],
  A: [[[0, 1], [0.5, 0], [1, 1]], [[0.24, 0.64], [0.76, 0.64]]],
  S: [[[0.86, 0.16], [0.56, 0.01], [0.2, 0.1], [0.14, 0.34], [0.48, 0.5], [0.84, 0.62], [0.86, 0.86], [0.52, 1], [0.15, 0.9]]],
  N: [[[0, 1], [0, 0], [1, 1], [1, 0]]],
  "'": [[[0.55, 0], [0.4, 0.3]]],
  T: [[[0, 0], [1, 0]], [[0.5, 0], [0.5, 1]]],
  M: [[[0, 1], [0, 0], [0.5, 0.58], [1, 0], [1, 1]]],
  E: [[[0.95, 0], [0.05, 0], [0.05, 1], [0.95, 1]], [[0.05, 0.5], [0.78, 0.5]]],
};
function drawText(text: string, cx: number, cy: number, size: number, col: RGB): void {
  const advance = size * 0.78;
  const total = advance * text.length - size * 0.22;
  let x = cx - total / 2;
  for (const ch of text) {
    if (ch === ".") {
      circle(x + size * 0.28, cy + size * 0.42, size * 0.09, col);
    } else if (GLYPHS[ch]) {
      for (const line of GLYPHS[ch]) {
        strokePath(line.map(([gx, gy]) => [x + gx * size * 0.56, cy - size / 2 + gy * size] as Pt),
          size * 0.13, col);
      }
    }
    x += advance;
  }
}

// Rotate a point about a centre, for the crooked picture frame.
function rotPt(x: number, y: number, cx: number, cy: number, a: number): Pt {
  const cos = Math.cos(a), sin = Math.sin(a);
  return [cx + (x - cx) * cos - (y - cy) * sin, cy + (x - cx) * sin + (y - cy) * cos];
}
function rotatedRect(cx: number, cy: number, w: number, h: number, a: number, col: RGB, line = 0): void {
  const corners: Pt[] = [
    rotPt(cx - w / 2, cy - h / 2, cx, cy, a), rotPt(cx + w / 2, cy - h / 2, cx, cy, a),
    rotPt(cx + w / 2, cy + h / 2, cx, cy, a), rotPt(cx - w / 2, cy + h / 2, cx, cy, a),
  ];
  if (line > 0) outlinedPoly(corners, col, line); else poly(corners, col);
}

// ---- the room -----------------------------------------------------------
function drawRoom(): void {
  rrect(0, 0, W, H, 0, C.wall);
  // subtle wall panels
  for (const x of [128, 384, 640, 896]) capsule(x, 0, x, 848, 4, C.wallShade, 0.7);
  capsule(0, 848, W, 848, 8, C.wallShade);
  // floor with planks
  rrect(0, 852, W, H - 852, 0, C.floor);
  for (let i = 0; i < 5; i++) capsule(0, 886 + i * 34, W, 886 + i * 34, 4, C.floorDark, 0.8);
  for (const [x, y] of [[210, 852], [560, 886], [860, 852], [360, 954], [720, 920]] as Pt[]) {
    capsule(x, y, x, y + 34, 4, C.floorDark, 0.8);
  }
  // rug peeking out in front of the sofa
  ellipse(512, 972, 430, 86, C.rug);
  ellipse(512, 972, 372, 64, C.rugRing);
  ellipse(512, 972, 322, 48, C.rug);
  // crooked picture frame, knocked askew by the explosion: a paw portrait
  rotatedRect(178, 168, 208, 164, -0.14, C.goldDeep, 6);
  rotatedRect(178, 168, 176, 132, -0.14, C.cream);
  const paw = rotPt(178, 186, 178, 168, -0.14);
  ellipse(paw[0], paw[1], 30, 24, C.goldDark, -0.14);
  for (const [ox, oy] of [[-38, -30], [-13, -42], [13, -42], [38, -30]] as Pt[]) {
    const toe = rotPt(178 + ox, 168 + oy, 178, 168, -0.14);
    ellipse(toe[0], toe[1], 11, 15, C.goldDark, -0.14);
  }
  // a few burst-motion ticks near the frame
  strokePath([[306, 96], [332, 78]], 7, C.ink);
  strokePath([[322, 140], [352, 134]], 7, C.ink);
}

// ---- the sofa and its exploded cushion ----------------------------------
function drawSofa(): void {
  // shadow
  ellipse(512, 898, 452, 44, C.floorDark, 0, 0.45);
  // backrest
  outlinedRRect(104, 318, 816, 392, 78, C.sofa, 6);
  // backrest panel seams
  for (const x of [308, 512, 716]) capsule(x, 352, x, 660, 5, C.sofaDark, 0.75);
  capsule(140, 392, 884, 392, 5, C.sofaLight, 0.55);
  // seat base
  outlinedRRect(120, 688, 784, 168, 42, C.sofaDark, 6);
  // surviving side seat cushions (teal), the middle one is the casualty
  outlinedRRect(196, 636, 236, 96, 34, C.sofaLight, 5);
  outlinedRRect(592, 636, 236, 96, 34, C.sofaLight, 5);
  // arms
  outlinedRRect(58, 486, 158, 330, 64, C.sofa, 6);
  outlinedRRect(808, 486, 158, 330, 64, C.sofa, 6);
  ellipse(137, 512, 62, 34, C.sofaLight, 0, 0.8);
  ellipse(887, 512, 62, 34, C.sofaLight, 0, 0.8);
  // stubby legs
  outlinedRRect(168, 846, 34, 52, 8, C.goldDeep, 4);
  outlinedRRect(822, 846, 34, 52, 8, C.goldDeep, 4);

  // The exploded rust cushion: two torn halves flung to either side of
  // the dog, jagged burst seams facing inward, stuffing spilling out.
  const leftHalf: Pt[] = [
    [206, 584], [366, 546], [404, 588], [366, 616], [410, 646],
    [360, 672], [396, 708], [326, 730], [220, 714], [190, 642],
  ];
  outlinedPoly(leftHalf, C.cushion, 6);
  strokePath([[232, 606], [342, 580]], 5, C.cushionDark);
  strokePath([[238, 686], [334, 700]], 5, C.cushionDark);
  const rightHalf: Pt[] = [
    [818, 584], [658, 546], [620, 588], [658, 616], [614, 646],
    [664, 672], [628, 708], [698, 730], [804, 714], [834, 642],
  ];
  outlinedPoly(rightHalf, C.cushion, 6);
  strokePath([[792, 606], [682, 580]], 5, C.cushionDark);
  strokePath([[786, 686], [690, 700]], 5, C.cushionDark);
  // dark burst hole behind where the dog will sit
  ellipse(512, 668, 150, 92, C.hole);
  // fabric flaps curling outward from the hole
  for (const [x, y, a] of [[392, 616, -0.7], [632, 616, 0.7], [420, 724, -2.4], [604, 724, 2.4]] as [number, number, number][]) {
    const tip: Pt = [x + 74 * Math.cos(a), y + 74 * Math.sin(a)];
    outlinedPoly([[x - 26, y + 18], [x + 26, y + 18], tip], C.cushion, 5);
  }
}

// ---- the accused --------------------------------------------------------
// Golden retriever sitting bolt upright and proud in the wreckage, chin
// high, eyes sliding sideways, one brow raised: total denial.
function drawDog(): void {
  // tail curling up over the right armrest, wagging innocently
  const tail: Pt[] = [[664, 792], [752, 784], [826, 736], [862, 662], [848, 590], [806, 548]];
  strokePath(tail, 64, C.ink);
  strokePath(tail, 52, C.gold);
  strokePath([[848, 590], [806, 548]], 42, C.cream);
  // wag motion arcs by the tail tip
  strokePath(arcPts(872, 566, 46, 62, -0.7, 0.7, 16), 7, C.ink, 0.75);
  strokePath(arcPts(880, 570, 70, 88, -0.7, 0.7, 16), 7, C.ink, 0.45);

  // haunches splayed either side
  outlinedEllipse(352, 724, 104, 92, C.gold, 0.35, 6);
  outlinedEllipse(672, 724, 104, 92, C.gold, -0.35, 6);
  // hind paws pointing forward, planted in the fluff
  outlinedEllipse(318, 806, 66, 36, C.gold, -0.15, 5);
  outlinedEllipse(706, 806, 66, 36, C.gold, 0.15, 5);
  for (const x of [296, 326]) capsule(x, 788, x - 4, 816, 5, C.goldDeep);
  for (const x of [698, 728]) capsule(x, 788, x + 4, 816, 5, C.goldDeep);

  // proud upright torso
  outlinedEllipse(512, 600, 168, 198, C.gold, 0, 6);
  // cream chest bib
  ellipse(512, 612, 92, 150, C.cream);
  ellipse(512, 512, 76, 72, C.cream);
  // front legs straight as columns in front of the belly, paws together
  // like a statue; a chest-fur tuft softens where they meet the bib
  for (const x of [442, 582]) {
    capsule(x, 656, x, 798, 74, C.ink);
    capsule(x, 656, x, 798, 62, C.gold);
    ellipse(x, 640, 34, 22, C.cream);
  }
  // chest fur zigzag between the legs
  strokePath([[478, 716], [512, 744], [546, 716]], 6, C.goldDark, 0.8);
  outlinedEllipse(442, 812, 52, 32, C.gold, 0, 5);
  outlinedEllipse(582, 812, 52, 32, C.gold, 0, 5);
  for (const x of [424, 452, 564, 592]) capsule(x, 796, x, 824, 5, C.goldDeep);

  // floppy ears, darker gold, framing the face
  outlinedEllipse(372, 368, 62, 128, C.goldDark, 0.22, 6);
  outlinedEllipse(652, 368, 62, 128, C.goldDark, -0.22, 6);
  ellipse(378, 392, 34, 92, C.goldDeep, 0.22, 0.55);
  ellipse(646, 392, 34, 92, C.goldDeep, -0.22, 0.55);

  // head, chin up
  outlinedEllipse(512, 336, 156, 138, C.gold, 0, 6);
  // forehead blaze
  ellipse(512, 268, 58, 52, C.cream, 0, 0.85);
  // cheeks
  ellipse(404, 404, 40, 26, C.blush, 0.3, 0.55);
  ellipse(620, 404, 40, 26, C.blush, -0.3, 0.55);

  // muzzle
  outlinedEllipse(512, 412, 92, 66, C.cream, 0, 5);
  // nose with a shine
  outlinedEllipse(512, 380, 38, 27, C.nose, 0, 4);
  ellipse(498, 370, 13, 8, C.bubble, -0.5, 0.9);
  // smug little smirk: down from the nose, curling up on one side
  strokePath([[512, 406], [512, 430]], 7, C.ink);
  strokePath(arcPts(478, 424, 36, 24, 0.15 * Math.PI, 0.72 * Math.PI, 16), 7, C.ink);
  strokePath(arcPts(548, 418, 38, 26, 0.28 * Math.PI, 0.95 * Math.PI, 16), 7, C.ink);
  // tongue tip poking out, unbothered
  outlinedEllipse(556, 458, 20, 26, hex("#f28ba8"), 0.25, 4);
  capsule(556, 440, 560, 472, 4, hex("#d96a8c"));

  // eyes sliding sideways — looking anywhere but at the cushion
  for (const ex of [446, 578]) {
    outlinedEllipse(ex, 322, 27, 32, C.bubble, 0, 5);
    ellipse(ex - 11, 314, 13, 17, C.nose); // pupil up and away
    circle(ex - 15, 306, 4.5, C.bubble);
    // heavy smug eyelid line
    strokePath(arcPts(ex, 318, 30, 30, 1.08 * Math.PI, 1.92 * Math.PI, 18), 8, C.ink);
  }
  // raised innocent brows, one higher than the other
  strokePath(arcPts(446, 272, 40, 22, 1.12 * Math.PI, 1.88 * Math.PI, 18), 10, C.goldDeep);
  strokePath(arcPts(578, 260, 40, 22, 1.12 * Math.PI, 1.88 * Math.PI, 18), 10, C.goldDeep);
}

// ---- evidence, everywhere ----------------------------------------------
function drawFluff(): void {
  // eruption shoulders either side of the dog, never across its face
  puff(272, 452, 50); puff(752, 452, 50);
  puff(330, 516, 42); puff(694, 516, 42);
  // airborne puffs caught mid-explosion
  const air: [number, number, number][] = [
    [150, 360, 34], [238, 282, 28], [872, 356, 36], [796, 272, 27],
    [118, 500, 30], [906, 500, 31], [330, 196, 24], [700, 188, 23],
    [196, 640, 30], [828, 640, 30], [452, 150, 20], [584, 142, 19],
  ];
  for (const [x, y, r] of air) puff(x, y, r);
  // small falling bits, kept off the face and out of the speech bubble
  for (let i = 0; i < 26; i++) {
    const x = 90 + rnd() * 844;
    const y = 120 + rnd() * 560;
    if (x > 330 && x < 700 && y > 170 && y < 510) continue;
    if (x > 590 && y < 240) continue;
    puff(x, y, 8 + rnd() * 9);
  }
  // drifts on the sofa arms
  drift(137, 500, 120, 4, 30);
  drift(887, 500, 120, 4, 30);
  // the great mound the dog is enthroned on, spilling over the seat edge
  drift(512, 822, 620, 10, 46);
  drift(512, 866, 500, 7, 36);
  // front paws planted proudly ON TOP of the fluff, toes and all
  outlinedEllipse(442, 806, 54, 34, C.gold, 0, 5);
  outlinedEllipse(582, 806, 54, 34, C.gold, 0, 5);
  for (const x of [424, 452, 564, 592]) capsule(x, 790, x, 820, 5, C.goldDeep);
  puff(512, 838, 30);
  // floor drifts in front of the sofa
  drift(238, 946, 300, 6, 38);
  drift(792, 950, 300, 6, 38);
  drift(512, 986, 380, 6, 34);
  // incriminating tufts ON the dog: a fluff wig and one stuck to an ear
  puff(512, 196, 46);
  puff(452, 214, 32);
  puff(574, 212, 32);
  puff(648, 452, 26);
  puff(384, 300, 20);
  // one damning piece balanced on the nose-side of the muzzle
  puff(586, 392, 17);
}

// ---- the denial ----------------------------------------------------------
function drawBubble(): void {
  // tail pointing down-left toward the dog's head
  outlinedPoly([[700, 196], [756, 210], [646, 286]], C.bubble, 6);
  outlinedRRect(588, 58, 392, 150, 54, C.bubble, 7);
  // redraw the tail base so the bubble outline does not cut across it
  poly([[700, 196], [756, 210], [646, 286]], C.bubble);
  strokePath([[700, 198], [646, 286]], 7, C.ink);
  strokePath([[756, 212], [646, 286]], 7, C.ink);
  drawText("WASN'T ME.", 784, 133, 47, C.ink);
}

// ---- compose -------------------------------------------------------------
drawRoom();
drawSofa();
// back layer of the eruption sits behind the dog
drift(512, 512, 620, 9, 48);
drawDog();
drawFluff();
drawBubble();

// ---- PNG encoder (own CRC + zlib deflate) -------------------------------
const CRC_TABLE = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c;
}
function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(): Buffer {
  // box-downsample the supersampled buffer
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    const rowStart = y * (1 + W * 3);
    raw[rowStart] = 0; // filter: none
    for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0;
      for (let dy = 0; dy < SS; dy++) {
        for (let dx = 0; dx < SS; dx++) {
          const i = ((y * SS + dy) * SW + x * SS + dx) * 3;
          r += buf[i]; g += buf[i + 1]; b += buf[i + 2];
        }
      }
      const o = rowStart + 1 + x * 3;
      const n = SS * SS;
      raw[o] = Math.round(r / n);
      raw[o + 1] = Math.round(g / n);
      raw[o + 2] = Math.round(b / n);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const outDir = process.env.OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
const png = encodePng();
writeFileSync(join(outDir, "entry.png"), png);
console.log(`entry.png ${W}x${H} ${png.length} bytes -> ${join(outDir, "entry.png")}`);

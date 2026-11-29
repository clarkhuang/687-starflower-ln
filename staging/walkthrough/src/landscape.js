// Site and landscape: terrain, lawn, asphalt driveway, the surrounding hardwood / pine woods, the mown path into the
// state forest with its trailhead sign, and the shed.  Everything is procedural and seeded (no Math.random).
//
// Plan coordinates are (x, y) in feet; world = (x, height, y).  Finished grade is GY = -1.3 and is kept exactly flat
// around the buildings and along the driveway / path / trail corridors (so camera heights stay simple); the woods undulate.
//
// Layout facts other modules / the camera path can rely on (see the exported SITE object):
//   driveway centre line   SITE.drive   (starts at the apron edge y = 52, 39 ft wide court narrowing to 13 ft)
//   mown path centre line  SITE.path    (gate (18.5,-62) -> (21,-92) -> (-20,-213) -> (-75,-373))
//   trailhead sign         SITE.sign    (position + facing)
import * as THREE from 'three';
import { box, cyl, sphere, pipe, lathe, extrude, decal, G, rng, clamp, lerp, smooth, canvasTex } from './kit.js';
import M from './materials.js';

const GY = -1.3, TAU = Math.PI * 2;
const FC = [-10, -40], FR = 520;   // modelled forest: centre and radius (covers every camera place with > 100 ft of depth); a canopy sheet takes over beyond
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const sstep = (a, b, v) => smooth((v - a) / (b - a));

export const SITE = {
  grade: GY,
  drive: [[-19.5, 51.8], [-19.4, 72], [-19.6, 95], [-20.5, 120], [-22.5, 146], [-25, 170], [-31, 198], [-44, 227], [-66, 254], [-95, 275], [-123, 290], [-140, 303], [-147.5, 318], [-149, 335]],
  path: [[18.5, -54], [18.5, -62], [19.6, -77], [21, -92], [12.4, -120], [0.6, -155], [-10.4, -185], [-20, -213], [-33.4, -250], [-47.4, -295], [-63.2, -338], [-75, -373], [-80.5, -391]],
  singletrack: [[150, -232], [118, -214], [92, -226], [66, -209], [40, -219], [16, -207], [-4, -212], [-20, -213], [-38, -215.5], [-58, -208], [-80, -221], [-106, -210], [-134, -225], [-165, -212], [-200, -228], [-240, -215]],
  twotrack: [[-294, -457], [-185, -420], [-92, -394], [-46, -380], [56, -387], [173, -426], [300, -434]],
  road: [[-702, 539], [-641, 541], [-581, 532], [-506, 508], [-164, 340], [-88, 313], [-35, 305], [29, 306], [76, 315], [137, 334], [171, 354], [218, 385], [341, 502], [374, 519], [431, 530], [489, 528], [560, 516]],
  junction: [-20, -213],
  sign: { x: -27.5, y: -218.5, yaw: 0.37 },          // faces +y (toward the house), turned slightly toward the approaching path
  blazeTree: { x: -13.6, y: -222.5 },
  shed: { x: 58, y: -95, yaw: -0.22 },
};

// ---------------------------------------------------------------------------------------------------------------------
// noise
// ---------------------------------------------------------------------------------------------------------------------
function hash(ix, iy, s) { let h = (Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(s | 0, 2147483629)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y, s = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, s), b = hash(ix + 1, iy, s), c = hash(ix, iy + 1, s), d = hash(ix + 1, iy + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// ---------------------------------------------------------------------------------------------------------------------
// smooth poly-lines with an accelerated distance query
// ---------------------------------------------------------------------------------------------------------------------
function polyline(ctrl, o = {}) {
  const step = o.step || 4, maxD = o.maxD || 60, cs = 32;
  const curve = new THREE.CatmullRomCurve3(ctrl.map(p => V(p[0], 0, p[1])), false, 'centripetal');
  const n = Math.max(2, Math.ceil(curve.getLength() / step)), sp = curve.getSpacedPoints(n);
  const px = sp.map(v => v.x), py = sp.map(v => v.z), cum = [0];
  for (let i = 1; i <= n; i++) cum.push(cum[i - 1] + Math.hypot(px[i] - px[i - 1], py[i] - py[i - 1]));
  const cells = new Map();
  for (let k = 0; k < n; k++) {
    const i0 = Math.floor((Math.min(px[k], px[k + 1]) - maxD) / cs), i1 = Math.floor((Math.max(px[k], px[k + 1]) + maxD) / cs);
    const j0 = Math.floor((Math.min(py[k], py[k + 1]) - maxD) / cs), j1 = Math.floor((Math.max(py[k], py[k + 1]) + maxD) / cs);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const kk = (i + 512) * 4096 + j + 512; let a = cells.get(kk); if (!a) cells.set(kk, a = []); a.push(k); }
  }
  const P = { px, py, cum, n, L: cum[n], maxD, sAt: -1, side: 0,
    /** distance from (x, y), capped at maxD.  Also sets P.sAt (arc length of the nearest point) and P.side (> 0: left of travel). */
    dist(x, y) {
      const a = cells.get((Math.floor(x / cs) + 512) * 4096 + Math.floor(y / cs) + 512); if (!a) { P.sAt = -1; return maxD; }
      let best = maxD * maxD, bs = -1, bside = 0;
      for (let q = 0; q < a.length; q++) { const k = a[q], ax = px[k], ay = py[k], ex = px[k + 1] - ax, ey = py[k + 1] - ay; let t = ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey); t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = x - ax - ex * t, dy = y - ay - ey * t, d2 = dx * dx + dy * dy; if (d2 < best) { best = d2; bs = cum[k] + (cum[k + 1] - cum[k]) * t; bside = ex * dy - ey * dx; } }
      P.sAt = bs; P.side = bside; return Math.sqrt(best);
    },
  };
  return P;
}
const drive = polyline(SITE.drive, { step: 3, maxD: 95 }), path = polyline(SITE.path, { step: 3, maxD: 80 }), single = polyline(SITE.singletrack, { step: 3, maxD: 48 });
const track = polyline(SITE.twotrack, { step: 5, maxD: 66 }), road = polyline(SITE.road, { step: 8, maxD: 118 });
// driveway half-widths: left = the -x side when leaving the garage.  39 ft court at the apron narrowing to a 13 ft drive, flared mouth at the road.
const dLeft = s => 6.5 + 13 * (1 - sstep(16, 62, s)) + 5 * sstep(drive.L - 32, drive.L - 12, s);
const dRight = s => 6.5 + 13 * (1 - sstep(24, 76, s)) + 3.2 * Math.exp(-(((s - 24) / 15) ** 2)) + 5 * sstep(drive.L - 32, drive.L - 12, s);
/** distance outside the asphalt edge (negative on the asphalt); 999 beyond either end of the driveway. */
function driveOut(x, y) { const d = drive.dist(x, y), s = drive.sAt; if (s <= 0.02 || d >= drive.maxD) return 999; return d - (drive.side >= 0 ? dLeft(s) : dRight(s)); }

const ell = (x, y, cx, cy, a, b) => (1 - Math.hypot((x - cx) / a, (y - cy) / b)) * Math.min(a, b);
const rectD = (x, y, x0, y0, x1, y1) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1));
/** signed pseudo-distance (ft) to the lawn edge, positive on the lawn.  verge: include the mown road verge. */
function lawnD(x, y, verge = true) {
  let d = Math.max(ell(x, y, 5, 15, 85, 75), ell(x, y, 28, -36, 62, 46), ell(x, y, 56, -83, 18, 15), ell(x, y, -14, 100, 60, 54));
  const dd = driveOut(x, y); if (dd < 90) d = Math.max(d, lerp(31, 9, sstep(110, 240, drive.sAt)) - dd);
  if (verge) { const rd = road.dist(x, y); if (rd < 40) d = Math.max(d, 17 - rd); }
  return d + (vnoise(x / 34, y / 34, 21) - 0.5) * 11 + (vnoise(x / 9, y / 9, 22) - 0.5) * 3;
}
/** terrain height: flat grade near the buildings and in the corridors, seeded value-noise relief in the woods. */
function groundH(x, y) {
  let t = sstep(72, 185, rectD(x, y, -40, -5, 54, 46)); if (t <= 0) return GY;
  t = Math.min(t, sstep(24, 88, drive.dist(x, y)), sstep(14, 72, path.dist(x, y)), sstep(5, 42, single.dist(x, y)), sstep(12, 60, track.dist(x, y)), sstep(46, 112, road.dist(x, y)));
  if (t <= 0) return GY;
  return GY + t * ((vnoise(x / 210 + 3.1, y / 210 + 7.7, 11) - 0.5) * 7 + (vnoise(x / 80 + 1.3, y / 80 + 4.2, 12) - 0.5) * 2.6 + (vnoise(x / 27, y / 27, 13) - 0.5) * 0.5);
}
/** distance (ft) from the lines the camera walks (driveway, path, trail junction): only trees right beside them get full detail */
function walkDist(x, y) {
  const pd = path.dist(x, y); let d = Math.min(Math.max(0, driveOut(x, y)), pd < path.maxD - 1 ? pd : 1e4);
  if (Math.hypot(x + 20, y + 213) < 90) d = Math.min(d, single.dist(x, y) + 6);
  return d;
}
/** distance (ft) from the places the camera goes: the clearing, the driveway and the trail.  Chooses tree detail. */
function camDist(x, y) {
  let d = Math.max(0, -lawnD(x, y, false));
  const pd = path.dist(x, y); d = Math.min(d, Math.max(0, driveOut(x, y)), pd < path.maxD - 1 ? pd : 1e4);
  if (Math.hypot(x + 20, y + 213) < 90) d = Math.min(d, single.dist(x, y) + 10);
  return d;
}

// ---------------------------------------------------------------------------------------------------------------------
// textures
// ---------------------------------------------------------------------------------------------------------------------
function cnv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; }
const hsl = (h, s, l, a = 1) => `hsla(${h.toFixed(0)},${s.toFixed(0)}%,${l.toFixed(0)}%,${a})`;

/** Canvas -> RGBA texture with hand-built mip levels: transparent texels get the mean foliage colour (no dark fringes)
 *  and alpha is boosted per level so alpha-tested cards keep their coverage in the distance instead of dissolving. */
function atlasTexture(canvas, cellsPerSide = 2) {
  const w = canvas.width, h = canvas.height, src = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  let d = new Uint8Array(src.length); d.set(src);
  const cw = w / cellsPerSide, ch = h / cellsPerSide;
  for (let cj = 0; cj < cellsPerSide; cj++) for (let ci = 0; ci < cellsPerSide; ci++) {   // per-cell mean colour into empty texels
    let r = 0, g = 0, b = 0, n = 0;
    for (let j = cj * ch; j < (cj + 1) * ch; j += 2) for (let i = ci * cw; i < (ci + 1) * cw; i += 2) { const k = (j * w + i) * 4; if (d[k + 3] > 200) { r += d[k]; g += d[k + 1]; b += d[k + 2]; n++; } }
    if (!n) continue; r /= n; g /= n; b /= n;
    for (let j = cj * ch; j < (cj + 1) * ch; j++) for (let i = ci * cw; i < (ci + 1) * cw; i++) { const k = (j * w + i) * 4, a = d[k + 3] / 255; if (a < 0.999) { d[k] = d[k] * a + r * (1 - a); d[k + 1] = d[k + 1] * a + g * (1 - a); d[k + 2] = d[k + 2] * a + b * (1 - a); } }
  }
  const mips = [{ data: d, width: w, height: h }]; let cur = d, W = w, H = h, lv = 0;
  while (W > 1 || H > 1) {
    const nw = Math.max(1, W >> 1), nh = Math.max(1, H >> 1), nx = new Uint8Array(nw * nh * 4); lv++;
    for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) { const o = (j * nw + i) * 4;
      for (let c = 0; c < 4; c++) { const a = (j * 2 * W + i * 2) * 4 + c, b = a + (W > 1 ? 4 : 0), e = a + (H > 1 ? W * 4 : 0), f = e + (W > 1 ? 4 : 0); nx[o + c] = (cur[a] + cur[b] + cur[e] + cur[f] + 2) >> 2; } }
    const out = new Uint8Array(nx); for (let k = 3; k < out.length; k += 4) out[k] = Math.min(255, out[k] * (1 + 0.2 * lv));
    mips.push({ data: out, width: nw, height: nh }); cur = nx; W = nw; H = nh;
  }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); t.mipmaps = mips; t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 1; t.needsUpdate = true; return t;
}
/** atlas cell k (0..3, row-major from the canvas top-left) -> [u0, u1, vTop, vBottom] */
const cellUV = k => { const c = k % 2, r = k >> 1; return [c / 2 + 0.004, (c + 1) / 2 - 0.004, r / 2 + 0.004, (r + 1) / 2 - 0.004]; };

function leafPath(x, len, wid) { x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(wid, -len * 0.2, wid * 0.85, -len * 0.72, 0, -len); x.bezierCurveTo(-wid * 0.85, -len * 0.72, -wid, -len * 0.2, 0, 0); x.closePath(); }
function drawLeaf(x, px, py, ang, len, col, lobed) {
  x.save(); x.translate(px, py); x.rotate(ang); x.fillStyle = col;
  if (lobed) for (const [a, k] of [[-0.95, 0.66], [0.95, 0.66], [-0.45, 0.9], [0.45, 0.9], [0, 1]]) { x.save(); x.rotate(a); leafPath(x, len * k, len * 0.2); x.fill(); x.restore(); }
  else { leafPath(x, len, len * 0.3); x.fill(); }
  x.strokeStyle = 'rgba(214,232,150,0.28)'; x.lineWidth = Math.max(1, len * 0.035); x.beginPath(); x.moveTo(0, -len * 0.05); x.lineTo(0, -len * 0.9); x.stroke();
  x.restore();
}
/** P: { hue, sat, lobed } palette of one species. */
function leafColor(R, P, depth) { return hsl(P.hue + R.range(-12, 10), P.sat + R.range(-10, 8), lerp(13, 34, depth) + R.range(-4, 5)); }
function drawTwigs(x, R, ax, ay, pts, w) { x.strokeStyle = '#33271a'; x.lineCap = 'round'; for (const p of pts) { x.lineWidth = w * R.range(0.6, 1.2); x.beginPath(); x.moveTo(ax, ay); x.quadraticCurveTo((ax + p[0]) / 2 + R.range(-18, 18), (ay + p[1]) / 2 + R.range(-18, 18), p[0], p[1]); x.stroke(); } }
/** round-ish cluster of leaves centred in a cell */
function drawCluster(x, R, x0, y0, S, n, len, P) {
  const cx = x0 + S / 2, cy = y0 + S / 2, rad = S * 0.43, lobes = [R() * TAU, R() * TAU], L = [];
  for (let i = 0; i < n; i++) { const a = R() * TAU, shape = 0.74 + 0.16 * Math.sin(a * 3 + lobes[0]) + 0.1 * Math.sin(a * 5 + lobes[1]), r = rad * shape * Math.pow(R(), 0.55); L.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, a + Math.PI / 2 + R.range(-1.1, 1.1)]); }
  drawTwigs(x, R, cx, cy, L.filter((_, i) => i % Math.ceil(n / 9) === 0), S * 0.008);
  L.forEach((l, i) => drawLeaf(x, l[0], l[1], l[2], len * R.range(0.75, 1.2), leafColor(R, P, Math.pow(i / n, 0.8)), P.lobed));
}
/** spray growing from the bottom-centre of a cell (twig with leaves both sides) */
function drawSpray(x, R, x0, y0, S, n, len, P) {
  const ax = x0 + S / 2, ay = y0 + S * 0.97, tw = [], L = [];
  for (let b = 0; b < 7; b++) { const a = -Math.PI / 2 + (b - 3) * 0.3 + R.range(-0.1, 0.1), rl = S * R.range(0.55, 0.86) * (1 - 0.1 * Math.abs(b - 3)); tw.push([ax + Math.cos(a) * rl, ay + Math.sin(a) * rl]); }
  drawTwigs(x, R, ax, ay, tw, S * 0.011);
  for (let i = 0; i < n; i++) { const p = tw[i % tw.length], t = Math.pow(R(), 0.6) * 0.95 + 0.08, px = lerp(ax, p[0], t) + R.range(-1, 1) * S * 0.07, py = lerp(ay, p[1], t) + R.range(-1, 1) * S * 0.06; L.push([px, py, Math.atan2(py - ay, px - ax) + Math.PI / 2 + R.range(-1.2, 1.2)]); }
  L.forEach((l, i) => drawLeaf(x, l[0], l[1], l[2], len * R.range(0.75, 1.2), leafColor(R, P, Math.pow(i / n, 0.8)), P.lobed));
}
/** several small clusters with gaps between them: reads as fine foliage on the big cards of distant trees */
function drawClumps(x, R, x0, y0, S, nc, n, len, P) {
  const C = []; for (let i = 0; i < nc; i++) { const a = i / nc * TAU + R.range(-0.5, 0.5), r = i ? S * R.range(0.14, 0.27) : 0; C.push([x0 + S / 2 + Math.cos(a) * r, y0 + S / 2 + Math.sin(a) * r, S * R.range(0.13, 0.2)]); }
  drawTwigs(x, R, x0 + S / 2, y0 + S / 2, C, S * 0.007);
  for (let i = 0; i < n; i++) { const c = C[i % nc], a = R() * TAU, r = c[2] * Math.pow(R(), 0.6); drawLeaf(x, clamp(c[0] + Math.cos(a) * r, x0 + len, x0 + S - len), clamp(c[1] + Math.sin(a) * r, y0 + len, y0 + S - len), R() * TAU, len * R.range(0.75, 1.2), leafColor(R, P, Math.pow(i / n, 0.8)), P.lobed); }
}
function drawMass(x, R, x0, y0, S, n, len, P) {
  x.fillStyle = hsl(P.hue, P.sat * 0.9, 8); x.fillRect(x0, y0, S, S);
  x.save(); x.beginPath(); x.rect(x0, y0, S, S); x.clip();
  for (let i = 0; i < n; i++) drawLeaf(x, x0 + R() * S, y0 + R() * S, R() * TAU, len * R.range(0.75, 1.2), leafColor(R, P, Math.pow(i / n, 0.9)), P.lobed);
  x.restore();
}
function hardwoodAtlas(seed, P) {
  const S = 512, [c, x] = cnv(S * 2, S * 2), R = rng(seed);
  drawCluster(x, R, 0, 0, S, 150, S * 0.082, P);          // 0: open cluster (near cards)
  drawSpray(x, R, S, 0, S, 80, S * 0.11, P);             // 1: anchored spray (low branches, saplings)
  drawClumps(x, R, 0, S, S, 7, 1000, S * 0.036, P);         // 2: dense cluster (mid / far cards)
  drawMass(x, R, S, S, S, 1500, S * 0.042, P);             // 3: closed foliage mass (crown cores, far lumps)
  return atlasTexture(c);
}
function tuft(x, R, px, py, a, len, lw, hue, spread = 1.15) { for (let k = 0; k < (spread > 2 ? 16 : 11); k++) { const aa = a + R.range(-spread, spread), l = len * R.range(0.55, 1.1); x.strokeStyle = hsl(hue + R.range(-14, 12), R.range(30, 46), R.range(10, 27)); x.lineWidth = lw * R.range(0.7, 1.3); x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(aa) * l, py + Math.sin(aa) * l); x.stroke(); } }
function drawBough(x, R, x0, y0, S, dens) {
  const ax = x0 + S / 2, ay = y0 + S * 0.98, top = y0 + S * 0.07, Lm = ay - top, HU = 112; x.lineCap = 'round';
  x.strokeStyle = '#3a2d22'; x.lineWidth = S * 0.012; x.beginPath(); x.moveTo(ax, ay); x.lineTo(ax + R.range(-6, 6), top + Lm * 0.1); x.stroke();
  const nTw = Math.round(13 * dens), puff = (px, py) => { if (px > x0 + S * 0.06 && px < x0 + S * 0.94 && py > y0 + S * 0.06 && py < y0 + S * 0.96) tuft(x, R, px, py, 0, S * 0.05, S * 0.0046, HU, Math.PI); };
  for (let i = 0; i < nTw; i++) { const t = (i + 0.6) / nTw, by = ay - Lm * t, side = i % 2 ? 1 : -1, a = -Math.PI / 2 + side * lerp(1.1, 0.45, t) + R.range(-0.2, 0.2); if (dens < 1.2 && R() < 0.16) continue;
    const tl = S * 0.42 * Math.sin(Math.PI * Math.pow(t, 0.75) * 0.97 + 0.1) * R.range(0.5, 1.05) + S * 0.03, ex = ax + Math.cos(a) * tl, ey = by + Math.sin(a) * tl;
    x.strokeStyle = '#3a2d22'; x.lineWidth = S * 0.006; x.beginPath(); x.moveTo(ax, by); x.lineTo(ex, ey); x.stroke();
    const nT = Math.max(2, Math.round(tl / (S * 0.05) * dens));
    for (let k = 1; k <= nT; k++) { const u = 0.25 + 0.75 * k / nT, qx = lerp(ax, ex, u), qy = lerp(by, ey, u); puff(qx + R.range(-1, 1) * S * 0.012, qy + R.range(-1, 1) * S * 0.012);
      if (k % 2 === 0) { const fa = a + (R() < 0.5 ? 1 : -1) * R.range(0.5, 0.9), fl = S * R.range(0.05, 0.1); x.strokeStyle = '#3a2d22'; x.lineWidth = S * 0.004; x.beginPath(); x.moveTo(qx, qy); x.lineTo(qx + Math.cos(fa) * fl, qy + Math.sin(fa) * fl); x.stroke(); puff(qx + Math.cos(fa) * fl, qy + Math.sin(fa) * fl); } }
  }
  for (let k = 0; k < 7 * dens; k++) puff(ax + R.range(-8, 8), ay - Lm * (0.3 + 0.68 * R()));
}
function drawFrond(x, R, x0, y0, S) {
  const ax = x0 + S / 2, ay = y0 + S * 0.99, Lm = S * 0.95;
  x.strokeStyle = '#5c6a2a'; x.lineWidth = S * 0.011; x.beginPath(); x.moveTo(ax, ay); x.lineTo(ax, ay - Lm); x.stroke();
  const n = 15;
  for (let i = 0; i < n; i++) { const t = 0.16 + 0.84 * (i / n), by = ay - Lm * t, pl = S * 0.46 * Math.pow(1 - (t - 0.16) / 0.84, 0.8) + S * 0.02;
    for (const side of [-1, 1]) { const a = -Math.PI / 2 + side * lerp(1.25, 0.75, t); const m = Math.max(3, Math.round(pl / (S * 0.04)));
      for (let k = 0; k < m; k++) { const u = (k + 0.5) / m, qx = ax + Math.cos(a) * pl * u, qy = by + Math.sin(a) * pl * u, pin = S * 0.075 * (1 - u * 0.75) * (1 - t * 0.5) + 2;
        for (const s2 of [-1, 1]) drawLeaf(x, qx, qy, a + Math.PI / 2 + s2 * 1.15, pin, hsl(92 + R.range(-10, 10), R.range(40, 52), R.range(20, 32)), false); } } }
}
function coniferAtlas(seed) {
  const S = 512, [c, x] = cnv(S * 2, S * 2), R = rng(seed);
  drawBough(x, R, 0, 0, S, 1);                                                    // 0: bough fan
  drawBough(x, R, S, 0, S, 1.5);                                                  // 1: dense bough
  x.fillStyle = '#0e190c'; x.fillRect(0, S, S, S); x.save(); x.beginPath(); x.rect(0, S, S, S); x.clip();
  for (let i = 0; i < 900; i++) tuft(x, R, R() * S, S + R() * S, R() * TAU, S * 0.06, S * 0.006, 112); x.restore();   // 2: needle mass
  drawFrond(x, R, S, S, S);                                                       // 3: fern frond
  return atlasTexture(c);
}
/** tiling value noise, four independent channels (blend edges, macro colour variation) */
function noiseTexture() {
  const S = 256, d = new Uint8Array(S * S * 4);
  const tile = (x, y, per, s) => { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = (a, b) => hash(((a % per) + per) % per, ((b % per) + per) % per, s);
    const a = w(ix, iy), b = w(ix + 1, iy), c = w(ix, iy + 1), e = w(ix + 1, iy + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + e) * u * v; };
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) for (let c = 0; c < 4; c++) {
    const v = 0.6 * tile(i / 8, j / 8, 32, 60 + c) + 0.28 * tile(i / 4, j / 4, 64, 70 + c) + 0.12 * tile(i / 2, j / 2, 128, 80 + c); d[(j * S + i) * 4 + c] = clamp((v - 0.5) * 1.7 + 0.5, 0, 1) * 255; }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
// ground cover control map.  R lawn, G mown mossy path, B bare dirt / gravel, A canopy shade on the forest floor.
const SPL = { x0: -300, y0: -470, w: 540, h: 840, px: 0.75 };
function splatTexture() {
  const W = Math.round(SPL.w / SPL.px), H = Math.round(SPL.h / SPL.px), d = new Uint8Array(W * H * 4), [jx, jy] = SITE.junction;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = SPL.x0 + (i + 0.5) * SPL.px, y = SPL.y0 + (j + 0.5) * SPL.px, k = (j * W + i) * 4, n = vnoise(x / 5.5, y / 5.5, 51) - 0.5;
    const edge = Math.min(i, j, W - 1 - i, H - 1 - j) / 12, fade = edge < 1 ? edge : 1;
    const ld = lawnD(x, y), dd = driveOut(x, y), pd = path.dist(x, y), sd = single.dist(x, y), td = track.dist(x, y), rd = road.dist(x, y) - 10;
    const lawn = sstep(-2.5, 2.5, ld);
    let moss = 1 - sstep(2.3, 3.7, pd + n * 1.2); moss = Math.max(moss, (1 - sstep(1.0, 2.4, td + n)) * 0.85);
    let dirt = 1 - sstep(0.7, 1.6, sd + n * 0.5); if (dirt > 0.3) moss *= 1 - dirt; dirt = Math.max(dirt, 1 - sstep(0.8, 1.9, Math.abs(td - 2.3) + n * 0.6));
    if (dd > -1.5 && dd < 4) dirt = Math.max(dirt, (1 - sstep(0.1, 1.5, dd + n * 0.9)) * 0.55);
    if (rd > -1.5 && rd < 5) dirt = Math.max(dirt, (1 - sstep(0.3, 3, rd + n * 1.5)) * 0.9);
    if (ld > -7 && ld < 2.5) dirt = Math.max(dirt, sstep(0.66, 0.8, vnoise(x / 8, y / 8, 52)) * 0.75);                 // bare sandy patches along the lawn edge
    const sx = x - SITE.shed.x, sy = y - SITE.shed.y; dirt = Math.max(dirt, (1 - sstep(7.5, 10, Math.hypot(sx, sy) + n * 2)) * 0.6);
    let shade = sstep(-2, 24, -ld); shade *= 0.55 + 0.45 * sstep(2, 16, pd); shade *= sstep(0, 20, dd) * sstep(0, 14, rd);
    d[k] = lawn * 255 * fade; d[k + 1] = moss * 255 * fade; d[k + 2] = dirt * 255 * fade; d[k + 3] = lerp(1, shade, fade) * 255;
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t;
}
/** canopy seen from above (tiles): used for the forest sheet beyond the modelled trees */
function canopyTopTexture() {
  return canvasTex(512, 512, (x, w, h) => { const R = rng(91); x.fillStyle = '#16260f'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { const r = R.range(22, 52), px = R() * w, py = R() * h, hu = R.range(86, 118), l = R.range(17, 30);
      for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { const g = x.createRadialGradient(px + ox - r * 0.3, py + oy - r * 0.35, r * 0.1, px + ox, py + oy, r); g.addColorStop(0, hsl(hu, 46, l + 12)); g.addColorStop(0.6, hsl(hu, 48, l)); g.addColorStop(1, hsl(hu, 50, l * 0.45, 0.9)); x.fillStyle = g; x.beginPath(); x.arc(px + ox, py + oy, r, 0, TAU); x.fill(); } }
    for (let i = 0; i < 5000; i++) { x.fillStyle = hsl(R.range(80, 120), 45, R.range(14, 40), 0.35); const px = R() * w, py = R() * h; x.fillRect(px, py, R.range(2, 5), R.range(2, 5)); }
  }, { repeat: true });
}
/** distant tree-line wall (tiles horizontally, ragged alpha top) */
function treeLineTexture() {
  const t = canvasTex(1024, 256, (x, w, h) => { const R = rng(93); x.clearRect(0, 0, w, h);
    const g = x.createLinearGradient(0, 40, 0, h); g.addColorStop(0, '#2a4420'); g.addColorStop(0.45, '#1a2c16'); g.addColorStop(1, '#0b130a'); x.fillStyle = g; x.fillRect(0, 70, w, h - 70);
    for (let i = 0; i < 150; i++) { const r = R.range(18, 46), px = R() * w, py = R.range(46, 120), hu = R.range(88, 122), l = R.range(13, 24);
      for (const ox of [-w, 0, w]) { const gr = x.createRadialGradient(px + ox - r * 0.3, py - r * 0.4, r * 0.1, px + ox, py, r); gr.addColorStop(0, hsl(hu, 40, l + 9)); gr.addColorStop(1, hsl(hu, 42, l * 0.6)); x.fillStyle = gr; x.beginPath(); x.arc(px + ox, py, r, 0, TAU); x.fill(); } }
    for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(${R.int(28, 60)},${R.int(26, 50)},${R.int(22, 40)},0.55)`; x.fillRect(R() * w, R.range(110, 150), R.range(2, 5), h); }
    for (let i = 0; i < 400; i++) { x.fillStyle = hsl(R.range(90, 125), 40, R.range(8, 20), 0.5); const r = R.range(6, 22); x.beginPath(); x.arc(R() * w, R.range(120, h), r, 0, TAU); x.fill(); }
  }, { repeat: true });
  t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

// ---------------------------------------------------------------------------------------------------------------------
// materials
// ---------------------------------------------------------------------------------------------------------------------
function terrainMaterial() {
  const lawn = M('lawn'), forest = M('forestFloor'), dirt = M('trailDirt');
  const m = new THREE.MeshStandardMaterial({ map: lawn.map, normalMap: lawn.normalMap, roughness: 1, metalness: 0 }); m.name = 'terrain';
  const U = { tSplat: { value: splatTexture() }, tNoise: { value: noiseTexture() }, tForest: { value: forest.map }, tDirt: { value: dirt.map },
    uSpl: { value: new THREE.Vector4(SPL.x0, SPL.y0, 1 / SPL.w, 1 / SPL.h) }, uScF: { value: forest.map ? forest.map.repeat.x : 0.1 }, uScD: { value: dirt.map ? dirt.map.repeat.x : 0.16 },
    uTintL: { value: new THREE.Color(0x7cb34a) }, uTintF: { value: new THREE.Color(0x8e8a7a) }, uTintD: { value: new THREE.Color().setRGB(1.15, 1.03, 0.84) }, uTintM: { value: new THREE.Color(0x7fa245) } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWxz;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWxz = position.xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vWxz; uniform sampler2D tSplat, tNoise, tForest, tDirt; uniform vec4 uSpl; uniform float uScF, uScD; uniform vec3 uTintL, uTintF, uTintD, uTintM; float gWL;`)
      .replace('#include <map_fragment>', `
      vec4 sp = texture2D( tSplat, ( vWxz - uSpl.xy ) * uSpl.zw );
      vec4 nA = texture2D( tNoise, vWxz / 11.0 ), nB = texture2D( tNoise, vWxz / 390.0 ); float n1 = nA.r, n2 = texture2D( tNoise, vWxz / 61.0 ).g, n3 = nB.b, n4 = nB.a;
      float nb = ( n1 - 0.5 ) * 0.55 + ( n2 - 0.5 ) * 0.5;
      float wL = smoothstep( 0.4, 0.6, sp.r + nb ), wM = smoothstep( 0.4, 0.62, sp.g + nb * 0.7 ), wD = smoothstep( 0.45, 0.62, sp.b + nb * 0.6 );
      vec3 tl = texture2D( map, vMapUv ).rgb;
      vec3 cL = tl * uTintL * ( 0.84 + 0.3 * n3 ); cL = mix( cL, cL * vec3( 1.08, 1.02, 0.8 ), n4 * 0.4 );
      cL *= 1.0 + 0.06 * clamp( sin( dot( vWxz, vec2( 0.93, 0.37 ) ) * 0.66 ) * 3.0, -1.0, 1.0 );
      vec3 tf = texture2D( tForest, vWxz * uScF ).rgb; tf = mix( vec3( dot( tf, vec3( 0.3, 0.5, 0.2 ) ) ), tf, 0.55 );
      vec3 cF = mix( tf * uTintF, tl * vec3( 0.36, 0.52, 0.2 ), smoothstep( 0.4, 0.72, n2 + ( n1 - 0.5 ) * 0.5 ) * 0.6 ) * mix( 1.0, 0.6, sp.a ) * ( 0.78 + 0.44 * n3 );
      vec3 cM = tl * uTintM * ( 0.8 + 0.4 * n2 );
      vec3 td = texture2D( tDirt, vWxz * uScD ).rgb; vec3 cD = mix( vec3( dot( td, vec3( 0.3, 0.5, 0.2 ) ) ), td, 0.6 ) * uTintD * ( 0.85 + 0.3 * n2 );
      vec3 gc = mix( cF, cL, wL ); gc = mix( gc, cM, wM * ( 1.0 - 0.8 * wL ) ); gc = mix( gc, cD, wD );
      gWL = max( wL, wM ) * ( 1.0 - wD * 0.7 );
      diffuseColor.rgb *= gc;`)
      .replace('#include <normal_fragment_maps>', `
      vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
      mapN.xy *= normalScale * mix( 1.6, 1.0, gWL ); normal = normalize( tbn * mapN );`);
  };
  m.customProgramCacheKey = () => 'sf-terrain';
  return m;
}
/** Alpha-tested foliage: vertex normals are bent outward from the crown (set in the geometry) and are NOT flipped for back
 *  faces, so a crown shades like a soft volume; a little light is let through on the side facing away from the sun. */
// Fill light inside the woods (light scattered and transmitted by the canopy), added on top of the engine's sky light probe:
// a two-colour hemisphere irradiance, scaled per material (leaves take most of it, bark a little).
const AMBIENT = { sky: new THREE.Vector3(1.6, 2.2, 2.75), ground: new THREE.Vector3(0.52, 0.68, 0.32) };
const AMB_GLSL = 'irradiance += uFill * mix( uAmbG, uAmbS, 0.5 + 0.5 * inverseTransformDirection( normal, viewMatrix ).y );\n#include <lights_fragment_maps>';
/** trunks: Lambert + a little of the same fill; near trunks keep real shadows, far ones (beyond any shadow frustum) skip the lookup */
function barkMaterial(src, color, far) {
  if (/[?&]landpbr/.test(location.search)) return M.tint(src, color);
  const b = M(src), m = new THREE.MeshLambertMaterial({ map: b.map, color }); m.name = src + (far ? 'Far' : 'Near');
  m.onBeforeCompile = sh => { sh.uniforms.uAmbS = { value: AMBIENT.sky }; sh.uniforms.uAmbG = { value: AMBIENT.ground }; sh.uniforms.uFill = { value: far ? 0.3 : 0.22 };
    sh.fragmentShader = (far ? '#undef USE_SHADOWMAP\n' : '') + sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uAmbS, uAmbG; uniform float uFill;').replace('#include <lights_fragment_maps>', AMB_GLSL); };
  m.customProgramCacheKey = () => 'sf-bark' + (far ? '-far' : ''); return m;
}
function foliageMaterial(tex, sunDir, o = {}) {
  // Lambert + a two-colour hemisphere ambient: on software GL this is much cheaper per fragment than the PBR + IBL path, and
  // foliage is drawn in many overlapping layers.  o.far: no shadow-map lookups (trees beyond any shadow frustum; their shade is
  // baked into vertex / instance colours).  ?landpbr switches back to MeshStandardMaterial lit by the engine's probes (slow).
  const pbr = /[?&]landpbr/.test(location.search), base = { map: tex, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true };
  const m = pbr ? new THREE.MeshStandardMaterial(Object.assign(base, { roughness: 0.9, metalness: 0 })) : new THREE.MeshLambertMaterial(base); m.name = 'foliage';
  if (o.a2c !== false) m.alphaToCoverage = true;
  const U = { uSunW: { value: sunDir }, uTrans: { value: new THREE.Color().setRGB(0.46, 0.6, 0.17).multiplyScalar(o.trans ?? 1) }, uAmbS: { value: AMBIENT.sky }, uAmbG: { value: AMBIENT.ground }, uFill: { value: o.fill ?? 0.72 } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunW, uTrans, uAmbS, uAmbG; uniform float uFill;')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uTrans * max( dot( - normal, normalize( ( viewMatrix * vec4( uSunW, 0.0 ) ).xyz ) ), 0.0 );');
    if (o.far && !pbr) sh.fragmentShader = '#undef USE_SHADOWMAP\n' + sh.fragmentShader;
    sh.fragmentShader = pbr ? sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= 0.12; reflectedLight.indirectSpecular *= 0.25;')
      : sh.fragmentShader.replace('#include <lights_fragment_maps>', AMB_GLSL);
  };
  m.customProgramCacheKey = () => (pbr ? 'sf-foliage-pbr' : 'sf-foliage') + (o.far ? '-far' : '');
  return m;
}

// ---------------------------------------------------------------------------------------------------------------------
// geometry helpers
// ---------------------------------------------------------------------------------------------------------------------
class GB {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  get count() { return this.p.length / 3; }
  vert(p, n, u, v, c) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(u, v); if (c) this.c.push(c[0], c[1], c[2]); else this.c.push(1, 1, 1); return this.p.length / 3 - 1; }
  build(color) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    if (color) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
const randUnit = R => { const z = R.range(-1, 1), a = R() * TAU, s = Math.sqrt(1 - z * z); return V(Math.cos(a) * s, z, Math.sin(a) * s); };
const perp = (n, R) => { let u = randUnit(R).cross(n); if (u.lengthSq() < 1e-4) u = V(1, 0, 0).cross(n); return u.normalize(); };
/** tapered tube through pts (Vector3[]) with radii[]; bark UVs in feet. o.lobes(i, angle) adds a relative radius term (root flare). */
function addTube(gb, pts, radii, radial, o = {}) {
  const n = pts.length, base = gb.count, C = Math.max(3, Math.round(TAU * radii[Math.min(1, n - 1)] / 3) * 3);
  let N = null, vAcc = 0; const T = V(), B = V();
  for (let i = 0; i < n; i++) {
    T.copy(pts[Math.min(i + 1, n - 1)]).sub(pts[Math.max(i - 1, 0)]).normalize();
    if (!N) { N = Math.abs(T.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0); }
    N.addScaledVector(T, -N.dot(T)).normalize(); B.crossVectors(T, N);
    if (i) vAcc += pts[i].distanceTo(pts[i - 1]);
    for (let j = 0; j <= radial; j++) { const a = j / radial * TAU, dir = N.clone().multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a)), r = radii[i] * (1 + (o.lobes ? o.lobes(i, a) : 0));
      gb.vert(pts[i].clone().addScaledVector(dir, r), dir, j / radial * C, vAcc); }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < radial; j++) { const a = base + i * (radial + 1) + j, b = a + 1, c = a + radial + 1, d = c + 1; gb.i.push(a, b, c, b, d, c); }
  if (o.cap) { const tip = gb.vert(pts[n - 1].clone().addScaledVector(T, radii[n - 1] * 0.6), T, 0, vAcc + 0.3), r0 = base + (n - 1) * (radial + 1); for (let j = 0; j < radial; j++) gb.i.push(r0 + j, r0 + j + 1, tip); }
}
/** leaf card: centre c, half-extent vectors U (width) and Vv (toward the top of the atlas cell), bent normals from nf(p). */
function addCard(gb, c, U, Vv, cell, nf, col) {
  const [u0, u1, vt, vb] = cellUV(cell), b = gb.count;
  const P = [c.clone().sub(U).sub(Vv), c.clone().add(U).sub(Vv), c.clone().add(U).add(Vv), c.clone().sub(U).add(Vv)], uv = [[u0, vb], [u1, vb], [u1, vt], [u0, vt]];
  for (let k = 0; k < 4; k++) gb.vert(P[k], nf(P[k]), uv[k][0], uv[k][1], col);
  gb.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
}
// ---------------------------------------------------------------------------------------------------------------------
// trees.  Each generator returns { wood, leaf, tris } for one level of detail (0 full, 1 reduced, 2 far lump).
// ---------------------------------------------------------------------------------------------------------------------
function hardwoodTree(P, lod) {
  const R = rng(P.seed), { H, cb, cw, r: r0 } = P, Htr = cb + (H - cb) * 0.7;
  const lean = [R.range(-1, 1) * 0.022 * H, R.range(-1, 1) * 0.022 * H], ph = [R() * TAU, R() * TAU, R() * TAU], am = [R.range(0.25, 0.75), R.range(0.25, 0.75)];
  const ax = y => { const t = y / H; return V(lean[0] * t + am[0] * (Math.sin(t * 4.4 + ph[0]) - Math.sin(ph[0])), y, lean[1] * t + am[1] * (Math.sin(t * 3.6 + ph[1]) - Math.sin(ph[1]))); };
  const rad = y => r0 * (1 - 0.78 * Math.pow(clamp(y / Htr, 0, 1), 1.2)) * (1 + 0.7 * Math.exp(-Math.max(y, 0) / 0.8));
  const blobs = [{ c: ax(Htr).add(V(0, cw * 0.08, 0)), r: cw * R.range(0.23, 0.27), top: true }];
  for (let i = 1; i < (P.blobs || 7); i++) { const a = i * 2.39996 + R.range(-0.4, 0.4), yy = cb + (H - cb) * R.range(0.16, 0.6), rr = cw * R.range(0.2, 0.36), b = ax(yy);
    blobs.push({ c: V(b.x + Math.cos(a) * rr, yy, b.z + Math.sin(a) * rr), r: cw * R.range(0.19, 0.27), y0: clamp(yy - R.range(5, 10), cb - 5, Htr - 3) }); }
  const C = ax(cb + (H - cb) * 0.52), CR = V(cw * 0.58, (H - cb) * 0.6, cw * 0.58), hub = { c: C, r: cw * 0.3 };
  const L = rng(P.seed * 7 + lod + 1), wood = new GB(), leaf = new GB();
  // trunk + limbs
  const ys = (lod === 0 ? [-0.8, 0, 0.45, 1.1, 2.2, 4.5, 9, 15, 21] : lod === 1 ? [-0.8, 0.6, 3, 12] : [-0.8, 1.5]).filter(y => y < cb - 2).concat(lod === 2 ? [cb * 0.62, cb + (Htr - cb) * 0.4] : lod === 1 ? [cb, (cb + Htr) / 2, Htr] : [cb, cb + (Htr - cb) * 0.35, cb + (Htr - cb) * 0.7, Htr]);
  addTube(wood, ys.map(ax), ys.map(rad), [9, 6, 4][lod], { cap: lod < 2, lobes: lod === 0 ? (i, a) => (0.24 * Math.sin(a * 3 + ph[2]) + 0.12 * Math.sin(a * 5 + ph[0])) * Math.exp(-Math.max(ys[i], 0) / 0.55) : null });
  if (lod < 2) blobs.forEach((b, bi) => { if (b.top || (lod === 1 && bi > 3)) return;
    const s = ax(b.y0), mid = s.clone().lerp(b.c, 0.55).add(V(0, 1.4, 0)), cv = new THREE.CatmullRomCurve3([s, mid, b.c]), m = lod === 0 ? 4 : 2, pts = cv.getPoints(m), r1 = Math.min(rad(b.y0) * 0.62, r0 * 0.42);
    addTube(wood, pts, pts.map((_, i) => lerp(r1, 0.07, Math.pow(i / m, 0.8))), lod === 0 ? 5 : 4, { cap: true });
    if (lod === 0) for (let k = 0; k < 1; k++) { const from = cv.getPoint(0.62), to = b.c.clone().addScaledVector(randUnit(L), b.r * 0.8); addTube(wood, [from, from.clone().lerp(to, 0.5).add(V(0, 0.5, 0)), to], [0.075, 0.05, 0.02], 3); } });
  // foliage
  const shade = p => lerp(0.4, 1, sstep(0.3, 0.95, p.clone().sub(C).divide(CR).length())) * lerp(0.7, 1, clamp((p.y - cb) / (H - cb), 0, 1));
  const nf = b => p => p.clone().sub(b.c).normalize().multiplyScalar(0.5).add(p.clone().sub(C).divide(CR).normalize().multiplyScalar(0.5)).add(V(0, 0.18, 0)).normalize();
  const tintOf = (sh) => [sh * L.range(0.9, 1.07) * P.tint[0], sh * P.tint[1], sh * L.range(0.84, 1.05) * P.tint[2]];
  // three crossed cards through a blob: closes the crown from every side (and from above) for very few triangles
  const cross = (b, hs, kinds = [0, 1, 2]) => { const a = L() * TAU, sh = shade(b.c) * 0.95;
    for (const k of kinds) { let U, Vv;
      if (k < 2) { const g = a + k * Math.PI / 2 + L.range(-0.25, 0.25); U = V(Math.cos(g), L.range(-0.2, 0.2), Math.sin(g)).normalize().multiplyScalar(hs); Vv = V(L.range(-0.2, 0.2), 1, L.range(-0.2, 0.2)).normalize().multiplyScalar(hs * 0.92); }
      else { U = V(Math.cos(a), L.range(-0.22, 0.22), Math.sin(a)).normalize().multiplyScalar(hs); Vv = V(-Math.sin(a), L.range(-0.22, 0.22), Math.cos(a)).normalize().multiplyScalar(hs); }
      addCard(leaf, b.c.clone().add(V(0, k === 2 ? b.r * 0.3 : 0, 0)), U, Vv, 2, nf(b), tintOf(sh * L.range(0.85, 1.06))); } };
  if (lod === 2) {
    for (const b of blobs) cross(b, b.r * 1.25, [0, 2]);
  } else {
    for (const b of blobs) {
      cross(b, b.r * (lod === 0 ? 0.95 : 1.12));
      const n = lod === 0 ? Math.round((P.cards || 34) * Math.pow(b.r / (0.23 * cw), 2)) : 8;
      for (let k = 0; k < n; k++) {
        const d = randUnit(L); if (d.y < -0.25 && L() < 0.55) d.y = -d.y; if (lod === 1) { d.add(b.c.clone().sub(C).normalize().multiplyScalar(0.7)).normalize(); }
        const pos = b.c.clone().addScaledVector(d, b.r * (lod === 0 ? L.range(0.55, 1.03) : L.range(0.72, 1.04))), hs = lod === 0 ? L.range(2.1, 3.1) : b.r * L.range(0.58, 0.8);
        const nr = d.clone().multiplyScalar(0.55).add(randUnit(L).multiplyScalar(0.8)).add(V(0, 0.25, 0)).normalize(), U = perp(nr, L);
        addCard(leaf, pos, U.clone().multiplyScalar(hs), nr.clone().cross(U).multiplyScalar(hs), lod === 0 ? (L() < 0.8 ? 0 : 2) : 2, nf(b), tintOf(shade(pos) * L.range(0.88, 1.1)));
      }
    }
    if (lod === 0) cross(hub, hub.r * 1.1);
    if (lod === 0) for (let k = 0; k < (P.low ?? 4); k++) {     // low drooping branches with leaf sprays under the crown
      const y0 = cb * L.range(0.5, 0.97), a = L() * TAU, len = L.range(5, 10), s = ax(y0), dir = V(Math.cos(a), L.range(-0.18, 0.12), Math.sin(a)).normalize(), e = s.clone().addScaledVector(dir, len).add(V(0, -len * 0.12, 0));
      addTube(wood, [s, s.clone().lerp(e, 0.5).add(V(0, len * 0.06, 0)), e], [0.085, 0.05, 0.02], 3);
      const side = V(-dir.z, 0, dir.x);
      for (let j = 0; j < 4; j++) { const t = 0.4 + 0.2 * j, base = s.clone().lerp(e, t), out = dir.clone().multiplyScalar(0.75).addScaledVector(side, (j % 2 ? 1 : -1) * L.range(0.3, 0.9)).add(V(0, L.range(-0.25, 0.2), 0)).normalize(), hs = L.range(1.5, 2.2), U = V(-out.z, L.range(-0.3, 0.3), out.x).normalize();
        addCard(leaf, base.clone().addScaledVector(out, hs * 0.9), U.multiplyScalar(hs), out.clone().multiplyScalar(hs), 1, () => V(out.x * 0.3, 0.9, out.z * 0.3).normalize(), tintOf(L.range(0.62, 0.85))); }
    }
  }
  return { wood: wood.build(false), leaf: leaf.build(true), tris: (wood.i.length + leaf.i.length) / 3, trunk: y => { const c = ax(y); return [c.x, c.z, rad(y)]; } };
}
function pineTree(P, lod) {
  const R = rng(P.seed), { H, cb, cw, r: r0 } = P, ph = [R() * TAU, R() * TAU], lean = [R.range(-1, 1) * 0.012 * H, R.range(-1, 1) * 0.012 * H];
  const ax = y => { const t = y / H; return V(lean[0] * t + 0.3 * (Math.sin(t * 3.7 + ph[0]) - Math.sin(ph[0])), y, lean[1] * t + 0.3 * (Math.sin(t * 3.1 + ph[1]) - Math.sin(ph[1]))); };
  const rad = y => r0 * (1 - 0.93 * Math.pow(clamp(y / H, 0, 1), 1.1)) * (1 + 0.5 * Math.exp(-Math.max(y, 0) / 0.8));
  const L = rng(P.seed * 7 + lod + 1), wood = new GB(), leaf = new GB(), top = H - 1.2;
  const ys = (lod === 0 ? [-0.8, 0, 0.5, 1.5, 4, 10, 18] : lod === 1 ? [-0.8, 0.8, 6] : [-0.8, 2]).filter(y => y < cb - 1.5).concat(lod === 0 ? [cb, cb + (top - cb) * 0.33, cb + (top - cb) * 0.66, top] : lod === 1 ? [cb, (cb + top) / 2, top] : [cb + (top - cb) * 0.4]);
  addTube(wood, ys.map(ax), ys.map(rad), [9, 6, 4][lod], { cap: lod < 2 });
  const tint = sh => [sh * L.range(0.9, 1.08), sh, sh * L.range(0.82, 1.0)];
  {
    if (lod === 2) { const b = leaf.count, seg = 6, [u0, u1, vt, vb] = cellUV(2), c0 = ax(cb + (H - cb) * 0.12), c1 = ax(H - 2);      // dark core
      leaf.vert(c1, V(0, 1, 0), (u0 + u1) / 2, vt + 0.03, tint(0.5));
      for (let j = 0; j <= seg; j++) { const a = j / seg * TAU, d = V(Math.cos(a), 0, Math.sin(a)); leaf.vert(c0.clone().addScaledVector(d, cw * 0.2), d.clone().add(V(0, 0.4, 0)).normalize(), lerp(u0, u1, j / seg), vb - 0.03, tint(0.3)); }
      for (let j = 0; j < seg; j++) leaf.i.push(b, b + 2 + j, b + 1 + j); }
    const sp = P.spacing ? P.spacing[Math.min(lod, 1)] * (lod === 2 ? 2 : 1) : [2.9, 5.0, 8.0][lod], nbw = P.boughs ? P.boughs[Math.min(lod, 1)] : [5, 4, 3][lod];
    for (let y = cb + L.range(0, 1.5); y < H - 1.5; y += sp * L.range(0.85, 1.2)) {
      const t = (y - cb) / (H - cb), a0 = L() * TAU, c = ax(y), rt = rad(y);
      for (let k = 0; k < nbw; k++) {
        const a = a0 + k * TAU / nbw + L.range(-0.35, 0.35), el = lerp(-0.14, 0.5, t) + L.range(-0.2, 0.2), len = (cw / 2) * (1 - 0.82 * Math.pow(t, 1.5)) * L.range(0.7, 1.15) + 0.8;
        const dir = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), side = V(-Math.sin(a), 0, Math.cos(a)), up = side.clone().cross(dir).normalize(); if (up.y < 0) up.negate();
        const out = V(Math.cos(a), 0, Math.sin(a)), sh = lerp(0.56, 1, t) * L.range(0.85, 1.1), nf = () => out.clone().multiplyScalar(0.55).add(V(0, 0.8, 0)).normalize(), base = c.clone().addScaledVector(dir, rt * 0.5);
        if (lod === 0 && len > 4 && k % 2 === 0) addTube(wood, [c, c.clone().addScaledVector(dir, len * 0.3).add(V(0, 0.2, 0)), c.clone().addScaledVector(dir, len * 0.62)], [0.11, 0.07, 0.025], 3);
        addCard(leaf, base.clone().addScaledVector(dir, len * 0.5), side.clone().multiplyScalar(len * [0.36, 0.46, 0.6][lod]), dir.clone().multiplyScalar(len * 0.5), lod === 0 ? 0 : 1, nf, tint(sh));
        if (lod < 2) addCard(leaf, base.clone().addScaledVector(dir, len * 0.5).addScaledVector(up, -len * 0.07), up.clone().multiplyScalar(len * 0.22), dir.clone().multiplyScalar(len * 0.5), 1, nf, tint(sh * 0.86));
      }
    }
    for (let k = 0; k < 2; k++) { const a = k * 1.6 + L(), u = V(Math.cos(a), 0, Math.sin(a)); addCard(leaf, ax(H - 1.5).add(V(0, 1.3, 0)), u.multiplyScalar(1.6), V(0, 2.6, 0), 1, () => V(0, 1, 0), tint(1)); }
    if (lod === 0) for (let k = 0; k < (P.stubs ?? 7); k++) { const y = lerp(9, cb, L()), a = L() * TAU, c = ax(y), d = V(Math.cos(a), L.range(-0.25, 0.1), Math.sin(a)), len = L.range(1.5, 5); addTube(wood, [c, c.clone().addScaledVector(d, len * 0.5), c.clone().addScaledVector(d, len).add(V(0, -len * 0.1, 0))], [0.07, 0.045, 0.015], 3); }
  }
  return { wood: wood.build(false), leaf: leaf.build(true), tris: (wood.i.length + leaf.i.length) / 3, trunk: y => { const c = ax(y); return [c.x, c.z, rad(y)]; } };
}
// understory -------------------------------------------------------------------------------------------------------------
function fernClump(seed) {
  const R = rng(seed), gb = new GB(), [u0, u1, vt, vb] = cellUV(3), n = 6;
  for (let k = 0; k < n; k++) { const a = k / n * TAU + R.range(-0.3, 0.3), d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), len = R.range(2.0, 2.9), w = len * 0.3, b = gb.count, c = R.range(0.8, 1.05);
    const P = [d.clone().multiplyScalar(0.15), d.clone().multiplyScalar(len * 0.42).add(V(0, len * 0.62, 0)), d.clone().multiplyScalar(len).add(V(0, len * R.range(0.42, 0.62), 0))];
    P.forEach((p, i) => { const nn = V(d.x * (i ? 0.5 : -0.4), 0.85, d.z * (i ? 0.5 : -0.4)).normalize(), ww = w * (i === 2 ? 0.75 : 1), v = lerp(vb, vt, i / 2), col = [c * (0.6 + 0.12 * i), c * (0.62 + 0.12 * i), c * 0.55];
      gb.vert(p.clone().addScaledVector(s, -ww), nn, u0, v, col); gb.vert(p.clone().addScaledVector(s, ww), nn, u1, v, col); });
    gb.i.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4, b + 3, b + 5, b + 4); }
  return { leaf: gb.build(true), tris: gb.i.length / 3 };
}
function sapling(seed, hgt) {
  const R = rng(seed), wood = new GB(), leaf = new GB(), lean = V(R.range(-0.8, 0.8), hgt, R.range(-0.8, 0.8));
  addTube(wood, [V(0, -0.4, 0), lean.clone().multiplyScalar(0.5).add(V(R.range(-0.3, 0.3), 0, R.range(-0.3, 0.3))), lean], [0.09, 0.06, 0.02], 4);
  const n = Math.round(hgt * 1.15);
  for (let k = 0; k < n; k++) { const t = 0.3 + 0.7 * (k + 0.5) / n, a = k * 2.4 + R.range(-0.4, 0.4), base = lean.clone().multiplyScalar(t), out = V(Math.cos(a), R.range(0.05, 0.5), Math.sin(a)).normalize(), hs = R.range(1.2, 1.9) * (1.1 - 0.35 * t), U = V(-out.z, R.range(-0.45, 0.45), out.x).normalize(), sh = R.range(0.7, 1) * lerp(0.75, 1, t);
    addCard(leaf, base.clone().addScaledVector(out, hs * 0.92), U.multiplyScalar(hs), out.clone().multiplyScalar(hs), 1, () => V(out.x * 0.35, 0.9, out.z * 0.35).normalize(), [sh * R.range(0.92, 1.06), sh, sh * R.range(0.85, 1)]); }
  return { wood: wood.build(false), leaf: leaf.build(true), tris: (wood.i.length + leaf.i.length) / 3 };
}
/** crossed cards of dense foliage: cheap brush that closes sight lines deep in the woods */
function thicket(seed) {
  const R = rng(seed), gb = new GB();
  for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3 + R.range(-0.2, 0.2), u = V(Math.cos(a), 0, Math.sin(a)), w = R.range(5, 7), h = R.range(5.5, 7.5), sh = R.range(0.3, 0.42);
    addCard(gb, V(R.range(-1, 1), h - 0.8, R.range(-1, 1)), u.clone().multiplyScalar(w), V(0, h, 0), 2, p => V(u.z * 0.3, 0.8, -u.x * 0.3).normalize(), [sh, sh, sh * 0.92]); }
  return { leaf: gb.build(true), tris: gb.i.length / 3 };
}

// ---------------------------------------------------------------------------------------------------------------------
// terrain, driveway, backdrop
// ---------------------------------------------------------------------------------------------------------------------
function axisLines(lo, hi, f0, f1, fine, coarse, exact) {
  const a = []; for (let v = f0; v <= f1 + 1e-6; v += fine) if (!exact.some(e => Math.abs(e - v) < fine * 0.34)) a.push(v);
  for (let v = f0 - coarse; v > lo - coarse * 0.5; v -= coarse) a.push(v); for (let v = f1 + coarse; v < hi + coarse * 0.5; v += coarse) a.push(v);
  return a.concat(exact).sort((p, q) => p - q);
}
function terrainMesh(mat) {
  const xs = axisLines(-725, 725, -240, 168, 6, 25, [-40.2, 0.7, 54.2, 58.6]), ys = axisLines(-725, 725, -468, 366, 6, 25, [-5.1, 4.6, 10.9, 15, 23, 25.4, 32.1, 34.1, 46.3]);
  const nx = xs.length, ny = ys.length, pos = new Float32Array(nx * ny * 3), nor = new Float32Array(nx * ny * 3), uv = new Float32Array(nx * ny * 2), idx = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, x = xs[i], y = ys[j], e = 1.5;
    pos[k * 3] = x; pos[k * 3 + 1] = groundH(x, y); pos[k * 3 + 2] = y; uv[k * 2] = x; uv[k * 2 + 1] = y;
    const n = V(groundH(x - e, y) - groundH(x + e, y), 2 * e, groundH(x, y - e) - groundH(x, y + e)).normalize(); nor[k * 3] = n.x; nor[k * 3 + 1] = n.y; nor[k * 3 + 2] = n.z; }
  const hole = (x, y) => (x > -40.2 && x < 54.2 && y > -5.1 && y < 34.1) || (x > -40.2 && x < 0.7 && y > 34 && y < 46.3) || (x > 54.2 && x < 58.6 && ((y > 4.6 && y < 10.9) || (y > 15 && y < 23) || (y > 25.4 && y < 32.1)));
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const cx = (xs[i] + xs[i + 1]) / 2, cy = (ys[j] + ys[j + 1]) / 2; if (hole(cx, cy) || Math.hypot(cx, cy) > 722) continue;
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = false; m.name = 'terrain'; m.userData.tris = idx.length / 3; return m;
}
/** paved ribbon along a poly-line; hl/hr(s) half-widths, lift(s) height above grade, slightly crowned, with edge skirts. */
function ribbon(pl, hl, hr, lift, mat, o = {}) {
  const gb = new GB(), cols = [-1.08, -1, -0.5, 0, 0.5, 1, 1.08], nc = cols.length;
  for (let i = 0; i <= pl.n; i++) { const x = pl.px[i], y = pl.py[i], a = Math.max(i - 1, 0), b = Math.min(i + 1, pl.n), tx = pl.px[b] - pl.px[a], ty = pl.py[b] - pl.py[a], tl = Math.hypot(tx, ty), nxl = -ty / tl, nyl = tx / tl, s = pl.cum[i];
    for (const c of cols) { const w = c > 0 ? hl(s) : hr(s), edge = Math.abs(c) > 1, off = edge ? Math.sign(c) * (w + 0.7) : c * w, vx = x + nxl * off, vy = y + nyl * off;
      gb.vert(V(vx, edge ? groundH(vx, vy) - 0.08 : groundH(vx, vy) + lift(s) + (o.crown ?? 0.1) * (1 - c * c), vy), V(0, 1, 0), vx, vy); } }
  for (let i = 0; i < pl.n; i++) for (let j = 0; j < nc - 1; j++) { const a = i * nc + j, b = a + 1, c = a + nc, d = c + 1; gb.i.push(a, b, c, b, d, c); }
  const g = gb.build(false); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = false; return m;
}
function backdrop(sunDir) {
  const grp = new THREE.Group(); grp.name = 'backdrop';
  { // tree-line wall just beyond the last modelled trees
    const gb = new GB(), N = 120, r = FR + 14; for (let i = 0; i <= N; i++) { const a = i / N * TAU, c = Math.cos(a), s = Math.sin(a), nn = V(-c * 0.45, 0.9, -s * 0.45).normalize(); gb.vert(V(FC[0] + c * r, -12, FC[1] + s * r), nn, i / N * 12, 0); gb.vert(V(FC[0] + c * r, 66, FC[1] + s * r), nn, i / N * 12, 1); }
    for (let i = 0; i < N; i++) { const a = i * 2; gb.i.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const m = new THREE.Mesh(gb.build(false), new THREE.MeshStandardMaterial({ map: treeLineTexture(), alphaTest: 0.5, roughness: 1, color: 0xb8c4c0 })); m.material.name = 'treeline'; grp.add(m);
  }
  { // canopy sheet out to the horizon, rising into hazy hills so no bare horizon shows from the air
    const gb = new GB(), N = 96, rings = [[FR - 6, 43], [FR + 50, 50], [760, 53], [1200, 58], [1700, 80], [2300, 150], [2900, 260]], R = rng(95);
    rings.forEach(([r, y], j) => { for (let i = 0; i <= N; i++) { const a = i / N * TAU, haze = clamp(sstep(560, 2700, r) * 0.8 + (j ? R.range(-0.04, 0.04) : 0), 0, 1); gb.vert(V(FC[0] + Math.cos(a) * r, y + (j > 1 ? R.range(-4, 4) * (i % N ? 1 : 0) : 0), FC[1] + Math.sin(a) * r), V(0, 1, 0), Math.cos(a) * r / 150, Math.sin(a) * r / 150, [haze, haze, haze]); } });
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; gb.i.push(a, b, c, b, d, c); }
    const mat = new THREE.MeshStandardMaterial({ map: canopyTopTexture(), roughness: 1, vertexColors: true }); mat.name = 'canopySheet';
    mat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = mix( diffuseColor.rgb * 0.8, vec3( 0.30, 0.40, 0.46 ), vColor.r );'); }; mat.customProgramCacheKey = () => 'sf-canopy';
    grp.add(new THREE.Mesh(gb.build(true), mat));
  }
  grp.traverse(o => { o.castShadow = false; o.receiveShadow = false; o.userData.noPrepass = true; }); grp.userData.noAO = true;
  return grp;
}

// ---------------------------------------------------------------------------------------------------------------------
// built things: trailhead sign, marker post, shed, logs
// ---------------------------------------------------------------------------------------------------------------------
function routed(x, draw) { x.save(); x.translate(-2.5, -3.5); x.fillStyle = x.strokeStyle = 'rgba(28,14,5,0.9)'; draw(); x.restore(); x.save(); x.translate(1.5, 2); x.fillStyle = x.strokeStyle = 'rgba(255,246,200,0.55)'; draw(); x.restore(); x.fillStyle = x.strokeStyle = '#efd685'; draw(); }
function woodGrain(x, w, h, R, base) { x.fillStyle = base; x.fillRect(0, 0, w, h); for (let i = 0; i < 1100; i++) { x.globalAlpha = 0.04 + R() * 0.1; x.fillStyle = R() > 0.5 ? '#2a180b' : '#8d6238'; x.fillRect(R() * w - 120, R() * h, 60 + R() * 520, 1 + R() * 2.6); } x.globalAlpha = 1; }
function trailSign() {
  const g = new THREE.Group(), post = M.tint('cedar', 0x6a4a30, { rough: 0.9 }), board = M.paint(0x4f321c, { rough: 0.85 }), W = 4, Hh = 2.5, top = 6, gy = 0;
  for (const sx of [-1, 1]) { g.add(box(0.3, top + 0.4, 0.3, post, { at: [sx * 1.55, gy + (top + 0.4) / 2 - 0.2, -0.24], r: 0.012, grain: 'y' }));
    g.add(cyl(0.2, 0.16, post, { rTop: 0.02, seg: 4, at: [sx * 1.55, gy + top + 0.2, -0.24], rot: [0, Math.PI / 4, 0] }));
    for (const dy of [0.45, Hh - 0.45]) g.add(cyl(0.04, 0.03, M('zinc'), { axis: 'z', seg: 10, at: [sx * 1.55, gy + top - dy, 0.105] })); }
  g.add(box(W, Hh, 0.17, board, { at: [0, gy + top - Hh / 2, 0], r: 0.02 }));
  const face = decal(W - 0.04, Hh - 0.04, 1024, (x, w, h) => { const R = rng(77);
    woodGrain(x, w, h, R, '#5a3920'); x.fillStyle = 'rgba(18,9,3,0.8)'; for (const f of [1 / 3, 2 / 3]) x.fillRect(0, h * f - 2, w, 4);
    x.lineJoin = x.lineCap = 'round'; x.textAlign = 'center'; x.textBaseline = 'middle';
    routed(x, () => { x.lineWidth = 7; x.beginPath(); x.roundRect(26, 26, w - 52, h - 52, 30); x.stroke(); });
    const fit = (txt, px, maxW, weight = 'bold') => { x.font = `${weight} ${px}px "Arial Narrow", Arial, Helvetica, sans-serif`; const m = x.measureText(txt).width; if (m > maxW) x.font = `${weight} ${Math.floor(px * maxW / m)}px "Arial Narrow", Arial, Helvetica, sans-serif`; };
    fit('VASA SINGLETRACK', 118, w - 150); routed(x, () => x.fillText('VASA SINGLETRACK', w / 2, h * 0.235));
    fit('TRAILHEAD', 96, 520); routed(x, () => x.fillText('TRAILHEAD', w / 2, h * 0.515));
    routed(x, () => { x.lineWidth = 5; x.beginPath(); x.moveTo(110, h * 0.685); x.lineTo(w - 110, h * 0.685); x.stroke(); });
    fit('STATE FOREST TRAILS  ·  HIKE  ·  BIKE  ·  SKI', 40, w - 190); routed(x, () => x.fillText('STATE FOREST TRAILS  ·  HIKE  ·  BIKE  ·  SKI', w / 2, h * 0.815));
    const bx0 = 150, by0 = h * 0.52;          // mountain-bike pictogram
    routed(x, () => { x.lineWidth = 8; for (const s of [-1, 1]) { x.beginPath(); x.arc(bx0 + s * 50, by0 + 20, 33, 0, TAU); x.stroke(); }
      x.beginPath(); x.moveTo(bx0 - 50, by0 + 20); x.lineTo(bx0 - 6, by0 + 20); x.lineTo(bx0 - 20, by0 - 28); x.lineTo(bx0 - 50, by0 + 20); x.moveTo(bx0 - 6, by0 + 20); x.lineTo(bx0 + 30, by0 - 26); x.lineTo(bx0 - 20, by0 - 28); x.moveTo(bx0 + 50, by0 + 20); x.lineTo(bx0 + 27, by0 - 42);
      x.moveTo(bx0 + 14, by0 - 46); x.lineTo(bx0 + 38, by0 - 40); x.moveTo(bx0 - 20, by0 - 28); x.lineTo(bx0 - 23, by0 - 40); x.moveTo(bx0 - 36, by0 - 41); x.lineTo(bx0 - 10, by0 - 41); x.stroke(); });
    const ax0 = w - 150, ay0 = h * 0.52;       // arrow toward the singletrack
    routed(x, () => { x.lineWidth = 17; x.beginPath(); x.moveTo(ax0 - 55, ay0); x.lineTo(ax0 + 20, ay0); x.stroke(); x.beginPath(); x.moveTo(ax0 + 62, ay0); x.lineTo(ax0 + 12, ay0 - 34); x.lineTo(ax0 + 12, ay0 + 34); x.closePath(); x.fill(); });
  }, { opaque: true, rough: 0.82 });
  face.position.set(0, gy + top - Hh / 2, 0.09); g.add(face);
  return g;
}
function markerPost() {
  const g = new THREE.Group(), post = M.tint('cedar', 0x6a4a30, { rough: 0.9 });
  g.add(box(0.3, 4.3, 0.3, post, { at: [0, 1.95, 0], r: 0.012, grain: 'y' })); g.add(cyl(0.2, 0.16, post, { rTop: 0.02, seg: 4, at: [0, 4.1, 0], rot: [0, Math.PI / 4, 0] }));
  const d = decal(0.26, 0.7, 128, (x, w, h) => { woodGrain(x, w, h, rng(79), '#5a3920'); x.lineCap = 'round';
    routed(x, () => { x.lineWidth = w * 0.13; x.beginPath(); x.moveTo(w / 2, h * 0.78); x.lineTo(w / 2, h * 0.3); x.stroke(); x.beginPath(); x.moveTo(w / 2, h * 0.1); x.lineTo(w * 0.2, h * 0.36); x.lineTo(w * 0.8, h * 0.36); x.closePath(); x.fill(); });
    x.fillStyle = '#2a6fd0'; x.save(); x.translate(w / 2, h * 0.9); x.rotate(Math.PI / 4); x.fillRect(-w * 0.09, -w * 0.09, w * 0.18, w * 0.18); x.restore(); }, { opaque: true, rough: 0.85 });
  d.position.set(0, 3.5, 0.153); g.add(d);
  return g;
}
function shed() {
  const g = new THREE.Group(), sid = M('siding'), trim = M('trim'), blk = M('blackMetal'), glass = M.paint(0x0a0e11, { rough: 0.07, metal: 0.35 });
  const W = 12, Dp = 10, hf = 10.3, hb = 8.7, zf = Dp / 2, slope = Math.atan2(hf - hb, Dp);
  const body = extrude([[-zf, 0.25], [zf, 0.25], [zf, hf], [-zf, hb]], W, sid); body.rotation.y = -Math.PI / 2; body.position.x = W / 2; g.add(body);
  g.add(box(W + 0.9, 0.22, Dp + 0.9, M('pavement'), { at: [0, 0.06, 0] }));                                    // paver drip strip
  g.add(box(W + 0.12, 0.7, Dp + 0.12, trim, { at: [0, 0.55, 0] }));                                            // white base band
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const h = sz > 0 ? hf : hb; g.add(box(0.36, h - 0.25, 0.36, trim, { at: [sx * (W / 2 - 0.1), 0.25 + (h - 0.25) / 2, sz * (zf - 0.1)] })); }
  g.add(box(W + 0.1, 0.5, 0.1, trim, { at: [0, hf - 0.3, zf + 0.03] }));
  const roof = new THREE.Group(); roof.position.set(0, (hf + hb) / 2 + 0.26, 0); roof.rotation.x = -slope;      // lean-to roof, high side at the door
  roof.add(box(W + 2.6, 0.5, Dp + 3.4, trim, { at: [0, 0, 0.5] })); roof.add(box(W + 2.3, 0.04, Dp + 3.1, M.paint(0x8d8a84, { rough: 0.9 }), { at: [0, -0.265, 0.5] })); roof.add(box(W + 2.7, 0.07, Dp + 3.5, M.paint(0x151617, { rough: 0.6, metal: 0.5 }), { at: [0, 0.28, 0.5] })); g.add(roof);
  // roll-up door
  const dw = 5.2, dh = 7.1, d0 = 0.6;
  g.add(box(dw, dh, 0.03, blk, { at: [0, d0 + dh / 2, zf + 0.012] }));
  for (let i = 0; i < 26; i++) g.add(box(dw, dh / 26 - 0.012, 0.07, blk, { at: [0, d0 + (i + 0.5) * dh / 26, zf + 0.03], r: 0.025 }));
  g.add(box(0.36, dh + 0.3, 0.14, trim, { at: [-dw / 2 - 0.18, d0 + dh / 2 + 0.05, zf + 0.06] })); g.add(box(0.36, dh + 0.3, 0.14, trim, { at: [dw / 2 + 0.18, d0 + dh / 2 + 0.05, zf + 0.06] })); g.add(box(dw + 0.72, 0.4, 0.14, trim, { at: [0, d0 + dh + 0.2, zf + 0.06] }));
  g.add(box(0.12, 0.3, 0.08, M('steel'), { at: [dw / 2 - 0.35, d0 + 3.2, zf + 0.09], r: 0.02 }));
  // windows
  for (const [cx, ww] of [[-4.25, 1.9], [4.3, 1.35]]) { const wh = 2.9, cy = 5.6;
    g.add(box(ww + 0.7, wh + 0.7, 0.1, trim, { at: [cx, cy, zf + 0.04] })); g.add(box(ww + 0.14, wh + 0.14, 0.12, blk, { at: [cx, cy, zf + 0.07] })); g.add(box(ww, wh, 0.04, glass, { at: [cx, cy, zf + 0.125] })); }
  // gooseneck light
  g.add(pipe([[0, 9.25, zf], [0, 9.55, zf + 0.5], [0, 9.35, zf + 1.1], [0, 9.05, zf + 1.15]], 0.035, blk, { bend: 0.3, radial: 8 }));
  g.add(lathe([[0.05, 0.3], [0.12, 0.26], [0.3, 0.12], [0.62, 0.02], [0.64, 0]], blk, { seg: 20, at: [0, 8.78, zf + 1.15] })); g.add(cyl(0.11, 0.05, blk, { at: [0, 9.22, zf + 0.01], axis: 'z', seg: 12 }));
  g.add(sphere(0.1, M('plasticWhite'), { at: [0, 8.86, zf + 1.15], seg: 10, hseg: 6 }));
  g.add(box(0.5, 0.12, 0.3, M('plasticGray'), { at: [-4.3, hf + 0.1, zf + 1.6] }));                               // solar light under the eave
  // gravel pad in front of the door
  g.add(box(7.2, 0.16, 7.6, M('pavement'), { at: [0, 0.0, zf + 4.1] }));
  return g;
}
function logs(site) {
  const g = new THREE.Group(), bark = M('bark'), cut = M.paint(0xb9a078, { rough: 0.9 }), R = rng(301);
  const log = (x, y, len, r, yaw, lift = 0) => { const o = new THREE.Group(); o.add(cyl(r, len, bark, { axis: 'x', center: true, seg: 9, open: true, rTop: r * 0.9 }));
    for (const s of [-1, 1]) { const c = cyl(r * (s > 0 ? 0.9 : 1), 0.02, cut, { axis: 'x', center: true, seg: 9 }); c.position.x = s * len / 2; o.add(c); }
    o.position.set(x, groundH(x, y) + r * 0.82 + lift, y); o.rotation.y = yaw; return o; };
  // stacked firewood by the start of the path (as on site)
  const px = 9.5, py = -86; for (let row = 0; row < 3; row++) for (let i = 0; i < 6 - row; i++) g.add(log(px + (i - (5 - row) / 2) * 0.86 * Math.cos(0.5), py + (i - (5 - row) / 2) * 0.86 * -Math.sin(0.5) + R.range(-0.15, 0.15), R.range(1.5, 1.8), R.range(0.34, 0.44), 0.5 + Math.PI / 2 + R.range(-0.06, 0.06), row * 0.72));
  // a few fallen logs
  for (const [x, y, len, r, yaw] of [[-12, -147, 17, 0.55, 0.5], [31, -127, 12, 0.4, 2.2], [-41, -236, 21, 0.62, 1.2], [-7, -262, 13, 0.45, 2.7], [103, -22, 16, 0.5, 1.9], [-93, 44, 18, 0.55, 0.3], [34, 158, 14, 0.45, 2.4], [-63, -196, 15, 0.5, 2.0]]) g.add(log(x, y, len, r, yaw, -r * 0.25));
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// build
// ---------------------------------------------------------------------------------------------------------------------
export function build(world) {
  const site = world.groups.site, sunDir = (world.eng && world.eng.sunDir) ? world.eng.sunDir.clone() : V(-0.4, 0.75, 0.55).normalize();
  const root = new THREE.Group(); root.name = 'landscape'; root.userData.dynamic = true; site.add(root);   // kept out of the static merge (instancing, custom attributes)
  const stats = { tris: {}, inst: {} };

  // ---- ground ------------------------------------------------------------------------------------------------------
  const terrain = terrainMesh(terrainMaterial()); root.add(terrain); stats.tris.terrain = terrain.userData.tris;
  const asphaltTex = canvasTex(512, 512, (x, w, h) => { const R = rng(97); x.fillStyle = '#5c5c5d'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { const r = R.range(40, 110), px = R() * w, py = R() * h, c = R() < 0.5 ? 255 : 0; for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { const g = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, r); g.addColorStop(0, `rgba(${c},${c},${c},0.022)`); g.addColorStop(1, `rgba(${c},${c},${c},0)`); x.fillStyle = g; x.fillRect(px + ox - r, py + oy - r, 2 * r, 2 * r); } }
    for (let i = 0; i < 26000; i++) { const v = R.int(40, 150); x.fillStyle = `rgba(${v},${v},${v + 2},${R.range(0.25, 0.7)})`; const sz = R() < 0.8 ? 1 : 2; x.fillRect(R() * w, R() * h, sz, sz); } }, { repeat: true });
  asphaltTex.repeat.set(1 / 7.5, 1 / 7.5);
  const asphalt = new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.9, metalness: 0 }); asphalt.name = 'driveAsphalt'; asphalt.polygonOffset = true; asphalt.polygonOffsetFactor = -2; asphalt.polygonOffsetUnits = -2;
  const roadMat = M.tint('asphalt', 0xe6e4de); roadMat.polygonOffset = true; roadMat.polygonOffsetFactor = -3; roadMat.polygonOffsetUnits = -3;
  root.add(ribbon(drive, dLeft, dRight, s => 0.08 + 0.3 * (1 - sstep(0, 16, s)), asphalt));
  root.add(ribbon(road, () => 10, () => 10, () => 0.1, roadMat, { crown: 0.15 }));
  root.add(backdrop(sunDir));

  // ---- vegetation kit ----------------------------------------------------------------------------------------------
  const texA = hardwoodAtlas(401, { hue: 96, sat: 52, lobed: true }), texB = hardwoodAtlas(402, { hue: 88, sat: 47, lobed: false }), texC = coniferAtlas(403);
  const matA = foliageMaterial(texA, sunDir), matB = foliageMaterial(texB, sunDir), matC = foliageMaterial(texC, sunDir, { trans: 0.45, fill: 0.95 });
  const far = new Map([[matA, foliageMaterial(texA, sunDir, { far: true })], [matB, foliageMaterial(texB, sunDir, { far: true })], [matC, foliageMaterial(texC, sunDir, { trans: 0.45, fill: 0.95, far: true })]]);
  const bark = barkMaterial('bark', 0xd9dcd6), barkPine = barkMaterial('barkPine', 0xc2b6aa), barkFar = new Map([[bark, barkMaterial('bark', 0x8f918d, true)], [barkPine, barkMaterial('barkPine', 0x807870, true)]]);
  const SPECIES = [
    { name: 'maple', gen: hardwoodTree, P: { seed: 11, H: 62, cb: 27, cw: 27, r: 0.8, tint: [1, 1, 1] }, leaf: matA, wood: bark, barkTint: [1.3, 1.28, 1.25] },
    { name: 'maple2', gen: hardwoodTree, P: { seed: 23, H: 57, cb: 24, cw: 30, r: 0.7, blobs: 8, tint: [1.04, 1.02, 0.9] }, leaf: matA, wood: bark, barkTint: [1.18, 1.16, 1.15] },
    { name: 'beech', gen: hardwoodTree, P: { seed: 37, H: 54, cb: 21, cw: 30, r: 0.72, tint: [1.05, 1.05, 0.95], low: 6 }, leaf: matB, wood: bark, barkTint: [1.7, 1.7, 1.66] },
    { name: 'oak', gen: hardwoodTree, P: { seed: 41, H: 68, cb: 31, cw: 33, r: 1.05, blobs: 8, tint: [0.86, 0.9, 0.82] }, leaf: matB, wood: bark, barkTint: [1.08, 1.06, 1.03] },
    { name: 'pole', gen: hardwoodTree, P: { seed: 53, H: 50, cb: 29, cw: 15, r: 0.4, blobs: 5, cards: 26, tint: [1.08, 1.06, 0.92], low: 2 }, leaf: matA, wood: bark, barkTint: [1.6, 1.58, 1.52] },
    { name: 'pine', gen: pineTree, P: { seed: 61, H: 76, cb: 30, cw: 25, r: 0.95 }, leaf: matC, wood: barkPine, barkTint: [1.25, 1.18, 1.12] },
    { name: 'pineYoung', gen: (P, lod) => pineTree(P, Math.max(1, lod)), P: { seed: 67, H: 23, cb: 2.5, cw: 13, r: 0.27, spacing: [1.8, 1.8], boughs: [5, 5] }, leaf: matC, wood: barkPine, barkTint: [1.3, 1.22, 1.16] },
  ];
  const defs = {};   // bucket definitions: key -> { geo, mat, cast, recv, leaf }
  const def = (key, geo, mat, o) => { defs[key] = Object.assign({ geo, mat, tris: geo.index.count / 3 }, o); };
  SPECIES.forEach((sp, si) => { sp.lod = [0, 1, 2].map(l => sp.gen(sp.P, l)); sp.lod.forEach((t, l) => { def(`t${si}.${l}.w`, t.wood, l < 2 ? sp.wood : barkFar.get(sp.wood), { cast: true, recv: l < 2, near: l === 0 }); def(`t${si}.${l}.l`, t.leaf, l < 2 ? sp.leaf : far.get(sp.leaf), { cast: true, recv: l < 2, leaf: true }); stats.tris[sp.name + l] = t.tris; }); });
  const ferns = [fernClump(501), fernClump(502)]; ferns.forEach((f, i) => def(`fern${i}`, f.leaf, matC, { cast: false, recv: true, leaf: true }));
  const saps = [sapling(511, 8), sapling(512, 12), sapling(513, 6)]; saps.forEach((s, i) => { def(`sap${i}.w`, s.wood, bark, { cast: true, recv: true }); def(`sap${i}.l`, s.leaf, i === 1 ? matB : matA, { cast: true, recv: true, leaf: true }); });
  const thick = [thicket(521), thicket(522)]; thick.forEach((t, i) => def(`thick${i}`, t.leaf, i ? matB : matA, { cast: false, recv: true, leaf: true }));
  stats.tris.fern = ferns[0].tris; stats.tris.sapling = saps[0].tris; stats.tris.thicket = thick[0].tris;

  const buckets = new Map(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ');
  /** queue one instance. keys: bucket keys sharing the transform; tints per key. */
  const put = (keys, cell, x, y, s, yaw, o = {}) => {
    eu.set(o.leanX || 0, yaw, o.leanZ || 0); q.setFromEuler(eu); m4.compose(V(x, groundH(x, y) + (o.dy || 0), y), q, V(s, s * (o.sy || 1), s));
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    keys.forEach((k, i) => { const id = `${k}|${cell}|${cx}|${cy}`; let b = buckets.get(id); if (!b) buckets.set(id, b = { key: k, m: [], c: [] }); b.m.push(m4.clone()); b.c.push(o.tints ? o.tints[i] : [1, 1, 1]); });
  };

  // ---- trees -------------------------------------------------------------------------------------------------------
  const fence = (x, y) => rectD(x, y, -4, -62, 60, -0.5), shedD = (x, y) => Math.hypot(x - SITE.shed.x, y - SITE.shed.y), signD = (x, y) => Math.hypot(x - SITE.sign.x, y - SITE.sign.y);
  const blocked = (x, y, trunk) => fence(x, y) < 20 || rectD(x, y, -40, -5, 54, 52) < 32 || driveOut(x, y) < 9 + trunk || road.dist(x, y) < 18 + trunk || path.dist(x, y) < 5.6 + trunk || single.dist(x, y) < 2.6 + trunk || track.dist(x, y) < 6.5 + trunk || shedD(x, y) < 12 || signD(x, y) < 5;
  // light under the canopy is baked (foliage does not sample the shadow map): 0 on the open lawn .. 1 under closed canopy, the
  // same field that darkens the forest floor; understory plants sit mostly in shade with a few in sun flecks
  const canopy = (x, y) => sstep(-2, 24, -lawnD(x, y)) * (0.55 + 0.45 * sstep(2, 16, path.dist(x, y))) * sstep(0, 20, driveOut(x, y)) * sstep(0, 14, road.dist(x, y) - 10);
  const under = (x, y, h, lo = 0.62) => lerp(1, h < 0.14 ? 0.95 : lo, canopy(x, y));
  const count = { 0: 0, 1: 0, 2: 0 };
  const plant = (si, x, y, s, yaw, lod, o = {}) => { const sp = SPECIES[si], v = hash(Math.round(x * 3), Math.round(y * 3), 77), bt = sp.barkTint.map(c => c * (0.85 + 0.3 * v)), k = o.k || 1, lt = [k * (0.9 + 0.2 * hash(Math.round(x), Math.round(y), 78)), k * (0.93 + 0.12 * v), k * (0.84 + 0.22 * hash(Math.round(y), Math.round(x), 79))];
    put([`t${si}.${lod}.w`, `t${si}.${lod}.l`], [165, 220, 400][lod], x, y, s, yaw, Object.assign({ tints: [bt, lt], sy: 0.94 + 0.14 * v }, o)); count[lod]++; stats.inst[sp.name + lod] = (stats.inst[sp.name + lod] || 0) + 1; };
  const CELL = 15;
  for (let gy = -47; gy <= 47; gy++) for (let gx = -47; gx <= 47; gx++) {
    const x = (gx + 0.5 + (hash(gx, gy, 31) - 0.5) * 0.66) * CELL, y = (gy + 0.5 + (hash(gx, gy, 32) - 0.5) * 0.66) * CELL; if (Math.hypot(x - FC[0], y - FC[1]) > FR) continue;
    const ld = lawnD(x, y); if (ld > -2.5 || blocked(x, y, 0.8)) continue;
    const r1 = hash(gx, gy, 33), r2 = hash(gx, gy, 34), r3 = hash(gx, gy, 35);
    if (r1 > (ld > -16 ? 0.86 : 0.7)) continue;
    const pin = vnoise(x / 130, y / 130, 41), pPine = 0.07 + 0.55 * sstep(0.56, 0.8, pin);
    const si = r2 < pPine ? 5 : [0, 0, 1, 1, 2, 3, 3, 4, 4, 4][Math.floor(hash(gx, gy, 36) * 10)];
    const d = camDist(x, y), lod = (walkDist(x, y) < 24 || (d < 9 && fence(x, y) < 60)) ? 0 : d < 95 ? 1 : 2;
    plant(si, x, y, 0.8 + 0.42 * r3, hash(gx, gy, 37) * TAU, lod);
  }
  for (let gy = -30; gy <= 30; gy++) for (let gx = -30; gx <= 30; gx++) {            // lower, fuller edge trees closing the wall of the clearing
    const x = (gx + 0.2 + 0.6 * hash(gx, gy, 151)) * 13, y = (gy + 0.2 + 0.6 * hash(gx, gy, 152)) * 13, ld = lawnD(x, y); if (ld > -3.5 || ld < -17 || hash(gx, gy, 153) > 0.5 || blocked(x, y, 0.5)) continue;
    const d = camDist(x, y); plant(hash(gx, gy, 154) < 0.6 ? 2 : 1, x, y, 0.5 + 0.24 * hash(gx, gy, 155), hash(gx, gy, 156) * TAU, walkDist(x, y) < 24 ? 0 : d < 95 ? 1 : 2, { k: lerp(1, 0.8, canopy(x, y)) });
  }
  // specimen trees standing in the lawn by the driveway (as in the listing photos), plus the trees framing the trailhead
  for (const [si, x, y, s, yaw, lx, lz] of [[0, 30, 96, 1.12, 0.4, 0, 0], [3, 35.5, 100, 1.0, 2.1, 0.05, -0.16], [4, 32, 105.5, 1.2, 4.0, 0, 0.04], [3, 68, 69, 1.05, 1.0, 0, 0], [1, -52, 117, 1.1, 3.3, 0, 0], [4, -47.5, 124.5, 1.15, 5.2, 0.03, 0], [0, 24, 136, 1.15, 0.9, 0, 0],
    [0, SITE.blazeTree.x, SITE.blazeTree.y, 1.0, 0, 0, 0], [5, -34.5, -224, 0.95, 1.3, 0, 0], [2, -8.5, -203.5, 1.0, 2.2, 0, 0]]) plant(si, x, y, s, yaw, 0, { leanX: lx, leanZ: lz });

  // ---- understory --------------------------------------------------------------------------------------------------
  for (let gy = -98; gy <= 82; gy++) for (let gx = -60; gx <= 46; gx++) {            // ferns: lawn edge, driveway shoulders, trail sides
    const x = (gx + hash(gx, gy, 131)) * 4.6, y = (gy + hash(gx, gy, 132)) * 4.6, d = camDist(x, y); if (d > 30) continue;
    const ld = lawnD(x, y, false); if (ld > -1.2 || path.dist(x, y) < 3.6 || single.dist(x, y) < 1.7 || track.dist(x, y) < 5 || driveOut(x, y) < 2 || road.dist(x, y) < 13 || shedD(x, y) < 10 || signD(x, y) < 2.5) continue;
    const pat = vnoise(x / 13, y / 13, 133); if (hash(gx, gy, 134) > lerp(0.82, 0.3, d / 30) * sstep(0.22, 0.5, pat) + 0.04) continue;
    const v = hash(gx, gy, 135), k = under(x, y, hash(gx, gy, 137), 0.66); put([`fern${v < 0.5 ? 0 : 1}`], 165, x, y, 0.6 + 0.55 * hash(gx, gy, 136), v * TAU, { tints: [[k * (0.85 + 0.3 * v), k * (0.9 + 0.2 * v), k * 0.75]], dy: -0.05 }); stats.inst.fern = (stats.inst.fern || 0) + 1;
  }
  for (let gy = -62; gy <= 62; gy++) for (let gx = -62; gx <= 62; gx++) {            // saplings, young pines, thickets
    const x = (gx + 0.15 + 0.7 * hash(gx, gy, 141)) * 11, y = (gy + 0.15 + 0.7 * hash(gx, gy, 142)) * 11; if (Math.hypot(x - FC[0], y - FC[1]) > FR - 8) continue;
    const ld = lawnD(x, y); if (ld > -3 || blocked(x, y, 0)) continue;
    const d = camDist(x, y), r1 = hash(gx, gy, 143), r2 = hash(gx, gy, 144), yaw = hash(gx, gy, 145) * TAU, v = hash(gx, gy, 146), k = under(x, y, hash(gx, gy, 147));
    if (d < 70) {
      if (r1 < 0.2) { const ku = k, kk = Math.floor(r2 * 3); put([`sap${kk}.w`, `sap${kk}.l`], 165, x, y, 0.8 + 0.6 * v, yaw, { tints: [[1, 1, 1], [ku * (0.9 + 0.2 * v), ku, ku * (0.85 + 0.2 * r2)]] }); stats.inst.sapling = (stats.inst.sapling || 0) + 1; }
      else if (r1 < 0.2 + 0.07 + 0.2 * sstep(0.5, 0.8, vnoise(x / 130, y / 130, 41))) { const l = d < 34 ? 0 : 1; put([`t6.${l}.w`, `t6.${l}.l`], 165, x, y, 0.5 + 0.75 * v, yaw, { tints: [SPECIES[6].barkTint, [k * (0.9 + 0.2 * r2), k, k]] }); stats.inst.pineYoung = (stats.inst.pineYoung || 0) + 1; }
    }
    if (d >= 26 && r1 > (d < 150 ? 0.62 : 0.8)) { put([`thick${r2 < 0.5 ? 0 : 1}`], d < 150 ? 220 : 400, x, y, 0.8 + 0.7 * v, yaw, { tints: [[0.68 + 0.24 * v, 0.72 + 0.16 * r2, 0.68]], dy: -0.4 }); stats.inst.thicket = (stats.inst.thicket || 0) + 1; }
  }

  // ---- instanced meshes, one per (geometry, spatial chunk) ----------------------------------------------------------
  const woodG = new THREE.Group(), leafG = new THREE.Group(); woodG.name = 'trunks'; leafG.name = 'foliage'; leafG.userData.noAO = true; root.add(woodG, leafG);
  const col = new THREE.Color(); let total = 0, nMesh = 0;
  for (const b of buckets.values()) { const d = defs[b.key], im = new THREE.InstancedMesh(d.geo, d.mat, b.m.length);
    b.m.forEach((m, i) => { im.setMatrixAt(i, m); im.setColorAt(i, col.setRGB(b.c[i][0], b.c[i][1], b.c[i][2])); });
    im.castShadow = !!d.cast; im.receiveShadow = !!d.recv; im.computeBoundingSphere(); im.userData.noPrepass = true; if (!d.leaf && !d.near) im.userData.noAO = true; (d.leaf ? leafG : woodG).add(im); total += d.tris * b.m.length; nMesh++; }
  stats.total = Math.round(total); stats.meshes = nMesh; stats.trees = count;

  // ---- built things (static, merged with the rest of the site) ------------------------------------------------------
  const sign = trailSign(); sign.position.set(SITE.sign.x, GY, SITE.sign.y); sign.rotation.y = SITE.sign.yaw; site.add(sign);
  const mk = markerPost(); mk.position.set(23.4, GY, -66.5); mk.rotation.y = 0.25; site.add(mk);
  { // blue blaze diamond on the trunk beside the junction, facing the approaching walker
    const [tx, tz, tr] = SPECIES[0].lod[0].trunk(5.6), a = Math.atan2(-10.4 - SITE.blazeTree.x, -185 - SITE.blazeTree.y), bl = box(0.42, 0.42, 0.03, M.paint(0x1d63c4, { rough: 0.55 }), { r: 0.006 });
    const h = new THREE.Group(); h.position.set(SITE.blazeTree.x + tx + Math.sin(a) * (tr + 0.012), GY + 5.6, SITE.blazeTree.y + tz + Math.cos(a) * (tr + 0.012)); h.rotation.y = a; bl.rotation.z = Math.PI / 4; h.add(bl); site.add(h); }
  const sh = shed(); sh.position.set(SITE.shed.x, groundH(SITE.shed.x, SITE.shed.y) + 0.02, SITE.shed.y); sh.rotation.y = SITE.shed.yaw; site.add(sh);
  site.add(logs());
  { // plain white address post at the driveway mouth (no number)
    const p = new THREE.Group(); p.add(box(0.36, 4.6, 0.36, M('trim'), { at: [0, 2.2, 0], r: 0.015 })); p.add(box(0.46, 0.1, 0.46, M('trim'), { at: [0, 4.55, 0], r: 0.02 })); p.position.set(-134.5, GY, 313); site.add(p); }

  world.landscape = { SITE, groundH, lawnD, stats, ambient: AMBIENT };
  if (/[?&]landstats/.test(location.search)) { console.log('landscape ' + JSON.stringify({ total: stats.total, meshes: stats.meshes, trees: stats.trees })); console.log('landscape inst ' + JSON.stringify(stats.inst)); console.log('landscape tris ' + JSON.stringify(stats.tris)); }
}

/** The woods get their own light probe: under the canopy there is little sky, so (exactly like a room) the engine normalises
 *  the ambient there to a target level -- the "camera" adapts as the walk leaves the clearing.  Called by main.js after the
 *  scene is assembled and before the probes are baked. */
export function finalize(world) {
  const eng = world.eng; if (!eng || !eng.addProbe || /[?&]landnoprobe/.test(location.search)) return;
  const [jx, jy] = SITE.junction;
  eng.addProbe('out:woods', [jx + 6.5, GY + 6.5, jy + 19], [-230, -12, -520, 190, 60, -104], { target: 0.4, fade: 44 });
  eng.probes[eng.probes.length - 1].priority = 3;
}

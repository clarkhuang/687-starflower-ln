// Finished lower level: family room, the hinged bookcase door and the speakeasy behind it, Bedroom 2 (square), Bedroom 3 (rectangular),
// lower bath. Placed items are built to the rectangles in house.json; built-ins and fixtures are added in world coordinates.
// Heights in this file are feet above the lower floor (world Y = D.LZ + height).
import * as THREE from 'three';
import { box, bx, pb, cyl, sphere, torus, lathe, pipe, beam, rod, extrude, slab, loft, cushion, drape, G, legs4, canvasTex, rng, mergeStatic, smoothOutline } from '../kit.js';
import M from '../materials.js';
import { register } from '../place.js';
import { caseGoods, cabinetFront, tvPanel, tvSize, bottle, glassware, books } from '../models/common.js';

const PI = Math.PI;

// ---------------------------------------------------------------------------------------------------------------------
// small modelling helpers
// ---------------------------------------------------------------------------------------------------------------------
/** Side profile [[z, y], ...] extruded across the width (local X), centred on o.x. */
function prof(pts, width, mat, o = {}) {
  const m = extrude(pts, width, mat, { bevel: o.bevel || 0, curveSeg: o.curveSeg, grain: o.grain });
  m.rotation.y = -PI / 2; m.position.set((o.x || 0) + width / 2, o.y || 0, o.z || 0); return m;
}
/** Closed outline of a strip of thickness t (number or function of 0..1) along a centre line [[a, b], ...]. */
function ribbon(c, t) {
  const A = [], B = [], n = c.length;
  for (let i = 0; i < n; i++) {
    const p = c[Math.max(0, i - 1)], q = c[Math.min(n - 1, i + 1)]; let tx = q[0] - p[0], ty = q[1] - p[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const h = (typeof t === 'function' ? t(i / (n - 1)) : t) / 2; A.push([c[i][0] - ty * h, c[i][1] + tx * h]); B.push([c[i][0] + ty * h, c[i][1] - tx * h]);
  }
  return A.concat(B.reverse());
}
/** Rounded-rectangle ring in the XZ plane at height y (for lofted basins). */
function rrRing(hx, hz, r, y, n = 8, cx = 0, cz = 0) {
  const pts = [], cs = [[hx - r, hz - r, 0], [-(hx - r), hz - r, PI / 2], [-(hx - r), -(hz - r), PI], [hx - r, -(hz - r), 1.5 * PI]];
  for (const [x, z, a0] of cs) for (let i = 0; i <= n; i++) { const a = a0 + (PI / 2) * i / n; pts.push([cx + x + r * Math.cos(a), y, cz + z + r * Math.sin(a)]); }
  return pts;
}
/** Super-ellipse ring in the XZ plane at height y. */
function ovalRing(hw, hl, y, cz = 0, n = 40, e = 0.8) {
  const pts = []; for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, c = Math.cos(a), s = Math.sin(a); pts.push([hw * Math.sign(c) * Math.abs(c) ** e, y, cz + hl * Math.sign(s) * Math.abs(s) ** e]); } return pts;
}
/** Loose cushion / pillow standing on y = 0 and leaning back (toward -Z) against the plane z = 0; its face looks toward +Z. */
function softBack(w, hgt, t, mat, lean, o = {}) {
  const c = cushion(w, t, hgt, mat, { center: true, r: o.r ?? t * 0.42, puff: o.puff ?? t * 0.22, dens: o.dens, tuft: o.tuft, welt: o.welt });
  c.rotation.x = PI / 2 - lean; c.position.set(0, hgt / 2 * Math.cos(lean) + t / 2 * Math.sin(lean), t / 2 * Math.cos(lean) + hgt / 2 * Math.sin(lean));
  return G(c);
}
const put = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; return o; };
/** Flat board between two points of a side profile: p = [z, y]. Width along X. */
function plank(p0, p1, w, t, mat, x = 0) {
  const dz = p1[0] - p0[0], dy = p1[1] - p0[1], Lh = Math.hypot(dz, dy), m = box(w, Lh, t, mat, { r: Math.min(0.018, t / 3), grain: 'x' });
  m.position.set(x, (p0[1] + p1[1]) / 2, (p0[0] + p1[0]) / 2); m.rotation.x = Math.atan2(dz, dy); return m;
}

// ---------------------------------------------------------------------------------------------------------------------
// Family room
// ---------------------------------------------------------------------------------------------------------------------
/** Light-grey L sectional. Long leg along the back (-Z), return along the +X side; the open side faces +Z / -X. */
function sectional(w, d) {
  const g = new THREE.Group(), F = M('fabricGray'), R = rng(71), wood = M('blackWood');
  // the plan rectangle starts 0.39 ft inside the west wall: the piece itself starts just clear of the wall face
  const x0 = -w / 2 + 0.43, x1 = w / 2, z0 = -d / 2, z1 = d / 2, SD = 3.3, BK = 0.42, AW = 0.6, FH = 0.17, BT = 0.93, ST = 0.57, BH = 2.3, AH = 2.02;
  const xr = x1 - SD, zc = z0 + SD, xa = x0 + AW, ze = z1 - AW, sd = SD - BK;
  g.add(bx(xa, x1, FH, BH, z0, z0 + BK, F, { r: 0.09 }), bx(x1 - BK, x1, FH, BH, z0 + BK + 0.005, ze, F, { r: 0.09 }));         // back frames
  g.add(bx(xa, x1 - BK, FH, BT, z0 + BK, zc, F, { r: 0.05 }), bx(xr, x1 - BK, FH, BT, zc + 0.005, ze, F, { r: 0.05 }));          // seat platforms
  g.add(cushion(AW, AH - FH, SD, F, { r: 0.09, puff: 0.012, at: [x0 + AW / 2, FH, z0 + SD / 2] }));                              // track arms
  g.add(cushion(SD, AH - FH, AW, F, { r: 0.09, puff: 0.012, at: [xr + SD / 2, FH, z1 - AW / 2] }));
  const jig = c => { c.rotation.y = (R() - 0.5) * 0.02; c.position.y += (R() - 0.5) * 0.012; return c; };
  const n1 = 4, sw = (xr - xa) / n1, n2 = 3, sz = (ze - zc) / n2;
  for (let i = 0; i < n1; i++) g.add(jig(cushion(sw - 0.02, ST, sd + 0.04, F, { r: 0.11, puff: 0.05 + R() * 0.02, welt: true, at: [xa + (i + 0.5) * sw, BT, z0 + BK + (sd + 0.04) / 2] })));
  g.add(jig(cushion(sd - 0.02, ST, sd - 0.01, F, { r: 0.11, puff: 0.06, welt: true, at: [xr + sd / 2, BT, z0 + BK + sd / 2] })));    // corner seat
  for (let k = 0; k < n2; k++) g.add(jig(cushion(sd + 0.04, ST, sz - 0.02, F, { r: 0.11, puff: 0.05 + R() * 0.02, welt: true, at: [x1 - BK - (sd + 0.04) / 2, BT, zc + (k + 0.5) * sz] })));
  // loose back cushions
  const by = BT + ST - 0.05, bh = 1.27, bt = 0.56, lean = 0.2, reach = bt * Math.cos(lean) + bh * Math.sin(lean);
  for (let i = 0; i < n1; i++) g.add(put(softBack(sw - 0.04, bh, bt, F, lean + (R() - 0.5) * 0.04, { r: 0.17, puff: 0.07 }), xa + (i + 0.5) * sw, by, z0 + BK));
  { const cw = sd - reach - 0.03; g.add(put(softBack(cw, bh, bt, F, lean, { r: 0.17, puff: 0.07 }), xr + cw / 2, by, z0 + BK)); }
  const n3 = 4, bw = (ze - z0 - BK) / n3;
  for (let k = 0; k < n3; k++) g.add(put(softBack(bw - 0.04, bh, bt, F, lean + (R() - 0.5) * 0.04, { r: 0.17, puff: 0.07 }), x1 - BK, by, z0 + BK + (k + 0.5) * bw, -PI / 2));
  // three throw pillows
  const tp = (mat, x, z, ry, ln) => g.add(put(softBack(1.45, 1.4, 0.4, mat, ln, { r: 0.18, puff: 0.13 }), x, BT + ST - 0.02, z, ry));
  tp(M('linenWhite'), xa + 0.9, z0 + BK + reach - 0.12, 0.12, 0.42);
  tp(M('fabricCharcoal'), xr + 0.25, z0 + BK + reach - 0.1, -0.2, 0.4);
  tp(M.tint('fabricBeige', 0xb9a488), x1 - BK - reach + 0.12, ze - 0.95, -PI / 2 + 0.1, 0.42);
  // block feet
  for (const [fx, fz] of [[x0 + 0.2, z0 + 0.2], [x0 + 0.2, zc - 0.2], [xa + 3.2, zc - 0.2], [xa + 3.2, z0 + 0.2], [xr - 0.3, zc - 0.2], [x1 - 0.2, z0 + 0.2], [xr + 0.2, zc + 2.2], [x1 - 0.2, zc + 2.2], [xr + 0.2, z1 - 0.2], [x1 - 0.2, z1 - 0.2]])
    g.add(box(0.26, FH + 0.02, 0.26, wood, { at: [fx, (FH + 0.02) / 2, fz], r: 0.015 }));
  return g;
}

/** Wall-mounted TV: screen faces -Z, back of the panel at z = 0, a bracket reaches `gap` behind it (+Z) to the wall. Centred on y = 0. */
function wallTV(diag, gap) {
  const g = new THREE.Group(), t = tvPanel(diag), bm = M('blackMetal'); t.rotation.y = PI; g.add(t);
  g.add(box(1.4, 1.0, 0.03, bm, { at: [0, 0, 0.012] }));
  if (gap > 0.12) {                                                      // articulating mount, pulled a little off the wall
    g.add(box(0.9, 1.3, 0.04, bm, { at: [0, 0, gap - 0.02] }));
    for (const s of [-1, 1]) for (const y of [-0.3, 0.3]) g.add(beam([s * 0.55, y, 0.03], [s * 0.2, y, gap - 0.04], 0.07, 0.12, bm));
  } else g.add(box(1.1, 0.8, gap, bm, { at: [0, 0, gap / 2] }));
  return g;
}

function mediaConsole(w, d, h) {
  const c = caseGoods(w - 0.1, d - 0.08, h, [0, 1, 2, 3].map(() => ({ cells: [{ type: 'door' }] })), { mat: M('cabWhite'), style: 'slab', legs: 0.34, legMat: M('blackWood'), top: { t: 0.07, over: 0.02 }, gap: 0.014 });
  c.rotation.y = PI; return G(c);
}

function subwoofer(w, d, h) {
  const g = new THREE.Group(), ft = 0.09, bh = h - ft;
  g.add(box(w - 0.06, bh, d - 0.08, M('plasticBlack'), { at: [0, ft + bh / 2, 0.01], r: 0.05 }));
  g.add(box(w - 0.2, bh - 0.16, 0.03, M.tint('fabricCharcoal', 0x1c1c1e), { at: [0, ft + bh / 2, -d / 2 + 0.045], r: 0.012, cast: false }));
  g.add(cyl(0.3, 0.012, M('blackSatin'), { at: [0, h - 0.004, 0.02], seg: 28, cast: false }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(cyl(0.07, ft, M('rubberBlack'), { rTop: 0.085, at: [sx * (w / 2 - 0.17), 0, sz * (d / 2 - 0.2)], seg: 14 }));
  return g;
}

/** Full-body massage chair. Front (feet) = +Z, headrest at -Z. */
function massageChair(w, d, h) {
  const g = new THREE.Group(), shell = M.paint(0x7b7a78, { rough: 0.36 }), dark = M('plasticBlack'), lea = M('leatherBlack'), trim = M.paint(0x26272a, { rough: 0.32 });
  const k = d / 4.7, kw = w / 2.7, ky = h / 3.9, S = pts => pts.map(p => [p[0] * k, p[1] * ky]);
  // grey side pods
  const pod = smoothOutline(S([[-1.5, 0.3], [-2.1, 1.1], [-2.17, 2.5], [-1.96, 3.42], [-1.5, 3.78], [-1.05, 3.5], [-0.75, 2.75], [-0.1, 2.27], [0.8, 2.17], [1.25, 1.65], [1.25, 0.7], [0.6, 0.28]]), 72, true);
  const band = ribbon(smoothOutline(S([[-1.72, 3.3], [-1.82, 2.3], [-1.5, 1.3], [-0.6, 0.85], [0.7, 0.95]]), 30, false), t => 0.16 + 0.34 * Math.sin(t * PI));
  for (const s of [-1, 1]) {
    g.add(prof(pod, 0.26 * kw, shell, { x: s * (w / 2 - 0.19 * kw), bevel: 0.05 }));
    g.add(prof(band, 0.03, trim, { x: s * (w / 2 - 0.05 * kw) }));
  }
  // plinth, body between the pods, back cover
  g.add(bx(-0.98 * kw, 0.98 * kw, 0, 0.34, -1.75 * k, 1.2 * k, dark, { r: 0.1 }));
  g.add(prof(S([[-1.85, 0.3], [-2.02, 1.2], [-2.08, 2.5], [-1.88, 3.38], [-1.6, 3.6], [-1.52, 2.0], [-1.2, 1.25], [0.72, 1.32], [0.95, 0.9], [0.9, 0.3]]), 2.07 * kw, dark, {}));
  // leather pad: back + seat in one piece
  const pad = ribbon(smoothOutline(S([[-1.6, 3.48], [-1.58, 2.8], [-1.4, 2.0], [-1.03, 1.44], [-0.3, 1.4], [0.72, 1.53]]), 30, false), 0.26);
  g.add(prof(pad, 1.3 * kw, lea, { bevel: 0.04 }));
  // lumbar / shoulder side bolsters, shoulder housings, head pillow
  for (const s of [-1, 1]) {
    const b = cushion(0.3 * kw, 0.4, 1.25, lea, { center: true, r: 0.12, puff: 0.03 }); b.rotation.x = PI / 2 - 0.2; b.position.set(s * 0.7 * kw, 2.55 * ky, -1.3 * k); g.add(b);
    g.add(box(0.34 * kw, 0.62, 0.62, trim, { at: [s * 0.84 * kw, 3.2 * ky, -1.42 * k], r: 0.12, rot: [-0.12, 0, 0] }));
    // seat side walls + arm troughs
    g.add(bx(s * 0.68 * kw, s * 1.04 * kw, 1.15 * ky, 1.96 * ky, -1.0 * k, 1.08 * k, trim, { r: 0.06 }));
    g.add(cushion(0.25 * kw, 0.12, 1.3 * k, lea, { r: 0.05, puff: 0.012, at: [s * 0.885 * kw, 1.95 * ky, 0.33 * k] }));
    g.add(box(0.07, 0.36, 1.42 * k, trim, { at: [s * 0.715 * kw, 2.1 * ky, 0.33 * k], r: 0.03 }));
    g.add(box(0.3 * kw, 0.34, 0.1, trim, { at: [s * 0.88 * kw, 2.1 * ky, 1.03 * k], r: 0.04 }));
  }
  { const p = cushion(0.82 * kw, 0.2, 0.5, lea, { center: true, r: 0.09, puff: 0.04 }); p.rotation.x = PI / 2 - 0.06; p.position.set(0, 3.22 * ky, -1.4 * k); g.add(p); }
  // leg / calf rest with two channels and a foot unit, hinged at the knee
  const leg = new THREE.Group(), LL = 1.5 * k; leg.position.set(0, 1.45 * ky, 0.78 * k); leg.rotation.x = 50 * PI / 180;
  leg.add(box(1.72 * kw, 0.4, LL, dark, { at: [0, -0.12, LL / 2 + 0.05], r: 0.08 }));
  for (const x of [-0.74, 0, 0.74]) leg.add(cushion(0.24 * kw, 0.4, LL - 0.1, lea, { r: 0.1, puff: 0.02, at: [x * kw, 0.02, LL / 2 + 0.05] }));
  for (const x of [-0.37, 0.37]) leg.add(cushion(0.52 * kw, 0.14, LL - 0.2, lea, { r: 0.05, puff: 0, at: [x * kw, 0.05, LL / 2 + 0.05] }));
  leg.add(box(1.72 * kw, 0.78, 0.2, dark, { at: [0, 0.2, LL + 0.08], r: 0.07 }));
  for (const x of [-0.37, 0.37]) leg.add(box(0.48 * kw, 0.5, 0.05, lea, { at: [x * kw, 0.33, LL - 0.03], r: 0.02 }));
  g.add(leg);
  // small control pod on the right arm
  g.add(box(0.2, 0.05, 0.42, M('blackSatin'), { at: [0.885 * kw, 2.1 * ky, 0.7 * k], r: 0.02, rot: [0.5, 0, 0] }));
  return g;
}

function coffeeTable(w, d, h) {
  const g = new THREE.Group(), m = M('walnutDark'), tt = 0.17, lg = 0.26, W = w - 0.04, Dp = d - 0.04;
  g.add(box(W, tt, Dp, m, { at: [0, h - tt / 2, 0], r: 0.025, grain: 'x' }));
  g.add(legs4(W - 0.1, Dp - 0.1, h - tt, lg, m, { r: 0.015 }));
  for (const s of [-1, 1]) {
    g.add(box(W - 0.1 - 2 * lg, 0.2, 0.08, m, { at: [0, h - tt - 0.1, s * (Dp / 2 - 0.05 - lg / 2)], grain: 'x' }));
    g.add(box(0.08, 0.2, Dp - 0.1 - 2 * lg, m, { at: [s * (W / 2 - 0.05 - lg / 2), h - tt - 0.1, 0], grain: 'z' }));
  }
  g.add(box(W - 0.3, 0.08, Dp - 0.3, m, { at: [0, 0.42, 0], r: 0.015, grain: 'x' }));
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// The hinged bookcase (secret door) between the family room and the speakeasy
// ---------------------------------------------------------------------------------------------------------------------
// Opening in the wall x 10.06..10.39 at y 9.33..12.18. Closed, the unit's face frame is flush with the family-room wall face
// (x = 10.39). It swings into the speakeasy on an offset pivot just inside the jamb on its y = 12.18 side, so the 10 in deep
// case clears the jamb, the casings and the baseboards through the whole swing and parks along y 12.1..13.2, shelves facing the room.
const BC = { PX: 10.10, PY: 12.40, XF: 10.39, XB: 9.54, YA: 9.41, YB: 12.10, H0: 0.025, H1: 6.725, SIGN: 1, ANGLE: 1.66 };
function bookcaseUnit() {
  const { PX, PY, XF, XB, YA, YB, H0, H1 } = BC, u = new THREE.Group(), wm = M('cabWhite'), T = 0.06;
  const B = (x0, x1, h0, h1, y0, y1, mat = wm, o = {}) => { const m = bx(x0 - PX, x1 - PX, h0, h1, y0 - PY, y1 - PY, mat, o); u.add(m); return m; };
  const xi = XF - 0.07;                                                                   // back of the face frame
  B(XB, xi, H0, H1, YA, YA + T); B(XB, xi, H0, H1, YB - T, YB);                           // case sides
  B(XB, xi, H1 - T, H1, YA + T, YB - T); B(XB, xi, H0, H0 + 0.1, YA + T, YB - T);         // top, bottom
  B(XB + 0.025, XB + 0.075, H0, H1, YA + T, YB - T);                                      // back panel
  // speakeasy side: a frame-and-panel back with a pull, so it reads as a panelled door from inside
  B(XB, XB + 0.03, H0, H1, YA + T, YA + 0.45, wm, { r: 0.006 }); B(XB, XB + 0.03, H0, H1, YB - 0.45, YB - T, wm, { r: 0.006 });
  for (const [a, b] of [[H0, H0 + 0.75], [3.05, 3.5], [H1 - 0.5, H1]]) B(XB, XB + 0.03, a, b, YA + 0.45, YB - 0.45, wm, { r: 0.006 });
  { const p = pipe([[XB - PX, 3.0, YA + 0.25 - PY], [XB - 0.09 - PX, 3.0, YA + 0.25 - PY], [XB - 0.09 - PX, 3.55, YA + 0.25 - PY], [XB - PX, 3.55, YA + 0.25 - PY]], 0.02, M('blackMetal'), { bend: 0.05 }); u.add(p); }
  // face frame
  const st = 0.14, y0 = YA + st, y1 = YB - st, hc = 2.52, ht = H1 - 0.24;
  B(xi, XF, H0, H1, YA, y0, wm, { r: 0.006 }); B(xi, XF, H0, H1, y1, YB, wm, { r: 0.006 });
  B(xi, XF, ht, H1, y0, y1, wm, { r: 0.006 }); B(xi, XF, H0, H0 + 0.12, y0, y1); B(xi, XF, hc, hc + 0.09, y0, y1, wm, { r: 0.006 });
  // lower cabinet: two inset shaker doors with small bar pulls near the top rail
  const dw = (y1 - y0 - 0.036) / 2, dh = hc - H0 - 0.12 - 0.024;
  for (const s of [-1, 1]) { const f = cabinetFront(dw, dh, { style: 'shaker', stile: 0.17, pull: 'bar', pullLen: 0.3, pullAt: [0, dh / 2 - 0.085] }); f.rotation.y = PI / 2; f.position.set(XF - 0.072 - PX, H0 + 0.132 + dh / 2, (y0 + y1) / 2 + s * (dw / 2 + 0.006) - PY); u.add(f); }
  B(XF - 0.2, XF - 0.08, H0 + 0.1, hc, YA + T, YB - T);
  // counter board and two shelves
  B(XB + 0.075, xi, hc, hc + 0.07, YA + T, YB - T);
  const sh = [3.9, 5.3]; for (const s of sh) B(XB + 0.075, xi + 0.04, s, s + 0.06, YA + T, YB - T, wm, { r: 0.004 });
  // --- contents: books and a few simple objects (as in the listing photo) ---
  const bays = [hc + 0.07, sh[0] + 0.06, sh[1] + 0.06], xs = XF - 0.42 - PX, ya = YA + T + 0.04, yb = YB - T - 0.04;
  const bk = (yStart, bay, len, hgt, seed) => { const b = books(len, hgt, 0.5, seed); b.rotation.y = PI / 2; b.position.set(xs, bays[bay], yStart - PY); u.add(b); };
  const obj = (o, y, bay, dx = 0) => { o.position.set(xs + dx, bays[bay], y - PY); u.add(o); return o; };
  const cer = M.paint(0xb9b2a6, { rough: 0.55 }), terr = M.paint(0x8a5a2e, { rough: 0.35 }), brz = M('bronze');
  // top bay: books, a jar, a flat book with a small object
  bk(yb, 2, 0.55, 0.82, 11);
  obj(lathe([[0.001, 0], [0.11, 0], [0.16, 0.06], [0.175, 0.3], [0.14, 0.45], [0.075, 0.53], [0.07, 0.6], [0.09, 0.63], [0.001, 0.63]], cer, { seg: 24 }), yb - 0.95, 2);
  obj(box(0.42, 0.07, 0.6, M.paint(0xb5683a, { rough: 0.7 }), { r: 0.008 }), yb - 1.62, 2).position.y = bays[2] + 0.035;
  obj(sphere(0.085, brz, { seg: 16, hseg: 12 }), yb - 1.62, 2).position.y = bays[2] + 0.155;
  // middle bay: a bronze ring sculpture on a block
  obj(box(0.3, 0.09, 0.9, M.paint(0x1d1d1f, { rough: 0.5 }), { r: 0.01 }), (ya + yb) / 2, 1).position.y = bays[1] + 0.045;
  obj(torus(0.36, 0.055, brz, { axis: 'x', seg: 48, rseg: 12 }), (ya + yb) / 2, 1).position.y = bays[1] + 0.09 + 0.41;
  // lower bay: books left, round vase, books with a pyramid book-end right
  bk(yb, 0, 0.42, 0.78, 23);
  obj(lathe([[0.001, 0], [0.09, 0], [0.19, 0.08], [0.23, 0.22], [0.2, 0.36], [0.1, 0.44], [0.065, 0.5], [0.085, 0.53], [0.001, 0.53]], terr, { seg: 24 }), yb - 0.85, 0);
  obj(cyl(0.17, 0.36, M.paint(0x1d1d1f, { rough: 0.45 }), { rTop: 0.004, seg: 4 }), ya + 1.02, 0).rotation.y = PI / 4;
  bk(ya + 0.82, 0, 0.74, 0.8, 37);
  return mergeStatic(u, 'bookcase');
}

// ---------------------------------------------------------------------------------------------------------------------
// Speakeasy
// ---------------------------------------------------------------------------------------------------------------------
// The room is lit only by its own bounce light, and with all four walls lined the stock wallOrange (0xb9591f) inter-reflects to a
// saturated red. The liners use the same material re-tinted a step lighter and less saturated so the room reads burnt orange.
const LINER = 0xc8824c;
let MAP_MAT = null;
/** One shared painted-canvas texture: abstract continents in copper on dark slate (no text), sliced across the five panels. */
function mapMaterial() {
  if (MAP_MAT) return MAP_MAT;
  const tex = canvasTex(1024, 512, (x, W, H) => {
    const R = rng(907); x.fillStyle = '#1f2224'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 5000; i++) { x.globalAlpha = 0.03 + R() * 0.05; x.fillStyle = R() > 0.5 ? '#3a4044' : '#0c0d0e'; const r = 2 + R() * 14; x.beginPath(); x.ellipse(R() * W, R() * H, r, r * (0.3 + R()), R() * 3.14, 0, 6.283); x.fill(); }
    x.globalAlpha = 0.3; x.strokeStyle = '#596064'; x.lineWidth = 1; for (let i = 0; i < 110; i++) { x.beginPath(); const px = R() * W, py = R() * H; x.moveTo(px, py); x.lineTo(px + (R() - 0.5) * 300, py + (R() - 0.5) * 220); x.stroke(); }
    x.globalAlpha = 1;
    const lands = [
      [[0.04, 0.2], [0.1, 0.13], [0.2, 0.1], [0.29, 0.13], [0.33, 0.22], [0.29, 0.3], [0.26, 0.38], [0.23, 0.45], [0.2, 0.5], [0.17, 0.46], [0.14, 0.38], [0.1, 0.33], [0.06, 0.29]],
      [[0.35, 0.08], [0.41, 0.07], [0.42, 0.13], [0.38, 0.18], [0.35, 0.14]],
      [[0.23, 0.53], [0.3, 0.52], [0.35, 0.61], [0.33, 0.72], [0.29, 0.82], [0.27, 0.92], [0.25, 0.8], [0.22, 0.66]],
      [[0.46, 0.18], [0.5, 0.12], [0.56, 0.14], [0.57, 0.22], [0.53, 0.27], [0.5, 0.3], [0.46, 0.28], [0.45, 0.22]],
      [[0.46, 0.34], [0.53, 0.32], [0.58, 0.38], [0.6, 0.48], [0.57, 0.6], [0.54, 0.73], [0.51, 0.7], [0.5, 0.55], [0.45, 0.45]],
      [[0.58, 0.14], [0.68, 0.08], [0.8, 0.1], [0.9, 0.14], [0.94, 0.22], [0.87, 0.3], [0.84, 0.4], [0.79, 0.46], [0.75, 0.4], [0.71, 0.49], [0.66, 0.4], [0.62, 0.36], [0.59, 0.28]],
      [[0.8, 0.63], [0.86, 0.6], [0.91, 0.66], [0.89, 0.75], [0.83, 0.76], [0.79, 0.69]],
    ];
    const gr = x.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#c9906a'); gr.addColorStop(0.5, '#d9b08a'); gr.addColorStop(1, '#b9805a');
    for (const ld of lands) {
      x.beginPath(); const n = ld.length;
      for (let i = 0; i < n; i++) { const a = ld[i], b = ld[(i + 1) % n]; for (let k = 0; k < 6; k++) { const t = k / 6, px = (a[0] + (b[0] - a[0]) * t) * W + (k ? (R() - 0.5) * 16 : 0), py = (a[1] + (b[1] - a[1]) * t) * H + (k ? (R() - 0.5) * 14 : 0); if (i === 0 && k === 0) x.moveTo(px, py); else x.lineTo(px, py); } }
      x.closePath(); x.fillStyle = gr; x.fill();
    }
    for (let i = 0; i < 2600; i++) { x.globalAlpha = 0.03 + R() * 0.05; x.fillStyle = R() > 0.5 ? '#f0d8b8' : '#3a2a20'; const r = 1.5 + R() * 9; x.beginPath(); x.ellipse(R() * W, R() * H, r, r * (0.3 + R()), R() * 3.14, 0, 6.283); x.fill(); }
    x.globalAlpha = 1;
  });
  MAP_MAT = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0 }); MAP_MAT.name = 'mapCanvas';
  return MAP_MAT;
}
/** Five staggered canvas panels on the west wall (x = xf is the finished wall face), facing +X. */
function mapPanels(xf, yHigh, base) {
  const g = new THREE.Group(), pw = 1.45, gap = 0.17, n = 5, tot = n * pw + (n - 1) * gap, band0 = 2.9, bandH = 4.0, mat = mapMaterial(), edge = M.paint(0x141516, { rough: 0.8 });
  const hs = [3.0, 3.55, 3.85, 3.2, 2.7], cs = [4.95, 5.05, 4.9, 4.8, 4.95];
  for (let i = 0; i < n; i++) {
    const yc = yHigh - pw / 2 - i * (pw + gap), h = hs[i], c = cs[i], u0 = i * (pw + gap) / tot, u1 = u0 + pw / tot, v0 = (c - h / 2 - band0) / bandH, v1 = (c + h / 2 - band0) / bandH;
    g.add(box(0.1, h, pw, edge, { at: [xf + 0.05, base + c, yc], cast: false }));
    const geo = new THREE.PlaneGeometry(pw, h); geo.setAttribute('uv', new THREE.Float32BufferAttribute([u0, v1, u1, v1, u0, v0, u1, v0], 2));
    const m = new THREE.Mesh(geo, mat); m.rotation.y = PI / 2; m.position.set(xf + 0.103, base + c, yc); m.castShadow = false; m.receiveShadow = true; g.add(m);
  }
  return g;
}

/** Square counter-height table with a four-way veneer top. */
function pubTable(w, d, h) {
  const g = new THREE.Group(), m = M('espresso'), m2 = M.tint('espresso', 0xb08a6e), tt = 0.13, lg = 0.3, W = w - 0.04, bd = 0.22, hi = W / 2 - bd;
  // border frame + four triangles of veneer meeting at the centre (grain parallel to each outer edge)
  for (const s of [-1, 1]) {
    g.add(box(W, tt, bd, m, { at: [0, h - tt / 2, s * (W / 2 - bd / 2)], r: 0.012, grain: 'x' }));
    g.add(box(bd, tt, W - 2 * bd, m, { at: [s * (W / 2 - bd / 2), h - tt / 2, 0], r: 0.012, grain: 'z' }));
  }
  const tri = (pts, mat, grain) => { const t = slab(pts, tt - 0.004, mat, { grain }); t.position.y = h - tt + 0.002; t.castShadow = false; g.add(t); };
  tri([[-hi, -hi], [hi, -hi], [0, 0]], m2, 'x'); tri([[hi, hi], [-hi, hi], [0, 0]], m2, 'x');
  tri([[hi, -hi], [hi, hi], [0, 0]], m, 'z'); tri([[-hi, hi], [-hi, -hi], [0, 0]], m, 'z');
  g.add(box(W - 0.02, 0.02, W - 0.02, m, { at: [0, h - tt - 0.01, 0] }));
  g.add(legs4(W - 0.16, W - 0.16, h - tt, lg, m, { r: 0.015 }));
  const ap = 0.36, al = W - 0.16 - 2 * lg;
  for (const s of [-1, 1]) {
    g.add(box(al, ap, 0.09, m, { at: [0, h - tt - 0.02 - ap / 2, s * (W / 2 - 0.08 - lg / 2)], grain: 'x' }));
    g.add(box(0.09, ap, al, m, { at: [s * (W / 2 - 0.08 - lg / 2), h - tt - 0.02 - ap / 2, 0], grain: 'z' }));
  }
  return g;
}

/** Counter-height chair, dark frame, taupe seat, slatted back. Built facing +Z, then turned to face the table. */
function counterChair(f) {
  const c = new THREE.Group(), wood = M('espresso'), W = 1.42, Dp = 1.46, SH = 2.0, H = f.h, lg = 0.13;
  const xs = W / 2 - lg / 2, zf = Dp / 2 - lg / 2, zb = -Dp / 2 + lg / 2 + 0.1, yk = SH - 0.05, rake = 0.15;
  const zAt = y => zb - rake * (y - yk) / (H - yk);
  for (const s of [-1, 1]) {
    c.add(box(lg, SH - 0.1, lg, wood, { at: [s * xs, (SH - 0.1) / 2, zf], r: 0.012, grain: 'y' }));
    c.add(box(lg, yk + 0.02, lg, wood, { at: [s * xs, (yk + 0.02) / 2, zb], r: 0.012, grain: 'y' }));
    c.add(beam([s * xs, yk - 0.06, zb], [s * xs, H - 0.02, zAt(H)], lg, lg * 0.85, wood, { r: 0.012 }));
    c.add(beam([s * xs, 0.62, zb], [s * xs, 0.62, zf], 0.07, 0.1, wood, { r: 0.008 }), beam([s * xs, 1.35, zb], [s * xs, 1.35, zf], 0.07, 0.1, wood, { r: 0.008 }));
  }
  c.add(box(W - lg, 0.1, 0.07, wood, { at: [0, 0.8, zf], r: 0.008, grain: 'x' }), box(W - lg, 0.1, 0.07, wood, { at: [0, 0.95, zb], r: 0.008, grain: 'x' }));
  // seat frame + upholstered pad
  c.add(box(W, 0.16, Dp - 0.1, wood, { at: [0, SH - 0.13, 0.05], r: 0.015, grain: 'x' }));
  c.add(cushion(W - 0.08, 0.17, Dp - 0.22, M('leatherTaupe'), { r: 0.07, puff: 0.03, at: [0, SH - 0.06, 0.07] }));
  // back: two rails and five slats following the rake
  const yl = SH + 0.42, yt = H - 0.2, rw = W - lg;
  c.add(box(rw, 0.36, 0.085, wood, { at: [0, yt, zAt(yt)], r: 0.012, grain: 'x', rot: [-rake / (H - yk), 0, 0] }));
  c.add(box(rw, 0.14, 0.07, wood, { at: [0, yl, zAt(yl)], r: 0.01, grain: 'x', rot: [-rake / (H - yk), 0, 0] }));
  for (let i = 0; i < 5; i++) { const x = -rw / 2 + (i + 0.5) * rw / 5; c.add(beam([x, yl + 0.05, zAt(yl + 0.05)], [x, yt - 0.15, zAt(yt - 0.15)], 0.105, 0.04, wood, { r: 0.006 })); }
  c.rotation.y = { S: 0, N: PI, W: PI / 2, E: -PI / 2 }[f.face] ?? 0;
  return G(c);
}

/** Bar cart: honey-oak frame on castors, cultured-marble top, lower shelf, black wire wine rack. */
function barCart(w, d, h) {
  const g = new THREE.Group(), oak = M('oakHoney'), marble = M.tint('tileMarble', 0xe6d8c2, { rough: 0.22 }), bm = M('blackMetal'), W = w - 0.06, Dp = d - 0.06, lg = 0.15, ch = 0.22, tt = 0.11;
  g.add(box(W, tt, Dp, marble, { at: [0, h - tt / 2, 0], r: 0.025 }));
  const lx = W / 2 - 0.05 - lg / 2, lz = Dp / 2 - 0.05 - lg / 2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.add(box(lg, h - tt - ch, lg, oak, { at: [sx * lx, ch + (h - tt - ch) / 2, sz * lz], r: 0.012, grain: 'y' }));
    g.add(cyl(0.035, 0.05, bm, { at: [sx * lx, ch - 0.05, sz * lz], seg: 10 }), box(0.11, 0.1, 0.05, bm, { at: [sx * lx, 0.15, sz * lz], r: 0.01 }));
    g.add(cyl(0.085, 0.07, M('rubberBlack'), { axis: 'z', center: true, at: [sx * lx, 0.085, sz * lz], seg: 18 }));
  }
  for (const s of [-1, 1]) {
    g.add(box(2 * lx - lg, 0.26, 0.07, oak, { at: [0, h - tt - 0.13, s * lz], grain: 'x' }), box(0.07, 0.26, 2 * lz - lg, oak, { at: [s * lx, h - tt - 0.13, 0], grain: 'z' }));
    g.add(box(2 * lx - lg, 0.12, 0.06, oak, { at: [0, 0.62, s * lz], grain: 'x' }), box(0.06, 0.12, 2 * lz - lg, oak, { at: [s * lx, 0.62, 0], grain: 'z' }));
  }
  g.add(box(2 * lx + 0.02, 0.06, 2 * lz + 0.02, oak, { at: [0, 0.6, 0], grain: 'x' }));
  // wire rack: two tiers of four bottles lying front to back
  const rk = new THREE.Group(), rw = 1.24, rd = 0.7, rh = 0.62, wr = 0.012, pitch = rw / 4;
  for (const z of [-rd / 2, rd / 2]) { rk.add(pipe([[-rw / 2, 0, z], [-rw / 2, rh, z], [rw / 2, rh, z], [rw / 2, 0, z], [-rw / 2, 0, z]], wr, bm, { bend: 0.03, caps: false, radial: 6 }));
    for (const y of [0.3]) rk.add(rod([-rw / 2, y, z], [rw / 2, y, z], wr, bm, { seg: 6 }));
    for (let i = 1; i < 4; i++) rk.add(rod([-rw / 2 + i * pitch, 0, z], [-rw / 2 + i * pitch, rh, z], wr * 0.8, bm, { seg: 6 })); }
  for (const x of [-rw / 2, rw / 2]) for (const y of [0, 0.3, rh]) rk.add(rod([x, y, -rd / 2], [x, y, rd / 2], wr, bm, { seg: 6 }));
  const cols = [0x1d3a22, 0x3a1608, 0x23402a, 0x101010, 0x5a2a0c, 0x1d3a22, 0x101010, 0x6a1420], caps = [0x7a1420, 0xb08a3c, 0x1a1a1a, 0x7a1420, 0xb08a3c, 0x1a1a1a, 0xc9c9c9, 0x7a1420];
  for (let t = 0; t < 2; t++) for (let i = 0; i < 4; i++) { const b = bottle('wine', cols[t * 4 + i], { capColor: caps[t * 4 + i], labelColor: [0xe9e2cf, 0xf4f1e8, 0xd9c79a, 0x1a1a1a][(i + t) % 4] });
    b.rotation.x = PI / 2; b.rotation.y = (i * 1.7 + t) % 6.28; b.position.set(-rw / 2 + (i + 0.5) * pitch, 0.142 + t * 0.3, -0.47); rk.add(b); }
  rk.position.set(-W / 2 + 0.16 + rw / 2, h, -0.02); g.add(rk);
  // a few glasses beside the rack, bottles and a shaker on the lower shelf
  const gx = W / 2 - 0.26; for (const [x, z, kd] of [[gx, 0.3, 'rocks'], [gx - 0.02, -0.05, 'rocks'], [gx + 0.02, -0.4, 'highball']]) { const q = glassware(kd); q.position.set(x, h, z); g.add(q); }
  const sy = 0.63; for (const [x, z, kd, col] of [[-0.6, -0.1, 'spirit', 0x7a3f12], [-0.2, 0.12, 'square', 0xb9812e], [0.2, -0.15, 'tall', 0xe8e4d8], [0.58, 0.1, 'stubby', 0x23402a]]) { const b = bottle(kd, col, { opacity: 0.95 }); b.position.set(x, sy, z); g.add(b); }
  { const q = glassware('shaker'); q.position.set(0.85, sy, -0.2); g.add(q); }
  return g;
}

/** Low brass pendant. y = 0 is the bottom rim of the shade; the cord runs up to the ceiling `drop` above. */
function pendant(h, drop) {
  const g = new THREE.Group(), br = M('brass'), inner = M.paint(0xf3e9d2, { rough: 0.5 });
  g.add(lathe([[0.33, 0], [0.335, 0.03], [0.3, 0.2], [0.21, 0.42], [0.1, 0.56], [0.055, 0.62], [0.05, 0.86], [0.03, 0.9], [0.022, h], [0.001, h]], br, { seg: 40 }));
  g.add(lathe([[0.001, 0.6], [0.05, 0.6], [0.095, 0.545], [0.2, 0.41], [0.29, 0.195], [0.322, 0.02], [0.33, 0]], inner, { seg: 40, cast: false }));
  g.add(cyl(0.045, 0.14, M('porcelain'), { at: [0, 0.44, 0], seg: 14, cast: false }), sphere(0.1, M('light'), { at: [0, 0.34, 0], seg: 18, hseg: 12, cast: false }));
  g.add(cyl(0.012, drop - h, M('plasticBlack'), { at: [0, h, 0], seg: 8 }));
  g.add(lathe([[0.012, drop - 0.12], [0.06, drop - 0.1], [0.2, drop - 0.03], [0.21, drop]], br, { seg: 28 }));
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Bedrooms
// ---------------------------------------------------------------------------------------------------------------------
/** Sleeping pillow / sham leaning against the headboard plane (z = zBack), resting on y = yBase. */
function leanPillow(w, hgt, t, mat, x, yBase, zBack, lean, yaw = 0) {
  const p = softBack(w, hgt, t, mat, lean, { r: t * 0.47, puff: t * 0.32, dens: 8 }); p.position.set(x, yBase, zBack); p.rotation.y = yaw; return p;
}

/** Full bed with a tall navy tufted wing headboard (at -Z), navy rails and footboard, white + navy bedding. */
function navyBed(w, d, h) {
  const g = new THREE.Group(), nv = M('velvetNavy'), wh = M('bedding'), nb = M('beddingNavy'), z0 = -d / 2, z1 = d / 2, HT = 0.32, zh = z0 + HT;
  // headboard: tufted panel between two wings
  g.add(cushion(w - 0.5, h - 1.25, HT, nv, { r: 0.07, puff: 0, puffSides: 0.035, dens: 10, tuft: { nx: 7, nz: 5, depth: 0.05, face: 'z', br: 0.032 }, at: [0, 1.25, z0 + HT / 2] }));
  g.add(box(w - 0.5, 1.3, 0.2, nv, { at: [0, 0.65, z0 + 0.12] }));
  for (const s of [-1, 1]) g.add(cushion(0.24, h - 0.3, 0.72, nv, { r: 0.08, puff: 0.01, at: [s * (w / 2 - 0.12), 0.3, z0 + 0.36] }));
  // upholstered rails + footboard on short block legs
  const ry0 = 0.36, ry1 = 1.22;
  for (const s of [-1, 1]) g.add(cushion(0.19, ry1 - ry0, d - 0.72 - 0.2, nv, { r: 0.06, puff: 0.004, at: [s * (w / 2 - 0.1), ry0, (z0 + 0.72 + z1 - 0.2) / 2] }));
  g.add(cushion(w, ry1 - ry0 + 0.06, 0.2, nv, { r: 0.07, puff: 0.004, at: [0, ry0, z1 - 0.1] }));
  for (const sx of [-1, 1]) for (const sz of [z0 + 0.5, z1 - 0.14]) g.add(box(0.2, ry0 + 0.02, 0.2, M('blackWood'), { at: [sx * (w / 2 - 0.14), (ry0 + 0.02) / 2, sz], r: 0.015 }));
  g.add(box(w - 0.4, 0.12, d - HT - 0.5, nv, { at: [0, 0.98, (zh + z1 - 0.3) / 2], cast: false }));
  // mattress (54 x 75 in) + fitted sheet
  const mw = 4.5, ml = 6.25, mt = 0.86, my = 1.04, mz = zh + 0.03 + ml / 2, top = my + mt;
  g.add(cushion(mw, mt, ml, wh, { r: 0.13, puff: 0.03, welt: true, at: [0, my, mz] }));
  // white duvet with side and foot drops, navy turn-down band and a navy throw across the foot
  const dz0 = zh + 1.75, dz1 = z1 - 0.26, dl = dz1 - dz0;
  g.add(cushion(mw + 0.06, 0.26, dl, wh, { r: 0.12, puff: 0.05, at: [0, top - 0.1, (dz0 + dz1) / 2] }));
  for (const s of [-1, 1]) g.add(cushion(0.13, 0.78, dl - 0.05, wh, { r: 0.06, puff: 0, puffSides: 0.01, at: [s * (mw / 2 + 0.03), top - 0.68, (dz0 + dz1) / 2] }));
  g.add(cushion(mw + 0.12, 0.74, 0.13, wh, { r: 0.06, puff: 0, at: [0, top - 0.64, dz1 - 0.02] }));
  g.add(cushion(mw + 0.1, 0.1, 0.85, nb, { r: 0.045, puff: 0.02, at: [0, top + 0.13, dz0 + 0.44] }));
  g.add(cushion(mw + 0.16, 0.1, 1.35, nb, { r: 0.045, puff: 0.02, at: [0, top + 0.14, dz1 - 1.0] }));
  for (const s of [-1, 1]) g.add(cushion(0.1, 0.62, 1.33, nb, { r: 0.045, puff: 0, at: [s * (mw / 2 + 0.115), top - 0.4, dz1 - 1.0] }));
  // pillows: two white sleeping pillows, two navy shams, one small accent
  for (const s of [-1, 1]) {
    g.add(leanPillow(2.05, 1.45, 0.42, wh, s * 1.1, top - 0.02, zh + 0.02, 0.32, s * 0.03));
    g.add(leanPillow(1.85, 1.3, 0.4, nb, s * 1.02, top - 0.02, zh + 0.5, 0.42, -s * 0.05));
  }
  g.add(leanPillow(1.55, 0.85, 0.34, M.tint('bedding', 0xb9ae9c), 0.05, top - 0.02, zh + 1.0, 0.5, 0.04));
  return g;
}

function whiteNightstand(w, d, h) {
  return caseGoods(w - 0.08, d - 0.08, h, [{ cells: [{ type: 'drawer' }, { type: 'drawer' }] }], { mat: M('cabWhite'), style: 'slab', pull: 'bar', pullMat: M('brass'), pullLen: 0.5, legs: 0.36, legMat: M('brass'), legRound: true, top: { t: 0.07, over: 0.015 }, gap: 0.02 });
}

/** White writing desk with a raised shelf along its back (+Z); the user sits on the -Z side. */
function hutchDesk(w, d, h) {
  const g = new THREE.Group(), wm = M('cabWhite'), W = w - 0.06, Dp = d - 0.06, dh = 2.5, tt = 0.09, lg = 0.15, zb = Dp / 2;
  g.add(box(W, tt, Dp, wm, { at: [0, dh - tt / 2, 0], r: 0.015 }));
  g.add(legs4(W - 0.06, Dp - 0.06, dh - tt, lg, wm, { r: 0.01 }));
  const ap = 0.36, ay = dh - tt - ap / 2;
  g.add(box(W - 0.06 - 2 * lg, ap, 0.06, wm, { at: [0, ay, zb - 0.03 - lg / 2] }));
  for (const s of [-1, 1]) g.add(box(0.06, ap, Dp - 0.06 - 2 * lg, wm, { at: [s * (W / 2 - 0.03 - lg / 2), ay, 0] }));
  const fw = (W - 0.06 - 2 * lg - 0.03) / 2;                                 // two drawers on the user side
  for (const s of [-1, 1]) { const f = cabinetFront(fw, ap - 0.03, { style: 'slab', pull: 'bar', pullLen: 0.45, pullMat: M('steel') }); f.rotation.y = PI; f.position.set(s * (fw / 2 + 0.008), ay, -zb + 0.03 + lg / 2 + 0.03); g.add(f); }
  g.add(box(W - 0.3, ap - 0.02, Dp - 0.5, wm, { at: [0, ay, 0.1], cast: false }));
  // hutch: uprights, a mid shelf and the top shelf
  const hd = 0.7, hz = zb - hd / 2, hy0 = dh, hy1 = h, ut = 0.06;
  for (const x of [-W / 2 + ut / 2, -W / 6, W / 6, W / 2 - ut / 2]) g.add(box(ut, hy1 - hy0 - ut, hd, wm, { at: [x, (hy0 + hy1 - ut) / 2, hz], r: 0.006 }));
  g.add(box(W, ut, hd + 0.02, wm, { at: [0, hy1 - ut / 2, hz - 0.01], r: 0.01 }));
  g.add(box(W - ut, 0.05, hd - 0.04, wm, { at: [0, hy0 + 0.72, hz + 0.01] }));
  g.add(box(W - ut, hy1 - hy0 - ut, 0.03, wm, { at: [0, (hy0 + hy1 - ut) / 2, zb - 0.015], cast: false }));
  return g;
}

/** White leather swivel chair on a chrome five-star base. Faces +Z. */
function swivelChair(w, d, h, mat) {
  const g = new THREE.Group(), cr = M('chrome'), lea = mat || M('leatherWhite'), rs = Math.min(w, d) / 2 - 0.1, sh = 1.28;
  for (let i = 0; i < 5; i++) { const a = i * 2 * PI / 5 + 0.31, cx = Math.sin(a) * rs, cz = Math.cos(a) * rs;
    g.add(beam([0, 0.42, 0], [cx, 0.26, cz], 0.1, 0.07, cr, { r: 0.02 }));
    const cg = new THREE.Group(); cg.position.set(cx, 0, cz); cg.rotation.y = a + 0.6;
    cg.add(cyl(0.025, 0.12, cr, { at: [0, 0.16, 0], seg: 8 }), box(0.12, 0.1, 0.1, M('plasticBlack'), { at: [0, 0.13, 0], r: 0.03 }));
    for (const s of [-1, 1]) cg.add(cyl(0.09, 0.035, M('rubberBlack'), { axis: 'x', center: true, at: [s * 0.05, 0.09, 0.02], seg: 16 }));
    g.add(cg); }
  g.add(cyl(0.11, 0.14, cr, { at: [0, 0.35, 0], seg: 16 }), cyl(0.075, 0.5, M('plasticBlack'), { at: [0, 0.45, 0], seg: 14 }), cyl(0.045, sh - 0.9, cr, { at: [0, 0.9, 0], seg: 12 }));
  g.add(box(0.7, 0.07, 0.8, M('plasticBlack'), { at: [0, sh - 0.04, 0], r: 0.02 }));
  const sw = w - 0.5, sd = d - 0.22;
  g.add(cushion(sw, 0.3, sd, lea, { r: 0.12, puff: 0.05, welt: true, at: [0, sh, 0.06] }));
  // ribbed back: four horizontal channels, reclined a little
  const bk = new THREE.Group(), n = 4, bh = (h - sh - 0.22) / n; bk.position.set(0, sh + 0.2, -sd / 2 + 0.27); bk.rotation.x = -0.14;
  for (let i = 0; i < n; i++) bk.add(cushion(sw - 0.06 - (i === n - 1 ? 0.08 : 0), bh + 0.03, 0.26, lea, { r: 0.1, puff: 0.004, puffSides: 0.025, at: [0, i * bh, 0] }));
  bk.add(box(sw - 0.3, n * bh - 0.3, 0.04, M('plasticWhite'), { at: [0, n * bh / 2, -0.125], r: 0.015 }));
  g.add(bk);
  for (const s of [-1, 1]) {                                                 // loop arms with leather pads
    const x = s * (sw / 2 + 0.13);
    g.add(pipe([[x - s * 0.2, sh - 0.02, 0.38], [x, sh - 0.02, 0.38], [x, sh + 0.72, 0.36], [x, sh + 0.72, -0.42], [x, sh + 0.15, -0.5], [x - s * 0.2, sh + 0.15, -0.5]], 0.032, cr, { bend: 0.12 }));
    g.add(cushion(0.15, 0.07, 0.72, lea, { r: 0.03, puff: 0.006, at: [x, sh + 0.745, -0.03] }));
  }
  return g;
}

/** Queen sleigh bed in dark cherry: tall scrolled headboard at -Z, low scrolled footboard at +Z, storage drawers in the rails. */
function sleighBed(w, d, h, wood) {
  const g = new THREE.Group(), z0 = -d / 2, z1 = d / 2, W = w - 0.04, pw = 0.27, dark = M.tint('walnutDark', 0x4a342c);
  // headboard: boards following an S curve that rolls back at the top, between two shaped posts, with a round top rail
  const hc = smoothOutline([[z0 + 0.5, 0], [z0 + 0.48, 1.4], [z0 + 0.39, 2.5], [z0 + 0.24, 3.3], [z0 + 0.16, h - 0.2]], 24, false);
  for (const s of [-1, 1]) g.add(prof(ribbon(hc, 0.2), pw, wood, { x: s * (W / 2 - pw / 2), bevel: 0.015 }));
  const hb = smoothOutline([[z0 + 0.48, 1.35], [z0 + 0.39, 2.5], [z0 + 0.24, 3.3], [z0 + 0.16, h - 0.24]], 5, false);
  for (let i = 0; i < hb.length - 1; i++) g.add(plank(hb[i], hb[i + 1], W - 2 * pw + 0.02, 0.1, wood));
  g.add(cyl(0.15, W, wood, { axis: 'x', center: true, at: [0, h - 0.15, z0 + 0.155], seg: 20 }));
  // footboard: drawer panel below, short rolled board above
  const fh = 2.25, fc = smoothOutline([[z1 - 0.34, 0], [z1 - 0.33, 1.3], [z1 - 0.24, 1.85], [z1 - 0.12, fh - 0.12]], 14, false);
  for (const s of [-1, 1]) g.add(prof(ribbon(fc, 0.2), pw, wood, { x: s * (W / 2 - pw / 2), bevel: 0.015 }));
  const fb = smoothOutline([[z1 - 0.33, 1.42], [z1 - 0.25, 1.82], [z1 - 0.12, fh - 0.14]], 2, false);
  for (let i = 0; i < fb.length - 1; i++) g.add(plank(fb[i], fb[i + 1], W - 2 * pw + 0.02, 0.1, wood));
  g.add(cyl(0.12, W, wood, { axis: 'x', center: true, at: [0, fh - 0.11, z1 - 0.12], seg: 18 }));
  // rails with drawers (two per side, two in the footboard), recessed dark plinth
  const ry0 = 0.26, ry1 = 1.46, rz0 = z0 + 0.58, rz1 = z1 - 0.42, rl = rz1 - rz0, pm = M.paint(0x1b1b1c, { rough: 0.45, metal: 0.5 });
  g.add(bx(-W / 2 + 0.24, W / 2 - 0.24, 0, ry0, rz0, rz1 + 0.05, dark, { cast: false }));
  for (const s of [-1, 1]) {
    g.add(box(0.1, ry1 - ry0, rl, wood, { at: [s * (W / 2 - 0.19), (ry0 + ry1) / 2, (rz0 + rz1) / 2], grain: 'z' }));
    for (const k of [0, 1]) { const fw = rl / 2 - 0.12, f = cabinetFront(fw, ry1 - ry0 - 0.2, { mat: wood, style: 'shaker', stile: 0.13, pull: 'bar', pullLen: 0.7, pullMat: pm, grain: 'x' });
      f.rotation.y = s * PI / 2; f.position.set(s * (W / 2 - 0.14), (ry0 + ry1) / 2 - 0.02, rz0 + (k + 0.5) * rl / 2); g.add(f); }
  }
  g.add(box(W - 2 * pw + 0.02, ry1 - ry0, 0.1, wood, { at: [0, (ry0 + ry1) / 2, z1 - 0.39], grain: 'x' }));
  for (const k of [-1, 1]) { const fw = (W - 2 * pw) / 2 - 0.1, f = cabinetFront(fw, ry1 - ry0 - 0.2, { mat: wood, style: 'shaker', stile: 0.13, pull: 'bar', pullLen: 0.7, pullMat: pm, grain: 'x' }); f.position.set(k * (fw / 2 + 0.04), (ry0 + ry1) / 2 - 0.02, z1 - 0.345); g.add(f); }
  g.add(bx(-W / 2 + 0.22, W / 2 - 0.22, ry0, ry1 - 0.02, rz0, rz1, dark, { cast: false }));
  // mattress (60 x 80 in), light bedding
  const wh = M('bedding'), gy = M.tint('bedding', 0xc9c4bd), mw = 4.96, ml = 6.44, mt = 0.95, my = ry1 - 0.04, zh = z0 + 0.6, mz = zh + ml / 2, top = my + mt;
  g.add(cushion(mw, mt, ml, wh, { r: 0.13, puff: 0.03, welt: true, at: [0, my, mz] }));
  const cz0 = zh + 1.5, cz1 = zh + ml - 0.02;
  g.add(cushion(mw + 0.06, 0.16, cz1 - cz0, gy, { r: 0.075, puff: 0.03, dens: 6, tuft: { nx: 9, nz: 12, depth: 0.012, buttons: false, stagger: false, r: 0.2 }, at: [0, top - 0.04, (cz0 + cz1) / 2] }));
  for (const s of [-1, 1]) g.add(cushion(0.09, 0.5, cz1 - cz0 - 0.04, gy, { r: 0.04, puff: 0, at: [s * (mw / 2 + 0.03), top - 0.42, (cz0 + cz1) / 2] }));
  // white comforter folded across the foot, spilling over the footboard side
  g.add(cushion(mw + 0.12, 0.42, 2.3, wh, { r: 0.2, puff: 0.1, tuft: { nx: 4, nz: 2, depth: 0.05, buttons: false, r: 0.5 }, at: [0, top + 0.06, cz1 - 1.2] }));
  for (const s of [-1, 1]) g.add(cushion(0.2, 0.7, 2.2, wh, { r: 0.09, puff: 0, puffSides: 0.02, at: [s * (mw / 2 + 0.02), top - 0.4, cz1 - 1.2] }));
  // pillows: two white, two striped-grey shams, one accent
  for (const s of [-1, 1]) {
    g.add(leanPillow(2.2, 1.5, 0.44, wh, s * 1.2, top - 0.02, zh - 0.08, 0.36, s * 0.04));
    g.add(leanPillow(1.9, 1.45, 0.42, M.tint('bedding', 0xb3aca4), s * 1.12, top - 0.02, zh + 0.42, 0.44, -s * 0.06));
  }
  g.add(leanPillow(1.4, 1.2, 0.38, M.tint('fabricBeige', 0xcbb894), -0.1, top - 0.02, zh + 0.95, 0.5, 0.25));
  return g;
}

/** Dark-wood nightstand: one drawer, open shelf below. Front faces +Z. */
function shelfNightstand(w, d, h, wood) {
  const g = new THREE.Group(), W = w - 0.08, Dp = d - 0.08, lg = 0.13, tt = 0.08, dh = 0.5;
  g.add(box(W, tt, Dp, wood, { at: [0, h - tt / 2, 0], r: 0.015, grain: 'x' }));
  g.add(legs4(W - 0.08, Dp - 0.08, h - tt, lg, wood, { r: 0.01 }));
  g.add(box(W - 0.2, dh, Dp - 0.2, wood, { at: [0, h - tt - dh / 2, -0.02], grain: 'x' }));
  { const f = cabinetFront(W - 0.08 - 2 * lg - 0.02, dh - 0.06, { mat: wood, style: 'slab', pull: 'knob', pullAt: [0, 0], pullMat: M.paint(0x1b1b1c, { rough: 0.45, metal: 0.5 }), grain: 'x' }); f.position.set(0, h - tt - dh / 2, Dp / 2 - 0.04 - lg / 2 - 0.02); g.add(f); }
  g.add(box(W - 0.14, 0.06, Dp - 0.14, wood, { at: [0, 0.5, 0], grain: 'x' }));
  return g;
}

/** Small dark-wood writing desk; back at -Z (kept `inset` clear of the wall plane), knee space toward +Z. */
function writingDesk(w, d, h, wood, inset) {
  const g = new THREE.Group(), W = w - 0.06, zb = -d / 2 + inset, zf = d / 2 - 0.03, Dp = zf - zb, zc = (zb + zf) / 2, tt = 0.09, lg = 0.16, ap = 0.4, ay = h - tt - ap / 2;
  g.add(box(W, tt, Dp, wood, { at: [0, h - tt / 2, zc], r: 0.018, grain: 'x' }));
  const legs = legs4(W - 0.1, Dp - 0.1, h - tt, lg, wood, { r: 0.012 }); legs.position.z = zc; g.add(legs);
  g.add(box(W - 0.1 - 2 * lg, ap, 0.06, wood, { at: [0, ay, zb + 0.05 + lg / 2], grain: 'x' }));
  for (const s of [-1, 1]) g.add(box(0.06, ap, Dp - 0.1 - 2 * lg, wood, { at: [s * (W / 2 - 0.05 - lg / 2), ay, zc], grain: 'z' }));
  const tw = W - 0.1 - 2 * lg, pm = M.paint(0x8a8378, { rough: 0.35, metal: 1 });
  for (const [x, fw] of [[-tw / 2 + tw * 0.14, tw * 0.28 - 0.02], [0, tw * 0.44 - 0.02], [tw / 2 - tw * 0.14, tw * 0.28 - 0.02]]) { const f = cabinetFront(fw, ap - 0.04, { mat: wood, style: 'slab', pull: 'knob', pullAt: [0, 0], pullMat: pm, grain: 'x' }); f.position.set(x, ay, zf - 0.05 - lg / 2 - 0.035); g.add(f); }
  g.add(box(tw, ap - 0.02, Dp - 0.5, wood, { at: [0, ay, zc - 0.05], cast: false }));
  return g;
}

/** White five-blade ceiling fan with an integrated light. Origin on the ceiling plane. */
function ceilingFan() {
  const g = new THREE.Group(), wm = M('trim');
  g.add(lathe([[0.04, -0.2], [0.1, -0.17], [0.2, -0.06], [0.22, 0]], wm, { seg: 28, cast: false }));
  g.add(cyl(0.035, 0.34, wm, { at: [0, -0.5, 0], seg: 12 }));
  g.add(lathe([[0.001, -0.96], [0.27, -0.96], [0.4, -0.87], [0.45, -0.72], [0.4, -0.56], [0.2, -0.48], [0.04, -0.46]], wm, { seg: 36 }));
  g.add(lathe([[0.001, -1.045], [0.16, -1.04], [0.25, -1.0], [0.28, -0.955]], M('acrylic'), { seg: 32, cast: false }));
  g.add(cyl(0.2, 0.012, M('light'), { at: [0, -1.056, 0], seg: 28, cast: false }));
  const outline = [[0.3, -0.17], [0.9, -0.24], [1.75, -0.24], [2.05, -0.19], [2.16, -0.08], [2.16, 0.08], [2.05, 0.19], [1.75, 0.24], [0.9, 0.24], [0.3, 0.17]];
  for (let i = 0; i < 5; i++) {
    const arm = new THREE.Group(); arm.rotation.y = i * 2 * PI / 5 + 0.4;
    const b = slab(outline, 0.022, wm, { bevel: 0.004, noAO: true }); b.rotation.x = 0.2; b.position.y = -0.74; arm.add(b);   // thin blades: kept out of the AO pass (they smudge the ceiling)
    arm.add(box(0.5, 0.03, 0.12, wm, { at: [0.52, -0.745, 0], rot: [0.2, 0, 0] }));
    g.add(arm);
  }
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Lower bath fixtures
// ---------------------------------------------------------------------------------------------------------------------
/** Alcove tub: origin at the centre of its footprint on the floor, apron on +Z, drain end at +X. */
function alcoveTub(len, dep, hgt) {
  const g = new THREE.Group(), ac = M('acrylic'), rim = 0.2, fr = 0.3, rt = 0.1;
  g.add(bx(-len / 2, len / 2, hgt - rt, hgt, dep / 2 - fr, dep / 2, ac, { r: 0.03 }), bx(-len / 2, len / 2, hgt - rt, hgt, -dep / 2, -dep / 2 + rim, ac));
  for (const s of [-1, 1]) g.add(bx(s * (len / 2 - rim), s * len / 2, hgt - rt, hgt, -dep / 2 + rim, dep / 2 - fr, ac));
  g.add(bx(-len / 2, len / 2, 0, hgt - rt + 0.01, dep / 2 - 0.11, dep / 2 - 0.03, ac, { r: 0.02 }));
  const hx = len / 2 - rim, hz = (dep - rim - fr) / 2, cz = (rim - fr) / 2;
  g.add(loft([rrRing(hx + 0.005, hz + 0.005, 0.3, hgt - 0.004, 8, 0, cz), rrRing(hx - 0.04, hz - 0.035, 0.3, hgt - 0.14, 8, 0, cz), rrRing(hx - 0.2, hz - 0.13, 0.3, 0.6, 8, 0, cz), rrRing(hx - 0.42, hz - 0.26, 0.24, 0.38, 8, 0, cz), rrRing(0.02, 0.02, 0.01, 0.37, 8, 0, cz)], ac, { crease: 1.0 }));
  g.add(cyl(0.08, 0.012, M('chrome'), { at: [hx - 0.75, 0.375, cz], seg: 16, cast: false }));
  g.add(cyl(0.1, 0.02, M('chrome'), { axis: 'x', at: [hx - 0.27, 1.05, cz], seg: 16, cast: false }));
  return g;
}

/** Two-piece elongated toilet. Tank back at z = 0, bowl toward +Z; origin on the floor. */
function toilet() {
  const g = new THREE.Group(), pc = M('porcelain'), c = 1.42;
  g.add(loft([ovalRing(0.36, 0.6, 0, 1.3), ovalRing(0.38, 0.64, 0.5, 1.32), ovalRing(0.46, 0.78, 0.95, 1.4), ovalRing(0.56, 0.9, 1.2, c), ovalRing(0.585, 0.925, 1.26, c), ovalRing(0.575, 0.915, 1.3, c),
    ovalRing(0.45, 0.78, 1.3, c), ovalRing(0.37, 0.64, 1.08, c), ovalRing(0.15, 0.26, 0.82, c - 0.05), ovalRing(0.004, 0.004, 0.82, c - 0.05)], pc, { crease: 0.9 }));
  g.add(box(0.86, 1.22, 0.8, pc, { at: [0, 0.61, 0.44], r: 0.09 }));
  g.add(box(1.4, 1.08, 0.58, pc, { at: [0, 1.2 + 0.54, 0.31], r: 0.07 }), box(1.46, 0.09, 0.64, pc, { at: [0, 2.325, 0.32], r: 0.035 }));
  g.add(cyl(0.065, 0.02, M('chrome'), { at: [0, 2.37, 0.32], seg: 16, cast: false }));
  const pl = (hw, hl, cz) => ovalRing(hw, hl, 0, cz, 40).map(p => [p[0], p[2]]);
  const seat = slab(pl(0.56, 0.9, c), 0.045, M('plasticWhite'), { bevel: 0.012 }); seat.position.y = 1.305; g.add(seat);
  const lid = slab(pl(0.545, 0.885, c), 0.05, M('plasticWhite'), { bevel: 0.02 }); lid.position.y = 1.352; g.add(lid);
  g.add(box(0.8, 0.07, 0.12, M('plasticWhite'), { at: [0, 1.37, 0.6], r: 0.02 }));
  for (const s of [-1, 1]) g.add(cyl(0.03, 0.02, M('plasticWhite'), { at: [s * 0.3, 0.3, 0.75], seg: 10, axis: 'x', center: true }));
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
export function build(world) {
  const { D, groups } = world, L = D.LZ, low = groups.lower, CEIL = D.heights.lower_ceiling_finished;
  const cherry = M.tint('walnutDark', 0x6e4638), esp = M('espresso');

  // ---- family room ----------------------------------------------------------------------------------------------------
  register('sect', (f, w, d) => sectional(w, d));
  register('tv', f => { const t = wallTV(75, 0.46); t.position.set(0, f.h / 2, 0.03); return G(t); });   // the plan puts the set 0.43 ft off the wall: articulating mount
  register('console', (f, w, d) => mediaConsole(w, d, f.h));
  register('sub', (f, w, d) => subwoofer(w, d, f.h));
  register('massage', (f, w, d) => massageChair(w, d, f.h));
  register('ctable', (f, w, d) => coffeeTable(w, d, f.h));

  // ---- the bookcase door ----------------------------------------------------------------------------------------------
  { const pivot = new THREE.Group(); pivot.name = 'bookcasePivot'; pivot.position.set(BC.PX, L, BC.PY); pivot.add(bookcaseUnit()); pivot.userData.dynamic = true;
    low.add(pivot); if (world.dynamic) world.dynamic.bookcase = pivot;
    world.tick.push(() => { pivot.rotation.y = BC.SIGN * (world.anim.bookcase || 0) * BC.ANGLE; }); }

  // ---- speakeasy ------------------------------------------------------------------------------------------------------
  { const or = M.tint('wallOrange', LINER), t = 0.03, o = { cast: false }, x0 = 0.89, x1 = 10.06, y0 = 0.89, y1 = 14.38;
    low.add(pb(x0, y0, x0 + t, y1, L, L + CEIL, or, o), pb(x0 + t, y0, x1 - t, y0 + t, L, L + CEIL, or, o), pb(x0 + t, y1 - t, x1 - t, y1, L, L + CEIL, or, o));
    low.add(pb(x1 - t, y0, x1, 9.33, L, L + CEIL, or, o), pb(x1 - t, 12.18, x1, y1, L, L + CEIL, or, o), pb(x1 - t, 9.33, x1, 12.18, L + 6.8, L + CEIL, or, o));
    low.add(mapPanels(x0 + t, 10.95, L)); }
  register('stable', (f, w, d) => pubTable(w, d, f.h));
  register(['stool_s0', 'stool_s1', 'stool_s2', 'stool_s3'], f => counterChair(f));
  register('barcart', (f, w, d) => barCart(w, d, f.h));
  register('spend', f => pendant(f.h, world.preview ? 2.2 : L + CEIL - f.z0));

  // ---- Bedroom 2 ------------------------------------------------------------------------------------------------------
  register('bed', (f, w, d) => navyBed(w, d, f.h));
  register('nstand', (f, w, d) => whiteNightstand(w, d, f.h));
  register('kdesk', (f, w, d) => hutchDesk(w, d, f.h));
  register('kchair', (f, w, d) => swivelChair(w, d, f.h));
  register('kdress', (f, w, d) => { const c = caseGoods(d - 0.06, w - 0.08, f.h, [0, 1, 2].map(() => ({ cells: [{ type: 'drawer' }, { type: 'drawer' }] })), { mat: M('blackWood'), style: 'shaker', pull: 'bar', pullLen: 0.55, pullMat: M('steel'), legs: 0.22, top: { t: 0.08, over: 0.02 }, gap: 0.02 }); c.rotation.y = PI / 2; return G(c); });
  { const { h } = tvSize(50), tv = wallTV(50, 0.06); tv.position.set(47.5, L + 4.4 + 0.025 + h / 2, 14.38 - 0.06); low.add(tv); }
  low.add(put(ceilingFan(), 46.5, L + CEIL, 7.6));
  low.add(pb(39.62, 0.89, 53.35, 2.05, L + 7.2, L + CEIL, M('wall')));                            // duct soffit over the bed wall (listing photo)

  // ---- Bedroom 3 ------------------------------------------------------------------------------------------------------
  register('sbed', (f, w, d) => { const b = sleighBed(w, d, f.h, cherry); b.rotation.y = PI; return G(b); });   // headboard on the +Z (y = 33.7) side
  register('b3ns', (f, w, d) => { const n = shelfNightstand(w, d, f.h, cherry); n.rotation.y = PI; return G(n); });
  register('b3dr', (f, w, d) => { const c = caseGoods(d - 0.06, w - 0.08, f.h, [0, 1].map(() => ({ cells: [{ type: 'drawer', h: 0.8 }, { type: 'drawer' }, { type: 'drawer', h: 1.1 }] })), { mat: cherry, style: 'shaker', pull: 'bar', pullLen: 0.6, pullMat: M.paint(0x1b1b1c, { rough: 0.45, metal: 0.5 }), legs: 0.2, top: { t: 0.09, over: 0.02 }, gap: 0.02 }); c.rotation.y = -PI / 2; return G(c); });
  register('b3desk', (f, w, d) => writingDesk(w, d, f.h, esp, 0.15));                             // the rectangle reaches 0.11 ft into the wall: desk kept clear of it
  { const tv = wallTV(55, 0.06); tv.rotation.y = PI; tv.position.set(44.7, L + 4.8, 23.31 + 0.06); low.add(tv); }
  low.add(put(ceilingFan(), 44.4, L + CEIL, 28.5));

  // ---- lower bath -----------------------------------------------------------------------------------------------------
  low.add(lowerBath(L, CEIL));
}

/** Tub / shower alcove, toilet, vanity with round mirror. World coordinates (plan x, plan y -> z); base = lower floor Y. */
function lowerBath(L, CEIL) {
  const g = new THREE.Group(), bm = M('blackMetal'), X0 = 31.63, X1 = 36.56, Y0 = 0.89, YT = 3.5, tile = M('tileShower'), TH = 1.62;
  const P = (x, y, h) => [x, L + h, y];
  // --- tub alcove: tub, tiled surround to the soffit, soffit, rod and curtain, valve, spout and shower head
  const tub = alcoveTub(X1 - X0 - 0.02, YT - Y0 - 0.01, TH); tub.position.set((X0 + X1) / 2, L, (Y0 + YT) / 2); g.add(tub);
  const SO = 7.0;
  g.add(pb(X0, Y0, X1, Y0 + 0.035, L + TH - 0.02, L + SO, tile, { cast: false }), pb(X0, Y0 + 0.035, X0 + 0.035, YT + 0.1, L + TH - 0.02, L + SO, tile, { cast: false }), pb(X1 - 0.035, Y0 + 0.035, X1, YT + 0.1, L + TH - 0.02, L + SO, tile, { cast: false }));
  for (const x of [X0, X1 - 0.035]) g.add(pb(x, YT + 0.1, x + 0.035, YT + 0.13, L, L + SO, M('trim'), { cast: false }), pb(x, YT - 0.02, x + 0.035, YT + 0.1, L, L + TH - 0.02, tile, { cast: false }));
  g.add(pb(X0, Y0, X1, YT + 0.12, L + SO, L + CEIL, M('wall')));
  const RH = 6.55, ry = YT + 0.07;
  g.add(rod(P(X0, ry, RH), P(X1, ry, RH), 0.04, bm, { seg: 12 }));
  for (const x of [X0 + 0.02, X1 - 0.02]) g.add(cyl(0.085, 0.04, bm, { axis: 'x', center: true, at: P(x, ry, RH), seg: 14 }));
  const cw = 3.35, cx0 = X0 + 0.08, cur = drape(cw, RH - 0.5, M.paint(0xf4f2ec, { rough: 0.9, side: THREE.DoubleSide }), { folds: 13, amp: 0.085 });
  cur.position.set(cx0 + cw / 2, L + RH - 0.07, ry + 0.02); g.add(cur);
  for (let i = 0; i < 12; i++) g.add(torus(0.06, 0.012, M('chrome'), { axis: 'x', at: P(cx0 + 0.12 + i * (cw - 0.24) / 11, ry, RH - 0.02), seg: 14, rseg: 6, cast: false }));
  const vx = X1 - 0.035, vy = (Y0 + YT) / 2 - 0.1;                                              // plumbing on the east end wall
  g.add(cyl(0.3, 0.03, bm, { axis: 'x', at: P(vx - 0.03, vy, 3.9), seg: 24 }), cyl(0.09, 0.14, bm, { axis: 'x', at: P(vx - 0.17, vy, 3.9), seg: 14 }), rod(P(vx - 0.13, vy, 3.9), P(vx - 0.13, vy + 0.05, 3.55), 0.028, bm));
  g.add(cyl(0.1, 0.025, bm, { axis: 'x', at: P(vx - 0.025, vy, 2.25), seg: 16 }), pipe([P(vx - 0.02, vy, 2.25), P(vx - 0.42, vy, 2.25), P(vx - 0.46, vy, 2.1)], 0.075, bm, { bend: 0.08 }));
  g.add(cyl(0.085, 0.025, bm, { axis: 'x', at: P(vx - 0.025, vy, 6.55), seg: 16 }), pipe([P(vx - 0.02, vy, 6.55), P(vx - 0.38, vy, 6.6), P(vx - 0.55, vy, 6.42)], 0.03, bm, { bend: 0.12 }));
  { const hd = cyl(0.26, 0.05, bm, { center: true, seg: 24 }); hd.position.set(...P(vx - 0.6, vy, 6.36)); hd.rotation.z = -0.75; g.add(hd); }
  // towel bar with a bath towel on the east wall beside the tub (listing photo)
  { const x = X1, ty = 5.0, th = 4.35;
    g.add(rod(P(x - 0.2, ty - 0.85, th), P(x - 0.2, ty + 0.85, th), 0.03, bm, { seg: 10 }));
    for (const s of [-1, 1]) g.add(rod(P(x, ty + s * 0.8, th), P(x - 0.2, ty + s * 0.8, th), 0.03, bm, { seg: 8 }), cyl(0.07, 0.02, bm, { axis: 'x', at: P(x - 0.02, ty + s * 0.8, th), seg: 12 }));
    const tw = cushion(0.14, 2.3, 1.25, M('linenWhite'), { r: 0.06, puff: 0, puffSides: 0.015 }); tw.position.set(x - 0.2, L + th - 2.24, ty); g.add(tw); }

  // --- toilet: against the west wall in front of the short partition, facing east (listing photo)
  const TY = 9.03; g.add(put(toilet(), X0 + 0.03, L, TY, PI / 2));
  { const py = 7.78, hx = 33.2, hh = 2.25;                                                    // paper holder on the partition
    g.add(cyl(0.06, 0.02, bm, { axis: 'z', at: P(hx, py, hh), seg: 12 }), pipe([P(hx, py, hh), P(hx, py + 0.22, hh), P(hx - 0.42, py + 0.22, hh)], 0.022, bm, { bend: 0.05 }));
    g.add(cyl(0.17, 0.36, M.paint(0xf6f5f0, { rough: 0.95 }), { axis: 'x', center: true, at: P(hx - 0.22, py + 0.22, hh), seg: 20 })); }

  // --- vanity: dark shaker cabinet, white quartz top with a rectangular undermount sink, matte black faucet, round mirror
  const VY0 = 10.3, VY1 = 14.35, VX1 = 33.4, VD = VX1 - X0, VL = VY1 - VY0, VH = 2.9, qt = 0.125, q = M('quartzWhite');
  const esp = M('espresso'), DW = 1.35, toe = 0.33, gp = 0.014, h0 = VH - qt, ya = VY0 + DW, xc = X0 + VD - 0.1;   // xc: carcass front (fronts sit proud of it)
  // drawer bank (toward the toilet) is a solid case; the sink bay is an open-topped box so the basin can drop into it
  const cab = caseGoods(DW, VD - 0.04, h0, [{ cells: [{ type: 'drawer', h: 0.8 }, { type: 'drawer' }, { type: 'drawer' }, { type: 'drawer' }] }], { mat: esp, style: 'shaker', pull: 'knob', pullMat: bm, toe, gap: gp });
  g.add(put(cab, X0 + (VD - 0.04) / 2, L, VY0 + DW / 2, PI / 2));
  g.add(pb(X0, VY1 - 0.06, xc, VY1, L + toe, L + h0, esp), pb(xc - 0.03, ya, xc, VY1 - 0.06, L + toe, L + h0, esp, { cast: false }), pb(X0, ya, xc - 0.03, VY1 - 0.06, L + toe, L + toe + 0.06, esp, { cast: false }));
  g.add(pb(X0, ya, xc - 0.2, VY1 - 0.01, L, L + toe, M.paint(0x1a1a1a, { rough: 0.8 }), { cast: false }));
  { const dw = (VY1 - ya - 3 * gp) / 2, dh = h0 - toe - 2 * gp;
    for (const s of [-1, 1]) g.add(put(cabinetFront(dw, dh, { mat: esp, style: 'shaker', pull: 'knob', pullMat: bm, pullAt: [s * (dw / 2 - 0.1), dh / 2 - 0.35] }), xc, L + toe + gp + dh / 2, (ya + VY1) / 2 + s * (dw / 2 + gp / 2), PI / 2)); }
  const SY = (ya + VY1) / 2, sl = 1.7, sw = 1.08, sx0 = X0 + 0.42, sx1 = sx0 + sw, sy0 = SY - sl / 2, sy1 = SY + sl / 2, tx1 = VX1 + 0.05;
  g.add(pb(X0, VY0, sx0, VY1, L + h0, L + VH, q), pb(sx1, VY0, tx1, VY1, L + h0, L + VH, q, { r: 0.012 }), pb(sx0, VY0, sx1, sy0, L + h0, L + VH, q), pb(sx0, sy1, sx1, VY1, L + h0, L + VH, q));
  g.add(pb(X0, VY0, X0 + 0.06, VY1, L + VH, L + VH + 0.33, q, { cast: false }));                 // backsplash
  { const b = loft([rrRing(sw / 2 + 0.02, sl / 2 + 0.02, 0.1, h0 - 0.001, 6), rrRing(sw / 2 - 0.01, sl / 2 - 0.01, 0.1, h0 - 0.05, 6), rrRing(sw / 2 - 0.07, sl / 2 - 0.07, 0.12, h0 - 0.42, 6), rrRing(sw / 2 - 0.2, sl / 2 - 0.2, 0.12, h0 - 0.5, 6), rrRing(0.02, 0.02, 0.01, h0 - 0.51, 6)], M('porcelain'), { crease: 1.0 });
    b.position.set((sx0 + sx1) / 2, L, SY); g.add(b);
    g.add(cyl(0.07, 0.012, M('chrome'), { at: P((sx0 + sx1) / 2, SY, h0 - 0.508), seg: 16, cast: false })); }
  { const fx = X0 + 0.24;                                                                      // widespread faucet
    g.add(cyl(0.075, 0.03, bm, { at: P(fx, SY, VH), seg: 16 }), pipe([P(fx, SY, VH), P(fx, SY, VH + 0.6), P(fx + 0.36, SY, VH + 0.6), P(fx + 0.4, SY, VH + 0.42)], 0.04, bm, { bend: 0.17 }));
    for (const s of [-1, 1]) g.add(cyl(0.06, 0.16, bm, { at: P(fx, SY + s * 0.42, VH), seg: 14, rTop: 0.045 }), rod(P(fx, SY + s * 0.42, VH + 0.15), P(fx + 0.3, SY + s * 0.42, VH + 0.17), 0.026, bm)); }
  const MR = 1.3, MH = 5.5;
  g.add(cyl(MR, 0.03, M('mirror'), { axis: 'x', at: P(X0 + 0.01, SY, MH), seg: 64, cast: false }), torus(MR, 0.05, bm, { axis: 'x', at: P(X0 + 0.04, SY, MH), seg: 72, rseg: 10 }));
  { const ty = VY0 + 0.6, th = 4.75;                                                           // towel ring + hand towel
    g.add(cyl(0.07, 0.02, bm, { axis: 'x', at: P(X0, ty, th + 0.3), seg: 12 }), rod(P(X0, ty, th + 0.3), P(X0 + 0.13, ty, th + 0.3), 0.022, bm), torus(0.3, 0.02, bm, { axis: 'x', at: P(X0 + 0.13, ty, th), seg: 32, rseg: 8 }));
    const tw = cushion(0.1, 1.15, 0.62, M('linenWhite'), { r: 0.045, puff: 0, puffSides: 0.01 }); tw.position.set(X0 + 0.13, L + th - 0.3 - 1.1, ty); g.add(tw); }
  return g;
}

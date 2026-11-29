// Garage content (everything except the gym machines and the vehicles): recovery corner (infrared sauna, cold plunge, chiller),
// the suspended storage loft with the boats, the grey cabinet / workbench run, the stretch + TV corner, the mini office,
// the backup-power wall and the EV charger.
//
// Every builder returns LOCAL geometry (origin = centre of the footprint on the floor, X spans w, Z spans d, Y up).
// Pieces that face a direction other than +Z are modelled facing +Z and turned with `turn()`.
import * as THREE from 'three';
import { box, bx, cyl, sphere, torus, tube, pipe, beam, rod, extrude, slab, loft, cushion, drape, G, at, canvasTex, rng, clamp, lerp, smooth, IN } from '../kit.js';
import M from '../materials.js';
import { register } from '../place.js';
import { caseGoods, tvPanel, books } from '../models/common.js';

const PI = Math.PI;
/** Wrap a +Z-facing model so that its front looks along local -X ('-x'), +X ('+x') or -Z ('-z'). */
function turn(obj, dir) { const g = new THREE.Group(); g.add(obj); g.rotation.y = dir === '-x' ? -PI / 2 : dir === '+x' ? PI / 2 : dir === '-z' ? PI : 0; return g; }
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
/** Rounded-rectangle outline [[x,z],...] with K points per corner (4K points, same count for any size: loftable). */
function rrect(x0, x1, z0, z1, r, K = 6) {
  r = Math.max(0.01, Math.min(r, (x1 - x0) / 2 - 1e-3, (z1 - z0) / 2 - 1e-3)); const pts = [];
  const C = [[x1 - r, z1 - r], [x0 + r, z1 - r], [x0 + r, z0 + r], [x1 - r, z0 + r]];
  C.forEach(([cx, cz], q) => { for (let i = 0; i < K; i++) { const a = (q + i / (K - 1)) * PI / 2; pts.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); } });
  return pts;
}
const ONCE = {};
const once = (k, f) => ONCE[k] || (ONCE[k] = f());

// =====================================================================================================================
// Infrared sauna (front = +Z)
// =====================================================================================================================
const CT = 0.04;   // cladding thickness
/** Light softwood: the shared 'hemlock' plank material with the colour lifted (the texture itself is a mid tan). */
const hem = (k, r, g, b) => once('hem' + k, () => { const m = M('hemlock').clone(); m.color.setRGB(r, g, b); m.name = 'hemlock*' + k; return m; });
const HEM = () => [hem('a', 1.9, 2.0, 2.3), hem('b', 1.72, 1.78, 2.0), hem('c', 2.05, 2.2, 2.6)];
/** Bronze-tinted tempered glass (the shared clear glass re-tinted, so it does not veil the dark interior parts). */
const saunaGlass = () => M.tint('glassClear', 0x5c544c);
const PITCH = 3 / 13;   // the softwood texture has 13 planks per 3 ft tile
/**
 * A box of plank-textured softwood whose UVs put exactly ONE texture plank across each face (so texture seams never cut through
 * a board). o.len: axis the grain runs along ('x' | 'y' | 'z', default 'y');  o.one === false keeps real-scale planks across
 * wide panels;  o.k picks which of the 13 planks, o.off slides the grain along the length.
 */
function wood(w, h, d, mat, o = {}) {
  const m = box(w, h, d, mat, o), g = m.geometry, p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, len = o.len || 'y', S = { x: w, y: h, z: d };
  const k = o.k ?? 0, off = o.off ?? 0, one = o.one !== false, ax = ['x', 'y', 'z'].filter(a => a !== len), c = {};
  for (let i = 0; i < p.count; i += 3) {
    const nx = Math.abs(n.getX(i) + n.getX(i + 1) + n.getX(i + 2)), ny = Math.abs(n.getY(i) + n.getY(i + 1) + n.getY(i + 2)), nz = Math.abs(n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2));
    const fa = ny >= nx && ny >= nz ? 'y' : nx >= nz ? 'x' : 'z', cross = fa === len ? ax[1] : ax.find(a => a !== fa), along = fa === len ? ax[0] : len;
    for (let q = i; q < i + 3; q++) { c.x = p.getX(q); c.y = p.getY(q); c.z = p.getZ(q);
      uv.setXY(q, c[along] + off, one ? (clamp(c[cross] / S[cross], -0.5, 0.5) * 0.96 + 0.5 + k) * PITCH : c[cross] + k * PITCH); }
  }
  uv.needsUpdate = true; return m;
}
/** Four boards forming a rectangular band (plinth, trim cap) around a w x d footprint between y0 and y1. */
function band(w, d, y0, y1, t, mat, o = {}) {
  const g = new THREE.Group(), ym = (y0 + y1) / 2, hh = y1 - y0;
  for (const s of [-1, 1]) { g.add(wood(w, hh, t, mat, { len: 'x', at: [0, ym, s * (d / 2 - t / 2)], r: o.r, seg: 1, k: 3 + s, off: s * 1.7 }));
    g.add(wood(t, hh, d - 2 * t + 0.01, mat, { len: 'z', at: [s * (w / 2 - t / 2), ym, 0], r: o.r, seg: 1, k: 7 + s, off: s * 2.3 })); }
  return g;
}
/** A run of vertical tongue-and-groove boards, len along X (centred), outer faces toward +Z, back of the run at z = 0. */
function clad(len, y0, y1, seed = 7) {
  const g = new THREE.Group(), n = Math.max(1, Math.round(len / 0.27)), bw = len / n, R = rng(seed);
  const tints = [...HEM(), HEM()[0]];
  for (let i = 0; i < n; i++) g.add(wood(bw - 0.012, y1 - y0, CT - 0.006, tints[Math.floor(R() * 4)], { at: [-len / 2 + (i + 0.5) * bw, (y0 + y1) / 2, CT / 2 + 0.003], r: 0.009, seg: 1, k: Math.floor(R() * 13), off: R() * 3 }));
  g.add(box(len, y1 - y0, 0.006, M.tint('hemlock', 0x7a5c3a), { at: [0, (y0 + y1) / 2, 0.003], cast: false }));   // shadow line behind the V joints
  return g;
}
function redLightPanel(brackets = true) {
  const g = new THREE.Group(), W = 1.0, H = 3.5, Dp = 0.13, body = M.paint(0x060606, { rough: 0.55 }), led = M('lightRed');
  g.add(box(W, H, Dp, body, { at: [0, H / 2, -Dp / 2], r: 0.022 }));
  g.add(box(W - 0.1, H - 0.14, 0.008, M.paint(0x8a0a04, { rough: 0.5, emissive: 0xff1205, emissiveIntensity: 0.85 }), { at: [0, H / 2, 0.003], cast: false }));
  const nx = 7, ny = 26, sx = (W - 0.14) / nx, sy = (H - 0.2) / ny;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) g.add(cyl(0.031, 0.012, led, { seg: 6, axis: 'z', at: [-(W - 0.14) / 2 + (i + 0.5) * sx, 0.1 + (j + 0.5) * sy, 0.006], cast: false }));
  if (brackets) for (const y of [0.35, H - 0.35]) g.add(box(0.5, 0.12, 0.3, body, { at: [0, y, -Dp - 0.12] }));         // wall brackets
  g.add(box(0.2, 0.05, 0.02, M('plasticGray'), { at: [0, 0.045, 0.004], cast: false }));
  return g;
}
function sauna(w, d, h) {
  const g = new THREE.Group(), [wood0, woodB] = HEM(), trim = M('hemlock'), heat = M.paint(0x0d0d0e, { rough: 0.86 }),
    steel = M('steel'), glass = saunaGlass();
  const X = w / 2 - 0.045, Z = d / 2 - 0.045, T = 0.16, P = 0.2, yB = 0.26, yC = h - 0.44, ym = (yB + yC) / 2, wh = yC - yB, xi = X - T, zi = Z - T;
  // plinth, trim cap, roof panel
  g.add(band(w - 0.01, d - 0.01, 0, yB, 0.2, trim, { r: 0.016 }));
  g.add(band(w, d, yC, yC + 0.34, 0.22, trim, { r: 0.018 }));
  g.add(wood(w - 0.14, 0.1, d - 0.14, woodB, { len: 'x', one: false, at: [0, h - 0.05, 0], r: 0.012, seg: 1 }));
  for (const x of [-1.6, 1.6]) g.add(box(0.5, 0.03, 0.34, M('plasticBlack'), { at: [x, h - 0.012, -1.2], r: 0.01 }));       // roof vent caps
  // corner posts
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(wood(P, wh, P, woodB, { at: [sx * (X - P / 2 + 0.006), ym, sz * (Z - P / 2 + 0.006)], r: 0.014, seg: 1, k: 5 + sx + 2 * sz, off: sx + sz }));
  // back wall and side walls: core + outer and inner tongue-and-groove
  g.add(bx(-X + P, X - P, yB, yC, -Z + CT, -Z + T - CT, wood0));
  let c = clad(2 * (X - P), yB, yC, 11); c.rotation.y = PI; c.position.z = -Z + CT; g.add(c);
  c = clad(2 * xi, yB, yC, 12); c.position.z = -Z + T - CT; g.add(c);
  for (const s of [-1, 1]) {
    g.add(bx(s * (X - CT), s * (X - T + CT), yB, yC, -Z + P, Z - P, wood0));
    c = clad(2 * (Z - P), yB, yC, 13 + s); c.rotation.y = s * PI / 2; c.position.x = s * (X - CT); g.add(c);
    c = clad(2 * zi, yB, yC, 16 + s); c.rotation.y = -s * PI / 2; c.position.x = s * (X - T + CT); g.add(c);
  }
  // front: header, threshold, jambs, glass sidelights, glass door
  const yH = yC - 0.3, yS = yB + 0.1, dw = 2.0, jw = 0.14, zg = Z - 0.075;
  g.add(wood(2 * (X - P), yC - yH, T, woodB, { len: 'x', at: [0, (yC + yH) / 2, Z - T / 2], r: 0.012, seg: 1, k: 2 }));
  g.add(wood(2 * (X - P), yS - yB, T, trim, { len: 'x', at: [0, (yS + yB) / 2, Z - T / 2], r: 0.012, seg: 1, k: 9 }));
  for (const s of [-1, 1]) {
    g.add(wood(jw, yH - yS, T, woodB, { at: [s * (dw / 2 + jw / 2), (yS + yH) / 2, Z - T / 2], r: 0.012, seg: 1, k: 6 + s, off: s }));
    g.add(bx(s * (dw / 2 + jw), s * (X - P), yS, yH, zg - 0.015, zg + 0.015, glass, { noAO: true, cast: false }));
    for (const y of [yS + 0.02, yH - 0.02]) g.add(wood(X - P - dw / 2 - jw, 0.04, 0.07, woodB, { len: 'x', at: [s * (dw / 2 + jw + X - P) / 2, y, zg] }));   // glazing beads
  }
  const dy0 = yS + 0.03, dy1 = yH - 0.03, zd = Z - 0.05;
  g.add(bx(-dw / 2 + 0.02, dw / 2 - 0.02, dy0, dy1, zd - 0.014, zd + 0.014, glass, { noAO: true, cast: false }));
  for (const y of [dy0 + 0.85, dy1 - 0.85]) {                                                                             // two hinges on the -X jamb
    g.add(box(0.2, 0.26, 0.085, steel, { at: [-dw / 2 + 0.07, y, zd], r: 0.012 }));
    g.add(cyl(0.022, 0.3, steel, { at: [-dw / 2 - 0.012, y - 0.15, zd + 0.05], seg: 10 }));
  }
  const hx = dw / 2 - 0.24, hy = (dy0 + dy1) / 2 + 0.25;                                                                  // tall pull, both sides of the glass
  for (const s of [-1, 1]) g.add(wood(0.085, 1.7, 0.075, trim, { at: [hx, hy, zd + s * 0.14], r: 0.028, k: 4 }));
  for (const y of [hy - 0.6, hy + 0.6]) g.add(rod([hx, y, zd - 0.14], [hx, y, zd + 0.14], 0.022, steel, { seg: 10 }));
  g.add(box(0.05, 0.16, 0.05, steel, { at: [dw / 2 + 0.02, hy - 1.2, zd - 0.045], r: 0.008 }));                           // magnetic catch
  // interior: slatted floor, ceiling, light strips
  const yF = yB + 0.07;
  { const n = Math.floor(2 * zi / 0.31), sw = 2 * zi / n; for (let i = 0; i < n; i++) g.add(wood(2 * xi - 0.02, 0.06, sw - 0.035, woodB, { len: 'x', at: [0, yB + 0.04, -zi + (i + 0.5) * sw], k: i * 5, off: i * 0.83, cast: false })); }
  g.add(box(2 * xi, 0.02, 2 * zi, M.paint(0x2a2018, { rough: 0.9 }), { at: [0, yB + 0.01, 0], cast: false }));
  g.add(wood(2 * xi, 0.05, 2 * zi, wood0, { len: 'x', one: false, at: [0, yC - 0.025, 0], cast: false }));
  for (const z of [zi - 0.3, -zi + 0.3]) { g.add(box(2 * xi - 1.2, 0.05, 0.16, M('plasticWhite'), { at: [0, yC - 0.075, z], cast: false })); g.add(box(2 * xi - 1.3, 0.02, 0.1, M('light'), { at: [0, yC - 0.108, z], cast: false })); }
  // bench across the back wall
  const bd = 1.65, ySeat = yF + 1.5, zb0 = -zi, zb1 = -zi + bd;
  for (let i = 0; i < 5; i++) g.add(wood(2 * xi - 0.02, 0.09, 0.29, wood0, { len: 'x', at: [0, ySeat - 0.045, zb0 + 0.145 + i * 0.34], r: 0.014, seg: 1, k: 3 * i + 1, off: i * 1.31 }));
  for (const x of [-xi + 0.12, 0, xi - 0.12]) {
    g.add(wood(0.12, 0.14, bd - 0.1, woodB, { len: 'z', at: [x, ySeat - 0.16, (zb0 + zb1) / 2 - 0.02] }));
    g.add(wood(0.12, ySeat - 0.23 - yF, 0.12, woodB, { at: [x, (ySeat - 0.23 + yF) / 2, zb1 - 0.14], r: 0.01, seg: 1, k: 8 }));
  }
  g.add(wood(2 * xi - 0.02, 0.26, 0.06, wood0, { len: 'x', at: [0, ySeat - 0.22, zb1 - 0.06], r: 0.012, seg: 1, k: 11, off: 0.7 }));   // front apron
  g.add(box(2 * xi - 0.4, 0.95, 0.04, heat, { at: [0, yF + 0.6, zb1 - 0.2] }));                                           // calf heater under the bench
  for (let i = 0; i < 4; i++) g.add(wood(2 * xi - 0.3, 0.07, 0.035, woodB, { len: 'x', at: [0, yF + 0.22 + i * 0.26, zb1 - 0.155], k: i, off: i * 0.4 }));
  // back heaters + backrest slats (stop short of the corner light panel)
  const bx0 = -xi + 0.12, bx1 = xi - 1.05;
  g.add(bx(bx0 + 0.1, bx1 - 0.1, ySeat + 0.22, ySeat + 2.5, -zi, -zi + 0.035, heat));
  for (const x of [bx0 + 0.3, (bx0 + bx1) / 2, bx1 - 0.3]) g.add(wood(0.1, 1.15, 0.09, woodB, { at: [x, ySeat + 0.95, -zi + 0.08], k: 2 }));
  for (const y of [0.55, 0.95, 1.35]) g.add(wood(bx1 - bx0, 0.3, 0.06, wood0, { len: 'x', at: [(bx0 + bx1) / 2, ySeat + y, -zi + 0.155], r: 0.014, seg: 1, k: Math.round(y * 20), off: y * 3, rot: [-0.06, 0, 0] }));
  // side-wall heaters with slat guards
  for (const s of [-1, 1]) {
    const z0 = s < 0 ? -zi + 0.25 : -zi + 1.25, z1 = zi - 0.55;
    g.add(bx(s * xi, s * (xi - 0.035), ySeat + 0.2, ySeat + 2.6, z0, z1, heat));
    for (let i = 0; i < 4; i++) g.add(wood(0.035, 0.07, z1 - z0 + 0.12, woodB, { len: 'z', at: [s * (xi - 0.0575), ySeat + 0.435 + i * 0.6, (z0 + z1) / 2], k: i + 4 }));
    g.add(bx(s * xi, s * (xi - 0.035), yF + 0.25, yF + 1.15, zb1 + 0.25, zi - 0.4, heat));                                // low foot-well heaters
  }
  // control panel (inside, on the +X wall near the door)
  g.add(bx(xi, xi - 0.04, 4.35, 4.95, zi - 0.38, zi - 0.02, M.paint(0x0c0c0d, { rough: 0.25 }), { r: 0.012 }));
  g.add(bx(xi - 0.04, xi - 0.045, 4.68, 4.88, zi - 0.33, zi - 0.07, M('screenOff'), { cast: false }));
  for (let i = 0; i < 3; i++) g.add(cyl(0.022, 0.012, M('plasticGray'), { seg: 10, axis: 'x', at: [xi - 0.04, 4.5, zi - 0.3 + i * 0.1], rot: [0, PI, 0] }));
  // red light therapy panel in the door, where the plan (v1) has it: centred on the inside of the door glass, 2.3 .. 5.8 ft, LEDs facing the bench
  const rl = redLightPanel(false); rl.position.set(0, 2.3, zd - 0.16); rl.rotation.y = PI; g.add(rl);
  for (const [yy, zz] of [[0.07, zd - 0.02], [3.43, zd - 0.02]]) g.add(box(0.5, 0.06, 0.05, steel, { at: [0, 2.3 + yy, zz - 0.03], r: 0.008 }));   // clips to the glass
  // its light on the bench and back wall (additive wash: the engine has no local lights), so the panel reads as on through the glass
  { const tex = once('redwash', () => canvasTex(128, 128, (x, W) => { const gr = x.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2); gr.addColorStop(0, 'rgba(255,40,16,1)'); gr.addColorStop(0.55, 'rgba(255,26,10,0.5)'); gr.addColorStop(1, 'rgba(255,20,8,0)'); x.fillStyle = gr; x.fillRect(0, 0, W, W); }));
    const wm = once('redwashM', () => new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    const back = new THREE.Mesh(new THREE.PlaneGeometry(2 * xi - 0.1, 4.6), wm); back.position.set(0, ySeat + 1.6, -zi + 0.09); back.userData.noAO = true; g.add(back);
    const seat = new THREE.Mesh(new THREE.PlaneGeometry(2 * xi - 0.1, 1.9), wm); seat.rotation.x = -PI / 2; seat.position.set(0, ySeat + 0.012, zb0 + 0.9); seat.userData.noAO = true; g.add(seat); }
  return g;
}

// =====================================================================================================================
// Cold plunge tub (long axis X, reclined end at -X) and its chiller
// =====================================================================================================================
function plungeTub(w, d, h) {
  const g = new THREE.Group(), shell = M('acrylic'), chrome = M('chrome'), tw = 0.19, lean = 1.0;
  const out = (y, ins) => { const s = clamp(y / h, 0, 1); return rrect(lerp(-w / 2 + lean, -w / 2, s) + ins, lerp(w / 2 - 0.09, w / 2, s) - ins, -lerp(d / 2 - 0.11, d / 2, s) + ins, lerp(d / 2 - 0.11, d / 2, s) - ins, lerp(0.2, 0.3, s) - ins * 0.6, 7); };
  const ring = (y, ins) => out(y, ins).map(p => [p[0], y, p[1]]), yf = 0.27;
  const rings = [ring(0, 0.05), ring(0.012, 0.02), ring(0.05, 0), ring(h * 0.5, 0), ring(h - 0.07, 0), ring(h - 0.03, 0.006), ring(h - 0.008, 0.025), ring(h, 0.055),
    ring(h, tw - 0.055), ring(h - 0.008, tw - 0.025), ring(h - 0.03, tw - 0.006), ring(h - 0.07, tw), ring(h * 0.5, tw), ring(yf + 0.2, tw), ring(yf + 0.07, tw + 0.04), ring(yf + 0.015, tw + 0.12), ring(yf, tw + 0.24)];
  g.add(loft(rings, shell, { caps: true, crease: 0.7 }));
  const yw = h - 0.34;                                                                                                    // water line: 4 in below the rim
  g.add(slab(out(yw, tw - 0.004), 0.02, M('water'), { at: [0, yw - 0.02, 0], cast: false, noAO: true }));
  // fittings: floor drain, inlet / return jets on the +X end, hose ports outside
  const xe = w / 2 - 0.09 - tw * 0.9;
  g.add(cyl(0.085, 0.012, chrome, { at: [w / 2 - 1.0, yf, 0], seg: 18 }), cyl(0.03, 0.02, M('steelDark'), { at: [w / 2 - 1.0, yf, 0], seg: 10 }));
  for (const z of [-0.2, 0.2]) {
    g.add(cyl(0.07, 0.03, chrome, { axis: 'x', seg: 16, at: [xe - 0.02, 0.85, z], rot: [0, PI, 0] }));
    g.add(cyl(0.085, 0.05, M('plasticWhite'), { axis: 'x', seg: 16, at: [w / 2 - 0.075, 0.55, z] }));
  }
  g.add(box(0.03, 0.09, 0.32, M('plasticGray'), { at: [xe + 0.005, yw + 0.02, 0], r: 0.01 }));                            // skimmer slot
  return g;
}
function chiller(w, d, h) {
  const g = new THREE.Group(), body = M.paint(0xf1f1ee, { rough: 0.36 }), dark = M.paint(0x202225, { rough: 0.6 }), grey = M('plasticGray');
  const x0 = -w / 2 + 0.24, x1 = w / 2, cx = (x0 + x1) / 2, bw = x1 - x0, bd = d - 0.04, y0 = 0.07;
  g.add(box(bw, h - y0 - 0.02, bd, body, { at: [cx, y0 + (h - y0 - 0.02) / 2, 0], r: 0.11, seg: 4 }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(cyl(0.06, y0 + 0.02, M('rubberBlack'), { seg: 12, at: [cx + sx * (bw / 2 - 0.14), 0, sz * (bd / 2 - 0.16)] }));
  // +Z face: louvre grille
  const lw = bw - 0.26, zf = bd / 2;
  g.add(box(lw, 0.74, 0.02, dark, { at: [cx, 0.72, zf - 0.006], cast: false }));
  for (let i = 0; i < 9; i++) g.add(box(lw + 0.02, 0.05, 0.035, body, { at: [cx, 0.4 + i * 0.08, zf + 0.004], rot: [0.55, 0, 0], cast: false }));
  g.add(pipe([[cx - lw / 2 - 0.02, 0.33, zf + 0.004], [cx - lw / 2 - 0.02, 1.11, zf + 0.004], [cx + lw / 2 + 0.02, 1.11, zf + 0.004], [cx + lw / 2 + 0.02, 0.33, zf + 0.004], [cx - lw / 2 - 0.02, 0.33, zf + 0.004]], 0.014, body, { bend: 0.03, caps: false, radial: 6 }));
  // +X face: round fan guard
  const fx = x1 + 0.002, fy = 0.72, fr = 0.46;
  g.add(cyl(fr, 0.012, dark, { axis: 'x', seg: 32, at: [fx - 0.008, fy, 0] }));
  for (let i = 1; i <= 5; i++) g.add(torus(fr * i / 5, 0.009, grey, { axis: 'x', rseg: 5, seg: 36, at: [fx + 0.008, fy, 0], cast: false }));
  for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; g.add(rod([fx + 0.008, fy, 0], [fx + 0.008, fy + fr * Math.sin(a), fr * Math.cos(a)], 0.007, grey, { seg: 5, cast: false })); }
  g.add(cyl(0.085, 0.03, grey, { axis: 'x', seg: 16, at: [fx, fy, 0] }));
  g.add(torus(fr + 0.02, 0.022, body, { axis: 'x', rseg: 6, seg: 36, at: [fx - 0.004, fy, 0] }));
  // top: dial + small display
  g.add(cyl(0.2, 0.035, body, { seg: 28, at: [cx - 0.1, h - 0.022, 0.28] }), cyl(0.12, 0.012, grey, { seg: 24, at: [cx - 0.1, h + 0.012, 0.28] }));
  g.add(box(0.3, 0.012, 0.2, M('screenOff'), { at: [cx + 0.02, h - 0.016, -0.3], r: 0.004, cast: false }));
  for (let i = 0; i < 4; i++) g.add(cyl(0.008, 0.004, M('lightCool'), { seg: 6, at: [cx - 0.07 + i * 0.06, h - 0.011, -0.24], cast: false }));
  // two insulated hoses to the tub end (the tub's ports sit 0.26 ft toward -Z of this unit's centre line)
  for (const z of [-0.4625, -0.0625]) {
    g.add(tube([[x0 + 0.03, 0.55, z], [x0 - 0.1, 0.55, z], [-w / 2 - 0.05, 0.55, z]], 0.052, M.paint(0x2b2d30, { rough: 0.9 }), { seg: 6, radial: 10 }));
    g.add(cyl(0.066, 0.05, M('zinc'), { axis: 'x', seg: 14, at: [x0 - 0.045, 0.55, z] }), cyl(0.066, 0.04, M('zinc'), { axis: 'x', seg: 14, at: [-w / 2 - 0.03, 0.55, z] }));
  }
  return g;
}

// =====================================================================================================================
// Storage loft (local y = 0 is the underside of the framing) and the boats that live on it
// =====================================================================================================================
function storageLoft(w, d, th, hang) {
  const g = new THREE.Group(), H3 = HEM(), white = M('trim'), jh = th - 0.06, zinc = M('zinc'), R = rng(41);
  const ply = once('plyLight', () => { const m = M('plywood').clone(); m.color.setRGB(1.55, 1.5, 1.45); m.name = 'plywood*light'; return m; });
  const lum = (bw, bh, bd, len, o) => wood(bw, bh, bd, H3[Math.floor(R() * 3)], Object.assign({ len, k: Math.floor(R() * 13), off: R() * 3, r: 0.006, seg: 1 }, o));
  const n = Math.round((w - 0.4) / 1.333), sp = (w - 0.4) / n;
  for (let i = 0; i <= n; i++) g.add(lum(0.125, jh, d - 0.26, 'z', { at: [-w / 2 + 0.2 + i * sp, jh / 2, 0] }));
  for (let i = 0; i < n; i++) g.add(lum(sp - 0.125, jh - 0.03, 0.125, 'x', { at: [-w / 2 + 0.2 + (i + 0.5) * sp, jh / 2 + 0.015, (i % 2 ? 0.07 : -0.07)] }));   // staggered blocking
  for (let i = 1; i < n; i++) for (const s of [-1, 1]) g.add(box(0.15, jh * 0.8, 0.012, zinc, { at: [-w / 2 + 0.2 + i * sp, jh * 0.4, s * (d / 2 - 0.262)], cast: false }));  // joist hangers
  // doubled rim joists (wood fascia) on the front and the sides, ledger against the back wall
  for (const s of [-1, 1]) g.add(lum(w, th, 0.13, 'x', { at: [0, th / 2, s * (d / 2 - 0.065)] }));
  for (const s of [-1, 1]) g.add(lum(0.13, th, d - 0.26, 'z', { at: [s * (w / 2 - 0.065), th / 2, 0] }));
  // plywood deck in 4 ft sheets
  { const ns = Math.ceil((w - 0.26) / 4), sw = (w - 0.26) / ns; for (let i = 0; i < ns; i++) g.add(box(sw - 0.01, 0.06, d - 0.26, ply, { at: [-w / 2 + 0.13 + (i + 0.5) * sw, th - 0.03, 0], grain: 'z' })); }
  // white boxed hangers up to the ceiling: front corners + front middle, and the same three against the back wall
  const ps = 0.42, px = [-(w / 2 - ps / 2), 0, w / 2 - ps / 2];
  for (const x of px) for (const s of [-1, 1]) {
    g.add(box(ps, hang + 0.02, ps, white, { at: [x, (hang + 0.02) / 2, s * (d / 2 - ps / 2)], r: 0.012, seg: 1 }));
    g.add(box(ps + 0.12, 0.1, ps + 0.12, white, { at: [x, hang - 0.05, s * (d / 2 - ps / 2 - 0.0)], r: 0.01, seg: 1 }));     // ceiling collar
  }
  // low white guard / kick rail between the front hangers
  for (let i = 0; i < 2; i++) { const xa = px[i] + ps / 2, xb = px[i + 1] - ps / 2;
    g.add(box(xb - xa, 0.62, 0.07, white, { at: [(xa + xb) / 2, th + 0.31, d / 2 - 0.1], r: 0.008, seg: 1 }));
    g.add(box(xb - xa, 0.05, 0.16, white, { at: [(xa + xb) / 2, th + 0.645, d / 2 - 0.1], r: 0.012, seg: 1 })); }
  return g;
}

/** 11 ft stand-up paddleboard lying deck-up, nose toward +X. */
function paddleboard(L, B, h) {
  const g = new THREE.Group(), white = M.paint(0xf4f4f1, { rough: 0.32 }), blue = M.paint(0x2e86c1, { rough: 0.45, side: THREE.DoubleSide }), padM = M.paint(0x34393f, { rough: 0.96, side: THREE.DoubleSide }), blk = M('plasticBlack');
  const th = 0.345 * h / 0.45, hbm = B / 2 - 0.02, N = 20, S = 44;
  const half = t => Math.max(0.012, hbm * (t < 0.42 ? lerp(0.6, 1, Math.sin(t / 0.42 * PI / 2)) : Math.pow(Math.max(0, Math.cos((t - 0.42) / 0.58 * PI / 2)), 0.6)));
  const rock = t => (t > 0.55 ? 0.085 * ((t - 0.55) / 0.45) ** 2 : 0) * h / 0.45 + (t < 0.12 ? 0.02 * ((0.12 - t) / 0.12) ** 2 : 0);
  const thick = t => th * clamp(0.3 + (1 - t) * 5.5, 0.3, 1) * clamp(0.62 + t * 7, 0.62, 1);
  const sec = (t, zf) => { const hw = half(t), co = Math.pow(clamp(Math.abs(zf), 0, 1), 1 / 0.45), tk = thick(t); return [-L / 2 + t * L, rock(t) + tk / 2 + tk / 2 * Math.pow(Math.sqrt(1 - co * co), 0.7), zf * hw]; };   // point on the deck
  const rings = [];
  for (let i = 0; i <= S; i++) { const t = 1 - (1 - i / S) ** 1.25, hw = half(t), tk = thick(t), yb = rock(t), r = [];
    for (let k = 0; k < N; k++) { const a = k / N * PI * 2, c = Math.cos(a), s = Math.sin(a); r.push([-L / 2 + t * L, yb + tk / 2 + tk / 2 * Math.sign(s) * Math.pow(Math.abs(s), 0.7), hw * Math.sign(c) * Math.pow(Math.abs(c), 0.45)]); }
    rings.push(r); }
  g.add(loft(rings, white, { caps: true, crease: 1.0 }));
  const strip = (t0, t1, frac, lift, mat, n = 22) => { const rs = []; for (let i = 0; i <= n; i++) { const t = lerp(t0, t1, i / n), r = []; for (let k = 0; k <= 8; k++) { const p = sec(t, frac * (1 - k / 4)); p[1] += lift; r.push(p); } rs.push(r); } return loft(rs, mat, { closed: false, cast: false }); };
  g.add(strip(0.015, 0.975, 0.84, 0.004, blue, 40), strip(0.2, 0.6, 0.66, 0.012, padM, 16));
  for (let i = 0; i < 2; i++) g.add(strip(0.61 + i * 0.035, 0.625 + i * 0.035, 0.84, 0.007, white, 1));                    // accent stripes
  const hnd = sec(0.46, 0); g.add(box(0.55, 0.035, 0.09, blk, { at: [hnd[0], hnd[1] + 0.03, 0], r: 0.015 }));                 // carry handle
  const eye = [[0.7, 0.42], [0.7, -0.42], [0.82, 0.34], [0.82, -0.34]].map(([t, zf]) => sec(t, zf));
  for (const p of eye) g.add(torus(0.035, 0.01, M('steel'), { axis: 'y', rseg: 5, seg: 12, at: [p[0], p[1] + 0.014, p[2]] }));
  for (const [a, b] of [[0, 3], [1, 2], [0, 1], [2, 3]]) { const pts = []; for (let k = 0; k <= 4; k++) { const u = k / 4, zf = lerp(eye[a][2], eye[b][2], u), x = lerp(eye[a][0], eye[b][0], u), t = (x + L / 2) / L, q = sec(t, zf / half(t)); pts.push([x, q[1] + 0.02, zf]); } g.add(tube(pts, 0.011, blk, { seg: 8, radial: 5 })); }
  // the removable centre fin, stored flat on the tail of the deck
  const fp = sec(0.11, 0);
  g.add(extrude([[0, 0], [0.62, 0], [0.56, 0.1], [0.3, 0.52], [0.06, 0.72], [-0.02, 0.7], [0.1, 0.4], [0.08, 0.14]], 0.035, M.paint(0x17191c, { rough: 0.4 }), { lay: true, bevel: 0.01, at: [fp[0] - 0.3, fp[1] + 0.012, 0.36] }));
  g.add(cyl(0.035, 0.03, blk, { seg: 10, at: [sec(0.04, 0)[0], sec(0.04, 0)[1], 0] }));                                    // leash plug
  return g;
}

/** 10.5 ft sit-in recreational kayak lying on its hull, bow toward +X. */
function kayak(L, B, h, color) {
  const g = new THREE.Group(), hullM = M.paint(color, { rough: 0.38, side: THREE.DoubleSide }), blk = M('plasticBlack'), hb = B / 2 - 0.04, sc = h;
  const xc = -0.03 * L, ca = 1.65, cb = 0.64;
  const P = x => { const t = clamp((x + L / 2) / L, 0, 1), e = Math.abs(2 * t - 1), bh = Math.max(0.014, hb * Math.pow(Math.sin(PI * t), 0.6));
    const u = (x - xc) / ca, ze = Math.abs(u) < 1 ? Math.max(0, Math.min(cb * Math.sqrt(1 - u * u), bh - 0.1)) : 0;
    return { bh, s: (0.6 + 0.2 * Math.pow(e, 2.5)) * sc, k: 0.34 * Math.pow(e, 5) * sc, c: 0.2 * (bh / hb) * sc * lerp(0.72, 1, smooth((x - xc + ca) / (2 * ca))), ze }; };
  const deckY = (x, z) => { const p = P(x); return p.s + p.c * (1 - (z / p.bh) ** 2); };
  let xs = []; for (let i = 0; i <= 46; i++) xs.push(-L / 2 + 0.008 + (L - 0.016) * i / 46);
  for (const s of [-1, 1]) for (const q of [0, 0.015, 0.06, 0.14, 0.27, 0.45]) xs.push(xc + s * (ca - q));
  xs.sort((a, b) => a - b); xs = xs.filter((x, i) => i === 0 || x - xs[i - 1] > 0.012);
  const K = 5, Hn = 12, rings = xs.map(x => { const p = P(x), r = [];
    for (let i = 0; i < K; i++) { const z = -lerp(p.ze, p.bh, i / (K - 1)); r.push([x, p.s + p.c * (1 - (z / p.bh) ** 2), z]); }
    for (let j = 1; j < Hn; j++) { const a = PI * (1 - j / Hn), c = Math.cos(a), s = Math.sin(a); r.push([x, p.s - (p.s - p.k) * Math.pow(s, 0.55), p.bh * Math.sign(c) * Math.pow(Math.abs(c), 0.7)]); }
    for (let i = K - 1; i >= 0; i--) { const z = lerp(p.ze, p.bh, i / (K - 1)); r.push([x, p.s + p.c * (1 - (z / p.bh) ** 2), z]); }
    return r; });
  g.add(loft(rings, hullM, { closed: false }));
  // cockpit coaming, seat
  const cp = []; for (let i = 0; i < 44; i++) { const a = i / 44 * PI * 2, x = xc + ca * Math.cos(a), z = Math.sign(Math.sin(a)) * Math.min(Math.abs(cb * Math.sin(a)), P(x).ze + 1e-4); cp.push([x, deckY(x, z) + 0.028, z]); }
  g.add(tube(cp, 0.048, blk, { closed: true, seg: 88, radial: 8 }));
  g.add(box(1.25, 0.11, 1.0, blk, { at: [xc - 0.3, 0.2 * sc, 0], r: 0.045 }));
  g.add(box(0.13, 0.62 * sc, 0.98, blk, { at: [xc - 1.02, 0.6 * sc, 0], r: 0.05, rot: [0, 0, 0.2] }));
  for (const s of [-1, 1]) g.add(box(0.5, 0.05, 0.1, M('plasticGray'), { at: [xc + 1.0, 0.36 * sc, s * 0.78], r: 0.015, rot: [0, 0, 0.5] }));   // foot braces
  // deck rigging: bungees fore and aft, hatch, grab toggles
  const cord = (x0, z0, x1, z1) => { const pts = []; for (let k = 0; k <= 5; k++) { const x = lerp(x0, x1, k / 5), z = lerp(z0, z1, k / 5); pts.push([x, deckY(x, z) + 0.016, z]); } return tube(pts, 0.012, blk, { seg: 10, radial: 5 }); };
  const f0 = xc + ca + 0.4, f1 = xc + ca + 1.7, zf0 = P(f0).bh * 0.62, zf1 = P(f1).bh * 0.62;
  g.add(cord(f0, -zf0, f1, zf1), cord(f0, zf0, f1, -zf1), cord(f0, -zf0, f0, zf0), cord(f1, -zf1, f1, zf1));
  for (const [x, z] of [[f0, zf0], [f0, -zf0], [f1, zf1], [f1, -zf1]]) g.add(box(0.07, 0.03, 0.05, blk, { at: [x, deckY(x, z) + 0.012, z], r: 0.008 }));
  const hx = xc - ca - 1.15; g.add(sphere(1, blk, { seg: 20, hseg: 8, scale: [0.52, 0.045, 0.4], at: [hx, deckY(hx, 0) - 0.012, 0] }));
  const a0 = xc - ca - 0.3, za = P(a0).bh * 0.6; g.add(cord(a0, -za, a0, za));
  for (const s of [-1, 1]) { const x = s * (L / 2 - 0.42); g.add(torus(0.07, 0.016, blk, { axis: 'y', rseg: 6, seg: 14, at: [x, deckY(x, 0) + 0.02, 0] })); }
  return g;
}

// =====================================================================================================================
// Grey steel cabinet / workbench run on the back wall (front = +Z)
// =====================================================================================================================
function pegboard() {
  return once('peg', () => { const t = canvasTex(256, 256, (x, W) => { x.fillStyle = '#b9bdc2'; x.fillRect(0, 0, W, W); x.fillStyle = '#3c4046'; const s = W / 12;
    for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { x.beginPath(); x.arc((i + 0.5) * s, (j + 0.5) * s, s * 0.17, 0, 7); x.fill(); } }, { repeat: true });
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.42, metalness: 0.55 }); m.name = 'pegboard'; return m; });
}
function garageCabinets(w, d, h) {
  const g = new THREE.Group(), grey = M.paint(0x4b5057, { rough: 0.5, metal: 0.35 }), front = M.paint(0x575c64, { rough: 0.42, metal: 0.4 }), pm = M('steel');
  const lockW = 3.0, runW = w - lockW, baseD = 1.95, baseH = 2.85, topT = 0.15, wallD = 1.05, wallY = 4.95, zb = -d / 2, rx = -w / 2 + runW / 2;
  const opt = { mat: grey, frontMat: front, style: 'slab', pull: 'barV', pullMat: pm, toe: 0.33 };
  const drawers = { cells: [{ h: 0.7, type: 'drawer', pullLen: 1.5 }, { h: 0.9, type: 'drawer', pullLen: 1.5 }, { h: 1.0, type: 'drawer', pullLen: 1.5 }, { h: 1.3, type: 'drawer', pullLen: 1.5 }] }, doors = { cells: [{ type: 'doors', pullY: 0.55, pullLen: 0.6 }] };
  g.add(at(caseGoods(runW, baseD, baseH, [drawers, doors, drawers, doors], opt), rx, 0, zb + baseD / 2));
  g.add(box(runW, topT, baseD + 0.1, M('oak'), { at: [rx, baseH + topT / 2, zb + (baseD + 0.1) / 2], r: 0.02, grain: 'x' }));            // butcher-block top
  g.add(box(runW, wallY - baseH - topT, 0.04, pegboard(), { at: [rx, (wallY + baseH + topT) / 2, zb + 0.02] }));
  g.add(box(runW, 0.05, 0.06, M('zinc'), { at: [rx, baseH + topT + 0.025, zb + 0.07] }));
  const wdoor = { cells: [{ type: 'doors', pullLen: 0.5 }] };
  g.add(at(caseGoods(runW, wallD, h - wallY, [wdoor, wdoor, wdoor, wdoor], Object.assign({ wall: true }, opt, { toe: 0 })), rx, wallY, zb + wallD / 2));
  g.add(box(runW - 0.5, 0.045, 0.16, M('plasticGray'), { at: [rx, wallY - 0.022, zb + wallD - 0.3], cast: false }));
  g.add(box(runW - 0.6, 0.02, 0.1, M('light'), { at: [rx, wallY - 0.05, zb + wallD - 0.3], cast: false }));                               // under-cabinet light
  const tall = h => ({ cells: [{ type: 'door', hinge: h, pullY: 0, pullLen: 1.0 }] });
  g.add(at(caseGoods(lockW, baseD, h, [tall('left'), tall()], opt), w / 2 - lockW / 2, 0, zb + baseD / 2));
  return g;
}

// =====================================================================================================================
// Stretch / TV corner
// =====================================================================================================================
/** Click-clack futon sofa, modelled facing +Z (W along X). */
function futon(W, Dp, h) {
  const g = new THREE.Group(), fab = M.tint('fabricBeige', 0xa9a092), chrome = M('chrome'), sy = 0.62, st = 0.5, sd = Dp - 0.74;
  g.add(box(W - 0.16, 0.14, Dp - 0.5, M('fabricCharcoal'), { at: [0, sy - 0.07, 0.02], r: 0.03 }));
  g.add(cushion(W, st, sd, fab, { r: 0.13, puff: 0.035, dens: 6, tuft: { nx: 6, nz: 3, depth: 0.03, r: 0.26, buttons: false }, welt: true, at: [0, sy, Dp / 2 - sd / 2] }));
  const bh = (h - sy - 0.42) / Math.cos(0.26), lean = 0.26;
  const back = cushion(W, bh, st, fab, { r: 0.13, puffSides: 0.03, puff: 0.01, dens: 6, tuft: { face: 'z', nx: 6, nz: 3, depth: 0.03, r: 0.26, buttons: false }, welt: true });
  back.position.set(0, sy + 0.38, -Dp / 2 + 0.72); back.rotation.x = -lean; g.add(back);
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) { const x = sx * (W / 2 - 0.5), z = sz * (Dp / 2 - 0.62) + 0.02;
    g.add(rod([x + sx * 0.14, 0.012, z + sz * 0.2], [x, sy - 0.12, z], 0.034, chrome, { r1: 0.05, seg: 14 }));
    g.add(cyl(0.04, 0.014, chrome, { seg: 12, at: [x + sx * 0.14, 0, z + sz * 0.2] })); }
  for (const sz of [-1, 1]) g.add(box(W - 0.9, 0.05, 0.08, M('blackMetal'), { at: [0, sy - 0.16, sz * (Dp / 2 - 0.62) + 0.02] }));
  return g;
}
function wallTV(w, d, h) {
  const g = new THREE.Group(), diag = Math.min(43, (d - 0.055) * 12 / 0.8716), tv = tvPanel(diag, { depth: 0.08 });
  tv.rotation.y = PI / 2; tv.position.set(-w / 2 + 0.12, h / 2, 0); g.add(tv);
  g.add(box(0.03, 1.1, 1.5, M('blackMetal'), { at: [-w / 2 + 0.015, h / 2, 0] }));
  for (const z of [-0.5, 0.5]) g.add(box(0.1, 1.0, 0.12, M('blackMetal'), { at: [-w / 2 + 0.07, h / 2, z] }));
  return g;
}

// =====================================================================================================================
// Mini office
// =====================================================================================================================
/** Standing desk: long axis Z, user on the +X side, monitor toward the window (-X). */
function standingDesk(w, d, hTop) {
  const g = new THREE.Group(), leg = M('blackMetal'), top = M('oak'), alu = M.paint(0xc9ccd0, { rough: 0.35, metal: 0.9 }), tt = 0.1, yT = hTop - tt;
  g.add(box(w, tt, d, top, { at: [0, yT + tt / 2, 0], r: 0.022, grain: 'z' }));
  for (const s of [-1, 1]) { const z = s * (d / 2 - 0.62);
    g.add(box(w - 0.3, 0.1, 0.26, leg, { at: [0, 0.07, z], r: 0.02 }));
    for (const sx of [-1, 1]) g.add(cyl(0.06, 0.022, M('plasticBlack'), { seg: 12, at: [sx * (w / 2 - 0.3), 0, z] }));
    const stages = [[0.12, 1.45, 0.3, 0.2], [1.4, 2.5, 0.25, 0.165], [2.45, yT - 0.06, 0.2, 0.13]];
    for (const [a, b, sx, sz] of stages) g.add(box(sx, b - a, sz, leg, { at: [-0.1, (a + b) / 2, z], r: 0.012, seg: 1 }));
    g.add(box(w - 0.5, 0.06, 0.22, leg, { at: [0, yT - 0.03, z], r: 0.01, seg: 1 }));
    g.add(box(0.26, 0.2, 0.34, M('plasticBlack'), { at: [-0.1, yT - 0.16, z - s * 0.2], r: 0.02 }));                     // lift motor
  }
  g.add(box(0.16, 0.1, d - 1.3, leg, { at: [-0.1, yT - 0.11, 0], r: 0.01, seg: 1 }));
  g.add(box(0.12, 0.05, 0.5, M('plasticBlack'), { at: [w / 2 - 0.09, yT - 0.025, 0.9], r: 0.01 }));                      // height keypad under the front edge
  // monitor on a clamp arm
  const cxm = -w / 2 + 0.16, my = hTop + 0.92;
  g.add(box(0.26, 0.05, 0.3, leg, { at: [cxm - 0.02, hTop + 0.025, 0], r: 0.01 }), box(0.1, 0.2, 0.3, leg, { at: [cxm - 0.11, hTop - 0.08, 0], r: 0.01 }));
  g.add(cyl(0.04, 1.0, alu, { seg: 16, at: [cxm, hTop + 0.03, 0] }));
  g.add(pipe([[cxm, my - 0.02, 0], [cxm + 0.06, my - 0.02, 0.4], [cxm + 0.34, my, 0.0]], 0.032, alu, { bend: 0.08, radial: 10 }));
  g.add(cyl(0.055, 0.1, leg, { seg: 14, at: [cxm, my - 0.07, 0] }), box(0.03, 0.34, 0.34, leg, { at: [cxm + 0.36, my, 0], r: 0.008 }));
  const mon = tvPanel(24, { depth: 0.07 }); mon.rotation.y = PI / 2; mon.position.set(cxm + 0.375, my, 0); g.add(mon);
  // slim keyboard
  const kx = w / 2 - 0.55, kb = new THREE.Group(), keyM = M.paint(0xf1f1ef, { rough: 0.5 });
  kb.add(box(0.44, 0.03, 1.46, alu, { at: [0, 0.018, 0], r: 0.012 }));
  for (let r = 0; r < 5; r++) for (let k = 0; k < 15; k++) { if (r === 0 && k > 3 && k < 10) continue; kb.add(box(0.062, 0.014, 0.078, keyM, { at: [0.165 - r * 0.08, 0.04, -0.665 + k * 0.095], cast: false })); }
  kb.add(box(0.062, 0.014, 0.078 + 5 * 0.095, keyM, { at: [0.165, 0.04, -0.665 + 6.5 * 0.095], cast: false }));          // space bar (user side)
  kb.position.set(kx, hTop, 0.1); kb.rotation.z = -0.03; g.add(kb);
  return g;
}
/** Mesh-back task chair on a five-star base, modelled facing +Z. shift slides it sideways inside its footprint (clear of a neighbour). */
function taskChair(w, d, h, seed = 3, shift = 0) {
  const top = new THREE.Group(), g = new THREE.Group(), R = rng(seed), blk = M('plasticBlack'), Rr = Math.min(w, d) / 2 - 0.2, meshM = M.paint(0x1b1c1f, { rough: 0.92, transparent: true, opacity: 0.86, side: THREE.DoubleSide });
  for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2, cx = Math.sin(a) * Rr, cz = Math.cos(a) * Rr;
    g.add(beam([0, 0.33, 0], [cx, 0.24, cz], 0.11, 0.075, blk, { r: 0.015 }));
    const c = new THREE.Group(); c.add(cyl(0.018, 0.1, M('steel'), { seg: 8, at: [0, 0.14, 0] }), box(0.13, 0.09, 0.15, blk, { at: [0, 0.14, 0.02], r: 0.03 }));
    for (const s of [-1, 1]) c.add(cyl(0.085, 0.045, blk, { axis: 'x', center: true, seg: 16, at: [s * 0.04, 0.085, 0.03] }));
    c.position.set(cx, 0, cz); c.rotation.y = R() * PI * 2; g.add(c); }
  const sh = h * 0.47;                                                                                                     // seat top
  g.add(cyl(0.12, 0.12, blk, { seg: 18, at: [0, 0.27, 0] }), cyl(0.075, 0.42, blk, { seg: 16, at: [0, 0.38, 0] }), cyl(0.04, sh - 0.8, M('chrome'), { seg: 14, at: [0, 0.75, 0] }));
  g.add(box(0.62, 0.13, 0.75, blk, { at: [0, sh - 0.4, -0.03], r: 0.03 }));
  g.add(rod([0.3, sh - 0.4, 0.15], [0.52, sh - 0.44, 0.2], 0.014, blk, { seg: 8 }), box(0.1, 0.03, 0.06, blk, { at: [0.56, sh - 0.445, 0.21], r: 0.01 }));
  const sw = Math.min(w - 0.5, 1.5), sdp = 1.38, sz = 0.14;
  g.add(box(sw - 0.04, 0.07, sdp - 0.04, blk, { at: [0, sh - 0.3, sz], r: 0.03 }));
  g.add(cushion(sw, 0.27, sdp, M('fabricCharcoal'), { r: 0.11, puff: 0.03, dens: 8, at: [0, sh - 0.27, sz] }));
  // back: frame loop + mesh + lumbar pad, carried by a J-shaped spine from the mechanism
  const bk = new THREE.Group(), bw = sw - 0.08, bh = h - sh - 0.4, r = 0.036, zbk = sz - sdp / 2 - 0.1;
  bk.add(pipe([[-bw / 2, 0, 0], [-bw / 2, bh, 0], [bw / 2, bh, 0], [bw / 2, 0, 0], [-bw / 2, 0, 0], [-bw / 2, bh * 0.5, 0]], r, blk, { bend: 0.18, caps: false, radial: 8 }));
  bk.add(box(bw - 0.02, bh - 0.02, 0.012, meshM, { at: [0, bh / 2, 0.005], noAO: true, cast: false }));
  bk.add(box(bw - 0.12, 0.24, 0.05, blk, { at: [0, bh * 0.3, -0.045], r: 0.02 }));
  bk.position.set(0, sh + 0.36, zbk); bk.rotation.x = -0.14; g.add(bk);
  g.add(pipe([[0, sh - 0.4, -0.3], [0, sh - 0.4, zbk - 0.07], [0, sh + 0.36 + bh * 0.3, zbk - 0.07 - bh * 0.3 * 0.14]], 0.055, blk, { bend: 0.22, radial: 10 }));
  for (const s of [-1, 1]) { const ax = s * (sw / 2 + 0.03);
    g.add(pipe([[s * 0.28, sh - 0.36, 0.0], [ax, sh - 0.36, 0.0], [ax, sh + 0.62, 0.02]], 0.04, blk, { bend: 0.1, radial: 8 }));
    g.add(box(0.17, 0.065, 0.78, blk, { at: [ax, sh + 0.65, 0.12], r: 0.03 })); }
  g.position.x = shift; top.add(g);
  return top;
}
/** Pine 2-door storage cabinet with a small desktop printer on top, modelled facing +Z. */
function pineCabinet(W, Dp, H) {
  const g = new THREE.Group(), pine = M('pine'), pineB = M.tint('pine', 0xe6c897), ps = 0.15, lift = 0.24;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(ps, H - 0.07, ps, pine, { at: [sx * (W / 2 - ps / 2), (H - 0.07) / 2, sz * (Dp / 2 - ps / 2 - 0.02)], r: 0.012, seg: 1, grain: 'y' }));
  g.add(box(W, 0.075, Dp, pine, { at: [0, H - 0.0375, 0], r: 0.014, grain: 'x' }));
  g.add(box(W - 0.1, 0.06, Dp - 0.14, pineB, { at: [0, lift + 0.03, 0], grain: 'x' }));
  for (const s of [-1, 1]) { const n = 4, pw = (Dp - 2 * ps - 0.04) / n; for (let i = 0; i < n; i++) g.add(box(0.05, H - 0.07 - lift - 0.06, pw - 0.008, pineB, { at: [s * (W / 2 - 0.07), (H - 0.07 + lift + 0.06) / 2, -Dp / 2 + ps + 0.02 + (i + 0.5) * pw], grain: 'y' })); }
  g.add(box(W - 2 * ps, H - 0.07 - lift - 0.06, 0.03, pineB, { at: [0, (H - 0.07 + lift + 0.06) / 2, -Dp / 2 + 0.07], grain: 'y' }));
  g.add(box(W - 2 * ps, 0.12, 0.06, pine, { at: [0, H - 0.13, Dp / 2 - 0.07], grain: 'x' }), box(W - 2 * ps, 0.1, 0.06, pine, { at: [0, lift + 0.05, Dp / 2 - 0.07], grain: 'x' }));
  // plank doors with wooden knobs
  const dw = (W - 2 * ps - 0.03) / 2, dy0 = lift + 0.11, dy1 = H - 0.2, zf = Dp / 2 - 0.1;
  for (const s of [-1, 1]) { const n = 4, pw = dw / n, cx = s * (dw / 2 + 0.0075);
    for (let i = 0; i < n; i++) g.add(box(pw - 0.008, dy1 - dy0, 0.05, i % 2 ? pine : pineB, { at: [cx - dw / 2 + (i + 0.5) * pw, (dy0 + dy1) / 2, zf], r: 0.008, seg: 1, grain: 'y' }));
    const kx = cx - s * (dw / 2 - 0.14), ky = (dy0 + dy1) / 2 + 0.25, kn = M.tint('pine', 0xb48a58);
    g.add(cyl(0.022, 0.05, kn, { axis: 'z', seg: 10, at: [kx, ky, zf + 0.02], noAO: true }), cyl(0.05, 0.04, kn, { axis: 'z', seg: 16, rTop: 0.04, at: [kx, ky, zf + 0.065], noAO: true })); }
  // desktop printer (no markings)
  const p = new THREE.Group(), wht = M.paint(0xecece8, { rough: 0.42 }), dk = M.paint(0x2a2c30, { rough: 0.5 });
  p.add(box(1.38, 0.42, 1.02, wht, { at: [0, 0.21, 0], r: 0.045, seg: 3 }));
  p.add(box(1.26, 0.035, 0.9, M.paint(0xdedfdb, { rough: 0.4 }), { at: [0, 0.432, -0.02], r: 0.012 }));                     // scanner lid
  p.add(box(1.0, 0.11, 0.03, dk, { at: [0, 0.14, 0.505], cast: false }), box(0.92, 0.018, 0.34, M.paint(0xd4d5d1, { rough: 0.5 }), { at: [0, 0.1, 0.62], r: 0.006 }));
  p.add(box(0.46, 0.13, 0.02, dk, { at: [-0.36, 0.33, 0.512], rot: [-0.25, 0, 0], cast: false }), box(0.17, 0.08, 0.008, M('screenOff'), { at: [-0.46, 0.335, 0.524], rot: [-0.25, 0, 0], cast: false }));
  for (let i = 0; i < 3; i++) p.add(cyl(0.014, 0.008, M('plasticGray'), { axis: 'z', seg: 8, at: [-0.3 + i * 0.06, 0.33, 0.52], rot: [-0.25, 0, 0], cast: false }));
  p.position.set(0.15, H, -0.08); g.add(p);
  return g;
}
/** Open-back cube shelving. L along X, front (bin handles, book spines) toward +Z. cols = round(L / 1.2), rows = round(h / 1.2). */
function cubeShelf(L, Dp, h, seed) {
  const g = new THREE.Group(), R = rng(seed), wht = M('whiteLaminate'), F = 1.5 * IN, t = 0.6 * IN, cols = Math.max(1, Math.round(L / 1.2)), rows = Math.max(1, Math.round(h / 1.2));
  const cw = (L - 2 * F - (cols - 1) * t) / cols, ch = (h - 2 * F - (rows - 1) * t) / rows;
  for (const y of [F / 2, h - F / 2]) g.add(box(L, F, Dp, wht, { at: [0, y, 0], r: 0.008, seg: 1 }));
  for (const s of [-1, 1]) g.add(box(F, h - 2 * F, Dp, wht, { at: [s * (L / 2 - F / 2), h / 2, 0], r: 0.008, seg: 1 }));
  for (let i = 1; i < cols; i++) g.add(box(t, h - 2 * F, Dp - 0.03, wht, { at: [-L / 2 + F + i * (cw + t) - t / 2, h / 2, 0] }));
  for (let j = 1; j < rows; j++) g.add(box(L - 2 * F, t, Dp - 0.03, wht, { at: [0, F + j * (ch + t) - t / 2, 0] }));
  const fabs = [M('fabricGray'), M('fabricBeige'), M('fabricGrayDark'), M('fabricGray')];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x0 = -L / 2 + F + i * (cw + t), y0 = F + j * (ch + t), u = R(), pBin = j === 0 ? 0.55 : 0.22;
    if (u < pBin) { const bw = cw - 0.07, bh = ch - 0.1, bd = Dp - 0.1, fab = fabs[Math.floor(R() * 4)];
      g.add(box(bw, bh, bd, fab, { at: [x0 + cw / 2, y0 + bh / 2, 0], r: 0.035 }));
      g.add(box(bw - 0.09, 0.012, bd - 0.09, M.paint(0x3a3835, { rough: 1 }), { at: [x0 + cw / 2, y0 + bh - 0.004, 0], cast: false }));
      g.add(box(0.34, 0.1, 0.014, M('leatherBrown'), { at: [x0 + cw / 2, y0 + bh * 0.68, bd / 2 + 0.005], r: 0.006, cast: false })); }
    else if (u < pBin + 0.3) { const len = (cw - 0.08) * (0.55 + 0.45 * R()), b = books(len, Math.min(0.82, ch - 0.14), Math.min(0.6, Dp - 0.2), Math.floor(R() * 1e6));
      b.position.set(x0 + 0.03, y0, Dp / 2 - 0.1 - Math.min(0.6, Dp - 0.2) / 2); g.add(b); }
  }
  return g;
}
function curtain(w, d, h, ceilL, ceilR) {
  const g = new THREE.Group(), white = M('trim'), linen = once('linen2', () => { const m = M('linenWhite').clone(); m.color.set(0xe6e1d6); m.side = THREE.DoubleSide; m.name = 'linenCurtain'; return m; });
  g.add(box(w, 0.07, 0.075, white, { at: [0, h - 0.035, 0], r: 0.01, seg: 1 }));
  const n = Math.round(w * 3); for (let i = 0; i < n; i++) g.add(box(0.035, 0.06, 0.03, M('plasticWhite'), { at: [-w / 2 + (i + 0.5) * w / n, h - 0.09, 0], cast: false }));
  g.add(at(drape(w - 0.04, h - 0.14, linen, { folds: Math.round(w * 2.8), amp: 0.05 }), 0, h - 0.1, 0));
  g.add(box(w - 0.04, 0.16, 0.012, linen, { at: [0, h - 0.17, 0.0], cast: false }));                                        // header tape
  for (const [s, c] of [[-1, ceilL], [1, ceilR]]) if (c > h) g.add(cyl(0.022, c - h + 0.03, white, { seg: 8, at: [s * (w / 2 - 0.12), h - 0.01, 0] }), cyl(0.07, 0.03, white, { seg: 12, at: [s * (w / 2 - 0.12), c - 0.03, 0] }));
  return g;
}

// =====================================================================================================================
// Backup-power wall + EV charger
// =====================================================================================================================
const encGrey = () => M.paint(0x8b9096, { rough: 0.5, metal: 0.45 });
/** Home-battery cabinet, modelled facing +Z, back against the wall at -Dp/2. */
function battery(W, Dp, h, seed) {
  const g = new THREE.Group(), wht = M.paint(0xf3f3f0, { rough: 0.33 }), grey = M.paint(0xb9bcc0, { rough: 0.5 }), zinc = M('zinc'), bh = 0.24, bd = Dp - 0.14, zc = -Dp / 2 + 0.1 + bd / 2;
  g.add(box(W - 0.3, bh, bd - 0.16, M.paint(0x5a5e63, { rough: 0.6 }), { at: [0, bh / 2, zc - 0.02] }));
  g.add(box(W - 0.02, h - bh + 0.02, bd, wht, { at: [0, bh - 0.02 + (h - bh + 0.02) / 2, zc], r: 0.07, seg: 3 }));
  g.add(box(W - 0.5, 0.4, 0.1, zinc, { at: [0, h - 0.6, -Dp / 2 + 0.05] }), box(W - 0.5, 0.4, 0.1, zinc, { at: [0, 0.9, -Dp / 2 + 0.05] }));         // wall brackets
  const zf = zc + bd / 2;
  g.add(box(0.012, h - bh - 0.5, 0.006, grey, { at: [W / 2 - 0.5, bh + (h - bh) / 2, zf + 0.001], cast: false }));                                  // fascia seam
  g.add(box(0.04, 1.15, 0.012, M('lightCool'), { at: [W / 2 - 0.27, h - 1.05, zf + 0.004], r: 0.005, cast: false }));                               // status light strip
  g.add(box(0.07, 1.27, 0.008, M.paint(0x1b1c1e, { rough: 0.3 }), { at: [W / 2 - 0.27, h - 1.05, zf + 0.001], cast: false }));
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) g.add(box(0.008, 0.035, bd - 0.3, M.paint(0x2a2c2f, { rough: 0.7 }), { at: [s * (W / 2 - 0.012), bh + 0.3 + i * 0.09, zc], cast: false }));   // side vents
  // conduit up to a wireway on the wall
  const zw = -Dp / 2 + 0.17, yw = h + 0.95, eg = encGrey();
  for (const x of [-W / 2 + 0.45, -W / 2 + 0.75]) { g.add(cyl(0.045, yw - h + 0.06, zinc, { seg: 12, at: [x, h - 0.04, zw] })); g.add(cyl(0.065, 0.06, zinc, { seg: 12, at: [x, h - 0.005, zw] }), cyl(0.065, 0.05, zinc, { seg: 12, at: [x, yw - 0.05, zw] })); }
  g.add(box(W, 0.34, 0.34, eg, { at: [0, yw + 0.17, zw], r: 0.012, seg: 1 }));
  g.add(box(W - 0.06, 0.29, 0.012, M.paint(0x959aa0, { rough: 0.45, metal: 0.45 }), { at: [0, yw + 0.17, zw + 0.174], cast: false }));
  for (const x of [-W / 2 + 0.2, W / 2 - 0.2]) g.add(cyl(0.016, 0.012, zinc, { axis: 'z', seg: 8, at: [x, yw + 0.17, zw + 0.178], cast: false }));
  return g;
}
/** Wall-mounted electrical enclosure, modelled facing +Z, back on the wall at -Dp/2. inlet: adds a round generator-inlet cover. */
function enclosure(W, Dp, h, inlet) {
  const g = new THREE.Group(), eg = encGrey(), zinc = M('zinc'), st = Math.min(0.28, h * 0.17), y0 = st, y1 = h - st, bd = Dp - 0.04, zc = -Dp / 2 + bd / 2, zf = zc + bd / 2;
  g.add(box(W, y1 - y0, bd - 0.03, eg, { at: [0, (y0 + y1) / 2, zc - 0.015], r: 0.014, seg: 1 }));
  g.add(box(W - 0.07, y1 - y0 - 0.07, 0.035, M.paint(0x959aa0, { rough: 0.45, metal: 0.45 }), { at: [0, (y0 + y1) / 2, zf - 0.017], r: 0.01, seg: 1 }));   // door
  for (const y of [y0 + 0.25, y1 - 0.25]) g.add(cyl(0.02, 0.2, zinc, { seg: 8, at: [-W / 2 + 0.03, y - 0.1, zf - 0.005] }));                                 // hinges
  g.add(box(0.06, 0.22, 0.03, M('blackMetal'), { at: [W / 2 - 0.12, (y0 + y1) / 2, zf + 0.012], r: 0.01 }));                                               // latch
  const wy = y1 - Math.min(0.42, (y1 - y0) * 0.3);
  g.add(box(Math.min(0.5, W * 0.4), 0.16, 0.01, M('screenOff'), { at: [inlet ? 0 : -0.1, wy, zf + 0.002], r: 0.004, cast: false }));                       // indicator window
  for (let i = 0; i < (inlet ? 2 : 3); i++) g.add(cyl(0.012, 0.006, M('lightCool'), { axis: 'z', seg: 6, at: [(inlet ? -0.06 : -0.22) + i * 0.12, wy, zf + 0.006], cast: false }));
  if (inlet) { g.add(cyl(0.2, 0.05, M.paint(0x3a3d41, { rough: 0.5 }), { axis: 'z', seg: 24, at: [-0.05, y0 + (y1 - y0) * 0.36, zf] }), cyl(0.15, 0.03, M('plasticBlack'), { axis: 'z', seg: 24, at: [-0.05, y0 + (y1 - y0) * 0.36, zf + 0.05] }));
    g.add(box(0.1, 0.05, 0.05, zinc, { at: [-0.05, y0 + (y1 - y0) * 0.36 + 0.2, zf + 0.02], r: 0.01 })); }
  const xs = inlet ? [-0.25, 0.25] : [-0.5, 0, 0.5];
  for (const x of xs) for (const [a, b] of [[0, y0], [y1, h]]) { g.add(cyl(0.045, b - a, zinc, { seg: 12, at: [x * W / 1.8 * 1.2, a, zc - 0.03] })); g.add(cyl(0.065, 0.05, zinc, { seg: 12, at: [x * W / 1.8 * 1.2, a === 0 ? y0 - 0.05 : y1, zc - 0.03] })); }
  return g;
}
function conduitStub(w, d, h) {
  const g = new THREE.Group(), zinc = M('zinc'), r = Math.min(w, d) / 2 - 0.045;
  g.add(cyl(r, h - 0.3, zinc, { seg: 14 }));
  for (const y of [3.2, 6.4]) g.add(cyl(r + 0.014, 0.12, zinc, { seg: 14, at: [0, y, 0] }));
  g.add(cyl(r + 0.03, 0.05, zinc, { seg: 14 }));
  for (const y of [1.2, 4.6, 8.0]) { g.add(box(0.03, 0.09, 2 * r + 0.2, zinc, { at: [-r - 0.02, y, 0] }), box(2 * r + 0.05, 0.09, 0.02, zinc, { at: [-0.01, y, 0], rot: [0, 0, 0] }));
    g.add(box(w / 2 + 0.16, 0.07, 0.07, zinc, { at: [-(w / 2 + 0.16) / 2, y, 0] })); }
  g.add(box(w, 0.32, d, encGrey(), { at: [0, h - 0.16, 0], r: 0.012, seg: 1 }), box(w - 0.04, 0.26, 0.01, M.paint(0x959aa0, { rough: 0.45, metal: 0.45 }), { at: [w / 2 + 0.004, h - 0.16, 0], rot: [0, PI / 2, 0], cast: false }));
  return g;
}
/** Wall EV charger with the cable coiled over its holster, modelled facing +Z. The wall is 0.22 ft behind the footprint, so the housings run back to it. */
function evCharger(W, Dp) {
  const g = new THREE.Group(), wht = M.paint(0xf1f1ee, { rough: 0.3 }), dk = M.paint(0x26282c, { rough: 0.25 }), cable = M('rubberBlack'), grey = M('plasticGray');
  const bxc = -W / 2 + 0.33, zb = -Dp / 2, zw = zb - 0.22, zf = zb + 0.2, zh = zb + 0.11;
  g.add(box(0.62, 1.12, zf - zw, wht, { at: [bxc, 0.86, (zf + zw) / 2], r: 0.07, seg: 3 }));
  g.add(box(0.46, 0.94, 0.02, dk, { at: [bxc, 0.87, zf + 0.006], r: 0.008, cast: false }));
  g.add(box(0.022, 0.5, 0.01, M('lightCool'), { at: [bxc, 0.95, zf + 0.018], cast: false }));
  g.add(cyl(0.05, 0.08, grey, { seg: 12, at: [bxc, 0.23, zb + 0.06] }));                                                    // cable gland
  // holster + docked connector
  const hx = W / 2 - 0.3, hy = 1.06, cy = hy - 0.17, R = 0.25;
  g.add(box(0.27, 0.32, zh - zw, wht, { at: [hx, hy, (zh + zw) / 2], r: 0.04 }));
  g.add(cyl(0.075, 0.17, dk, { axis: 'z', seg: 16, at: [hx, hy, zh] }));
  g.add(box(0.1, 0.4, 0.1, dk, { at: [hx, hy - 0.17, zb + 0.31], r: 0.035, rot: [0.42, 0, 0] }));
  // cable: out of the gland, a low sweep into three loops hung over the holster, then up into the connector grip
  g.add(tube([[bxc, 0.25, zb + 0.06], [bxc + 0.02, 0.12, zb + 0.08], [bxc + 0.2, 0.06, zb + 0.12], [hx - R - 0.04, 0.3, zb + 0.14], [hx - R, cy, zb + 0.14]], 0.03, cable, { seg: 36, radial: 8 }));
  for (let i = 0; i < 3; i++) g.add(torus(R - i * 0.008, 0.03, cable, { rseg: 8, seg: 36, at: [hx + (i - 1) * 0.008, cy - i * 0.012, zb + 0.14 + i * 0.045], rot: [0.03 * (i - 1), 0, 0] }));
  g.add(tube([[hx + R - 0.016, cy - 0.02, zb + 0.23], [hx + R - 0.05, cy - 0.2, zb + 0.27], [hx + 0.08, cy - 0.3, zb + 0.33], [hx, hy - 0.36, zb + 0.37]], 0.03, cable, { seg: 18, radial: 8 }));
  return g;
}

// =====================================================================================================================
export function build(world) {
  const { D } = world, HT = D.heights, GZ = D.GZ, gi = D.garage_inner;
  /** Garage ceiling height (absolute Y) above a plan x: 10 ft plate, 4/12 vault to the 13 ft flat. */
  const ceilY = x => GZ + Math.min(HT.garage_flat, HT.garage_wall + Math.max(0, Math.min(x - gi[0], gi[2] - x)) * HT.garage_vault_pitch);
  const row = id => D.fu.find(f => f.id === id);

  register('sauna', (f, w, d) => sauna(w, d, f.h));
  register('plunge', (f, w, d) => plungeTub(w, d, f.h));
  register('chiller', (f, w, d) => chiller(w, d, f.h));

  register('loft', (f, w, d) => { const r = row('loft'); return storageLoft(w, d, f.h, ceilY((r.x0 + r.x1) / 2) - r.z0); });
  register('sup', (f, w, d) => paddleboard(w, d, f.h));
  register('kayak1', (f, w, d) => kayak(w, d, f.h, 0xe8751a));
  register('kayak2', (f, w, d) => turn(kayak(w, d, f.h, 0xc22a1f), '-z'));
  register('cab', (f, w, d) => garageCabinets(w, d, f.h));

  register('futon', (f, w, d) => turn(futon(d, w, f.h), '-x'));
  register('gtv', (f, w, d) => wallTV(w, d, f.h));
  register('gdesk2', (f, w, d) => standingDesk(w, d, 3.55));
  register('gchair', (f, w, d) => turn(taskChair(d, w, f.h, hash(f.id), -0.13), '-x'));
  register(['gward1', 'gward2'], (f, w, d) => at(caseGoods(w - 0.02, d - 0.1, f.h, [{ cells: [{ type: 'doors', pullY: -0.2, pullLen: 0.5 }] }],
    { mat: M('whiteLaminate'), style: 'slab', pull: 'barV', toe: 0.22, toeMat: M('whiteLaminate') }), 0, 0, -0.05));
  register('gcabinet', (f, w, d) => turn(pineCabinet(w, d, f.h), '-z'));
  register('cubeshelf', (f, w, d) => w >= d ? cubeShelf(w, d, f.h, hash(f.id)) : turn(cubeShelf(d, w, f.h, hash(f.id)), '-x'));
  register('gcurtain', (f, w, d) => { const r = row('gcurtain'), wx = (r.x0 + r.x1) / 2; return curtain(w, d, f.h, ceilY(wx - w / 2 + 0.12) - r.z0, ceilY(wx + w / 2 - 0.12) - r.z0); });

  register('battery', (f, w, d) => turn(battery(d, w, f.h, hash(f.id)), '+x'));
  register('epanel', (f, w, d) => turn(enclosure(d, w, f.h, f.id === 'genmodule'), '+x'));
  register('pvstub', (f, w, d) => conduitStub(w, d, f.h));
  register('evcharger', (f, w, d) => turn(evCharger(w, d), '-z'));
}

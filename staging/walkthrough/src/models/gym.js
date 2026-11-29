// Functional-fitness gym in the garage: lifting platform, 4-post rig with a loaded barbell, wall-ball target, climbing rope,
// ceiling strongback with gymnastic rings, glute-ham developer, reverse hyper, floor Nordic-curl station, curved slat-belt
// treadmill, air rower, studio cycle, fan bike, dumbbell / kettlebell rack, bumper-plate rack, vertical bar holder, benches,
// plyo box with slam balls and a wall storage rack.
//
// Every builder returns a group in LOCAL space (origin = centre of the plan rectangle on the slab, X = plan x, Z = plan y).
// Pieces that stand on the rubber floor are lifted by its thickness (MAT) so their feet rest ON the mats, not in them.
import * as THREE from 'three';
import * as BGU from 'three/addons/utils/BufferGeometryUtils.js';
import { box, bx, cyl, sphere, torus, lathe, tube, pipe, rod, extrude, slab, smoothOutline, cushion, G, at, mesh, canvasTex, rng, IN } from '../kit.js';
import M from '../materials.js';
import { register } from '../place.js';

const MAT = 0.0625;                 // rubber flooring thickness (placed by the common module)
const PI = Math.PI, H2 = PI / 2;
let BLK, PAD, RUB, CHR, STL, ZN, PLB, HOLE, KNURL, SEAM, UHMW, IRON;
const COL = { blue: 0x2c5c9c, yellow: 0xd2ab1c, green: 0x2c7a3c, red: 0xb1281f, grey: 0x7d8186 };

function initMats() {
  BLK = M('blackMetal'); PAD = M('vinylBlack'); RUB = M('rubberBlack'); CHR = M('chrome'); STL = M('steel'); ZN = M('zinc'); PLB = M('plasticBlack');
  KNURL = M.paint(0x8d9094, { rough: 0.62, metal: 1 });          // knurled sections of bar shafts and handles
  SEAM = M.tint('vinylBlack', 0x2a2a2a, { rough: 0.7 });         // piping / stitched seams on pads
  UHMW = M.paint(0x1c1c1d, { rough: 0.38 });                     // plastic liners on J-cups and spotter arms
  IRON = M.paint(0x1b1b1c, { rough: 0.72, metal: 0.45 });        // cast iron (kettlebells, change plates)
  HOLE = HOLE || holeMaterial();
}

// ---------------------------------------------------------------------------------------------------------------------
// Steel tube with a laser-cut hole pattern (texture: one hole per tile, 3 in across x 2 in along, scaled by hs)
// ---------------------------------------------------------------------------------------------------------------------
function holeMaterial() {
  const W = 192, H = 128, cx = W / 2, cy = H / 2, R = 30;
  const map = canvasTex(W, H, x => { x.fillStyle = '#131313'; x.fillRect(0, 0, W, H); x.fillStyle = '#2e2e2e'; x.beginPath(); x.arc(cx, cy, R + 5, 0, 7); x.fill(); x.fillStyle = '#000'; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill(); }, { repeat: true });
  // roughness (G) / metalness (B): powder coat outside, dead black inside the hole
  const orm = canvasTex(W, H, x => { x.fillStyle = 'rgb(0,128,150)'; x.fillRect(0, 0, W, H); x.fillStyle = 'rgb(0,255,0)'; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill(); }, { repeat: true, linear: true });
  const nor = canvasTex(W, H, x => { const id = x.createImageData(W, H), hgt = (i, j) => { const d = Math.hypot(i - cx, j - cy); return Math.min(1, Math.max(0, (d - R + 3) / 7)); };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const dx = (hgt(i + 1, j) - hgt(i - 1, j)) * 2.2, dy = (hgt(i, j + 1) - hgt(i, j - 1)) * 2.2, l = Math.hypot(dx, dy, 1), k = (j * W + i) * 4;
      id.data[k] = (-dx / l * 0.5 + 0.5) * 255; id.data[k + 1] = (dy / l * 0.5 + 0.5) * 255; id.data[k + 2] = (1 / l * 0.5 + 0.5) * 255; id.data[k + 3] = 255; }
    x.putImageData(id, 0, 0); }, { repeat: true, linear: true });
  const m = new THREE.MeshStandardMaterial({ map, roughnessMap: orm, metalnessMap: orm, normalMap: nor, color: 0xffffff, roughness: 1, metalness: 1 }); m.name = 'gymHoleSteel';
  return m;
}

/** Rectangular tube geometry: w along local X, h along local Y, length L along local Z (centred), softly chamfered long edges.
 *  o.holes: 'all' | 'side' (the +-X faces) | 'top' (the +-Y faces);  o.hs: hole scale (1 = 1 in holes at 2 in centres). */
function tubeGeo(w, h, L, o = {}) {
  const c = Math.min(o.c ?? 0.014, w * 0.3, h * 0.3), hw = w / 2, hh = h / 2, hs = o.hs || 1, U = 0.25 * hs, V = 2 * IN * hs, holes = o.holes || '', z0 = -L / 2, z1 = L / 2;
  const P = [[hw - c, -hh], [hw, -hh + c], [hw, hh - c], [hw - c, hh], [-hw + c, hh], [-hw, hh - c], [-hw, -hh + c], [-hw + c, -hh]];
  const N = [[0, -1], [1, 0], [1, 0], [0, 1], [0, 1], [-1, 0], [-1, 0], [0, -1]], pos = [], nor = [], uv = [];
  const v = (p, z, n, u, vv) => { pos.push(p[0], p[1], z); nor.push(n[0], n[1], n[2] || 0); uv.push(u, vv); };
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8, a = P[i], b = P[j], na = N[i], nb = N[j], flat = na[0] === nb[0] && na[1] === nb[1], side = na[0] !== 0;
    const holed = flat && (holes === 'all' || (side && holes === 'side') || (!side && holes === 'top'));
    const ua = holed ? (side ? a[1] : a[0]) / U + 0.5 : 0, ub = holed ? (side ? b[1] : b[0]) / U + 0.5 : 0, v0 = holed ? (o.phase || 0) : 0, v1 = holed ? v0 + L / V : 0;
    v(a, z0, na, ua, v0); v(b, z0, nb, ub, v0); v(b, z1, nb, ub, v1); v(a, z0, na, ua, v0); v(b, z1, nb, ub, v1); v(a, z1, na, ua, v1);
  }
  for (let i = 1; i < 7; i++) { v(P[0], z1, [0, 0, 1], 0, 0); v(P[i], z1, [0, 0, 1], 0, 0); v(P[i + 1], z1, [0, 0, 1], 0, 0); v(P[0], z0, [0, 0, -1], 0, 0); v(P[i + 1], z0, [0, 0, -1], 0, 0); v(P[i], z0, [0, 0, -1], 0, 0); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
/** Steel tube from p0 to p1. w = size across (horizontal for a sloping tube, world X for a vertical one), h = the other size. o.holes / o.hs / o.mat / o.upX / o.roll. */
function T(p0, p1, w = 0.25, h = 0.25, o = {}) {
  const a = new THREE.Vector3(...p0), b = new THREE.Vector3(...p1), L = a.distanceTo(b);
  const m = mesh(tubeGeo(w, h, L, o), o.mat || (o.holes ? HOLE : BLK), { keepUV: true });
  m.position.copy(a).add(b).multiplyScalar(0.5);
  const up = Math.abs(b.clone().sub(a).normalize().y) > 0.99 ? new THREE.Vector3(o.upX ? 1 : 0, 0, o.upX ? 0 : 1) : new THREE.Vector3(0, 1, 0);
  m.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(a, b, up));
  if (o.roll) m.rotateZ(o.roll);
  return m;
}

// ---------------------------------------------------------------------------------------------------------------------
// Small hardware
// ---------------------------------------------------------------------------------------------------------------------
/** Re-split the normals of a lathed / smooth mesh at edges sharper than `ang` so machined corners read crisply. */
function crease(m, ang = 0.55) { m.geometry = BGU.toCreasedNormals(m.geometry, ang); return m; }
function flat(m) { m.geometry.deleteAttribute('normal'); m.geometry.computeVertexNormals(); return m; }
function aim(g, axis) { const s = axis[0] === '-' ? -1 : 1, ax = axis.replace('-', ''); if (ax === 'x') g.rotation.z = -s * H2; else if (ax === 'z') g.rotation.x = s * H2; else if (s < 0) g.rotation.x = PI; return g; }
/** Hex bolt head + washer at p, head pointing along axis ('x','-x','y','-y','z','-z'). */
function bolt(p, axis = 'y', o = {}) {
  const r = o.r || 0.026, g = new THREE.Group(), m = o.mat || ZN;
  g.add(flat(cyl(r, o.h || 0.028, m, { seg: 6 })));
  if (o.washer !== false) g.add(cyl(r * 1.6, 0.007, m, { seg: 12 }));
  aim(g, axis); g.position.set(...p); return g;
}
/** Flat plate of any convex outline: origin p, in-plane axes u and v (unit vectors), outline [[a,b],...] counter-clockwise about u x v, thickness t (centred). */
function prism(p, u, v, poly, t, mat) {
  const U = new THREE.Vector3(...u), V = new THREE.Vector3(...v), Nn = new THREE.Vector3().crossVectors(U, V).normalize(), O = new THREE.Vector3(...p), pos = [];
  const pt = (q, s) => O.clone().addScaledVector(U, q[0]).addScaledVector(V, q[1]).addScaledVector(Nn, s * t / 2), push = (...vs) => vs.forEach(x => pos.push(x.x, x.y, x.z)), n = poly.length;
  for (let i = 1; i < n - 1; i++) { push(pt(poly[0], 1), pt(poly[i], 1), pt(poly[i + 1], 1)); push(pt(poly[0], -1), pt(poly[i + 1], -1), pt(poly[i], -1)); }
  for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; push(pt(a, -1), pt(b, -1), pt(b, 1), pt(a, -1), pt(b, 1), pt(a, 1)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return mesh(g, mat || BLK);
}
/** Triangular gusset with clipped tips: corner p, legs a along u and b along v. */
function gusset(p, u, v, a, b, t = 0.02, mat) { const k = Math.min(a, b) * 0.16; return prism(p, u, v, [[0, 0], [a, 0], [a, k], [k, b], [0, b]], t, mat); }
/** Profile [[z,y],...] extruded along X from x0 to x1 (side plates, shrouds, brackets). */
function exX(pts, x0, x1, mat, o = {}) { return extrude(pts, x1 - x0, mat, Object.assign({}, o, { rot: [0, -H2, 0], at: [x1, o.y || 0, o.z || 0] })); }
/** Profile [[x,y],...] extruded along Z from z0 to z1. */
function exZ(pts, z0, z1, mat, o = {}) { return extrude(pts, z1 - z0, mat, Object.assign({}, o, { at: [o.x || 0, o.y || 0, z0] })); }
/** Solid of revolution about the X axis: profile [[radius, x],...] (counter-clockwise in the radius / axis plane). */
function latheX(profile, mat, o = {}) { const g = new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(Math.max(p[0], 1e-4), p[1])), o.seg || 24); g.rotateZ(-H2); const m = mesh(g, mat, o); return o.crease ? crease(m, o.crease) : m; }
function latheZ(profile, mat, o = {}) { const g = new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(Math.max(p[0], 1e-4), p[1])), o.seg || 24); g.rotateX(H2); const m = mesh(g, mat, o); return o.crease ? crease(m, o.crease) : m; }
/** Rubber levelling foot standing on y = 0 with a threaded stem up to `top`. */
function foot(x, z, o = {}) { const r = o.r || 0.075, g = new THREE.Group(); g.add(lathe([[0.001, 0], [r, 0], [r, 0.025], [r * 0.8, 0.045], [0.001, 0.045]], RUB, { seg: 14 }), cyl(0.02, (o.top || 0.1) - 0.04, ZN, { seg: 8, at: [0, 0.04, 0] })); g.position.set(x, o.y || 0, z); return g; }
/** Transport wheel (axis along X), centred on its hub. */
function wheel(r = 0.12, w = 0.09, o = {}) {
  const g = new THREE.Group(), a = w / 2;
  g.add(latheX([[r * 0.62, -a], [r * 0.93, -a], [r, -a * 0.55], [r, a * 0.55], [r * 0.93, a], [r * 0.62, a]], o.tyre || RUB, { seg: 20, crease: 0.6 }));
  g.add(latheX([[0.001, -a * 0.8], [r * 0.64, -a * 0.8], [r * 0.64, a * 0.8], [0.001, a * 0.8]], o.hub || M('plasticGray'), { seg: 16 }));
  g.add(cyl(r * 0.2, w * 1.25, ZN, { axis: 'x', center: true, seg: 8 }));
  return g;
}
/** Vinyl gym pad with piped (stitched) top seam; sits on y = 0. */
function pad(w, h, d, o = {}) { return cushion(w, h, d, o.mat || PAD, Object.assign({ r: Math.min(0.045, h * 0.4), puff: 0.012, welt: true, weltMat: SEAM, dens: 5 }, o)); }
/** Foam roller pad (axis along Z, centred): vinyl cover with seamed ends and steel end washers. */
function rollerPad(r, L, o = {}) {
  const g = new THREE.Group(), a = L / 2, e = Math.min(0.045, r * 0.3);
  g.add(latheZ([[0.03, -a], [r - e, -a], [r - e * 0.3, -a + e * 0.3], [r, -a + e], [r, a - e], [r - e * 0.3, a - e * 0.3], [r - e, a], [0.03, a]], o.mat || PAD, { seg: 20 }));
  for (const s of [-1, 1]) { g.add(torus(r - e * 0.55, 0.007, SEAM, { at: [0, 0, s * (a - e * 0.45)], rseg: 5, seg: 24 }));
    g.add(cyl(Math.min(0.09, r * 0.4), 0.012, ZN, { axis: 'z', center: true, seg: 14, at: [0, 0, s * (a + 0.004)] })); g.add(bolt([0, 0, s * (a + 0.008)], s > 0 ? 'z' : '-z', { washer: false, r: 0.03 })); }
  if (o.axis === 'x') g.rotation.y = H2;
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Weights
// ---------------------------------------------------------------------------------------------------------------------
/** Bumper plate, axis along X, centred. diam / thick in feet, color = rubber colour (default black). o.iron: thin cast change plate. */
function bumperPlate(diam = 1.476, thick = 0.22, color = null, o = {}) {
  const g = new THREE.Group(), R = diam / 2, t = thick / 2, r0 = 0.085, rh = Math.min(0.2, R * 0.42), seg = o.seg || 30;
  const mat = o.iron ? IRON : color == null ? RUB : M.paint(color, { rough: 0.86 });
  const rd = rh + 0.05, rb = R * 0.68, d = t * (o.iron ? 0.55 : 0.45), e = Math.min(0.035, t * 0.55);
  // one face, hub to rim: raised hub boss, recessed dish, bead, raised outer band, radiused edge
  const face = s => [[rh, s * t * 0.9], [rd - 0.02, s * t * 0.9], [rd, s * d], [rb - 0.035, s * d], [rb - 0.02, s * (d + t * 0.12)], [rb - 0.005, s * d], [rb + 0.02, s * t], [R - e, s * t], [R - e * 0.3, s * (t - e * 0.3)], [R, s * (t - e)]];
  g.add(latheX([...face(-1), ...face(1).reverse()], mat, { seg, crease: 0.5 }));
  g.add(latheX([[r0, -t - 0.004], [rh - 0.01, -t - 0.004], [rh + 0.004, -t * 0.9], [rh + 0.004, t * 0.9], [rh - 0.01, t + 0.004], [r0, t + 0.004], [r0, -t - 0.004]], o.iron ? IRON : STL, { seg: 20, crease: 0.5 }));
  return g;
}
const PLATE = { 45: [1.476, 0.215], 35: [1.476, 0.175], 25: [1.476, 0.135], 15: [1.476, 0.095], 10: [1.476, 0.075] };
const plate = (lb, color, o) => bumperPlate(PLATE[lb][0], PLATE[lb][1], color, o);

/** Olympic barbell along X, centred, 7.2 ft. o.shaft / o.sleeve materials, o.plates: [[lb, colour], ...] loaded on each side (inside out), o.collars. */
function barbell(o = {}) {
  const g = new THREE.Group(), shaft = o.shaft || CHR, sl = o.sleeve || CHR, half = o.half || 3.6, sh = 2.15, rS = 0.046, rSl = 0.082, seg = o.seg || 14;
  g.add(cyl(rS, 2 * sh, shaft, { axis: 'x', center: true, seg }));
  const knurl = (a, b) => g.add(cyl(rS + 0.0018, b - a, o.knurl || KNURL, { axis: 'x', center: true, seg, open: true, at: [(a + b) / 2, 0, 0] }));
  if (o.centerKnurl !== false) knurl(-0.2, 0.2);
  for (const s of [-1, 1]) {
    knurl(s * 0.52, s * 1.3); knurl(s * 1.335, s * 1.98);
    g.add(latheX([[rS, 0], [0.105, 0], [0.118, 0.012], [0.118, 0.1], [rSl, 0.112], [rSl, half - sh - 0.012], [rSl - 0.012, half - sh], [0.03, half - sh]], sl, { crease: 0.5, seg: seg + 4, at: [s * sh, 0, 0], rot: [0, s < 0 ? PI : 0, 0] }));
    g.add(cyl(0.05, 0.004, M('steelDark'), { axis: 'x', center: true, seg: 10, at: [s * (half - 0.001), 0, 0] }));
    let x = sh + 0.105;
    for (const [lb, col] of o.plates || []) { const th = PLATE[lb][1]; g.add(at(plate(lb, col, { seg: o.plateSeg || 32 }), s * (x + th / 2), 0, 0)); x += th + 0.004; }
    if (o.collars) { // clamp collar with a release lever
      g.add(latheX([[rSl + 0.002, 0], [0.15, 0], [0.16, 0.012], [0.16, 0.1], [0.15, 0.112], [rSl + 0.002, 0.112]], PLB, { seg: 18, at: [s * (x + (s < 0 ? 0.112 : 0)), 0, 0] }));
      g.add(box(0.07, 0.035, 0.2, M.paint(COL.red, { rough: 0.5 }), { at: [s * (x + 0.056), 0.165, 0.02], r: 0.01, rot: [0.25, 0, 0] })); }
  }
  return g;
}

/** Rubber hex dumbbell along X, centred, resting height = half the head size. lb = weight (sets the head size). o.color for small neoprene bells. */
function dumbbell(lb = 20, o = {}) {
  const k = Math.cbrt(lb / 10), F = 0.25 * k, Lh = 0.155 * k, Rc = F / 2 / Math.cos(PI / 6), hl = o.handle || 0.44, rH = 0.05 + 0.004 * k, g = new THREE.Group(), b = Math.min(0.022, Lh * 0.2);
  const hm = o.color != null ? M.paint(o.color, { rough: 0.85 }) : RUB;
  for (const s of [-1, 1]) {
    const hd = flat(latheX([[0.001, 0], [Rc - b, 0], [Rc, b], [Rc, Lh - b], [Rc - b, Lh], [0.001, Lh]], hm, { seg: 6 })); hd.position.x = s > 0 ? hl / 2 : -hl / 2 - Lh; g.add(hd);
    if (o.color == null) g.add(cyl(rH * 1.45, 0.02, CHR, { axis: 'x', center: true, seg: 12, at: [s * (hl / 2 - 0.01), 0, 0] }));
  }
  if (o.color != null) g.add(cyl(rH * 0.85, hl, hm, { axis: 'x', center: true, seg: 10 }));
  else { g.add(latheX([[rH * 0.9, -hl / 2], [rH * 0.9, -hl * 0.36], [rH * 1.08, 0], [rH * 0.9, hl * 0.36], [rH * 0.9, hl / 2]], CHR, { seg: 12 })); g.add(latheX([[rH * 0.96, -hl * 0.3], [rH * 1.1, 0], [rH * 0.96, hl * 0.3]], KNURL, { seg: 12 })); }
  g.userData.size = { F, len: hl + 2 * Lh }; return g;
}
const dbSize = lb => { const k = Math.cbrt(lb / 10); return { F: 0.25 * k, len: 0.44 + 0.31 * k }; };

/** Cast kettlebell standing on y = 0; handle spans X. */
function kettlebell(lb = 35, o = {}) {
  const r = 0.2 * Math.cbrt(lb / 10) + 0.03, g = new THREE.Group(), prof = [[0.001, 0], [r * 0.6, 0], [r * 0.72, r * 0.05]];
  for (let i = 0; i <= 10; i++) { const a = -0.95 + i * (0.95 + 1.0) / 10; prof.push([Math.max(0.02, r * Math.cos(a)), r * 0.86 + r * Math.sin(a)]); }
  prof.push([0.001, r * 1.72]);
  g.add(lathe(prof, IRON, { seg: 22 }));
  const hr = Math.min(0.062, r * 0.19), w = r * 0.6;
  g.add(tube([[-w * 0.8, r * 1.45, 0], [-w * 1.08, r * 2.0, 0], [-w * 0.95, r * 2.5, 0], [-w * 0.45, r * 2.78, 0], [w * 0.45, r * 2.78, 0], [w * 0.95, r * 2.5, 0], [w * 1.08, r * 2.0, 0], [w * 0.8, r * 1.45, 0]], hr, IRON, { seg: 28, radial: 9 }));
  if (o.band != null) for (const s of [-1, 1]) g.add(torus(hr + 0.004, 0.012, M.paint(o.band, { rough: 0.6 }), { axis: 'y', at: [s * w * 1.05, r * 1.86, 0], rseg: 6, seg: 14 }));
  g.userData.r = r; return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Lifting platform
// ---------------------------------------------------------------------------------------------------------------------
function platform(w, d, h) {
  const g = new THREE.Group(), fr = 0.07, lane = 3.85, hw = w / 2, hd = d / 2, wood = M('oak'), rub = M('rubber');
  for (const s of [-1, 1]) {   // two plywood sheets with a hairline joint, oak face veneer, grain along the lane
    g.add(bx(-lane / 2, lane / 2, 0.02, h, s < 0 ? -hd + fr : 0.004, s < 0 ? -0.004 : hd - fr, wood, { grain: 'z' }));
    g.add(bx(s * (lane / 2 + 0.03), s * (hw - fr), 0.02, h - 0.004, -hd + fr, hd - fr, rub, {}));           // rubber landing strips
    g.add(bx(s * (lane / 2), s * (lane / 2 + 0.03), 0, h + 0.003, -hd + fr, hd - fr, BLK));                    // flat-bar divider
    g.add(bx(s * (hw - fr), s * hw, 0, h + 0.004, -hd, hd, BLK)); g.add(bx(-hw + fr, hw - fr, 0, h + 0.004, s * (hd - fr), s * hd, BLK));   // angle-iron frame
    for (const t of [-1, 1]) { // welded corner plates with countersunk anchors
      g.add(prism([s * hw, h + 0.008, t * hd], [-s, 0, 0], [0, 0, -t], s * t > 0 ? [[0, 0], [0, 0.42], [0.1, 0.42], [0.42, 0.1], [0.42, 0]] : [[0, 0], [0.42, 0], [0.42, 0.1], [0.1, 0.42], [0, 0.42]], 0.012, BLK));
      g.add(bolt([s * (hw - 0.12), h + 0.014, t * (hd - 0.12)], 'y', { r: 0.022, h: 0.012, washer: false }));
      for (const q of [-0.5, 0, 0.5]) g.add(bolt([s * (hw - fr / 2), h + 0.004, q * d * 0.6], 'y', { r: 0.018, h: 0.008, washer: false }));
    }
  }
  g.add(bx(-lane / 2, lane / 2, 0, 0.02, -hd + fr, hd - fr, BLK, { cast: false }));
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Four-post rig
// ---------------------------------------------------------------------------------------------------------------------
function rig(w, d, h) {
  const g = new THREE.Group(), UX = 1.9, ZF = 1.45, ZR = -1.7, S = 0.25, hs = S / 2, yF = 0.15, yR = MAT, top = h - S / 2;
  const posts = [[-UX, ZF, yF], [UX, ZF, yF], [-UX, ZR, yR], [UX, ZR, yR]];
  for (const [x, z, y0] of posts) {
    const sx = Math.sign(x), sz = z > 0 ? 1 : -1;
    g.add(T([x, y0 + 0.03, z], [x, h - 0.012, z], S, S, { holes: 'all' }));
    g.add(box(S - 0.01, 0.012, S - 0.01, PLB, { at: [x, h - 0.006, z] }));                                     // plastic end cap
    g.add(box(0.66, 0.03, 0.66, BLK, { at: [x, y0 + 0.015, z] }));                                             // base plate, anchored
    for (const a of [-1, 1]) for (const b of [-1, 1]) g.add(bolt([x + a * 0.25, y0 + 0.03, z + b * 0.25], 'y', { r: 0.03, h: 0.03 }));
    for (const a of [-1, 1]) { g.add(gusset([x + a * hs, y0 + 0.03, z], [a, 0, 0], [0, 1, 0], 0.19, 0.34)); g.add(gusset([x, y0 + 0.03, z + a * hs], [0, 0, a], [0, 1, 0], 0.19, 0.34)); }
    // through-bolts of the top cross-members (heads on the outer faces)
    for (const dy of [-1, 1]) { g.add(bolt([x + sx * hs, top + dy * 0.083, z], sx > 0 ? 'x' : '-x')); g.add(bolt([x, top + dy * 0.083, z + sz * hs], sz > 0 ? 'z' : '-z')); }
  }
  const flange = (p, n) => g.add(box(n === 'x' ? 0.02 : 0.25, 0.25, n === 'x' ? 0.25 : 0.02, BLK, { at: p }));
  const crossX = (y, z, o = {}) => { g.add(T([-UX + hs + 0.02, y, z], [UX - hs - 0.02, y, z], o.w || S, o.h || S, { holes: o.holes ?? 'side', hs: o.hs })); for (const s of [-1, 1]) flange([s * (UX - hs - 0.01), y, z], 'x'); };
  const crossZ = (y, x, o = {}) => { g.add(T([x, y, ZR + hs + 0.02], [x, y, ZF - hs - 0.02], S, S, { holes: o.holes ?? 'side' })); flange([x, y, ZR + hs + 0.01], 'z'); flange([x, y, ZF - hs - 0.01], 'z'); };
  crossX(top, ZF); crossX(top, ZR); crossZ(top, -UX); crossZ(top, UX);
  crossX(1.1, ZR);                                                                                             // rear stabiliser
  for (const s of [-1, 1]) { for (const dy of [-1, 1]) g.add(bolt([s * (UX + hs), 1.1 + dy * 0.083, ZR], s > 0 ? 'x' : '-x')); }
  // pull-up bar across the front, on laser-cut end brackets
  const yP = 7.95;
  g.add(cyl(0.052, 2 * (UX - hs) - 0.02, ZN, { axis: 'x', center: true, seg: 16, at: [0, yP, ZF] }));
  for (const s of [-1, 1]) { g.add(prism([s * (UX - hs - 0.012), yP, ZF], [0, 0, 1], [0, 1, 0], [[-0.125, -0.26], [0.125, -0.26], [0.125, 0.2], [0.06, 0.26], [-0.06, 0.26], [-0.125, 0.2]], 0.024, BLK));
    g.add(cyl(0.075, 0.05, BLK, { axis: 'x', center: true, seg: 14, at: [s * (UX - hs - 0.045), yP, ZF] }));
    for (const dy of [-0.17, 0.17]) g.add(bolt([s * (UX + hs), yP + dy, ZF], s > 0 ? 'x' : '-x')); }

  // J-cups (sandwich plates + plastic liner) on the front faces, carrying the bar
  const zf = ZF + hs, yJ = 4.5, zB = zf + 0.2;
  const jp = [[-0.27, 0.45], [-0.27, 0.12], [-0.02, -0.28], [0.3, -0.13], [0.37, -0.06], [0.37, 0.15], [0.315, 0.15], [0.3, 0], [0.085, 0], [0.065, 0.45]];
  for (const s of [-1, 1]) {
    const x = s * UX;
    for (const a of [-1, 1]) g.add(exX(jp, x + a * (hs + 0.012) - 0.012, x + a * (hs + 0.012) + 0.012, BLK, { y: yJ, z: zf }));
    g.add(box(S, 0.035, 0.24, UHMW, { at: [x, yJ - 0.016, zf + 0.19] }), box(S, 0.44, 0.03, UHMW, { at: [x, yJ + 0.2, zf + 0.06] }), box(S, 0.17, 0.035, UHMW, { at: [x, yJ + 0.06, zf + 0.325] }));
    g.add(box(S, 0.05, 0.36, BLK, { at: [x, yJ - 0.15, zf + 0.17], rot: [0.44, 0, 0] }));
    for (const a of [-1, 1]) { g.add(bolt([x + a * (hs + 0.024), yJ - 0.1, zf + 0.2], a > 0 ? 'x' : '-x', { r: 0.02 })); g.add(bolt([x + a * (hs + 0.024), yJ + 0.32, zf - 0.125], a > 0 ? 'x' : '-x', { r: 0.03, mat: CHR })); }
    // spotter arm below
    const yS = 2.85, L = 0.8;
    g.add(T([x, yS, zf], [x, yS, zf + L], S, S, { holes: 'side' })); g.add(box(S - 0.03, 0.03, L - 0.02, UHMW, { at: [x, yS + hs + 0.012, zf + L / 2] })); g.add(box(S - 0.01, S - 0.01, 0.012, PLB, { at: [x, yS, zf + L + 0.005] }));
    for (const a of [-1, 1]) { g.add(prism([x + a * (hs + 0.012), yS, zf], [0, 0, 1], [0, 1, 0], a > 0 ? [[-0.27, -0.3], [0, -0.42], [0.3, -0.125], [0.3, 0.125], [0, 0.125], [-0.27, 0.2]] : [[-0.27, -0.3], [0, -0.42], [0.3, -0.125], [0.3, 0.125], [0, 0.125], [-0.27, 0.2]], 0.024, BLK));
      g.add(bolt([x + a * (hs + 0.024), yS, zf + 0.15], a > 0 ? 'x' : '-x', { r: 0.022 })); g.add(bolt([x + a * (hs + 0.024), yS - 0.2, zf + 0.02], a > 0 ? 'x' : '-x', { r: 0.022 })); g.add(bolt([x + a * (hs + 0.024), yS - 0.05, zf - 0.125], a > 0 ? 'x' : '-x', { r: 0.03, mat: CHR })); }
  }
  g.add(at(barbell({ plates: [[45, COL.blue]], collars: true }), 0, yJ + 0.047, zB));

  // plate storage horns on the rear uprights
  const zr = ZR - hs, horn = (x, y, list) => { g.add(box(0.22, 0.34, 0.02, BLK, { at: [x, y, zr - 0.01] })); for (const a of [-1, 1]) g.add(bolt([x + a * 0.07, y + a * 0.12, zr - 0.02], '-z', { r: 0.02 }));
    g.add(cyl(0.082, 0.66, STL, { axis: 'z', center: true, seg: 16, at: [x, y, zr - 0.34] })); g.add(cyl(0.095, 0.03, BLK, { axis: 'z', center: true, seg: 16, at: [x, y, zr - 0.035] }));
    let z = zr - 0.06; for (const [lb, col] of list) { const th = PLATE[lb][1], p = plate(lb, col, { seg: 22 }); p.rotation.y = H2; p.position.set(x, y, z - th / 2); g.add(p); z -= th + 0.005; } };
  horn(-UX, 1.02, [[45], [45]]); horn(UX, 1.02, [[45], [35, COL.yellow]]); horn(-UX, 2.62, [[25, COL.green], [10, COL.grey]]); horn(UX, 2.62, [[25, COL.green]]); horn(-UX, 4.2, []); horn(UX, 4.2, [[10, COL.grey]]);
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Webbing / band helpers
// ---------------------------------------------------------------------------------------------------------------------
function ribbonPoly(path, t) {
  const n = path.length, L = [], Rr = [];
  for (let i = 0; i < n; i++) { const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    L.push([path[i][0] + nx * t / 2, path[i][1] + ny * t / 2]); Rr.push([path[i][0] - nx * t / 2, path[i][1] - ny * t / 2]); }
  return [...L, ...Rr.reverse()];
}
const arc = (cx, cy, r, a0, a1, n = 8) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
/** Flat webbing following a path [[x,y],...] in the XY plane; its width runs along Z, centred on zc. */
function web(path, zc, width, t, mat) { return exZ(ribbonPoly(path, t), zc - width / 2, zc + width / 2, mat); }

// ---------------------------------------------------------------------------------------------------------------------
// Wall-ball target, climbing rope, strongback, ring straps and rings
// ---------------------------------------------------------------------------------------------------------------------
function wallTarget(w, d, h) {
  const g = new THREE.Group(), R = Math.min(w, h) / 2 - 0.1, cy = h / 2, zf = d / 2, paint = M.paint(0xd6b23a, { rough: 0.5, metal: 0.25 }), blk = M.paint(0x151515, { rough: 0.6 });
  g.add(latheZ([[0.001, -0.014], [R - 0.012, -0.014], [R, -0.004], [R, 0.014], [R - 0.03, 0.014], [R - 0.04, 0.006], [0.001, 0.006]], paint, { seg: 44, crease: 0.5, at: [0, cy, zf - 0.014] }));
  g.add(latheZ([[R * 0.56, 0], [R * 0.68, 0], [R * 0.68, 0.003], [R * 0.56, 0.003]], blk, { seg: 40, at: [0, cy, zf - 0.008], cast: false }));
  g.add(cyl(R * 0.16, 0.003, blk, { axis: 'z', seg: 20, at: [0, cy, zf - 0.008], cast: false }));
  for (let i = 0; i < 4; i++) { const a = PI / 4 + i * H2; g.add(bolt([R * 0.36 * Math.cos(a), cy + R * 0.36 * Math.sin(a), zf - 0.008], 'z', { r: 0.022, h: 0.016 })); }
  // short stand-off bracket back to the loft face
  const zw = -0.075 - d / 2 + 0.025;                                   // wall plate, just behind the plan rectangle
  g.add(box(0.46, 0.8, 0.02, BLK, { at: [0, cy, zw + 0.01] }));
  for (const a of [-1, 1]) for (const b of [-1, 1]) g.add(bolt([a * 0.17, cy + b * 0.32, zw + 0.02], 'z', { r: 0.024 }));
  g.add(T([0, cy, zw + 0.02], [0, cy, zf - 0.026], 0.2, 0.2)); for (const a of [-1, 1]) g.add(T([a * 0.16, cy, zw + 0.02], [a * 0.3, cy, zf - 0.026], 0.03, 0.14));
  return g;
}

function climbingRope(h) {
  const g = new THREE.Group(), fib = M.tex('rough_linen', { tile: 0.4, useDiff: false, color: 0xb48c52, rough: 1, normal: 1.4 }), whip = M.paint(0x17130f, { rough: 0.95 });
  const yE = h - 0.1, yC = yE - 0.115, yL = yC - 0.126, yT = yL - 0.6, y0 = 0.42, pitch = 0.46, off = 0.033, rs = 0.037;
  for (let k = 0; k < 3; k++) {            // three laid strands
    const pts = [], n = Math.round((yT - y0) / pitch * 9);
    for (let i = 0; i <= n; i++) { const y = y0 + (yT - y0) * i / n, a = y / pitch * 2 * PI + k * 2 * PI / 3; pts.push([off * Math.cos(a), y, off * Math.sin(a)]); }
    g.add(tube(pts, rs, fib, { seg: n, radial: 6 }));
  }
  g.add(cyl(0.072, 0.26, whip, { seg: 12, at: [0, y0 - 0.02, 0] }));                           // whipped end
  g.add(cyl(0.08, 0.1, fib, { rTop: 0.06, seg: 10, at: [0, y0 - 0.12, 0] }));                  // frayed tail
  g.add(cyl(0.066, 0.46, fib, { rTop: 0.08, seg: 10, at: [0, yT - 0.02, 0] }));                // eye splice
  for (const y of [yT - 0.02, yT + 0.36]) g.add(cyl(0.085, 0.08, whip, { seg: 12, at: [0, y, 0] }));
  g.add(torus(0.105, 0.048, fib, { at: [0, yL, 0], rseg: 8, seg: 24 }));                       // rope eye
  g.add(torus(0.085, 0.016, STL, { axis: 'x', at: [0, yC, 0], rseg: 6, seg: 20 }));            // steel link
  g.add(torus(0.07, 0.02, ZN, { at: [0, yE, 0], rseg: 6, seg: 20 }));                          // eye bolt in the strongback
  g.add(cyl(0.024, 0.04, ZN, { seg: 8, at: [0, h - 0.04, 0] }), cyl(0.065, 0.008, ZN, { seg: 12, at: [0, h - 0.008, 0] }));
  return g;
}

function strongback(w, d, h, eyes = []) {
  const g = new THREE.Group(), wood = M('pine'), bw = 0.27, gap = 0.1;                         // gap: beam top to the garage ceiling
  for (const s of [-1, 1]) g.add(box(bw / 2 - 0.002, h - 0.012, d, wood, { at: [s * bw / 4, 0.012 + (h - 0.012) / 2, 0], r: 0.006, grain: 'z' }));   // doubled 2x beam
  g.add(box(bw - 0.07, gap, d - 0.3, M('plywood'), { at: [0, h + gap / 2, 0] }));               // pack-out to the ceiling
  for (const q of [-0.45, -0.225, 0, 0.225, 0.45]) { const z = q * d;                           // steel strap brackets wrapping the beam up to the ceiling
    g.add(box(bw + 0.024, 0.012, 0.2, BLK, { at: [0, 0.006, z] }));
    for (const s of [-1, 1]) { g.add(box(0.012, h + gap, 0.2, BLK, { at: [s * (bw / 2 + 0.006), (h + gap) / 2, z] }));
      for (const y of [0.16, 0.44]) g.add(bolt([s * (bw / 2 + 0.012), y, z], s > 0 ? 'x' : '-x', { r: 0.022 })); }
    for (const dz of [-0.4, 0.4]) g.add(bolt([0, 0.014, z + dz], '-y', { r: 0.03, h: 0.014 }));   // lag screws up into the joists
  }
  for (const z of eyes) { g.add(box(0.2, 0.012, 0.2, ZN, { at: [0, 0.006, z] })); for (const s of [-1, 1]) g.add(bolt([s * 0.07, 0.012, z + s * 0.07], '-y', { r: 0.016, h: 0.008, washer: false })); }
  return g;
}

/** Ring strap: webbing from an eye bolt, down through the ring (inside top of the ring at loopY) and back up into a cam buckle. */
function ringStrap(h, loopY) {
  const g = new THREE.Group(), wb = M.paint(0x141414, { rough: 0.95 }), yl = M.paint(0xd9b51f, { rough: 0.9 }), W = 0.125, t = 0.012;
  const yE = h - 0.12, yBar = yE - 0.09, yRc = loopY + 0.052, yB = loopY + 1.3;
  const path = [[-0.014, yB + 0.1], [-0.014, yBar - 0.14], ...arc(0, yBar, 0.028, PI, 0, 8), [0.014, yBar - 0.14], [0.014, yB + 0.25], [0.06, yRc + 0.07], ...arc(0, yRc, 0.06, 0, -PI, 10), [-0.06, yRc + 0.07], [-0.024, yB - 0.03]];
  const tail = [[-0.046, yB + 0.11], [-0.066, yB - 0.08], [-0.07, yB - 0.6]];
  for (const pth of [path, tail]) { g.add(web(pth, 0, W, t, wb)); g.add(web(pth, 0, W * 0.36, t + 0.003, yl)); }
  g.add(box(0.05, 0.19, W + 0.035, ZN, { at: [-0.03, yB + 0.04, 0], r: 0.008 }));               // cam buckle
  g.add(box(0.018, 0.12, W * 0.8, STL, { at: [-0.066, yB + 0.1, 0], rot: [0, 0, -0.3] }));
  g.add(torus(0.09, 0.02, ZN, { axis: 'x', at: [0, yE, 0], rseg: 6, seg: 22 }));                // eye bolt
  g.add(cyl(0.024, 0.03, ZN, { seg: 8, at: [0, h - 0.035, 0] }), cyl(0.065, 0.008, ZN, { seg: 12, at: [0, h - 0.008, 0] }));
  return g;
}
const gymRing = h => torus(0.3355, 0.052, M('pine'), { axis: 'x', at: [0, h / 2, 0], rseg: 12, seg: 44 });

// ---------------------------------------------------------------------------------------------------------------------
// Glute-ham developer (hip pads at the -X end, foot plate and rollers on a sliding carriage at the +X end)
// ---------------------------------------------------------------------------------------------------------------------
function ghd(w, d, h) {
  const g = new THREE.Group(), S = 0.25, yS = 0.2, cap = (x, y, z, ax) => g.add(box(ax === 'x' ? 0.012 : S - 0.01, S - 0.01, ax === 'x' ? S - 0.01 : 0.012, PLB, { at: [x, y, z] }));
  g.add(T([-2.475, yS, 0], [2.475, yS, 0], S, S));                                             // spine
  for (const [x, hz] of [[-2.6, 1.3], [2.6, 1.15]]) {
    g.add(T([x, yS, -hz], [x, yS, hz], S, S));
    for (const s of [-1, 1]) { g.add(foot(x, s * (hz - 0.16), { top: yS - 0.12, r: 0.1 })); cap(x, yS, s * (hz + 0.005), 'z'); }
    g.add(box(0.62, 0.014, 0.56, BLK, { at: [x - Math.sign(x) * 0.18, yS + 0.132, 0] }));        // fish plate over the joint
    for (const a of [-1, 1]) for (const b of [-1, 1]) g.add(bolt([x - Math.sign(x) * 0.18 + a * 0.22, yS + 0.139, b * 0.2], 'y'));
  }
  for (const s of [-1, 1]) {                                                                   // transport wheels at the pad end
    const wh = wheel(0.12, 0.09); wh.rotation.y = H2; wh.position.set(-2.79, 0.125, s * 0.95); g.add(wh);
    for (const a of [-1, 1]) g.add(prism([-2.725, yS, s * 0.95 + a * 0.062], [-1, 0, 0], [0, 1, 0], [[0, -0.1], [0.11, -0.12], [0.13, -0.03], [0, 0.1]], 0.012));
  }
  g.add(pipe([[2.7, yS + 0.04, -0.35], [2.86, yS + 0.2, -0.35], [2.86, yS + 0.2, 0.35], [2.7, yS + 0.04, 0.35]], 0.04, BLK, { bend: 0.1 }));   // lift handle
  g.add(cyl(0.05, 0.5, RUB, { axis: 'z', center: true, seg: 12, at: [2.86, yS + 0.2, 0] }));

  // hip-pad post with gussets and a brace
  const xP = -1.8, yPl = 2.8;
  g.add(T([xP, yS + 0.125, 0], [xP, 2.6, 0], S, S, { holes: 'all' }));
  for (const s of [-1, 1]) { g.add(gusset([xP + s * 0.125, yS + 0.125, 0], [s, 0, 0], [0, 1, 0], 0.34, 0.52, 0.03)); for (const y of [0.42, 0.62]) g.add(bolt([xP, yS + y - 0.1, s * 0.125], s > 0 ? 'z' : '-z')); }
  g.add(T([-0.55, yS + 0.1, 0], [xP + 0.12, 1.95, 0], 0.17, 0.17));
  g.add(T([xP, 2.7, -1.14], [xP, 2.7, 1.14], S, 0.2)); for (const s of [-1, 1]) cap(xP, 2.7, s * 1.145, 'z');
  const moon = [[-0.58, 0], [0.58, 0], [0.58, 0.07]]; for (let i = 1; i < 18; i++) { const a = i * PI / 18; moon.push([0.58 * Math.cos(a), 0.07 + 0.47 * Math.pow(Math.sin(a), 0.85)]); } moon.push([-0.58, 0.07]);
  for (const s of [-1, 1]) {
    g.add(box(1.2, 0.025, 1.0, BLK, { at: [xP, yPl + 0.0125, s * 0.63] }));
    for (const a of [-1, 1]) g.add(bolt([xP + a * 0.45, yPl, s * 0.63], '-y', { r: 0.022 }));
    g.add(exZ(moon, s > 0 ? 0.13 : -1.13, s > 0 ? 1.13 : -0.13, PAD, { x: xP, y: yPl + 0.06, bevel: 0.035 }));          // split half-moon pads
    for (const z of [0.2, 1.06]) g.add(tube(Array.from({ length: 19 }, (_, i) => { const a = i * PI / 18; return [xP + 0.617 * Math.cos(a), yPl + 0.13 + 0.507 * Math.pow(Math.sin(a), 0.85), s * z]; }), 0.007, SEAM, { seg: 20, radial: 5 }));
  }

  // foot end: rail on two posts, sliding carriage with pop-pin, roller post and split foot plate
  for (const x of [0.75, 2.35]) { g.add(T([x, yS + 0.125, 0], [x, 2.2, 0], S, S)); for (const s of [-1, 1]) g.add(gusset([x + s * 0.125, yS + 0.125, 0], [s, 0, 0], [0, 1, 0], 0.26, 0.4, 0.03)); }
  const yR = 2.325;
  g.add(T([0.42, yR, 0], [2.64, yR, 0], S, S, { holes: 'all' })); cap(0.415, yR, 0, 'x'); cap(2.645, yR, 0, 'x');
  for (const x of [0.75, 2.35]) for (const s of [-1, 1]) g.add(bolt([x + 0.06 * s, yR, s * 0.125], s > 0 ? 'z' : '-z'));
  g.add(T([1.0, yR, 0], [1.95, yR, 0], 0.31, 0.31));
  g.add(rod([1.25, yR, 0.155], [1.25, yR, 0.3], 0.022, ZN), sphere(0.055, PLB, { at: [1.25, yR, 0.33], seg: 12, hseg: 8 }));
  g.add(rod([1.7, yR, 0.155], [1.7, yR, 0.24], 0.03, ZN), box(0.03, 0.18, 0.03, PLB, { at: [1.7, yR, 0.25], r: 0.01 }));
  g.add(T([1.2, yR + 0.155, 0], [1.2, 3.47, 0], 0.17, 0.17, { holes: 'top', hs: 0.7 }));
  for (const y of [2.74, 3.33]) { g.add(cyl(0.035, 1.9, STL, { axis: 'z', center: true, seg: 10, at: [1.2, y, 0] })); for (const s of [-1, 1]) g.add(at(rollerPad(0.2, 0.66), 1.2, y, s * 0.58)); }
  g.add(T([1.8, yR + 0.155, 0], [1.8, 3.1, 0], 0.17, 0.17)); g.add(T([1.85, 3.02, -0.92], [1.85, 3.02, 0.92], 0.12, 0.17));
  for (const s of [-1, 1]) { g.add(box(0.03, h - 2.5, 0.84, M('diamondPlate'), { at: [1.775, (h + 2.5) / 2, s * 0.5], r: 0.008 })); for (const y of [2.8, 3.3]) g.add(bolt([1.76, y, s * 0.5], '-x', { r: 0.02 })); }
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Reverse hyper (pendulum hangs at the -X end, grab bar at the +X end)
// ---------------------------------------------------------------------------------------------------------------------
function reverseHyper(w, d, h) {
  const g = new THREE.Group(), S = 0.25, ZS = 1.15, yT = h - 0.33, cast = M.paint(0x3a3d41, { rough: 0.6, metal: 0.6 });
  for (const s of [-1, 1]) {
    const z = s * ZS;
    g.add(T([-2.6, 0.17, z], [2.6, 0.17, z], 0.17, S));                                        // floor skid
    for (const x of [-2.4, 2.4]) { g.add(box(0.36, 0.045, 0.2, RUB, { at: [x, 0.0225, z], r: 0.012 })); g.add(box(0.012, S - 0.01, 0.16, PLB, { at: [x + Math.sign(x) * 0.205, 0.17, z] })); }
    for (const x of [-0.2, 1.9]) {
      g.add(T([x, 0.295, z], [x, yT - 0.17, z], S, S, { holes: 'all' }));
      for (const a of [-1, 1]) g.add(gusset([x + a * 0.125, 0.295, z], [a, 0, 0], [0, 1, 0], 0.3, 0.44, 0.03));
      for (const a of [-0.22, 0.22]) g.add(bolt([x + a, 0.17, z + s * 0.085], s > 0 ? 'z' : '-z'));
      for (const dy of [-0.045, 0.045]) g.add(bolt([x, yT - 0.085 + dy, z + s * 0.125], s > 0 ? 'z' : '-z', { r: 0.022 }));
    }
    g.add(T([-0.82, yT - 0.085, z], [2.15, yT - 0.085, z], S, 0.17));                           // table side rail
    g.add(T([-1.95, 0.3, z], [-0.3, 1.95, z], 0.17, 0.17)); g.add(T([2.45, 0.3, z], [2.0, 1.25, z], 0.17, 0.17));   // braces
  }
  for (const x of [-2.45, 2.45]) g.add(T([x, 0.17, -ZS + 0.085], [x, 0.17, ZS - 0.085], 0.17, S));
  for (const x of [-0.2, 0.85, 1.9]) g.add(T([x, yT - 0.085, -ZS + 0.125], [x, yT - 0.085, ZS - 0.125], S, 0.17));
  g.add(box(2.86, 0.03, 2.3, BLK, { at: [0.65, yT + 0.015, 0] }));
  g.add(at(pad(2.9, 0.3, 2.34, { r: 0.06 }), 0.65, yT + 0.03, 0));
  // grab bar at the head end
  const yH = yT - 0.45;
  for (const s of [-1, 1]) { g.add(T([2.02, yH, s * ZS], [2.5, yH, s * ZS], 0.17, 0.17)); g.add(cyl(0.07, 0.52, RUB, { axis: 'z', center: true, seg: 14, at: [2.43, yH, s * 0.55] })); }
  g.add(cyl(0.052, 2 * ZS + 0.2, BLK, { axis: 'z', center: true, seg: 14, at: [2.43, yH, 0] }));
  // pendulum on pillow-block bearings
  const xP = -0.55, yP = yT - 0.29, yb = 0.92, za = 0.42;
  g.add(cyl(0.05, 2 * ZS - 0.06, CHR, { axis: 'z', center: true, seg: 14, at: [xP, yP, 0] }));
  for (const s of [-1, 1]) { g.add(box(0.36, 0.24, 0.17, cast, { at: [xP, yP, s * (ZS - 0.03)], r: 0.03 })); for (const a of [-1, 1]) g.add(bolt([xP + a * 0.13, yP - 0.12, s * (ZS - 0.03)], '-y', { r: 0.022 })); }
  g.add(cyl(0.085, 1.02, BLK, { axis: 'z', center: true, seg: 16, at: [xP, yP, 0] }));
  for (const s of [-1, 1]) {
    g.add(T([xP, yP - 0.05, s * za], [xP, yb + 0.1, s * za], 0.17, 0.17, { holes: 'top', hs: 0.7 }));
    g.add(cyl(0.082, 0.5, STL, { axis: 'z', center: true, seg: 16, at: [xP, yb, s * 0.76] })); g.add(cyl(0.12, 0.03, BLK, { axis: 'z', center: true, seg: 16, at: [xP, yb, s * 0.525] }));
    g.add(cyl(0.05, 0.004, M('steelDark'), { axis: 'z', center: true, seg: 10, at: [xP, yb, s * 1.011] }));
    const p = plate(45, null, { seg: 28 }); p.rotation.y = H2; p.position.set(xP, yb, s * 0.655); g.add(p);
    g.add(T([xP, yb + 0.3, s * za], [xP - 0.36, yb + 0.3, s * za], 0.1, 0.1));
  }
  g.add(T([xP, yb, -0.51], [xP, yb, 0.51], 0.2, 0.2));
  g.add(at(rollerPad(0.17, 0.66), xP - 0.36, yb + 0.3, 0));
  const cx = xP - 0.36, cy = yb + 0.3, strap = [[cx + 0.02, cy - 0.62], [cx + 0.188, cy - 0.04], ...arc(cx, cy, 0.188, 0, PI, 10), [cx - 0.188, cy - 0.04], [cx - 0.02, cy - 0.62]];
  g.add(web(strap, 0, 0.17, 0.014, M.paint(COL.red, { rough: 0.9 })));
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Floor Nordic-curl / glute-ham station (rollers at the -X end)
// ---------------------------------------------------------------------------------------------------------------------
function nordic(w, d, h) {
  const g = new THREE.Group(), H = h - MAT, zs = 0.9, yR = H - 0.27;
  const side = [[-1.35, 0], [-0.9, 0], [-0.8, 0.1], [1.95, 0.1], [2.05, 0], [2.5, 0], [2.5, 0.16], [2.32, 0.42], [-1.35, 0.42]];
  for (const s of [-1, 1]) {
    g.add(exZ(side, s * zs - 0.016, s * zs + 0.016, BLK));
    for (const x of [-1.12, 2.28]) { g.add(box(0.4, 0.02, 0.1, BLK, { at: [x, 0.01, s * (zs + 0.05)] })); g.add(bolt([x, 0.02, s * (zs + 0.055)], 'y', { r: 0.02, h: 0.014 })); }
    for (const x of [-1.1, -0.2, 1.1, 2.2]) g.add(bolt([x, 0.28, s * (zs + 0.016)], s > 0 ? 'z' : '-z', { r: 0.034 }));
    const wh = wheel(0.13, 0.09); wh.rotation.y = H2; wh.position.set(-2.445, 0.13, s * 0.72); g.add(wh);
    for (const a of [-1, 1]) g.add(prism([-2.33, 0.17, s * 0.72 + a * 0.064], [-1, 0, 0], [0, 1, 0], [[0, -0.09], [0.13, -0.09], [0.16, -0.02], [0, 0.1]], 0.012));
    g.add(bolt([-2.332, 0.42, s * 0.5], '-x', { r: 0.036 }));
    g.add(T([-2.3, 0.2, s * 0.62], [-1.35, 0.2, s * 0.62], 0.12, 0.12));
  }
  for (const x of [-1.1, 0.6, 2.2]) g.add(T([x, 0.27, -zs + 0.016], [x, 0.27, zs - 0.016], 0.17, 0.17));
  g.add(box(3.72, 0.03, 1.74, BLK, { at: [0.6, 0.435, 0] }));
  g.add(at(pad(3.75, 0.3, 1.78, { r: 0.05 }), 0.6, 0.45, 0));
  g.add(T([-2.3, 0.2, 0], [-1.1, 0.2, 0], 0.25, 0.17));
  g.add(exX([[-0.97, 0.06], [0.97, 0.06], [0.97, 0.56], [0.82, 0.72], [-0.82, 0.72], [-0.97, 0.56]], -2.332, -2.3, BLK));     // end plate
  g.add(T([-1.78, 0.285, 0], [-1.78, yR + 0.1, 0], 0.17, 0.25, { holes: 'side', hs: 0.7 }));
  g.add(T([-2.05, 0.33, 0], [-1.5, 0.33, 0], 0.3, 0.1));
  g.add(cyl(0.04, 1.86, STL, { axis: 'z', center: true, seg: 10, at: [-1.78, yR, 0] }));
  for (const s of [-1, 1]) g.add(at(rollerPad(0.26, 0.74), -1.78, yR, s * 0.52));
  g.add(rod([-1.865, 0.66, 0], [-2.0, 0.66, 0], 0.022, ZN), sphere(0.055, PLB, { at: [-2.03, 0.66, 0], seg: 12, hseg: 8 }));
  g.position.y = MAT;
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Cardio: shared parts
// ---------------------------------------------------------------------------------------------------------------------
/** Convex hull outline of two circles (belt / chain guards): centres c1, c2 = [z, y], radii r1 >= r2. */
function hull2(c1, r1, c2, r2, n = 12) {
  const th = Math.atan2(c2[1] - c1[1], c2[0] - c1[0]), D = Math.hypot(c2[0] - c1[0], c2[1] - c1[1]), ph = Math.acos((r1 - r2) / D);
  return [...arc(c1[0], c1[1], r1, th + ph, th + 2 * PI - ph, n + 6), ...arc(c2[0], c2[1], r2, th - ph, th + ph, n)];
}
/** Floor stabiliser bar across X at depth z, with rubber end caps, levelling feet and (front) transport wheels. */
function stabiliser(g, z, hx, mat, wheels = 0) {
  g.add(T([-hx, 0.13, z], [hx, 0.13, z], 0.2, 0.14, { mat, c: 0.03 }));
  for (const s of [-1, 1]) { g.add(box(0.07, 0.17, 0.23, RUB, { at: [s * (hx + 0.02), 0.13, z], r: 0.02 })); g.add(foot(s * (hx - 0.16), z, { top: 0.08, r: 0.07 }));
    if (wheels) g.add(at(wheel(0.075, 0.06), s * (hx - 0.26), 0.1, z + wheels * 0.17)); }
}
/** Wire fan guard, axis X, centred: rim band, hoops, side rings and spokes. */
function fanCage(R, hw, o = {}) {
  const g = new THREE.Group(), m = o.mat || BLK, wr = o.wire || 0.011, n = o.spokes || 20;
  g.add(latheX([[R - 0.014, -hw * 0.42], [R, -hw * 0.42], [R, hw * 0.42], [R - 0.014, hw * 0.42], [R - 0.014, -hw * 0.42]], m, { seg: 40, crease: 0.5 }));
  for (const s of [-1, 1]) {
    g.add(torus(R - 0.012, wr, m, { axis: 'x', at: [s * hw * 0.7, 0, 0], rseg: 5, seg: 40 }), torus(R - 0.075, wr, m, { axis: 'x', at: [s * hw * 0.96, 0, 0], rseg: 5, seg: 40 }));
    for (const f of [0.3, 0.5, 0.7]) g.add(torus(R * f, wr * 0.8, m, { axis: 'x', at: [s * hw, 0, 0], rseg: 5, seg: 32 }));
    for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, c = Math.cos(a), sn = Math.sin(a), r1 = R - 0.075;
      g.add(rod([s * hw, 0.11 * c, 0.11 * sn], [s * hw * 0.96, r1 * c, r1 * sn], wr * 0.8, m, { seg: 5 })); g.add(rod([s * hw * 0.96, r1 * c, r1 * sn], [s * hw * 0.42, R * c, R * sn], wr * 0.8, m, { seg: 5 })); }
    g.add(cyl(0.13, 0.035, o.cap || m, { axis: 'x', center: true, seg: 18, at: [s * (hw + 0.004), 0, 0] }));
  }
  return g;
}
/** Bicycle saddle (nose toward -Z), sitting on y = 0. */
function saddle(wd = 0.56, len = 0.95, mat) {
  const a = wd / 2, o = smoothOutline([[0, -len * 0.55], [a * 0.24, -len * 0.42], [a * 0.36, -len * 0.14], [a * 0.78, len * 0.12], [a, len * 0.33], [a * 0.8, len * 0.44], [0, len * 0.47], [-a * 0.8, len * 0.44], [-a, len * 0.33], [-a * 0.78, len * 0.12], [-a * 0.36, -len * 0.14], [-a * 0.24, -len * 0.42]], 36);
  return slab(o, 0.14, mat || PAD, { bevel: 0.045, bevelSeg: 3 });
}
/** Small console: housing with a dark screen and a row of keys; local screen normal = +Z. */
function consoleBox(wd, ht, o = {}) {
  const g = new THREE.Group();
  g.add(box(wd, ht, 0.08, o.mat || PLB, { r: 0.02 }), box(wd * 0.8, ht * 0.56, 0.006, M('screenOff'), { at: [0, ht * 0.12, 0.041], cast: false }));
  for (let i = 0; i < 5; i++) g.add(box(wd * 0.11, ht * 0.1, 0.012, M('plasticGray'), { at: [(i - 2) * wd * 0.16, -ht * 0.32, 0.041], r: 0.004, cast: false }));
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Curved slat-belt treadmill (console at +Z)
// ---------------------------------------------------------------------------------------------------------------------
function treadmill(w, d, h) {
  const g = new THREE.Group(), H = h - MAT, shell = M.paint(0x151516, { rough: 0.58 }), slatM = M.paint(0x232325, { rough: 0.93 }), BW = 0.8, Z0 = -2.6, Z1 = 2.6;
  const yb = z => 0.7 + 0.5 * ((z + 0.2) / 2.75) ** 2, dyb = z => (z + 0.2) / (2.75 * 2.75);
  const prof = [[-2.45, 0.2], [2.55, 0.2], [2.76, 0.4], [2.8, 0.9], [2.78, yb(2.72) + 0.06]];
  for (let i = 0; i <= 26; i++) { const z = Z1 - (Z1 - Z0) * i / 26; prof.push([z, yb(z) + 0.09]); }
  prof.push([-2.76, yb(-2.7) - 0.02], [-2.84, 0.8], [-2.78, 0.45]);
  for (const s of [-1, 1]) {
    g.add(exX(prof, s > 0 ? BW + 0.03 : -1.4, s > 0 ? 1.4 : -BW - 0.03, shell, { bevel: 0.045, bevelSeg: 3 }));                  // deep side rails
    g.add(box(0.012, 0.05, 1.0, M.paint(COL.red, { rough: 0.4 }), { at: [s * 1.401, 0.6, 0.85], rot: [-0.06, 0, 0], cast: false }));   // accent slot
    for (const z of [-2.2, 2.2]) g.add(foot(s * 1.1, z, { top: 0.2, r: 0.08 }));
    g.add(at(wheel(0.12, 0.1), s * 1.12, 0.13, 2.74));
    g.add(T([s * 1.13, 0.8, 1.22], [s * 1.13, 4.26, 1.62], 0.16, 0.42, { mat: shell, c: 0.045 }));                                  // upright
    g.add(box(0.26, 0.2, 0.62, shell, { at: [s * 1.13, yb(1.25) + 0.16, 1.27], r: 0.04, rot: [-0.11, 0, 0] }));
    g.add(cyl(0.076, 0.95, RUB, { axis: 'z', center: true, seg: 14, at: [s * 1.13, 4.3, 0.85] }));
  }
  const bed = [[Z0, 0.3], [Z1, 0.3]]; for (let i = 0; i <= 20; i++) { const z = Z1 - (Z1 - Z0) * i / 20; bed.push([z, yb(z) - 0.035]); }
  g.add(exX(bed, -BW - 0.04, BW + 0.04, M.paint(0x0b0b0b, { rough: 0.95 })));
  for (let z = -2.58; z <= 2.585; z += 0.094) g.add(box(2 * BW, 0.034, 0.084, slatM, { at: [0, yb(z) - 0.003, z], rot: [-Math.atan(dyb(z)), 0, 0] }));   // rubber slats
  for (const e of [-1, 1]) {            // slats wrapping round the end rollers
    const ze = e * 2.6, sl = dyb(ze), tl = Math.hypot(1, sl), t = [e / tl, e * sl / tl], n = [-sl / tl, 1 / tl], r = 0.21, C = [ze - r * n[0], yb(ze) - r * n[1]];
    for (const ph of [0.42, 0.86, 1.3, 1.74, 2.18]) { const c = Math.cos(ph), sn = Math.sin(ph), P = [C[0] + r * (n[0] * c + t[0] * sn), C[1] + r * (n[1] * c + t[1] * sn)], D = [-n[0] * sn + t[0] * c, -n[1] * sn + t[1] * c];
      g.add(box(2 * BW, 0.034, 0.084, slatM, { at: [0, P[1], P[0]], rot: [Math.atan2(-D[1], D[0]), 0, 0] })); }
    g.add(cyl(r - 0.03, 2 * BW, M.paint(0x0b0b0b, { rough: 0.9 }), { axis: 'x', center: true, seg: 16, at: [0, C[1], C[0]] }));
  }
  g.add(exX([[2.5, 0.28], [2.8, 0.28], [2.85, 0.5], [2.85, 1.18], [2.78, 1.33], [2.6, 1.36], [2.5, 1.27]], -BW - 0.04, BW + 0.04, shell, { bevel: 0.02 }));   // front roller cover
  g.add(pipe([[-0.95, 0.32, -2.78], [-0.95, 0.14, -2.915], [0.95, 0.14, -2.915], [0.95, 0.32, -2.78]], 0.036, BLK, { bend: 0.1 }));                   // tilt handle
  g.add(pipe([[-1.13, 4.3, 0.3], [-1.13, 4.3, 1.95], [-1.0, 4.58, 2.5], [1.0, 4.58, 2.5], [1.13, 4.3, 1.95], [1.13, 4.3, 0.3]], 0.065, shell, { bend: 0.36, radial: 12 }));   // handrail loop
  g.add(box(0.22, 0.2, 0.12, shell, { at: [0, 4.64, 2.5], r: 0.03 }));
  const con = consoleBox(0.62, 0.4, { mat: shell }); con.rotation.set(-0.62, PI, 0, 'YXZ'); con.position.set(0, 4.73, 2.52); g.add(con);
  g.position.y = MAT; return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Air rower (flywheel at +Z), shown in rowing position
// ---------------------------------------------------------------------------------------------------------------------
function rower(w, d, h) {
  const g = new THREE.Group(), H = h - MAT, alu = M.paint(0xc2c5c9, { rough: 0.33, metal: 1 }), shell = M.paint(0x161617, { rough: 0.55 }), grey = M('plasticGray'), zF = 3.25, yF = 1.02, R = 0.82;
  g.add(latheX([[0.06, -0.21], [R - 0.14, -0.21], [R - 0.03, -0.17], [R, -0.09], [R, 0.09], [R - 0.03, 0.17], [R - 0.14, 0.21], [0.06, 0.21]], shell, { seg: 40, crease: 0.6, at: [0, yF, zF] }));   // flywheel housing
  for (const s of [-1, 1]) {                                                                   // fan cage grille on both faces
    for (const f of [0.26, 0.42, 0.58, 0.74]) g.add(torus(R * f, 0.013, grey, { axis: 'x', at: [s * 0.214, yF, zF], rseg: 5, seg: 36 }));
    for (let i = 0; i < 18; i++) { const a = i / 18 * 2 * PI, c = Math.cos(a), sn = Math.sin(a); g.add(rod([s * 0.216, yF + 0.13 * c, zF + 0.13 * sn], [s * 0.216, yF + (R - 0.15) * c, zF + (R - 0.15) * sn], 0.01, grey, { seg: 5 })); }
    g.add(cyl(0.14, 0.03, grey, { axis: 'x', center: true, seg: 18, at: [s * 0.222, yF, zF] }));
    g.add(box(0.03, 0.06, 0.22, grey, { at: [s * 0.2, yF + 0.5, zF + 0.52], rot: [0.8, 0, 0], r: 0.01 }));    // damper lever
  }
  g.add(exX([[2.12, 0.42], [3.3, 0.3], [3.75, 0.36], [3.6, 0.75], [2.75, 1.3], [2.2, 1.33], [2.04, 1.0]], -0.15, 0.15, shell, { bevel: 0.035 }));   // drive body
  g.add(T([-0.95, 0.1, 3.72], [0.95, 0.1, 3.72], 0.17, 0.14)); g.add(T([0, 0.16, 3.72], [0, 0.5, 3.6], 0.14, 0.14));                                // front foot
  for (const s of [-1, 1]) { g.add(box(0.06, 0.16, 0.2, RUB, { at: [s * 0.97, 0.1, 3.72], r: 0.02 })); g.add(at(wheel(0.085, 0.06), s * 0.72, 0.1, 3.87)); }
  // monorail with stainless track, hinge bracket (converts to the upright ski position) and rear leg
  g.add(T([0, 0.9, 2.3], [0, 0.9, -4.1], 0.2, 0.28, { mat: alu, c: 0.02 })); g.add(box(0.1, 0.006, 6.1, STL, { at: [0, 1.043, -0.95], cast: false })); g.add(box(0.21, 0.29, 0.03, PLB, { at: [0, 0.9, -4.11] }));
  for (const s of [-1, 1]) { g.add(prism([s * 0.108, 0.9, 2.3], [0, 0, 1], [0, 1, 0], [[-0.22, -0.2], [0.2, -0.2], [0.2, 0.12], [0.05, 0.2], [-0.22, 0.2]], 0.014, ZN)); for (const [z, y] of [[2.16, 0.78], [2.16, 1.02], [2.42, 0.8]]) g.add(bolt([s * 0.115, y, z], s > 0 ? 'x' : '-x', { r: 0.022 })); }
  g.add(rod([0.115, 0.98, 2.42], [0.2, 0.98, 2.42], 0.02, ZN), sphere(0.05, PLB, { at: [0.23, 0.98, 2.42], seg: 12, hseg: 8 }));
  g.add(T([0, 0.76, -3.9], [0, 0.16, -3.9], 0.17, 0.14)); g.add(T([-0.72, 0.1, -3.9], [0.72, 0.1, -3.9], 0.14, 0.14));
  for (const s of [-1, 1]) { g.add(box(0.06, 0.16, 0.17, RUB, { at: [s * 0.74, 0.1, -3.9], r: 0.02 })); g.add(gusset([s * 0.085, 0.17, -3.9], [s, 0, 0], [0, 1, 0], 0.26, 0.3, 0.02)); }
  // sliding seat
  const zs = -1.1;
  g.add(box(0.46, 0.07, 0.56, PLB, { at: [0, 1.095, zs], r: 0.015 }));
  for (const s of [-1, 1]) for (const dz of [-0.19, 0.19]) g.add(cyl(0.05, 0.04, grey, { axis: 'x', center: true, seg: 12, at: [s * 0.135, 0.99, zs + dz] }));
  g.add(cushion(0.92, 0.15, 0.8, PAD, { r: 0.06, puff: 0.015, tuft: { nx: 2, nz: 1, depth: 0.035, buttons: false, stagger: false, r: 0.26 }, at: [0, 1.13, zs] }));
  // foot stretchers
  g.add(T([-0.62, 0.62, 1.5], [0.62, 0.62, 1.5], 0.1, 0.1)); g.add(T([0, 0.76, 1.5], [0, 0.62, 1.5], 0.12, 0.12));
  for (const s of [-1, 1]) {
    const fb = new THREE.Group(); fb.position.set(s * 0.42, 0.96, 1.78); fb.rotation.x = -0.82;
    fb.add(box(0.37, 0.04, 1.0, shell, { r: 0.012 }), box(0.37, 0.14, 0.045, shell, { at: [0, 0.08, -0.48], r: 0.012 }), box(0.27, 0.02, 0.62, grey, { at: [0, 0.03, -0.12] }));
    for (let i = 0; i < 5; i++) fb.add(cyl(0.018, 0.006, M.paint(0x0a0a0a, { rough: 1 }), { seg: 8, at: [0, 0.04, -0.34 + i * 0.11], cast: false }));
    fb.add(web(arc(0, 0, 0.2, 0, PI, 8).map(q => [q[0], 0.03 + q[1] * 0.62]), 0.08, 0.13, 0.012, M.paint(0x3c3e42, { rough: 0.9 })));
    g.add(fb);
    g.add(box(0.03, 0.11, 0.15, shell, { at: [s * 0.2, 1.6, 2.3], r: 0.01 }), box(0.03, 0.05, 0.06, shell, { at: [s * 0.2, 1.68, 2.2], r: 0.01 }));     // handle cradle
    g.add(cyl(0.052, 0.44, RUB, { axis: 'x', center: true, seg: 12, at: [s * 0.5, 1.7, 2.28] }));
  }
  g.add(cyl(0.038, 1.5, M('walnutDark'), { axis: 'x', center: true, seg: 12, at: [0, 1.7, 2.28] })); g.add(box(0.12, 0.07, 0.07, shell, { at: [0, 1.7, 2.3], r: 0.015 }));    // handle on its hook
  g.add(T([0, 1.69, 2.33], [0, 1.5, 2.72], 0.07, 0.012, { mat: M.paint(0x2a2b2e, { rough: 0.85 }), c: 0.002 }));                                                           // drive strap
  // monitor on its arm
  g.add(pipe([[0, 1.68, 3.05], [0, 2.55, 2.92], [0, 2.95, 2.62]], 0.05, shell, { bend: 0.35 }));
  const con = consoleBox(0.56, 0.4, { mat: shell }); con.rotation.set(-0.22, PI, 0, 'YXZ'); con.position.set(0, 3.1, 2.56); g.add(con);
  g.position.y = MAT; return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Studio cycle (flywheel toward -Z, touchscreen above the bars)
// ---------------------------------------------------------------------------------------------------------------------
function pedal(g, x, y, z, s, cage = true) {
  g.add(box(0.3, 0.055, 0.3, PLB, { at: [x + s * 0.18, y, z], r: 0.015 })); g.add(cyl(0.022, 0.36, ZN, { axis: 'x', center: true, seg: 8, at: [x + s * 0.16, y, z] }));
  if (cage) { g.add(pipe([[x + s * 0.05, y + 0.03, z - 0.13], [x + s * 0.05, y + 0.2, z - 0.21], [x + s * 0.31, y + 0.2, z - 0.21], [x + s * 0.31, y + 0.03, z - 0.13]], 0.012, PLB, { bend: 0.05, caps: false, radial: 6 }));
    g.add(web(arc(x + s * 0.18, y + 0.03, 0.14, 0, PI, 6).map(q => [q[0], y + 0.03 + (q[1] - y - 0.03) * 1.15]), z + 0.02, 0.07, 0.01, M.paint(0x2c2d30, { rough: 0.9 }))); }
  else g.add(web(arc(x + s * 0.18, y + 0.03, 0.15, 0, PI, 6), z, 0.1, 0.012, M.paint(0x2c2d30, { rough: 0.9 })));
}
function spinBike(w, d, h) {
  const g = new THREE.Group(), fr = M.paint(0x141415, { rough: 0.42, metal: 0.5 }), red = M.paint(COL.red, { rough: 0.45 }), zFS = -1.5, zRS = 1.78, W = [-1.3, 1.05], BB = [0.45, 1.0];
  stabiliser(g, zFS, 0.9, fr, -1); stabiliser(g, zRS, 0.9, fr);
  g.add(T([0, 0.2, zRS], [0, 2.95, -0.75], 0.17, 0.34, { mat: fr, c: 0.05 }));                                   // main spar
  g.add(T([0, 2.48, -0.97], [0, 2.98, -0.78], 0.42, 0.36, { mat: fr, c: 0.07 }));                                 // fork crown / head
  for (const s of [-1, 1]) { g.add(T([s * 0.17, 2.62, -0.92], [s * 0.17, 0.2, zFS], 0.06, 0.2, { mat: fr, c: 0.02 })); g.add(bolt([s * 0.2, W[1], W[0]], s > 0 ? 'x' : '-x', { r: 0.04, h: 0.04 })); }
  g.add(latheX([[0.05, -0.035], [0.42, -0.035], [0.46, -0.075], [0.6, -0.075], [0.6, 0.075], [0.46, 0.075], [0.42, 0.035], [0.05, 0.035]], M.paint(0x1c1c1e, { rough: 0.3, metal: 0.85 }), { seg: 44, crease: 0.5, at: [0, W[1], W[0]] }));   // weighted flywheel
  g.add(latheX([[0.603, -0.066], [0.603, 0.066]], CHR, { seg: 44, at: [0, W[1], W[0]] })); g.add(cyl(0.07, 0.36, ZN, { axis: 'x', center: true, seg: 12, at: [0, W[1], W[0]] }));
  g.add(T([0, BB[1], BB[0]], [0, 2.8, 1.0], 0.17, 0.2, { mat: fr, c: 0.04 }));                                    // seat tube
  g.add(T([0, BB[1], BB[0]], [0, 0.76, 1.27], 0.14, 0.2, { mat: fr, c: 0.04 }));
  g.add(cyl(0.11, 0.3, fr, { axis: 'x', center: true, seg: 16, at: [0, BB[1], BB[0]] })); g.add(cyl(0.045, 0.6, ZN, { axis: 'x', center: true, seg: 10, at: [0, BB[1], BB[0]] }));
  g.add(exX(hull2(BB, 0.36, W, 0.17), 0.1, 0.22, fr, { bevel: 0.018 }));                                         // belt guard
  g.add(cyl(0.2, 0.02, M('steelDark'), { axis: 'x', center: true, seg: 24, at: [0.225, BB[1], BB[0]] }));
  for (const s of [-1, 1]) { const a = 0.5, dz = -s * 0.55 * Math.cos(a), dy = -s * 0.55 * Math.sin(a);
    g.add(T([s * 0.28, BB[1], BB[0]], [s * 0.28, BB[1] + dy, BB[0] + dz], 0.035, 0.1, { mat: ZN, c: 0.012 })); pedal(g, s * 0.3, BB[1] + dy, BB[0] + dz, s); }
  // seat post, slider and saddle
  g.add(T([0, 2.6, 0.94], [0, 3.2, 1.123], 0.1, 0.13, { holes: 'side', hs: 0.55 })); g.add(box(0.2, 0.16, 0.24, fr, { at: [0, 2.8, 1.0], r: 0.03, rot: [0.3, 0, 0] }));
  g.add(pipe([[0.1, 2.78, 1.0], [0.24, 2.78, 1.0], [0.24, 2.66, 0.97]], 0.016, ZN, { bend: 0.03, radial: 6 }));
  g.add(box(0.13, 0.06, 0.52, fr, { at: [0, 3.23, 1.1], r: 0.015 })); g.add(at(saddle(0.56, 0.95), 0, 3.27, 1.05));
  // handlebar post, bars, tablet
  g.add(T([0, 2.85, -0.78], [0, 3.72, -1.0], 0.12, 0.17, { holes: 'side', hs: 0.55 })); g.add(box(0.2, 0.09, 0.56, fr, { at: [0, 3.76, -1.05], r: 0.02 }));
  g.add(pipe([[0.07, 3.0, -0.82], [0.22, 3.0, -0.82], [0.22, 2.88, -0.8]], 0.016, ZN, { bend: 0.03, radial: 6 }));
  g.add(pipe([[-0.74, 3.6, -1.7], [-0.74, 3.86, -1.74], [-0.74, 3.84, -1.2], [-0.74, 3.8, -0.92], [0.74, 3.8, -0.92], [0.74, 3.84, -1.2], [0.74, 3.86, -1.74], [0.74, 3.6, -1.7]], 0.045, RUB, { bend: 0.12, radial: 10 }));
  g.add(pipe([[-0.24, 3.8, -0.92], [-0.24, 3.85, -1.5], [0.24, 3.85, -1.5], [0.24, 3.8, -0.92]], 0.04, RUB, { bend: 0.16, radial: 10, caps: false }));
  g.add(T([0, 3.78, -1.22], [0, 4.0, -1.4], 0.1, 0.14, { mat: fr }));
  const scr = new THREE.Group(); scr.add(box(1.58, 0.92, 0.06, PLB, { r: 0.02 }), box(1.47, 0.82, 0.005, M('screenOff'), { at: [0, 0, 0.031], cast: false })); scr.rotation.x = -0.2; scr.position.set(0, 4.06, -1.42); g.add(scr);
  const kn = new THREE.Group(); kn.add(cyl(0.035, 0.1, ZN, { seg: 10 }), flat(cyl(0.085, 0.1, red, { seg: 12, at: [0, 0.08, 0] }))); kn.position.set(0, 2.467, -0.075); kn.rotation.x = 0.827; g.add(kn);   // resistance knob
  g.position.y = MAT; return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Fan (air) bike: fan toward -Z, moving arms linked to the cranks
// ---------------------------------------------------------------------------------------------------------------------
function airBike(w, d, h) {
  const g = new THREE.Group(), fr = BLK, F = [-0.9, 1.34], R = 1.02, BB = [0.21, 1.12], zFS = -1.3, zRS = 1.85, P = [-0.12, 1.85];
  stabiliser(g, zFS, 0.9, fr, -1); stabiliser(g, zRS, 0.9, fr);
  g.add(T([0, 0.14, zFS], [0, 0.14, zRS], 0.17, 0.14));
  g.add(T([0, 0.2, 0.62], [0, P[1], P[0]], 0.17, 0.3, { c: 0.03 }));                                             // main mast through the crank
  g.add(T([0, 0.2, 0.75], [0, 2.7, 1.05], 0.17, 0.25, { c: 0.03 })); g.add(T([0, 1.95, 0.96], [0, 1.78, -0.05], 0.14, 0.2));   // seat mast + top tube
  for (const s of [-1, 1]) { g.add(T([s * 0.37, F[1], F[0]], [s * 0.37, 0.2, zFS], 0.05, 0.2)); g.add(T([s * 0.37, F[1], F[0]], [s * 0.1, BB[1] + 0.25, BB[0] - 0.1], 0.05, 0.2));
    g.add(cyl(0.045, 0.34, RUB, { axis: 'x', center: true, seg: 12, at: [s * 0.56, F[1], F[0]] })); g.add(cyl(0.06, 0.02, ZN, { axis: 'x', center: true, seg: 12, at: [s * 0.74, F[1], F[0]] })); }   // foot pegs
  const fan = fanCage(R, 0.23, { cap: M('steelDark') }); fan.position.set(0, F[1], F[0]); g.add(fan);
  const bl = M.paint(0x2b2d30, { rough: 0.45, metal: 0.8 });
  for (let i = 0; i < 10; i++) { const b = new THREE.Group(); b.add(box(0.34, 0.016, R * 0.6, bl, { at: [0, 0, R * 0.62], rot: [0, 0, 0.35] })); b.rotation.x = i / 10 * 2 * PI + 0.2; b.position.set(0, F[1], F[0]); g.add(b); }
  g.add(cyl(0.09, 0.5, bl, { axis: 'x', center: true, seg: 14, at: [0, F[1], F[0]] })); g.add(cyl(0.3, 0.04, bl, { axis: 'x', center: true, seg: 24, at: [0, F[1], F[0]] }));
  g.add(exX(hull2(BB, 0.3, F, 0.15), 0.25, 0.33, M.paint(0x161617, { rough: 0.5 }), { bevel: 0.015 }));           // chain guard
  g.add(cyl(0.1, 0.52, fr, { axis: 'x', center: true, seg: 14, at: [0, BB[1], BB[0]] })); g.add(cyl(0.04, 0.86, ZN, { axis: 'x', center: true, seg: 10, at: [0, BB[1], BB[0]] }));
  // arms: pivot shaft, long handles, lower levers and link rods to the cranks
  g.add(cyl(0.05, 1.7, ZN, { axis: 'x', center: true, seg: 12, at: [0, P[1], P[0]] })); g.add(cyl(0.11, 0.5, fr, { axis: 'x', center: true, seg: 14, at: [0, P[1], P[0]] }));
  for (const s of [-1, 1]) {
    const x = s * 0.8, a = 0.55, cz = BB[0] - s * 0.52 * Math.cos(a), cy = BB[1] - s * 0.52 * Math.sin(a), sw = s * 0.12;        // arms in opposite phase
    g.add(T([s * 0.42, BB[1], BB[0]], [s * 0.42, cy, cz], 0.035, 0.1, { mat: ZN, c: 0.012 })); pedal(g, s * 0.42, cy, cz, s, false);
    const L0 = [P[0] + 0.1 + sw, 1.3];
    g.add(cyl(0.085, 0.12, fr, { axis: 'x', center: true, seg: 14, at: [x, P[1], P[0]] }));
    g.add(pipe([[x, P[1], P[0]], [x, 3.25, -0.62 - sw * 2.4], [x, 3.92, -0.5 - sw * 3.2], [x, 4.03, -0.08 - sw * 3.2]], 0.05, fr, { bend: 0.28 }));
    g.add(rod([x, 3.94, -0.42 - sw * 3.2], [x, 4.03, -0.08 - sw * 3.2], 0.062, RUB, { seg: 12 }));
    g.add(T([x, P[1], P[0]], [x, L0[1], L0[0]], 0.05, 0.14)); g.add(rod([x, L0[1], L0[0]], [x, cy, cz], 0.03, ZN, { seg: 8 }));
    g.add(cyl(0.05, 0.08, ZN, { axis: 'x', center: true, seg: 10, at: [x, L0[1], L0[0]] }), cyl(0.05, 0.08, ZN, { axis: 'x', center: true, seg: 10, at: [x, cy, cz] }));
  }
  g.add(T([0, 2.55, 1.03], [0, 3.02, 1.087], 0.1, 0.14, { holes: 'side', hs: 0.55 })); g.add(box(0.2, 0.16, 0.26, fr, { at: [0, 2.7, 1.05], r: 0.03 }));
  g.add(rod([0.1, 2.7, 1.05], [0.2, 2.7, 1.05], 0.02, ZN), sphere(0.05, PLB, { at: [0.23, 2.7, 1.05], seg: 12, hseg: 8 }));
  g.add(box(0.13, 0.06, 0.5, fr, { at: [0, 3.05, 1.05], r: 0.015 })); g.add(at(saddle(0.7, 0.92), 0, 3.09, 1.0));
  g.add(T([0, P[1], P[0]], [0, 3.72, -0.42], 0.12, 0.17));                                                       // console mast
  const con = consoleBox(0.66, 0.44); con.rotation.x = -0.4; con.position.set(0, 3.94, -0.5); g.add(con);
  g.position.y = MAT; return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Storage: dumbbell / kettlebell rack, bumper-plate rack, vertical bar holder
// ---------------------------------------------------------------------------------------------------------------------
function dumbbellRack(w, d, h) {
  const g = new THREE.Group(), XS = w / 2 - 0.09, zU = -0.6, tilt = 0.26, wT = 2 * XS - 0.19;
  for (const s of [-1, 1]) { const x = s * XS;
    g.add(T([x, 0.1, -0.93], [x, 0.1, 0.93], 0.17, 0.2)); for (const e of [-1, 1]) g.add(box(0.18, 0.21, 0.02, RUB, { at: [x, 0.105, e * 0.935] }));
    g.add(T([x, 0.2, zU], [x, h - 0.012, zU - 0.1], 0.17, 0.25, { holes: 'top', hs: 0.8 })); g.add(box(0.16, 0.012, 0.24, PLB, { at: [x, h - 0.006, zU - 0.1] }));
    g.add(gusset([x, 0.2, zU + 0.125], [0, 0, 1], [0, 1, 0], 0.36, 0.4, 0.03)); g.add(gusset([x, 0.2, zU - 0.125], [0, 0, -1], [0, 1, 0], 0.2, 0.3, 0.03));
    for (const z of [zU - 0.2, zU + 0.3]) g.add(bolt([x + s * 0.085, 0.1, z], s > 0 ? 'x' : '-x'));
  }
  for (const y of [0.5, h - 0.25]) g.add(T([-XS + 0.085, y, zU - 0.03], [XS - 0.085, y, zU - 0.03], 0.1, 0.17));
  // an angled sheet-steel tray with lips, hung between the uprights
  const tray = (yRear, zRear, D, fill) => {
    const t = new THREE.Group(); t.position.set(0, yRear, zRear); t.rotation.x = tilt;
    t.add(box(wT, 0.014, D, BLK, { at: [0, 0, D / 2] }), box(wT, 0.12, 0.014, BLK, { at: [0, 0.055, 0.007] }), box(wT, 0.09, 0.014, BLK, { at: [0, 0.04, D - 0.007] }));
    for (const s of [-1, 1]) { t.add(prism([s * (wT / 2 + 0.008), 0, 0], [0, 0, 1], [0, 1, 0], [[-0.02, -0.2], [D * 0.55, -0.16], [D, -0.02], [D, 0.09], [-0.02, 0.12]], 0.016));
      for (const z of [0.08, 0.3]) t.add(bolt([s * (wT / 2 + 0.016), -0.06, z], s > 0 ? 'x' : '-x', { r: 0.022 })); }
    fill(t, D); g.add(t);
  };
  const row = (t, D, list, x0, gap = 0.075) => { let x = x0; for (const lb of list) { const sz = dbSize(lb), b = dumbbell(lb); b.rotation.y = H2; b.position.set(x + sz.F / 2, sz.F / 2 + 0.008, Math.min(D - sz.len / 2 - 0.03, D * 0.52)); t.add(b); x += sz.F + gap; } return x; };
  tray(2.26, -0.84, 1.2, (t, D) => row(t, D, [10, 10, 15, 15, 20, 20, 25, 25, 30, 30], -wT / 2 + 0.1, 0.083));
  tray(1.03, -0.88, 1.6, (t, D) => { let x = row(t, D, [40, 40, 50, 50], -wT / 2 + 0.1, 0.07) + 0.08;
    for (const [lb, band, ry] of [[18, COL.yellow, 0.3], [26, COL.blue, 1.4], [35, null, 0.9]]) { const k = kettlebell(lb, { band }), r = k.userData.r; k.position.set(x + r, 0.008, D * 0.5); k.rotation.y = ry; t.add(k); x += 2 * r + 0.06; } });
  return g;
}

function plateRack(w, d, h) {
  const g = new THREE.Group(), zr = 0.42, yTop = 0.15, Rp = 0.738, yc = yTop + Math.sqrt(Rp * Rp - (zr - 0.06) ** 2), hx = w / 2, R_ = rng(7);
  for (const s of [-1, 1]) {
    g.add(T([-hx + 0.17, 0.09, s * zr], [hx - 0.17, 0.09, s * zr], 0.12, 0.12));
    g.add(T([s * (hx - 0.1), 0.085, -0.84], [s * (hx - 0.1), 0.085, 0.84], 0.14, 0.14));
    for (const e of [-1, 1]) { g.add(box(0.15, 0.15, 0.02, RUB, { at: [s * (hx - 0.1), 0.085, e * 0.845] })); g.add(bolt([s * (hx - 0.1), 0.155, e * zr], 'y', { r: 0.022 })); }
  }
  let x = -hx + 0.32; const hoop = xx => g.add(pipe([[xx, yTop - 0.03, -zr], [xx, 0.9, -zr], [xx, 0.9, zr], [xx, yTop - 0.03, zr]], 0.024, BLK, { bend: 0.14, caps: false, radial: 8 }));
  hoop(x); x += 0.05;
  for (const sl of [[[45], [45]], [[45, COL.blue], [45, COL.blue]], [[35, COL.yellow], [35, COL.yellow]], [[25, COL.green], [25, COL.green]], [[15], [15]], [[10, COL.grey], [10, COL.grey]]]) {
    for (const [lb, col] of sl) { const th = PLATE[lb][1], p = plate(lb, col, { seg: 22 }); p.position.set(x + th / 2, yc, 0); p.rotation.set(R_() * 6, 0, (R_() - 0.5) * 0.04); g.add(p); x += th + 0.014; }
    x += 0.036; hoop(x); x += 0.05;
  }
  // change plates stacked on a short post at the end
  const xc = hx - 0.56; g.add(box(0.52, 0.02, 2 * zr + 0.12, BLK, { at: [xc, yTop + 0.01, 0] })); g.add(cyl(0.078, 0.8, STL, { seg: 14, at: [xc, yTop + 0.02, 0] })); g.add(cyl(0.085, 0.015, BLK, { seg: 14, at: [xc, yTop + 0.82, 0] }));
  let y = yTop + 0.022; for (const [dia, th] of [[0.74, 0.085], [0.62, 0.07], [0.62, 0.07], [0.52, 0.055], [0.52, 0.055], [0.42, 0.045], [0.42, 0.045]]) { const p = bumperPlate(dia, th, null, { iron: true, seg: 22 }); p.rotation.z = H2; p.position.set(xc, y + th / 2, 0); g.add(p); y += th + 0.004; }
  return g;
}

function barTree(w, d, h) {
  const g = new THREE.Group(), sp = 0.45, R_ = rng(11), blackShaft = M.paint(0x18181a, { rough: 0.5, metal: 0.8 });
  g.add(box(1.56, 0.03, 1.56, BLK, { at: [0, 0.06, 0], r: 0.012 }));
  for (const a of [-1, 1]) for (const b of [-1, 1]) { g.add(foot(a * 0.66, b * 0.66, { top: 0.05, r: 0.08 })); g.add(bolt([a * 0.7, 0.075, b * 0.7], 'y', { r: 0.02, washer: false })); }
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) g.add(lathe([[0.098, 0.075], [0.125, 0.075], [0.125, 0.66], [0.098, 0.66], [0.098, 0.075]], BLK, { seg: 16, at: [i * sp, 0, j * sp] }), cyl(0.14, 0.012, BLK, { seg: 16, at: [i * sp, 0.075, j * sp] }));
  const bars = [[-1, -1, { }], [0, -1, { shaft: blackShaft, knurl: M.paint(0x202022, { rough: 0.75, metal: 0.7 }) }], [1, -1, { shaft: ZN, sleeve: ZN }], [-1, 0, { half: 3.3 }], [1, 0, { shaft: blackShaft, sleeve: blackShaft, knurl: M.paint(0x202022, { rough: 0.75, metal: 0.7 }) }], [0, 1, { }], [1, 1, { shaft: STL, sleeve: CHR }]];
  for (const [i, j, o] of bars) { const half = o.half || 3.6, b = barbell(Object.assign({ seg: 12 }, o)), wr = new THREE.Group(); b.rotation.z = H2; b.position.y = half + 0.012; wr.add(b);
    wr.position.set(i * sp + (R_() - 0.5) * 0.02, 0.078, j * sp + (R_() - 0.5) * 0.02); wr.rotation.set((R_() - 0.5) * 0.02, R_() * 6, (R_() - 0.5) * 0.02); g.add(wr); }
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Benches: flat utility bench (wheels toward -Z) and a hip-thrust bench, end to end along Z
// ---------------------------------------------------------------------------------------------------------------------
function benches(w, d, h) {
  const g = new THREE.Group(), H = h - MAT, hd = d / 2;
  { const L = 3.2, z0 = -hd + 0.05, zc = z0 + L / 2, yP = H - 0.27, z1 = z0 + 0.5, z2 = z0 + L - 0.55;
    g.add(at(pad(1.0, 0.27, L, { r: 0.055 }), 0, yP, zc)); g.add(box(0.92, 0.03, L - 0.12, BLK, { at: [0, yP - 0.01, zc] }));
    g.add(T([0, yP - 0.15, z0 + 0.2], [0, yP - 0.15, z0 + L - 0.2], 0.17, 0.25));
    for (const [z, hx] of [[z1, 0.78], [z2, 0.42]]) {
      g.add(T([0, 0.19, z], [0, yP - 0.27, z], 0.25, 0.17)); g.add(T([-hx, 0.105, z], [hx, 0.105, z], 0.25, 0.17));
      for (const s of [-1, 1]) { g.add(box(0.02, 0.18, 0.26, RUB, { at: [s * (hx + 0.008), 0.105, z] })); g.add(box(0.3, 0.02, 0.27, RUB, { at: [s * (hx - 0.16), 0.01, z] })); g.add(gusset([s * 0.125, 0.19, z], [s, 0, 0], [0, 1, 0], 0.24, 0.34, 0.03)); g.add(bolt([s * 0.1, 0.193, z], 'y', { r: 0.022 })); }
      for (const s of [-1, 1]) g.add(gusset([0, yP - 0.275, z + s * 0.085], [0, 0, s], [0, -1, 0], 0.2, 0.26, 0.03));
    }
    for (const s of [-1, 1]) { g.add(at(wheel(0.1, 0.07), s * 0.6, 0.1, z1 - 0.2)); g.add(prism([s * 0.6 - 0.05, 0.14, z1 - 0.125], [0, 0, -1], [0, 1, 0], [[0, -0.07], [0.12, -0.07], [0.12, 0.0], [0, 0.05]], 0.012)); g.add(prism([s * 0.6 + 0.05, 0.14, z1 - 0.125], [0, 0, -1], [0, 1, 0], [[0, -0.07], [0.12, -0.07], [0.12, 0.0], [0, 0.05]], 0.012)); }
    g.add(pipe([[-0.17, yP - 0.2, z0 + L - 0.3], [-0.17, yP - 0.2, z0 + L + 0.04], [0.17, yP - 0.2, z0 + L + 0.04], [0.17, yP - 0.2, z0 + L - 0.3]], 0.04, BLK, { bend: 0.1 }));   // carry handle
  }
  { const D = 1.2, z1 = hd - 0.03, z0 = z1 - D, zc = (z0 + z1) / 2, Hh = 1.2, hx = w / 2 - 0.17, yT = Hh - 0.3;      // hip-thrust bench: wide, low, heavily padded
    for (const s of [-1, 1]) { for (const z of [z0 + 0.14, z1 - 0.14]) { g.add(T([s * hx, 0.04, z], [s * hx, yT - 0.085, z], 0.14, 0.14)); g.add(box(0.17, 0.04, 0.17, RUB, { at: [s * hx, 0.02, z], r: 0.01 })); }
      g.add(T([s * hx, yT - 0.085, z0 + 0.07], [s * hx, yT - 0.085, z1 - 0.07], 0.14, 0.17)); g.add(T([s * hx, 0.3, z0 + 0.21], [s * hx, 0.3, z1 - 0.21], 0.1, 0.14));
      g.add(cyl(0.028, 0.1, ZN, { axis: 'x', center: true, seg: 10, at: [s * (hx + 0.1), 0.3, zc] })); g.add(cyl(0.045, 0.014, ZN, { axis: 'x', center: true, seg: 10, at: [s * (hx + 0.15), 0.3, zc] }));   // band peg
      for (const z of [z0 + 0.14, z1 - 0.14]) g.add(bolt([s * (hx + 0.07), yT - 0.085, z], s > 0 ? 'x' : '-x', { r: 0.022 }));
    }
    for (const z of [z0 + 0.14, z1 - 0.14]) g.add(T([-hx + 0.07, yT - 0.085, z], [hx - 0.07, yT - 0.085, z], 0.14, 0.17)); g.add(T([-hx + 0.05, 0.3, zc], [hx - 0.05, 0.3, zc], 0.1, 0.14));
    g.add(box(w - 0.2, 0.03, D - 0.08, BLK, { at: [0, yT + 0.015, zc] })); g.add(at(pad(w - 0.12, 0.27, D, { r: 0.09, puff: 0.02 }), 0, yT + 0.03, zc));
  }
  g.position.y = MAT; return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Plyo box (20 x 24 x 30 in, standing on its 20 x 24 face) with two slam balls
// ---------------------------------------------------------------------------------------------------------------------
function plyoBox(w, d, h) {
  const g = new THREE.Group(), X = 2.0, Y = 2.5, Z = 20 * IN, t = 0.0625, ply = M('plywood'), edge = M.tint('plywood', 0xb9976a, { rough: 0.9 }), hx = X / 2, hz = Z / 2;
  for (const s of [-1, 1]) g.add(box(t, Y, Z, ply, { at: [s * (hx - t / 2), Y / 2, 0], r: 0.004, grain: 'y' }), box(X - 2 * t, t, Z, ply, { at: [0, s > 0 ? Y - t / 2 : t / 2, 0], r: 0.004, grain: 'x' }));
  const slot = Array.from({ length: 21 }, (_, i) => { const a = i / 20 * 2 * PI, c = Math.cos(a), sn = Math.sin(a); return [(c > 0 ? 0.15 : -0.15) + 0.07 * c, Y * 0.3 + 0.07 * sn]; });   // hand hole
  const hw = X / 2 - t, hy = Y / 2 - t;
  for (const s of [-1, 1]) g.add(extrude([[-hw, -hy], [hw, -hy], [hw, hy], [-hw, hy]], t, ply, { holes: [slot], at: [0, Y / 2, s > 0 ? hz - t : -hz], grain: 'y' }));
  g.add(box(X - 2 * t - 0.01, Y - 2 * t - 0.01, Z - 2 * t - 0.01, M.paint(0x3a2f22, { rough: 1 }), { at: [0, Y / 2, 0], cast: false }));   // dark interior behind the hand holes
  // finger joints: alternating end-grain tiles along every visible edge
  const nf = 12, fl = Y / nf, e = 0.0015;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < nf; i++) {
    if (i % 2) g.add(box(t, fl - 0.006, e, edge, { at: [sx * (hx - t / 2), (i + 0.5) * fl, sz * (hz + e / 2)], cast: false }));
    else g.add(box(e, fl - 0.006, t, edge, { at: [sx * (hx + e / 2), (i + 0.5) * fl, sz * (hz - t / 2)], cast: false }));
  }
  const nx = 10, fx = X / nx, nz = 8, fz = Z / nz;
  for (const s of [-1, 1]) {
    for (let i = 0; i < nx; i++) { if (i % 2) g.add(box(fx - 0.006, e, t, edge, { at: [(i + 0.5) * fx - hx, Y + e / 2, s * (hz - t / 2)], cast: false })); else g.add(box(fx - 0.006, t, e, edge, { at: [(i + 0.5) * fx - hx, Y - t / 2, s * (hz + e / 2)], cast: false })); }
    for (let i = 0; i < nz; i++) { if (i % 2) g.add(box(t, e, fz - 0.006, edge, { at: [s * (hx - t / 2), Y + e / 2, (i + 0.5) * fz - hz], cast: false })); else g.add(box(e, t, fz - 0.006, edge, { at: [s * (hx + e / 2), Y - t / 2, (i + 0.5) * fz - hz], cast: false })); }
  }
  // slam balls: textured rubber shells with a moulded seam and filler plug
  const ball = (x, z, r, ry) => { const b = new THREE.Group(); b.add(sphere(r, RUB, { seg: 28, hseg: 18, scale: [1, 0.95, 1] }));
    for (const a of [0, H2]) b.add(torus(r * 0.995, 0.012, RUB, { axis: 'y', rseg: 5, seg: 36, rot: [a ? H2 : 0, 0, a ? 0.4 : 0] }));
    for (const lat of [-0.45, 0.45]) b.add(torus(r * Math.cos(lat) * 0.998, 0.01, RUB, { axis: 'y', rseg: 5, seg: 32, at: [0, r * 0.95 * Math.sin(lat), 0] }));
    b.add(cyl(0.05, 0.012, PLB, { seg: 12, at: [0, r * 0.95 - 0.006, 0] })); b.rotation.set(0.5, ry, 0.3); b.position.set(x, Y + r * 0.93, z); g.add(b); };
  ball(-0.5, 0.06, 0.43, 0.4); ball(0.47, -0.08, 0.41, 2.1);
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Wall storage rack (wall at -X): foam rollers, rolled mats, resistance bands, light dumbbells
// ---------------------------------------------------------------------------------------------------------------------
function wallRack(w, d, h) {
  const g = new THREE.Group(), xw = -w / 2, hz = d / 2, foam = (c) => M.paint(c, { rough: 1 });
  for (const s of [-1, 1]) {   // slotted wall standards
    g.add(box(0.035, h - 1.05, 0.09, ZN, { at: [xw + 0.0175, 1.0 + (h - 1.05) / 2, s * (hz - 0.3)] }));
    for (let y = 1.25; y < h - 0.1; y += 0.72) g.add(bolt([xw + 0.035, y, s * (hz - 0.3)], 'x', { r: 0.016, h: 0.01, washer: false }));
  }
  const shelf = (y, lip = 0.05) => { g.add(box(w - 0.06, 0.02, d - 0.1, BLK, { at: [0.02, y - 0.01, 0] })); g.add(box(0.014, lip, d - 0.1, BLK, { at: [w / 2 - 0.017, y + lip / 2 - 0.02, 0] }));
    for (const s of [-1, 1]) g.add(prism([xw + 0.035, y - 0.02, s * (hz - 0.3)], [1, 0, 0], [0, 1, 0], [[0, -0.3], [0.05, -0.3], [w - 0.12, -0.04], [w - 0.12, 0], [0, 0]], 0.02, ZN)); };
  // top shelf: two foam rollers end to end
  const yS = h - 0.86; shelf(yS);
  const roller = (r, L, z, c) => { g.add(latheZ([[r * 0.42, -L / 2], [r - 0.02, -L / 2], [r, -L / 2 + 0.02], [r, L / 2 - 0.02], [r - 0.02, L / 2], [r * 0.42, L / 2], [r * 0.42, -L / 2]], foam(c), { seg: 22, at: [0.02, yS + r, z] }));
    for (let i = 1; i < 6; i++) g.add(torus(r + 0.001, 0.012, foam(c), { at: [0.02, yS + r, z - L / 2 + i * L / 6], rseg: 4, seg: 22 })); };
  roller(0.25, 1.05, -0.45, 0x18181a); roller(0.21, 0.8, 0.52, 0x2a62a8);
  // rolled exercise mats on J-hooks
  const yM = h - 2.1;
  for (const s of [-1, 1]) g.add(pipe([[xw + 0.02, yM + 0.3, s * 0.55], [xw + 0.02, yM, s * 0.55], [w / 2 - 0.12, yM, s * 0.55], [w / 2 - 0.05, yM + 0.2, s * 0.55]], 0.022, BLK, { bend: 0.07 }));
  const mat = (x, y, r, c) => { g.add(cyl(r, d - 0.12, foam(c), { axis: 'z', center: true, seg: 22, at: [x, y, 0] }));
    for (const s of [-1, 1]) { for (const f of [0.35, 0.62, 0.86]) g.add(torus(r * f, 0.006, M.paint(0x101010, { rough: 1 }), { at: [x, y, s * (hz - 0.058)], rseg: 4, seg: 20 })); g.add(torus(r + 0.004, 0.012, M.paint(0x151515, { rough: 0.9 }), { at: [x, y, s * 0.45], rseg: 5, seg: 22 })); } };
  mat(-0.1, yM + 0.022 + 0.2, 0.2, 0x6a3f9c); mat(-0.08, yM + 0.022 + 0.2 + 0.36, 0.17, 0x3f8f4e);
  // pegs with resistance bands
  const yB = h - 2.55, cols = [0xb1281f, 0x18181a, 0x6a3f9c, 0x2c7a3c], wd = [0.07, 0.16, 0.1, 0.13];
  for (let i = 0; i < 4; i++) { const z = -hz + 0.32 + i * (d - 0.64) / 3, L = 1.45 + (i % 2) * 0.12;
    g.add(cyl(0.02, 0.36, ZN, { axis: 'x', seg: 8, at: [xw + 0.02, yB, z] })); g.add(cyl(0.035, 0.012, ZN, { axis: 'x', seg: 10, at: [xw + 0.38, yB, z] })); g.add(box(0.02, 0.14, 0.1, ZN, { at: [xw + 0.01, yB, z] }));
    const cx = xw + 0.22 + (i - 1.5) * 0.02, loop = [[cx + 0.012, yB - L + 0.2], [cx + 0.03, yB - 0.1], ...arc(cx, yB, 0.03, 0, PI, 6), [cx - 0.03, yB - 0.1], [cx - 0.05, yB - L + 0.06], ...arc(cx - 0.012, yB - L + 0.05, 0.04, PI, 2 * PI, 6), [cx + 0.03, yB - L + 0.2]];
    g.add(web(loop, z, wd[i], 0.014, M.paint(cols[i], { rough: 0.8 })));
  }
  // bottom shelf: light dumbbell pairs
  const yD = 1.18; shelf(yD, 0.07);
  let z = -0.83; for (const [lb, c] of [[3, 0xc2185b], [3, 0xc2185b], [5, 0x1f8a8a], [5, 0x1f8a8a], [8, 0x4a4f9c], [8, 0x4a4f9c]]) { const sz = dbSize(lb), wz = sz.F * 1.155, b = dumbbell(lb, { color: c, handle: 0.3 }); b.position.set(0.02, yD + sz.F / 2, z + wz / 2); g.add(b); z += wz + 0.055; }
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
export function build(world) {
  initMats();
  const row = id => world.D.fu.find(f => f.id === id), cz = f => (f.y0 + f.y1) / 2;
  register('platform', (f, w, d) => platform(w, d, f.h));
  register('rig', (f, w, d) => rig(w, d, f.h));
  register('wbt', (f, w, d) => wallTarget(w, d, f.h));
  register('rope', f => climbingRope(f.h));
  register('sbA', (f, w, d) => strongback(w, d, f.h, ['rope', 'rstrap0', 'rstrap1'].map(row).filter(Boolean).map(r => cz(r) - cz(row(f.id) || f))));
  register(['rstrap0', 'rstrap1'], f => { const r = row(f.id.replace('rstrap', 'ring')); return ringStrap(f.h, r ? r.z0 + r.h / 2 + 0.3875 - 0.104 - (row(f.id) || f).z0 : 0.18); });
  register('ring', f => gymRing(f.h));
  register('ghd', (f, w, d) => ghd(w, d, f.h));
  register('rhyper', (f, w, d) => reverseHyper(w, d, f.h));
  register('nordic', (f, w, d) => nordic(w, d, f.h));
  register('treadmill', (f, w, d) => treadmill(w, d, f.h));
  register('skirow', (f, w, d) => rower(w, d, f.h));
  register('spinbike', (f, w, d) => spinBike(w, d, f.h));
  register('airbike', (f, w, d) => airBike(w, d, f.h));
  register('dbrack', (f, w, d) => dumbbellRack(w, d, f.h));
  register('plates', (f, w, d) => plateRack(w, d, f.h));
  register('bartree', (f, w, d) => barTree(w, d, f.h));
  register('bench', (f, w, d) => benches(w, d, f.h));
  register('plyo', (f, w, d) => plyoBox(w, d, f.h));
  register('srack', (f, w, d) => wallRack(w, d, f.h));
}

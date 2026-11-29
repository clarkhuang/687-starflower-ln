// Main-floor kitchen, dining, pantry, mud hall, half bath and laundry.
// Fixed millwork, appliances, plumbing and light fixtures follow the listing photos (p08-p22, p25, p26, p28-p30) and the builder
// first-floor sheet; loose furniture (dining set, counter stools, buffet) follows the concept photos and fits the plan rectangles.
// All fixed pieces are built in WORLD coordinates: +X = plan x, +Z = plan y, heights above the main-floor datum.
import * as THREE from 'three';
import { box, pb, cyl, sphere, torus, lathe, tube, pipe, rod, extrude, loft, cushion, rng, smooth, clamp } from '../kit.js';
import M from '../materials.js';
import { register } from '../place.js';
import { caseGoods, cabinetFront, tvPanel, knob } from '../models/common.js';

const CT = 3.0, GT = 0.13;                         // cabinet height and granite thickness (counter surface at 3.13)
const UB = 4.6, UT = 7.1;                          // wall cabinets: underside and top of the doors (crown above)
const PI = Math.PI;
const kcab = () => M.tint('cabWhite', 0xe4e1da);                                         // kitchen cabinet paint: the soft warm white of the photos
const blackSteel = () => M.tint('steelDark', 0x73777d, { metal: 0.78, rough: 0.27 });   // appliance fronts: black stainless with a little diffuse so it reads under the baked light

// ---------------------------------------------------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------------------------------------------------
/** Turn a +Z-facing piece to face a plan direction and put it at plan (x, y), height h. px: faces +x, nx: -x, py: +plan y, ny: -plan y. */
function face(o, dir, x, y, h = 0) { o.rotation.y = { px: PI / 2, nx: -PI / 2, py: 0, ny: PI }[dir]; o.position.set(x, h, y); return o; }

/** Moulding swept along a plan polyline [[x, y], ...]; profile = [[projection, height], ...]; projects to the LEFT of the travel direction as seen in plan. */
function moulding(path, profile, mat, z0) {
  const n = path.length, nr = [];
  for (let i = 0; i < n - 1; i++) { const dx = path[i + 1][0] - path[i][0], dz = path[i + 1][1] - path[i][1], L = Math.hypot(dx, dz); nr.push([dz / L, -dx / L]); }
  const off = (i, d) => { const a = nr[Math.max(0, i - 1)], b = nr[Math.min(n - 2, i)], k = 1 + a[0] * b[0] + a[1] * b[1]; return [path[i][0] + (a[0] + b[0]) / k * d, path[i][1] + (a[1] + b[1]) / k * d]; };
  const rings = profile.map(([p, h]) => path.map((_, i) => { const q = off(i, p); return [q[0], z0 + h, q[1]]; }));
  return loft(rings, mat, { closed: false, crease: 0.5 });
}
const CROWN = [[0, 0], [0.035, 0], [0.035, 0.06], [0.07, 0.09], [0.16, 0.2], [0.2, 0.22], [0.2, 0.28], [0, 0.28]];
const CROWN_S = [[0, 0], [0.025, 0], [0.025, 0.04], [0.05, 0.06], [0.1, 0.13], [0.13, 0.145], [0.13, 0.19], [0, 0.19]];

/** Rounded rectangle outline in plan. */
function rrect(x0, y0, x1, y1, r = 0.1, k = 4) {
  const p = [], c = [[x1 - r, y1 - r, 0], [x0 + r, y1 - r, 1], [x0 + r, y0 + r, 2], [x1 - r, y0 + r, 3]];
  for (const [cx, cy, q] of c) for (let i = 0; i <= k; i++) { const a = (q + i / k) * PI / 2; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return p;
}
/** Stone slab on a plan rectangle with optional rounded-rectangle cut-outs (undermount sinks); eased edges. */
function slabTop(x0, y0, x1, y1, z0, holes = [], mat = M('granite'), t = GT) {
  const b = 0.014, pts = [[x0 + b, -y1 + b], [x1 - b, -y1 + b], [x1 - b, -y0 - b], [x0 + b, -y0 - b]];          // counter-clockwise in the shape plane
  const hs = holes.map(h => rrect(h[0] - b, h[1] - b, h[2] + b, h[3] + b, (h[4] ?? 0.1) + b).map(p => [p[0], -p[1]]));
  const m = extrude(pts, t, mat, { lay: true, bevel: b, holes: hs, curveSeg: 6 }); m.position.y = z0; return m;
}
/** Undermount basin: inner plan rect B = [x0,y0,x1,y1], rim at zTop, given depth. */
function basin(B, zTop, depth, mat, o = {}) {
  const g = new THREE.Group(), t = 0.05, zb = zTop - depth, [x0, y0, x1, y1] = B;
  g.add(pb(x0 - t, y0 - t, x0, y1 + t, zb - t, zTop, mat), pb(x1, y0 - t, x1 + t, y1 + t, zb - t, zTop, mat), pb(x0, y0 - t, x1, y0, zb - t, zTop, mat), pb(x0, y1, x1, y1 + t, zb - t, zTop, mat));
  g.add(pb(x0, y0, x1, y1, zb - t, zb, mat));
  for (const [dx, dy] of o.drains || [[(x0 + x1) / 2, (y0 + y1) / 2]]) g.add(cyl(0.085, 0.012, M('steelDark'), { at: [dx, zb, dy], seg: 16, cast: false }), cyl(0.05, 0.016, M('blackSatin'), { at: [dx, zb, dy], seg: 12, cast: false }));
  if (o.divider) g.add(pb(x0, (y0 + y1) / 2 - 0.04, x1, (y0 + y1) / 2 + 0.04, zb, zb + o.divider, mat, { r: 0.03 }));
  return g;
}
/** Carcass boxes for a sink cabinet: plan rect R from z0 to z1 with a void for the basin (outer rect V) above zb. */
function hollowCarcass(R, z0, z1, V, zb, mat) {
  const g = new THREE.Group();
  g.add(pb(R[0], R[1], R[2], R[3], z0, zb, mat));
  g.add(pb(R[0], R[1], R[2], V[1], zb, z1, mat), pb(R[0], V[3], R[2], R[3], zb, z1, mat), pb(R[0], V[1], V[0], V[3], zb, z1, mat), pb(V[2], V[1], R[2], V[3], zb, z1, mat));
  return g;
}
/** caseGoods without its solid carcass (for sink bases: the carcass is rebuilt around the basin). */
function frontsOnly(w, d, h, layout, o) { const g = caseGoods(w, d, h, layout, o); g.remove(g.children[0]); return g; }

/** Square tapered leg between two points (horizontal cuts, so it stands flat on the floor). */
function taperLeg(p0, p1, s0, s1, mat) {
  const sq = (p, s) => [[p[0] - s / 2, p[1], p[2] - s / 2], [p[0] - s / 2, p[1], p[2] + s / 2], [p[0] + s / 2, p[1], p[2] + s / 2], [p[0] + s / 2, p[1], p[2] - s / 2]];
  return loft([sq(p0, s0), sq(p1, s1)], mat, { closed: true, caps: true, crease: 0.4, grain: 'y', flip: p1[1] > p0[1] });
}

/**
 * Upholstered wrap-around chair back: a padded band following a U-shaped plan path (open toward +Z).
 * hw: half width, zr: rear z, zf: z of the two front ends, R: corner radius (all on the band's centreline);
 * yb: bottom, th: thickness, top(u, d): top height, lean(d): outward lean per foot of height (u = 0..1 along the U, d = 0 at the centre of the back .. 1 at the ends).
 */
function wrapBack(mat, o) {
  const { hw, zr, zf, R, yb, th } = o, K = o.k || 8, pts = [], add = (x, z, nx, nz) => pts.push({ x, z, nx, nz });
  for (let i = 0; i <= K; i++) add(-hw, zf + (zr + R - zf) * i / K, -1, 0);
  for (let i = 1; i <= K; i++) { const a = i / K * PI / 2; add(-hw + R - R * Math.cos(a), zr + R - R * Math.sin(a), -Math.cos(a), -Math.sin(a)); }
  for (let i = 1; i <= K; i++) add(-hw + R + (2 * hw - 2 * R) * i / K, zr, 0, -1);
  for (let i = 1; i <= K; i++) { const a = i / K * PI / 2; add(hw - R + R * Math.sin(a), zr + R - R * Math.cos(a), Math.sin(a), -Math.cos(a)); }
  for (let i = 1; i <= K; i++) add(hw, zr + R + (zf - zr - R) * i / K, 1, 0);
  let L = 0; const s = [0]; for (let i = 1; i < pts.length; i++) { L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); s.push(L); }
  const rings = pts.map((p, i) => { const u = s[i] / L, d = Math.abs(u - 0.5) * 2, yt = o.top(u, d), ln = o.lean(d), e = Math.min(1, (1 - d) * 14 + 0.45), t = th * e;
    const prof = [[-t / 2, yb], [-t / 2, yt - t * 0.55], [-t * 0.36, yt - t * 0.16], [0, yt], [t * 0.36, yt - t * 0.16], [t / 2, yt - t * 0.55], [t / 2, yb]];
    return prof.map(([q, y]) => { const f = q + ln * (y - yb); return [p.x + p.nx * f, y, p.z + p.nz * f]; }); });
  return loft(rings, mat, { closed: true, caps: true });
}

// ---------------------------------------------------------------------------------------------------------------------
// appliances and fixtures (local space: facing +Z, origin on the floor)
// ---------------------------------------------------------------------------------------------------------------------
/** 30 in black-stainless slide-in gas range. Footprint 2.47 wide, back at z = -1.05, door face about z = +0.98. */
function gasRange() {
  const g = new THREE.Group(), S = blackSteel(), K = M('blackSatin'), w = 2.47, iron = M.paint(0x141414, { rough: 0.78, metal: 0.25 });
  g.add(box(w, 2.95, 1.9, K, { at: [0, 1.575, -0.1] }));
  g.add(box(w - 0.12, 0.1, 1.7, M('plasticBlack'), { at: [0, 0.05, -0.15], cast: false }));
  g.add(box(w - 0.02, 0.58, 0.1, S, { at: [0, 0.43, 0.9], r: 0.02 }));                                              // storage drawer
  g.add(box(w - 0.02, 1.8, 0.12, S, { at: [0, 1.66, 0.91], r: 0.025 }));                                            // oven door
  g.add(box(1.8, 1.0, 0.012, M('screenOff'), { at: [0, 1.56, 0.972], cast: false }));
  g.add(pipe([[-1.02, 2.38, 0.96], [-1.02, 2.38, 1.1], [1.02, 2.38, 1.1], [1.02, 2.38, 0.96]], 0.036, S, { bend: 0.07, radial: 10 }));
  const cp = new THREE.Group(); cp.position.set(0, 2.6, 0.84); cp.rotation.x = -0.42;                                // slanted control fascia
  cp.add(box(w, 0.5, 0.16, S, { at: [0, 0.25, 0.04], r: 0.025 }));
  cp.add(box(0.95, 0.27, 0.012, M('screenOff'), { at: [0.02, 0.26, 0.122], cast: false }));
  cp.add(box(0.2, 0.06, 0.004, M.paint(0x8fd8ff, { emissive: 0x6ec8ff, emissiveIntensity: 1.2, rough: 0.5 }), { at: [0.02, 0.3, 0.13], cast: false }));
  for (const kx of [-1.04, -0.8, -0.56, 0.62, 0.9]) cp.add(cyl(0.085, 0.035, M('blackSatin'), { axis: 'z', at: [kx, 0.26, 0.12], seg: 18 }), cyl(0.07, 0.1, S, { axis: 'z', at: [kx, 0.26, 0.13], seg: 18 }), box(0.012, 0.06, 0.006, M('chrome'), { at: [kx, 0.295, 0.232], cast: false }));
  g.add(cp);
  g.add(box(w, 0.07, 1.98, K, { at: [0, 3.105, -0.06], r: 0.012 }));                                                 // cooktop pan (top at 3.14)
  g.add(box(w - 0.3, 0.05, 0.1, S, { at: [0, 3.155, -0.98] }));                                                     // rear vent trim
  const top = 3.14, burners = [[-0.78, 0.36, 0.1], [-0.78, -0.48, 0.085], [0.78, 0.36, 0.1], [0.78, -0.48, 0.085], [0, -0.06, 0.1]];
  for (const [bx_, bz, br] of burners) g.add(cyl(br + 0.06, 0.02, S, { at: [bx_, top, bz], seg: 18, cast: false }), cyl(br, 0.045, iron, { at: [bx_, top + 0.01, bz], seg: 18, cast: false }));
  const bar = (x0, z0, x1, z1) => g.add(box(Math.abs(x1 - x0) + 0.04, 0.045, Math.abs(z1 - z0) + 0.04, iron, { at: [(x0 + x1) / 2, top + 0.085, (z0 + z1) / 2], r: 0.012 }));
  const grate = (cx, hw, list) => { const x0 = cx - hw, x1 = cx + hw, z0 = -0.9, z1 = 0.82;
    bar(x0, z0, x1, z0); bar(x0, z1, x1, z1); bar(x0, z0, x0, z1); bar(x1, z0, x1, z1);
    for (const sx of [x0, x1]) for (const sz of [z0, z1]) g.add(box(0.05, 0.07, 0.05, iron, { at: [sx, top + 0.035, sz] }));
    if (list.length > 1) bar(x0, (list[0][1] + list[1][1]) / 2, x1, (list[0][1] + list[1][1]) / 2);
    for (const [bx_, bz] of list) { bar(x0, bz, bx_ - 0.07, bz); bar(bx_ + 0.07, bz, x1, bz); const za = list.length > 1 ? (bz > 0 ? z1 : z0) : z0, zb = list.length > 1 ? (list[0][1] + list[1][1]) / 2 : z1; bar(bx_, za, bx_, bz + (za > bz ? 0.07 : -0.07)); bar(bx_, zb, bx_, bz + (zb > bz ? 0.07 : -0.07)); } };
  grate(-0.8, 0.39, [burners[0], burners[1]]); grate(0.8, 0.39, [burners[2], burners[3]]); grate(0, 0.37, [burners[4]]);
  return g;
}

/** 36 in black-stainless French-door refrigerator with two bottom drawers. 2.95 wide, 5.83 tall; back at z = -1.22, handles to about z = +1.2. */
function fridge() {
  const g = new THREE.Group(), S = blackSteel(), side = M.paint(0x2b2c2f, { rough: 0.5, metal: 0.55 }), fz = 0.945, T = 0.22;
  g.add(box(2.95, 5.7, 2.05, side, { at: [0, 2.95, -0.2] }));
  g.add(box(2.9, 0.1, 0.1, M('plasticBlack'), { at: [0, 0.06, 0.78], cast: false }));
  for (const s of [-1, 1]) {
    g.add(box(1.455, 3.55, T, S, { at: [s * 0.7375, 4.035, fz], r: 0.035 }));
    g.add(pipe([[s * 0.12, 2.62, fz + T / 2], [s * 0.12, 2.62, fz + T / 2 + 0.13], [s * 0.12, 5.3, fz + T / 2 + 0.13], [s * 0.12, 5.3, fz + T / 2]], 0.032, S, { bend: 0.06, radial: 10 }));
    g.add(box(0.3, 0.07, 0.3, side, { at: [s * 1.25, 5.82, 0.7] }));
  }
  g.add(box(2.95, 0.8, T, S, { at: [0, 1.82, fz], r: 0.035 }), box(2.95, 1.27, T, S, { at: [0, 0.755, fz], r: 0.035 }));
  for (const y of [2.06, 1.22]) g.add(pipe([[-1.26, y, fz + T / 2], [-1.26, y, fz + T / 2 + 0.13], [1.26, y, fz + T / 2 + 0.13], [1.26, y, fz + T / 2]], 0.032, S, { bend: 0.06, radial: 10 }));
  g.add(box(0.62, 1.05, 0.012, M('screenOff'), { at: [-0.78, 4.05, fz + T / 2 + 0.003], cast: false }));           // dispenser
  g.add(box(0.46, 0.5, 0.012, M.paint(0x050505, { rough: 0.6 }), { at: [-0.78, 3.86, fz + T / 2 + 0.009], cast: false }), box(0.2, 0.2, 0.02, S, { at: [-0.78, 3.9, fz + T / 2 + 0.02], cast: false }));
  return g;
}

/** Dishwasher front (black stainless, towel-bar handle). w x h, back of the panel at z = 0. */
function dishwasherFront(w, h) {
  const g = new THREE.Group(), S = blackSteel();
  g.add(box(w - 0.03, h - 0.06, 0.09, S, { at: [0, h / 2, 0.045], r: 0.02 }));
  g.add(box(w - 0.03, 0.14, 0.095, M('blackSatin'), { at: [0, h - 0.11, 0.046], r: 0.02 }));
  g.add(pipe([[-w / 2 + 0.22, h - 0.38, 0.08], [-w / 2 + 0.22, h - 0.38, 0.21], [w / 2 - 0.22, h - 0.38, 0.21], [w / 2 - 0.22, h - 0.38, 0.08]], 0.034, S, { bend: 0.07, radial: 10 }));
  return g;
}

/** Bridge faucet (matte black): two lever valves joined by a bridge, tall centre column with a swing spout; side spray and soap pump. Spout toward +Z. */
function bridgeFaucet() {
  const g = new THREE.Group(), B = M('blackMetal');
  const post = [[0.001, 0], [0.075, 0], [0.075, 0.025], [0.045, 0.045], [0.04, 0.12], [0.052, 0.15], [0.052, 0.2], [0.038, 0.24], [0.038, 0.3], [0.05, 0.33], [0.03, 0.37], [0.001, 0.37]];
  for (const s of [-1, 1]) {
    g.add(lathe(post, B, { seg: 16, at: [s * 0.33, 0, 0] }));
    g.add(rod([s * 0.33, 0.35, 0], [s * 0.5, 0.42, -0.05], 0.018, B), sphere(0.028, B, { at: [s * 0.5, 0.42, -0.05], seg: 10, hseg: 8 }));
  }
  g.add(rod([-0.33, 0.22, 0], [0.33, 0.22, 0], 0.028, B), sphere(0.055, B, { at: [0, 0.22, 0], seg: 14, hseg: 10 }));
  g.add(lathe([[0.001, 0.22], [0.045, 0.24], [0.034, 0.3], [0.034, 0.88], [0.05, 0.92], [0.05, 0.98], [0.034, 1.02], [0.034, 1.1], [0.05, 1.13], [0.03, 1.18], [0.001, 1.2]], B, { seg: 16 }));
  g.add(pipe([[0, 0.95, 0.03], [0, 0.95, 0.62], [0, 0.82, 0.62]], 0.03, B, { bend: 0.09, radial: 10 }), cyl(0.04, 0.07, B, { at: [0, 0.76, 0.62], seg: 12 }));
  g.add(lathe([[0.001, 0], [0.065, 0], [0.065, 0.02], [0.035, 0.05], [0.03, 0.2], [0.05, 0.26], [0.045, 0.42], [0.028, 0.47], [0.001, 0.48]], B, { seg: 14, at: [0.66, 0, 0.02] }));     // side spray
  g.add(lathe([[0.001, 0], [0.06, 0], [0.06, 0.02], [0.03, 0.05], [0.026, 0.22], [0.04, 0.25], [0.001, 0.27]], B, { seg: 14, at: [-0.66, 0, 0.02] }), rod([-0.66, 0.24, 0.02], [-0.66, 0.25, 0.16], 0.016, B));   // soap pump
  return g;
}
/** Widespread lavatory faucet (oil-rubbed bronze). Spout toward +Z. */
function lavFaucet() {
  const g = new THREE.Group(), B = M('bronze'), post = [[0.001, 0], [0.07, 0], [0.07, 0.02], [0.04, 0.045], [0.034, 0.16], [0.045, 0.19], [0.001, 0.2]];
  g.add(lathe([[0.001, 0], [0.08, 0], [0.08, 0.02], [0.045, 0.05], [0.036, 0.3], [0.001, 0.3]], B, { seg: 16 }));
  g.add(pipe([[0, 0.25, 0], [0, 0.46, 0.06], [0, 0.44, 0.3], [0, 0.33, 0.36]], 0.032, B, { bend: 0.1, radial: 10 }));
  for (const s of [-1, 1]) g.add(lathe(post, B, { seg: 14, at: [s * 0.33, 0, 0] }), rod([s * 0.33, 0.19, 0], [s * 0.33, 0.24, 0.17], 0.018, B));
  return g;
}
/** High-arc pull-down faucet (oil-rubbed bronze). Spout toward +Z. */
function archFaucet() {
  const g = new THREE.Group(), B = M('bronze');
  g.add(lathe([[0.001, 0], [0.085, 0], [0.085, 0.02], [0.055, 0.06], [0.045, 0.1], [0.045, 0.42], [0.036, 0.46], [0.001, 0.46]], B, { seg: 16 }));
  g.add(pipe([[0, 0.44, 0], [0, 1.25, 0], [0, 1.3, 0.5], [0, 1.0, 0.52]], 0.034, B, { bend: 0.24, radial: 10, seg: 28 }), cyl(0.045, 0.2, B, { at: [0, 0.82, 0.52], seg: 12 }));
  g.add(rod([0.04, 0.3, 0], [0.11, 0.3, 0], 0.03, B), rod([0.1, 0.3, 0], [0.2, 0.47, 0.03], 0.017, B));
  return g;
}

/** Glass pendant: canopy at the ceiling (y = ceil), bottom of the shade at y = bot. Origin on the floor under the fixture. */
function pendant(ceil, bot) {
  const g = new THREE.Group(), B = M('blackMetal'), H = 1.04;
  const glass = M.paint(0xe0bf8c, { rough: 0.08, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.8, emissive: 0xffd09a, emissiveIntensity: 0.05 });
  g.add(cyl(0.2, 0.06, B, { at: [0, ceil - 0.06, 0], seg: 20, cast: false }), cyl(0.05, 0.08, B, { at: [0, ceil - 0.14, 0], seg: 12, cast: false }));
  g.add(rod([0, bot + H + 0.2, 0], [0, ceil - 0.1, 0], 0.011, B, { seg: 6 }));
  g.add(lathe([[0.001, 0.15], [0.085, 0.14], [0.085, 0], [0.1, 0], [0.095, 0.17], [0.06, 0.2], [0.04, 0.22], [0.03, 0.26], [0.001, 0.26]], B, { seg: 16, at: [0, bot + H - 0.03, 0] }));   // socket cup
  g.add(lathe([[0.3, 0], [0.33, 0.025], [0.34, 0.09], [0.34, 0.68], [0.325, 0.8], [0.28, 0.9], [0.2, 0.98], [0.1, 1.04]], glass, { seg: 28, at: [0, bot, 0], cast: false, noAO: true }));
  g.add(lathe([[0.31, 0.06], [0.31, 0.68], [0.295, 0.79], [0.25, 0.88], [0.17, 0.96]], M.paint(0xfff0d2, { rough: 0.2, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide }), { seg: 28, at: [0, bot, 0], cast: false, noAO: true }));
  g.add(torus(0.305, 0.011, M.paint(0xdcc8a2, { rough: 0.1, transparent: true, opacity: 0.55, depthWrite: false }), { at: [0, bot + 0.008, 0], rot: [PI / 2, 0, 0], seg: 28, rseg: 6, cast: false, noAO: true }));
  g.add(cyl(0.035, 0.14, M('brass'), { at: [0, bot + H - 0.2, 0], seg: 10, cast: false }));
  g.add(lathe([[0.001, 0], [0.03, 0.015], [0.058, 0.08], [0.054, 0.14], [0.028, 0.21], [0.025, 0.24]], M('light'), { seg: 14, at: [0, bot + H - 0.44, 0], cast: false, noAO: true }));
  return g;
}

/** Two-tier dark bronze chandelier with nine fabric shades (six + three), as in the dining-room photos. y = 0 at the bottom finial; canopy at y = drop. */
function chandelier(drop) {
  const g = new THREE.Group(), B = M('bronze'), top = 2.28;
  const shadeM = M.paint(0xf6eedd, { rough: 1, emissive: 0xffd9a8, emissiveIntensity: 0.6, side: THREE.DoubleSide }), candle = M.paint(0xefe6d2, { rough: 0.6 });
  g.add(lathe([[0.001, 0], [0.035, 0.015], [0.06, 0.07], [0.03, 0.14], [0.028, 0.2], [0.1, 0.27], [0.13, 0.36], [0.07, 0.45], [0.035, 0.54], [0.035, 0.92], [0.07, 1.0], [0.1, 1.08], [0.095, 1.14], [0.04, 1.22], [0.03, 1.32], [0.03, 1.78], [0.065, 1.86], [0.05, 1.95], [0.022, 2.03], [0.022, 2.2], [0.001, 2.2]], B, { seg: 20 }));
  g.add(torus(0.045, 0.012, B, { at: [0, 2.24, 0], seg: 14, rseg: 6 }));
  const tier = (n, hub, R, ph) => { for (let i = 0; i < n; i++) { const a = new THREE.Group(); a.rotation.y = i * 2 * PI / n + ph;
    a.add(tube([[0.04, hub, 0], [R * 0.3, hub - 0.2, 0], [R * 0.72, hub - 0.16, 0], [R * 0.96, hub + 0.02, 0], [R, hub + 0.13, 0]], 0.019, B, { seg: 16, radial: 8 }));
    a.add(lathe([[0.001, 0], [0.03, 0.01], [0.095, 0.05], [0.1, 0.065], [0.03, 0.075]], B, { seg: 14, at: [R, hub + 0.1, 0] }));
    a.add(cyl(0.03, 0.3, candle, { at: [R, hub + 0.17, 0], seg: 10 }), sphere(0.045, M('light'), { at: [R, hub + 0.52, 0], seg: 10, hseg: 8, cast: false, noAO: true }));
    a.add(lathe([[0.2, 0], [0.125, 0.3]], shadeM, { seg: 20, at: [R, hub + 0.37, 0], cast: false }));
    g.add(a); } };
  tier(6, 0.5, 1.0, 0); tier(3, 1.3, 0.52, PI / 6);
  const n = Math.max(2, Math.round((drop - 0.08 - top) / 0.058));
  for (let i = 0; i < n; i++) g.add(torus(0.036, 0.009, B, { at: [0, top + 0.02 + (drop - 0.1 - top) * (i + 0.5) / n, 0], rot: [0, i % 2 ? PI / 2 : 0, 0], seg: 10, rseg: 5, cast: false }));
  g.add(lathe([[0.001, 0], [0.05, 0.01], [0.22, 0.05], [0.22, 0.09]], B, { seg: 20, at: [0, drop - 0.09, 0], cast: false }));
  return g;
}

/** Carved-look corbel: projection along +X, height along Y (top at y = 0), width along Z centred. */
function corbel(p = 0.34, h = 0.78, w = 0.3) {
  const g = new THREE.Group(), W = kcab();
  const c = new THREE.CatmullRomCurve3([[p, -0.1], [p * 0.96, -0.2], [p * 0.74, -0.34], [p * 0.56, -0.47], [p * 0.52, -0.58], [p * 0.56, -0.68], [p * 0.44, h * -0.97], [p * 0.2, -h]].map(q => new THREE.Vector3(q[0], q[1], 0)));
  const side = [[0, 0], [p, 0], ...c.getPoints(18).map(v => [v.x, v.y]), [0, -h]].reverse();
  g.add(extrude(side, w, W, { bevel: 0.012, at: [0, 0, -w / 2] }));
  const rib = side.map(([x, y]) => [x > 0.001 ? x + 0.022 : x, y]);
  g.add(extrude(rib, w * 0.34, W, { bevel: 0.01, at: [0, -0.05, -w * 0.17] }));
  g.add(box(p + 0.06, 0.05, w + 0.08, W, { at: [(p + 0.06) / 2, -0.025, 0], r: 0.012 }));
  return g;
}

/** Black duplex outlet / switch plate, back at z = 0 facing +Z. */
function outlet() { const g = new THREE.Group(); g.add(box(0.23, 0.38, 0.02, M('plasticBlack'), { at: [0, 0, 0.01], r: 0.008, cast: false })); for (const y of [-0.08, 0.08]) g.add(box(0.1, 0.09, 0.006, M.paint(0x050505, { rough: 0.3 }), { at: [0, y, 0.022], cast: false })); return g; }

/** Matte black coat hook, back plate at z = 0, projecting +Z. */
function hook() {
  const g = new THREE.Group(), B = M('blackMetal');
  g.add(box(0.085, 0.27, 0.02, B, { at: [0, 0, 0.01], r: 0.008 }));
  g.add(pipe([[0, 0.07, 0.02], [0, 0.11, 0.13], [0, 0.2, 0.16]], 0.016, B, { bend: 0.05, radial: 8 }));
  g.add(pipe([[0, -0.04, 0.02], [0, -0.13, 0.07], [0, -0.12, 0.17], [0, -0.01, 0.2]], 0.019, B, { bend: 0.06, radial: 8 }));
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// kitchen: west (range) wall
// ---------------------------------------------------------------------------------------------------------------------
function westWall() {
  const g = new THREE.Group(), W = kcab(), X0 = 0.5, RC = 7.9;                                              // RC: centre of the range / hood (plan y)
  const R0 = RC - 1.25, R1 = RC + 1.25, H0 = RC - 2.3, H1 = RC + 2.3, F0 = 14.15, YB = 0.5;                         // range gap, hood block, fridge surround start, back wall
  const baseO = { mat: W, style: 'raised', pull: 'barV', toe: 0.33, toeMat: W };
  const wallO = { mat: W, style: 'raised', pull: 'barV', wall: true };
  // ---- base cabinets (photos: door + drawer bank + drawer-over-door each side of the range)
  g.add(face(caseGoods(R0 - 0.65, 2.0, CT, [
    { w: 1.0, cells: [{ type: 'door', hinge: 'right' }] },
    { w: 3.0, cells: [{ h: 0.22, type: 'drawer' }, { h: 0.39, type: 'drawer' }, { h: 0.39, type: 'drawer' }] },
    { w: 2.0, cells: [{ h: 0.22, type: 'drawer' }, { h: 0.78, type: 'door', hinge: 'right' }] }], baseO), 'px', X0 + 1.0, (0.65 + R0) / 2));
  g.add(pb(X0, YB, X0 + 1.93, 0.65, 0.33, CT, W), pb(X0, YB, X0 + 1.75, 0.65, 0, 0.33, W));                         // scribe filler at the back wall
  g.add(face(caseGoods(F0 - R1, 2.0, CT, [
    { w: 1.5, cells: [{ h: 0.22, type: 'drawer' }, { h: 0.78, type: 'door', hinge: 'left' }] },
    { w: 2.75, cells: [{ h: 0.22, type: 'drawer' }, { h: 0.39, type: 'drawer' }, { h: 0.39, type: 'drawer' }] },
    { w: 0.75, cells: [{ type: 'door', hinge: 'left' }] }], baseO), 'px', X0 + 1.0, (R1 + F0) / 2));
  // ---- granite counters
  g.add(slabTop(X0, YB, X0 + 2.1, R0 + 0.012, CT), slabTop(X0, R1 - 0.012, X0 + 2.1, F0, CT));
  // ---- travertine backsplash (stands 0.18 off the wall so the tile niche over the range can be a real recess)
  const TX = X0 + 0.18, tile = M.tint('travertine', 0xe8eafc), C0 = H0 + 0.85, C1 = H1 - 0.85, HB = 5.97;
  g.add(pb(X0, YB, TX, C0, CT + GT - 0.01, UB + 0.03, tile, { cast: false }), pb(X0, C1, TX, F0, CT + GT - 0.01, UB + 0.03, tile, { cast: false }));
  const N = [RC - 0.85, 3.94, RC + 0.85, 5.0];                                                                      // niche opening: y0, z0, y1, z1
  g.add(pb(X0, C0, TX, C1, CT + GT - 0.01, N[1], tile, { cast: false }), pb(X0, C0, TX, C1, N[3], HB, tile, { cast: false }), pb(X0, C0, TX, N[0], N[1], N[3], tile, { cast: false }), pb(X0, N[2], TX, C1, N[1], N[3], tile, { cast: false }));
  g.add(pb(X0, N[0], X0 + 0.025, N[2], N[1], N[3], tile, { cast: false }));
  // stone picture-frame moulding around the niche (stepped: flat band + raised inner bead), stone-lined reveals
  const stone = M.paint(0xd8c6a8, { rough: 0.55 }), stoneD = M.paint(0xc9b493, { rough: 0.6 });
  const frame = (y0, z0, y1, z1, t, xa, xb, m) => { for (const [a, b, c, d] of [[y0, z0, y1, z0 + t], [y0, z1 - t, y1, z1], [y0, z0 + t, y0 + t, z1 - t], [y1 - t, z0 + t, y1, z1 - t]]) g.add(pb(xa, a, xb, c, b, d, m, { cast: false, r: 0.008 })); };
  frame(N[0] - 0.17, N[1] - 0.17, N[2] + 0.17, N[3] + 0.17, 0.17, TX - 0.01, TX + 0.03, stone);
  frame(N[0] - 0.06, N[1] - 0.06, N[2] + 0.06, N[3] + 0.06, 0.06, TX - 0.01, TX + 0.05, stone);
  frame(N[0] - 0.012, N[1] - 0.012, N[2] + 0.012, N[3] + 0.012, 0.022, X0 + 0.02, TX + 0.01, stoneD);
  for (const [y, z] of [[3.3, 3.9], [5.2, 3.9], [10.6, 3.9], [12.9, 3.9]]) g.add(face(outlet(), 'px', TX, y, z));
  // ---- range
  g.add(face(gasRange(), 'px', X0 + 1.23, RC));
  // ---- wall cabinets either side of the hood
  g.add(face(caseGoods(H0 - YB, 1.1, UT - UB, [{ w: 1, cells: [{ type: 'door', hinge: 'left' }] }, { w: 2, cells: [{ type: 'doors' }] }], wallO), 'px', X0 + 0.55, (YB + H0) / 2, UB));
  g.add(face(caseGoods(F0 - H1, 1.1, UT - UB, [{ w: 2, cells: [{ type: 'doors' }] }, { w: 1, cells: [{ type: 'door', hinge: 'right' }] }], wallO), 'px', X0 + 0.55, (H1 + F0) / 2, UB));
  g.add(moulding([[X0 + 1.1, YB], [X0 + 1.1, H0]], CROWN, W, UT), moulding([[X0 + 1.1, H1], [X0 + 1.1, F0]], CROWN, W, UT));
  g.add(pb(X0, YB, X0 + 1.1, H0, UT, UT + 0.26, W), pb(X0, H1, X0 + 1.1, F0, UT, UT + 0.26, W));
  g.add(pb(X0 + 1.02, YB, X0 + 1.09, H0 + 1.0, UB - 0.09, UB, W, { r: 0.012 }), pb(X0 + 1.02, H1 - 1.0, X0 + 1.09, F0, UB - 0.09, UB, W, { r: 0.012 }));   // light rail
  // ---- hood: taller, deeper centre block with flanking doors, an arched valance, ledges on corbels and little spice cubbies
  const HD = 1.4, HT = 7.5, FB = 5.5;
  for (const [s, y0] of [[-1, H0], [1, H1 - 0.85]]) {
    g.add(face(caseGoods(0.85, HD, HT - FB, [{ cells: [{ type: 'door', hinge: s < 0 ? 'left' : 'right' }] }], wallO), 'px', X0 + HD / 2, y0 + 0.425, FB));
    const o = s < 0 ? H0 : H1 - 1.0;                                                                                 // ledge spans 1.0 from the outer edge of the block
    g.add(pb(X0, o, X0 + HD + 0.06, o + 1.0, FB - 0.07, FB, W, { r: 0.012 }));
    const bx0 = s < 0 ? H0 : H1 - 0.42, cy0 = s < 0 ? H0 + 0.42 : H1 - 1.0;                                          // closed box behind the corbel (outer), open cubby (inner)
    g.add(pb(X0, bx0, X0 + 1.1, bx0 + 0.42, UB, FB - 0.07, W));
    const cb = corbel(0.34, 0.76, 0.3); cb.position.set(X0 + 1.1, FB - 0.07, bx0 + 0.21); g.add(cb);
    g.add(pb(TX, cy0, TX + 0.03, cy0 + 0.58, UB, FB - 0.07, W, { cast: false }), pb(TX, cy0, X0 + 1.1, cy0 + 0.58, UB, UB + 0.045, W), pb(TX, cy0, X0 + 1.08, cy0 + 0.58, 5.0, 5.035, W));
    g.add(pb(TX, s < 0 ? cy0 + 0.54 : cy0, X0 + 1.1, s < 0 ? cy0 + 0.58 : cy0 + 0.04, UB, FB - 0.07, W));
  }
  g.add(face(caseGoods(C1 - C0, HD, HT - 6.5, [{ cells: [{ type: 'doors' }] }], wallO), 'px', X0 + HD / 2, RC, 6.5));
  { const hw = (C1 - C0) / 2, top = 6.5 - 5.5, sp = 0.06, rise = 0.5, pts = [[-hw, top], [-hw, sp]], pan = [];
    for (let i = 0; i <= 24; i++) { const t = -1 + 2 * i / 24; pts.push([t * hw, sp + rise * Math.sqrt(Math.max(0, 1 - t * t)) * 0.92]); }
    pts.push([hw, sp], [hw, top]);
    const v = extrude(pts.reverse(), 0.065, W, { bevel: 0.008 }); g.add(face(v, 'px', X0 + HD - 0.07, RC, 5.5));
    for (let i = 0; i <= 24; i++) { const t = -1 + 2 * i / 24; pan.push([t * (hw - 0.2), sp + 0.17 + rise * Math.sqrt(Math.max(0, 1 - t * t * 0.8)) * 0.92]); }
    const p2 = extrude([[hw - 0.2, top - 0.14], [-hw + 0.2, top - 0.14], ...pan], 0.03, W, { bevel: 0.012 }); g.add(face(p2, 'px', X0 + HD - 0.012, RC, 5.5)); }
  g.add(pb(TX, C0, X0 + HD - 0.07, C1, HB, 6.5, M('steel')));                                                        // hood liner (seen from below)
  g.add(pb(X0 + 0.45, RC - 0.95, X0 + 1.2, RC + 0.95, HB - 0.012, HB, M('steelDark'), { cast: false }));
  for (const s of [-1, 1]) g.add(cyl(0.07, 0.014, M('light'), { at: [X0 + 1.05, HB - 0.016, RC + s * 1.15], seg: 12, cast: false }));
  g.add(moulding([[X0, H0], [X0 + HD, H0], [X0 + HD, H1], [X0, H1]], CROWN, W, HT), pb(X0, H0, X0 + HD, H1, HT, HT + 0.26, W));
  // ---- refrigerator surround: side panel, deep cabinet over the fridge, tall pantry-style cabinet toward the pantry door
  const FD = 2.1, FT = 7.72, F1 = 17.3, F2 = 18.32;
  g.add(pb(X0, F0, X0 + FD, F0 + 0.1, 0, FT, W));
  g.add(face(caseGoods(F1 - F0 - 0.1, FD, FT - 5.95, [{ cells: [{ type: 'doors' }] }], wallO), 'px', X0 + FD / 2, (F0 + 0.1 + F1) / 2, 5.95));
  g.add(face(caseGoods(F2 - F1, FD, FT, [{ cells: [{ h: FT - 5.95, type: 'door', hinge: 'left', pullY: -((FT - 5.95) / 2 - 0.35) }, { h: 5.95 - 0.33, type: 'door', hinge: 'left', pullY: 0.35 }] }], baseO), 'px', X0 + FD / 2, (F1 + F2) / 2));
  g.add(moulding([[X0, F0], [X0 + FD, F0], [X0 + FD, F2]], CROWN, W, FT), pb(X0, F0, X0 + FD, F2, FT, FT + 0.26, W));
  g.add(pb(X0, F0 + 0.1, X0 + 0.1, F1, 0, 5.95, M.paint(0x1c1c1e, { rough: 0.8 }), { cast: false }));                // shadowed wall behind the fridge
  g.add(face(fridge(), 'px', X0 + 1.28, (F0 + 0.1 + F1) / 2));
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// kitchen: island with sink + dishwasher, pendants
// ---------------------------------------------------------------------------------------------------------------------
function island(D) {
  const g = new THREE.Group(), W = kcab();
  const fx = D.fixed.find(b => b.t === 'island') || { x0: 6.3, y0: 7.1, x1: 10, y1: 14.1 };
  const X0 = fx.x0, X1 = fx.x1, Y0 = fx.y0, Y1 = fx.y1;                                                              // granite extents (plan data)
  const bx0 = X0 + 0.1, by0 = Y0 + 0.1, by1 = Y1 - 0.1, cd = 2.1, bx1 = bx0 + cd + 0.4;                             // body: cabinets (2.1 deep) + panelled back
  const dw0 = by0 + 0.1, dw1 = dw0 + 2.0, sk1 = dw1 + 3.0, dr1 = by1 - 0.1;                                          // dishwasher | sink base | drawer bank (back to front)
  const baseO = { mat: W, style: 'raised', pull: 'barV', toe: 0.33, toeMat: W };
  // drawer bank + sink base fronts
  g.add(face(caseGoods(dr1 - sk1, cd, CT, [{ cells: [{ h: 0.22, type: 'drawer' }, { h: 0.39, type: 'drawer' }, { h: 0.39, type: 'drawer' }] }], baseO), 'nx', bx0 + cd / 2, (sk1 + dr1) / 2));
  g.add(face(frontsOnly(sk1 - dw1, cd, CT, [{ cells: [{ h: 0.22, type: 'drawer', pull: null }, { h: 0.78, type: 'doors' }] }], baseO), 'nx', bx0 + cd / 2, (dw1 + sk1) / 2));
  const SB = [bx0 + 0.33, dw1 + 0.28, bx0 + 1.77, sk1 - 0.28], sinkM = M.paint(0xe6dfd0, { rough: 0.32 });          // basin inner rect (about 29 x 17 in)
  g.add(hollowCarcass([bx0 + 0.07, dw1, bx0 + cd, sk1], 0.33, CT, [SB[0] - 0.05, SB[1] - 0.05, SB[2] + 0.05, SB[3] + 0.05], CT - 0.72, W));
  g.add(basin(SB, CT, 0.66, sinkM, { divider: 0.42, drains: [[(SB[0] + SB[2]) / 2, SB[1] + 0.6], [(SB[0] + SB[2]) / 2, SB[3] - 0.6]] }));
  // dishwasher
  g.add(pb(bx0 + 0.09, dw0, bx0 + cd, dw1, 0.33, CT, M.paint(0x1a1a1c, { rough: 0.7 })), pb(bx0 + 0.25, dw0, bx0 + cd, dw1, 0, 0.33, M('plasticBlack'), { cast: false }));
  g.add(face(dishwasherFront(dw1 - dw0, CT - 0.36), 'nx', bx0 + 0.09, (dw0 + dw1) / 2, 0.36));
  // end panels, panelled seating side with corner pilasters, base moulding
  g.add(pb(bx0, by0, bx1, dw0, 0, CT, W), pb(bx0, dr1, bx1, by1, 0, CT, W), pb(bx0 + cd - 0.02, dw0, bx1 - 0.08, dr1, 0, CT, W));
  for (const [y, dir] of [[by0, 'ny'], [by1, 'py']]) {
    g.add(face(cabinetFront(bx1 - bx0 - 0.36, 2.3, { mat: W, style: 'raised', pull: null }), dir, (bx0 + bx1) / 2, y, 1.72));
    g.add(dir === 'ny' ? pb(bx0 - 0.02, y - 0.045, bx1 + 0.03, y, 0, 0.42, W, { r: 0.01 }) : pb(bx0 - 0.02, y, bx1 + 0.03, y + 0.045, 0, 0.42, W, { r: 0.01 }));
    g.add(face(outlet(), dir, bx0 + 0.78, y + (dir === 'ny' ? -0.058 : 0.058), 2.3));
  }
  const pw = 0.3; for (const y of [by0, by1 - pw]) g.add(pb(bx1 - 0.08, y, bx1, y + pw, 0, CT, W, { r: 0.01 }), pb(bx1 - 0.08, y - 0.0, bx1 + 0.04, y + pw, 0, 0.42, W, { r: 0.01 }), pb(bx1 - 0.08, y, bx1 + 0.03, y + pw, CT - 0.2, CT, W, { r: 0.01 }));
  { const a = by0 + pw + 0.08, b = by1 - pw - 0.08, n = 3, pwid = (b - a - (n - 1) * 0.1) / n;
    for (let i = 0; i < n; i++) g.add(face(cabinetFront(pwid, 2.3, { mat: W, style: 'raised', pull: null }), 'px', bx1 - 0.08, a + pwid / 2 + i * (pwid + 0.1), 1.72));
    g.add(pb(bx1 - 0.08, by0 + pw, bx1 - 0.035, by1 - pw, 0, 0.42, W)); }
  // granite top with the undermount sink cut-out
  g.add(slabTop(X0, Y0, X1, Y1, CT, [[SB[0] + 0.02, SB[1] + 0.02, SB[2] - 0.02, SB[3] - 0.02, 0.1]]));
  g.add(face(bridgeFaucet(), 'nx', SB[2] + 0.27, (SB[1] + SB[3]) / 2, CT + GT));
  // two glass pendants over the island
  const pc = (Y0 + Y1) / 2; for (const y of [pc - 1.65, pc + 1.65]) { const p = pendant(D.heights.main_ceiling, 5.45); p.position.set((X0 + X1) / 2, 0, y); g.add(p); }
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// pantry: white shelving on three walls with a tidy set of generic goods
// ---------------------------------------------------------------------------------------------------------------------
const GOODS = [0xb5462f, 0x2f5d8a, 0xd9a441, 0x4f7a4a, 0xe8e1d0, 0x8a5a3a, 0xd27a3a, 0x6a8caf, 0x7a2e3a, 0x3a6b6b];
const FILL = [0xe3c98a, 0xd9b77a, 0xf0e8d6, 0x9a6a42, 0xc98f4e, 0xe9dfc8, 0x6a4a32];
/** One shelf-load: x runs 0..len, y = 0 on the shelf, items face +Z with the shelf front edge at z = 0. */
function shelfGoods(len, depth, clear, seed) {
  const R = rng(seed), g = new THREE.Group(), steel = M('steel'); let x = 0.1 + R() * 0.1;
  const can = (r, h, col) => { const c = new THREE.Group(); c.add(cyl(r, h, steel, { seg: 12 }), cyl(r * 1.012, h * 0.8, M.paint(col, { rough: 0.6 }), { seg: 12, open: true, at: [0, h * 0.1, 0], cast: false })); return c; };
  const jar = (r, h, fill, lid) => { const c = new THREE.Group(); c.add(cyl(r * 0.9, h * (0.55 + R() * 0.3), M.paint(fill, { rough: 0.9 }), { seg: 12, at: [0, 0.012, 0] }), cyl(r, h, M('glassClear'), { seg: 14, open: true, cast: false, noAO: true }), cyl(r * 1.03, 0.05, lid, { seg: 14, at: [0, h, 0] })); return c; };
  const kinds = ['cans', 'boxes', 'jars', 'canisters', 'boxes', 'cans', 'jars', 'smallboxes'];
  while (x < len - 0.45) {
    const k = R.pick(kinds);
    if (k === 'cans') { const n = R.int(2, 4), r = R.range(0.105, 0.13), h = R.range(0.32, 0.4), col = R.pick(GOODS), two = clear > 2 * h + 0.15 && R() < 0.45;
      for (let i = 0; i < n && x + 2 * r < len - 0.08; i++) { for (let j = 0; j < (two ? 2 : 1); j++) for (let b = 0; b < 2; b++) { const c = can(r, h, col); c.position.set(x + r, j * h, -0.1 - r - b * (2 * r + 0.02)); c.rotation.y = R() * 6.28; g.add(c); } x += 2 * r + 0.02; } }
    else if (k === 'boxes') { const n = R.int(2, 4), h = Math.min(clear - 0.12, R.range(0.72, 0.95)), w = R.range(0.17, 0.24), d = R.range(0.5, 0.62);
      for (let i = 0; i < n && x + w < len - 0.08; i++) { const col = R.pick(GOODS), hh = h * (0.9 + R() * 0.1);
        g.add(box(w, hh, d, M.paint(col, { rough: 0.75 }), { at: [x + w / 2, hh / 2, -0.08 - d / 2] }), box(w * 0.7, hh * 0.3, 0.004, M.paint(0xf1ece0, { rough: 0.8 }), { at: [x + w / 2, hh * 0.62, -0.078], cast: false })); x += w + 0.012; } }
    else if (k === 'smallboxes') { const n = R.int(2, 3), w = R.range(0.4, 0.55), h = R.range(0.22, 0.3), d = R.range(0.3, 0.42), col = R.pick(GOODS), st = clear > 2 * h + 0.2 ? R.int(1, 2) : 1;
      for (let i = 0; i < n && x + w < len - 0.08; i++) { for (let j = 0; j < st; j++) g.add(box(w, h - 0.006, d, M.paint(col, { rough: 0.75 }), { at: [x + w / 2 + (j ? 0.02 : 0), j * h + h / 2, -0.09 - d / 2] }), box(w * 0.5, h * 0.4, 0.004, M.paint(0xf1ece0, { rough: 0.8 }), { at: [x + w / 2 + (j ? 0.02 : 0), j * h + h / 2, -0.088], cast: false })); x += w + 0.03; } }
    else if (k === 'jars') { const n = R.int(2, 4), r = R.range(0.15, 0.19), h = Math.min(clear - 0.15, R.range(0.55, 0.9)), lid = R() < 0.5 ? M('blackSatin') : M('oak');
      for (let i = 0; i < n && x + 2 * r < len - 0.08; i++) { const c = jar(r, h, R.pick(FILL), lid); c.position.set(x + r, 0, -0.12 - r); g.add(c); x += 2 * r + 0.035; } }
    else { const n = R.int(2, 3), s = R.range(0.85, 1.05), col = R() < 0.6 ? 0xf2efe8 : 0xdcd6c8;
      for (let i = 0; i < n && x + 0.42 * s < len - 0.08; i++) { const q = s * (1 - i * 0.12), c = lathe([[0.001, 0], [0.17, 0], [0.19, 0.03], [0.19, 0.5], [0.17, 0.54], [0.18, 0.56], [0.18, 0.6], [0.05, 0.63], [0.05, 0.68], [0.001, 0.69]], M.paint(col, { rough: 0.3 }), { seg: 16 }); c.scale.setScalar(q); c.position.set(x + 0.2 * q, 0, -0.13 - 0.2 * q); g.add(c); x += 0.4 * q + 0.04; } }
    x += 0.1 + R() * 0.16;
  }
  return g;
}
function pantry(D) {
  const g = new THREE.Group(), W = M('whiteLaminate'), x0 = 0.5, x1 = 8.9, y0 = 18.76, y1 = 23.08, dp = 1.2, sd = 1.0, top = 6.72, levels = [1.62, 2.92, 4.12, 5.3, 6.4], t = 0.075;
  const xs = [x0, 2.62, 4.72, 6.82, x1];
  // back wall unit
  for (let i = 0; i < xs.length; i++) { const x = xs[i], a = i === 0 ? x : i === xs.length - 1 ? x - 0.07 : x - 0.035; g.add(pb(a, y1 - dp, a + 0.07, y1, 0, top, W)); }
  g.add(pb(x0, y1 - dp, x1, y1, top, top + t, W), pb(x0, y1 - 0.03, x1, y1, 0.44, top, W, { cast: false }));
  levels.forEach((z, li) => { g.add(pb(x0 + 0.07, y1 - dp, x1 - 0.07, y1 - 0.03, z - t, z, W));
    for (let i = 0; i < xs.length - 1; i++) { const a = xs[i] + (i === 0 ? 0.07 : 0.035), b = xs[i + 1] - (i === xs.length - 2 ? 0.07 : 0.035), clear = (levels[li + 1] ?? top) - z - t;
      if (li === levels.length - 1 && i % 2) continue;
      const sg = shelfGoods(b - a, dp, clear, 101 + li * 17 + i * 5); sg.rotation.y = PI; sg.position.set(b, z, y1 - dp + 0.02); g.add(sg); } });
  // side wall shelves on cleats
  for (const [side, xa, xb] of [[1, x0, x0 + sd], [-1, x1 - sd, x1]]) {
    const ya = y0 + 0.5, yb = y1 - dp;
    g.add(pb(side > 0 ? xb - 0.07 : xa, ya, side > 0 ? xb : xa + 0.07, ya + 0.07, 0, top, W), pb(xa, ya, xb, yb, top, top + t, W));
    levels.forEach((z, li) => { g.add(pb(xa, ya, xb, yb, z - t, z, W));
      if (li === levels.length - 1) return;
      const sg = shelfGoods(yb - ya - 0.1, sd, (levels[li + 1] ?? top) - z - t, 301 + li * 13 + (side > 0 ? 0 : 7)); sg.rotation.y = side > 0 ? PI / 2 : -PI / 2; sg.position.set(side > 0 ? xb - 0.02 : xa + 0.02, z, side > 0 ? yb - 0.05 : ya + 0.05); g.add(sg); });
  }
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// mud room nook: built-in bench with cubbies, board-and-batten back with hooks, upper cubbies (listing p26)
// ---------------------------------------------------------------------------------------------------------------------
function mudBench() {
  const g = new THREE.Group(), W = M('cabWhite'), XW = 7.55, y0 = 27.69, y1 = 33.32, bd = 1.35, ud = 1.05, seat = 1.55, sh = 6.02, ut = 7.3, n = 4, bay = (y1 - y0) / n;
  const xb = XW - bd, xu = XW - ud;
  // bench: seat slab, base, dividers, back
  g.add(pb(xb - 0.04, y0, XW, y1, seat - 0.13, seat, W, { r: 0.02 }), pb(xb + 0.03, y0, XW, y1, 0, 0.3, W), pb(XW - 0.05, y0, XW, y1, 0.3, seat - 0.13, W, { cast: false }));
  for (let i = 0; i <= n; i++) { const y = i === 0 ? y0 : i === n ? y1 - 0.08 : y0 + i * bay - 0.04; g.add(pb(xb, y, XW - 0.05, y + 0.08, 0.3, seat - 0.13, W)); }
  g.add(pb(xb, y0, XW, y1, 0.3, 0.36, W, { cast: false }));
  // board-and-batten back
  g.add(pb(XW - 0.04, y0, XW, y1, seat, sh, W, { cast: false }));
  for (let i = 0; i <= n; i++) { const y = i === 0 ? y0 : i === n ? y1 - 0.28 : y0 + i * bay - 0.14; g.add(pb(XW - 0.085, y, XW - 0.04, y + 0.28, seat, sh, W, { cast: false })); }
  for (const [za, zb] of [[4.62, 4.98], [5.52, sh]]) g.add(pb(XW - 0.095, y0, XW - 0.04, y1, za, zb, W, { cast: false }));
  for (let i = 0; i < n; i++) for (const z of [4.8, 5.74]) g.add(face(hook(), 'nx', XW - 0.095, y0 + (i + 0.5) * bay, z));
  // upper shelf with cubbies and a small crown
  g.add(pb(xu - 0.03, y0, XW, y1, sh, sh + 0.09, W, { r: 0.015 }), pb(xu, y0, XW, y1, ut, ut + 0.08, W), pb(XW - 0.04, y0, XW, y1, sh + 0.09, ut, W, { cast: false }));
  for (let i = 0; i <= n; i++) { const y = i === 0 ? y0 : i === n ? y1 - 0.08 : y0 + i * bay - 0.04; g.add(pb(xu, y, XW - 0.04, y + 0.08, sh + 0.09, ut, W)); }
  g.add(moulding([[xu, y1], [xu, y0]], CROWN_S, W, ut + 0.08), pb(xu, y0, XW, y1, ut + 0.08, ut + 0.27, W));
  g.add(pb(xu, y1 - 0.08, XW - 0.04, y1, seat, sh, W));                                                              // end panel at the front wall
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// half bath (listing p25): vanity on the east wall near the door, toilet toward the front wall
// ---------------------------------------------------------------------------------------------------------------------
function toilet() {   // local: wall at z = 0, bowl toward +Z
  const g = new THREE.Group(), P = M('porcelain');
  g.add(box(1.42, 1.18, 0.58, P, { at: [0, 1.87, 0.34], r: 0.07 }), box(1.5, 0.1, 0.66, P, { at: [0, 2.5, 0.35], r: 0.035 }));
  g.add(rod([-0.48, 2.22, 0.62], [-0.48, 2.22, 0.68], 0.028, M('chrome')), box(0.26, 0.04, 0.03, M('chrome'), { at: [-0.37, 2.22, 0.69], r: 0.012 }));
  const ring = (y, zc, ar, af, b, n = 28) => Array.from({ length: n }, (_, i) => { const t = i / n * PI * 2, c = Math.cos(t); return [-b * Math.sin(t), y, zc + (c > 0 ? af : ar) * c]; });
  g.add(loft([ring(0, 1.22, 0.72, 0.74, 0.36), ring(0.1, 1.22, 0.7, 0.72, 0.35), ring(0.5, 1.26, 0.68, 0.68, 0.32), ring(0.82, 1.34, 0.7, 0.8, 0.44), ring(1.08, 1.42, 0.74, 0.9, 0.57), ring(1.25, 1.44, 0.76, 0.93, 0.6), ring(1.3, 1.44, 0.74, 0.91, 0.58)], P, { closed: true, caps: true }));
  g.add(box(0.9, 0.3, 0.4, P, { at: [0, 1.1, 0.72], r: 0.08 }));                                                   // tank shelf / bowl neck
  const oval = (zc, ar, af, b, n = 32) => Array.from({ length: n }, (_, i) => { const t = i / n * PI * 2, c = Math.cos(t); return [b * Math.sin(t), -(zc + (c > 0 ? af : ar) * c)]; });
  const seat = extrude(oval(1.46, 0.72, 0.93, 0.61), 0.06, P, { lay: true, bevel: 0.02 }); seat.position.y = 1.3; g.add(seat);
  const lid = extrude(oval(1.46, 0.7, 0.9, 0.59), 0.055, P, { lay: true, bevel: 0.022 }); lid.position.y = 1.365; g.add(lid);
  g.add(box(0.95, 0.07, 0.12, P, { at: [0, 1.38, 0.74], r: 0.03 }));
  for (const s of [-1, 1]) g.add(sphere(0.045, P, { at: [s * 0.34, 0.12, 1.02], seg: 10, hseg: 8, scale: [1, 0.8, 1] }));
  return g;
}
function halfBath() {
  const g = new THREE.Group(), W = M('cabWhite'), XW = 13.02, vy0 = 27.78, vy1 = 30.58, vd = 1.65, vh = 2.75, vx = XW - vd;
  const cy = (vy0 + vy1) / 2, SB = [vx + 0.36, cy - 0.72, vx + 1.26, cy + 0.72];                                    // basin inner rect
  g.add(face(frontsOnly(vy1 - vy0, vd, vh, [{ cells: [{ type: 'doors' }] }], { style: 'raised', pull: 'barV', toe: 0.33, toeMat: W }), 'nx', vx + vd / 2, cy));
  g.add(hollowCarcass([vx + 0.07, vy0, XW, vy1], 0.33, vh, [SB[0] - 0.05, SB[1] - 0.05, SB[2] + 0.05, SB[3] + 0.05], vh - 0.5, W));
  g.add(basin(SB, vh, 0.45, M('porcelain')));
  g.add(slabTop(vx - 0.06, 27.69, XW, vy1 + 0.04, vh, [[SB[0] + 0.02, SB[1] + 0.02, SB[2] - 0.02, SB[3] - 0.02, 0.09]]));
  g.add(pb(XW - 0.06, 27.69, XW, vy1 + 0.04, vh + GT, vh + GT + 0.33, M('granite'), { r: 0.012 }), pb(vx + 0.02, 27.69, XW - 0.06, 27.75, vh + GT, vh + GT + 0.33, M('granite'), { r: 0.012 }));
  g.add(face(lavFaucet(), 'nx', SB[2] + 0.2, cy, vh + GT));
  // framed mirror
  const mz0 = vh + GT + 0.62, mz1 = mz0 + 3.0, mw = 2.3;
  g.add(pb(XW - 0.035, cy - mw / 2, XW - 0.02, cy + mw / 2, mz0, mz1, M('mirror'), { cast: false }));
  for (const [a, b, c, d] of [[cy - mw / 2 - 0.04, mz0 - 0.04, cy + mw / 2 + 0.04, mz0 + 0.02], [cy - mw / 2 - 0.04, mz1 - 0.02, cy + mw / 2 + 0.04, mz1 + 0.04], [cy - mw / 2 - 0.04, mz0, cy - mw / 2 + 0.02, mz1], [cy + mw / 2 - 0.02, mz0, cy + mw / 2 + 0.04, mz1]]) g.add(pb(XW - 0.06, a, XW, c, b, d, M('blackMetal'), { cast: false }));
  // toilet, paper holder on the vanity side, towel ring beside the sink
  g.add(face(toilet(), 'nx', XW, 31.98));
  const B = M('bronze'), tx = vx + 0.75, tz = 2.05;
  g.add(cyl(0.07, 0.02, B, { axis: 'z', at: [tx, tz + 0.2, vy1], seg: 14 }), pipe([[tx, tz + 0.2, vy1 + 0.02], [tx, tz + 0.2, vy1 + 0.1], [tx, tz, vy1 + 0.1], [tx, tz, vy1 + 0.52]], 0.02, B, { bend: 0.04, radial: 8 }));
  g.add(cyl(0.17, 0.37, M.paint(0xf4f2ec, { rough: 1 }), { axis: 'z', at: [tx, tz, vy1 + 0.13], seg: 20 }), cyl(0.06, 0.375, M.paint(0xb9a98c, { rough: 1 }), { axis: 'z', at: [tx, tz, vy1 + 0.128], seg: 10, cast: false }));
  const rx = XW - 0.85, rz = 4.75, ry = 27.69;
  g.add(cyl(0.075, 0.02, B, { axis: 'z', at: [rx, rz, ry], seg: 14 }), rod([rx, rz, ry + 0.02], [rx, rz, ry + 0.1], 0.02, B), sphere(0.03, B, { at: [rx, rz, ry + 0.1], seg: 10, hseg: 8 }));
  g.add(torus(0.24, 0.013, B, { at: [rx, rz - 0.24, ry + 0.11], rot: [0.12, 0, 0], seg: 28, rseg: 8 }));
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// laundry (listing p28-p30): dark cabinets + granite + sink on the back wall, top-load washer and dryer under the front window
// ---------------------------------------------------------------------------------------------------------------------
function laundryMachine(dryer) {   // local: facing +Z, back at z = -1.12
  const g = new THREE.Group(), E = M('acrylic'), w = 2.24, d = 2.2, h = 3.0, navy = M.paint(0x2a3140, { rough: 0.45 });
  g.add(box(w, h - 0.08, d, E, { at: [0, (h + 0.08) / 2, 0], r: 0.045 }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(cyl(0.07, 0.08, M('plasticGray'), { at: [sx * (w / 2 - 0.2), 0, sz * (d / 2 - 0.2)], seg: 10, cast: false }));
  g.add(box(w - 0.04, 0.035, d - 0.5, E, { at: [0, h + 0.012, 0.2], r: 0.015 }));                                    // top deck
  if (dryer) { g.add(box(w - 0.34, 1.62, 0.03, E, { at: [0, 1.62, d / 2 + 0.008], r: 0.013 })); g.add(box(0.5, 0.07, 0.03, M.paint(0xd9d9d6, { rough: 0.4 }), { at: [0, 2.3, d / 2 + 0.026], r: 0.012, cast: false })); }
  else { g.add(box(w - 0.5, 0.03, d - 0.95, E, { at: [0, h + 0.04, 0.22], r: 0.012 }), box(0.5, 0.025, 0.08, M.paint(0xd9d9d6, { rough: 0.4 }), { at: [0, h + 0.04, d / 2 - 0.3], r: 0.01, cast: false })); g.add(box(w - 0.2, 0.45, 0.02, E, { at: [0, 2.6, d / 2 + 0.004], r: 0.008, cast: false })); }
  const c = new THREE.Group(); c.position.set(0, h, -d / 2 + 0.36); c.rotation.x = -0.3;                               // control console
  c.add(box(w, 0.56, 0.3, E, { at: [0, 0.26, -0.15], r: 0.04 }), box(w - 0.3, 0.36, 0.012, navy, { at: [0, 0.28, 0.003], r: 0.004, cast: false }));
  c.add(cyl(0.11, 0.07, M('chrome'), { axis: 'z', at: [dryer ? 0.1 : -0.25, 0.28, 0.005], seg: 18 }));
  for (const kx of dryer ? [-0.7, -0.4, 0.5, 0.75] : [0.2, 0.5, 0.75]) c.add(cyl(0.05, 0.05, M('chrome'), { axis: 'z', at: [kx, 0.28, 0.005], seg: 14 }));
  g.add(c);
  return g;
}
function laundry() {
  const g = new THREE.Group(), E = M.tint('espresso', 0xb6866c), B = M('bronze'), x0 = 35.07, x1 = 41.84, y0 = 22.92, d = 1.9, s0 = x1 - 2.97;
  const o = { mat: E, style: 'shaker', pull: 'barV', pullMat: B, toe: 0.33, toeMat: E };
  g.add(face(frontsOnly(x1 - x0, d, CT, [
    { w: 1.2, cells: [{ h: 0.22, type: 'drawer' }, { h: 0.78, type: 'door', hinge: 'left' }] },
    { w: 2.6, cells: [{ h: 0.22, type: 'drawer' }, { h: 0.78, type: 'doors' }] },
    { w: 2.97, cells: [{ h: 0.22, type: 'drawer', pull: null }, { h: 0.78, type: 'doors' }] }], o), 'py', (x0 + x1) / 2, y0 + d / 2));
  const SB = [s0 + 0.72, y0 + 0.42, s0 + 2.25, y0 + 1.5];
  g.add(pb(x0, y0, s0, y0 + d - 0.07, 0.33, CT, E, { grain: 'x' }));
  g.add(hollowCarcass([s0, y0, x1, y0 + d - 0.07], 0.33, CT, [SB[0] - 0.05, SB[1] - 0.05, SB[2] + 0.05, SB[3] + 0.05], CT - 0.66, E));
  g.add(basin(SB, CT, 0.6, M('porcelain')));
  g.add(slabTop(x0, y0, x1, y0 + d + 0.05, CT, [[SB[0] + 0.02, SB[1] + 0.02, SB[2] - 0.02, SB[3] - 0.02, 0.1]]));
  g.add(pb(x0, y0, x1, y0 + 0.06, CT + GT, CT + GT + 0.33, M('granite'), { r: 0.012 }), pb(x1 - 0.06, y0 + 0.06, x1, y0 + d + 0.03, CT + GT, CT + GT + 0.33, M('granite'), { r: 0.012 }));
  g.add(face(archFaucet(), 'py', (SB[0] + SB[2]) / 2, y0 + 0.24, CT + GT));
  // wall cabinets
  const u0 = x0 + 1.0, u1 = s0 + 0.35, u2 = x1 - 0.55, wo = { mat: E, style: 'shaker', pull: 'barV', pullMat: B, wall: true }, ut = UB + 2.6;
  g.add(face(caseGoods(u1 - u0, 1.1, ut - UB, [{ w: 1, cells: [{ type: 'door', hinge: 'right' }] }, { w: 2, cells: [{ type: 'doors' }] }], wo), 'py', (u0 + u1) / 2, y0 + 0.55, UB));
  g.add(face(caseGoods(u2 - u1, 1.1, ut - UB - 0.7, [{ cells: [{ type: 'doors' }] }], wo), 'py', (u1 + u2) / 2, y0 + 0.55, UB + 0.7));
  g.add(pb(u0 - 0.02, y0, u2 + 0.02, y0 + 1.14, ut, ut + 0.07, E, { grain: 'x' }), pb(u0, y0 + 0.98, u1, y0 + 1.06, UB - 0.08, UB, E, { grain: 'x' }));
  // washer (west) and dryer (east) under the front window
  const my = 33.27 - 0.3 - 1.1;
  g.add(face(laundryMachine(false), 'ny', 38.78, my), face(laundryMachine(true), 'ny', 41.06, my));
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// loose furniture (concept photos)
// ---------------------------------------------------------------------------------------------------------------------
function diningTable(w, d, h) {
  const g = new THREE.Group(), W = M.tex('walnut_veneer', { tile: 3, color: 0xb9937a, rough: 0.42 }), tt = 0.16, L = 0.3, ins = 0.14, ah = 0.3;
  g.add(box(w, tt, d, W, { at: [0, h - tt / 2, 0], r: 0.03, grain: 'z' }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(L, h - tt, L, W, { at: [sx * (w / 2 - ins - L / 2), (h - tt) / 2, sz * (d / 2 - ins - L / 2)], r: 0.018, grain: 'y' }));
  for (const sx of [-1, 1]) g.add(box(0.075, ah, d - 2 * (ins + L) + 0.04, W, { at: [sx * (w / 2 - ins - 0.075), h - tt - ah / 2, 0], r: 0.008, grain: 'z' }));
  for (const sz of [-1, 1]) g.add(box(w - 2 * (ins + L) + 0.04, ah, 0.075, W, { at: [0, h - tt - ah / 2, sz * (d / 2 - ins - 0.075)], r: 0.008, grain: 'x' }));
  return g;
}

/** Upholstered dining side chair, front toward +Z. Footprint about 1.46 x 1.48, seat at 1.6, back to h. */
function diningChair(h) {
  const g = new THREE.Group(), F = M.tint('fabricGray', 0xa29d97), wood = M('espresso'), sy = 1.16;
  g.add(wrapBack(F, { hw: 0.59, zr: -0.47, zf: 0.24, R: 0.42, yb: sy, th: 0.15, k: 14,
    top: (u, d) => 2.2 + (h - 0.03 - 2.2) * (1 - smooth((d - 0.3) / 0.52)) - 0.42 * smooth((d - 0.78) / 0.22),
    lean: d => 0.085 * (1 - smooth((d - 0.25) / 0.5)) + 0.02 }));
  g.add(box(1.2, 0.16, 1.17, F, { at: [0, sy + 0.08, 0.11], r: 0.06 }));
  g.add(cushion(1.06, 0.3, 1.1, F, { r: 0.11, puff: 0.035, at: [0, sy + 0.14, 0.15], welt: true }));
  for (const s of [-1, 1]) {
    g.add(taperLeg([s * 0.5, sy + 0.02, 0.58], [s * 0.55, 0, 0.66], 0.15, 0.075, wood));
    g.add(taperLeg([s * 0.47, sy + 0.02, -0.36], [s * 0.53, 0, -0.66], 0.15, 0.075, wood));
  }
  return g;
}

/** Low-back counter stool, front toward +Z: black bucket seat, slim black legs, square footrest. */
function counterStool(h) {
  const g = new THREE.Group(), L = M('leatherBlack'), B = M('blackMetal'), sy = 1.9;
  g.add(wrapBack(L, { hw: 0.53, zr: -0.45, zf: 0.3, R: 0.4, yb: sy, th: 0.1, k: 12,
    top: (u, d) => sy + 0.34 + (h - 0.02 - sy - 0.34) * (1 - smooth((d - 0.28) / 0.5)) - 0.2 * smooth((d - 0.8) / 0.2),
    lean: d => 0.11 * (1 - smooth((d - 0.25) / 0.5)) + 0.02 }));
  g.add(box(1.1, 0.07, 1.04, L, { at: [0, sy - 0.02, 0.07], r: 0.03 }));
  g.add(cushion(0.98, 0.2, 0.98, L, { r: 0.08, puff: 0.03, at: [0, sy + 0.01, 0.1], welt: true }));
  g.add(box(0.8, 0.04, 0.72, B, { at: [0, sy - 0.07, 0.07] }));
  const top = [0.37, sy - 0.07, 0.33], foot = [0.6, 0.012, 0.6], P = (sx, sz, t) => [sx * (top[0] + (foot[0] - top[0]) * t), top[1] + (foot[1] - top[1]) * t, 0.03 * (1 - t) + sz * (top[2] + (foot[2] - top[2]) * t)];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { g.add(rod(P(sx, sz, 0), P(sx, sz, 1), 0.03, B, { seg: 10 })); g.add(cyl(0.04, 0.02, M('plasticBlack'), { at: [sx * foot[0], 0, sz * foot[2]], seg: 10, cast: false })); }
  const t = (top[1] - 0.78) / (top[1] - foot[1]), c = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  for (let i = 0; i < 4; i++) g.add(rod(P(...c[i], t), P(...c[(i + 1) % 4], t), 0.024, B, { seg: 8 }));
  return g;
}

/** Cream painted buffet, front toward -Z (the room); two drawers over two doors on a moulded plinth. */
function buffet(w, d, h) {
  const g = new THREE.Group(), C = M.paint(0xe9e1cf, { rough: 0.45 }), K = M('bronze'), ov = 0.05, bw = w - 2 * ov - 0.02, bd = d - ov - 0.09, lg = 0.3;
  const body = caseGoods(bw, bd, h, [{ cells: [{ h: 0.25, type: 'drawer', pull: null }, { h: 0.75, type: 'door', hinge: 'left', pull: null }] }, { cells: [{ h: 0.25, type: 'drawer', pull: null }, { h: 0.75, type: 'door', hinge: 'right', pull: null }] }],
    { mat: C, style: 'raised', toe: lg, toeMat: C, top: { mat: C, t: 0.1, over: ov } });
  const bh = h - 0.1 - lg, fz = bd / 2 + 0.005;
  for (const s of [-1, 1]) { const k1 = knob({ mat: K }); k1.position.set(s * bw / 4, lg + bh * 0.875, fz); body.add(k1); const k2 = knob({ mat: K }); k2.position.set(s * 0.14, lg + bh * 0.58, fz); body.add(k2); }
  // plinth: base board proud of the case on the front and sides, small cap moulding under the top
  body.add(box(bw + 0.04, lg - 0.02, 0.05, C, { at: [0, (lg - 0.02) / 2, bd / 2 - 0.02], r: 0.01 }));
  for (const s of [-1, 1]) body.add(box(0.04, lg - 0.02, bd - 0.02, C, { at: [s * (bw / 2 + 0.005), (lg - 0.02) / 2, 0], r: 0.01 }));
  body.add(box(bw + 0.05, 0.045, bd + 0.02, C, { at: [0, h - 0.1 - 0.022, 0.01], r: 0.012 }));
  body.rotation.y = PI; body.position.z = d / 2 - bd / 2 - 0.005;
  g.add(body); return g;
}

// ---------------------------------------------------------------------------------------------------------------------
export function build(world) {
  const { D, groups } = world, MH = D.heights.main_ceiling;

  register('dtable', (f, w, d) => diningTable(w, d, f.h));
  const table = D.fu.find(f => f.id === 'dtable');
  for (let i = 0; i < 6; i++) register('dch' + i, f => {
    const c = diningChair(f.h); let ry = 0;
    if (table) { const cx = (f.x0 + f.x1) / 2, cy = (f.y0 + f.y1) / 2;                                               // face the table: which side of it is this chair on?
      if (cx < table.x0) ry = PI / 2; else if (cx > table.x1) ry = -PI / 2; else if (cy > (table.y0 + table.y1) / 2) ry = PI; }
    c.rotation.y = ry; return c; });
  for (let i = 0; i < 4; i++) register('stool' + i, f => { const s = counterStool(f.h); s.rotation.y = -PI / 2; return s; });   // face the island (-x)
  register('buffet', (f, w, d) => buffet(w, d, f.h));

  const K = new THREE.Group(); K.name = 'kitchen-fixed';
  K.add(westWall(), island(D), pantry(D), mudBench(), halfBath(), laundry());
  // small wall TV on the back wall between the range run and the window (listing p10, p15)
  { const tv = tvPanel(32); tv.position.set(4.55, 5.55, 0.5 + 0.07); K.add(tv, pb(4.25, 0.5, 4.85, 0.575, 5.3, 5.8, M('plasticBlack'), { cast: false })); }
  // dining chandelier at the centre of the ceiling tray
  { const bot = 5.45, tray = MH + 0.75, c = chandelier(tray - bot); c.position.set(20.45, bot, 7.1); K.add(c); }
  groups.main.add(K);
}

// Primary suite: bedroom furniture and fixtures, the walk-in closet interior, the primary bath.
// Fixed millwork / plumbing follows the listing photos (p27, p31-p40) and the builder sheet; loose furniture follows the concept photos.
// Plan coordinates: x, plan y (0 = back wall), heights above the main floor. World: X = plan x, Y = up, Z = plan y.
import * as THREE from 'three';
import { box, bx, pb, cyl, sphere, torus, lathe, tube, pipe, rod, extrude, loft, cushion, mesh, rng } from '../kit.js';
import M from '../materials.js';
import { register } from '../place.js';
import { caseGoods, cabinetFront, tvPanel, cupPull } from '../models/common.js';

const CEIL = 8.094, PI = Math.PI, PT = 0.065;                      // PT: 3/4 in panel
const white = () => M('cabWhite'), blk = () => M('blackMetal');
const esp = () => M.tint('espresso', 0xc29a84, { rough: 0.46 });   // dark espresso stain as photographed
const orb = () => M('bronze');                                     // oil-rubbed bronze plumbing trim
const cloth = c => M.tint('linenWhite', c);
const span = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / n);

/** Rounded-rectangle outline in (x, z), counter-clockwise from +x toward +z; n segments per corner. */
function rrect(w, d, r, n = 5, cx = 0, cz = 0) {
  const pts = [], hx = w / 2 - r, hz = d / 2 - r;
  for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, PI / 2], [-1, -1, PI], [1, -1, 1.5 * PI]]) for (let i = 0; i <= n; i++) { const a = a0 + i / n * PI / 2; pts.push([cx + sx * hx + r * Math.cos(a), cz + sz * hz + r * Math.sin(a)]); }
  return pts;
}
const ringAt = (pts, y) => pts.map(p => [p[0], y, p[1]]);
const lay = pts => pts.map(p => [p[0], -p[1]]);                    // (x, z) outline -> extrude({lay:true}) input
/** Group whose local +Z points out of a wall into the room. theta: 0 (+y), PI (-y), PI/2 (+x), -PI/2 (-x). */
function wallGroup(x, y, theta) { const g = new THREE.Group(); g.position.set(x, 0, y); g.rotation.y = theta; return g; }
function put(o, x = 0, y = 0, z = 0, ry = 0) { o.position.set(x, y, z); if (ry) o.rotation.y = ry; return o; }

// ======================================================================================================================
// Soft goods: hanging garments, folded stacks, towels, shoes
// ======================================================================================================================
const PAL_LIGHT = [0xeeebe4, 0xe3ddd0, 0xd8c9b8, 0xd9b9ae, 0xb9c4b0, 0xa9bdd0, 0x7f97b2, 0x8d9096];
const PAL_DARK = [0xb08d62, 0x7b6a58, 0x6e3038, 0x55585e, 0x39424f, 0x2c3447, 0x232428, 0x1b1b1e];
const PAL_KNIT = [0xe9e4d9, 0xcfc6b6, 0xb9a48c, 0x9aa39a, 0x8d9096, 0x6f88a3, 0x4c5563, 0xa8705a];

/**
 * One garment on a hanger (about 120-140 triangles). The closet rod runs along local X through the origin; the garment hangs in the
 * YZ plane (shoulders along Z). o: { len, hw (half shoulder width), th (half thickness), slope, flare, sleeves, mat }
 */
function garment(R, o = {}) {
  const len = o.len ?? 2.5, hw = o.hw ?? 0.64, th = o.th ?? 0.045, slope = o.slope ?? 0.24, flare = o.flare ?? 0.9, amp = o.amp ?? 0.028, folds = o.folds ?? 2.2;
  const NZ = 6, F = [0, 0.09, 0.5, 1], NR = F.length, pos = [], idx = [], p1 = R() * 6.28, p2 = R() * 6.28;
  for (let s = 0; s < 2; s++) for (let j = 0; j < NR; j++) for (let i = 0; i < NZ; i++) {
    const u = i / (NZ - 1) * 2 - 1, f = F[j], a = Math.abs(u);
    const yTop = -0.15 - slope * Math.pow(a, 1.25), yBot = -len - 0.035 * Math.sin(u * 2.6 + p1);
    const t = th * (0.3 + 0.7 * (1 - a * a * a)) * (j === 0 ? 0.3 : 1);
    pos.push((s ? -t : t) + Math.sin(u * folds * PI + p2) * amp * f, yTop + (yBot - yTop) * f, u * hw * (1 + (flare - 1) * f));
  }
  const V = (s, j, i) => s * NR * NZ + j * NZ + i;
  for (let j = 0; j < NR - 1; j++) for (let i = 0; i < NZ - 1; i++) {
    idx.push(V(0, j, i), V(0, j, i + 1), V(0, j + 1, i), V(0, j, i + 1), V(0, j + 1, i + 1), V(0, j + 1, i));
    idx.push(V(1, j, i), V(1, j + 1, i), V(1, j, i + 1), V(1, j, i + 1), V(1, j + 1, i), V(1, j + 1, i + 1));
  }
  for (let i = 0; i < NZ - 1; i++) {
    idx.push(V(0, 0, i), V(1, 0, i + 1), V(0, 0, i + 1), V(0, 0, i), V(1, 0, i), V(1, 0, i + 1));
    idx.push(V(0, NR - 1, i), V(0, NR - 1, i + 1), V(1, NR - 1, i + 1), V(0, NR - 1, i), V(1, NR - 1, i + 1), V(1, NR - 1, i));
  }
  for (let j = 0; j < NR - 1; j++) {
    idx.push(V(0, j, 0), V(0, j + 1, 0), V(1, j + 1, 0), V(0, j, 0), V(1, j + 1, 0), V(1, j, 0));
    idx.push(V(0, j, NZ - 1), V(1, j + 1, NZ - 1), V(0, j + 1, NZ - 1), V(0, j, NZ - 1), V(1, j, NZ - 1), V(1, j + 1, NZ - 1));
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const g = new THREE.Group(); g.add(mesh(geo, o.mat));
  if (o.sleeves) for (const s of [-1, 1]) { const sl = box(0.075, len * 0.72, 0.17, o.mat, { at: [0.03 * s, -0.17 - slope - len * 0.36, s * hw * 0.96] }); sl.rotation.x = -s * 0.05; g.add(sl); }
  g.add(box(0.012, 0.25, 0.012, blk(), { at: [0, -0.065, 0.052], cast: false }), box(0.012, 0.012, 0.115, blk(), { at: [0, 0.058, 0], cast: false }));
  return g;
}
const KINDS = {
  tops: R => ({ len: R.range(2.15, 2.6), hw: R.range(0.58, 0.66), th: 0.04, sleeves: true }),
  jackets: R => ({ len: R.range(2.45, 2.85), hw: R.range(0.66, 0.72), th: 0.065, sleeves: true, amp: 0.018 }),
  pants: R => ({ len: R.range(2.5, 2.9), hw: R.range(0.42, 0.5), th: 0.035, slope: 0.02, flare: 0.8 }),
  long: R => ({ len: R.range(3.5, 4.2), hw: R.range(0.56, 0.64), th: 0.045, flare: 1.12, amp: 0.04 }),
  bags: R => ({ len: R.range(4.0, 4.4), hw: 0.72, th: 0.07, slope: 0.2, flare: 1, amp: 0.012 }),
};
/** A closet rod from x0 to x1 (wall-local) at height y, z from the wall, with end flanges and a tidy seeded row of garments. */
function hangRow(g, x0, x1, y, z, R, kind, pal, o = {}) {
  g.add(rod([x0, y, z], [x1, y, z], 0.045, blk(), { seg: 10 }));
  for (const x of [x0 + 0.015, x1 - 0.015]) g.add(cyl(0.085, 0.03, blk(), { axis: 'x', center: true, seg: 12, at: [x, y, z] }));
  const step = o.step ?? 0.17, n = Math.max(1, Math.floor((x1 - x0 - 0.3) / step * (o.fill ?? 0.82)));
  let x = x0 + 0.17 + R() * 0.05;
  for (let i = 0; i < n && x < x1 - 0.15; i++) {
    const p = KINDS[kind](R), c = kind === 'bags' ? pal[i % pal.length] : pal[Math.min(pal.length - 1, Math.floor(i / n * pal.length + R() * 0.8))];
    const gm = garment(R, Object.assign(p, { mat: kind === 'bags' ? M.paint(c, { rough: 0.35 }) : cloth(c) }));
    put(gm, x, y, z, R.range(-0.06, 0.06)); g.add(gm);
    x += step * R.range(0.92, 1.12) + (R() < (o.gap ?? 0.1) ? step * 0.9 : 0);
  }
}
/** A neat stack of folded knits / towels standing on y = 0, centred; front edge toward +Z. */
function foldedStack(R, w, d, n, pal, o = {}) {
  const g = new THREE.Group(); let y = 0;
  for (let i = 0; i < n; i++) { const h = R.range(o.h0 ?? 0.08, o.h1 ?? 0.13), ww = w * R.range(0.92, 1), dd = d * R.range(0.93, 1);
    g.add(box(ww, h, dd, o.mat || cloth(R.pick(pal)), { r: Math.min(0.04, h * 0.45), seg: 1, at: [R.range(-0.012, 0.012), y + h / 2, (d - dd) / 2] })); y += h * 0.96; }
  return g;
}
function rolledTowel(L, r, mat) { const g = new THREE.Group(); g.add(cyl(r, L, mat, { axis: 'x', center: true, seg: 14 }), cyl(r * 0.55, L + 0.012, mat, { axis: 'x', center: true, seg: 10 })); return g; }

const SHOE_COL = [0xc9a27c, 0x1b1b1d, 0x6a4a32, 0xe6e1d6, 0xb58a66, 0x2a2a2e, 0x8a5a3c, 0xd9cdbd, 0x7a3a34];
/** One shoe, toe toward +Z, standing on y = 0 (lofted upper, about 110 triangles). kind: flat | pump | sneaker | boot | tall */
function shoe(kind, mat, R) {
  const g = new THREE.Group(), L = R.range(0.78, 0.86), hw = kind === 'sneaker' ? 0.155 : 0.14, heel = kind === 'pump' ? R.range(0.2, 0.3) : (kind === 'boot' || kind === 'tall') ? 0.1 : 0.03;
  const hi = kind === 'sneaker' ? 0.3 : kind === 'pump' ? 0.2 : 0.25, boot = kind === 'boot' || kind === 'tall';
  const st = [[-0.5, 0.55, boot ? 1.25 : 0.95, 1], [-0.36, 0.86, boot ? 1.3 : 1, 0.92], [-0.08, 0.96, kind === 'pump' ? 0.45 : boot ? 1.25 : 0.85, 0.5], [0.2, 1, kind === 'pump' ? 0.5 : 0.62, 0.08], [0.42, 0.78, 0.42, 0], [0.5, 0.3, 0.22, 0]];
  const rings = st.map(([z, w, h, l]) => { const a = hw * w, b = hi * h, y0 = heel * l + 0.012, zz = z * L; return [[-a * 0.8, y0, zz], [a * 0.8, y0, zz], [a, y0 + 0.3 * b, zz], [a * 0.75, y0 + 0.86 * b, zz], [a * 0.3, y0 + b, zz], [-a * 0.3, y0 + b, zz], [-a * 0.75, y0 + 0.86 * b, zz], [-a, y0 + 0.3 * b, zz]]; });
  g.add(loft(rings, mat, { flip: true, caps: true }));
  if (kind === 'pump') g.add(cyl(0.022, heel + 0.01, mat, { rTop: 0.05, seg: 8, at: [0, 0, -0.43 * L] }));
  else g.add(box(hw * 1.7, heel, L * 0.3, kind === 'sneaker' ? M.paint(0xeeeeea, { rough: 0.6 }) : M.paint(0x2a2622, { rough: 0.7 }), { at: [0, heel / 2, -0.34 * L] }));
  if (kind === 'sneaker') g.add(box(hw * 1.9, 0.045, L * 0.97, M.paint(0xeeeeea, { rough: 0.6 }), { at: [0, 0.022, 0.01] }));
  if (boot) { const sh = kind === 'tall' ? R.range(1.15, 1.35) : 0.3; g.add(cyl(0.125, sh, mat, { rTop: kind === 'tall' ? 0.15 : 0.13, seg: 10, at: [0, heel + 0.26, -0.27 * L] })); }
  return g;
}
function shoePair(kind, R) { const g = new THREE.Group(), mat = M.paint(R.pick(SHOE_COL), { rough: kind === 'sneaker' ? 0.7 : 0.42 });
  for (const s of [-1, 1]) g.add(put(shoe(kind, mat, R), s * 0.17, 0, R.range(-0.03, 0.03), R.range(-0.07, 0.07))); return g; }

// ======================================================================================================================
// Bedroom furniture (placed items)
// ======================================================================================================================
/** Fabric sheet draped over a mattress: flat on top, rolling over both sides and the foot. Mattress top spans |x| <= hw, z <= zf at height y. */
function drapeSheet(mat, o) {
  const { hw, zf, y, z0, side, foot, r = 0.12, off = 0.03, rip = 0.02, bump = 0.012, seed = 1 } = o, R = rng(seed), bl = r * PI / 2;
  const us = [...span(-hw - bl - side, -hw - bl, 3), ...span(-hw - bl, -hw, 4), ...span(-hw, hw, 16), ...span(hw, hw + bl, 4), ...span(hw + bl, hw + bl + side, 3), hw + bl + side];
  const vs = [...span(z0, zf, 16), ...span(zf, zf + bl, 4), ...span(zf + bl, zf + bl + foot, 3), zf + bl + foot];
  const bend = d => d <= 0 ? [0, 0] : d < bl ? [r * Math.sin(d / r), r * (1 - Math.cos(d / r))] : [r, r + d - bl];
  const pos = [], idx = [], p1 = R() * 6.28, p2 = R() * 6.28, p3 = R() * 6.28, p4 = R() * 6.28, maxDrop = Math.max(side, foot) * 1.2 + r;
  for (const v of vs) for (const u of us) {
    const au = Math.abs(u), su = Math.sign(u) || 1, [hx, dx] = bend(au - hw), [hz, dz] = bend(v - zf), tx = Math.min(1, dx / r), tz = Math.min(1, dz / r);
    const hangX = Math.max(0, au - hw - bl) / Math.max(side, 1e-3), hangZ = Math.max(0, v - zf - bl) / Math.max(foot, 1e-3);
    let x = su * (Math.min(au, hw) + hx + off * tx), z = Math.min(v, zf) + hz + off * tz, yy = y + off * (1 - Math.max(tx, tz)) - Math.min(dx + dz, maxDrop);
    x += su * rip * Math.min(1, hangX * 2.5) * Math.sin(v * 2.4 + p1) - su * off * 0.8 * Math.pow(hangX, 6);
    z += rip * Math.min(1, hangZ * 2.5) * Math.sin(u * 2.7 + p2) - off * 0.8 * Math.pow(hangZ, 6);
    yy += bump * (1 - Math.max(tx, tz)) * Math.sin(u * 1.9 + p3) * Math.sin(v * 1.6 + p4) + 0.02 * Math.max(hangX, hangZ) * Math.sin(u * 3.1 + v * 2.2 + p1);
    if (v === z0) yy -= off * 0.7;                                     // head-side edge tucks down
    pos.push(x, yy, z);
  }
  const nu = us.length; for (let j = 0; j < vs.length - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = j * nu + i, b = a + 1, c = a + nu, d = c + 1; idx.push(a, c, b, b, c, d); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  return mesh(geo, mat);
}
/** Pillow leaning back against the headboard: centre at (x, y, z), lean = degrees from horizontal of its face. */
function pillow(w, d, t, mat, x, y, z, lean, o = {}) {
  const p = cushion(w, t, d, mat, Object.assign({ r: t * 0.46, puff: t * 0.22, puffSides: 0.02, dens: 5, center: true }, o));
  p.rotation.set(lean * PI / 180, 0, o.roll || 0); p.position.set(x, y, z); return p;
}
function kingBed(w, d, H) {
  const g = new THREE.Group(), fab = M.tint('fabricTaupe', 0xa39686), hwB = w / 2, zB = -d / 2;
  // tall channel-tufted headboard with shallow wings
  g.add(box(w - 0.3, H - 0.3, 0.16, fab, { at: [0, 0.25 + (H - 0.3) / 2, zB + 0.08], r: 0.03, seg: 1 }));
  const nCh = 9, cw = (w - 0.5) / nCh, chH = H - 1.55;
  for (let i = 0; i < nCh; i++) { const c = cushion(cw - 0.012, 0.2, chH, fab, { r: 0.075, puff: 0.035, dens: 4 }); c.rotation.x = PI / 2; c.position.set(-(w - 0.5) / 2 + (i + 0.5) * cw, 1.5 + chH / 2, zB + 0.14); g.add(c); }
  g.add(cushion(w - 0.5, 0.2, 1.3, fab, { r: 0.07, puff: 0, dens: 3, rot: [PI / 2, 0, 0], at: [0, 0.9, zB + 0.14] }));
  for (const s of [-1, 1]) g.add(box(0.24, H - 0.25, 0.62, fab, { at: [s * (hwB - 0.12), 0.25 + (H - 0.25) / 2, zB + 0.31], r: 0.07 }));
  // low upholstered platform on recessed block feet
  const z0 = zB + 0.3, z1 = d / 2 - 0.13, pw = w - 0.2;
  g.add(box(pw, 0.95, z1 - z0, fab, { at: [0, 0.25 + 0.475, (z0 + z1) / 2], r: 0.07 }));
  for (const sx of [-1, 1]) for (const z of [z0 + 0.4, (z0 + z1) / 2, z1 - 0.4]) g.add(box(0.32, 0.26, 0.32, M('blackWood'), { at: [sx * (pw / 2 - 0.4), 0.13, z], r: 0.02, seg: 1 }));
  // mattress + layered bedding
  const hw = 3.165, mz0 = zB + 0.36, mz1 = d / 2 - 0.31, top = 2.0;
  g.add(cushion(hw * 2, 0.95, mz1 - mz0, M('bedding'), { r: 0.14, puff: 0.02, dens: 4, at: [0, top - 0.97, (mz0 + mz1) / 2] }));
  g.add(drapeSheet(M('beddingTaupe'), { hw, zf: mz1, y: top, z0: mz0 + 0.5, side: 0.5, foot: 0.55, off: 0.035, rip: 0.016, seed: 5 }));
  g.add(drapeSheet(M('bedding'), { hw, zf: mz1, y: top + 0.035, z0: mz0 + 3.05, side: 0.26, foot: 0.3, off: 0.085, rip: 0.03, bump: 0.03, seed: 9, r: 0.14 }));
  // the duvet's turned-back top: a doubled band across the bed with a soft rolled edge
  const band = drapeSheet(M('bedding'), { hw, zf: mz0 + 3.3, y: top + 0.12, z0: mz0 + 2.1, side: 0.22, foot: 0, off: 0.1, rip: 0.02, bump: 0.025, seed: 13, r: 0.14 }); g.add(band);
  g.add(cushion(hw * 2 + 0.3, 0.17, 0.34, M('bedding'), { r: 0.08, puff: 0.02, dens: 4, at: [0, top + 0.09, mz0 + 2.12] }));
  // pillows: two sleeping pillows, two shams, one accent lumbar
  const sham = M.tint('bedding', 0x6f6558), accent = M('fabricBeige');
  for (const s of [-1, 1]) {
    g.add(pillow(3.0, 1.65, 0.5, M('bedding'), s * 1.56, top + 0.84, mz0 + 0.42, 74, { roll: s * 0.02 }));
    g.add(pillow(2.75, 1.5, 0.46, sham, s * 1.47, top + 0.74, mz0 + 0.98, 66, { roll: -s * 0.03, welt: false }));
  }
  g.add(pillow(2.5, 0.95, 0.4, accent, 0, top + 0.5, mz0 + 1.48, 60));
  return g;
}

function tableLamp() {
  const g = new THREE.Group(), cer = M.paint(0xe4dfd3, { rough: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  g.add(lathe([[0.001, 0], [0.2, 0], [0.21, 0.03], [0.17, 0.08], [0.2, 0.3], [0.21, 0.5], [0.16, 0.74], [0.07, 0.86], [0.05, 0.9], [0.001, 0.9]], cer, { seg: 24 }));
  g.add(cyl(0.022, 0.42, M('brass'), { at: [0, 0.9, 0], seg: 10 }), cyl(0.05, 0.05, M('brass'), { at: [0, 0.9, 0], seg: 12 }));
  const shade = M.paint(0xf6efe2, { rough: 1, emissive: 0xffe3b5, emissiveIntensity: 0.75, side: THREE.DoubleSide });
  g.add(lathe([[0.4, 1.16], [0.33, 1.82]], shade, { seg: 28, cast: false }), sphere(0.075, M('light'), { at: [0, 1.42, 0], seg: 12, hseg: 8, cast: false }));
  g.add(torus(0.4, 0.008, M('brass'), { axis: 'y', at: [0, 1.16, 0], rseg: 5, seg: 28 }), torus(0.33, 0.008, M('brass'), { axis: 'y', at: [0, 1.82, 0], rseg: 5, seg: 28 }));
  return g;
}
function nightstand(w, d, h) {
  const g = new THREE.Group(), wood = M('walnutDark');
  const c = caseGoods(w - 0.12, d - 0.2, h, [{ cells: [{ type: 'drawer' }, { type: 'drawer' }] }], { mat: wood, style: 'slab', pull: 'bar', pullLen: 0.55, legs: 0.42, legMat: M('blackWood'), top: { t: 0.085, over: 0.045 } });
  c.position.z = -0.07; g.add(c);
  g.add(put(tableLamp(), -0.02, h, -0.12));
  return g;
}
/** Tall five-drawer chest; front faces local +Z, footprint W x D. */
function tallChest(W, D, h) {
  const g = new THREE.Group(), wood = M('walnutDark');
  const c = caseGoods(W - 0.14, D - 0.2, h, [{ cells: [{ h: 0.8, type: 'drawer' }, { h: 0.95, type: 'drawer' }, { type: 'drawer' }, { type: 'drawer' }, { h: 1.1, type: 'drawer' }] }],
    { mat: wood, style: 'slab', pull: 'bar', pullLen: Math.min(0.8, W * 0.3), legs: 0.3, legMat: wood, top: { t: 0.09, over: 0.05 } });
  c.position.z = -0.07; g.add(c);
  g.add(box(W - 0.3, 0.2, 0.06, wood, { at: [0, 0.2, D / 2 - 0.25], grain: 'x' }));      // front apron between the feet
  return g;
}

/** White five-blade ceiling fan with an opal light (listing p27 / p36). Origin on the ceiling. */
function ceilingFan() {
  const g = new THREE.Group(), w = M('plasticWhite');
  g.add(cyl(0.3, 0.14, w, { at: [0, -0.14, 0], rTop: 0.33, seg: 28 }), cyl(0.04, 0.5, w, { at: [0, -0.62, 0], seg: 12 }));
  g.add(lathe([[0.001, -1.12], [0.3, -1.12], [0.42, -1.05], [0.46, -0.92], [0.44, -0.8], [0.3, -0.7], [0.1, -0.64], [0.05, -0.6], [0.001, -0.6]], w, { seg: 32 }));
  g.add(cyl(0.34, 0.07, w, { at: [0, -1.19, 0], seg: 32 }));
  g.add(sphere(0.31, M('light'), { at: [0, -1.19, 0], seg: 28, hseg: 10, scale: [1, 0.42, 1], phiStart: PI / 2, phiLength: PI / 2, cast: false }));
  const out = [[0.4, -0.2], [1.0, -0.26], [2.25, -0.29], [2.36, -0.2], [2.4, 0], [2.36, 0.2], [2.25, 0.29], [1.0, 0.26], [0.4, 0.2]];
  for (let i = 0; i < 5; i++) { const piv = new THREE.Group(); piv.rotation.y = i * 2 * PI / 5 + 0.3; piv.position.y = -0.93;
    const b = extrude(out.map(p => [p[0], -p[1]]), 0.035, w, { lay: true, bevel: 0.008 }); b.rotation.x = 0.2; piv.add(b);
    piv.add(box(0.5, 0.04, 0.16, w, { at: [0.45, 0.0, 0], rot: [0.2, 0, 0] })); g.add(piv); }
  return g;
}

// ======================================================================================================================
// Walk-in closet
// ======================================================================================================================
const CROWN = [[0, 0], [0.3, 0], [0.3, -0.05], [0.27, -0.075], [0.2, -0.115], [0.12, -0.2], [0.07, -0.275], [0.04, -0.305], [0.04, -0.35], [0, -0.35]];
/** Crown moulding run of length L along local +X, projecting toward +Z, top edge at y = 0. */
function crownRun(L, mat) { const m = extrude(CROWN, L, mat || M('trim'), { cast: false }); m.rotation.y = -PI / 2; m.position.x = L; const g = new THREE.Group(); g.add(m); return g; }

function panel(g, x, dp, y0 = 0, y1 = 7.0, z0 = 0) { g.add(bx(x - PT / 2, x + PT / 2, y0, y1, z0, dp, white())); }
function shelf(g, x0, x1, y, dp, z0 = 0) { g.add(bx(x0, x1, y, y + PT, z0, dp, white())); }
/** Double-hang bay: top shelf, hanging cleat, two rods. */
function hangBay(g, x0, x1, dp, R, o = {}) {
  shelf(g, x0, x1, 7.0, dp); g.add(bx(x0, x1, 6.72, 7.0, 0, 0.05, white()));
  const z = Math.min(dp - 0.18, 0.95);
  if (o.single) { hangRow(g, x0 + PT / 2, x1 - PT / 2, o.single, z, R, o.kind || 'long', o.pal || PAL_LIGHT, o); shelf(g, x0, x1, o.single + 0.33, dp); return; }
  hangRow(g, x0 + PT / 2, x1 - PT / 2, 6.62, z, R, o.up || 'tops', o.palUp || PAL_LIGHT, o);
  g.add(bx(x0, x1, 3.42, 3.7, 0, 0.05, white()));
  hangRow(g, x0 + PT / 2, x1 - PT / 2, 3.45, z, R, o.low || 'jackets', o.palLow || PAL_DARK, o);
}
/** Open shelf tower with a back panel; stacks: probability of folded stacks per shelf. */
function shelfTower(g, x0, x1, dp, R, o = {}) {
  const ys = o.ys || [0.33, 1.45, 2.57, 3.69, 4.81, 5.93, 7.0], w = x1 - x0 - PT;
  g.add(bx(x0, x1, 0, 7.0, 0, 0.04, white()), bx(x0, x1, 0, 0.33, dp - 0.2, dp - 0.16, white()));
  ys.forEach((y, i) => { shelf(g, x0, x1, y, dp);
    if (i === ys.length - 1 || R() > (o.fill ?? 0.75)) return;
    const clear = ys[i + 1] - y - PT, n = w > 1.25 ? 2 : 1, sw = Math.min(0.95, w / n - 0.12);
    for (let k = 0; k < n; k++) { if (R() < 0.12) continue; const st = foldedStack(R, sw, dp - 0.28, Math.min(R.int(2, 5), Math.floor((clear - 0.2) / 0.12)), o.pal || PAL_KNIT);
      g.add(put(st, x0 + PT / 2 + (k + 0.5) * w / n, y + PT, 0.1 + (dp - 0.28) / 2)); } });
}
function storageBox(wd, h, d, c) { const g = new THREE.Group(), m = M.paint(c, { rough: 0.8 }); g.add(box(wd, h * 0.72, d, m, { at: [0, h * 0.36, 0] }), box(wd + 0.03, h * 0.3, d + 0.03, m, { at: [0, h * 0.85, 0] })); return g; }

function shoeWall(g, x0, x1, dp, R) {
  const cols = 6, cw = (x1 - x0) / cols, bootTop = 2.1, rows = 7, top = 7.42, rh = (top - bootTop) / rows, W = white();
  g.add(bx(x0, x1, 0, CEIL, 0, 0.04, W), bx(x0, x1, 0, 0.33, dp - 0.2, dp - 0.16, W));
  for (let i = 0; i <= cols; i++) panel(g, x0 + i * cw, dp, 0, top + PT);
  shelf(g, x0, x1, 0.33, dp); for (let j = 0; j <= rows; j++) shelf(g, x0, x1, bootTop + j * rh, dp);
  g.add(bx(x0 - PT / 2, x1 + PT / 2, top + PT, CEIL, dp - 0.06, dp, W));
  g.add(put(crownRun(x1 - x0 + PT, W), x0 - PT / 2, CEIL, dp));
  const kinds = ['flat', 'pump', 'pump', 'flat', 'sneaker', 'boot', 'pump', 'flat'];
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) { if (R() > 0.5) continue;
      const k = j === rows - 1 ? 'flat' : R.pick(kinds); g.add(put(shoePair(k, R), x0 + (i + 0.5) * cw, bootTop + j * rh + PT, dp - 0.52, R.range(-0.12, 0.12))); }
    if (i % 2 === 0 || R() < 0.3) g.add(put(shoePair('tall', R), x0 + (i + 0.5) * cw, 0.33 + PT, dp - 0.55, R.range(-0.1, 0.1)));
  }
}

/** Hollywood-style lighted vanity mirror standing on the counter; faces +Z. */
function lightedMirror(w = 2.0, h = 1.75) {
  const g = new THREE.Group(), fr = M('plasticWhite'), bulb = M.paint(0xffffff, { rough: 0.35, emissive: 0xfff2dc, emissiveIntensity: 1.5 });
  g.add(box(w, h, 0.1, fr, { at: [0, h / 2 + 0.06, 0], r: 0.02, seg: 1 }), box(w + 0.1, 0.06, 0.36, fr, { at: [0, 0.03, 0.05], r: 0.015, seg: 1 }));
  g.add(box(w - 0.5, h - 0.34, 0.012, M('mirror'), { at: [0, h / 2 - 0.06, 0.052], cast: false }));
  const add = (x, y) => { g.add(sphere(0.075, bulb, { at: [x, y, 0.1], seg: 12, hseg: 8, cast: false }), cyl(0.045, 0.03, M('chrome'), { axis: 'z', center: true, seg: 10, at: [x, y, 0.055] })); };
  for (let i = 0; i < 7; i++) add(-w / 2 + 0.13 + i * (w - 0.26) / 6, h - 0.08);
  for (let i = 1; i < 6; i++) for (const s of [-1, 1]) add(s * (w / 2 - 0.13), h - 0.08 - i * (h - 0.3) / 5.4);
  g.rotation.x = -0.06; return g;
}

/** Crystal chandelier: chrome frame, six candle arms, faceted crystal strands and drops. Origin at the ceiling. */
function chandelier() {
  const g = new THREE.Group(), ch = M('chrome'), cr = M.paint(0xf2f6fb, { rough: 0.04, metal: 0.3, flatShading: true, envMapIntensity: 2.4 }), gl = M('glassClear');
  const bead = (x, y, z, r = 0.035) => g.add(sphere(r, cr, { seg: 5, hseg: 3, at: [x, y, z], cast: false }));
  const drop = (x, y, z, s = 1) => { const d = lathe([[0.001, -0.16 * s], [0.035 * s, -0.11 * s], [0.045 * s, -0.06 * s], [0.02 * s, -0.01 * s], [0.001, 0]], cr, { seg: 6, cast: false }); d.position.set(x, y, z); g.add(d); };
  g.add(cyl(0.2, 0.07, ch, { at: [0, -0.07, 0], rTop: 0.24, seg: 20 }), rod([0, -0.07, 0], [0, -1.0, 0], 0.012, ch, { seg: 6 }));
  for (let i = 0; i < 6; i++) g.add(torus(0.04, 0.008, ch, { axis: i % 2 ? 'x' : undefined, at: [0, -0.16 - i * 0.14, 0], rseg: 5, seg: 10, cast: false }));
  g.add(lathe([[0.001, -2.5], [0.05, -2.46], [0.09, -2.36], [0.05, -2.26], [0.03, -2.16], [0.11, -2.06], [0.13, -1.98], [0.06, -1.9], [0.035, -1.7], [0.07, -1.55], [0.1, -1.42], [0.05, -1.3], [0.03, -1.12], [0.16, -1.06], [0.18, -1.02], [0.04, -0.98], [0.001, -0.96]], gl, { seg: 16, noAO: true, cast: false }));
  g.add(rod([0, -0.98, 0], [0, -2.5, 0], 0.014, ch, { seg: 6 }), sphere(0.085, cr, { seg: 8, hseg: 5, at: [0, -2.66, 0] })); drop(0, -2.72, 0, 1.1);
  for (let i = 0; i < 6; i++) { const a = i * PI / 3, c = Math.cos(a), s = Math.sin(a), P = (r, y) => [c * r, y, s * r];
    g.add(tube([P(0.1, -2.02), P(0.36, -2.3), P(0.7, -2.26), P(0.93, -2.02), P(0.95, -1.86)], 0.022, ch, { seg: 16, radial: 6 }));
    g.add(tube([P(0.14, -1.06), P(0.34, -0.98), P(0.5, -1.12), P(0.44, -1.3)], 0.014, ch, { seg: 10, radial: 5 }));
    const bob = lathe([[0.001, 0], [0.05, 0.005], [0.15, 0.05], [0.16, 0.065], [0.05, 0.03], [0.001, 0.03]], gl, { seg: 14, noAO: true, cast: false }); bob.position.set(c * 0.95, -1.86, s * 0.95); g.add(bob);
    g.add(cyl(0.036, 0.3, M.paint(0xf2eee2, { rough: 0.5 }), { at: P(0.95, -1.83), seg: 10 }));
    g.add(lathe([[0.001, 0], [0.034, 0.03], [0.04, 0.08], [0.022, 0.15], [0.001, 0.2]], M('light'), { seg: 8, at: P(0.95, -1.53), cast: false }));
    for (let k = 1; k < 9; k++) { const t = k / 9, r = 0.18 + (0.95 - 0.18) * t, y = -1.04 + (-1.8 + 1.04) * t - 0.34 * Math.sin(t * PI); bead(c * r, y, s * r, 0.03); }
    const a2 = a + PI / 6; for (let k = 1; k < 6; k++) { const t = k / 6, aa = a + (PI / 3) * t, y = -1.9 - 0.22 * Math.sin(t * PI); bead(Math.cos(aa) * 0.95, y, Math.sin(aa) * 0.95, 0.028); }
    drop(c * 0.95, -1.88, s * 0.95); drop(Math.cos(a2) * 0.95, -2.12, Math.sin(a2) * 0.95, 0.9); drop(c * 0.44, -1.3, s * 0.44, 0.8); drop(c * 0.52, -2.3, s * 0.52, 0.8);
  }
  return g;
}

function closetIsland() {
  // granite top 3.0 x 4.5 ft, 3 ft high; drawer banks on both long (east / west) sides, plain panelled ends
  const g = new THREE.Group(), bw = 2.84, bl = 4.34, H = 3.0, topT = 0.12, toe = 0.33, W = white();
  g.add(box(bw - 0.12, H - topT - toe, bl, W, { at: [0, toe + (H - topT - toe) / 2, 0] }), box(bw - 0.5, toe, bl - 0.3, W, { at: [0, toe / 2, 0] }));
  for (const s of [-1, 1]) g.add(put(cabinetFront(bw - 0.02, H - topT - toe - 0.02, { mat: W, style: 'shaker', stile: 0.24 }), 0, toe + (H - topT - toe) / 2, s * bl / 2, s > 0 ? 0 : PI));
  const rows = 3, dh = (H - topT - toe) / rows, dw = bl / 2;
  for (const s of [-1, 1]) for (let c = 0; c < 2; c++) for (let r = 0; r < rows; r++) {
    const f = cabinetFront(dw - 0.03, dh - 0.03, { mat: W, style: 'slab', pull: 'cup', pullLen: 0.42 });
    g.add(put(f, s * (bw / 2 - 0.065), toe + (r + 0.5) * dh, (c - 0.5) * dw * s, s * PI / 2));
  }
  g.add(box(3.0, topT, 4.5, M('granite'), { at: [0, H - topT / 2, 0], r: 0.025 }));
  return g;
}

function closet() {
  const root = new THREE.Group(); root.name = 'primary:closet';
  const X0 = 26.02, X1 = 36.17, Y0 = 0.5, Y1 = 14.2, W = white(), R = rng(3871);
  // ---- west wall: shelf tower, double hang, shoe cubby wall, double hang ---------------------------------------------
  { const g = wallGroup(X0, Y1, PI / 2), L = y => Y1 - y, dp = 1.1; root.add(g);               // local x runs north -> south
    g.add(put(crownRun(Y1 - Y0), 0, CEIL, 0));
    hangBay(g, L(14.2), L(11.0), dp, R, { up: 'tops', low: 'pants', palUp: PAL_LIGHT.slice(3), palLow: PAL_DARK.slice(2) });
    panel(g, L(11.0), dp); shoeWall(g, L(11.0), L(5.6), dp, R);
    hangBay(g, L(5.6), L(3.45), dp, R, { up: 'tops', low: 'jackets', palUp: PAL_LIGHT, palLow: PAL_DARK.slice(3) });
    panel(g, L(3.45), dp); shelfTower(g, L(3.45), L(2.55), dp, R, { fill: 0.8 }); panel(g, L(2.55) - PT / 2, dp);
  }
  // ---- north wall: sweater tower, long double hang, shelf column ------------------------------------------------------
  { const g = wallGroup(X1, Y1, PI), L = x => X1 - x, dp = 1.2; root.add(g);                    // local x runs east -> west
    g.add(put(crownRun(X1 - X0), 0, CEIL, 0));
    panel(g, L(34.92), dp); shelfTower(g, L(34.92), L(33.7), dp, R, { fill: 0.55 }); panel(g, L(33.7), dp);
    hangBay(g, L(33.7), L(28.8), dp, R, { up: 'tops', low: 'jackets', gap: 0.08 });
    panel(g, L(28.8), dp); shelfTower(g, L(28.8), L(27.12), dp, R, { fill: 0.9 }); panel(g, L(27.12), dp);
    for (const [x, c, s] of [[32.6, 0xe9e6df, 1], [31.2, 0x2a2a2e, 0.85], [29.6, 0xd9d2c4, 0.9]]) g.add(put(storageBox(1.2 * s, 0.5 * s, 0.9, c), L(x), 7.0 + PT, 0.6));
  }
  // ---- east wall, north of the arch: basket tower + long-hang bay ----------------------------------------------------
  { const g = wallGroup(X1, Y0, -PI / 2), L = y => y - Y0, dp = 1.25; root.add(g);              // local x runs south -> north
    g.add(put(crownRun(Y1 - Y0), 0, CEIL, 0));
    panel(g, L(10.0) + PT / 2, dp); shelfTower(g, L(10.0), L(11.7), dp, R, { fill: 0.5, pal: PAL_KNIT.slice(0, 4) }); panel(g, L(11.7), dp);
    for (const [y, yy] of [[10.85, 5.93], [10.85, 4.81]]) for (const s of [-1, 1]) {            // woven storage baskets on the upper shelves
      g.add(box(0.68, 0.62, 0.9, M.paint(0x2b2a29, { rough: 0.9 }), { at: [L(y) + s * 0.39, yy + PT + 0.31, 0.62], r: 0.04, seg: 1 })); }
    hangBay(g, L(11.7), L(13.0), dp, R, { single: 5.5, kind: 'long', pal: [0xeeebe4, 0xe3ddd0, 0xd8c9b8, 0x8d9096], step: 0.22 });
    // full-length mirror south of the arch
    const my = L(3.4); g.add(box(1.3, 4.9, 0.04, M('mirror'), { at: [my, 3.55, 0.05], cast: false }));
    for (const s of [-1, 1]) g.add(box(0.07, 5.04, 0.09, blk(), { at: [my + s * 0.685, 3.55, 0.045] }), box(1.44, 0.07, 0.09, blk(), { at: [my, 3.55 + s * 2.485, 0.045] }));
  }
  // ---- back wall: tall cabinet, dressing vanity under the window, cabinet tower, garment-bag rod ---------------------
  { const g = wallGroup(X0, Y0, 0), L = x => x - X0, dp = 2.05; root.add(g);
    g.add(put(crownRun(L(33.1) - L(28.3)), L(28.3), CEIL, 0), put(crownRun(X1 - 34.8), L(34.8), CEIL, 0));
    const tall = (x0, x1, split, topY) => { const w = x1 - x0;
      g.add(bx(x0, x1, 0.33, CEIL, 0, dp - 0.065, W), bx(x0 + 0.02, x1 - 0.02, 0, 0.33, 0, dp - 0.22, W));
      g.add(put(cabinetFront(w - 0.03, split - 0.33 - 0.03, { mat: W, style: 'shaker', pull: 'barV', pullAt: [w / 2 - 0.14, (split - 0.33) / 2 - 0.42], pullLen: 0.5 }), (x0 + x1) / 2, (0.33 + split) / 2, dp - 0.065));
      g.add(put(cabinetFront(w - 0.03, topY - split - 0.03, { mat: W, style: 'shaker', pull: 'barV', pullAt: [w / 2 - 0.14, -(topY - split) / 2 + 0.75], pullLen: 0.5 }), (x0 + x1) / 2, (split + topY) / 2, dp - 0.065));
      g.add(bx(x0 - 0.03, x1 + 0.03, topY, CEIL, dp - 0.065, dp + 0.03, W), put(crownRun(w + 0.06, W), x0 - 0.03, CEIL, dp + 0.03)); };
    const H = 2.73, topT = 0.12;
    g.add(bx(0, L(27.12), 0, CEIL, 0, dp - 0.065, W)); tall(L(27.12), L(28.3), H, 7.3);
    { const cr = crownRun(dp + 0.06, W); cr.rotation.y = -PI / 2; cr.position.set(L(28.3) + 0.03, CEIL, 0); g.add(cr); }
    tall(L(33.1), L(34.8), H, 6.9);
    for (const [xx, sgn] of [[L(33.1) - 0.03, 1], [L(34.8) + 0.03, -1]]) { const cr = crownRun(dp + 0.06, W); cr.rotation.y = sgn * PI / 2; cr.position.set(xx, CEIL, sgn > 0 ? dp + 0.03 : 0); g.add(cr); }
    // vanity: drawer banks either side of the knee space
    const bank = (x0, x1) => { const w = x1 - x0, bh = H - topT - 0.33, c = caseGoods(w, dp, H - topT, [{ cells: [{ type: 'drawer' }, { type: 'drawer' }, { type: 'drawer' }] }], { mat: W, style: 'slab', pull: 'cup', pullLen: 0.42, toe: 0.33, toeMat: W }); g.add(put(c, (x0 + x1) / 2, 0, dp / 2)); return bh; };
    bank(L(28.3), L(29.6)); bank(L(31.7), L(33.1));
    g.add(put(cabinetFront(2.1 - 0.03, 0.45, { mat: W, style: 'slab' }), L(30.65), H - topT - 0.24, dp - 0.3), bx(L(29.6), L(31.7), H - topT - 0.47, H - topT, 0.05, dp - 0.3, W), bx(L(29.6), L(31.7), 0, H, 0, 0.05, W));
    g.add(box(L(33.1) - L(28.3), topT, dp + 0.09, M('granite'), { at: [(L(28.3) + L(33.1)) / 2, H - topT / 2, (dp + 0.09) / 2], r: 0.02 }));
    g.add(put(lightedMirror(), L(30.65), H, 0.5));
    hangRow(g, L(34.8) + 0.03, X1 - X0, 5.9, 1.0, R, 'bags', [0xdfe3e8, 0xe8e9ea, 0x25262b, 0xd5dae0], { step: 0.27, fill: 1, gap: 0 });
  }
  // ---- island + chandelier ----------------------------------------------------------------------------------------------
  root.add(put(closetIsland(), 31.5, 0, 7.75), put(chandelier(), 31.5, CEIL, 7.6));
  return root;
}

// ======================================================================================================================
// Primary bath
// ======================================================================================================================
/** Traditional widespread faucet in oil-rubbed bronze: arched spout + two lever handles. Spout reaches toward +Z. s = scale. */
function faucet(s = 1, o = {}) {
  const g = new THREE.Group(), m = orb(), bell = [[0.001, 0], [0.085, 0], [0.09, 0.02], [0.06, 0.05], [0.045, 0.1], [0.05, 0.13], [0.03, 0.15], [0.001, 0.15]];
  g.add(lathe(bell, m, { seg: 14 }), cyl(0.038, 0.3, m, { at: [0, 0.12, 0], seg: 12, rTop: 0.032 }), sphere(0.03, m, { at: [0, 0.6, 0.06], seg: 10, hseg: 6 }));
  g.add(tube([[0, 0.38, 0], [0, 0.52, 0.02], [0, 0.57, 0.14], [0, 0.52, 0.3], [0, 0.4, 0.4], [0, 0.36, 0.41]], 0.034, m, { seg: 18, radial: 8 }));
  const sp = o.spread ?? 0.33;
  for (const sx of [-1, 1]) { g.add(put(lathe(bell, m, { seg: 12 }), sx * sp, 0, 0));
    g.add(rod([sx * sp, 0.15, 0], [sx * (sp + 0.17), 0.2, 0.03], 0.016, m, { seg: 8 }), sphere(0.024, m, { at: [sx * (sp + 0.18), 0.2, 0.03], seg: 8, hseg: 6 }), sphere(0.03, m, { at: [sx * sp, 0.16, 0], seg: 8, hseg: 6 })); }
  g.scale.setScalar(s); return g;
}
/** Hand shower resting in a deck cradle (roman tub set). */
function handShower(s = 1) {
  const g = new THREE.Group(), m = orb();
  g.add(lathe([[0.001, 0], [0.085, 0], [0.09, 0.02], [0.06, 0.05], [0.045, 0.1], [0.05, 0.14], [0.001, 0.14]], m, { seg: 12 }));
  g.add(tube([[0, 0.12, 0], [0, 0.26, 0.03], [0, 0.34, 0.16], [0, 0.33, 0.3]], 0.026, m, { seg: 12, radial: 8 }), cyl(0.05, 0.06, m, { axis: 'z', center: true, at: [0, 0.325, 0.33], seg: 12, rTop: 0.04 }));
  g.scale.setScalar(s); return g;
}

function bathVanity() {
  const y0 = 22.92, y1 = 29.69, L = y1 - y0, dp = 1.8, H = 2.9, topT = 0.11, E = esp();
  const g = wallGroup(53.49, (y0 + y1) / 2, -PI / 2); g.name = 'primary:vanity';                   // local +X = plan +y, +Z = out from the east wall
  const dr = { h: 0.6 }, top = { h: 0.56, pull: null };
  const cab = caseGoods(L - 0.12, dp, H - topT, [
    { w: 1.75, cells: [top, { h: 1.8, type: 'door', hinge: 'left', pull: 'barV' }] },
    { w: 1.5, cells: [top, dr, dr, dr] }, { w: 1.5, cells: [top, dr, dr, dr] },
    { w: 1.9, cells: [top, { h: 1.8, type: 'door', hinge: 'right', pull: 'barV' }] }],
    { mat: E, style: 'shaker', pull: 'cup', pullLen: 0.36, pullMat: blk(), toe: 0.33, toeMat: M.tint('espresso', 0x33261f) });
  g.add(put(cab, 0, 0, dp / 2));
  // the stock carcass is a solid block: swap it for one with wells under the two basins
  { const old = cab.children[0], cw = (L - 0.12) / 2, yb = H - topT - 0.6, zc = dp - 0.07, sxs = [25.4 - (y0 + y1) / 2, 27.9 - (y0 + y1) / 2]; cab.remove(old); old.geometry.dispose();
    g.add(bx(-cw, cw, 0.33, yb, 0, zc, E), bx(-cw, cw, yb, H - topT, 0, 0.5, E), bx(-cw, cw, yb, H - topT, 1.54, zc, E));
    const xs = [-cw, sxs[0] - 0.76, sxs[0] + 0.76, sxs[1] - 0.76, sxs[1] + 0.76, cw];
    for (let i = 0; i < 6; i += 2) g.add(bx(xs[i], xs[i + 1], yb, H - topT, 0.5, 1.54, E)); }
  for (const s of [-1, 1]) g.add(bx(s * L / 2, s * (L / 2 - 0.07), 0, H - topT, 0, dp - 0.01, E));
  g.add(box(0.95, 0.2, 0.02, M.paint(0x161514, { rough: 0.6, metal: 0.4 }), { at: [-L / 2 + 0.95, 0.165, dp - 0.14] }));          // toe-kick heat register
  for (let i = 0; i < 5; i++) g.add(box(0.9, 0.012, 0.012, M.paint(0x3a3835, { rough: 0.5, metal: 0.5 }), { at: [-L / 2 + 0.95, 0.1 + i * 0.033, dp - 0.125], cast: false }));
  // granite top with two undermount basins, backsplash and end splashes
  const sx = [25.4 - (y0 + y1) / 2, 27.9 - (y0 + y1) / 2], sz = 1.02, sw = 1.45, sd = 0.98, gr = M('granite');
  const topM = extrude(lay([[-L / 2, 0], [L / 2, 0], [L / 2, dp + 0.1], [-L / 2, dp + 0.1]]), topT, gr, { holes: sx.map(x => lay(rrect(sw, sd, 0.13, 4, x, sz))), lay: true, bevel: 0.012 });
  topM.position.y = H - topT; g.add(topM);
  g.add(bx(-L / 2, L / 2, H, H + 0.33, 0, 0.065, gr, { r: 0.01, seg: 1 }));
  for (const s of [-1, 1]) g.add(bx(s * L / 2, s * (L / 2 - 0.065), H, H + 0.33, 0.065, dp + 0.06, gr, { r: 0.01, seg: 1 }));
  for (const x of sx) {
    const ring = (ins, y) => ringAt(rrect(sw - 2 * ins, sd - 2 * ins, Math.max(0.13 - ins * 0.3, 0.04), 4, x, sz), y);
    g.add(loft([ring(-0.02, H - topT + 0.005), ring(-0.02, H - topT - 0.03), ring(0.03, H - topT - 0.3), ring(0.12, H - topT - 0.5), ring(0.4, H - topT - 0.53), ring(0.47, H - topT - 0.535)], M('porcelain'), { caps: false }));
    g.add(box(sw - 0.9, 0.01, sd - 0.9, M('porcelain'), { at: [x, H - topT - 0.535, sz] }), cyl(0.07, 0.012, orb(), { at: [x, H - topT - 0.535, sz], seg: 14 }));
    g.add(put(faucet(1), x, H, 0.3));
  }
  // bevelled mirrors, sconces, swing-arm magnifying mirror
  const silver = M.paint(0xcfc8ba, { rough: 0.28, metal: 1 }), mw = 1.7, mh = 2.6, my = 3.62 + mh / 2;
  for (const x of sx) { const m = new THREE.Group(), R4 = (w, h, z) => [[-w / 2, -h / 2, z], [w / 2, -h / 2, z], [w / 2, h / 2, z], [-w / 2, h / 2, z]];
    m.add(box(mw, mh, 0.05, silver, { at: [0, 0, 0.025] }), loft([R4(mw - 0.04, mh - 0.04, 0.085), R4(mw - 0.5, mh - 0.5, 0.045)], M('mirror'), { flip: true, crease: 0.1, cast: false }));
    m.add(box(mw - 0.5, mh - 0.5, 0.01, M('mirror'), { at: [0, 0, 0.045], cast: false }));
    for (const [w, h, z] of [[mw, mh, 0.085], [mw - 0.5, mh - 0.5, 0.05]]) for (const s of [-1, 1]) m.add(box(0.035, h, 0.03, silver, { at: [s * (w / 2 - 0.0175), 0, z], cast: false }), box(w, 0.035, 0.03, silver, { at: [0, s * (h / 2 - 0.0175), z], cast: false }));
    g.add(put(m, x, my, 0)); }
  const sb = M.paint(0x6e5c49, { rough: 0.42, metal: 0.75 });
  for (const x of [sx[0] - 1.32, (sx[0] + sx[1]) / 2, sx[1] + 1.22]) { const s = new THREE.Group();
    s.add(box(0.3, 0.5, 0.045, sb, { at: [0, 0, 0.022], r: 0.01, seg: 1 }), rod([0, 0.02, 0.04], [0, 0.02, 0.24], 0.016, sb, { seg: 8 }), rod([0, -0.78, 0.24], [0, 0.3, 0.24], 0.016, sb, { seg: 8 }), sphere(0.03, sb, { at: [0, -0.8, 0.24], seg: 8, hseg: 6 }));
    s.add(cyl(0.09, 0.07, sb, { at: [0, 0.27, 0.24], rTop: 0.12, seg: 14 }), cyl(0.2, 0.52, M('light'), { at: [0, 0.34, 0.24], seg: 24, open: true, cast: false }), cyl(0.2, 0.01, M('light'), { at: [0, 0.6, 0.24], seg: 24, cast: false }));
    g.add(put(s, x, 5.15, 0)); }
  { const x = L / 2 - 0.17, y = 4.4; g.add(box(0.09, 0.3, 0.04, sb, { at: [x, y, 0.02] }), rod([x, y + 0.08, 0.04], [x - 0.3, y + 0.08, 0.42], 0.012, sb, { seg: 6 }), rod([x, y - 0.06, 0.04], [x - 0.3, y - 0.06, 0.42], 0.012, sb, { seg: 6 }), rod([x - 0.3, y - 0.08, 0.42], [x - 0.3, y + 0.14, 0.42], 0.014, sb, { seg: 6 }));
    g.add(torus(0.3, 0.02, sb, { at: [x - 0.3, y + 0.46, 0.44], rseg: 6, seg: 28 }), cyl(0.295, 0.012, M('mirror'), { axis: 'z', center: true, at: [x - 0.3, y + 0.46, 0.445], seg: 28, cast: false })); }
  return g;
}

function toilet() {
  // two-piece elongated toilet; back against the wall at local z = 0, facing +Z
  const g = new THREE.Group(), por = M('porcelain');
  const egg = (hw, lf, lb, zc, n = 28) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * PI, s = Math.sin(a); return [hw * Math.cos(a), zc + (s > 0 ? lf : lb) * s]; });
  const rim = [0.59, 1.14, 0.56, 1.22];
  g.add(loft([ringAt(egg(0.4, 0.78, 0.52, 1.0), 0), ringAt(egg(0.42, 0.8, 0.54, 1.0), 0.07), ringAt(egg(0.38, 0.74, 0.52, 1.02), 0.42), ringAt(egg(0.43, 0.86, 0.52, 1.1), 0.8), ringAt(egg(0.55, 1.07, 0.55, 1.2), 1.1), ringAt(egg(...rim), 1.26), ringAt(egg(...rim), 1.33)], por, { caps: true }));
  g.add(box(0.95, 0.3, 0.62, por, { at: [0, 1.17, 0.52], r: 0.07 }));                                                  // tank deck
  g.add(extrude(lay(egg(0.6, 1.16, 0.5, 1.22)), 0.055, M('plasticWhite'), { lay: true, bevel: 0.018, at: [0, 1.33, 0] }));
  g.add(extrude(lay(egg(0.585, 1.14, 0.5, 1.22)), 0.06, M('plasticWhite'), { lay: true, bevel: 0.024, at: [0, 1.385, 0] }));
  for (const s of [-1, 1]) g.add(cyl(0.035, 0.16, M('plasticWhite'), { axis: 'x', center: true, at: [s * 0.24, 1.42, 0.73], seg: 10 }));
  g.add(box(1.5, 1.2, 0.6, por, { at: [0, 1.32 + 0.6, 0.34], r: 0.07 }), box(1.58, 0.12, 0.69, por, { at: [0, 2.56, 0.345], r: 0.035 }));
  g.add(cyl(0.035, 0.03, M('chrome'), { axis: 'z', center: true, at: [-0.5, 2.3, 0.655], seg: 12 }), rod([-0.5, 2.3, 0.675], [-0.28, 2.27, 0.685], 0.014, M('chrome'), { seg: 8 }), sphere(0.02, M('chrome'), { at: [-0.28, 2.27, 0.685], seg: 8, hseg: 6 }));
  for (const s of [-1, 1]) g.add(sphere(0.045, por, { at: [s * 0.33, 0.07, 1.25], seg: 10, hseg: 6 }));
  g.add(cyl(0.05, 0.02, M('chrome'), { axis: 'z', center: true, at: [-0.62, 0.55, 0.01], seg: 12 }), pipe([[-0.62, 0.55, 0.02], [-0.62, 0.55, 0.12], [-0.62, 1.3, 0.2]], 0.014, M('chrome'), { radial: 6 }), box(0.07, 0.07, 0.07, M('chrome'), { at: [-0.62, 0.55, 0.12] }));
  return g;
}

/** Remove the solid tub-end chase from the structure so a real niche can be recessed into it. Returns false if the shell has changed. */
function carveChase(world) {
  const S = world.S && world.S.main; if (!S || !S.children) return false;
  const hit = (cx, cz) => S.children.find(m => m.isMesh && Math.abs(m.position.x - cx) < 0.02 && Math.abs(m.position.z - cz) < 0.02 && Math.abs(m.position.y - 4.5) < 0.02);
  const a = hit(53.045, 31.66), b = hit(52.76, 31.77); if (!a || !b) return false;
  S.remove(a); S.remove(b); return true;
}

function tubAndNiche(world) {
  const g = new THREE.Group(); g.name = 'primary:tub';
  const gr = M('granite'), E = esp(), tile = M('quartzWhite'), XW = 42.77, XE = 52.03, YF = 30.0, YB = 33.27, DT = 1.75;      // deck: west wall to the chase, top at 1.75 ft
  const tx0 = 44.5, tx1 = 50.5, ty0 = 30.38, ty1 = 33.1;                                                                // 6 ft drop-in tub, centred on the window
  // granite deck around the tub cut-out (front edge overhangs the apron)
  g.add(pb(XW, YF - 0.09, tx0 + 0.1, YB, DT - 0.12, DT, gr), pb(tx1 - 0.1, YF - 0.09, XE, YB, DT - 0.12, DT, gr), pb(tx0 + 0.1, YF - 0.09, tx1 - 0.1, ty0 + 0.1, DT - 0.12, DT, gr), pb(tx0 + 0.1, ty1 - 0.1, tx1 - 0.1, YB, DT - 0.12, DT, gr));
  g.add(pb(XW, YF - 0.09, XE, YF - 0.06, DT - 0.115, DT - 0.005, gr, { r: 0.012, seg: 1 }));
  // espresso apron: five framed panels with an applied bead, recessed toe-kick
  const n = 5, pw = (XE - XW) / n, a0 = 0.3, a1 = DT - 0.12;
  g.add(pb(XW, YF + 0.02, XE, YF + 0.07, a0, a1, E), pb(XW, YF + 0.2, XE, YF + 0.26, 0, a0, M.tint('espresso', 0x33261f)));
  g.add(pb(XW, YF - 0.03, XE, YF + 0.02, a1 - 0.2, a1, E, { grain: 'x' }), pb(XW, YF - 0.03, XE, YF + 0.02, a0, a0 + 0.22, E, { grain: 'x' }));
  for (let i = 0; i <= n; i++) { const x = XW + i * pw, w = i === 0 || i === n ? 0.14 : 0.24; g.add(pb(Math.max(XW, x - w / 2), YF - 0.03, Math.min(XE, x + w / 2), YF + 0.02, a0 + 0.22, a1 - 0.2, E, { grain: 'y' })); }
  for (let i = 0; i < n; i++) { const x0 = XW + i * pw + (i === 0 ? 0.14 : 0.12) + 0.05, x1 = XW + (i + 1) * pw - (i === n - 1 ? 0.14 : 0.12) - 0.05, z0 = a0 + 0.27, z1 = a1 - 0.25;
    g.add(pb(x0, YF - 0.005, x1, YF + 0.02, z0, z0 + 0.035, E), pb(x0, YF - 0.005, x1, YF + 0.02, z1 - 0.035, z1, E), pb(x0, YF - 0.005, x0 + 0.035, YF + 0.02, z0, z1, E), pb(x1 - 0.035, YF - 0.005, x1, YF + 0.02, z0, z1, E)); }
  // white tile upstand with a dark pencil liner on the three walls
  const band = (x0, y0, x1, y1) => { g.add(pb(x0, y0, x1, y1, DT, DT + 0.5, tile, { cast: false })); const hz = Math.abs(x1 - x0) > Math.abs(y1 - y0);
    g.add(hz ? pb(x0, y0 - 0.008, x1, y1 + 0.008, DT + 0.5, DT + 0.525, M('blackSatin'), { cast: false }) : pb(x0 - 0.008, y0, x1 + 0.008, y1, DT + 0.5, DT + 0.525, M('blackSatin'), { cast: false })); };
  band(XW, YB - 0.06, XE, YB); band(XW, YF - 0.09, XW + 0.06, YB); band(XE - 0.06, YF - 0.09, XE, YB);
  // tub: flat rim with an oval-cornered basin
  const cx = (tx0 + tx1) / 2, cy = (ty0 + ty1) / 2, TW = tx1 - tx0, TD = ty1 - ty0, RT = DT + 0.115, bw = 5.0, bd = TD - 0.44, bcx = -0.26, tub = new THREE.Group(), ac = M('acrylic'); tub.position.set(cx, 0, cy);
  const bas = (ins, y) => ringAt(rrect(bw - 2 * ins, bd - 2 * ins, Math.max(0.62 - ins * 0.6, 0.12), 6, bcx - ins * 0.25, 0), y);
  tub.add(extrude(lay(rrect(TW, TD, 0.09, 3)), 0.115, ac, { holes: [lay(rrect(bw + 0.02, bd + 0.02, 0.63, 6, bcx, 0))], lay: true, bevel: 0.028, at: [0, DT, 0] }));
  tub.add(loft([bas(-0.03, RT - 0.005), bas(-0.005, RT - 0.035), bas(0.05, RT - 0.4), bas(0.13, RT - 0.95), bas(0.22, RT - 1.3), bas(0.4, RT - 1.42), bas(0.9, RT - 1.45)], ac, { caps: false }));
  tub.add(box(bw - 1.6, 0.02, bd - 1.6, ac, { at: [bcx - 0.22, RT - 1.455, 0] }));
  tub.add(cyl(0.085, 0.03, M.paint(0x6f7f8c, { rough: 0.3, metal: 0.6 }), { axis: 'x', center: true, at: [bcx + bw / 2 - 0.045, RT - 0.42, 0], seg: 16 }), cyl(0.07, 0.01, M('chrome'), { at: [bcx + bw / 2 - 0.9, RT - 1.445, 0], seg: 14 }));
  // roman tub filler on the wide east rim: spout between two lever handles, hand shower toward the room
  tub.add(put(faucet(1.5, { spread: 0.3 }), TW / 2 - 0.36, RT, -0.1, -PI / 2), put(handShower(1.45), TW / 2 - 0.3, RT, -0.98, -PI / 2 - 0.5));
  g.add(tub);
  // display niche in the chase at the east end: mosaic back, three glass shelves, arched head
  const ny0 = 30.38, ny1 = 32.88, nz0 = DT + 0.5, spring = 6.6, crown = 7.25, xb = 53.07, wm = M('wall'), mos = M('mosaic');
  if (carveChase(world)) {
    g.add(pb(XE, 30.05, 53.49, YB, 0, nz0, wm), pb(XE, 30.05, 53.49, ny0, nz0, 9, wm), pb(XE, ny1, 53.49, YB, nz0, 9, wm), pb(xb, ny0, 53.49, ny1, nz0, 9, wm));
    const w = ny1 - ny0, pts = [[-w / 2 - 0.001, 9], [-w / 2 - 0.001, spring]]; for (let i = 0; i <= 20; i++) { const t = -1 + 2 * i / 20; pts.push([t * w / 2, spring + (crown - spring) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(t), 2.4)))]); } pts.push([w / 2 + 0.001, spring], [w / 2 + 0.001, 9]);
    const head = extrude(pts, xb - XE, wm); head.rotation.y = -PI / 2; head.position.set(xb, 0, (ny0 + ny1) / 2); g.add(head);
    g.add(pb(xb - 0.025, ny0, xb, ny1, nz0, crown, mos, { cast: false }), pb(XE - 0.02, ny0 - 0.02, xb, ny1 + 0.02, nz0 - 0.03, nz0 + 0.012, tile));
  } else {                                                                                                              // shell changed: applied shallow niche on the chase face
    g.add(pb(XE - 0.03, ny0, XE, ny1, nz0, crown - 0.3, mos, { cast: false }));
    for (const y of [ny0 - 0.08, ny1]) g.add(pb(XE - 0.07, y, XE, y + 0.08, nz0, crown - 0.3, M('trim'))); g.add(pb(XE - 0.07, ny0 - 0.08, XE, ny1 + 0.08, crown - 0.3, crown - 0.22, M('trim')));
  }
  const edge = M.paint(0x9cc0b4, { rough: 0.1, transparent: true, opacity: 0.6, depthWrite: false });
  for (const z of [3.42, 4.62, 5.82]) g.add(pb(XE - 0.05, ny0, xb, ny1, z, z + 0.035, M('glassClear'), { cast: false, noAO: true }), pb(XE - 0.055, ny0, XE - 0.045, ny1, z, z + 0.035, edge, { cast: false, noAO: true }));
  const tw = M('bedding'); for (const [dy, dz, r] of [[-0.25, 0, 0.19], [0.22, 0, 0.19], [-0.02, 0.33, 0.18]]) { const t = rolledTowel(0.85, r, tw); t.position.set((XE + xb) / 2 + 0.05, 3.455 + r + dz, (ny0 + ny1) / 2 + dy); g.add(t); }
  return g;
}

function shower() {
  const g = new THREE.Group(); g.name = 'primary:shower';
  const tile = M.tint('tileFloor', 0xe9e1d6, { rough: 0.38 }), bm = blk(), fm = M.paint(0x1d1b19, { rough: 0.4, metal: 0.35 }), X0 = 42.77, XG = 45.85, Y0 = 18.68, Y1 = 22.55, fx = 43.02;
  // tiled walls to the ceiling; the west wall is furred out so the niche is a real recess
  g.add(pb(X0, Y0, XG + 0.03, Y0 + 0.07, 0, CEIL, tile), pb(X0, Y1 - 0.07, XG + 0.03, Y1, 0, CEIL, tile));
  const ny0 = 20.1, ny1 = 21.1, nz0 = 3.3, nz1 = 6.3;
  g.add(pb(X0, Y0, fx, Y1, 0, nz0, tile), pb(X0, Y0, fx, Y1, nz1, CEIL, tile), pb(X0, Y0, fx, ny0, nz0, nz1, tile), pb(X0, ny1, fx, Y1, nz0, nz1, tile));
  g.add(pb(X0 + 0.02, ny0, X0 + 0.04, ny1, nz0, nz1, M('mosaic'), { cast: false }));
  for (const z of [nz0, 4.3, 5.3]) g.add(pb(X0 + 0.04, ny0, fx, ny1, z - 0.02, z + 0.02, z === nz0 ? tile : M('blackSatin'), { cast: false }));
  for (const y of [ny0, ny1]) g.add(pb(fx - 0.004, y - 0.012, fx + 0.006, y + 0.012, nz0, nz1, bm, { cast: false })); for (const z of [nz0, nz1]) g.add(pb(fx - 0.004, ny0, fx + 0.006, ny1, z - 0.012, z + 0.012, bm, { cast: false }));
  // tiled bench across the back, black edge trim
  g.add(pb(fx, Y0 + 0.07, 43.62, Y1 - 0.07, 0, 1.44, tile), pb(fx, Y0 + 0.07, 43.66, Y1 - 0.07, 1.44, 1.5, tile), pb(43.655, Y0 + 0.07, 43.67, Y1 - 0.07, 1.47, 1.502, bm, { cast: false }));
  // white shower base with a low curb
  const ac = M('acrylic'); g.add(pb(43.62, Y0 + 0.07, XG + 0.12, Y1 - 0.07, 0, 0.11, ac), pb(XG - 0.12, Y0 + 0.07, XG + 0.12, Y1 - 0.07, 0, 0.3, ac, { r: 0.04, seg: 1 }));
  g.add(cyl(0.11, 0.012, M('chrome'), { at: [44.7, 0.11, (Y0 + Y1) / 2], seg: 16 }));
  // frameless glass: fixed panel, hinged door, fixed panel; black hinges, clamps and pull
  const gz0 = 0.3, gz1 = 7.25, gl = M('glass'), glass = (y0, y1) => g.add(pb(XG - 0.015, y0, XG + 0.015, y1, gz0, gz1, gl, { cast: false, noAO: true }));
  const ya = Y0 + 0.07, yb = ya + 0.78, yc = yb + 2.3, yd = Y1 - 0.07;
  glass(ya + 0.01, yb - 0.008); glass(yb + 0.008, yc - 0.008); glass(yc + 0.008, yd - 0.01);
  for (const z of [1.0, 6.5]) { g.add(pb(XG - 0.045, yb - 0.12, XG + 0.045, yb + 0.12, z - 0.14, z + 0.14, bm));
    g.add(pb(XG - 0.04, ya, XG + 0.04, ya + 0.13, z + 0.2, z + 0.36, bm), pb(XG - 0.04, yd - 0.13, XG + 0.04, yd, z + 0.2, z + 0.36, bm)); }
  g.add(pb(XG - 0.04, yc, XG + 0.04, yd, gz0 - 0.02, gz0 + 0.04, bm), pb(XG - 0.04, ya, XG + 0.04, yb, gz0 - 0.02, gz0 + 0.04, bm));
  for (const s of [-1, 1]) g.add(pipe([[XG + s * 0.015, 3.05, yc - 0.3], [XG + s * 0.2, 3.05, yc - 0.3], [XG + s * 0.2, 3.85, yc - 0.3], [XG + s * 0.015, 3.85, yc - 0.3]], 0.04, bm, { bend: 0.12, radial: 10 }));
  // fittings on the north wall: rain head on an arm, valve trim, hand shower on a bracket with its hose
  const wy = Y1 - 0.07, hx = 44.75;
  g.add(cyl(0.09, 0.03, fm, { axis: 'z', center: true, at: [hx, 6.95, wy - 0.015], seg: 14 }), pipe([[hx, 6.95, wy], [hx, 7.0, wy - 0.75], [hx, 6.9, wy - 0.95]], 0.032, fm, { bend: 0.2, radial: 8 }));
  { const hd = cyl(0.36, 0.045, fm, { seg: 28, center: true }); hd.position.set(hx, 6.84, wy - 0.98); hd.rotation.x = -0.12; g.add(hd); }
  g.add(cyl(0.3, 0.03, fm, { axis: 'z', center: true, at: [hx, 4.0, wy - 0.015], seg: 24 }), cyl(0.09, 0.12, fm, { axis: 'z', center: true, at: [hx, 4.0, wy - 0.09], seg: 14 }), rod([hx, 4.0, wy - 0.14], [hx + 0.2, 3.92, wy - 0.16], 0.022, fm, { seg: 8 }));
  const sx = 43.95; g.add(cyl(0.06, 0.03, fm, { axis: 'z', center: true, at: [sx, 5.3, wy - 0.015], seg: 12 }), rod([sx, 5.3, wy], [sx, 5.3, wy - 0.16], 0.02, fm, { seg: 8 }), rod([sx, 4.75, wy - 0.13], [sx, 5.72, wy - 0.24], 0.036, fm, { seg: 10 }));
  { const hs = cyl(0.11, 0.04, fm, { axis: 'z', center: true, seg: 16 }); hs.position.set(sx, 5.78, wy - 0.29); hs.rotation.x = 0.35; g.add(hs); }
  g.add(cyl(0.06, 0.03, fm, { axis: 'z', center: true, at: [sx, 3.3, wy - 0.015], seg: 12 }), tube([[sx, 4.75, wy - 0.13], [sx - 0.06, 3.6, wy - 0.2], [sx - 0.02, 2.55, wy - 0.16], [sx + 0.05, 2.75, wy - 0.07], [sx, 3.3, wy - 0.03]], 0.02, fm, { seg: 30, radial: 6 }));
  return g;
}

function towelNook() {
  // open linen nook off the vestibule: white shelves across the back with a few folded and rolled towels
  const g = new THREE.Group(), W = white(), R = rng(77), x0 = 52.05, x1 = 53.49, y0 = 18.68, y1 = 22.55, pal = [0xf1eee7, 0xf1eee7, 0xd9d2c4, 0x9aa39a, 0xb9b3a8];
  [1.4, 2.75, 4.1, 5.45, 6.8].forEach((z, i) => {
    g.add(pb(x0, y0, x1, y1, z, z + 0.07, W), pb(x1 - 0.06, y0, x1, y1, z - 0.18, z, W, { cast: false }));
    for (const y of [y0, y1 - 0.05]) g.add(pb(x0 + 0.1, y, x1, y + 0.05, z - 0.18, z, W, { cast: false }));
    if (i === 0 || i === 4) return;
    for (let k = 0; k < 3; k++) { if ((i + k) % 3 === 2 && i !== 2) continue;
      if (i === 3 && k === 1) { for (const [dy, dz] of [[-0.2, 0], [0.2, 0], [0, 0.34]]) { const t = rolledTowel(1.0, 0.2, cloth(pal[0])); t.position.set((x0 + x1) / 2 + 0.05, z + 0.27 + dz, y0 + 0.75 + k * 1.2 + dy); g.add(t); } continue; }
      const st = foldedStack(R, 1.05, 0.95, R.int(3, 5), pal, { h0: 0.13, h1: 0.17, mat: cloth(pal[(i + k) % pal.length]) }); st.rotation.y = -PI / 2; st.position.set(x0 + 0.72, z + 0.07, y0 + 0.72 + k * 1.22); g.add(st); }
  });
  return g;
}

function bath(world) {
  const g = new THREE.Group(); g.name = 'primary:bath';
  g.add(shower(), towelNook(), bathVanity(), tubAndNiche(world));
  g.add(put(toilet(), 44.4, 0, 23.65));
  // paper holder on the wing wall beside the toilet
  { const x = 45.95, y = 25.25, z = 2.2, m = orb(); g.add(cyl(0.08, 0.03, m, { axis: 'x', center: true, at: [x - 0.015, z, y], seg: 12 }), pipe([[x - 0.02, z, y], [x - 0.22, z, y], [x - 0.22, z, y - 0.5]], 0.02, m, { bend: 0.06, radial: 8 }));
    g.add(cyl(0.19, 0.37, M.paint(0xf4f2ec, { rough: 0.95 }), { axis: 'z', center: true, at: [x - 0.22, z, y - 0.27], seg: 20 }), cyl(0.07, 0.375, M.paint(0xb9a68a, { rough: 0.9 }), { axis: 'z', center: true, at: [x - 0.22, z, y - 0.27], seg: 10 })); }
  return g;
}

// ======================================================================================================================
export function build(world) {
  register('kbed', (f, w, d) => kingBed(w, d, f.h));
  register(['pns1', 'pns2'], (f, w, d) => nightstand(w, d, f.h));
  register('pch1', (f, w, d) => { const c = tallChest(d, w, f.h); c.rotation.y = PI / 2; return c; });   // drawers face +x (into the room)
  register('pch2', (f, w, d) => tallChest(w, d, f.h));
  if (world.preview) {                                                                                     // studio previews of the fixed pieces (tools/preview.mjs)
    register('pv_toilet', () => put(toilet(), 0, 0, -1.2)); register('pv_island', () => closetIsland()); register('pv_chandelier', () => put(chandelier(), 0, 8, 0));
    register('pv_fan', () => put(ceilingFan(), 0, 8, 0)); register('pv_faucet', () => faucet(1.5)); register('pv_mirror', () => lightedMirror());
    register('pv_hang', () => { const g = new THREE.Group(), R = rng(5); hangBay(g, -2.4, 2.4, 1.2, R, {}); panel(g, -2.4, 1.2); panel(g, 2.4, 1.2); return g; });
    register('pv_shoes', () => { const g = new THREE.Group(); shoeWall(g, -2.7, 2.7, 1.1, rng(7)); return g; });
    return;
  }
  const g = world.groups.main;
  // bedroom fixtures that convey with the house: wall-mounted 80 in TV opposite the bed, white ceiling fan with light
  { const tv = tvPanel(80); tv.rotation.y = PI; tv.position.set(41.4, 4.9, 18.31 - 0.05); g.add(tv, box(1.6, 1.1, 0.05, M('plasticBlack'), { at: [41.4, 4.9, 18.31 - 0.025], cast: false })); }
  g.add(put(ceilingFan(), 45, CEIL, 9.5));
  g.add(closet(), bath(world));
}

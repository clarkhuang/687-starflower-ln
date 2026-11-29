// Lower level, unfinished storage / utility room with the simple office in its west corner.
//
// 1) Room envelope (fixed, real): thin liners on the ROOM side of the traced walls so the space reads as an unfinished
//    basement: poured-concrete curb with OSB sheathing on the foundation walls, slat-wall panels at the office corner,
//    open 2x4 stud framing with the back of the drywall toward the finished rooms, the electrical service panel, the floor
//    drain, the sheet-metal trunk ducts and the PVC / copper / gas runs under the joists.
// 2) Placed items: the office (glass desk, mesh task chair, cabinet, chest, lamp, curtain, partitions, bookcase), the
//    mechanicals (furnace, water heater, well tank, softener, brine tank, salt) and the storage (wood and steel shelving, low
//    pine shelving, two hanging bicycles).
//
// Builders return LOCAL geometry: origin = centre of the footprint on the floor, X spans w, Z spans d, Y up.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { box, bx, pb, cyl, sphere, torus, lathe, tube, pipe, beam, rod, slab, cushion, drape, mesh, decal, canvasTex, rng, clamp, lerp, IN } from '../kit.js';
import M from '../materials.js';
import { register } from '../place.js';
import { caseGoods, tvPanel, tvSize, books } from '../models/common.js';

const PI = Math.PI;
const CLG = 8.05;    // underside of the floor joists above the lower-level floor
const TOP = 8.79;    // top of the traced walls (underside of the subfloor)
const TEE_H = 0.2;   // centre height of the well-tank tee
const P = (x, y, h) => [x, h, y];                    // plan (x, plan y, height above the floor) -> local of the room group
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function turn(obj, ry) { const g = new THREE.Group(); g.add(obj); g.rotation.y = ry; return g; }

// =====================================================================================================================
// Materials
// =====================================================================================================================
const ONCE = {};
const once = (k, f) => ONCE[k] || (ONCE[k] = f());
/** Oriented-strand-board flakes, 4 ft tile, wrapping. */
function flakeTex(base, cols, edge, seed) {
  const t = canvasTex(1024, 1024, (x, W, H) => {
    const R = rng(seed); x.fillStyle = base; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 12000; i++) {
      const px = R() * W, py = R() * H, L = 20 + R() * 50, wd = 4 + R() * 11, a = R() * PI, col = R.pick(cols), al = 0.5 + R() * 0.5;
      for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) {
        if (px + ox < -130 || px + ox > W + 130 || py + oy < -130 || py + oy > H + 130) continue;
        x.save(); x.translate(px + ox, py + oy); x.rotate(a); x.globalAlpha = al; x.fillStyle = col; x.fillRect(-L / 2, -wd / 2, L, wd);
        x.globalAlpha = edge; x.strokeStyle = '#5e4424'; x.lineWidth = 1; x.strokeRect(-L / 2, -wd / 2, L, wd); x.restore();
      }
    }
  }, { repeat: true });
  t.repeat.set(1 / 4, 1 / 4); return t;
}
const osb = () => once('osb', () => { const m = new THREE.MeshStandardMaterial({ map: flakeTex('#bd9c68', ['#c9a872', '#bb9860', '#d2b47f', '#b08c56', '#c4a26b', '#d9bd8a', '#a8834d', '#ccab74', '#b99a63', '#dcc391'], 0.16, 77), roughness: 0.9 }); m.name = 'osb'; return m; });
const osbWhite = () => once('osbW', () => { const m = new THREE.MeshStandardMaterial({ map: flakeTex('#e9e7e1', ['#ecebe5', '#e7e5df', '#eae9e3', '#e5e3dc', '#eeede8'], 0.025, 78), roughness: 0.82 }); m.name = 'osbWhite'; return m; });
/** Planed SPF lumber: pale, straight grain running along V; 9 in across x 6 ft along per tile. */
const STUD = () => once('spf', () => {
  const t = canvasTex(256, 1024, (x, W, H) => {
    const R = rng(4127); x.fillStyle = '#e4d0a6'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 150; i++) { const px = R() * W, wd = 1 + R() * 5; x.globalAlpha = 0.1 + R() * 0.22; x.fillStyle = R.pick(['#c9ac78', '#efe0bd', '#d6bc8a', '#f3e7c8', '#bf9f6a']);
      x.beginPath(); x.moveTo(px, 0); for (let y = 0; y <= H; y += 64) x.lineTo(px + Math.sin(y / H * PI * 2 * (1 + (i % 3)) + i) * 3, y); x.lineTo(px + wd, H); x.lineTo(px + wd, 0); x.fill(); }
    for (let i = 0; i < 7; i++) { const kx = R() * W, ky = R() * H, kr = 3 + R() * 6; x.globalAlpha = 0.55; x.fillStyle = '#8f6a3c'; x.beginPath(); x.ellipse(kx, ky, kr, kr * 1.6, 0, 0, PI * 2); x.fill();
      x.globalAlpha = 0.25; x.strokeStyle = '#a98352'; x.lineWidth = 2; x.beginPath(); x.ellipse(kx, ky, kr * 1.9, kr * 3.4, 0, 0, PI * 2); x.stroke(); }
    x.globalAlpha = 1;
  }, { repeat: true });
  t.repeat.set(1 / 0.75, 1 / 6);
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.86 }); m.name = 'spf'; return m;
});
/** Rotary-cut softwood plywood: the same pale stock with a broad wandering figure, 2 ft across x 8 ft along per tile. */
const PLY = () => once('ply', () => {
  const t = canvasTex(512, 1024, (x, W, H) => {
    const R = rng(9113); x.fillStyle = '#dcc79c'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 90; i++) { const px = R() * W, wd = 3 + R() * 16, ph = R() * 6, am = 6 + R() * 22; x.globalAlpha = 0.07 + R() * 0.16; x.fillStyle = R.pick(['#c2a26e', '#ecdcb6', '#cfb482', '#b8975f', '#f0e3c2']);
      x.beginPath(); for (let y = 0; y <= H; y += 32) x.lineTo(px + Math.sin(y / H * PI * 2 + ph) * am, y); for (let y = H; y >= 0; y -= 32) x.lineTo(px + wd + Math.sin(y / H * PI * 2 + ph) * am, y); x.fill(); }
    x.globalAlpha = 1;
  }, { repeat: true });
  t.repeat.set(1 / 2, 1 / 8);
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.84 }); m.name = 'plySheet'; return m;
});
/** Poured foundation wall: light grey, cloudy, pinholed, with faint lift lines; 8 ft tile. (The stock slab concrete reads near-black on a wall in this windowless room.) */
const CONC = () => once('pour', () => {
  const t = canvasTex(1024, 1024, (x, W, H) => {
    const R = rng(5521); x.fillStyle = '#b3b0a8'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 520; i++) { const px = R() * W, py = R() * H, r = 30 + R() * 130, lt = R() < 0.5;
      for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) { if (px + ox < -r || px + ox > W + r || py + oy < -r || py + oy > H + r) continue;
        const gr = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, r); gr.addColorStop(0, lt ? 'rgba(206,203,194,0.10)' : 'rgba(128,125,118,0.10)'); gr.addColorStop(1, 'rgba(160,157,150,0)');
        x.fillStyle = gr; x.fillRect(px + ox - r, py + oy - r, 2 * r, 2 * r); } }
    for (let i = 0; i < 2600; i++) { x.globalAlpha = 0.12 + R() * 0.3; x.fillStyle = R() < 0.75 ? '#7c7a74' : '#d2cfc7'; const r = 0.6 + R() * 1.9; x.beginPath(); x.arc(R() * W, R() * H, r, 0, PI * 2); x.fill(); }
    for (const y of [150, 410, 663, 921]) { x.globalAlpha = 0.1; x.fillStyle = '#8b8982'; x.fillRect(0, y, W, 2); x.globalAlpha = 0.08; x.fillStyle = '#d6d3cb'; x.fillRect(0, y + 2, W, 2); }
    x.globalAlpha = 1;
  }, { repeat: true });
  t.repeat.set(1 / 8, 1 / 8);
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.96 }); m.name = 'pouredWall'; return m;
});
const COPPER = () => M.tint('copper', 0xb37a52, { rough: 0.44 });        // pipe that has been on the wall a while
/** Woven office-chair mesh: dark, slightly see-through. */
const meshFabric = () => once('mesh', () => {
  const t = canvasTex(128, 128, (x, W, H) => { x.clearRect(0, 0, W, H); x.fillStyle = 'rgba(255,255,255,0.3)'; x.fillRect(0, 0, W, H); x.fillStyle = '#fff'; for (let i = 0; i < 32; i++) { x.fillRect(i * 4, 0, 2, H); x.fillRect(0, i * 4, W, 2); } }, { repeat: true });
  t.repeat.set(4, 4);
  const m = new THREE.MeshStandardMaterial({ color: 0x17181a, map: t, roughness: 0.85, transparent: true, opacity: 0.9, side: THREE.DoubleSide }); m.name = 'chairMesh'; return m;
});
const CREAM = () => M.paint(0xe9e4da, { rough: 0.5 });
const PVC = () => M.paint(0xf1f0ea, { rough: 0.36 });
const GALV = () => M.paint(0xb3b7ba, { rough: 0.4, metal: 0.85 });
const IRON = () => M.paint(0x1d1d1f, { rough: 0.62, metal: 0.45 });
const PAPER = () => M.paint(0xb4ac9d, { rough: 0.95 });                 // back of the drywall (grey paper face)
const WHITEWOOD = () => M.paint(0xeceae4, { rough: 0.8 });
const SLAT = () => M.paint(0xf0efea, { rough: 0.5 });
const GROOVE = () => M.paint(0x8f8f8a, { rough: 0.8 });
const CARD = () => M.paint(0xa98d6c, { rough: 0.92 });
const TAPE = () => M.paint(0xdccba6, { rough: 0.25 });

// =====================================================================================================================
// Small shared parts
// =====================================================================================================================
/** Straight pipe runs through points with a fitting at every corner (o.hub: socket hubs, as on PVC / threaded elbows). */
function run(pts, r, mat, o = {}) {
  const g = new THREE.Group(), seg = o.seg || 10, V = pts.map(p => new THREE.Vector3(p[0], p[1], p[2]));
  for (let i = 0; i < V.length - 1; i++) g.add(rod(pts[i], pts[i + 1], r, mat, { seg }));
  for (let i = 1; i < V.length - 1; i++) {
    g.add(sphere(r * (o.hub ? 1.22 : 1.02), mat, { at: pts[i], seg, hseg: 6 }));
    if (o.hub) for (const q of [V[i - 1], V[i + 1]]) {
      const dir = q.clone().sub(V[i]), len = dir.length(); dir.normalize();
      const a = V[i].clone().addScaledVector(dir, Math.min(r * 0.8, len / 2)), b = V[i].clone().addScaledVector(dir, Math.min(r * 2.6, len / 2));
      g.add(rod(a.toArray(), b.toArray(), r * 1.22, mat, { seg }));
    }
  }
  return g;
}
/** Lathe profile of a tank with domed ends. */
function capsule(r, y0, y1, dome, n = 7) {
  const p = [[0.001, y0]];
  for (let i = 1; i <= n; i++) { const a = i / n * PI / 2; p.push([r * Math.sin(a), y0 + dome * (1 - Math.cos(a))]); }
  for (let i = n; i >= 1; i--) { const a = i / n * PI / 2; p.push([r * Math.sin(a), y1 - dome * (1 - Math.cos(a))]); }
  p.push([0.001, y1]); return p;
}
/** Put a +Z-facing part on the surface of a vertical cylinder of radius R at angle phi (0 = +Z, toward +X) and height y. */
const onCyl = (obj, R, phi, y) => { obj.position.set(Math.sin(phi) * R, y, Math.cos(phi) * R); obj.rotation.y = phi; return obj; };
/** Rounded box that narrows toward the bottom (storage totes); sits on y = 0. */
function taperBox(w, h, d, taper, mat, o = {}) {
  const r = Math.min(o.r ?? 0.04, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3), g = new RoundedBoxGeometry(w, h, d, 2, r), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 1 - taper * (0.5 - p.getY(i) / h); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  g.translate(0, h / 2, 0); return mesh(g, mat, o);
}
/** Parametric sheet fn(u, v) -> [x, y, z], u and v in 0..1. */
function surface(fn, nu, nv, mat, o = {}) {
  const pos = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(...fn(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return mesh(g, mat, o);
}
/** Square (-1..1) -> rounded square; k = 0 square, 1 circle. */
function rr(u, v, k) { return [lerp(u, u * Math.sqrt(1 - v * v / 2), k), lerp(v, v * Math.sqrt(1 - u * u / 2), k)]; }

const TOTES = [[0x8b9095, 0x4a4e53], [0xd9dee1, 0x2f6fb0], [0x222325, 0xd2b21e], [0xd4d9dc, 0xb23a48], [0x4d6f8c, 0x33485c], [0xdfe2e3, 0xdfe2e3], [0x6b7076, 0x6b7076], [0xcfd6da, 0x3c8d7a]];
/** Lidded plastic storage tote, long axis X. */
function tote(w, h, d, pal) {
  const g = new THREE.Group(), bm = M.paint(pal[0], { rough: 0.42 }), lm = M.paint(pal[1], { rough: 0.45 });
  g.add(taperBox(w - 0.07, h - 0.06, d - 0.07, 0.1, bm, { r: 0.045 }));
  g.add(box(w, 0.075, d, lm, { at: [0, h - 0.0375, 0], r: 0.028 }));
  g.add(box(w * 0.6, 0.02, d * 0.6, lm, { at: [0, h + 0.004, 0] }));
  for (const s of [-1, 1]) g.add(box(0.05, 0.12, d * 0.36, lm, { at: [s * (w / 2 - 0.012), h - 0.1, 0] }));
  return g;
}
/** Plain taped cardboard carton. */
function carton(w, h, d) {
  const g = new THREE.Group(), tp = TAPE();
  g.add(box(w, h, d, CARD(), { at: [0, h / 2, 0] }));
  g.add(box(w + 0.004, 0.004, 0.17, tp, { at: [0, h + 0.001, 0], cast: false }));
  for (const s of [-1, 1]) g.add(box(0.004, 0.2, 0.17, tp, { at: [s * (w / 2 + 0.001), h - 0.1, 0], cast: false }));
  g.add(box(w, 0.006, 0.006, M.paint(0x6d5334, { rough: 1 }), { at: [0, h + 0.004, 0], cast: false }));
  return g;
}
/** Open-top fabric storage bin with a pull tab on the -Z face. */
function fabricBin(w, h, d, mat) {
  const g = new THREE.Group();
  g.add(box(w, h, d, mat, { at: [0, h / 2, 0], r: 0.035 }));
  g.add(box(w - 0.09, 0.006, d - 0.09, M.paint(0x2b2926, { rough: 1 }), { at: [0, h + 0.002, 0], cast: false }));
  g.add(box(0.3, 0.07, 0.014, M('leatherBrown'), { at: [0, h * 0.62, -d / 2 - 0.004], r: 0.006, cast: false }));
  return g;
}

// =====================================================================================================================
// Room envelope
// =====================================================================================================================
/** Group whose local X runs along a wall face from (x0,y0) to (x1,y1) in plan, local Z points into the room (to the left of that direction, plan y up), Y up from the floor. */
function face(x0, y0, x1, y1, fn) {
  const L = Math.hypot(x1 - x0, y1 - y0), g = new THREE.Group(); g.position.set(x0, 0, y0); g.rotation.y = -Math.atan2(y1 - y0, x1 - x0); fn(g, L); return g;
}
/** Open stud framing against the back of the neighbouring room's drywall: plates, 2x4 studs at 16 in centres, a few device boxes. */
function studs(g, L, o = {}) {
  const dp = o.depth ?? 0.12, t = 1.5 * IN, top = o.top ?? CLG, y0 = o.y0 ?? 0, fm = o.white ? WHITEWOOD() : STUD(), z0 = 0.012;
  g.add(bx(0, L, y0, TOP, 0, z0, PAPER(), { cast: false }));
  if (y0 < 0.01) g.add(bx(0, L, 0, t, z0, dp, fm, { grain: 'x', cast: false }));
  g.add(bx(0, L, top - 2 * t, top, z0, dp, fm, { grain: 'x', cast: false }));
  if (top < TOP - 0.1) g.add(bx(0, L, top, TOP, z0, 0.05, STUD(), { grain: 'x', cast: false }));
  const xs = []; for (let x = 0; x < L - t - 0.25; x += 16 * IN) xs.push(x); xs.push(L - t);
  for (const x of xs) g.add(bx(x, x + t, y0 < 0.01 ? t : y0, top - 2 * t, z0, dp, fm, { grain: 'y', cast: false }));
  for (const i of o.boxes || []) { const x = xs[Math.min(i, xs.length - 2)] + t;                 // device boxes of the finished side, with their cables
    g.add(bx(x, x + 0.19, 1.05, 1.37, z0, 0.1, M.paint(0x2c62b5, { rough: 0.5 }), { cast: false }));
    g.add(rod([x + 0.05, 1.37, 0.06], [x + 0.05, top - 2 * t, 0.06], 0.013, M.paint(0xe8e6de, { rough: 0.5 }), { seg: 6, cast: false })); }
}
/** 4 ft sheets with hairline joints. */
function sheets(g, x0, x1, y0, y1, z0, z1, mat) {
  let k = 0; for (let x = x0; x < x1 - 1e-3; x += 4, k++) g.add(bx(x + 0.006, Math.min(x + 4, x1) - 0.006, y0, y1, z0, z1, mat, { cast: false, ox: k * 1.37, oy: k * 0.61 }));
}
/** Slat-wall panel: 3 in slats with dark T-slots. */
function slatwall(g, x0, x1, y0, y1, z0) {
  g.add(bx(x0, x1, y0, y1, z0, z0 + 0.018, GROOVE(), { cast: false }));
  for (let y = y0; y < y1 - 0.05; y += 0.25) g.add(bx(x0, x1, y + 0.02, Math.min(y + 0.23, y1), z0 + 0.018, z0 + 0.042, SLAT(), { cast: false }));
  for (const x of [x0, x1]) g.add(bx(x - 0.012, x + 0.012, y0, y1, z0, z0 + 0.046, M.paint(0xc9cbcc, { rough: 0.4, metal: 0.6 }), { cast: false }));
}
/** Foundation wall: poured concrete curb, cap plate, sheathing above, sill / rim band at the joists. spans: [[x0, x1, material], ...] */
const CURB = 2.4;
function foundation(g, L, spans) {
  const fr = STUD();
  g.add(bx(0, L, 0, TOP, 0, 0.03, CONC(), { cast: false }));
  g.add(bx(0, L, CURB, CURB + 0.125, 0.03, 0.13, fr, { grain: 'x', cast: false }));
  g.add(bx(0, L, CLG, TOP, 0.03, 0.08, fr, { grain: 'x', cast: false }));
  for (const [a, b, mat] of spans) sheets(g, a, b, CURB + 0.125, CLG, 0.03, 0.075, mat);
}

/** Load centre with its backer board, conduits and branch cables. Local frame of a wall face (Z out of the wall), centred on x = 0. */
function elecPanel() {
  const g = new THREE.Group(), gm = M.paint(0x8a9095, { rough: 0.5, metal: 0.35 }), gd = M.paint(0x959ba0, { rough: 0.45, metal: 0.35 }), z0 = 0.075, emt = GALV();
  g.add(bx(-1.0, 1.0, 3.0, 6.9, z0, z0 + 0.06, PLY(), { cast: false }));
  g.add(bx(-0.6, 0.6, 3.6, 6.2, z0 + 0.06, z0 + 0.37, gm, { r: 0.012 }));
  g.add(bx(-0.54, 0.54, 3.67, 6.13, z0 + 0.37, z0 + 0.386, gd, { r: 0.006, cast: false }));
  g.add(bx(0.4, 0.47, 4.7, 5.1, z0 + 0.386, z0 + 0.396, M('blackMetal'), { cast: false }));                      // latch
  for (const y of [4.0, 5.8]) g.add(bx(-0.56, -0.53, y - 0.12, y + 0.12, z0 + 0.384, z0 + 0.4, gm, { cast: false }));   // hinges
  for (const x of [0.1, 0.4]) { g.add(rod([x, 6.2, z0 + 0.2], [x, CLG + 0.6, z0 + 0.2], 0.04, emt, { seg: 10 })); g.add(rod([x, 6.2, z0 + 0.2], [x, 6.3, z0 + 0.2], 0.055, emt, { seg: 10 })); }
  g.add(run([[-0.3, 3.6, z0 + 0.2], [-0.3, 1.5, z0 + 0.2], [-0.3, 1.5, 0.03]], 0.085, emt, { seg: 12 }));        // service feed
  g.add(rod([-0.3, 3.6, z0 + 0.2], [-0.3, 3.48, z0 + 0.2], 0.105, emt, { seg: 12 }));
  const cols = [0xe9e7df, 0xe3c53a, 0xe9e7df, 0xd9772a, 0xe9e7df, 0xe3c53a, 0xe9e7df];
  cols.forEach((c, i) => g.add(run([[-0.5 + i * 0.07, 6.2, z0 + 0.18], [-0.5 + i * 0.07, 6.6 + i * 0.05, z0 + 0.1], [-0.22 + i * 0.03, 7.6, z0 + 0.1], [-0.22 + i * 0.03, CLG + 0.5, z0 + 0.1]], 0.014, M.paint(c, { rough: 0.5 }), { seg: 6 })));
  g.add(bx(-0.95, -0.7, 4.9, 5.4, z0 + 0.06, z0 + 0.2, gm, { r: 0.008 }));                                        // small junction box
  g.add(rod([-0.7, 5.15, z0 + 0.13], [-0.6, 5.15, z0 + 0.13], 0.035, emt, { seg: 8 }));
  return g;
}
/** Wall-mounted fire extinguisher (blank band, no print). Local frame of a wall face, centred on x = 0, bottom at y = 0. */
function extinguisher() {
  const g = new THREE.Group(), red = M.paint(0xb3201b, { rough: 0.32, clearcoat: 0.4 }), z = 0.24, bm = M('blackMetal');
  g.add(lathe([[0.001, 0], [0.15, 0], [0.16, 0.03], [0.16, 1.0], [0.13, 1.1], [0.07, 1.17], [0.05, 1.2], [0.05, 1.26], [0.001, 1.26]], red, { seg: 22, at: [0, 0, z] }));
  g.add(cyl(0.162, 0.3, M.paint(0xefeee8, { rough: 0.6 }), { at: [0, 0.45, z], seg: 22, open: true, cast: false }));
  g.add(box(0.1, 0.1, 0.12, M('steel'), { at: [0, 1.3, z] }), box(0.05, 0.03, 0.34, bm, { at: [0, 1.4, z + 0.12], rot: [0.25, 0, 0] }), box(0.05, 0.03, 0.3, bm, { at: [0, 1.31, z + 0.14] }));
  g.add(cyl(0.035, 0.02, M.paint(0xe9e9e4, { rough: 0.4 }), { axis: 'z', center: true, at: [0, 1.3, z + 0.07], seg: 12, cast: false }));
  g.add(tube([[0.06, 1.3, z], [0.2, 1.22, z], [0.22, 0.9, z], [0.2, 0.55, z]], 0.028, M('rubberBlack'), { seg: 16, radial: 8 }));
  g.add(box(0.2, 0.9, 0.02, bm, { at: [0, 0.75, 0.085] }), box(0.36, 0.06, 0.18, bm, { at: [0, 0.8, 0.17] }));    // bracket + strap
  return g;
}
function floorDrain() {
  const g = new THREE.Group(), ci = M.paint(0x2a2a2c, { rough: 0.7, metal: 0.5 });
  g.add(box(1.3, 0.012, 1.3, CONC(), { at: [0, 0.006, 0], cast: false }));
  g.add(cyl(0.33, 0.02, ci, { seg: 28, cast: false }), cyl(0.27, 0.024, M.paint(0x55565a, { rough: 0.6, metal: 0.6 }), { seg: 28, cast: false }));
  for (let i = -3; i <= 3; i++) { const x = i * 0.07, L = 2 * Math.sqrt(0.24 * 0.24 - x * x); g.add(box(0.03, 0.004, L, M.paint(0x0c0c0d, { rough: 1 }), { at: [x, 0.025, 0], cast: false })); }
  return g;
}

/** Rectangular sheet-metal duct in plan coordinates with drive-cleat seams along its length. */
function duct(x0, y0, x1, y1, h0, h1) {
  const g = new THREE.Group(), gv = GALV(), e = 0.012, alongX = (x1 - x0) > (y1 - y0), a0 = alongX ? x0 : y0, a1 = alongX ? x1 : y1;
  g.add(pb(x0, y0, x1, y1, h0, h1, gv));
  for (let a = a0 + 3.2; a < a1 - 0.6; a += 4) g.add(alongX ? pb(a - 0.035, y0 - e, a + 0.035, y1 + e, h0 - e, h1 + e, gv, { cast: false }) : pb(x0 - e, a - 0.035, x1 + e, a + 0.035, h0 - e, h1 + e, gv, { cast: false }));
  for (let a = a0 + 1.6; a < a1 - 0.3; a += 5) for (const s of [0, 1]) {                                              // hanger straps up to the joists
    if (alongX) { const y = s ? y1 + 0.004 : y0 - 0.012; g.add(pb(a - 0.04, y, a + 0.04, y + 0.008, h0, CLG, gv, { cast: false })); }
    else { const x = s ? x1 + 0.004 : x0 - 0.012; g.add(pb(x, a - 0.04, x + 0.008, a + 0.04, h0, CLG, gv, { cast: false })); } }
  return g;
}
/** 6 in round branch duct from the side of the supply trunk up into a joist bay and along it to a floor boot. */
function branch(x, y0, s, yEnd) {
  const g = new THREE.Group(), gv = GALV(), r = 0.25, h = 7.47, hb = 8.4;
  g.add(run([P(x, y0, h), P(x, y0 + s * 0.4, h), P(x, y0 + s * 1.0, hb), P(x, yEnd, hb)], r, gv, { seg: 14 }));
  g.add(rod(P(x, y0 - s * 0.02, h), P(x, y0 + s * 0.1, h), r + 0.03, gv, { seg: 14 }));
  if (Math.abs(yEnd - y0) > 2) g.add(pb(x - 0.42, yEnd - 0.18, x + 0.42, yEnd + 0.18, hb - 0.2, 8.82, gv, { cast: false }));
  return g;
}

function envelope() {
  const U = new THREE.Group();
  // ---- foundation walls: west (shared with the garage stair) and front
  U.add(face(0.89, 31.95, 0.89, 18.25, (g, L) => {
    const xs = 31.95 - 28.9; foundation(g, L, [[0, xs, osb()], [xs, L, osbWhite()]]);
    slatwall(g, 31.95 - 28.85, 31.95 - 21.05, 2.75, 6.5, 0.075);                           // behind the desk, as in the listing photos
  }));
  U.add(face(32.48, 33.66, 4.52, 33.66, (g, L) => { foundation(g, L, [[0, L, osb()]]); const p = elecPanel(); p.position.x = 32.48 - 11.6; g.add(p); }));
  U.add(face(4.52, 31.95, 0.89, 31.95, (g, L) => g.add(bx(0, L, 0, TOP, 0, 0.03, CONC(), { cast: false }))));   // the solid block in the front-west corner
  U.add(face(4.52, 33.66, 4.52, 31.95, (g, L) => g.add(bx(0, L, 0, TOP, 0, 0.03, CONC(), { cast: false }))));
  U.add(face(0.89, 17.93, 0.89, 15.16, (g, L) => g.add(bx(0, L, 7.22, TOP, 0, 0.045, osbWhite(), { cast: false }))));    // above the landing door
  // ---- partitions toward the finished rooms: open studs, back of the drywall
  const S = (x0, y0, x1, y1, o) => U.add(face(x0, y0, x1, y1, (g, L) => studs(g, L, o)));
  S(10.06, 19.07, 21.76, 19.07, { boxes: [2, 6] });          // back of the family-room wall
  S(23.03, 19.07, 24.42, 19.07, {});
  S(0.89, 14.75, 10.06, 14.75, { boxes: [5] });              // pocket: back of the speakeasy wall
  S(10.06, 14.75, 10.06, 19.07, { top: TOP });               // pocket east wall
  S(28.6, 23.31, 32.48, 23.31, {});
  S(32.48, 23.31, 32.48, 33.66, { top: TOP, boxes: [3] });   // back of the Bedroom 3 closet wall
  const dg = (xa, ya, xb, yb, c0, c1, o) => U.add(face(xa, ya, xb, yb, (g, L) => { const s = new THREE.Group(); s.position.set(c0, 0, 0.17); studs(s, L - c0 - c1, o); g.add(s); }));
  dg(24.45, 18.8, 25.65, 19.95, 0.3, 0.31, {}); dg(27.3, 21.55, 28.6, 22.85, 0.31, 0, {}); dg(25.65, 19.95, 27.3, 21.55, 0, 0, { y0: 7.22 });   // angled door walls + header
  // ---- the chase beside the door: white panels, slat-wall, fire extinguisher (visit photo)
  const chase = (x0, y0, x1, y1, slat, extra) => U.add(face(x0, y0, x1, y1, (g, L) => { g.add(bx(0, L, 0, TOP, 0, 0.03, osbWhite(), { cast: false })); if (slat) slatwall(g, 0.012, L - 0.012, 0.5, 7.75, 0.03); if (extra) extra(g, L); }));
  chase(21.76, 19.07, 21.76, 21.52, true); chase(21.76, 21.52, 23.03, 21.52, true);
  chase(23.03, 21.52, 23.03, 19.07, false, (g, L) => { const e = extinguisher(); e.position.set(1.0, 3.3, 0.03); g.add(e); });
  for (const [x, y] of [[21.72, 21.56], [23.07, 21.56]]) U.add(pb(x - 0.05, y - 0.05, x + 0.05, y + 0.05, 0, TOP, SLAT(), { cast: false }));
  // ---- floor: drain by the water heater; rubber tiles carried to the angled door threshold
  const fd = floorDrain(); fd.position.set(15.25, 0, 20.5); U.add(fd);
  U.add(slab([[24.57, 18.92], [24.57, 22.94], [28.69, 22.94]], 0.012, M('rubber'), { at: [0, 0.013, 0], cast: false }));

  // ---- sheet metal: supply trunk from the furnace plenum, branches into the joist bays, return stub
  // (kept south of y = 21.2 and clear of x = 5 / 13 / 21 so nothing runs under the strip lights)
  U.add(duct(6.35, 17.8, 7.69, 19.8, 7.1, 7.85), duct(2.2, 19.8, 11.6, 21.1, 7.1, 7.85));
  U.add(branch(3.26, 21.1, 1, 26.6), branch(8.6, 21.1, 1, 29.2), branch(11.26, 21.1, 1, 25.4), branch(3.26, 19.8, -1, 16.3));
  const gvz = GALV(), ym = 20.93, hm = 7.47;                                                  // 6 in round carrying on east past the water heater
  U.add(rod(P(11.6, ym, hm), P(11.78, ym, hm), 0.3, gvz, { seg: 16 }), run([P(11.7, ym, hm), P(19.26, ym, hm), P(19.26, ym + 0.75, hm), P(19.26, ym + 1.35, 8.4), P(19.26, 26.2, 8.4)], 0.25, gvz, { seg: 14 }));
  U.add(pb(19.26 - 0.42, 26.2 - 0.18, 19.26 + 0.42, 26.2 + 0.18, 8.2, 8.82, gvz, { cast: false }));
  U.add(branch(15.26, ym, 1, 28.2), branch(15.26, ym, -1, 19.12), branch(17.93, ym, -1, 19.12));
  for (const x of [13.9, 16.6]) { U.add(rod(P(x, ym, hm), P(x + 0.07, ym, hm), 0.262, gvz, { seg: 14, cast: false }));                 // crimped joints + hanger straps
    for (const sgn of [-1, 1]) U.add(pb(x + 0.3, ym + sgn * 0.256 - 0.004, x + 0.38, ym + sgn * 0.256 + 0.004, hm, CLG, gvz, { cast: false })); }
  U.add(duct(8.45, 16.2, 10.06, 17.8, 7.2, 7.9));
  // ---- PVC: furnace intake + exhaust and the water-heater vent, in the joist bays out to the front rim
  const pvc = PVC();
  U.add(run([P(6.12, 17.45, 8.0), P(6.12, 17.45, 8.38), P(6.12, 33.6, 8.38)], 0.1, pvc, { hub: true }));
  U.add(run([P(6.12, 16.85, 8.0), P(6.12, 16.85, 8.38), P(5.72, 16.85, 8.38), P(5.72, 33.6, 8.38)], 0.1, pvc, { hub: true }));
  U.add(run([P(12.6, 20.02, 8.0), P(12.6, 20.02, 8.38), P(12.6, 33.6, 8.38)], 0.1, pvc, { hub: true }));
  for (const x of [6.12, 5.72, 12.6]) for (const y of [24.5, 29.5]) U.add(rod(P(x, y - 0.06, 8.38), P(x, y + 0.06, 8.38), 0.125, pvc, { seg: 10 }));   // couplings
  // ---- gas: black iron under the joists to the furnace and the water heater
  const iron = IRON();
  U.add(run([P(0.93, 15.0, 8.0), P(9.75, 15.0, 8.0), P(9.75, 19.3, 8.0), P(11.95, 19.3, 8.0)], 0.045, iron, { hub: true }));
  U.add(run([P(6.12, 15.0, 8.0), P(6.12, 16.2, 8.0)], 0.045, iron), sphere(0.06, iron, { at: P(6.12, 15.0, 8.0), seg: 10, hseg: 6 }), sphere(0.055, iron, { at: P(6.12, 16.2, 8.0), seg: 10, hseg: 6 }), sphere(0.055, iron, { at: P(11.95, 19.3, 8.0), seg: 10, hseg: 6 }));
  // ---- water: well line in, tank tee -> softener -> cold main under the joists to the water heater; hot into the finished side
  const cu = COPPER();
  U.add(run([P(18.33, 33.6, 1.3), P(18.33, 33.3, 1.3), P(18.33, 33.3, TEE_H), P(18.33, 32.14, TEE_H)], 0.05, M.paint(0x161616, { rough: 0.5 })));
  U.add(run([P(18.17, 32.1, TEE_H), P(18.03, 32.1, TEE_H), P(18.03, 33.42, TEE_H), P(18.03, 33.42, 4.3), P(17.55, 33.42, 4.3), P(17.55, 32.66, 4.3)], 0.036, cu));
  U.add(run([P(17.25, 32.66, 4.3), P(17.25, 33.42, 4.3), P(17.25, 33.42, 7.9), P(13.0, 33.42, 7.9), P(13.0, 33.42, 8.3), P(13.0, 19.72, 8.3), P(13.0, 19.72, 8.0)], 0.036, cu));
  U.add(run([P(12.25, 19.72, 8.0), P(12.25, 19.72, 8.3), P(12.25, 19.1, 8.3)], 0.036, cu));
  for (const [x, h] of [[18.03, 2.4], [17.25, 6.2]]) U.add(box(0.16, 0.05, 0.03, GALV(), { at: P(x, 33.46, h), cast: false }));          // pipe clips
  U.add(tube([P(17.08, 32.2, 4.25), P(16.9, 32.25, 4.1), P(16.78, 32.3, 3.5), P(16.72, 32.3, 2.95), P(16.62, 32.3, 2.8)], 0.016, M.paint(0xdcdcd6, { rough: 0.4 }), { seg: 20, radial: 6 }));   // brine line
  U.add(tube([P(18.39, 31.83, 0.78), P(18.36, 32.3, 1.5), P(18.34, 33.2, 2.2), P(18.34, 33.5, 3.2), P(18.34, 33.52, 8.0)], 0.02, M.paint(0x6f7378, { rough: 0.5 }), { seg: 24, radial: 6 }));   // pressure-switch cable
  // ---- curtain track hangers
  for (const y of [22.62, 23.45]) U.add(rod(P(10.36, y, 6.98), P(10.36, y, 8.8), 0.012, M('steel'), { seg: 6, cast: false }));
  return U;
}

// =====================================================================================================================
// Office
// =====================================================================================================================
/** Glass-top desk on a black steel tube frame, long axis Z; the user sits on the +X side. */
function glassDesk(w, d, h) {
  const g = new THREE.Group(), bm = M('blackMetal'), t = 0.1, gt = 0.045, yT = h - gt - 0.012, xl = w / 2 - t / 2 - 0.05, zl = d / 2 - t / 2 - 0.1;
  for (const s of [-1, 1]) {
    for (const q of [-1, 1]) g.add(box(t, yT, t, bm, { at: [q * xl, yT / 2, s * zl], r: 0.012 }));              // legs
    g.add(box(2 * xl - t, t, t, bm, { at: [0, yT - t / 2, s * zl], r: 0.012 }), box(2 * xl - t, t * 0.7, t, bm, { at: [0, t * 0.35, s * zl], r: 0.012 }));   // end frames: top rail + floor runner
    g.add(box(t, t, 2 * zl - t, bm, { at: [s * xl, yT - t / 2, 0], r: 0.012 }));                                 // long rails under the glass
  }
  for (const s of [-1, 1]) g.add(beam([-xl, 0.22, -s * (zl - 0.06)], [-xl, yT - 0.2, s * (zl - 0.06)], 0.03, 0.085, bm, { r: 0.008 }));   // cross brace on the wall side
  g.add(cyl(0.07, 0.05, bm, { axis: 'x', center: true, at: [-xl, (0.22 + yT - 0.2) / 2, 0], seg: 14 }));
  for (const sx of [-1, 1]) for (const z of [-zl, -zl / 3, zl / 3, zl]) g.add(cyl(0.035, 0.012, M('rubberBlack'), { at: [sx * xl, yT, z], seg: 10, cast: false }));
  g.add(box(w, gt, d, M('glassClear'), { at: [0, h - gt / 2, 0], r: 0.014, cast: false, noAO: true }));
  g.add(box(w - 0.004, gt * 0.6, d - 0.004, M.paint(0x9fc9bd, { rough: 0.1, transparent: true, opacity: 0.1, depthWrite: false }), { at: [0, h - gt / 2, 0], cast: false, noAO: true }));   // green edge tint of tempered glass
  // monitor + slim keyboard
  const mon = new THREE.Group(), al = M.paint(0xc4c6c8, { rough: 0.35, metal: 0.9 }), sz = tvSize(27);
  const pnl = tvPanel(27, { depth: 0.05 }); pnl.position.set(0, 0.42 + sz.h / 2, 0.04); mon.add(pnl);
  mon.add(box(0.16, 0.72, 0.03, al, { at: [0, 0.37, 0.02], r: 0.01 }), box(0.7, 0.022, 0.52, al, { at: [0, 0.011, 0.1], r: 0.01 }));
  mon.position.set(-0.72, h, 0); mon.rotation.y = PI / 2; g.add(mon);
  const kb = new THREE.Group(); kb.add(box(0.4, 0.028, 1.4, al, { at: [0, 0.014, 0], r: 0.012 }));
  const keys = decal(1.34, 0.34, 512, (x, W, H) => { x.fillStyle = '#f4f4f1'; const rows = 6, u = H / rows;
    for (let r = 0; r < rows; r++) { let px = 0; const widths = r === 5 ? [1.3, 1.3, 1.3, 5.6, 1.3, 1.3, 1, 1, 1] : r === 0 ? Array(15).fill(1) : r === 3 ? [1.8, ...Array(11).fill(1), 2.2] : r === 4 ? [2.3, ...Array(10).fill(1), 2.7] : r === 2 ? [1.5, ...Array(12).fill(1), 1.5] : [...Array(13).fill(1), 2];
      const tot = widths.reduce((s, v) => s + v, 0), k = (W * 0.78) / tot; for (const wv of widths) { x.beginPath(); x.roundRect(px + 2, r * u + 2, wv * k - 4, u - 4, 4); x.fill(); px += wv * k; }
      for (let c = 0; c < 4; c++) { x.beginPath(); x.roundRect(W * 0.8 + c * W * 0.05 + 2, r * u + 2, W * 0.05 - 4, u - 4, 4); x.fill(); } } }, { rough: 0.5 });
  keys.rotation.x = -PI / 2; keys.position.y = 0.03; kb.add(turn(keys, PI / 2));
  kb.position.set(0.28, h, 0.05); g.add(kb);
  return g;
}

/** Ergonomic mesh task chair. Front = +X. */
function taskChair(w, d, h) {
  const g = new THREE.Group(), pl = M('plasticBlack'), fab = meshFabric(), R = rng(41), k = Math.min(w, d) / 1.9, SH = 1.52;
  // five-star base + twin-wheel castors
  for (let i = 0; i < 5; i++) {
    const a = i * 2 * PI / 5 + 0.31, c = Math.cos(a), s = Math.sin(a), tip = [c * 0.82, 0.215, s * 0.82];
    g.add(beam([c * 0.08, 0.36, s * 0.08], tip, 0.115, 0.075, pl, { r: 0.022 }));
    g.add(cyl(0.022, 0.1, M('steel'), { at: [tip[0], 0.14, tip[2]], seg: 8 }));
    const sw = R() * PI, tx = Math.cos(sw), tz = Math.sin(sw), cx = tip[0] - tz * 0.045, cz = tip[2] + tx * 0.045;
    for (const q of [-1, 1]) g.add(rod([cx + tx * q * 0.02, 0.09, cz + tz * q * 0.02], [cx + tx * q * 0.062, 0.09, cz + tz * q * 0.062], 0.09, pl, { seg: 16 }));
    g.add(sphere(0.085, pl, { at: [cx, 0.12, cz], seg: 12, hseg: 8, scale: [1, 0.75, 1] }));
  }
  g.add(cyl(0.12, 0.2, pl, { at: [0, 0.27, 0], seg: 18, rTop: 0.1 }), cyl(0.085, 0.5, pl, { at: [0, 0.45, 0], seg: 16, rTop: 0.075 }), cyl(0.045, 0.42, M('chrome'), { at: [0, 0.93, 0], seg: 14 }));
  g.add(box(0.62, 0.11, 0.5, pl, { at: [-0.02, 1.33, 0], r: 0.035 }));                                              // tilt mechanism
  g.add(rod([0.1, 1.31, 0.2], [0.14, 1.29, 0.62], 0.018, pl, { seg: 8 }), box(0.11, 0.02, 0.07, pl, { at: [0.14, 1.29, 0.65], r: 0.008 }));
  g.add(rod([-0.1, 1.31, -0.2], [-0.08, 1.29, -0.6], 0.018, pl, { seg: 8 }), box(0.11, 0.02, 0.07, pl, { at: [-0.08, 1.29, -0.63], r: 0.008 }));
  // seat: mesh stretched over a frame with a waterfall front
  const seat = (u, v) => { const U = 2 * u - 1, V = 2 * v - 1, [a, b] = rr(U, V, 0.5);
    return [0.06 + 0.72 * a, SH + 0.045 * V * V - (U > 0.45 ? 0.16 * ((U - 0.45) / 0.55) ** 2 : 0) + (U < -0.6 ? 0.03 * ((-U - 0.6) / 0.4) ** 2 : 0), 0.76 * b]; };
  g.add(surface(seat, 14, 14, fab, { cast: true }));
  const edge = (fn, n) => { const pts = []; for (let i = 0; i < n; i++) { const t = i / n * 4, q = Math.floor(t), f = t - q; pts.push(fn(...(q === 0 ? [f, 0] : q === 1 ? [1, f] : q === 2 ? [1 - f, 1] : [0, 1 - f]))); } return pts; };
  g.add(tube(edge(seat, 48), 0.03, pl, { closed: true, seg: 96, radial: 8 }));
  g.add(box(1.0, 0.07, 0.95, pl, { at: [0.0, 1.41, 0], r: 0.03 }));                                                 // seat pan
  // back: tall mesh on a curved frame, lumbar pad, Y spine
  const back = (u, v) => { const [a, b] = rr(2 * u - 1, 2 * v - 1, 0.55), t = (b + 1) / 2, hw = lerp(0.7, 0.6, t);
    return [-0.7 - 0.25 * t + 0.1 * Math.sin(PI * clamp(t / 0.6, 0, 1)) + 0.1 * a * a, 1.8 + (h - 0.06 - 1.8) * t, hw * a]; };
  g.add(surface(back, 14, 18, fab, { cast: true }));
  g.add(tube(edge(back, 56), 0.03, pl, { closed: true, seg: 112, radial: 8 }));
  g.add(box(0.05, 0.26, 0.9, pl, { at: [-0.7, 2.22, 0], r: 0.022, rot: [0, 0, 0.05] }));                           // lumbar pad behind the mesh
  g.add(tube([[-0.25, 1.33, 0], [-0.62, 1.36, 0], [-0.88, 1.62, 0], [-0.96, 2.1, 0], [-0.98, 2.45, 0]], 0.05, pl, { seg: 24, radial: 10 }));
  for (const s of [-1, 1]) { g.add(tube([[-0.98, 2.4, 0], [-0.95, 2.62, s * 0.3], [-0.84, 2.75, s * 0.62]], 0.034, pl, { seg: 12, radial: 8 }));
    g.add(tube([[-0.9, 1.7, 0], [-0.8, 1.84, s * 0.2], [-0.66, 1.92, s * 0.52]], 0.03, pl, { seg: 10, radial: 8 })); }
  // armrests
  for (const s of [-1, 1]) {
    g.add(beam([-0.05, 1.36, s * 0.3], [-0.05, 1.42, s * 0.8], 0.14, 0.05, pl, { r: 0.015 }));
    g.add(beam([-0.05, 1.4, s * 0.8], [-0.1, 2.2, s * 0.8], 0.07, 0.12, pl, { r: 0.02 }));
    g.add(box(0.84, 0.075, 0.27, pl, { at: [0.08, 2.24, s * 0.8], r: 0.035 }));
  }
  g.scale.set(k, 1, k);
  return g;
}

/** Floor lamp: weighted base, slim stem, linen drum shade lit from inside. */
function floorLamp(w, d, h) {
  const g = new THREE.Group(), bm = M('blackMetal'), r = Math.min(w, d) / 2 - 0.005, sh = 0.78, y0 = h - sh;
  g.add(lathe([[0.001, 0], [r - 0.02, 0], [r, 0.02], [r, 0.06], [r - 0.03, 0.085], [0.05, 0.1], [0.03, 0.14], [0.001, 0.14]], bm, { seg: 32 }));
  g.add(cyl(0.024, y0 + 0.2, bm, { at: [0, 0.1, 0], seg: 10 }));
  g.add(lathe([[r - 0.03, y0], [r, y0 + 0.004], [r - 0.012, h], [r - 0.022, h], [r - 0.012, y0 + 0.01], [r - 0.03, y0]], M.paint(0xf0e6d2, { rough: 1, emissive: 0xffd9a3, emissiveIntensity: 0.55 }), { seg: 36, cast: false }));
  for (let i = 0; i < 3; i++) { const a = i * 2 * PI / 3; g.add(rod([0, y0 + 0.3, 0], [Math.cos(a) * (r - 0.02), y0 + 0.3, Math.sin(a) * (r - 0.02)], 0.008, bm, { seg: 5, cast: false })); }
  g.add(cyl(0.045, 0.14, bm, { at: [0, y0 + 0.16, 0], seg: 10 }), sphere(0.105, M('light'), { at: [0, y0 + 0.42, 0], seg: 16, hseg: 10, cast: false }));
  return g;
}

/** Curtain on a white ceiling track, drawn open and gathered at the +Z end. Long axis Z. */
function curtain(w, d, h) {
  const g = new THREE.Group(), wm = M.paint(0xf2f1ec, { rough: 0.4 }), lin = M.tex('rough_linen', { tile: 1.5, useDiff: false, color: 0xe8e3d8, rough: 1, normal: 0.6, side: THREE.DoubleSide });
  g.add(box(0.07, 0.055, d, wm, { at: [0, h - 0.0275, 0], r: 0.008 }));
  for (const z of [-d / 2 + 0.02, d / 2 - 0.02]) g.add(box(0.075, 0.06, 0.03, wm, { at: [0, h - 0.03, z] }));
  const cw = Math.min(0.95, d * 0.42), ch = h - 0.06 - 0.09, cl = drape(cw, ch, lin, { folds: 7, amp: 0.085 });
  cl.rotation.y = PI / 2; cl.position.set(0, h - 0.06, d / 2 - 0.05 - cw / 2); g.add(cl);
  for (let i = 0; i < 7; i++) g.add(cyl(0.012, 0.035, wm, { at: [0, h - 0.085, d / 2 - 0.08 - i * (cw - 0.06) / 6], seg: 6, cast: false }));   // gliders
  g.add(box(0.02, 0.12, 0.3, M('fabricBeige'), { at: [0.05, h * 0.52, d / 2 - 0.05 - cw / 2], cast: false }), box(0.02, 0.12, 0.3, M('fabricBeige'), { at: [-0.05, h * 0.52, d / 2 - 0.05 - cw / 2], cast: false }));   // tie-back
  return g;
}

/** Movable partition wall: oak posts and rails, white panels, small cross feet. Any orientation from (w, d, h). */
function partition(w, d, h) {
  const long = Math.max(w, d), th = Math.min(w, d), g = new THREE.Group(), oak = M('oak'), pm = M.paint(0xf2f0ea, { rough: 0.62 });
  const n = Math.max(1, Math.round(long / 3.1)), bay = long / n, Pw = 0.13, foot = 0.13, rail = 0.17, yb = foot + 0.22;
  for (let i = 0; i <= n; i++) {
    const x = clamp(-long / 2 + i * bay, -long / 2 + Pw / 2 + 0.03, long / 2 - Pw / 2 - 0.03);
    g.add(box(Pw, h - foot, 0.11, oak, { at: [x, foot + (h - foot) / 2, 0], r: 0.012, grain: 'y' }));
    g.add(box(Pw + 0.06, foot, th, oak, { at: [x, foot / 2, 0], r: 0.018, grain: 'z' }));
  }
  for (let i = 0; i < n; i++) {
    const xa = clamp(-long / 2 + i * bay, -long / 2 + Pw / 2 + 0.03, 1e9) + Pw / 2, xb = clamp(-long / 2 + (i + 1) * bay, -1e9, long / 2 - Pw / 2 - 0.03) - Pw / 2, cx = (xa + xb) / 2, L = xb - xa;
    g.add(box(L, rail, 0.09, oak, { at: [cx, yb + rail / 2, 0], r: 0.01, grain: 'x' }), box(L, rail, 0.09, oak, { at: [cx, h - rail / 2, 0], r: 0.01, grain: 'x' }));
    g.add(box(L, h - yb - 2 * rail, 0.05, pm, { at: [cx, (yb + h) / 2, 0] }));
    g.add(box(L, 0.08, 0.07, oak, { at: [cx, yb + (h - yb) * 0.5, 0], r: 0.008, grain: 'x' }));
  }
  if (d > w) g.rotation.y = PI / 2;
  return g;
}

/** Freestanding bookcase, length along X, open front +Z. */
function bookcase(L, dp, h, seed) {
  const g = new THREE.Group(), cm = CREAM(), R = rng(seed), T = 0.065, pl = 0.22, nb = Math.max(1, Math.round(L / 1.9)), rows = 5;
  const bw = (L - T) / nb, ih = (h - pl - T) / rows, zb = -dp / 2 + 0.03;
  g.add(box(L - 0.06, pl, dp - 0.1, cm, { at: [0, pl / 2, -0.02] }));                                          // plinth
  g.add(bx(-L / 2, L / 2, pl, h, -dp / 2, zb, cm));                                                            // back panel
  for (let i = 0; i <= nb; i++) g.add(box(T, h - pl, dp - 0.03, cm, { at: [-L / 2 + T / 2 + i * bw, pl + (h - pl) / 2, 0.015], r: 0.006 }));
  for (let j = 0; j <= rows; j++) g.add(box(L - 2 * T + 0.01, T, dp - 0.05, cm, { at: [0, pl + T / 2 + j * ih, 0.01], r: j === rows ? 0.006 : 0 }));
  const bins = [M('fabricGray'), M('fabricTaupe'), M('fabricBeige'), M('fabricGrayDark')], lid = [0xd9d4c8, 0x8c9aa6, 0x3b4046, 0xc9b79a];
  for (let i = 0; i < nb; i++) for (let j = 0; j < rows; j++) {
    const x0 = -L / 2 + T + i * bw + 0.03, cw = bw - T - 0.06, y = pl + T + j * ih, clear = ih - T - 0.04, k = R();
    if (k < 0.5) { const len = cw * R.range(0.55, 0.95), b = books(len, Math.min(0.95, clear - 0.06), 0.62, seed + i * 17 + j * 5); b.position.set(x0 + (R() < 0.5 ? 0 : cw - len), y, zb + 0.34); g.add(b); }
    else if (k < 0.78) { const n = cw > 1.55 ? 2 : 1, w = Math.min(0.82, (cw - 0.1) / n);
      for (let q = 0; q < n; q++) { const b = turn(fabricBin(w, Math.min(0.85, clear - 0.08), dp - 0.2, R.pick(bins)), PI); b.position.set(x0 + cw * (q + 0.5) / n, y, 0.03); g.add(b); } }
    else if (k < 0.92) { let yy = y; const n = R.int(2, 4), c = R.pick(lid);                                    // lidded storage boxes, stacked
      for (let q = 0; q < n && yy + 0.3 < y + clear; q++) { const bw2 = R.range(0.85, 1.15), hh = R.range(0.22, 0.32);
        g.add(box(bw2, hh, 0.7, M.paint(c, { rough: 0.7 }), { at: [x0 + cw / 2 + R.range(-0.1, 0.1), yy + hh / 2, zb + 0.4], r: 0.012 })); yy += hh + 0.004; } }
  }
  return g;
}

// =====================================================================================================================
// Mechanicals
// =====================================================================================================================
/** Upflow gas furnace with cased coil, supply plenum, return drop + filter rack, PVC vent pair, condensate pump and gas drop. Front = +Z. */
function furnace() {
  const g = new THREE.Group(), cab = M.paint(0x92979b, { rough: 0.46, metal: 0.3 }), door = M.paint(0x9fa4a8, { rough: 0.42, metal: 0.3 }), dk = M.paint(0x1e1f21, { rough: 0.8 }), gv = GALV(), pvc = PVC(), iron = IRON();
  const x0 = -0.91, x1 = 0.55, z0 = -1.15, z1 = 1.08, FH = 3.35, CH = 5.1, e = 0.012;
  // furnace cabinet + doors
  g.add(bx(x0 + 0.02, x1 - 0.02, 0, 0.05, z0 + 0.02, z1 - 0.02, dk), bx(x0, x1, 0.05, FH, z0, z1, cab, { r: 0.012 }));
  g.add(bx(x0 + 0.035, x1 - 0.035, 0.12, 1.52, z1, z1 + 0.028, door, { r: 0.012 }), bx(x0 + 0.035, x1 - 0.035, 1.57, FH - 0.07, z1, z1 + 0.028, door, { r: 0.012 }));
  g.add(bx(x0 + 0.25, x1 - 0.25, 1.75, 2.5, z1 + 0.02, z1 + 0.031, dk, { cast: false }));                                              // louvred combustion-air panel
  for (let y = 1.78; y < 2.47; y += 0.075) g.add(box(x1 - x0 - 0.5, 0.045, 0.012, door, { at: [(x0 + x1) / 2, y + 0.02, z1 + 0.036], rot: [0.6, 0, 0], cast: false }));
  g.add(bx(x0 + 0.25, x1 - 0.25, 0.3, 0.62, z1 + 0.02, z1 + 0.031, dk, { cast: false }));
  for (let y = 0.33; y < 0.6; y += 0.075) g.add(box(x1 - x0 - 0.5, 0.045, 0.012, door, { at: [(x0 + x1) / 2, y + 0.02, z1 + 0.036], rot: [0.6, 0, 0], cast: false }));
  g.add(bx(-0.4, 0.04, 1.3, 1.36, z1 + 0.028, z1 + 0.05, dk, { cast: false }), bx(-0.4, 0.04, FH - 0.2, FH - 0.14, z1 + 0.028, z1 + 0.05, dk, { cast: false }));   // door pulls
  g.add(bx(0.16, 0.42, 2.82, 2.94, z1 + 0.028, z1 + 0.034, M('steel'), { cast: false }));                                             // blank data plate
  g.add(cyl(0.04, 0.02, M('screenOff'), { axis: 'z', center: true, at: [-0.62, 2.88, z1 + 0.03], seg: 12, cast: false }));            // sight glass
  // cased coil
  g.add(bx(x0, x1, FH + 0.012, CH, z0 + 0.04, z1 - 0.04, gv, { r: 0.008 }), bx(x0 + 0.1, x1 - 0.1, FH + 0.14, CH - 0.14, z1 - 0.04, z1 - 0.02, cab, { r: 0.006, cast: false }));
  for (const sx of [x0 + 0.14, x1 - 0.14]) for (const y of [FH + 0.2, CH - 0.2]) g.add(cyl(0.016, 0.012, M('steel'), { axis: 'z', center: true, at: [sx, y, z1 - 0.015], seg: 6, cast: false }));
  // canvas connector, plenum
  g.add(bx(x0 + 0.02, x1 - 0.02, CH, CH + 0.08, z0 + 0.06, 0.84, gv), bx(x0 + 0.04, x1 - 0.04, CH + 0.08, CH + 0.3, z0 + 0.08, 0.82, M.paint(0x25262a, { rough: 0.9 })));
  g.add(bx(x0 + 0.03, x1 - 0.03, CH + 0.3, 7.9, z0 + 0.07, 0.83, gv));
  g.add(bx(x0 + 0.03 - e, x1 - 0.03 + e, CH + 0.3, CH + 0.36, z0 + 0.07 - e, 0.83 + e, gv, { cast: false }), bx(x0 + 0.03 - e, x1 - 0.03 + e, 6.45, 6.51, z0 + 0.07 - e, 0.83 + e, gv, { cast: false }));
  // filter rack + return drop on the +X side
  g.add(bx(x1, 0.7, 0.1, 2.05, -1.0, 1.0, gv), bx(x1 + 0.012, 0.69, 0.16, 1.99, 1.0, 1.02, cab, { cast: false }), bx(x1 + 0.05, 0.65, 1.0, 1.14, 1.02, 1.045, dk, { cast: false }));
  g.add(bx(0.7, 1.25, 0.04, 7.9, -0.8, 0.8, gv));
  for (const y of [2.4, 4.9]) g.add(bx(0.7 - e, 1.25 + e, y, y + 0.06, -0.8 - e, 0.8 + e, gv, { cast: false }));
  // PVC combustion-air intake and exhaust on the -X side
  for (const z of [0.45, -0.15]) g.add(run([[x0 + 0.03, 2.95, z], [-1.08, 2.95, z], [-1.08, 8.0, z]], 0.1, pvc, { hub: true }), rod([x0 - 0.0, 2.95, z], [x0 - 0.04, 2.95, z], 0.13, dk, { seg: 12 }));
  // condensate trap, pump and discharge tube
  g.add(run([[x0 + 0.03, FH + 0.28, 0.78], [-1.08, FH + 0.28, 0.78], [-1.08, 0.42, 0.78]], 0.042, pvc, { hub: true }), rod([-1.08, FH + 0.28, 0.78], [-1.08, FH + 0.6, 0.78], 0.042, pvc, { seg: 8 }));
  g.add(box(0.3, 0.24, 0.7, M.paint(0x4a4d52, { rough: 0.4 }), { at: [-1.08, 0.12, 0.72], r: 0.03 }), box(0.28, 0.17, 0.42, M('plasticWhite'), { at: [-1.08, 0.325, 0.62], r: 0.03 }));
  g.add(run([[-1.16, 0.4, 0.5], [-1.2, 0.55, 0.62], [-1.2, 8.0, 0.62]], 0.014, M.paint(0xe6e6e0, { rough: 0.3 }), { seg: 6 }));
  // refrigerant line set from the coil case up to the joists
  g.add(run([[x0 + 0.03, FH + 0.75, 0.98], [-1.04, FH + 0.75, 0.98], [-1.04, 8.0, 0.98]], 0.045, M.paint(0x161616, { rough: 0.95 }), { seg: 8 }));
  g.add(run([[x0 + 0.03, FH + 0.55, 0.98], [-1.14, FH + 0.55, 0.98], [-1.14, 8.0, 0.98]], 0.014, COPPER(), { seg: 6 }));
  // gas: drop from the main, shut-off, drip leg, union into the burner compartment
  g.add(run([[-1.08, 8.0, -0.8], [-1.08, 2.45, -0.8]], 0.045, iron), run([[-1.08, 2.45, -0.8], [x0 + 0.03, 2.45, -0.8]], 0.045, iron), rod([-1.08, 2.45, -0.8], [-1.08, 2.05, -0.8], 0.045, iron, { seg: 10 }));
  g.add(sphere(0.062, iron, { at: [-1.08, 2.45, -0.8], seg: 10, hseg: 6 }), cyl(0.06, 0.05, iron, { at: [-1.08, 2.0, -0.8], seg: 10 }), rod([-1.0, 2.45, -0.8], [-0.95, 2.45, -0.8], 0.07, iron, { seg: 8 }));
  g.add(box(0.12, 0.17, 0.12, M('brass'), { at: [-1.08, 4.1, -0.8], r: 0.02 }), box(0.045, 0.34, 0.03, M.paint(0xd9b21c, { rough: 0.45 }), { at: [-1.08, 4.2, -0.71], r: 0.01 }));
  // service switch and whip
  g.add(bx(x0 - 0.07, x0, 4.25, 4.6, -0.5, -0.28, gv), box(0.012, 0.09, 0.04, M('plasticWhite'), { at: [x0 - 0.075, 4.43, -0.39], cast: false }));
  g.add(rod([x0 - 0.035, 4.6, -0.39], [x0 - 0.035, 8.0, -0.39], 0.022, gv, { seg: 8 }));
  return g;
}

/** Power-vented propane tank water heater. Controls face +Z; the tank sits forward of the stud wall behind it. */
function waterHeater() {
  const g = new THREE.Group(), T = new THREE.Group(), R = 0.78; T.position.z = 0.17; g.add(T);
  const jacket = M.paint(0xcfd2d4, { rough: 0.36, metal: 0.15 }), band = M.paint(0x9fa3a7, { rough: 0.45, metal: 0.2 }), dk = M.paint(0x3a3d41, { rough: 0.55 }), brass = M('brass'), cu = COPPER(), pvc = PVC(), iron = IRON(), pb_ = M('plasticBlack');
  T.add(lathe([[0.001, 0.07], [R - 0.03, 0.07], [R, 0.1], [R, 4.5], [R - 0.015, 4.56], [R - 0.12, 4.62], [0.001, 4.66]], jacket, { seg: 44 }));
  T.add(cyl(R - 0.05, 0.08, dk, { seg: 32 }));
  for (const y of [0.1, 4.33]) T.add(cyl(R + 0.007, 0.2, band, { at: [0, y, 0], seg: 44, open: true, cast: false }));
  T.add(cyl(R + 0.004, 0.8, M.paint(0xf1f0ea, { rough: 0.6 }), { at: [0, 2.35, 0], seg: 10, open: true, thetaStart: -0.3, thetaLength: 0.6, cast: false }));       // blank rating label
  T.add(cyl(R + 0.004, 0.3, M.paint(0xe6c422, { rough: 0.6 }), { at: [0, 1.85, 0], seg: 6, open: true, thetaStart: 0.42, thetaLength: 0.3, cast: false }));
  // burner access door, sight window, gas control valve with its tubes
  T.add(onCyl(box(0.56, 0.34, 0.07, dk, { r: 0.025 }), R - 0.012, 0, 0.42), onCyl(cyl(0.035, 0.02, M('screenOff'), { axis: 'z', center: true, seg: 10, cast: false }), R + 0.03, 0.16, 0.44));
  const ph = -0.66;
  T.add(onCyl(box(0.3, 0.36, 0.2, M.paint(0x565a5f, { rough: 0.5 }), { r: 0.03 }), R + 0.09, ph, 1.2), onCyl(cyl(0.085, 0.05, pb_, { axis: 'z', center: true, seg: 16 }), R + 0.215, ph, 1.27));
  T.add(onCyl(box(0.05, 0.02, 0.012, M.paint(0xd8d8d2, { rough: 0.4 }), { cast: false }), R + 0.245, ph, 1.31));
  for (const q of [0, 1]) T.add(tube([[Math.sin(ph) * (R + 0.1) + q * 0.06, 1.02, Math.cos(ph) * (R + 0.1)], [Math.sin(ph * 0.6) * (R + 0.07), 0.78 - q * 0.05, Math.cos(ph * 0.6) * (R + 0.07)], [Math.sin(ph * 0.22) * (R + 0.04), 0.52, Math.cos(ph * 0.22) * (R + 0.04)]], 0.012, M.paint(0xbfc2c4, { rough: 0.35, metal: 0.8 }), { seg: 12, radial: 6 }));
  // drain valve, T&P relief valve with copper discharge
  T.add(rod([Math.sin(0.8) * (R - 0.02), 0.5, Math.cos(0.8) * (R - 0.02)], [Math.sin(0.8) * (R + 0.14), 0.5, Math.cos(0.8) * (R + 0.14)], 0.035, brass, { seg: 8 }), onCyl(cyl(0.06, 0.03, pb_, { axis: 'z', center: true, seg: 10 }), R + 0.15, 0.8, 0.5));
  const tp = 1.25, tx = Math.sin(tp), tz = Math.cos(tp);
  T.add(rod([tx * (R - 0.02), 4.1, tz * (R - 0.02)], [tx * (R + 0.14), 4.1, tz * (R + 0.14)], 0.045, brass, { seg: 8 }), box(0.03, 0.2, 0.05, M('steel'), { at: [tx * (R + 0.1), 4.22, tz * (R + 0.1)] }));
  T.add(run([[tx * (R + 0.1), 4.1, tz * (R + 0.1)], [tx * (R + 0.1), 0.5, tz * (R + 0.1)]], 0.034, cu), sphere(0.05, brass, { at: [tx * (R + 0.1), 4.1, tz * (R + 0.1)], seg: 8, hseg: 6 }));
  // top: hot / cold nipples and copper risers, vent blower and PVC vent with rubber coupling
  for (const [x, z, cold] of [[-0.55, -0.25, 0], [0.2, -0.25, 1]]) {
    T.add(cyl(0.055, 0.16, M.paint(cold ? 0x2f5fae : 0xb53a2e, { rough: 0.5 }), { at: [x, 4.58, z], seg: 10 }), rod([x, 4.72, z], [x, 8.0, z], 0.036, cu, { seg: 10 }));
    if (cold) T.add(box(0.11, 0.17, 0.11, brass, { at: [x, 5.75, z], r: 0.02 }), box(0.32, 0.03, 0.05, M.paint(0x2f5fae, { rough: 0.45 }), { at: [x + 0.1, 5.85, z], r: 0.01 }));
  }
  T.add(cyl(0.3, 0.26, dk, { at: [-0.1, 4.63, 0.15], seg: 24 }), cyl(0.13, 0.3, M.paint(0x2a2c2f, { rough: 0.5 }), { axis: 'x', center: true, at: [0.28, 4.79, 0.2], seg: 14 }), box(0.2, 0.16, 0.18, dk, { at: [-0.42, 4.74, 0.34], r: 0.02 }));
  T.add(rod([-0.2, 4.86, 0.05], [-0.2, 8.0, 0.05], 0.1, pvc, { seg: 12 }), cyl(0.125, 0.3, M('rubberBlack'), { at: [-0.2, 4.95, 0.05], seg: 14 }));
  for (const y of [5.0, 5.2]) T.add(cyl(0.131, 0.035, M('steel'), { at: [-0.2, y, 0.05], seg: 14, open: true, cast: false }));
  // gas drop behind the tank: shut-off, drip leg, flexible connector round to the control valve
  g.add(run([[-0.85, 8.0, -0.5], [-0.85, 1.75, -0.5]], 0.045, iron), rod([-0.85, 1.75, -0.5], [-0.85, 1.35, -0.5], 0.045, iron, { seg: 10 }), cyl(0.06, 0.05, iron, { at: [-0.85, 1.3, -0.5], seg: 10 }), sphere(0.062, iron, { at: [-0.85, 1.75, -0.5], seg: 10, hseg: 6 }));
  g.add(rod([-0.85, 1.75, -0.5], [-0.85, 1.75, -0.3], 0.045, iron, { seg: 10 }), rod([-0.85, 1.75, -0.3], [-0.85, 1.75, -0.24], 0.055, brass, { seg: 8 }));
  g.add(box(0.12, 0.17, 0.12, brass, { at: [-0.85, 3.9, -0.5], r: 0.02 }), box(0.045, 0.34, 0.03, M.paint(0xd9b21c, { rough: 0.45 }), { at: [-0.85, 4.0, -0.41], r: 0.01 }));
  g.add(tube([[-0.85, 1.75, -0.26], [-0.9, 1.62, 0.0], [-0.88, 1.4, 0.48], [-0.72, 1.22, 0.8], [-0.66, 1.2, 0.86]], 0.03, M.paint(0xd6b01c, { rough: 0.5 }), { seg: 24, radial: 8 }));
  return g;
}

/** Blue well pressure tank on a base ring with the tank tee, gauge, pressure switch and drain. Room side = -Z. */
function wellTank() {
  const g = new THREE.Group(), blue = M.paint(0x2d7cc4, { rough: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.3 }), brass = M('brass'), cx = 0.16, cz = 0.05, R = 0.62;
  const T = new THREE.Group(); T.position.set(cx, 0, cz); g.add(T);
  T.add(lathe(capsule(R, 0.2, 3.56, 0.36, 8), blue, { seg: 44 }));
  T.add(lathe([[0.5, 0], [0.5, 0.46], [0.47, 0.46], [0.47, 0], [0.5, 0]], blue, { seg: 36 }));
  for (const y of [1.25, 2.5]) T.add(torus(R, 0.013, blue, { axis: 'y', at: [0, y, 0], seg: 44, rseg: 6 }));
  T.add(cyl(0.035, 0.05, M('plasticBlack'), { at: [0, 3.55, 0], seg: 10 }));
  T.add(cyl(R + 0.004, 0.42, M.paint(0xeeeeea, { rough: 0.6 }), { at: [0, 1.75, 0], seg: 8, open: true, thetaStart: PI - 0.22, thetaLength: 0.44, cast: false }));   // blank label
  const y = TEE_H;
  g.add(rod([cx, y, cz], [-0.78, y, cz], 0.055, brass, { seg: 10 }), rod([-0.74, y, cz], [-0.8, y, cz], 0.075, brass, { seg: 8 }), rod([cx, y, cz], [cx, 0.3, cz], 0.055, brass, { seg: 10 }), sphere(0.062, brass, { at: [cx, y, cz], seg: 10, hseg: 6 }));
  g.add(rod([-0.62, y, cz], [-0.62, y, cz + 0.1], 0.06, brass, { seg: 8 }));                                               // inlet boss (well line joins here)
  g.add(rod([-0.7, y, cz], [-0.7, 0.5, cz], 0.022, brass, { seg: 6 }), cyl(0.1, 0.07, M('steel'), { axis: 'z', center: true, at: [-0.7, 0.58, cz], seg: 20 }));   // pressure gauge
  g.add(cyl(0.086, 0.006, M.paint(0xf4f4f0, { rough: 0.5 }), { axis: 'z', center: true, at: [-0.7, 0.58, cz - 0.036], seg: 20, cast: false }), box(0.008, 0.07, 0.004, M.paint(0x111111), { at: [-0.685, 0.6, cz - 0.041], rot: [0, 0, -0.6], cast: false }));
  g.add(run([[-0.56, y, cz], [-0.56, y, cz - 0.22], [-0.56, 0.48, cz - 0.22]], 0.022, brass, { seg: 6 }));                 // pressure switch on its nipple
  g.add(box(0.2, 0.27, 0.17, M.paint(0x74787d, { rough: 0.5 }), { at: [-0.56, 0.615, cz - 0.22], r: 0.02 }), box(0.14, 0.02, 0.12, M('plasticBlack'), { at: [-0.56, 0.76, cz - 0.22] }));
  g.add(rod([-0.4, y, cz], [-0.4, y, cz - 0.2], 0.03, brass, { seg: 8 }), cyl(0.05, 0.025, M.paint(0xb5261e, { rough: 0.5 }), { at: [-0.4, y + 0.05, cz - 0.14], seg: 10 }));   // boiler drain
  return g;
}

/** Water-softener resin tank with a control valve head (blank display) and rear bypass ports. Room side = -Z. */
function softener() {
  const g = new THREE.Group(), grey = M.paint(0x7d8287, { rough: 0.5 }), bk = M('plasticBlack'), R = 0.41;
  g.add(lathe([[0.001, 0.12], [0.3, 0.13], [0.39, 0.24], [R, 0.42], [R, 3.5], [0.38, 3.72], [0.27, 3.9], [0.14, 3.98], [0.13, 4.06], [0.001, 4.06]], grey, { seg: 36 }));
  g.add(lathe([[0.001, 0], [0.4, 0], [0.43, 0.03], [0.43, 0.3], [0.4, 0.34], [0.36, 0.34]], bk, { seg: 36 }));
  g.add(torus(R, 0.01, grey, { axis: 'y', at: [0, 2.0, 0], seg: 36, rseg: 6 }));
  g.add(cyl(0.15, 0.1, bk, { at: [0, 4.03, 0], seg: 16 }), box(0.58, 0.48, 0.42, bk, { at: [0, 4.36, -0.02], r: 0.05 }), box(0.34, 0.1, 0.3, bk, { at: [0.06, 4.63, 0.0], r: 0.04 }));
  g.add(box(0.36, 0.26, 0.02, M.paint(0x3b3f44, { rough: 0.45 }), { at: [0, 4.38, -0.235], r: 0.008, cast: false }), box(0.24, 0.1, 0.012, M('screenOff'), { at: [0, 4.43, -0.248], cast: false }));
  for (const x of [-0.09, 0, 0.09]) g.add(cyl(0.022, 0.012, M.paint(0x8b9095, { rough: 0.5 }), { axis: 'z', center: true, at: [x, 4.31, -0.248], seg: 8, cast: false }));
  for (const x of [-0.15, 0.15]) g.add(rod([x, 4.3, 0.15], [x, 4.3, 0.46], 0.06, grey, { seg: 10 }), rod([x, 4.3, 0.4], [x, 4.3, 0.46], 0.075, bk, { seg: 10 }), box(0.05, 0.14, 0.04, M.paint(0x2f5fae, { rough: 0.5 }), { at: [x, 4.42, 0.3], r: 0.01 }));
  g.add(box(0.36, 0.1, 0.1, grey, { at: [0, 4.3, 0.26], r: 0.02 }));
  return g;
}
/** Black softener brine tank: squat drum with a lid and salt-well cap. */
function brineTank(w, d, h) {
  const g = new THREE.Group(), R = Math.min(w, d) / 2 - 0.03, bk = M.paint(0x1c1c1e, { rough: 0.6 }), lidm = M.paint(0x232325, { rough: 0.42 });
  g.add(lathe([[0.001, 0], [R - 0.06, 0], [R - 0.02, 0.04], [R - 0.01, 0.4], [R, h - 0.3], [R, h - 0.24]], bk, { seg: 44 }));
  for (const y of [h * 0.33, h * 0.62]) g.add(torus(R - 0.004, 0.02, bk, { axis: 'y', at: [0, y, 0], seg: 44, rseg: 6 }));
  g.add(lathe([[R, h - 0.27], [R + 0.022, h - 0.25], [R + 0.022, h - 0.1], [R - 0.02, h - 0.05], [R - 0.2, h - 0.02], [0.001, h]], lidm, { seg: 44 }));
  g.add(cyl(0.16, 0.05, bk, { at: [R * 0.45, h - 0.03, R * 0.2], seg: 16 }), rod([-R * 0.2, h - 0.6, R - 0.02], [-R * 0.2, h - 0.6, R + 0.04], 0.04, bk, { seg: 8 }));
  return g;
}
/** Three plain white softener-salt bags, stacked. */
function saltBags(w, d, h) {
  const g = new THREE.Group(), wm = M.paint(0xf0f0ec, { rough: 0.42 }), bh = (h - 0.04) / 3, R = rng(9);
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Group(), bw = w - 0.07, bd = d - 0.14;
    b.add(cushion(bw, bh, bd, wm, { r: bh * 0.42, puff: 0.035, dens: 8 }));
    for (const s of [-1, 1]) b.add(box(bw * 0.86, 0.014, 0.07, wm, { at: [0, bh * 0.5, s * (bd / 2 + 0.012)], cast: false }));
    b.position.set(R.range(-0.015, 0.015), i * bh * 0.97, R.range(-0.012, 0.012)); b.rotation.y = R.range(-0.05, 0.05); g.add(b);
  }
  return g;
}

// =====================================================================================================================
// Storage
// =====================================================================================================================
/** Seeded row of totes and cartons on a shelf: fills x0..x1 on the plane y, depth dp centred on z = 0. */
function loadShelf(g, R, x0, x1, y, clear, dp, o = {}) {
  let x = x0 + R.range(0.02, 0.2);
  while (x < x1 - 0.9) {
    const k = R(); let iw, ih, obj;
    if (k < (o.gap ?? 0.12)) { x += R.range(0.5, 1.1); continue; }
    if (k < 0.62) { iw = R.pick([1.45, 1.8, 2.1, 1.3]); ih = Math.min(clear - 0.05, R.pick([0.78, 0.92, 1.02, 0.66])); obj = tote(iw, ih, Math.min(dp, 1.35), R.pick(TOTES)); }
    else { iw = R.pick([1.1, 1.35, 1.6]); ih = Math.min(clear - 0.05, R.pick([0.7, 0.85, 1.0])); obj = carton(iw, ih, Math.min(dp, R.pick([1.0, 1.15, 1.3])));
      if (ih < clear - 0.5 && R() < 0.5) { const c2 = carton(iw * 0.7, Math.min(0.4, clear - ih - 0.06), 0.8); c2.position.y = ih; c2.rotation.y = R.range(-0.1, 0.1); obj.add(c2); } }
    if (x + iw > x1 - 0.02) break;
    obj.position.set(x + iw / 2, y, R.range(-0.04, 0.04)); obj.rotation.y = R.range(-0.03, 0.03); g.add(obj); x += iw + R.range(0.07, 0.28);
  }
}
/** Built-in wood storage shelving: 2x4 uprights and rails, 4 plywood shelves. Length along X, open toward -Z. */
function woodShelf(L, dp, h, seed, o = {}) {
  const g = new THREE.Group(), fr = STUD(), ply = PLY(), t = 1.5 * IN, wd = 3.5 * IN, R = rng(seed);
  const x0 = -L / 2 + (o.trim0 || 0), x1 = L / 2 - (o.trim1 || 0), len = x1 - x0, nb = Math.max(1, Math.round(len / 4)), bay = len / nb, xm = (x0 + x1) / 2;
  const levels = [0.45, 1.95, 3.45, 4.9];
  for (let i = 0; i <= nb; i++) { const x = clamp(x0 + i * bay, x0 + wd / 2, x1 - wd / 2);
    for (const z of [-dp / 2 + t / 2, dp / 2 - t / 2]) g.add(box(wd, h, t, fr, { at: [x, h / 2, z], grain: 'y' }));
    for (const y of levels) g.add(box(t, wd, dp - 4 * t, fr, { at: [x, y - 0.06 - wd / 2, 0], grain: 'z' })); }
  levels.forEach((y, li) => {
    for (const z of [-dp / 2 + t * 1.5, dp / 2 - t * 1.5]) g.add(box(len, wd, t, fr, { at: [xm, y - 0.06 - wd / 2, z], grain: 'x' }));
    g.add(box(len, 0.06, dp - 2 * t, ply, { at: [xm, y - 0.03, 0], grain: 'x' }));
    loadShelf(g, R, x0 + 0.1, x1 - 0.1, y, li < 3 ? levels[li + 1] - y - 0.37 : h - y, dp - 2 * t - 0.2);
  });
  return g;
}
/** Grey steel boltless shelving unit: angle posts, 5 particle-board decks on rivet beams, some bins. Length along X. */
function steelShelf(L, dp, h, seed) {
  const g = new THREE.Group(), st = M.paint(0x8b9095, { rough: 0.45, metal: 0.6 }), pbd = M.paint(0xc9b089, { rough: 0.9 }), R = rng(seed), a = 0.13, tk = 0.012;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { g.add(box(a, h, tk, st, { at: [sx * (L / 2 - a / 2), h / 2, sz * (dp / 2 - tk / 2)] }), box(tk, h, a, st, { at: [sx * (L / 2 - tk / 2), h / 2, sz * (dp / 2 - a / 2)] }));
    g.add(box(a + 0.02, 0.02, a + 0.02, M('plasticBlack'), { at: [sx * (L / 2 - a / 2), 0.01, sz * (dp / 2 - a / 2)] })); }
  const levels = [0.25, 1.6, 2.95, 4.3, 5.6];
  levels.forEach((y, li) => {
    for (const sz of [-1, 1]) g.add(box(L - 2 * tk, 0.14, 0.03, st, { at: [0, y - 0.07, sz * (dp / 2 - tk - 0.015)] }));
    for (const sx of [-1, 1]) g.add(box(0.03, 0.14, dp - 2 * tk - 0.06, st, { at: [sx * (L / 2 - tk - 0.015), y - 0.07, 0] }));
    g.add(box(L - 2 * tk - 0.06, 0.05, dp - 2 * tk - 0.06, pbd, { at: [0, y - 0.027, 0] }));
    loadShelf(g, R, -L / 2 + 0.12, L / 2 - 0.12, y, li < 4 ? levels[li + 1] - y - 0.16 : h - y + 0.05, dp - 0.4, { gap: li === 4 ? 0.45 : 0.2 });
  });
  return g;
}
/** Low pine open shelving with fabric and plastic bins. Length along X, room side -Z. */
function lowStorage(L, dp, h, seed) {
  const g = new THREE.Group(), pine = STUD(), R = rng(seed), ps = 0.11, nb = 2, bw = (L - ps) / nb, tops = [0.32, h * 0.56, h];
  for (let i = 0; i <= nb; i++) { const x = -L / 2 + ps / 2 + i * bw;
    for (const z of [-dp / 2 + ps / 2, dp / 2 - ps / 2]) g.add(box(ps, h - 0.045, ps, pine, { at: [x, (h - 0.045) / 2, z], r: 0.01, grain: 'y' }));
    for (const y of [0.2, h * 0.5, h - 0.2]) g.add(box(0.05, 0.09, dp - 2 * ps, pine, { at: [x, y, 0], grain: 'z' })); }
  tops.forEach((y, li) => { g.add(box(li === 2 ? L : L - 0.04, 0.05, li === 2 ? dp : dp - 0.03, pine, { at: [0, y - 0.025, 0], r: 0.008, grain: 'x' })); });
  const fabs = [M('fabricGray'), M('fabricTaupe'), M('fabricBeige'), M('fabricGrayDark'), M('fabricCharcoal')];
  for (let li = 0; li < 2; li++) for (let i = 0; i < nb; i++) {
    const clear = tops[li + 1] - tops[li] - 0.06, x0 = -L / 2 + ps + i * bw, cw = bw - ps, n = 2, w = (cw - 0.12) / n;
    for (let q = 0; q < n; q++) { const x = x0 + cw * (q + 0.5) / n, k = R();
      const b = k < 0.6 ? fabricBin(w, clear - 0.1, dp - 0.3, R.pick(fabs)) : tote(w, clear - 0.14, dp - 0.3, R.pick(TOTES));
      b.position.set(x, tops[li], 0); g.add(b); }
  }
  return g;
}

/** One adult bicycle in riding position: +X forward, wheels on y = 0, drive side +Z. */
function bike(o = {}) {
  const g = new THREE.Group(), fm = M.paint(o.color ?? 0x2b5fa8, { rough: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2 }), al = M.paint(0xb9bcc0, { rough: 0.35, metal: 0.9 }), blk = M('plasticBlack'), rub = M('rubberBlack'), dkm = M.paint(0x2a2b2e, { rough: 0.4, metal: 0.7 });
  const Rw = 1.1, tr = o.tyre ?? 0.05, WB = 3.3, A = [0, Rw], F = [WB, Rw], BB = [1.38, 0.88], S = [0.95, 2.6], H0 = [2.72, 2.2], H1 = [2.55, 2.75], flat = !!o.flat;
  const v = (p, z = 0) => [p[0], p[1], z];
  const wheel = () => { const w = new THREE.Group(), rr_ = Rw - 2 * tr - 0.035;
    w.add(torus(Rw - tr, tr, rub, { seg: 48, rseg: 10 }), torus(rr_, 0.036, al, { seg: 48, rseg: 8 }), rod([0, 0, -0.17], [0, 0, 0.17], 0.035, al, { seg: 10 }));
    for (const s of [-1, 1]) w.add(rod([0, 0, s * 0.09], [0, 0, s * 0.11], 0.075, al, { seg: 12 }));
    for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * PI, s = i % 2 ? 1 : -1, b = a + (i % 4 < 2 ? 0.45 : -0.45);
      w.add(rod([Math.cos(b) * 0.07, Math.sin(b) * 0.07, s * 0.1], [Math.cos(a) * (rr_ - 0.02), Math.sin(a) * (rr_ - 0.02), 0], 0.007, al, { seg: 5, cast: false })); }
    if (flat) w.add(cyl(0.27, 0.008, dkm, { axis: 'z', center: true, at: [0, 0, -0.13], seg: 24 }));               // disc rotor
    return w; };
  // frame
  g.add(rod(v(S), v(H1), 0.047, fm, { seg: 12 }), rod(v(BB), v(H0), 0.06, fm, { seg: 12 }), rod(v(BB), [S[0] - 0.03, S[1] + 0.12, 0], 0.052, fm, { seg: 12 }), rod([H0[0] + 0.03, H0[1] - 0.1, 0], [H1[0] - 0.03, H1[1] + 0.1, 0], 0.066, fm, { seg: 12 }));
  for (const s of [-1, 1]) g.add(rod(v(S, s * 0.05), v(A, s * 0.19), 0.028, fm, { seg: 8 }), rod(v(BB, s * 0.07), v(A, s * 0.19), 0.032, fm, { seg: 8 }));
  g.add(rod(v(BB, -0.14), v(BB, 0.14), 0.075, fm, { seg: 12 }));
  const rw = wheel(); rw.position.set(A[0], A[1], 0); g.add(rw);
  // seatpost + saddle
  const sd = [-0.245, 0.97]; g.add(rod([S[0] - 0.03, S[1] + 0.1, 0], [S[0] + sd[0] * 0.5, S[1] + sd[1] * 0.5, 0], 0.035, al, { seg: 10 }));
  const sad = new THREE.Group(); sad.add(cushion(0.46, 0.085, 0.46, M('vinylBlack'), { r: 0.04, puff: 0.01, at: [-0.14, 0, 0] }), cushion(0.56, 0.07, 0.17, M('vinylBlack'), { r: 0.033, puff: 0.005, at: [0.26, 0.006, 0] }));
  sad.position.set(S[0] + sd[0] * 0.5 + 0.02, S[1] + sd[1] * 0.5, 0); g.add(sad);
  // drivetrain
  const ca = o.crank ?? 0.9, cdx = Math.cos(ca) * 0.56, cdy = Math.sin(ca) * 0.56;
  g.add(rod(v(BB, -0.3), v(BB, 0.3), 0.03, al, { seg: 8 }), cyl(0.33, 0.014, dkm, { axis: 'z', center: true, at: v(BB, 0.2), seg: 32 }), cyl(0.25, 0.018, al, { axis: 'z', center: true, at: v(BB, 0.2), seg: 24 }));
  for (const s of [-1, 1]) { const e = [BB[0] + s * cdx, BB[1] + s * cdy]; g.add(beam(v(BB, s * 0.27), v(e, s * 0.29), 0.035, 0.07, al, { r: 0.012 }), box(0.3, 0.05, 0.24, blk, { at: v(e, s * 0.43), r: 0.012 }), rod(v(e, s * 0.29), v(e, s * 0.4), 0.02, al, { seg: 6 })); }
  g.add(cyl(0.16, 0.1, al, { axis: 'z', center: true, at: v(A, 0.13), seg: 20, rTop: 0.07 }));
  g.add(rod([BB[0], BB[1] + 0.33, 0.2], [A[0], A[1] + 0.13, 0.15], 0.014, dkm, { seg: 5 }), rod([BB[0], BB[1] - 0.33, 0.2], [0.16, 0.6, 0.17], 0.014, dkm, { seg: 5 }), rod([0.16, 0.6, 0.17], [A[0], A[1] - 0.13, 0.15], 0.014, dkm, { seg: 5 }));
  g.add(beam([0.04, 1.0, 0.2], [0.17, 0.62, 0.2], 0.04, 0.07, dkm, { r: 0.01 }), cyl(0.05, 0.02, dkm, { axis: 'z', center: true, at: [0.16, 0.6, 0.18], seg: 10 }), cyl(0.05, 0.02, dkm, { axis: 'z', center: true, at: [0.1, 0.82, 0.18], seg: 10 }));
  // steering assembly: fork, front wheel, stem, bars (turned a little, as a hanging bike's are)
  const st = new THREE.Group(), rel = (p, z = 0) => [p[0] - H0[0], p[1] - H0[1], z], ax = new THREE.Vector3(H1[0] - H0[0], H1[1] - H0[1], 0).normalize();
  st.position.set(H0[0], H0[1], 0); st.quaternion.setFromAxisAngle(ax, o.steer ?? 0);
  const crown = [H0[0] + 0.05, H0[1] - 0.16];
  st.add(rod(rel(crown, -0.18), rel(crown, 0.18), 0.04, fm, { seg: 8 }));
  for (const s of [-1, 1]) st.add(tube([rel(crown, s * 0.17), rel([crown[0] + 0.2, crown[1] - 0.5], s * 0.17), rel(F, s * 0.17)], 0.032, fm, { seg: 8, radial: 8 }));
  const fw = wheel(); fw.position.set(...rel(F)); st.add(fw);
  const E = [2.86, 2.98]; st.add(rod(rel(H1), rel([H1[0] - 0.04, H1[1] + 0.14]), 0.05, blk, { seg: 10 }), rod(rel([H1[0] - 0.04, H1[1] + 0.12]), rel(E), 0.04, blk, { seg: 10 }));
  if (flat) { const hw = o.bar ?? 0.86;
    st.add(rod(rel(E, -hw), rel(E, hw), 0.034, dkm, { seg: 10 }));
    for (const s of [-1, 1]) { st.add(rod(rel(E, s * (hw - 0.38)), rel(E, s * (hw + 0.01)), 0.05, rub, { seg: 10 })); st.add(rod(rel([E[0] + 0.03, E[1] - 0.02], s * (hw - 0.45)), rel([E[0] + 0.24, E[1] - 0.1], s * (hw - 0.12)), 0.014, al, { seg: 6 }), box(0.1, 0.07, 0.1, blk, { at: rel([E[0] + 0.02, E[1] - 0.03], s * (hw - 0.47)), r: 0.015 })); }
  } else { const hw = o.bar ?? 0.66;
    for (const s of [-1, 1]) { st.add(pipe([rel(E, 0), rel(E, s * hw), rel([E[0] + 0.3, E[1] - 0.01], s * hw), rel([E[0] + 0.34, E[1] - 0.44], s * hw), rel([E[0] + 0.04, E[1] - 0.47], s * hw)], 0.036, blk, { bend: 0.15, radial: 8, seg: 28 }));
      st.add(box(0.14, 0.24, 0.08, blk, { at: rel([E[0] + 0.37, E[1] + 0.05], s * hw), r: 0.025, rot: [0, 0, -0.35] }), rod(rel([E[0] + 0.42, E[1] + 0.0], s * hw), rel([E[0] + 0.4, E[1] - 0.36], s * hw), 0.014, al, { seg: 6 })); } }
  g.add(st);
  return g;
}
/** Two bicycles hanging vertically by their front wheels from wall hooks. The wall is on the -X side of the footprint. */
function bikes(w, d) {
  const g = new THREE.Group(), xw = -w / 2 - 0.03, WL = 4.4, st = M('steel'), rub = M('rubberBlack');
  const specs = [{ z: -d / 2 + 0.6, top: 6.55, o: { color: 0x9b2f2a, steer: 0.14, crank: 0.5 } }, { z: d / 2 - 0.68, top: 6.25, o: { color: 0x2f4a3a, flat: true, tyre: 0.075, steer: -0.2, crank: 2.2 } }];
  for (const s of specs) {
    const b = bike(s.o); b.rotation.set(0, PI, PI / 2); b.position.set(xw, s.top - WL, s.z); g.add(b);
    const hy = s.top - 0.84;                                                   // hook: plate on the wall, rubber-coated arm beside the rim, tip turned up inside the wheel
    g.add(box(0.03, 0.5, 0.16, st, { at: [xw + 0.015, hy + 0.05, s.z + 0.1], r: 0.008 }));
    g.add(pipe([[xw + 0.02, hy, s.z + 0.1], [xw + 0.42, hy, s.z + 0.1], [xw + 0.42, hy, s.z - 0.1], [xw + 0.42, hy + 0.17, s.z - 0.1]], 0.024, rub, { bend: 0.07, radial: 8, seg: 24 }));
    g.add(box(0.02, 0.24, 0.22, rub, { at: [xw + 0.01, s.top - WL, s.z], cast: false }));                                     // scuff pad behind the rear tyre
  }
  return g;
}

// =====================================================================================================================
export function build(world) {
  const { D, groups } = world;

  // ---- office
  register('gdesk', (f, w, d) => glassDesk(w, d, f.h));
  register('taskchair', (f, w, d) => taskChair(w, d, f.h));
  register('ocab', (f, w, d) => turn(caseGoods(w, d, f.h, [{ cells: [{ type: 'doors' }] }], { mat: CREAM(), style: 'shaker', pull: 'barV', pullLen: 0.5, toe: 0.22, top: { t: 0.07, over: 0 }, pullMat: M('steel') }), PI));
  register('ochest', (f, w, d) => turn(caseGoods(w, d, f.h, [{ cells: [{ type: 'drawer' }, { type: 'drawer' }, { type: 'drawer' }, { type: 'drawer' }, { type: 'drawer' }] }], { mat: CREAM(), style: 'shaker', pull: 'bar', pullLen: 0.7, toe: 0.22, top: { t: 0.07, over: 0 }, pullMat: M('steel') }), PI));
  register('olamp', (f, w, d) => floorLamp(w, d, f.h));
  register('ocurtain', (f, w, d) => curtain(w, d, f.h));
  register('partition', (f, w, d) => partition(w, d, f.h));
  // The plan rectangle of the bookcase runs 1 ft into the built-in wood shelving at its far (+Z) end: stop it at the shelving face.
  register('obook', (f, w, d) => { const cut = f.id === 'obook' ? 1.03 : 0, L = d - cut, b = turn(bookcase(L, w, f.h, hash(f.id)), -PI / 2); b.position.z = -cut / 2; const g = new THREE.Group(); g.add(b); return g; });

  // ---- mechanicals
  register('mfurn', () => furnace());
  register('mwh', () => waterHeater());
  register('mwell', () => wellTank());
  register('msoft', () => softener());
  register('mbrine', (f, w, d) => brineTank(w, d, f.h));
  register('msalt', (f, w, d) => saltBags(w, d, f.h));

  // ---- storage
  // The east run's rectangle starts 0.6 ft inside the wall behind it (low plan-y end): trimmed there so nothing shows in the next room.
  register('woodshelf', (f, w, d) => w >= d ? woodShelf(w, d, f.h, hash(f.id)) : turn(woodShelf(d, w, f.h, hash(f.id), { trim1: f.id === 'bshelfW2' ? 0.62 : 0 }), PI / 2));
  register('steelshelf', (f, w, d) => w >= d ? steelShelf(w, d, f.h, hash(f.id)) : turn(steelShelf(d, w, f.h, hash(f.id)), PI / 2));
  register('bstorage', (f, w, d) => lowStorage(w, d, f.h, hash(f.id)));
  register('bikes', (f, w, d) => bikes(w, d));

  // ---- fixed finishes and services of the real room
  const U = envelope(); U.position.y = D.LZ; U.name = 'utility-envelope';
  groups.lower.add(U);
}

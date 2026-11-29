// Building envelope seen from outside: siding skin, trim, roofs, gables, cupola, front entry porch, covered back deck,
// hot tub, privacy screen (at the north end of the deck, beyond the tub), lower-level window wells, hardscape at the garage, yard fence.
//
// Sources: listing photos p00-p04, p54, p59-p65, the 22 Nov visit photos, the builder first-floor sheet and the roof truss
// layout (which gives the roof plan: hip at the north end, 31 ft rear deck gable, 28 ft front cross gable whose right
// slope runs on down over the 20 ft entry porch, garage gable with its ridge along plan y).
//
// Conventions: plan x, plan y (0 = back wall, 34 = front wall), height = world Y.  V(x, py, h) -> THREE (x, h, py).
// Everything that has to vanish in the roof-off view goes into `roof`; the rest into `site`.
import * as THREE from 'three';
import * as BGU from 'three/addons/utils/BufferGeometryUtils.js';
import { box, bx, pb, cyl, sphere, torus, lathe, tube, beam, rod, extrude, slab, loft, cushion, mesh } from './kit.js';
import M from './materials.js';

// ---------------------------------------------------------------------------------------------------------------------
// Datums
// ---------------------------------------------------------------------------------------------------------------------
const GRADE = -1.3, GZ = -0.65;
const HX0 = 0.5, HX1 = 54.02, HY0 = -0.03, HY1 = 33.85, HC = (HY0 + HY1) / 2;          // house outside faces (x0 = garage wall)
const GX0 = -40.02, GX1 = 0.5, GY0 = -4.92, GY1 = 46.16, GC = (GX0 + GX1) / 2;         // garage outside faces
const SK = 0.06;                       // siding skin thickness (the structure's window / door trim boards stand 0.04 proud of it)
const SOF = 8.95, FAS = 8.92, EAVE = 9.47;   // soffit level, fascia bottom, roof surface at the eave edge (same line all round)
const PM = 0.625, PG = 0.5, PD = 0.5;  // pitches: house 7.5/12, garage 6/12, rear deck gable 6/12
const OH = 1.5, OG = 1.25, RK = 1.0;   // eave overhangs (house, garage) and rake overhang
const RIDGE = EAVE + (HC - HY0 + OH) * PM;             // 21.0  house main ridge (top of shingles)
const RIDGE_G = EAVE + (GX1 - GC + OG) * PG;           // 20.2  garage ridge
const HIPX = HX1 + OH - (HC - HY0 + OH);               // x where the north hip meets the ridge
const XG = 24.7;                                       // front cross gable ridge (truss layout)
const XGF = 31.0;                                      // plan y of its gable face (3 ft behind the front wall)
const PX0 = 20.85, PX1 = XG + (RIDGE - EAVE) / PM;     // entry porch roof: eave edges (left, right = 43.14)
const XP = (PX0 + PX1) / 2;                            // porch ridge (32.0, on the door axis)
const PORCH_F = 41.85;                                 // porch front (outer face of the columns / gable)
const DKX0 = 6.3, DKX1 = 37.3, DKY = -12, DXC = (DKX0 + DKX1) / 2;   // rear deck
const DEX0 = DKX0 - 1, DEX1 = DKX1 + 1;                // deck roof eave edges
const RIDGE_D = EAVE + (DXC - DEX0) * PD;              // 17.7
const DECK_Y = -0.3, DECK_CEIL = 8.8;
// The listing and visit photos show a clear-span beam on two end posts; the plan data lists four posts (x = 6.3, 16.7, 26.7, 36.7).
const DECK_POSTS = [6.3, 36.7];
const STRING_LIGHTS = true;            // cafe lights from the deck beam out to two poles in the lawn (p02, p61)

const V = (x, py, h) => new THREE.Vector3(x, h, py);
const UP = new THREE.Vector3(0, 1, 0);

// roof plane height functions (top of shingles)
const hMF = (x, y) => RIDGE - PM * (y - HC), hMB = (x, y) => RIDGE - PM * (HC - y), hHip = x => RIDGE - PM * (x - HIPX);
const hGS = x => RIDGE_G - PG * (GC - x), hGN = x => RIDGE_G - PG * (x - GC);
const hXL = x => RIDGE - PM * (XG - x), hXR = x => RIDGE - PM * (x - XG);
const hPL = x => EAVE + PM * (x - PX0);
const hDL = x => EAVE + PD * (x - DEX0), hDR = x => EAVE + PD * (DEX1 - x);

let WH, SID, SIDF, SH, CONC, BLK, PINE, DECKB, slabSeed = 0;

// ---------------------------------------------------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------------------------------------------------
const rectMinus = (R, holes) => { let rs = [R]; for (const [hx0, hy0, hx1, hy1] of holes) { const o = []; for (const [a, b, c, d] of rs) { if (hx1 <= a || hx0 >= c || hy1 <= b || hy0 >= d) { o.push([a, b, c, d]); continue; }
  if (hy0 > b) o.push([a, b, c, hy0]); if (hy1 < d) o.push([a, hy1, c, d]); const yb = Math.max(b, hy0), yt = Math.min(d, hy1); if (hx0 > a) o.push([a, yb, hx0, yt]); if (hx1 < c) o.push([hx1, yb, c, yt]); } rs = o; } return rs; };

/** Thin layer on a wall face. axis 'y': face at plan y = c, u = x;  axis 'x': face at x = c, u = plan y.  out = +1 / -1. holes = [[u0,u1,v0,v1],...] */
function skinRect(g, axis, c, out, u0, u1, v0, v1, holes, mat, T = SK, o = {}) {
  for (const r of rectMinus([u0, v0, u1, v1], holes.map(h => [h[0], h[2], h[1], h[3]]))) {
    if (r[2] - r[0] < 0.01 || r[3] - r[1] < 0.01) continue;
    g.add(axis === 'y' ? bx(r[0], r[2], r[1], r[3], c, c + out * T, mat, o) : bx(c, c + out * T, r[1], r[3], r[0], r[2], mat, o));
  }
}
/** Vertical polygon (u, height) with thickness T on a wall face (gables, arches). */
function vwall(g, axis, c, out, pts, mat, T = SK, o = {}) {
  const m = extrude(pts, T, mat, o);
  if (axis === 'y') m.position.set(0, 0, out > 0 ? c : c - T); else { m.rotation.y = -Math.PI / 2; m.position.set(out > 0 ? c + T : c, 0, 0); }
  g.add(m); return m;
}
/** Extrude a 2D profile (x = `out` direction, y = up / perpendicular) along the straight line a -> b. */
function sweep(g, profile, a, b, out, mat, o = {}) {
  let z = b.clone().sub(a), L = z.length(); z.normalize(); let y = new THREE.Vector3().crossVectors(z, out), p0 = a;
  if (y.y < 0) { z.negate(); y.negate(); p0 = b; }
  const m = extrude(profile, L, mat, o); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(out.clone(), y, z)); m.position.copy(p0);
  g.add(m); return m;
}
/** Roof plane as a closed slab: `poly` = plan outline [[x, py],...], hf(x, py) = height of the shingle surface. Shingle courses run level. */
function roofSlab(g, poly, hf, o = {}) {
  const t = o.t ?? 0.45, c2 = poly.map(p => new THREE.Vector2(p[0], p[1])), ccw = THREE.ShapeUtils.area(c2) > 0;
  const tris = THREE.ShapeUtils.triangulateShape(c2, []), top = poly.map(p => V(p[0], p[1], hf(p[0], p[1])));
  const n = new THREE.Vector3(); { const [a, b, c] = tris[0]; n.crossVectors(top[b].clone().sub(top[a]), top[c].clone().sub(top[a])).normalize(); if (n.y < 0) n.negate(); }
  const e1 = new THREE.Vector3().crossVectors(UP, n); if (e1.lengthSq() < 1e-6) e1.set(1, 0, 0); e1.normalize(); const e2 = new THREE.Vector3().crossVectors(n, e1);
  const P = [], U = [], P2 = [], U2 = [], d = new THREE.Vector3(0, -t, 0);
  const push = (p, u, v) => { P.push(p.x, p.y, p.z); U.push(u, v); }, push2 = (p, u, v) => { P2.push(p.x, p.y, p.z); U2.push(u, v); };
  // The shingle texture repeats every TILE feet; to hide the grid each TILE-high band of courses gets its own sideways offset.
  const TILE = 5, seed = ++slabSeed, cut = (pl, sgn, lim) => { const out = []; for (let i = 0; i < pl.length; i++) { const a = pl[i], b = pl[(i + 1) % pl.length], da = sgn * (a.dot(e2) - lim), db = sgn * (b.dot(e2) - lim);
    if (da >= 0) out.push(a); if ((da > 0 && db < 0) || (da < 0 && db > 0)) out.push(a.clone().lerp(b, da / (da - db))); } return out; };
  for (let [a, b, c] of tris) {
    const nn = new THREE.Vector3().crossVectors(top[b].clone().sub(top[a]), top[c].clone().sub(top[a])); if (nn.y < 0) [b, c] = [c, b];
    const T3 = [top[a], top[b], top[c]], vs = T3.map(p => p.dot(e2)), k0 = Math.floor(Math.min(...vs) / TILE), k1 = Math.floor(Math.max(...vs) / TILE);
    for (let k = k0; k <= k1; k++) { const pl = cut(cut(T3, 1, k * TILE), -1, (k + 1) * TILE); if (pl.length < 3) continue;
      const sh = (Math.abs(Math.sin(k * 12.9898 + seed * 78.233) * 43758.5453) % 1) * TILE;
      for (let i = 1; i < pl.length - 1; i++) for (const p of [pl[0], pl[i], pl[i + 1]]) push(p, p.dot(e1) + sh, p.dot(e2)); }
    for (const i of [a, c, b]) { const q = top[i].clone().add(d); push2(q, q.x, q.z); }
  }
  for (let i = 0; i < top.length; i++) {
    let p = top[i], q = top[(i + 1) % top.length]; if (!ccw) [p, q] = [q, p];
    const pb_ = p.clone().add(d), qb = q.clone().add(d), L = p.distanceTo(q);
    for (const [v, u, w] of [[p, 0, 0], [q, L, 0], [qb, L, -t], [p, 0, 0], [qb, L, -t], [pb_, 0, -t]]) push(v, u, w);
  }
  const mk = (pp, uu, mat, cast) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uu, 2)); geo.computeVertexNormals(); g.add(mesh(geo, mat, { keepUV: true, cast })); };
  mk(P, U, o.mat || SH, true); mk(P2, U2, WH, false);
}
/** Horizontal eave: fascia, soffit back to the wall (`depth`), optional gutter. a, b = plan points on the eave edge, out = outward unit vector in plan. */
function eave(g, a, b, out, depth, o = {}) {
  const A = V(a[0], a[1], 0), B = V(b[0], b[1], 0), O = new THREE.Vector3(out[0], 0, out[1]);
  sweep(g, [[0, FAS], [0.08, FAS], [0.08, EAVE + 0.03], [0, EAVE + 0.03]], A, B, O, WH);
  if (depth > 0) sweep(g, [[-depth, FAS + 0.01], [0, FAS + 0.01], [0, FAS + 0.06], [-depth, FAS + 0.06]], A, B, O, WH);
  if (o.gutter !== false) { sweep(g, [[0.08, 9.1], [0.32, 9.1], [0.44, 9.27], [0.44, 9.45], [0.4, 9.45], [0.4, 9.3], [0.3, 9.15], [0.12, 9.15], [0.12, 9.45], [0.08, 9.45]], A, B, O, WH);
    const cap = [[0.08, 9.1], [0.32, 9.1], [0.44, 9.27], [0.44, 9.45], [0.08, 9.45]], d = B.clone().sub(A).normalize().multiplyScalar(0.03);
    sweep(g, cap, A, A.clone().add(d), O, WH); sweep(g, cap, B.clone().sub(d), B, O, WH); }
}
/** Gable rake: barge board, sloped soffit and rake frieze from the eave tip up to the apex, on a gable facing +/- plan y. */
function rake(g, tip, apex, wallY, out, o = {}) {
  const A = V(tip[0], wallY, tip[1]), B = V(apex[0], wallY, apex[1]), O = new THREE.Vector3(0, 0, out), rk = o.rk ?? RK;
  sweep(g, [[rk - 0.02, 0.05], [rk + 0.08, 0.05], [rk + 0.08, -0.62], [rk - 0.02, -0.62]], A, B, O, WH);
  sweep(g, [[0, -0.47], [rk, -0.47], [rk, -0.4], [0, -0.4]], A, B, O, WH);
  if (o.frieze !== false) sweep(g, [[0, -0.46], [SK + 0.05, -0.46], [SK + 0.05, -0.95], [0, -0.95]], A, B, O, WH);
}
/** Vertical board-and-batten battens over a gable panel: from yb up to the rake line top(u) on the face at plan y = c. */
function battens(g, c, out, u0, u1, yb, top, step = 1.0) {
  const n = Math.round((u1 - u0) / step);
  for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * i / n, yt = Math.min(top(u - 0.07), top(u + 0.07)); if (yt - yb < 0.12) continue;
    g.add(bx(u - 0.07, u + 0.07, yb, yt, c + out * SK, c + out * (SK + 0.045), SIDF)); }
}
function brackets(g, c, out, xs, y, mat = WH) { for (const x of xs) { g.add(bx(x - 0.11, x + 0.11, y - 0.42, y, c + out * SK, c + out * (SK + 0.34), mat));
  g.add(bx(x - 0.11, x + 0.11, y - 0.62, y - 0.42, c + out * SK, c + out * (SK + 0.16), mat)); } }

// ---------------------------------------------------------------------------------------------------------------------
export function build(world) {
  const { D, groups } = world, site = groups.site, roof = groups.roof;
  WH = M('trim'); SID = M('siding'); SIDF = M.tint('siding', 0xc9c9c4, { normal: 0 }); SH = M('roof'); BLK = M('blackMetal'); slabSeed = 0;
  PINE = M.tex('hinoki_planks', { tile: 4, color: new THREE.Color(1.6, 1.3, 0.85), rough: 0.5, k: 'pine' });   // porch / deck ceilings: honey-coloured knotty T&G (the stock cedar tint reads dark red under a roof)
  DECKB = M.tint('deckBoard', 0xb48672);                 // decking, a little lighter than the stock tint: the boards are weathered and always seen in shade
  CONC = M.tex('concrete_floor_02', { tile: 10, color: new THREE.Color(2.3, 2.3, 2.25), rough: 1, normal: 0.8, k: 'foundation' });   // parged foundation: the stock concreteRaw reads almost black outdoors
  const ops = D.openings.filter(o => o.ext);
  shell(site, ops);
  windowWells(site, ops);
  roofs(roof);
  gables(roof, ops);
  cupola(roof);
  porch(site, roof);
  deck(site, roof);
  const tub = D.fixed.find(f => f.c === 'hottub') || { x0: 27.5, y0: -8.5, x1: 35, y1: -1, z0: -0.3, z1: 2.9 };
  site.add(hotTub(tub));
  const scr = D.fixed.find(f => f.c === 'cedar') || { x0: 36.85, y0: -11.4, x1: 37.15, y1: -0.5, z0: -0.3, z1: 6 };
  privacyScreen(site, scr, (tub.x0 + tub.x1) / 2);
  hardscape(site);
  fence(site);
  details(site, roof);
}

// ---------------------------------------------------------------------------------------------------------------------
// 1. Siding skin, corner boards, frieze, water table, foundation band
// ---------------------------------------------------------------------------------------------------------------------
function holeOf(o) {
  const h = o.o === 'h', a = h ? o.x0 : o.y0, b = h ? o.x1 : o.y1, sill = o.sill ?? (o.lv === 'garage' ? GZ : 0);
  if (o.kind === 'window') return [a, b, sill, o.head];
  if (o.kind === 'extdoor' && o.lv === 'garage') return [a - 0.2, b + 0.2, sill - 1, o.head + 0.3];          // man door: the structure's frame sits flush with the skin
  return [a, b, sill - 1, o.head];
}
function shell(g, ops) {
  const near = (a, b) => Math.abs(a - b) < 0.12;
  const faces = [
    // id, axis, c, out, u0, u1, floor (bottom of siding), filter
    ['hf', 'y', HY1, 1, HX0, HX1, -0.9, o => o.lv === 'main' && o.o === 'h' && near(o.y1, HY1)],
    ['hb', 'y', HY0, -1, HX0, HX1, -0.9, o => o.lv === 'main' && o.o === 'h' && near(o.y0, HY0)],
    ['hn', 'x', HX1, 1, HY0, HY1, -0.9, o => o.lv === 'main' && o.o === 'v' && near(o.x1, HX1)],
    ['gf', 'y', GY1, 1, GX0, GX1, GZ, o => o.lv === 'garage' && o.o === 'h' && near(o.y1, GY1)],
    ['gb', 'y', GY0, -1, GX0, GX1, GZ, o => o.lv === 'garage' && o.o === 'h' && near(o.y0, GY0)],
    ['gs', 'x', GX0, -1, GY0, GY1, GZ, o => o.lv === 'garage' && o.o === 'v' && near(o.x0, GX0)],
    ['gn1', 'x', GX1, 1, GY0, HY0, GZ, () => false],
    ['gn2', 'x', GX1, 1, HY1, GY1, GZ, () => false],
  ];
  for (const [id, axis, c, out, u0, u1, fl, f] of faces) {
    const list = ops.filter(f), holes = list.map(holeOf);
    skinRect(g, axis, c, out, u0, u1, fl, SOF, holes, SID);
    // trim bands are interrupted at doors (door trim boards run to the floor) and where the porch / deck roofs meet the wall
    const doorGaps = list.filter(o => o.kind !== 'window').map(o => { const h = holeOf(o); return [h[0] - 0.42, h[1] + 0.42, -9, 99]; });
    const fz = id === 'hf' ? [[21.5, 42.6, -9, 99]] : [];
    if (id !== 'gf' && id !== 'gb') skinRect(g, axis, c, out, u0, u1, SOF - 0.5, SOF, fz, WH, SK + 0.045);                                 // frieze under the soffit (eave walls only)
    if (id[0] === 'h') {                                                                                                                   // white skirt board with a drip cap at the floor line
      const st = id === 'hf' ? 0.2 : SK + 0.05;                                                                                            // (front: the floor framing's rim stands 0.15 ft proud of the wall)
      skinRect(g, axis, c, out, u0, u1, fl, 0, [], WH, st);
      skinRect(g, axis, c, out, u0, u1, 0, 0.06, doorGaps, WH, st + 0.05);
    }
    const ft = id === 'hf' ? 0.4 : 0.03;                                                                                                     // the lower-level front wall stands 0.34 ft proud of the main wall
    skinRect(g, axis, c, out, u0 - (id[0] === 'g' && axis === 'y' ? 0.03 : 0), u1 + (axis === 'y' ? 0.03 : 0), GRADE - 0.5, fl, [], CONC, ft, { cast: false });
  }
  // corner boards (outside corners) and inside-corner trims at the garage / house junction
  const cb = (x, y, sx, sy, fl) => { g.add(pb(Math.min(x, x - sx * 0.4), Math.min(y, y + sy * 0.1), Math.max(x, x - sx * 0.4), Math.max(y, y + sy * 0.1), fl, SOF, WH));
    g.add(pb(Math.min(x, x + sx * 0.1), Math.min(y + sy * 0.1, y - sy * 0.4), Math.max(x, x + sx * 0.1), Math.max(y + sy * 0.1, y - sy * 0.4), fl, SOF, WH)); };
  cb(HX1, HY1, 1, 1, -0.9); cb(HX1, HY0, 1, -1, -0.9); cb(GX0, GY1, -1, 1, GZ); cb(GX0, GY0, -1, -1, GZ); cb(GX1, GY1, 1, 1, GZ); cb(GX1, GY0, 1, -1, GZ);
  g.add(pb(HX0, HY1, HX0 + 0.14, HY1 + 0.14, -0.9, SOF, WH), pb(HX0, HY0 - 0.14, HX0 + 0.14, HY0, -0.9, SOF, WH));
  // man-door casings (white boards around the structure's door frames)
  for (const o of ops.filter(o => o.kind === 'extdoor' && o.lv === 'garage')) {
    const h = o.o === 'h', a = (h ? o.x0 : o.y0) - 0.2, b = (h ? o.x1 : o.y1) + 0.2, hd = o.head + 0.3;
    const c = h ? GY0 : GX0, P = (u0, u1, y0, y1) => g.add(h ? bx(u0, u1, y0, y1, c, c - 0.11, WH) : bx(c, c - 0.11, y0, y1, u0, u1, WH));
    P(a - 0.3, a, GZ, hd + 0.3); P(b, b + 0.3, GZ, hd + 0.3); P(a - 0.36, b + 0.36, hd, hd + 0.36);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// 7. Lower-level egress window wells (north end): timber-framed pits
// ---------------------------------------------------------------------------------------------------------------------
function windowWells(g, ops) {
  const timber = M.tint('framing', 0xa39480, { rough: 1 }), gravel = M.tex('stony_dirt_path', { tile: 5, color: 0xb9b4aa, rough: 1 });
  const wins = ops.filter(o => o.lv === 'lower' && o.kind === 'window'), FL = -8.2, TOP = GRADE + 0.5, XI = HX1 + 0.03, XO = 58.1, TT = 0.55;
  // concrete foundation face on the house side, holed for the windows (the whole north wall below grade is cheap to cover)
  skinRect(g, 'x', 53.88, 1, HY0, HY1, FL - 0.4, GRADE + 0.02, wins.map(o => [o.y0, o.y1, o.sill, o.head]), CONC, XI - 53.88 - 0.006, { cast: false });
  for (const o of wins) {
    const y0 = o.y0 - 1, y1 = o.y1 + 1, n = Math.round((TOP - FL) / 0.5);
    g.add(pb(XI, y0 - TT, XO + TT, y1 + TT, FL - 0.3, FL, gravel, { cast: false }));
    for (let i = 0; i < n; i++) {
      const h0 = FL + i * 0.5, h1 = h0 + 0.5, s = i % 2 ? 0.035 : 0;                                   // courses overlap alternately at the corners, like stacked landscape timbers
      g.add(pb(XO, y0 - (i % 2 ? TT : 0), XO + TT - s, y1 + (i % 2 ? TT : 0), h0 + 0.012, h1, timber, { r: 0.02, grain: 'x' }));
      g.add(pb(XI, y0 - TT + s, XO + (i % 2 ? 0 : TT), y0, h0 + 0.012, h1, timber, { r: 0.02 }));
      g.add(pb(XI, y1, XO + (i % 2 ? 0 : TT), y1 + TT - s, h0 + 0.012, h1, timber, { r: 0.02 }));
    }
    // steel spikes / rebar pins (heads) on the top course and a galvanized egress ladder on the outer wall
    for (const yy of [y0 + 0.4, (y0 + y1) / 2, y1 - 0.4]) g.add(cyl(0.035, 0.02, M('zinc'), { at: [XO + TT / 2, TOP, yy], seg: 8, cast: false }));
    const lx = XO - 0.12, ly = (y0 + y1) / 2;
    for (const s of [-0.6, 0.6]) g.add(rod([lx, FL + 0.3, ly + s], [lx, TOP - 0.3, ly + s], 0.03, M('zinc'), { seg: 8 }));
    for (let h = FL + 1; h < TOP - 0.4; h += 1) g.add(rod([lx, h, ly - 0.6], [lx, h, ly + 0.6], 0.025, M('zinc'), { seg: 8 }));
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// 2. Roofs
// ---------------------------------------------------------------------------------------------------------------------
function roofs(g) {
  const EF = HY1 + OH, EB = HY0 - OH, EN = HX1 + OH, GE = GX1 + OG, GW = GX0 - OG, GF = GY1 + RK, GB = GY0 - RK;
  const vy = (RIDGE - RIDGE_G) / PM, XA = GC + 1.26;          // where the house roof dies on the garage ridge (small hip end)
  // house main roof: hip at the north end, valleys onto the garage roof at the south end
  roofSlab(g, [[GE, EF], [EN, EF], [HIPX, HC], [XA, HC], [GC, HC + vy]], hMF);
  roofSlab(g, [[GE, EB], [GC, HC - vy], [XA, HC], [HIPX, HC], [EN, EB]], hMB);
  roofSlab(g, [[EN, EF], [EN, EB], [HIPX, HC]], hHip);
  roofSlab(g, [[GC, HC + vy], [GC, HC - vy], [XA, HC]], x => RIDGE - (RIDGE - RIDGE_G) / (XA - GC) * (XA - x));
  // garage gable roof (ridge along plan y)
  roofSlab(g, [[GW, GB], [GW, GF], [GC, GF], [GC, GB]], hGS);
  roofSlab(g, [[GC, GF], [GE, GF], [GE, EF], [GC, HC + vy]], hGN);
  roofSlab(g, [[GC, HC - vy], [GE, EB], [GE, GB], [GC, GB]], hGN);
  // front cross gable; its right slope carries on down over the entry porch
  const XR = XGF + RK, PR = PORCH_F + RK;
  roofSlab(g, [[XG, HC], [XG, XR], [XG - (XR - HC), XR]], hXL);
  roofSlab(g, [[XG, HC], [PX1, EF], [PX1, PR], [XP, PR], [XP, XR], [XG, XR]], hXR);
  roofSlab(g, [[PX0, PR], [XP, PR], [XP, XGF], [PX0 + (EF - XGF), XGF], [PX0, EF]], hPL);
  // rear deck gable
  const dv = HC - (RIDGE - RIDGE_D) / PM, DR = DKY - RK;
  roofSlab(g, [[DEX0, DR], [DXC, DR], [DXC, dv], [DEX0, EB]], hDL);
  roofSlab(g, [[DXC, DR], [DEX1, DR], [DEX1, EB], [DXC, dv]], hDR);

  // eaves: fascia + soffit + gutter
  eave(g, [GE, EF], [PX0, EF], [0, 1], OH); eave(g, [PX1, EF], [EN + 0.08, EF], [0, 1], OH);          // house front
  eave(g, [EN, EB - 0.08], [EN, EF + 0.08], [1, 0], OH);                                              // north
  eave(g, [GE, EB], [DEX0, EB], [0, -1], OH); eave(g, [DEX1, EB], [EN + 0.08, EB], [0, -1], OH);      // back
  eave(g, [GW, GB], [GW, GF], [-1, 0], OG);                                                           // garage south
  eave(g, [GE, EF], [GE, GF], [1, 0], OG); eave(g, [GE, GB], [GE, EB], [1, 0], OG);                   // garage north (exposed ends)
  eave(g, [PX0, EF], [PX0, PR], [-1, 0], 1.0); eave(g, [PX1, EF], [PX1, PR], [1, 0], PX1 - 42.2);     // porch
  eave(g, [DEX0, DR], [DEX0, EB], [-1, 0], 1.0); eave(g, [DEX1, DR], [DEX1, EB], [1, 0], 1.0);        // deck
  // rakes
  rake(g, [GW, EAVE], [GC, RIDGE_G], GY1, 1); rake(g, [GE, EAVE], [GC, RIDGE_G], GY1, 1);
  rake(g, [GW, EAVE], [GC, RIDGE_G], GY0, -1); rake(g, [GE, EAVE], [GC, RIDGE_G], GY0, -1);
  rake(g, [XG - (XR - HC), hXL(XG - (XR - HC))], [XG, RIDGE], XGF, 1); rake(g, [XP, hXR(XP)], [XG, RIDGE], XGF, 1);
  rake(g, [PX0, EAVE], [XP, hPL(XP)], PORCH_F, 1); rake(g, [PX1, EAVE], [XP, hPL(XP)], PORCH_F, 1);
  rake(g, [DEX0, EAVE], [DXC, RIDGE_D], DKY, -1); rake(g, [DEX1, EAVE], [DXC, RIDGE_D], DKY, -1);
  // boxed eave returns at the gable corners
  const ret = (x, wy, out, sx) => { const y0 = wy + out * (RK - 0.02), y1 = wy + out * (RK + 0.08);
    g.add(pb(Math.min(x, x - sx * 1.6), Math.min(y0, y1), Math.max(x, x - sx * 1.6), Math.max(y0, y1), FAS, EAVE - 0.5, WH));
    g.add(pb(Math.min(x, x - sx * 1.6), Math.min(wy, y1), Math.max(x, x - sx * 1.6), Math.max(wy, y1), FAS, FAS + 0.06, WH)); };
  ret(GW, GY1, 1, -1); ret(GE, GY1, 1, 1); ret(GW, GY0, -1, -1); ret(GE, GY0, -1, 1); ret(PX0, PORCH_F, 1, -1); ret(PX1, PORCH_F, 1, 1); ret(DEX0, DKY, -1, -1); ret(DEX1, DKY, -1, 1);
  // ridge / hip caps (a slightly raised shingle strip) and plumbing vents
  const cap = (a, b) => g.add(beam([a.x, a.y + 0.02, a.z], [b.x, b.y + 0.02, b.z], 0.7, 0.07, M.tint('roof', 0x5c5e64), { cast: false }));
  cap(V(XA, HC, RIDGE), V(HIPX, HC, RIDGE)); cap(V(GC, GB, RIDGE_G), V(GC, GF, RIDGE_G)); cap(V(HIPX, HC, RIDGE), V(EN, EF, EAVE)); cap(V(HIPX, HC, RIDGE), V(EN, EB, EAVE));
  cap(V(XG, HC + 1, RIDGE), V(XG, XR, RIDGE)); cap(V(XP, XR, hPL(XP)), V(XP, PR, hPL(XP))); cap(V(DXC, DR, RIDGE_D), V(DXC, dv - 0.6, RIDGE_D));
  for (const [x, y] of [[44, 9], [14.5, 25], [-16, 22]]) { const h = x < GX1 ? hGN(x) : y > HC ? hMF(x, y) : hMB(x, y); g.add(cyl(0.09, 1.0, M.paint(0x2a2b2d, { rough: 0.7 }), { at: [x, h - 0.2, y], seg: 10 })); }
}

// ---------------------------------------------------------------------------------------------------------------------
// Gable walls above the plates (siding, belly bands with brackets, board-and-batten peaks)
// ---------------------------------------------------------------------------------------------------------------------
function gables(g, ops) {
  const u = 0.25;   // gable skins stop this far below the shingle surface (inside the roof slab)
  // garage front: lap siding to a belly band, board-and-batten above; the tall centre door runs up into the gable
  const big = ops.find(o => o.lv === 'garage' && o.kind === 'overhead' && o.head > SOF + 0.1), BG = 15.45, bx0 = GC - (RIDGE_G - u - BG) / PG, bx1 = GC + (RIDGE_G - u - BG) / PG;
  const base = big ? [[GX0, SOF], [big.x0, SOF], [big.x0, big.head], [big.x1, big.head], [big.x1, SOF], [GX1, SOF]] : [[GX0, SOF], [GX1, SOF]];
  vwall(g, 'y', GY1, 1, [...base, [GX1, hGN(GX1) - u], [bx1, BG], [bx0, BG], [GX0, hGS(GX0) - u]], SID);
  vwall(g, 'y', GY1, 1, [[bx0, BG], [bx1, BG], [GC, RIDGE_G - u]], SIDF);
  battens(g, GY1, 1, bx0 + 0.55, bx1 - 0.55, BG, x => (x < GC ? hGS(x) : hGN(x)) - 0.5);
  g.add(bx(GC - 8.7, GC + 8.7, BG - 0.25, BG + 0.25, GY1, GY1 + SK + 0.1, WH), bx(GC - 8.9, GC + 8.9, BG + 0.25, BG + 0.33, GY1, GY1 + SK + 0.3, WH));
  brackets(g, GY1, 1, [-7.4, -4.45, -1.5, 1.5, 4.45, 7.4].map(d => GC + d), BG - 0.25);
  // garage back: plain lap siding
  vwall(g, 'y', GY0, -1, [[GX0, SOF], [GX1, SOF], [GX1, hGN(GX1) - u], [GC, RIDGE_G - u], [GX0, hGS(GX0) - u]], SID);
  // front cross gable (face 3 ft behind the front wall, standing on the main roof and the porch roof)
  { const BX = 16.95, x0 = XG - (RIDGE - u - BX) / PM, x1 = XG + (RIDGE - u - BX) / PM, xl = XG - (XGF + RK - HC) + 0.9, yb = hMF(0, XGF) - 0.32;
    vwall(g, 'y', XGF, 1, [[xl, yb], [PX0 + (HY1 + OH - XGF), yb], [XP + 0.2, hPL(XP) - 0.2], [x1, BX], [x0, BX]], SID);
    vwall(g, 'y', XGF, 1, [[x0, BX], [x1, BX], [XG, RIDGE - u]], SIDF);
    battens(g, XGF, 1, x0 + 0.5, x1 - 0.5, BX, x => (x < XG ? hXL(x) : hXR(x)) - 0.5);
    g.add(bx(XG - 5.6, XG + 5.6, BX - 0.25, BX + 0.25, XGF, XGF + SK + 0.1, WH), bx(XG - 5.8, XG + 5.8, BX + 0.25, BX + 0.33, XGF, XGF + SK + 0.3, WH));
    brackets(g, XGF, 1, [-4.4, -2.2, 0, 2.2, 4.4].map(d => XG + d), BX - 0.25); }
  // rear deck gable: lap siding above the beam
  vwall(g, 'y', DKY, -1, [[DKX0, 8.98], [DKX1, 8.98], [DKX1, hDR(DKX1) - u], [DXC, RIDGE_D - u], [DKX0, hDL(DKX0) - u]], SID);
  g.add(bx(DKX0, DKX1, 8.98, 9.4, DKY, DKY - SK - 0.05, WH));
}

// ---------------------------------------------------------------------------------------------------------------------
// Cupola: white base and lantern with arched lites, copper bell roof, finial and weathervane (visit photo 1122_115244)
// ---------------------------------------------------------------------------------------------------------------------
function cupola(g) {
  const cx = 4.0, cz = HC, y0 = RIDGE, cu = M.paint(0xd98a4e, { rough: 0.38, metal: 1 }), q = new THREE.Group(); q.position.set(cx, 0, cz);
  const S = 1.32;                                                              // half width of the body
  q.add(box(2 * S, 2.6, 2 * S, WH, { at: [0, y0 - 1.3 + 1.15, 0] }));           // saddle base (straddles the ridge)
  q.add(box(2 * S + 0.2, 0.12, 2 * S + 0.2, WH, { at: [0, y0 + 1.21, 0] }));    // sill moulding
  const wy0 = y0 + 1.27, wh = 1.45;
  q.add(box(2 * S - 0.5, wh, 2 * S - 0.5, M.paint(0x20262b, { rough: 0.2, metal: 0.3 }), { at: [0, wy0 + wh / 2, 0], cast: false }));   // dark interior behind the glass
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) q.add(box(0.26, wh, 0.26, WH, { at: [sx * (S - 0.13), wy0 + wh / 2, sz * (S - 0.13)] }));
  for (let k = 0; k < 4; k++) { const f = new THREE.Group(); f.rotation.y = k * Math.PI / 2;
    const w = 2 * S - 0.52, arch = [[-w / 2, 0], [w / 2, 0], [w / 2, wh], [-w / 2, wh]], hole = []; const n = 14, hw = w / 2 - 0.14;
    hole.push([-hw, 0.14], [hw, 0.14]); for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; hole.push([hw * Math.cos(a), wh - 0.5 + 0.32 * Math.sin(a)]); }
    const fr = extrude(arch, 0.08, WH, { holes: [hole], at: [0, wy0, S - 0.1] }); f.add(fr);
    f.add(box(0.05, wh - 0.3, 0.05, WH, { at: [-hw / 3, wy0 + wh / 2 - 0.05, S - 0.07], cast: false }), box(0.05, wh - 0.3, 0.05, WH, { at: [hw / 3, wy0 + wh / 2 - 0.05, S - 0.07], cast: false }), box(2 * hw, 0.05, 0.05, WH, { at: [0, wy0 + wh * 0.5, S - 0.07], cast: false }));
    f.add(box(2 * hw, wh - 0.3, 0.02, M('glass'), { at: [0, wy0 + wh / 2, S - 0.08], cast: false, noAO: true }));
    q.add(f); }
  const cy = wy0 + wh;
  q.add(box(2 * S + 0.3, 0.14, 2 * S + 0.3, WH, { at: [0, cy + 0.07, 0] }), box(2 * S + 0.62, 0.12, 2 * S + 0.62, WH, { at: [0, cy + 0.2, 0] }));
  // concave ("bell") copper roof
  const prof = [[S + 0.36, 0], [S + 0.3, 0.06], [1.18, 0.34], [0.86, 0.72], [0.62, 1.15], [0.47, 1.6], [0.36, 1.95], [0.2, 2.12], [0.02, 2.18]];
  const rings = prof.map(([r, h]) => [[r, cy + 0.26 + h, r], [-r, cy + 0.26 + h, r], [-r, cy + 0.26 + h, -r], [r, cy + 0.26 + h, -r]]);
  q.add(loft(rings, cu, { closed: true, crease: 0.5 }));
  const ty = cy + 0.26 + 2.18;
  q.add(cyl(0.07, 0.2, cu, { at: [0, ty - 0.05, 0], seg: 12 }), sphere(0.2, cu, { at: [0, ty + 0.3, 0], seg: 16, hseg: 12 }), cyl(0.05, 0.22, cu, { at: [0, ty + 0.45, 0], seg: 10 }));
  const br = M.paint(0xb99548, { rough: 0.35, metal: 1 });
  q.add(rod([0, ty + 0.5, 0], [0, ty + 1.75, 0], 0.022, br, { seg: 8 }));
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { q.add(rod([0, ty + 0.95, 0], [dx * 0.5, ty + 0.95, dz * 0.5], 0.014, br, { seg: 6 }), sphere(0.045, br, { at: [dx * 0.52, ty + 0.95, dz * 0.52], seg: 8, hseg: 6 })); }
  q.add(sphere(0.07, br, { at: [0, ty + 1.12, 0], seg: 10, hseg: 8 }));
  // arrow + bird silhouette (no lettering)
  const vane = new THREE.Group(); vane.position.set(0, ty + 1.42, 0); vane.rotation.y = 0.5;
  vane.add(rod([-0.75, 0, 0], [0.7, 0, 0], 0.014, br, { seg: 6 }));
  vane.add(extrude([[0.7, 0.1], [0.98, 0], [0.7, -0.1]], 0.016, br, { at: [0, 0, -0.008] }), extrude([[-0.75, 0], [-0.98, 0.16], [-0.8, 0.16], [-0.6, 0], [-0.8, -0.16], [-0.98, -0.16]], 0.016, br, { at: [0, 0, -0.008] }));
  vane.add(extrude([[-0.3, 0.03], [-0.42, 0.3], [-0.22, 0.22], [-0.08, 0.34], [0.1, 0.3], [0.2, 0.44], [0.32, 0.4], [0.27, 0.3], [0.36, 0.26], [0.24, 0.2], [0.12, 0.03]], 0.016, br, { at: [0, 0, -0.008] }));
  q.add(vane); g.add(q);
}

// ---------------------------------------------------------------------------------------------------------------------
// 3. Front entry porch
// ---------------------------------------------------------------------------------------------------------------------
function porch(site, roof) {
  const FL = -0.15, X0 = 21.6, X1 = 42.5, YF = 42.2, cxp = 32.05, deckB = DECKB, dark = M.paint(0x1c1b1a, { rough: 1 });
  // floor: reddish-brown boards (as in p04 / 1122_115707) with a picture-frame border on a white skirt
  site.add(pb(X0 + 0.45, HY1 + SK, X1 - 0.45, YF - 0.45, FL - 0.09, FL, deckB, { grain: 'x' }));
  site.add(pb(X0, YF - 0.45, X1, YF, FL - 0.09, FL, deckB, { grain: 'x', r: 0.012 }), pb(X0, HY1 + SK, X0 + 0.45, YF - 0.45, FL - 0.09, FL, deckB, { r: 0.012 }), pb(X1 - 0.45, HY1 + SK, X1, YF - 0.45, FL - 0.09, FL, deckB, { r: 0.012 }));
  site.add(pb(X0 + 0.06, HY1 + 0.4, X1 - 0.06, YF - 0.06, GRADE - 0.3, FL - 0.09, dark, { cast: false }));
  for (const [a, b, c, d] of [[X0 + 0.04, YF - 0.12, X1 - 0.04, YF - 0.04], [X0 + 0.04, HY1 + 0.4, X0 + 0.12, YF - 0.04], [X1 - 0.12, HY1 + 0.4, X1 - 0.04, YF - 0.04]]) site.add(pb(a, b, c, d, GRADE - 0.3, FL - 0.09, WH));
  // one wide step
  const sx0 = cxp - 4.2, sx1 = cxp + 4.2, sy1 = YF + 1.25, st = -0.68;
  site.add(pb(sx0, YF - 0.04, sx1, sy1, st - 0.09, st, deckB, { grain: 'x', r: 0.012 }), pb(sx0 + 0.05, YF - 0.04, sx1 - 0.05, sy1 - 0.06, GRADE - 0.3, st - 0.09, WH));
  // columns: two pairs, square, with plinth and cap blocks
  const colTop = 7.6, cw = 0.85;
  for (const dx of [-9.8, -8.2, 8.2, 9.8]) { const x = cxp + dx, y = PORCH_F - cw / 2 - 0.05;
    site.add(box(cw, colTop - FL, cw, WH, { at: [x, (colTop + FL) / 2, y], r: 0.02 }));
    site.add(box(cw + 0.22, 0.55, cw + 0.22, WH, { at: [x, FL + 0.275, y], r: 0.02 }), box(cw + 0.12, 0.1, cw + 0.12, WH, { at: [x, FL + 0.62, y], r: 0.02 }));
    roof.add(box(cw + 0.2, 0.24, cw + 0.2, WH, { at: [x, colTop - 0.12, y], r: 0.02 }), box(cw + 0.1, 0.1, cw + 0.1, WH, { at: [x, colTop - 0.3, y], r: 0.02 })); }
  // gable front: white structural core with the big segmental arch, lap siding, belly band with brackets, board-and-batten peak
  const xa0 = cxp - 7.8, xa1 = cxp + 7.8, rise = 2.5, R = (7.8 * 7.8 + rise * rise) / (2 * rise), cy = colTop + rise - R, n = 28;
  const arc = (rad, lo) => { const pts = [], hw = Math.sqrt(Math.max(0, rad * rad - (lo - cy) * (lo - cy))); for (let i = 0; i <= n; i++) { const x = -hw + 2 * hw * i / n; pts.push([cxp + x, cy + Math.sqrt(Math.max(0, rad * rad - x * x))]); } return pts; };
  const xl = 21.85, xr = 42.25, tl = hPL(xl) - 0.25, tr = hXR(xr) - 0.25, ap = hPL(XP) - 0.25;
  vwall(roof, 'y', PORCH_F - 0.5, 1, [[xl, colTop], ...arc(R, colTop), [xr, colTop], [xr, tr], [XP, ap], [xl, tl]], WH, 0.5);
  const BP = 12.5, bl = PX0 + (BP + 0.25 - EAVE) / PM, brr = XG + (RIDGE - 0.25 - BP) / PM, outer = arc(R + 0.6, SOF);
  vwall(roof, 'y', PORCH_F, 1, [[xl, SOF], ...outer, [xr, SOF], [xr, tr], [brr, BP], [bl, BP], [xl, tl]], SID);
  vwall(roof, 'y', PORCH_F, 1, [[bl, BP], [brr, BP], [XP, ap]], SIDF);
  battens(roof, PORCH_F, 1, bl + 0.6, brr - 0.6, BP, x => (x < XP ? hPL(x) : hXR(x)) - 0.5);
  roof.add(bx(XP - 4.7, XP + 4.7, BP - 0.25, BP + 0.25, PORCH_F, PORCH_F + SK + 0.1, WH), bx(XP - 4.9, XP + 4.9, BP + 0.25, BP + 0.33, PORCH_F, PORCH_F + SK + 0.3, WH));
  brackets(roof, PORCH_F, 1, [-3.9, -1.95, 0, 1.95, 3.9].map(d => XP + d), BP - 0.25);
  // side beams back to the house and the wall above the plate under the vault
  for (const x of [xl + 0.42, xr - 0.42]) roof.add(pb(x - 0.4, HY1 + SK, x + 0.4, PORCH_F - 0.5, colTop, SOF + 0.05, WH));
  const vl = 8.4, vp = 11.7, vh = x => vl + (vp - vl) * (1 - Math.abs(x - cxp) / (cxp - xl - 0.8));
  vwall(roof, 'y', HY1, 1, [[xl + 0.8, SOF - 0.02], [xr - 0.8, SOF - 0.02], [xr - 0.8, vl + 0.1], [cxp, vp + 0.1], [xl + 0.8, vl + 0.1]], SID);
  // clear-coated tongue-and-groove vault, boards running front to back (over-bright tint: the vault only ever sees the ground half of the sky probe)
  const cedar = M.tex('hinoki_planks', { tile: 4, color: new THREE.Color(3.2, 2.5, 1.55), rough: 0.5, k: 'pine-porch' }), run = cxp - xl - 0.8, sl = Math.atan2(vp - vl, run), Ls = Math.hypot(run, vp - vl), d = PORCH_F - 0.5 - HY1;
  for (const s of [-1, 1]) { roof.add(box(Ls, 0.07, d, cedar, { at: [cxp + s * run / 2, (vl + vp) / 2 + 0.035, HY1 + d / 2], rot: [0, 0, -s * sl], grain: 'x' }));
    roof.add(beam([cxp + s * run, vl - 0.2, HY1 + SK + 0.035], [cxp, vp - 0.2, HY1 + SK + 0.035], 0.07, 0.42, WH, { cast: false })); }                     // white trim where the vault meets the wall
  for (const s of [-1, 1]) for (const yy of [HY1 + 2.6, HY1 + 5.6]) { const x = cxp + s * 4.6; roof.add(cyl(0.2, 0.03, WH, { at: [x, vh(x) - 0.03, yy], seg: 16, cast: false }), cyl(0.14, 0.02, M('light'), { at: [x, vh(x) - 0.045, yy], seg: 16, cast: false })); }
  // hanging lantern: black wire-cage pendant with candle lamps
  const L = new THREE.Group(); L.position.set(cxp, 0, HY1 + 4.4);
  L.add(cyl(0.2, 0.06, BLK, { at: [0, vp - 0.1, 0], seg: 14 }));
  for (let y = vp - 0.1; y > 10.45; y -= 0.16) L.add(torus(0.045, 0.012, BLK, { at: [0, y - 0.08, 0], rot: [0, (Math.round(y * 100) % 2) * Math.PI / 2 + 0.4, 0], seg: 10, rseg: 5, cast: false }));
  const lc = 9.45, ribs = 8;
  for (let i = 0; i < ribs; i++) { const a = i / ribs * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    L.add(tube([[0.05 * c, lc + 0.95, 0.05 * s], [0.2 * c, lc + 0.82, 0.2 * s], [0.5 * c, lc + 0.3, 0.5 * s], [0.56 * c, lc - 0.1, 0.56 * s], [0.36 * c, lc - 0.6, 0.36 * s], [0.06 * c, lc - 0.9, 0.06 * s]], 0.016, BLK, { seg: 16, radial: 5 })); }
  L.add(torus(0.56, 0.016, BLK, { axis: 'y', at: [0, lc - 0.08, 0], seg: 28, rseg: 5 }), torus(0.3, 0.014, BLK, { axis: 'y', at: [0, lc + 0.68, 0], seg: 20, rseg: 5 }), sphere(0.07, BLK, { at: [0, lc - 0.95, 0], seg: 10, hseg: 8 }), cyl(0.06, 0.1, BLK, { at: [0, lc + 0.92, 0], seg: 10 }));
  L.add(cyl(0.16, 0.03, BLK, { at: [0, lc - 0.4, 0], seg: 14 }));
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.3, x = 0.12 * Math.cos(a), z = 0.12 * Math.sin(a);
    L.add(cyl(0.022, 0.34, M.paint(0xe9e2d0, { rough: 0.6 }), { at: [x, lc - 0.37, z], seg: 8, cast: false }), sphere(0.05, M('light'), { at: [x, lc + 0.04, z], seg: 10, hseg: 8, scale: [0.8, 1.5, 0.8], cast: false })); }
  roof.add(L);
}

// ---------------------------------------------------------------------------------------------------------------------
// 4. Covered back deck
// ---------------------------------------------------------------------------------------------------------------------
function deck(site, roof) {
  const db = DECKB, dark = M.paint(0x1c1b1a, { rough: 1 }), Y = DECK_Y, T = 0.09, BW = 0.46, yw = HY0 - SK;
  // boards run along x; picture-frame border on the three open sides
  site.add(pb(DKX0 + BW, DKY + BW, DKX1 - BW, yw, Y - T, Y, db, { grain: 'x' }));
  site.add(pb(DKX0, DKY, DKX1, DKY + BW, Y - T, Y, db, { grain: 'x', r: 0.012 }), pb(DKX0, DKY + BW, DKX0 + BW, yw, Y - T, Y, db, { r: 0.012 }), pb(DKX1 - BW, DKY + BW, DKX1, yw, Y - T, Y, db, { r: 0.012 }));
  site.add(pb(DKX0 + 0.08, DKY + 0.08, DKX1 - 0.08, yw, GRADE - 0.3, Y - T, dark, { cast: false }));
  for (const [a, b, c, d] of [[DKX0 + 0.03, DKY + 0.03, DKX1 - 0.03, DKY + 0.11], [DKX0 + 0.03, DKY + 0.03, DKX0 + 0.11, yw], [DKX1 - 0.11, DKY + 0.03, DKX1 - 0.03, yw]]) site.add(pb(a, b, c, d, GRADE - 0.3, Y - T, WH));
  // wide step wrapping the open sides (p02 / p62): tread at half height, white riser
  const SD = 1.4, sy = Y - 0.5, s0 = DKX0 - SD, s1 = DKX1 + SD, sb = DKY - SD;
  for (const [a, b, c, d, gr] of [[s0, sb, s1, DKY + 0.02, 'x'], [s0, DKY + 0.02, DKX0 + 0.02, HY0 - 5.0, 'z'], [DKX1 - 0.02, DKY + 0.02, s1, yw, 'z']]) {
    site.add(pb(a, b, c, d, sy - T, sy, db, { grain: gr === 'x' ? 'x' : undefined, r: 0.012 })); site.add(pb(a + 0.05, b + 0.05, c - 0.05, d - (gr === 'x' ? 0 : 0.05), GRADE - 0.3, sy - T, WH)); }
  // posts with plinth and cap blocks, beam, side beams
  const PW = 0.6, py = DKY + PW / 2;
  for (const x0 of DECK_POSTS) { const x = x0 + PW / 2;
    site.add(box(PW, 8 - Y, PW, WH, { at: [x, (8 + Y) / 2, py], r: 0.02 }), box(PW + 0.2, 0.5, PW + 0.2, WH, { at: [x, Y + 0.25, py], r: 0.02 }), box(PW + 0.1, 0.08, PW + 0.1, WH, { at: [x, Y + 0.56, py], r: 0.015 }));
    roof.add(box(PW + 0.18, 0.2, PW + 0.18, WH, { at: [x, 7.9, py], r: 0.015 })); }
  roof.add(pb(DKX0 - 0.03, DKY - 0.03, DKX1 + 0.03, DKY + PW + 0.05, 8, 9, WH));
  roof.add(pb(DKX0 - 0.03, DKY + PW, DKX0 + PW, yw, 8, 9, WH), pb(DKX1 - PW, DKY + PW, DKX1 + 0.03, yw, 8, 9, WH));
  roof.add(pb(DKX0, DKY, DKX1, DKY + 0.5, 9, 9.3, WH, { cast: false }));
  // clear-coated knotty tongue-and-groove ceiling, boards running from the beam to the house (p60 - p62), white perimeter bead
  roof.add(pb(DKX0 + PW, DKY + PW, DKX1 - PW, yw, DECK_CEIL, DECK_CEIL + 0.07, PINE, { grain: 'x' }));
  roof.add(pb(DKX0, DKY, DKX1, yw, DECK_CEIL + 0.25, DECK_CEIL + 0.3, WH, { receive: false }));               // closes the roof space above the ceiling (keeps the sun out)
  for (const [a, b, c, d] of [[DKX0 + PW, DKY + PW, DKX1 - PW, DKY + PW + 0.1], [DKX0 + PW, yw - 0.1, DKX1 - PW, yw], [DKX0 + PW, DKY + PW, DKX0 + PW + 0.1, yw], [DKX1 - PW - 0.1, DKY + PW, DKX1 - PW, yw]]) roof.add(pb(a, b, c, d, DECK_CEIL - 0.1, DECK_CEIL, WH, { cast: false }));
  for (const x of [10.5, 17.6, 26.0, 33.1]) for (const y of [-3.1, -8.7]) roof.add(cyl(0.21, 0.03, WH, { at: [x, DECK_CEIL - 0.03, y], seg: 18, cast: false }), cyl(0.15, 0.02, M('light'), { at: [x, DECK_CEIL - 0.045, y], seg: 18, cast: false }));
  // roll-up sun shade cassette under the beam (p61)
  roof.add(pb(DKX0 + PW + 0.2, DKY + PW + 0.05, DKX1 - PW - 0.2, DKY + PW + 0.33, 8.42, 8.7, M.paint(0x2e2f31, { rough: 0.7 }), { r: 0.04, cast: false }));
  // hanging lantern (p61 / p62): four-sided black lantern on a chain
  const L = new THREE.Group(), lx = DXC, lz = -6.3, top = DECK_CEIL, by = 6.55; L.position.set(lx, 0, lz);
  L.add(cyl(0.17, 0.05, BLK, { at: [0, top - 0.05, 0], seg: 14 }));
  for (let y = top - 0.05; y > by + 1.62; y -= 0.15) L.add(torus(0.042, 0.011, BLK, { at: [0, y - 0.075, 0], rot: [0, (Math.round(y * 100) % 2) * Math.PI / 2 + 0.3, 0], seg: 10, rseg: 5, cast: false }));
  L.add(lathe([[0.02, by + 1.1], [0.4, by + 1.1], [0.4, by + 1.14], [0.3, by + 1.22], [0.1, by + 1.38], [0.07, by + 1.5], [0.03, by + 1.6]], BLK, { seg: 4 }));
  L.children[L.children.length - 1].rotation.y = Math.PI / 4;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) L.add(rod([sx * 0.27, by + 1.12, sz * 0.27], [sx * 0.19, by + 0.12, sz * 0.19], 0.014, BLK, { seg: 6 }));
  for (let k = 0; k < 4; k++) { const p = box(0.44, 0.98, 0.012, M('glassClear'), { at: [0, by + 0.62, 0.225], rot: [0.08, 0, 0], cast: false, noAO: true }); const h = new THREE.Group(); h.rotation.y = k * Math.PI / 2; h.add(p); L.add(h); }
  L.add(box(0.42, 0.05, 0.42, BLK, { at: [0, by + 0.1, 0] }), sphere(0.05, BLK, { at: [0, by + 0.03, 0], seg: 8, hseg: 6 }));
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2, x = 0.08 * Math.cos(a), z = 0.08 * Math.sin(a); L.add(cyl(0.018, 0.3, M.paint(0xe9e2d0, { rough: 0.6 }), { at: [x, by + 0.13, z], seg: 8, cast: false }), sphere(0.042, M('light'), { at: [x, by + 0.5, z], seg: 10, hseg: 8, scale: [0.8, 1.5, 0.8], cast: false })); }
  roof.add(L);
}

// ---------------------------------------------------------------------------------------------------------------------
// 5. Hot tub: open, filled, with moulded seats, jets, pillows and top-side controls
// ---------------------------------------------------------------------------------------------------------------------
function rring(hw, r, y, n = 6) {
  const pts = [], c = hw - r;
  for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, Math.PI / 2], [-1, -1, Math.PI], [1, -1, 1.5 * Math.PI]]) for (let i = 0; i <= n; i++) { const a = a0 + i / n * Math.PI / 2; pts.push([sx * c + r * Math.cos(a), y, sz * c + r * Math.sin(a)]); }
  return pts;
}
function hotTub(f) {
  const w = Math.min(f.x1 - f.x0, f.y1 - f.y0), H = f.z1 - f.z0, hw = w / 2, g = new THREE.Group(); g.position.set((f.x0 + f.x1) / 2, f.z0, (f.y0 + f.y1) / 2);
  const shell = M.paint(0xe9e7e2, { rough: 0.16, clearcoat: 0.8, clearcoatRoughness: 0.12 }), cab = M.paint(0x4b4d50, { rough: 0.7 }), post = M.paint(0x5a5c5f, { rough: 0.6 }), steel = M('steel'), pil = M.paint(0x2c2d30, { rough: 0.75 });
  // cabinet: plinth, core, four plank-style panels per side, rounded corner posts
  const ch = hw - 0.07, top = H - 0.2;
  g.add(box(2 * ch - 0.2, 0.14, 2 * ch - 0.2, M.paint(0x101011, { rough: 0.8 }), { at: [0, 0.07, 0] }));
  const np = 4, ph = (top - 0.12) / np, pw = 2 * ch - 0.62;
  for (let k = 0; k < 4; k++) { const s = new THREE.Group(); s.rotation.y = k * Math.PI / 2;
    for (let i = 0; i < np; i++) s.add(box(pw, ph - 0.035, 0.07, cab, { at: [0, 0.12 + ph * (i + 0.5), ch - 0.035], r: 0.014 }));
    s.add(box(pw + 0.3, top - 0.14, 0.04, M.paint(0x232426, { rough: 0.8 }), { at: [0, 0.12 + (top - 0.14) / 2, ch - 0.1] }));
    s.add(box(0.62, top - 0.06, 0.62, post, { at: [ch - 0.3, 0.06 + (top - 0.06) / 2, ch - 0.3], r: 0.2, seg: 4 }));
    g.add(s); }
  // acrylic shell: lip, backrests, bench seats, footwell
  const rim = H, R = [
    rring(hw, 0.6, rim - 0.2), rring(hw, 0.6, rim - 0.05), rring(hw - 0.05, 0.57, rim), rring(hw - 0.42, 0.52, rim), rring(hw - 0.55, 0.5, rim - 0.06),
    rring(hw - 0.66, 0.5, rim - 0.5), rring(hw - 0.86, 0.55, rim - 1.55), rring(hw - 1.02, 0.5, rim - 1.72), rring(hw - 2.0, 0.42, rim - 1.76), rring(hw - 2.12, 0.4, rim - 1.9),
    rring(hw - 2.25, 0.36, rim - 2.72), rring(hw - 2.45, 0.3, rim - 2.86), rring(0.3, 0.12, rim - 2.9), rring(0.02, 0.008, rim - 2.9)];
  g.add(loft(R, shell, { closed: true, crease: 0.75 }));
  const wy = rim - 0.5;
  // seats: two per side; a moulded divider / armrest between them, jets in each backrest, pillows on three sides
  for (let k = 0; k < 4; k++) { const s = new THREE.Group(); s.rotation.y = k * Math.PI / 2; const zb = hw - 0.66;
    if (k !== 2) s.add(cushion(0.34, 0.34, 0.95, shell, { r: 0.14, puff: 0.02, at: [0, rim - 1.74, hw - 1.5] }));
    for (const sx of [-1.28, 1.28]) {
      for (const [dx, dy, rr] of [[-0.24, -0.72, 0.05], [0.24, -0.72, 0.05], [-0.24, -1.0, 0.05], [0.24, -1.0, 0.05], [0, -1.28, 0.075], [-0.3, -1.3, 0.035], [0.3, -1.3, 0.035]]) {
        const z = zb - (-dy - 0.5) * 0.19, jet = new THREE.Group(); jet.position.set(sx + dx, rim + dy, z); jet.rotation.x = 0.19;
        jet.add(torus(rr, rr * 0.3, steel, { seg: 16, rseg: 6, cast: false }), cyl(rr * 0.82, 0.012, M.paint(0x3a3c40, { rough: 0.4, metal: 0.6 }), { axis: 'z', center: true, seg: 12, cast: false }));
        s.add(jet); }
      if (k !== 2) s.add(cushion(0.72, 0.13, 0.3, pil, { r: 0.06, puff: 0.02, at: [sx, rim - 0.3, hw - 0.6], rot: [-1.38, 0, 0] }));
    }
    for (const sx of [-0.5, 0.5]) { const jet = new THREE.Group(); jet.position.set(sx, rim - 2.3, hw - 2.18 + 0.015); jet.add(torus(0.06, 0.018, steel, { seg: 14, rseg: 6, cast: false })); s.add(jet); }
    g.add(s); }
  // skimmer / filter weir on the house side
  { const s = new THREE.Group(); s.rotation.y = Math.PI; s.add(box(1.0, 0.5, 0.05, M('plasticGray'), { at: [0, rim - 0.62, hw - 0.69], r: 0.02, rot: [0.19, 0, 0] }), box(0.8, 0.22, 0.03, M.paint(0x1a1b1d, { rough: 0.6 }), { at: [0, rim - 0.6, hw - 0.715], rot: [0.19, 0, 0], cast: false })); g.add(s); }
  // top-side control (blank touch panel, no text), two diverter valves and air controls on the lip
  const lipc = hw - 0.24;
  g.add(box(0.78, 0.03, 0.3, M.paint(0x1c1d20, { rough: 0.35 }), { at: [0, rim + 0.015, -lipc], r: 0.012 }), box(0.3, 0.008, 0.16, M('screenOff'), { at: [-0.14, rim + 0.034, -lipc], cast: false }));
  for (const [x, z] of [[0.14, -0.05], [0.23, -0.05], [0.14, 0.05], [0.23, 0.05]]) g.add(cyl(0.028, 0.012, M.paint(0x7c7f84, { rough: 0.4 }), { at: [x, rim + 0.03, -lipc + z], seg: 10, cast: false }));
  for (const [x, z] of [[-1.9, -lipc], [1.9, -lipc]]) g.add(cyl(0.14, 0.07, M('plasticGray'), { at: [x, rim, z], seg: 20 }), box(0.05, 0.03, 0.2, M.paint(0x2c2d30, { rough: 0.5 }), { at: [x, rim + 0.085, z], r: 0.01 }));
  for (const [x, z] of [[lipc, 1.6], [-lipc, -1.6], [lipc, -1.6]]) g.add(cyl(0.085, 0.045, M('plasticGray'), { at: [x, rim, z], seg: 16 }));
  // water
  const wo = rring(hw - 0.665, 0.5, 0).map(p => [p[0], p[2]]);
  const wm = slab(wo, 0.02, M('water'), { cast: false, noAO: true }); wm.position.y = wy - 0.02; g.add(wm);
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// 6. Privacy screen: horizontal stained cedar slats on black steel posts
// ---------------------------------------------------------------------------------------------------------------------
function privacyScreen(g, f, tubX) {
  const xc = (f.x0 + f.x1) / 2, out = xc > tubX ? 1 : -1,   // slats on the face away from the tub, posts toward it (p60)
    cedar = M.tint('cedar', 0xc79a72, { rough: 0.62 }), pm = M.paint(0x141415, { rough: 0.5, metal: 0.5 }), y0 = f.y0 + 0.12, y1 = f.y1 - 0.1, nb = 3;
  for (let i = 0; i <= nb; i++) { const y = y0 + (y1 - y0) * i / nb;
    g.add(box(0.22, f.z1 - f.z0 + 0.12, 0.22, pm, { at: [xc, (f.z0 + f.z1 + 0.12) / 2, y], r: 0.01 }), box(0.27, 0.035, 0.27, pm, { at: [xc, f.z1 + 0.13, y] }), box(0.4, 0.03, 0.4, pm, { at: [xc, f.z0 + 0.015, y] })); }
  const pitch = 0.5, bh = 0.455, n = Math.floor((f.z1 - f.z0 - 0.25) / pitch);
  for (let i = 0; i < n; i++) { const h = f.z0 + 0.22 + i * pitch; g.add(pb(xc + out * 0.085, y0 - 0.06, xc + out * 0.16, y1 + 0.06, h, h + bh, cedar, { r: 0.008 })); }
}

// ---------------------------------------------------------------------------------------------------------------------
// 8. Hardscape: garage apron, stoops, walks
// ---------------------------------------------------------------------------------------------------------------------
function hardscape(g) {
  const pv = M('pavement'), B = GRADE - 0.4;
  // apron: falls from the door sills (-0.65) to -0.9 at its outer edge; it wraps the south-east corner as a pad to the side door (p64)
  const AX0 = -45.2, ay0 = GY1 + 0.04, ay1 = 52, prof = [[ay0, GZ], [ay1, -0.9], [ay1, B], [ay0, B]];
  const ap = extrude(prof, GX1 - AX0, pv); ap.rotation.y = -Math.PI / 2; ap.position.x = GX1; g.add(ap);
  g.add(pb(AX0, 39.2, GX0 - 0.03, ay0, B, GZ - 0.06, pv));                          // side-door pad / stoop
  // garage back-door stoop and the short walk to the deck step
  g.add(pb(-3.93, -8.6, GX1 + 0.2, GY0 - 0.03, B, GZ - 0.08, pv));                 // (the yard fence meets the garage wall just south of it)
  g.add(pb(GX1 + 0.2, -8.6, DKX0 - 1.4, -5.3, B, -1.08, pv));
  // front walk from the porch step, curving to the apron's north-east corner (p01 / p04 / p63)
  const ctl = [[32.05, 43.4], [32.05, 45.4], [31.3, 47.5], [29.2, 49.2], [26.2, 50.0], [20, 50.15], [10, 50.15], [GX1, 50.15]].map(p => new THREE.Vector3(p[0], 0, p[1]));
  const curve = new THREE.CatmullRomCurve3(ctl, false, 'centripetal'), N = 72, P = [], U = [], apronAt = y => GZ - 0.25 * (y - ay0) / (ay1 - ay0);
  const ring = i => { const t = i / N, p = curve.getPointAt(t), d = curve.getTangentAt(t), nx = -d.z, nz = d.x, s = t * curve.getLength();
    const hw = 2.3 + 1.9 * Math.max(0, 1 - s / 3.2) ** 2, top = p.x > 12 ? -1.2 : -1.2 + (apronAt(50.15) + 1.2) * (1 - (p.x - GX1) / (12 - GX1)) ** 1.2;
    return [new THREE.Vector3(p.x + nx * hw, top, p.z + nz * hw), new THREE.Vector3(p.x - nx * hw, top, p.z - nz * hw)]; };
  const quad = (a, b, c, d) => { for (const v of [a, b, c, a, c, d]) { P.push(v.x, v.y, v.z); U.push(v.x, v.z); } };
  for (let i = 0; i < N; i++) { const [l0, r0] = ring(i), [l1, r1] = ring(i + 1), dn = v => new THREE.Vector3(v.x, B, v.z);
    quad(l0, l1, r1, r0); quad(l0, dn(l0), dn(l1), l1); quad(r0, r1, dn(r1), dn(r0)); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.computeVertexNormals();
  { const nrm = geo.attributes.normal; let up = 0; for (let i = 0; i < 6; i++) up += nrm.getY(i); if (up < 0) { const ix = []; for (let i = 0; i < P.length / 3; i += 3) ix.push(i, i + 2, i + 1); geo.setIndex(ix); const g2 = geo.toNonIndexed(); g2.computeVertexNormals(); g.add(mesh(g2, pv, { keepUV: true })); } else g.add(mesh(geo, pv, { keepUV: true })); }
}

// ---------------------------------------------------------------------------------------------------------------------
// 9. Yard fence: black aluminium pickets, two rails, posts every 6 ft, gate opening in the back run
// ---------------------------------------------------------------------------------------------------------------------
function fence(g) {
  const FX0 = -4, FX1 = 60, FYB = -62, FYN = -0.5, HT = 4, base = GRADE, pm = M.paint(0x0f0f10, { rough: 0.45, metal: 0.6 });
  const runs = [[[FX0, GY0 - 0.02], [FX0, FYB]], [[FX0, FYB], [16, FYB]], [[21, FYB], [FX1, FYB]], [[FX1, FYB], [FX1, FYN]], [[FX1, FYN], [HX1 + 0.1, FYN]]];
  const pk = new THREE.BoxGeometry(0.052, HT - 0.22, 0.052); pk.translate(0, (HT - 0.22) / 2 + 0.16, 0);
  const tip = new THREE.ConeGeometry(0.045, 0.14, 4, 1); tip.rotateY(Math.PI / 4); tip.translate(0, HT + 0.01, 0);
  const one = BGU.mergeGeometries([pk, tip]), geos = [], post = (x, y, h = HT + 0.25, w = 0.17) => { g.add(box(w, h, w, pm, { at: [x, base + h / 2, y] }), sphere(w * 0.52, pm, { at: [x, base + h + w * 0.3, y], seg: 10, hseg: 8 })); };
  for (const [[ax, ay], [bx_, by]] of runs) {
    const L = Math.hypot(bx_ - ax, by - ay), dx = (bx_ - ax) / L, dy = (by - ay) / L, nb = Math.max(1, Math.round(L / 6)), bay = L / nb;
    for (let i = 0; i <= nb; i++) post(ax + dx * bay * i, ay + dy * bay * i);
    for (const h of [0.45, HT - 0.55]) g.add(beam([ax, base + h, ay], [bx_, base + h, by], 0.09, 0.11, pm, { cast: false }));
    for (let i = 0; i < nb; i++) { const n = Math.round(bay / 0.375) - 1, sp = bay / (n + 1); for (let k = 1; k <= n; k++) { const s = bay * i + sp * k, q = one.clone(); q.translate(ax + dx * s, base, ay + dy * s); geos.push(q); } }
  }
  // gate leaf, standing open into the yard
  { const gx = 16, L = 4.9, a = -1.85, c = Math.cos(a), s = Math.sin(a), P = t => [gx + c * t, FYB - s * t];
    post(16, FYB, HT + 0.6, 0.2); post(21, FYB, HT + 0.6, 0.2);
    for (const h of [0.45, HT - 0.55]) g.add(beam([gx, base + h, FYB], [P(L)[0], base + h, P(L)[1]], 0.09, 0.11, pm, { cast: false }));
    g.add(box(0.12, HT - 0.2, 0.12, pm, { at: [P(L)[0], base + HT / 2 + 0.1, P(L)[1]] }));
    for (let t = 0.375; t < L - 0.1; t += 0.375) { const q = one.clone(); q.translate(P(t)[0], base, P(t)[1]); geos.push(q); } }
  const all = BGU.mergeGeometries(geos); geos.forEach(q => q.dispose());
  g.add(mesh(all, pm, { keepUV: true }));
}

// ---------------------------------------------------------------------------------------------------------------------
// 10. Small details: gooseneck barn lights, gable floods, downspouts, meter, hose bibs, outlet covers
// ---------------------------------------------------------------------------------------------------------------------
function gooseneck(x, y, z, ry = 0) {
  const g = new THREE.Group(), m = M.paint(0x121213, { rough: 0.45, metal: 0.5 }); g.position.set(x, y, z); g.rotation.y = ry;
  g.add(cyl(0.2, 0.05, m, { axis: 'z', at: [0, 0, 0.025], center: true, seg: 16 }));
  g.add(tube([[0, 0, 0.03], [0, 0.12, 0.3], [0, 0.55, 0.62], [0, 0.82, 1.05], [0, 0.66, 1.5], [0, 0.42, 1.56]], 0.036, m, { seg: 28, radial: 8 }));
  const sh = lathe([[0.54, 0], [0.57, 0], [0.56, 0.04], [0.5, 0.1], [0.14, 0.3], [0.1, 0.36], [0.07, 0.42], [0.02, 0.42], [0.02, 0.3], [0.13, 0.26], [0.48, 0.07], [0.54, 0]], m, { seg: 24 }); sh.position.set(0, 0, 1.56); g.add(sh);
  g.add(sphere(0.1, M('light'), { at: [0, 0.1, 1.56], seg: 12, hseg: 8, cast: false }));
  return g;
}
function details(site, roof) {
  // garage front: three goosenecks (p01) and a small flood at the peak
  site.add(gooseneck(-33.6, 8.2, GY1 + SK), gooseneck(-6.9, 8.2, GY1 + SK));
  roof.add(gooseneck(GC, 12.6, GY1 + SK));
  const flood = (x, y, z, out) => { const f = new THREE.Group(); f.position.set(x, y, z); if (out < 0) f.rotation.y = Math.PI;
    f.add(cyl(0.17, 0.06, WH, { axis: 'z', at: [0, 0, 0.03], center: true, seg: 14 }));
    for (const s of [-1, 1]) f.add(cyl(0.11, 0.24, WH, { rTop: 0.07, axis: 'z', at: [s * 0.17, -0.08, 0.2], center: true, rot: [0.5, s * 0.3, 0], seg: 12 }), cyl(0.09, 0.012, M.paint(0xdfe3e6, { rough: 0.2 }), { axis: 'z', at: [s * 0.2, -0.14, 0.31], center: true, rot: [0.5, s * 0.3, 0], seg: 12, cast: false }));
    roof.add(f); };
  flood(GC, 17.6, GY1 + SK, 1); flood(DXC, 15.6, DKY - SK, -1);
  if (STRING_LIGHTS) {
    const pm = M.paint(0x101011, { rough: 0.5, metal: 0.5 }), top = GRADE + 10.6, poles = [[3.5, -31], [40, -31]];
    for (const [x, y] of poles) site.add(cyl(0.085, 10.6, pm, { at: [x, GRADE, y], seg: 10 }), cyl(0.2, 0.12, pm, { at: [x, GRADE, y], seg: 12 }), sphere(0.11, pm, { at: [x, top, y], seg: 10, hseg: 8 }));
    const ends = [[DKX0 + 0.3, 8.75, DKY - 0.06], [poles[0][0], top - 0.2, poles[0][1]], [poles[1][0], top - 0.2, poles[1][1]], [DKX1 - 0.3, 8.75, DKY - 0.06]];
    for (let k = 0; k < 3; k++) { const a = new THREE.Vector3(...ends[k]), b = new THREE.Vector3(...ends[k + 1]), L = a.distanceTo(b), n = Math.round(L / 2.2), sag = L * 0.045, pts = [];
      const P = t => a.clone().lerp(b, t).add(new THREE.Vector3(0, -4 * sag * t * (1 - t), 0));
      for (let i = 0; i <= 20; i++) { const q = P(i / 20); pts.push([q.x, q.y, q.z]); }
      roof.add(tube(pts, 0.014, pm, { seg: 40, radial: 5, cast: false }));
      for (let i = 1; i < n; i++) { const q = P(i / n); roof.add(cyl(0.035, 0.1, pm, { at: [q.x, q.y - 0.1, q.z], seg: 8, cast: false }), sphere(0.075, M('light'), { at: [q.x, q.y - 0.16, q.z], seg: 10, hseg: 8, scale: [1, 1.15, 1], cast: false })); } }
  }
  // gooseneck over the garage back door
  site.add(gooseneck(-2.12, 7.6, GY0 - SK, Math.PI));
  // downspouts
  const ds = (x, y, ox, oy) => { const wx = x - ox * 0.0, wy = y - oy * 0.0; site.add(pb(wx - 0.11, wy - 0.11, wx + 0.11, wy + 0.11, GRADE + 0.25, 8.45, WH));
    roof.add(beam([wx, 8.4, wy], [x + ox * 1.25, 9.15, y + oy * 1.25], 0.2, 0.2, WH)); site.add(beam([wx, GRADE + 0.35, wy], [wx + ox * 0.9 + oy * 0.0, GRADE + 0.1, wy + oy * 0.9], 0.2, 0.2, WH)); };
  ds(HX1 - 0.6, HY1 + 0.2, 0, 1); ds(HX1 + 0.2, HY0 + 0.7, 1, 0); ds(GX0 - 0.2, GY1 - 0.9, -1, 0); ds(GX0 - 0.2, GY0 + 0.9, -1, 0); ds(GX1 + 0.2, GY1 - 0.9, 1, 0); ds(HX0 + 0.9, HY1 + 0.2, 0, 1);
  // electric meter and disconnect on the garage south wall, conduit to grade
  const zn = M('zinc'), gy = 31.2, gx = GX0 - SK;
  site.add(pb(gx - 0.36, gy - 0.5, gx, gy + 0.5, 3.4, 5.4, M.paint(0x8c9095, { rough: 0.55, metal: 0.4 }), { r: 0.02 }), cyl(0.3, 0.3, M('glassClear'), { axis: 'x', at: [gx - 0.5, 4.75, gy], center: true, seg: 20, noAO: true, cast: false }), cyl(0.33, 0.06, zn, { axis: 'x', at: [gx - 0.38, 4.75, gy], center: true, seg: 20 }));
  site.add(pb(gx - 0.42, gy + 0.9, gx, gy + 2.3, 2.9, 5.6, M.paint(0x8c9095, { rough: 0.55, metal: 0.4 }), { r: 0.02 }), pb(gx - 0.5, gy + 2.3, gx - 0.3, gy + 2.36, 4.0, 4.9, zn));
  site.add(rod([gx - 0.18, GRADE, gy], [gx - 0.18, 3.4, gy], 0.09, zn, { seg: 10 }), rod([gx - 0.2, GRADE, gy + 1.6], [gx - 0.2, 2.9, gy + 1.6], 0.07, zn, { seg: 10 }), rod([gx - 0.18, 4.4, gy + 0.5], [gx - 0.18, 4.4, gy + 0.9], 0.06, zn, { seg: 8 }));
  // hose bibs and weatherproof outlet covers
  const bib = (x, y, ox, oy) => { site.add(cyl(0.11, 0.03, zn, { axis: ox ? 'x' : 'z', at: [x + ox * 0.015, 0.9, y + oy * 0.015], center: true, seg: 12 }), rod([x, 0.9, y], [x + ox * 0.22, 0.86, y + oy * 0.22], 0.035, M('brass'), { seg: 8 }), cyl(0.07, 0.025, M.paint(0xa32a22, { rough: 0.5 }), { at: [x + ox * 0.14, 0.97, y + oy * 0.14], seg: 10 })); };
  bib(8.0, HY1 + SK, 0, 1); bib(HX1 + SK, 13.5, 1, 0); bib(39.2, HY0 - SK, 0, -1);
  const outlet = (x, y, ox, oy, h = 1.3) => site.add(ox ? pb(Math.min(x, x + ox * 0.08), y - 0.16, Math.max(x, x + ox * 0.08), y + 0.16, h, h + 0.42, M('plasticWhite'), { r: 0.015 }) : pb(x - 0.16, Math.min(y, y + oy * 0.08), x + 0.16, Math.max(y, y + oy * 0.08), h, h + 0.42, M('plasticWhite'), { r: 0.015 }));
  outlet(36.3, HY1 + SK, 0, 1); outlet(14.3, HY0 - SK, 0, -1); outlet(26.2, HY0 - SK, 0, -1); outlet(51.5, HY0 - SK, 0, -1); outlet(GX0 - SK, 38.6, -1, 0); outlet(HX1 + SK, 2.2, 1, 0);
}

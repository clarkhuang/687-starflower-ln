// Garage vehicles and the four-post storage lift: suv, van, esuv, coupe, lift.
//
// Every vehicle is parked NOSE-IN: nose at local -Z, tail at local +Z, wheels on local y = 0, passenger side = +X.
//
// How a body is made (see makeHull / gridTris / Skin):
//   1. HULL. A car body is a lofted surface. At every station z the cross-section is a closed ring with a fixed number of points,
//      generated from a rounded control polygon: floor centre -> rocker -> belt (widest point) -> shoulder (hood edge / roof rail)
//      -> top centre, plus side barrel, glass curvature and roof crown. Every parameter is a monotone-cubic curve of z, and the
//      plan view is closed at nose and tail with a superellipse, so there are no flat caps and no extruded profiles.
//   2. SKIN. The hull triangles are then partitioned by exact polygon clipping: a region is a convex polygon in side / top / end
//      view (a list of half-spaces). Glass, lamps, grilles, trims, cladding and shut lines are all cut out of the same smooth
//      surface, so they are flush and seamless, with crisp outlines that do not depend on the mesh density. Wheel openings are cut
//      the same way. Clipping is conforming (no T-junctions): a triangle is replaced by its inside polygon and the exact remainder.
//   3. DETAIL. Separate geometry on top: wheels (lathe tyres, spoked rims, discs, calipers), wheel-well liners, mirrors, handles,
//      wipers, roof gear, grille bars, an inner shell plus seats so the cabin reads through the glass.
import * as THREE from 'three';
import { box, bx, cyl, sphere, torus, lathe, tube, pipe, beam, rod, extrude, loft, mesh, G, at, rot, IN, clamp, lerp } from '../kit.js';
import M from '../materials.js';
import { register } from '../place.js';

// ---------------------------------------------------------------------------------------------------------------------
// Curves and 2D polygon helpers
// ---------------------------------------------------------------------------------------------------------------------
/** Monotone cubic (PCHIP) through keys [[x, y], ...]: smooth, never overshoots; two keys close together make a crisp break. */
function pchip(keys) {
  const n = keys.length, xs = keys.map(k => k[0]), ys = keys.map(k => k[1]);
  if (n === 1) return () => ys[0];
  const h = [], dl = []; for (let i = 0; i < n - 1; i++) { h.push(xs[i + 1] - xs[i]); dl.push((ys[i + 1] - ys[i]) / h[i]); }
  const m = new Array(n); m[0] = dl[0]; m[n - 1] = dl[n - 2];
  for (let i = 1; i < n - 1; i++) { if (dl[i - 1] * dl[i] <= 0) m[i] = 0; else { const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / dl[i - 1] + w2 / dl[i]); } }
  return x => {
    if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}
const fnOf = v => typeof v === 'function' ? v : Array.isArray(v) ? pchip(v) : () => v;
const area2 = P => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
/** Convex hull (CCW). */
function hull2(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = []; for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 1e-10) lo.pop(); lo.push(q); }
  const up = []; for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 1e-10) up.pop(); up.push(q); }
  lo.pop(); up.pop(); return lo.concat(up);
}
/** Rational-quadratic corner (circular when both tangent lengths are equal). */
function conic(A, C, B, w, t) { const a = (1 - t) * (1 - t), b = 2 * t * (1 - t) * w, c = t * t, s = a + b + c; return [(a * A[0] + b * C[0] + c * B[0]) / s, (a * A[1] + b * C[1] + c * B[1]) / s]; }
/** Convex polygon -> CCW polygon with rounded corners (radius r, or per-point radius as the third element). Nearly straight vertices pass through. */
function rpoly(pts, r = 0.1, seg = 5) {
  let P = pts.slice(); if (area2(P) < 0) P.reverse();
  const n = P.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = P[(i + n - 1) % n], c = P[i], b = P[(i + 1) % n], rr = c[2] ?? r;
    const ux = a[0] - c[0], uy = a[1] - c[1], la = Math.hypot(ux, uy), vx = b[0] - c[0], vy = b[1] - c[1], lb = Math.hypot(vx, vy);
    if (la < 1e-7 || lb < 1e-7) continue;
    const half = Math.acos(clamp((ux * vx + uy * vy) / (la * lb), -1, 1)) / 2;
    if (rr < 1e-4 || half > 1.44) { out.push([c[0], c[1]]); continue; }                 // turn of less than ~15 degrees: keep the vertex
    const t = Math.min(rr / Math.tan(half), la * 0.49, lb * 0.49), A = [c[0] + ux / la * t, c[1] + uy / la * t], B = [c[0] + vx / lb * t, c[1] + vy / lb * t], w = Math.sin(half);
    for (let k = 0; k <= seg; k++) out.push(conic(A, c, B, w, k / seg));
  }
  return out;
}
const circlePoly = (cu, cv, R, n = 40, a0 = 0) => Array.from({ length: n }, (_, k) => [cu + R * Math.cos(a0 + k / n * Math.PI * 2), cv + R * Math.sin(a0 + k / n * Math.PI * 2)]);
const rectPoly = (u0, v0, u1, v1, r = 0, seg = 4) => rpoly([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], r, seg);
/** Keep the part of convex polygon P on the left of the directed line a -> b. */
function clip2(P, a, b) {
  const out = [], nx = -(b[1] - a[1]), ny = b[0] - a[0], d = p => (p[0] - a[0]) * nx + (p[1] - a[1]) * ny;
  for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], dp = d(p), dq = d(q); if (dp >= 0) out.push(p); if ((dp >= 0) !== (dq >= 0)) { const t = dp / (dp - dq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Regions: a region is a list of half-spaces [a, b, c, d] (inside where a x + b y + c z + d >= 0)
// ---------------------------------------------------------------------------------------------------------------------
function planes2D(poly, map, grow = 0) {
  let P = poly.filter((p, i) => { const q = poly[(i + 1) % poly.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; }); if (area2(P) < 0) P = P.slice().reverse();
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const p of P) { u0 = Math.min(u0, p[0]); u1 = Math.max(u1, p[0]); v0 = Math.min(v0, p[1]); v1 = Math.max(v1, p[1]); }
  const out = [[...map(1, 0), -u0 + grow], [...map(-1, 0), u1 + grow], [...map(0, 1), -v0 + grow], [...map(0, -1), v1 + grow]];   // bounding box first: fast rejects
  for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), nu = -(q[1] - p[1]) / l, nv = (q[0] - p[0]) / l; out.push([...map(nu, nv), -(nu * p[0] + nv * p[1]) + grow]); }
  return out;
}
const RG = {
  /** polygon in side view (z, y) on the sx = +1 / -1 side of the car */
  side: (poly, sx, grow = 0, xmin = 0.25) => planes2D(poly, (nu, nv) => [0, nv, nu], grow).concat([[sx, 0, 0, -xmin]]),
  /** polygon in top view (x, z) on the upward-facing surface above ymin */
  top: (poly, ymin, grow = 0) => planes2D(poly, (nu, nv) => [nu, 0, nv], grow).concat([[0, 1, 0, -ymin]]),
  /** polygon in end view (x, y); sz = -1: nose (z <= zlim), sz = +1: tail (z >= zlim) */
  end: (poly, sz, zlim, grow = 0) => planes2D(poly, (nu, nv) => [nu, nv, 0], grow).concat([[0, 0, sz, -sz * zlim]]),
};
/** A thin line (polyline in a projection) as a list of regions, one per segment. mk = poly => planes. */
function lineRegions(pts, w, mk) {
  const out = [], h = w / 2;
  for (let i = 0; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1e-6) continue; const tx = (q[0] - p[0]) / l, ty = (q[1] - p[1]) / l, nx = -ty * h, ny = tx * h, ex = tx * h * 0.6, ey = ty * h * 0.6;
    out.push(mk([[p[0] - ex - nx, p[1] - ey - ny], [q[0] + ex - nx, q[1] + ey - ny], [q[0] + ex + nx, q[1] + ey + ny], [p[0] - ex + nx, p[1] - ey + ny]])); }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Cross-section ring
// ---------------------------------------------------------------------------------------------------------------------
const SG = [3, 6, 7, 6, 7, 8, 9];                                   // segments: floor, rocker corner, lower side, belt corner, upper side, shoulder corner, top
const NH = SG.reduce((a, b) => a + b, 0) + 1;                       // points in a half ring (bottom centre .. top centre)
const I_ROCK = SG[0], I_LO = I_ROCK + SG[1], I_BELT = I_LO + SG[2], I_UP = I_BELT + SG[3], I_SH = I_UP + SG[4], I_TOP = I_SH + SG[5];
/** Half cross-section (x >= 0) as NH points [x, y] from the bottom centre up and over to the top centre. */
function ringHalf(p) {
  const C = [[0, p.yF], [p.wF, p.yF], [p.wB, p.yB], [p.wR, p.yR], [0, p.yR]], L = [], U = [];
  for (let i = 0; i < 4; i++) { const dx = C[i + 1][0] - C[i][0], dy = C[i + 1][1] - C[i][1], l = Math.hypot(dx, dy); L.push(l); U.push(l > 1e-9 ? [dx / l, dy / l] : [0, 0]); }
  let i1 = Math.min(p.rF, L[0] * 0.98), o1 = p.rF, i2 = p.rB, o2 = p.rB2, i3 = p.rR, o3 = Math.min(p.rR2, L[3] * 0.98);
  let s = L[1] / (o1 + i2 + 1e-9); if (s < 1) { o1 *= s; i2 *= s; }
  s = L[2] / (o2 + i3 + 1e-9); if (s < 1) { o2 *= s; i3 *= s; }
  const A = (i, d) => [C[i][0] - U[i - 1][0] * d, C[i][1] - U[i - 1][1] * d], B = (i, d) => [C[i][0] + U[i][0] * d, C[i][1] + U[i][1] * d];
  const W = i => Math.sqrt(Math.max(0, (1 + U[i - 1][0] * U[i][0] + U[i - 1][1] * U[i][1]) / 2)) ** (p.sq || 1);
  const pts = [[0, p.yF]], line = (P, Q, n) => { for (let k = 1; k <= n; k++) pts.push([P[0] + (Q[0] - P[0]) * k / n, P[1] + (Q[1] - P[1]) * k / n]); }, arc = (P, Cc, Q, w, n) => { for (let k = 1; k <= n; k++) pts.push(conic(P, Cc, Q, w, k / n)); };
  const A1 = A(1, i1), B1 = B(1, o1), A2 = A(2, i2), B2 = B(2, o2), A3 = A(3, i3), B3 = B(3, o3);
  line(C[0], A1, SG[0]); arc(A1, C[1], B1, W(1), SG[1]); line(B1, A2, SG[2]); arc(A2, C[2], B2, W(2), SG[3]); line(B2, A3, SG[4]); arc(A3, C[3], B3, W(3), SG[5]); line(B3, C[4], SG[6]);
  const hb = Math.max(p.yB - p.yF, 1e-6), hu = Math.max(p.yR - p.yB, 1e-6);
  for (let i = I_ROCK; i <= I_UP; i++) { const q = pts[i], t = clamp((q[1] - p.yF) / hb, 0, 1); q[0] += p.bulge * 4 * t * (1 - t); }                 // barrel of the lower body side
  for (let i = I_BELT; i <= I_TOP; i++) { const q = pts[i], t = clamp((q[1] - p.yB) / hu, 0, 1); q[0] += p.bulgeU * 4 * t * (1 - t); }               // curvature of the glass / fender top
  if (p.wR > 1e-6) for (let i = I_SH; i < NH; i++) { const q = pts[i]; q[1] += p.cr * (1 - Math.pow(clamp(q[0] / p.wR, 0, 1), p.ck)); }           // roof / hood crown
  else for (let i = I_SH; i < NH; i++) pts[i][1] += p.cr;
  return pts;
}

// ---------------------------------------------------------------------------------------------------------------------
// Hull: section parameters along z, plan closure at the ends, wheel-arch flares, surface queries
// ---------------------------------------------------------------------------------------------------------------------
const HULL_DEF = { wF: 2.5, yF: 0.7, wB: 2.8, yB: 3, wR: 2.2, yR: 5, yT: 5.2, rF: 0.25, rB: 0.3, rR: 0.4, bulge: 0.04, bulgeU: 0.04, ck: 2, sq: 1 };
function makeHull(S) {
  const F = {}; for (const k in HULL_DEF) F[k] = fnOf(S[k] ?? HULL_DEF[k]);
  F.rB2 = fnOf(S.rB2 ?? S.rB ?? HULL_DEF.rB); F.rR2 = fnOf(S.rR2 ?? S.rR ?? HULL_DEF.rR);
  const { z0, z1 } = S, N = S.nose, T = S.tail, arches = S.arches || [];
  const sup = (t, p) => t >= 1 ? 1 : Math.pow(1 - Math.pow(1 - Math.max(t, 0), p), 1 / p);
  const pf = z => sup((z - z0) / N.a, N.p) * sup((z1 - z) / T.a, T.p);                                       // plan-view width factor (superellipse nose and tail)
  const sec = z => { const f = pf(z), yR = F.yR(z); return { f, wF: F.wF(z) * f, yF: F.yF(z), wB: F.wB(z) * f, yB: F.yB(z), wR: F.wR(z) * f, yR, cr: F.yT(z) - yR, rF: F.rF(z), rB: F.rB(z), rB2: F.rB2(z), rR: F.rR(z), rR2: F.rR2(z), bulge: F.bulge(z) * f, bulgeU: F.bulgeU(z) * f, ck: F.ck(z), sq: F.sq(z) }; };
  const ring = z => {
    const p = sec(z), pts = ringHalf(p);
    for (const a of arches) if (a.fh && Math.abs(z - a.z) < a.R + a.fw) for (let i = I_ROCK; i <= I_UP; i++) {                 // wheel-arch flare: the body swells around the opening
      const q = pts[i], d = Math.hypot(z - a.z, q[1] - a.y) - a.R; if (d >= a.fw) continue;
      const t = Math.max(d, 0) / a.fw, wgt = i < I_LO ? (i - I_ROCK) / SG[1] : 1; q[0] += a.fh * p.f * wgt * (a.sharp ? 1 - Math.pow(t, 4) : 1 - t * t * (3 - 2 * t)); }
    return pts;
  };
  /** x of the body side at (z, y); null when y is outside the section there */
  const sideX = (z, y) => { const pts = ring(z); for (let i = I_ROCK; i < I_TOP; i++) { const a = pts[i], b = pts[i + 1]; if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) return a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]); } return null; };
  /** y of the upper surface (hood / glass / roof) at (x, z) */
  const topY = (x, z) => { const pts = ring(z); x = Math.abs(x); for (let i = I_UP; i < NH - 1; i++) { const a = pts[i], b = pts[i + 1]; if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); } return pts[NH - 1][1]; };
  /** z of the nose (end = -1) or tail (end = +1) surface at (x, y) */
  const endZ = (x, y, end) => { x = Math.abs(x); let lo = end < 0 ? z0 : z1, hi = end < 0 ? z0 + N.a : z1 - T.a; for (let k = 0; k < 34; k++) { const m = (lo + hi) / 2, sx = sideX(m, y); if (sx == null || sx < x) lo = m; else hi = m; } return (lo + hi) / 2; };
  return { S, F, z0, z1, N, T, pf, sec, ring, sideX, topY, endZ, arches };
}

/** Triangulated hull: [[v0, v1, v2], ...] with v = [x, y, z, nx, ny, nz] (smooth normals, welded across seams). inset > 0 shrinks along the normals (inner shell). */
function gridTris(H, dz = 0.11, inset = 0) {
  const { z0, z1, N, T } = H, zs = [], m = 12;
  for (let k = 0; k <= m; k++) { const w = k / m, tn = 1 - Math.pow(1 - Math.pow(w, N.p), 1 / N.p), tt = 1 - Math.pow(1 - Math.pow(w, T.p), 1 / T.p); if (tn < 0.5) zs.push(z0 + N.a * tn); if (tt < 0.5) zs.push(z1 - T.a * tt); }
  const za = z0 + N.a * 0.5, zb = z1 - T.a * 0.5, n = Math.max(2, Math.round((zb - za) / dz)); for (let k = 0; k <= n; k++) zs.push(za + (zb - za) * k / n);
  zs.sort((a, b) => a - b);
  const NR = 2 * NH - 2, V = [];
  for (const z of zs) { const pts = H.ring(z); for (let r = 0; r < NR; r++) { const q = r < NH ? pts[r] : pts[NR - r]; V.push([r < NH ? q[0] : -q[0], q[1], z, 0, 0, 0]); } }
  const tris = [], add = (a, b, c) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (nx * nx + ny * ny + nz * nz > 1e-18) tris.push([a, b, c, nx, ny, nz]); };
  for (let j = 0; j < zs.length - 1; j++) for (let r = 0; r < NR; r++) { const a = V[j * NR + r], b = V[j * NR + (r + 1) % NR], c = V[(j + 1) * NR + r], d = V[(j + 1) * NR + (r + 1) % NR]; add(a, b, c); add(b, d, c); }
  // smooth normals, welded by position (ring seam, collapsed tip rings, centre line)
  const acc = new Map(), key = v => Math.round(v[0] * 2e4) + '_' + Math.round(v[1] * 2e4) + '_' + Math.round(v[2] * 2e4);
  for (const t of tris) for (let i = 0; i < 3; i++) { const k = key(t[i]); let a = acc.get(k); if (!a) acc.set(k, a = [0, 0, 0]); a[0] += t[3]; a[1] += t[4]; a[2] += t[5]; }
  for (const v of V) { const a = acc.get(key(v)); if (!a) continue; const l = Math.hypot(a[0], a[1], a[2]) || 1; v[3] = a[0] / l; v[4] = a[1] / l; v[5] = a[2] / l; }
  if (inset) for (const v of V) { v[0] -= v[3] * inset; v[1] -= v[4] * inset; v[2] -= v[5] * inset; }
  return tris.map(t => [t[0], t[1], t[2]]);
}

// ---------------------------------------------------------------------------------------------------------------------
// Skin: named triangle sets + conforming convex clipping
// ---------------------------------------------------------------------------------------------------------------------
const EPS = 1e-7;
const lexLess = (a, b) => a[0] !== b[0] ? a[0] < b[0] : a[1] !== b[1] ? a[1] < b[1] : a[2] < b[2];
function lerpV(P, Q, t) { const nx = P[3] + (Q[3] - P[3]) * t, ny = P[4] + (Q[4] - P[4]) * t, nz = P[5] + (Q[5] - P[5]) * t, l = Math.hypot(nx, ny, nz) || 1; return [P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t, P[2] + (Q[2] - P[2]) * t, nx / l, ny / l, nz / l]; }
/** Split triangle T by the convex region `planes`: inside pieces -> ins, the exact remainder -> outs. Points created on T's own edges depend only on that edge, so neighbours stay watertight. */
function splitTri(T, planes, ins, outs) {
  const n = planes.length, D = new Array(n); let allIn = true;
  for (let k = 0; k < n; k++) { const P = planes[k], d0 = P[0] * T[0][0] + P[1] * T[0][1] + P[2] * T[0][2] + P[3], d1 = P[0] * T[1][0] + P[1] * T[1][1] + P[2] * T[1][2] + P[3], d2 = P[0] * T[2][0] + P[1] * T[2][1] + P[2] * T[2][2] + P[3];
    if (d0 < -EPS && d1 < -EPS && d2 < -EPS) { outs.push(T); return; } if (d0 < -EPS || d1 < -EPS || d2 < -EPS) allIn = false; D[k] = [d0, d1, d2]; }
  if (allIn) { ins.push(T); return; }
  let poly = [{ b: [1, 0, 0], m: 5, v: T[0], t: 0 }, { b: [0, 1, 0], m: 3, v: T[1], t: 1 }, { b: [0, 0, 1], m: 6, v: T[2], t: 2 }];
  for (let k = 0; k < n && poly.length; k++) {
    const d = D[k], dist = poly.map(q => q.b[0] * d[0] + q.b[1] * d[1] + q.b[2] * d[2]); if (!dist.some(x => x < -EPS)) continue;
    const np = [], L = poly.length;
    for (let i = 0; i < L; i++) {
      const a = poly[i], b = poly[(i + 1) % L], da = dist[i], db = dist[(i + 1) % L], ina = da >= -EPS, inb = db >= -EPS;
      if (ina) np.push(a);
      if (ina !== inb) {
        const mm = a.m & b.m;
        if (mm) {                                                          // crossing on an original edge of T: compute it from that edge alone, endpoints in canonical order
          const e = mm & 1 ? 0 : mm & 2 ? 1 : 2; let pi = e, qi = (e + 1) % 3; if (lexLess(T[qi], T[pi])) { const s = pi; pi = qi; qi = s; }
          const t = d[pi] / (d[pi] - d[qi]); if (!(t > 1e-7 && t < 1 - 1e-7)) continue;
          const bb = [0, 0, 0]; bb[pi] = 1 - t; bb[qi] = t; np.push({ b: bb, m: mm, v: lerpV(T[pi], T[qi], t), t: -1 });
        } else {
          const t = da / (da - db); if (!(t > 1e-7 && t < 1 - 1e-7)) continue;
          const bb = [a.b[0] + (b.b[0] - a.b[0]) * t, a.b[1] + (b.b[1] - a.b[1]) * t, a.b[2] + (b.b[2] - a.b[2]) * t], v = [0, 0, 0, 0, 0, 0];
          for (let c = 0; c < 6; c++) v[c] = bb[0] * T[0][c] + bb[1] * T[1][c] + bb[2] * T[2][c]; const l = Math.hypot(v[3], v[4], v[5]) || 1; v[3] /= l; v[4] /= l; v[5] /= l;
          np.push({ b: bb, m: 0, v, t: -1 });
        }
      }
    }
    poly = np;
  }
  if (poly.length < 3) { outs.push(T); return; }
  if (poly.length === 3 && poly.every(q => q.t >= 0)) { ins.push(T); return; }
  const a2 = (p, q, r) => (q.b[1] - p.b[1]) * (r.b[2] - p.b[2]) - (q.b[2] - p.b[2]) * (r.b[1] - p.b[1]);                 // twice the area in barycentric 2D (T itself = 1)
  const emit = (list, p, q, r) => { const a = a2(p, q, r); if (a > 1e-9) list.push([p.v, q.v, r.v]); else if (a < -1e-9) list.push([p.v, r.v, q.v]); };
  for (let i = 1; i < poly.length - 1; i++) emit(ins, poly[0], poly[i], poly[i + 1]);
  // remainder T \ P
  const L = poly.length, anchors = []; for (let i = 0; i < L; i++) if (poly[i].m) anchors.push(i);
  const TV = [{ b: [1, 0, 0], v: T[0] }, { b: [0, 1, 0], v: T[1] }, { b: [0, 0, 1], v: T[2] }];
  const tri2 = (pts, holes) => { const c = pts.map(q => new THREE.Vector2(q.b[1], q.b[2])), hs = holes.map(h => h.map(q => new THREE.Vector2(q.b[1], q.b[2]))), all = pts.concat(...holes); for (const f of THREE.ShapeUtils.triangulateShape(c, hs)) emit(outs, all[f[0]], all[f[1]], all[f[2]]); };
  if (!anchors.length) { tri2(TV, [poly.slice().reverse()]); return; }
  const sOf = q => { if (q.t >= 0) return q.t; const e = q.m & 1 ? 0 : q.m & 2 ? 1 : 2; return e + q.b[(e + 1) % 3]; };
  for (let ai = 0; ai < anchors.length; ai++) {
    const i0 = anchors[ai], i1 = anchors[(ai + 1) % anchors.length], inner = []; for (let i = (i0 + 1) % L; i !== i1; i = (i + 1) % L) inner.push(poly[i]);
    if (anchors.length > 1 && !inner.length && (poly[i0].m & poly[i1].m)) continue;                                      // this side of P lies along an edge of T
    const ss = sOf(poly[i0]); let se = sOf(poly[i1]); if (se <= ss + 1e-12) se += 3;
    const pg = [poly[i0]]; for (let k = Math.floor(ss) + 1; k < se - 1e-12; k++) pg.push(TV[k % 3]); if (i1 !== i0) pg.push(poly[i1]); for (let i = inner.length - 1; i >= 0; i--) pg.push(inner[i]);
    if (pg.length === 3) emit(outs, pg[0], pg[1], pg[2]); else if (pg.length > 3) tri2(pg, []);
  }
}
class Skin {
  constructor(tris) { this.parts = { body: tris }; this.log = []; }
  /** Move everything of `from` that lies inside the region to part `to` (null deletes it). */
  paint(to, planes, from = 'body', tag) {
    if (tag) this.log.push({ planes, tag });
    for (const f of Array.isArray(from) ? from : [from]) { const src = this.parts[f]; if (!src || !src.length) continue; const ins = [], outs = []; for (const T of src) splitTri(T, planes, ins, outs); this.parts[f] = outs; if (to && ins.length) (this.parts[to] ||= []).push(...ins); }
    return this;
  }
  paintAll(to, regions, from, tag) { for (const r of regions) this.paint(to, r, from, tag); return this; }
  static geo(tris) { const n = tris.length, pos = new Float32Array(n * 9), nor = new Float32Array(n * 9); let o = 0; for (const T of tris) for (let i = 0; i < 3; i++) { const v = T[i]; pos[o] = v[0]; pos[o + 1] = v[1]; pos[o + 2] = v[2]; nor[o] = v[3]; nor[o + 1] = v[4]; nor[o + 2] = v[5]; o += 3; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); return g; }
  /** mats: { part: material | [material, meshOptions] } */
  build(mats) { const g = new THREE.Group(); for (const k in this.parts) { const t = this.parts[k]; if (!t.length) continue; const e = mats[k]; if (!e) throw new Error('vehicles: no material for part ' + k); const [m, o] = Array.isArray(e) ? e : [e, {}]; g.add(mesh(Skin.geo(t), m, o)); } return g; }
}

// ---------------------------------------------------------------------------------------------------------------------
// Shared materials
// ---------------------------------------------------------------------------------------------------------------------
const GLASS_OPT = { noAO: true, cast: false };
const MT = {
  glassW: () => M.paint(0x161c22, { rough: 0.04, metal: 0.35, transparent: true, opacity: 0.5, envMapIntensity: 1.5, depthWrite: false }),    // windshield and front door glass (light tint)
  glassP: () => M('glassTint'),
  glassD: () => M.paint(0x040506, { rough: 0.13, metal: 0.6, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6 }),                                       // opaque limo-tint privacy glass (van living area)                                                                                                           // privacy glass
  gloss: () => M.paint(0x060607, { rough: 0.08, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.2 }),                             // gloss black trim, pillars, roof glass
  seal: () => M.paint(0x070707, { rough: 0.7 }),                                                                                           // rubber seals
  gap: () => M.paint(0x020202, { rough: 1 }),                                                                                              // shut lines, openings
  plastic: () => M.paint(0x161718, { rough: 0.78 }),                                                                                       // textured black cladding
  plasticGrey: () => M.paint(0x2c2e31, { rough: 0.7 }),
  chrome: () => M('chrome'),
  satin: () => M.paint(0xb4b8bd, { rough: 0.28, metal: 1 }),                                                                               // satin aluminium
  alloy: () => M.paint(0xc9cdd2, { rough: 0.2, metal: 1, envMapIntensity: 1.2 }),                                                          // bright machined alloy
  alloyDark: () => M.paint(0x2a2b2e, { rough: 0.32, metal: 0.9 }),                                                                         // dark grey / gunmetal wheels
  alloyBlack: () => M.paint(0x0d0d0e, { rough: 0.38, metal: 0.7 }),                                                                        // satin black wheels
  lens: () => M.paint(0xaab3bd, { rough: 0.14, metal: 0.9, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.4 }),                // clear lamp lens over a reflector
  lensDark: () => M.paint(0x14171a, { rough: 0.05, metal: 0.6, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.5 }),
  drl: () => M.paint(0xf2f6ff, { rough: 0.3, emissive: 0xdfe8ff, emissiveIntensity: 0.9 }),                                                 // white LED light guide
  amber: () => M.paint(0xd97a12, { rough: 0.2, emissive: 0xff8a10, emissiveIntensity: 0.25 }),
  red: () => M.paint(0x4a0306, { rough: 0.1, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0xff1408, emissiveIntensity: 0.06 }),         // tail lamp lens
  redLit: () => M.paint(0xb00e0a, { rough: 0.25, emissive: 0xff1a0c, emissiveIntensity: 0.45 }),                                            // tail lamp light guide
  liner: () => M.paint(0x0b0b0c, { rough: 0.95, side: THREE.DoubleSide }),                                                                 // wheel-well liner
  shell: () => M.paint(0x121214, { rough: 0.9, side: THREE.BackSide }),                                                                    // cabin inner shell (seen through the glass)
  cabin: () => M.paint(0x1a1a1c, { rough: 0.8 }),
  disc: () => M.paint(0x9a9da2, { rough: 0.35, metal: 1 }),
  plate: () => M.paint(0xdfe0dc, { rough: 0.5 }),
};
const mt = k => MT[k]();

// ---------------------------------------------------------------------------------------------------------------------
// Wheels
// ---------------------------------------------------------------------------------------------------------------------
/**
 * One wheel, axle along X, outer face toward +X, centred on the origin.
 * o: { R: tyre radius, w: tyre width, rim: rim radius, style: 'split' | 'blade' | 'twin' | 'steel', mat: rim material, at: all-terrain tread, caliper: colour | null, seg }
 */
function wheel(o) {
  const { R, w, rim } = o, hw = w / 2, sw = R - rim, g = new THREE.Group(), w0 = new THREE.Group(), seg = o.seg || 44, rm = o.mat || mt('alloy');
  // tyre: sidewall bulge, rounded shoulders, circumferential grooves
  const half = [[rim - 0.012, hw * 0.74], [rim + sw * 0.1, hw * 0.93], [rim + sw * 0.45, hw], [R - sw * 0.28, hw * 0.985], [R - 0.06, hw * 0.92], [R - 0.016, hw * 0.8]];
  const gd = o.at ? 0.045 : 0.028, gw = o.at ? 0.05 : 0.03, cs = o.at ? [0.36] : [0.47, 0.16], tread = [];
  for (const c of cs) { const a = c * hw; tread.push([R, a + gw * 1.5], [R, a + gw], [R - gd, a + gw * 0.6], [R - gd, a - gw * 0.6], [R, a - gw], [R, a - gw * 1.5]); }
  const prof = [...half.map(p => [p[0], -p[1]]), ...tread.map(p => [p[0], -p[1]]), ...tread.slice().reverse(), ...half.slice().reverse()];
  w0.add(lathe(prof, M('rubberBlack'), { seg }));
  if (o.at) { const n = 26, lug = M('rubberBlack'); for (let k = 0; k < n; k++) for (const s of [-1, 1]) { const ph = (k + (s > 0 ? 0.5 : 0)) / n * Math.PI * 2, b = box(0.07, hw * 0.4, Math.PI * 2 * R / n * 0.56, lug); b.position.set(Math.cos(ph) * (R - 0.04), s * hw * 0.74, Math.sin(ph) * (R - 0.04)); b.rotation.y = -ph; w0.add(b); }
    for (let k = 0; k < n; k++) { const ph = (k + 0.25) / n * Math.PI * 2, b = box(0.05, hw * 0.5, Math.PI * 2 * R / n * 0.6, lug); b.position.set(Math.cos(ph) * (R - 0.028), 0, Math.sin(ph) * (R - 0.028)); b.rotation.y = -ph; w0.add(b); } }
  // rim barrel + lip
  const face = hw * (o.dish ?? 0.62);                                         // axial position of the spoke face
  w0.add(lathe([[rim - 0.1, -hw * 0.8], [rim + 0.02, -hw * 0.8], [rim + 0.02, -hw * 0.7]], rm, { seg }));
  w0.add(lathe([[rim + 0.02, hw * 0.7], [rim + 0.022, hw * 0.83], [rim - 0.02, hw * 0.845], [rim - 0.045, hw * 0.78], [rim - 0.06, face - 0.02], [rim - 0.075, -hw * 0.8]], rm, { seg }));
  // brake disc + caliper behind the spokes
  w0.add(cyl(rim * 0.74, 0.07, mt('disc'), { seg: 32, at: [0, face - 0.3, 0] }), cyl(rim * 0.36, 0.2, M('blackMetal'), { seg: 20, at: [0, face - 0.32, 0] }));
  if (o.caliper !== null) { const c = box(rim * 0.26, 0.2, rim * 0.62, M.paint(o.caliper ?? 0x8a8d92, { rough: 0.4, metal: 0.4 }), { r: 0.03 }); c.position.set(rim * 0.62, face - 0.28, 0); const cg = new THREE.Group(); cg.add(c); cg.rotation.y = o.calAng ?? 0.6; w0.add(cg); }
  // spokes
  const sp = new THREE.Group(), r0 = rim * 0.2, r1 = rim - 0.045, th = o.spokeT ?? 0.085;
  const spoke = (pts, ang, y = face - th) => { const m = extrude(pts, th, rm, { bevel: 0.012, bevelSeg: 1, lay: true }); const h = new THREE.Group(); h.add(m); h.position.y = y; h.rotation.y = ang; sp.add(h); };
  const st = o.style || 'split';
  if (st === 'split') { const N = o.n || 6; for (let k = 0; k < N; k++) for (const s of [-1, 1]) { const a0 = s * 0.2, a1 = s * (Math.PI / N - 0.07), wv = 0.03, P = (r, a, d) => [r * Math.sin(a) + d * Math.cos(a), r * Math.cos(a) - d * Math.sin(a)];
      spoke([P(r0, a0, -wv * 1.5), P(r1, a1, -wv), P(r1, a1, wv), P(r0, a0, wv * 1.5)], k / N * Math.PI * 2); } }
  else if (st === 'twin') { const N = o.n || 5; for (let k = 0; k < N; k++) for (const s of [-1, 1]) { const off = s * 0.075, wv = 0.032; spoke([[off - wv * 1.2, r0 * 0.8], [off * 1.5 - wv, r1], [off * 1.5 + wv, r1], [off + wv * 1.2, r0 * 0.8]], k / N * Math.PI * 2); } }
  else if (st === 'blade') { const N = o.n || 5; for (let k = 0; k < N; k++) { const sk = 0.26;                            // wide turbine blades, swept
      spoke([[-0.07, r0 * 0.7], [-0.2 + sk, r1 * 0.72], [-0.3 + sk * 1.5, r1], [0.02 + sk * 1.5, r1], [0.04 + sk, r1 * 0.72], [0.085, r0 * 0.7]], k / N * Math.PI * 2); } }
  else if (st === 'steel') {                                                                                             // pressed steel wheel: dished disc, vent slots, exposed lugs
    w0.add(lathe([[rim - 0.05, face - 0.03], [rim * 0.86, face - 0.06], [rim * 0.66, face - 0.02], [rim * 0.5, face + 0.05], [rim * 0.4, face + 0.07], [0.001, face + 0.07]], rm, { seg }));
    const N = o.n || 10, hole = mt('gap'); for (let k = 0; k < N; k++) { const ph = k / N * Math.PI * 2, d = cyl(rim * 0.075, 0.02, hole, { seg: 12 }); d.scale.set(1.5, 1, 1); d.position.set(Math.sin(ph) * rim * 0.76, face - 0.045, Math.cos(ph) * rim * 0.76); d.rotation.y = ph; w0.add(d); }
  }
  w0.add(sp);
  // hub, centre cap, lug nuts
  if (st !== 'steel') w0.add(cyl(rim * 0.24, 0.12, rm, { seg: 24, at: [0, face - 0.1, 0], rTop: rim * 0.2 }), cyl(rim * 0.11, 0.03, o.cap || mt('gloss'), { seg: 20, at: [0, face + 0.02, 0] }));
  else w0.add(cyl(rim * 0.2, 0.16, o.cap || rm, { seg: 20, at: [0, face + 0.07, 0], rTop: rim * 0.15 }));
  const ln = o.lugs ?? 5; for (let k = 0; k < ln; k++) { const ph = (k + 0.5) / ln * Math.PI * 2, rr = rim * (st === 'steel' ? 0.3 : 0.165); w0.add(cyl(0.022, 0.05, st === 'steel' ? mt('satin') : mt('alloyBlack'), { seg: 6, at: [Math.sin(ph) * rr, face + (st === 'steel' ? 0.06 : 0.0), Math.cos(ph) * rr] })); }
  w0.rotation.z = -Math.PI / 2; g.add(w0);
  return g;
}

/** Wheel-well: a painted return lip on the arch edge, a dark liner tub behind it and its end wall. */
function wheelWell(H, a, sx, lipMat, depth = 1.15) {
  const g = new THREE.Group(), n = 40, P = [], xs = H.sideX(a.z, a.y + a.R * 0.6) ?? 2.5, xin = xs - depth;
  for (let k = 0; k <= n; k++) { const th = -0.9 + (Math.PI + 1.8) * k / n, z = a.z + a.R * Math.cos(th), y = a.y + a.R * Math.sin(th), x = H.sideX(z, y); if (x == null || x < xin + 0.2) continue; P.push([x, y, z]); }
  if (P.length < 3) return g;
  const o = P.map(p => [sx * (p[0] + 0.004), p[1], p[2]]), l = P.map(p => [sx * (p[0] - 0.13), p[1], p[2]]), i = P.map(p => [sx * xin, p[1], p[2]]);
  g.add(loft([o, l], M.paint(0x101012, { rough: 0.8, side: THREE.DoubleSide }), { closed: false, flip: sx < 0, cast: false }), loft([l, i], mt('liner'), { closed: false, cast: false }));
  const fan = [[sx * xin, a.y, a.z], ...i]; const pos = [], idx = []; fan.forEach(p => pos.push(...p)); for (let k = 1; k < fan.length - 1; k++) idx.push(0, k, k + 1);
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fg.setIndex(idx); fg.computeVertexNormals(); g.add(mesh(fg, mt('liner'), { cast: false }));
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Vehicle assembly helpers
// ---------------------------------------------------------------------------------------------------------------------
const mirX = poly => poly.map(p => [-p[0], p[1]]);
const one = e => Array.isArray(e) ? e[0] : e;
function carKit(S) {
  const H = makeHull(S), sk = new Skin(gridTris(H, S.dz || 0.11)), g = new THREE.Group(), F = H.F;
  const xAt = a => H.sideX(a.z, a.y + a.R * 0.6) ?? 2.5;
  for (const a of H.arches) for (const sx of [1, -1]) sk.paint(null, RG.side(circlePoly(a.z, a.y, a.R, 44), sx, 0, xAt(a) - (a.depth || 1.15)));
  const K = {
    H, sk, g, S, F,
    /** side-window outline (side view): between the belt line + mBot and the roof-rail line - mTop, for z in [zA, zB]; optional straight cuts [[a, b], ...] keep the left of a -> b */
    dlo(zA, zB, mTop, mBot, cuts = []) { const pts = []; for (let z = zA; z <= zB + 1e-6; z += 0.1) { const t = F.yR(z) - mTop, b = F.yB(z) + mBot; if (t > b + 0.02) pts.push([z, t], [z, b]); } let P = hull2(pts); for (const [a, b] of cuts) P = clip2(P, a, b); return P; },
    /** glass outline in top view between z = zb (front edge, centre bowed forward by bow) and zt (rear edge, centre bowed rearward by bowT), inset from the shoulder line */
    topGlass(zb, zt, o = {}) { const ins = o.inset ?? 0.3, bow = o.bow ?? 0.3, bowT = o.bowT ?? 0.08, pts = [], hw = z => Math.max(0.05, F.wR(z) * H.pf(z) - ins);
      for (let k = -10; k <= 10; k++) { const s = k / 10; let z = zb + bow * s * s; pts.push([s * hw(z), z]); z = zt - bowT * s * s; pts.push([s * hw(z), z]); }
      for (let z = zb + bow; z <= zt - bowT; z += 0.15) pts.push([hw(z), z], [-hw(z), z]);
      return hull2(pts); },
    onSide: (z, y, sx, off = 0) => [sx * ((H.sideX(z, y) ?? 0) + off), y, z],
    onTop: (x, z, off = 0) => [x, H.topY(x, z) + off, z],
    onEnd: (x, y, end, off = 0) => [x, y, H.endZ(x, y, end) + end * off],
    /** thin painted line on the body side (both sides unless sx is given) */
    sideLine(pts, w = 0.02, to = 'gap', from = 'body', sides = [1, -1]) { for (const sx of sides) sk.paintAll(to, lineRegions(pts, w, P => RG.side(P, sx)), from); },
    topLine(pts, ymin, w = 0.02, to = 'gap', from = 'body') { sk.paintAll(to, lineRegions(pts, w, P => RG.top(P, ymin)), from); },
    endLine(pts, sz, zlim, w = 0.02, to = 'gap', from = 'body') { sk.paintAll(to, lineRegions(pts, w, P => RG.end(P, sz, zlim)), from); },
    /** round bar laid on the nose / tail surface along y = const */
    endBar(end, y, x0, x1, r, mat, off = 0.01, n = 14) { const pts = []; for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n; pts.push(K.onEnd(x, y, end, off)); } return tube(pts, r, mat, { radial: 6, seg: n * 2 }); },
    /** door mirror: housing + glass + foot. Outer edge reaches x = xOut. */
    mirror(z, y, sx, xOut, o = {}) { const m = new THREE.Group(), xb = H.sideX(z, y - 0.25) ?? 2.5, hh = o.h || 0.36, dd = o.d || 0.26, wd = Math.min(o.w || 0.54, Math.max(0.3, xOut - xb + 0.1)), cm = o.mat || mt('gloss'), x0 = xOut - wd;
      m.add(box(wd, hh, dd, o.cap || cm, { r: Math.min(hh, dd, wd) * 0.42, at: [xOut - wd / 2, 0, 0] }), box(wd - 0.09, hh - 0.09, 0.02, M('mirror'), { r: 0.008, at: [xOut - wd / 2, 0, dd / 2 - 0.004] }),
        beam([xb - 0.03, -0.22, 0.02], [x0 + 0.1, -hh / 2 + 0.05, 0], 0.16, 0.07, mt('gloss'), { r: 0.025 }));
      m.position.set(0, y, z); if (sx < 0) m.scale.x = -1; return m; },
    /** exterior door handle on the body side */
    handle(z, y, sx, o = {}) { const p = K.onSide(z, y, sx, 0.012), L = o.L || 0.5, h = new THREE.Group(); h.add(box(0.055, 0.085, L, o.mat || mt('chrome'), { r: 0.026 })); if (o.strip) h.add(box(0.02, 0.02, L * 0.9, o.strip, { at: [0.022, 0.012, 0] })); h.position.set(p[0], p[1], p[2]); if (sx < 0) h.scale.x = -1; return h; },
    /** wiper lying on the glass: pivot at [x0, z0], blade tip toward [x1, z1] */
    wiper(x0, z0, x1, z1) { const w = new THREE.Group(), a = K.onTop(x0, z0, 0.05), b = K.onTop(x1, z1, 0.045), mid = K.onTop((x0 + x1) / 2, (z0 + z1) / 2, 0.06), m = mt('plastic');
      w.add(rod(a, mid, 0.014, m, { seg: 6 }), rod(mid, b, 0.011, m, { seg: 6 }), cyl(0.035, 0.05, m, { seg: 10, at: [a[0], a[1] - 0.04, a[2]] }));
      const p0 = K.onTop(x0 + (x1 - x0) * 0.3, z0 + (z1 - z0) * 0.3, 0.03), p1 = K.onTop(x0 + (x1 - x0) * 1.08, z0 + (z1 - z0) * 1.08, 0.03); w.add(beam(p0, p1, 0.035, 0.03, m)); return w; },
    /** cabin: dashboard, steering wheel and seats, visible through the glass. rows: [{ z, y, seats: [x...], w }] */
    cabin(o) { const c = new THREE.Group(), m = o.mat || mt('cabin');
      const seat = (w, tall) => { const s = new THREE.Group(); s.add(box(w, 0.42, 1.5, m, { r: 0.13, at: [0, 0.21, 0] })); const b = new THREE.Group(); b.add(box(w, tall, 0.4, m, { r: 0.14, at: [0, tall / 2, 0] }), box(Math.min(0.8, w * 0.5), 0.5, 0.3, m, { r: 0.1, at: [0, tall + 0.3, 0.02] }), box(0.08, 0.2, 0.08, m, { at: [0, tall + 0.05, 0.02] })); b.position.set(0, 0.25, 0.72); b.rotation.x = 0.26; s.add(b); return s; };
      for (const r of o.rows) for (const x of r.seats) { const s = seat(r.w || 1.55, r.tall || 1.95); s.position.set(x, r.y, r.z); c.add(s); }
      if (o.dash) { const d = o.dash; c.add(box(d.w, d.h || 0.9, d.d || 1.5, mt('cabin'), { r: 0.22, at: [0, d.y - (d.h || 0.9) / 2, d.z] }));
        const sw = new THREE.Group(); sw.add(torus(0.56, 0.05, mt('cabin'), { rseg: 8, seg: 28 }), box(0.9, 0.12, 0.05, mt('cabin'), { r: 0.02 }), rod([0, 0, 0], [0, -0.3, -0.9], 0.07, mt('cabin'), { seg: 8 })); sw.position.set(-(d.wheelX ?? 1.25), d.y + 0.12, d.z + (d.d || 1.5) / 2 + 0.35); sw.rotation.x = -0.42; c.add(sw); }
      return c; },
    finish(mats, o = {}) {
      g.add(sk.build(mats));
      const sh = new Skin(gridTris(H, o.shellDz || 0.4, o.inset ?? 0.07)); for (const e of sk.log) if (e.tag === 'glass') sh.paint(null, e.planes);      // inner shell with the glazing cut out
      if (o.shellClip) sh.paint(null, o.shellClip);
      g.add(mesh(Skin.geo(sh.parts.body), mt('shell'), { cast: false }));
      for (const a of H.arches) for (const sx of [1, -1]) {
        g.add(wheelWell(H, a, sx, a.lip || one(mats.body), a.depth));
        const wo = a.wheel; if (!wo) continue;
        const put = x => { const wh = wheel(wo); wh.position.set(sx * x, wo.R, a.z); if (sx < 0) wh.rotation.y = Math.PI; g.add(wh); };
        const xc = xAt(a) - (wo.inset ?? 0.05) - wo.w / 2; put(xc); if (wo.dual) put(xc - wo.w - 0.12);
      }
      return g;
    },
  };
  return K;
}

// ---------------------------------------------------------------------------------------------------------------------
// Black mid-size luxury crossover SUV
// ---------------------------------------------------------------------------------------------------------------------
function suv(f, w) {
  const paint = M.car(0x07070a), xm = w / 2;
  const whl = { R: 1.26, w: 0.78, rim: 0.835, style: 'split', n: 6, mat: mt('alloy'), caliper: 0x7d8086 };
  const K = carKit({
    z0: -7.95, z1: 7.95, nose: { a: 1.9, p: 3.0 }, tail: { a: 1.5, p: 3.4 },
    yT: [[-7.95, 3.05], [-7.9, 3.3], [-7.72, 3.48], [-7.2, 3.6], [-6, 3.78], [-5, 3.92], [-4.3, 4.0], [-4.1, 4.07], [-1.8, 5.22], [-1.35, 5.36], [-0.2, 5.45], [2.5, 5.45], [4.8, 5.37], [6.3, 5.2], [6.5, 5.08], [7.28, 4.12], [7.52, 3.8], [7.8, 3.4], [7.95, 3.0]],
    yR: [[-7.95, 2.95], [-7.72, 3.33], [-7.2, 3.46], [-6, 3.62], [-5, 3.74], [-3.8, 3.87], [-3.5, 3.96], [-1.25, 5.04], [-0.7, 5.18], [0.4, 5.25], [3, 5.25], [5, 5.17], [6.3, 5.04], [6.55, 4.92], [7.3, 4.02], [7.52, 3.7], [7.95, 2.95]],
    yB: [[-7.95, 2.4], [-7.3, 2.95], [-6, 3.15], [-4.8, 3.25], [-3.4, 3.5], [-1, 3.6], [3, 3.78], [5.5, 3.95], [7, 3.7], [7.6, 3.1], [7.95, 2.6]],
    yF: [[-7.95, 1.55], [-7.87, 1.2], [-7.6, 0.98], [-6.6, 0.85], [-3, 0.78], [3, 0.78], [6.3, 0.9], [7.4, 1.05], [7.8, 1.35], [7.95, 1.7]],
    wF: 2.6, wB: [[-7.95, 2.7], [-5, 2.76], [-3, 2.78], [3, 2.78], [5, 2.8], [7.95, 2.72]],
    wR: [[-7.95, 2.3], [-6, 2.42], [-3.8, 2.48], [-3.5, 2.45], [-1.25, 2.16], [0.2, 2.14], [4, 2.1], [6.3, 2.04], [7.3, 2.24], [7.6, 2.4], [7.95, 2.4]],
    rF: 0.3, rB: 0.34, rB2: 0.28, rR: [[-7.95, 0.3], [-3.8, 0.36], [-1.2, 0.42], [6, 0.42], [7.5, 0.3]], rR2: [[-7.95, 0.5], [-3.8, 0.6], [-1.2, 0.7], [6, 0.7], [7.5, 0.45]],
    bulge: 0.05, bulgeU: 0.05,
    arches: [{ z: -4.8, y: 1.3, R: 1.47, fw: 0.42, fh: 0.05, wheel: whl }, { z: 4.6, y: 1.3, R: 1.47, fw: 0.42, fh: 0.05, wheel: whl }],
  });
  const { sk, H, g } = K;
  // glazing
  sk.paint('glassW', RG.top(rpoly(K.topGlass(-4.26, -1.72, { inset: 0.3, bow: 0.62, bowT: 0.12 }), 0.14), 3.8), 'body', 'glass');
  sk.paint('plastic', RG.top(rpoly(K.topGlass(-4.46, -2.0, { inset: 0.16, bow: 0.62 }), 0.1), 3.7));                                   // cowl
  const dlo = rpoly(K.dlo(-3.6, 6.9, 0.3, 0.2, [[[6.8, 3.9], [6.0, 5.0]]]), 0.13);
  for (const sx of [1, -1]) { sk.paint('glassP', RG.side(dlo, sx), 'body', 'glass'); sk.paint('chrome', RG.side(dlo, sx, 0.045));
    sk.paint('gloss', RG.side(rectPoly(0.42, 2, 0.74, 6), sx), 'glassP'); sk.paint('gloss', RG.side(rectPoly(3.78, 2, 4.0, 6), sx), 'glassP'); sk.paint('glassW', RG.side(rectPoly(-4, 2, 0.42, 6), sx), 'glassP'); }
  sk.paint('glassP', RG.top(rpoly(K.topGlass(6.6, 7.24, { inset: 0.26, bow: 0.04, bowT: 0.2 }), 0.14), 3.9), 'body', 'glass');
  sk.paint('gloss', RG.top(rectPoly(-1.55, -1.2, 1.55, 3.4, 0.25), 4.9));                                                              // glass roof panel
  // front lamps, grille, intakes
  const lamp = rpoly(hull2([[1.34, 3.06], [2.05, 2.9], [2.62, 2.96], [2.74, 3.2], [2.4, 3.28], [1.48, 3.24]]), 0.05, 3);
  for (const s of [1, -1]) { const P = s > 0 ? lamp : mirX(lamp);
    for (const cx of [1.72, 2.14]) sk.paint('lensDark', RG.end(circlePoly(s * cx, 3.09, 0.085, 14), -1, -6.2));
    sk.paint('drl', RG.end(rpoly([[s * 1.42, 3.17], [s * 2.6, 3.2], [s * 2.6, 3.25], [s * 1.42, 3.22]], 0.01, 1), -1, -6.2));
    sk.paint('lens', RG.end(P, -1, -6.2)); sk.paint('gloss', RG.end(P, -1, -6.2, 0.03));
    sk.paint('drl', RG.end(rectPoly(s * 2.22, 1.95, s * 2.36, 2.8, 0.04, 2), -1, -6.6)); sk.paint('gloss', RG.end(rectPoly(s * 1.95, 1.75, s * 2.5, 2.84, 0.08, 2), -1, -6.6)); }
  const grille = rpoly([[-1.42, 3.14], [1.42, 3.14], [1.16, 1.98], [-1.16, 1.98]], 0.14, 4);
  sk.paint('grille', RG.end(grille, -1, -7)); sk.paint('chrome', RG.end(grille, -1, -7, 0.055));
  sk.paint('plastic', RG.end(rpoly([[-1.75, 1.72], [1.75, 1.72], [1.55, 1.3], [-1.55, 1.3]], 0.08, 3), -1, -6.9));
  sk.paint('satin', RG.end(rpoly([[-1.35, 1.2], [1.35, 1.2], [1.15, 0.98], [-1.15, 0.98]], 0.05, 2), -1, -6.9));
  // tail lamps, tailgate details, bumper
  for (const s of [1, -1]) {
    sk.paint('redLit', RG.end(rectPoly(s * 2.27, 3.36, s * 2.37, 4.66, 0.03, 2), 1, 7.0)); sk.paint('red', RG.end(rpoly([[s * 2.1, 3.24], [s * 2.62, 3.24], [s * 2.5, 4.78], [s * 2.16, 4.78]], 0.07, 3), 1, 7.0));
    sk.paint('redLit', RG.end(rectPoly(s * 1.14, 3.7, s * 2.1, 3.75, 0.01, 1), 1, 6.2)); sk.paint('red', RG.end(rectPoly(s * 1.06, 3.62, s * 2.12, 3.83, 0.04, 2), 1, 6.2));
    sk.paint('red', RG.end(rectPoly(s * 1.9, 2.0, s * 2.4, 2.1, 0.02, 1), 1, 6.6));
    const ex = rpoly([[s * 1.15, 1.7], [s * 1.95, 1.7], [s * 1.85, 1.4], [s * 1.25, 1.4]], 0.05, 2); sk.paint('gap', RG.end(ex, 1, 6.6)); sk.paint('chrome', RG.end(ex, 1, 6.6, 0.035));
  }
  sk.paint('chrome', RG.end(rectPoly(-1.06, 3.68, 1.06, 3.77, 0.03, 2), 1, 6.6));
  sk.paint('plastic', RG.end(rpoly([[-2.35, 1.82], [2.35, 1.82], [2.2, 1.3], [-2.2, 1.3]], 0.08, 3), 1, 6.4));
  sk.paint('satin', RG.end(rpoly([[-1.0, 1.52], [1.0, 1.52], [0.9, 1.32], [-0.9, 1.32]], 0.04, 2), 1, 6.6), 'plastic');
  // shut lines
  K.sideLine([[-2.95, 1.15], [-2.95, 3.5]]); K.sideLine([[0.58, 1.15], [0.58, 3.7]]); K.sideLine([[-2.95, 1.15], [3.06, 1.15]]);
  K.sideLine([[3.86, 3.86], [3.74, 3.1], [3.45, 2.55], [3.14, 2.0], [3.04, 1.5], [3.06, 1.15]]);
  K.sideLine([[-6.9, 3.2], [-5.4, 3.46], [-3.9, 3.68], [-3.3, 3.62], [-2.95, 3.5]], 0.016);                                                          // hood / fender cut
  K.sideLine([[5.6, 3.6], [6.1, 3.6], [6.1, 3.12], [5.6, 3.12], [5.6, 3.6]], 0.014, 'gap', 'body', [-1]);                               // fuel door
  K.sideLine([[-2.9, 1.45], [3.0, 1.45]], 0.05, 'chrome');                                                                            // bright door-sill moulding
  K.endLine([[-2.04, 2.45], [2.04, 2.45]], 1, 6.5); K.endLine([[-2.04, 2.45], [-2.04, 3.2]], 1, 6.5); K.endLine([[2.04, 2.45], [2.04, 3.2]], 1, 6.5);
  const mats = { body: paint, glassW: [mt('glassW'), GLASS_OPT], glassP: [mt('glassP'), GLASS_OPT], gloss: mt('gloss'), chrome: mt('chrome'), plastic: mt('plastic'), satin: mt('satin'), gap: mt('gap'), lens: mt('lens'), lensDark: mt('lensDark'), drl: mt('drl'), red: mt('red'), redLit: mt('redLit'), grille: mt('lensDark') };
  K.finish(mats);
  // detail
  for (let i = 0; i < 5; i++) { const y = 2.14 + i * 0.2, hw = 1.16 + (1.42 - 1.16) * (y - 1.98) / 1.16 - 0.07; g.add(K.endBar(-1, y, -hw, hw, 0.028, mt('chrome'), 0.012)); }
  g.add(box(1.0, 0.5, 0.02, mt('plate'), { r: 0.008, at: K.onEnd(0, 3.05, 1, 0.03) }));
  for (const sx of [1, -1]) {
    g.add(K.mirror(-3.12, 3.96, sx, xm, { cap: paint, h: 0.4, d: 0.3 }), K.handle(0.12, 3.36, sx, { mat: paint, strip: mt('chrome') }), K.handle(3.3, 3.48, sx, { mat: paint, strip: mt('chrome') }));
    const rail = []; for (let z = -1.0; z <= 5.5; z += 0.42) rail.push(K.onTop(sx * 1.86, z, 0.1)); g.add(tube(rail, 0.035, mt('satin'), { radial: 6 }));
    for (const z of [-0.9, 2.3, 5.35]) { const p = K.onTop(sx * 1.86, z, 0.04); g.add(box(0.07, 0.12, 0.3, mt('satin'), { r: 0.03, at: p })); }
  }
  g.add(K.wiper(-0.25, -4.16, -1.95, -3.74), K.wiper(1.5, -3.9, -0.2, -4.14));
  g.add(sphere(0.1, mt('gloss'), { seg: 12, hseg: 8, scale: [0.45, 0.9, 2.2], at: K.onTop(0, 5.5, 0.02) }));
  g.add(K.cabin({ rows: [{ z: -0.9, y: 1.6, seats: [-1.25, 1.25] }, { z: 2.5, y: 1.65, seats: [0], w: 4.0, tall: 1.8 }], dash: { w: 4.7, y: 3.7, z: -3.0 } }));
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// White electric crossover SUV: smooth grille-less nose, fastback glass roof, flush handles
// ---------------------------------------------------------------------------------------------------------------------
function esuv(f, w) {
  const paint = M.paint(0xf1f1ee, { rough: 0.28, metal: 0.08, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.05, sheen: 0.4, sheenRoughness: 0.4, sheenColor: 0xffffff }), xm = w / 2;   // pearl white
  const whl = { R: 1.17, w: 0.84, rim: 0.8, style: 'blade', n: 5, mat: mt('alloyDark'), caliper: 0x3a3c40, spokeT: 0.07, dish: 0.7 };
  const K = carKit({
    z0: -7.8, z1: 7.8, nose: { a: 2.0, p: 2.6 }, tail: { a: 1.5, p: 3.2 },
    yT: [[-7.8, 2.6], [-7.74, 2.8], [-7.55, 3.0], [-7, 3.2], [-6, 3.45], [-5.2, 3.62], [-4.75, 3.72], [-4.55, 3.8], [-1.75, 5.05], [-1, 5.24], [0.2, 5.3], [2, 5.24], [3.6, 5.03], [5, 4.68], [6.2, 4.3], [6.8, 4.14], [6.95, 4.06], [7.4, 3.9], [7.64, 3.62], [7.76, 3.2], [7.8, 2.8]],
    yR: [[-7.8, 2.5], [-7.55, 2.88], [-7, 3.06], [-6, 3.3], [-5.2, 3.46], [-4.4, 3.58], [-4, 3.68], [-1.35, 4.86], [-0.6, 5.04], [0.5, 5.08], [2, 5.02], [3.6, 4.8], [5, 4.46], [6.2, 4.12], [6.8, 3.98], [7.4, 3.78], [7.64, 3.5], [7.8, 2.7]],
    yB: [[-7.8, 2.1], [-7.2, 2.55], [-6, 2.9], [-4.8, 3.1], [-3.6, 3.32], [-1, 3.5], [2.5, 3.7], [5, 3.88], [6.6, 3.72], [7.4, 3.2], [7.8, 2.5]],
    yF: [[-7.8, 1.45], [-7.7, 1.1], [-7.3, 0.85], [-6.3, 0.68], [-3, 0.62], [3, 0.62], [6.2, 0.8], [7.3, 1.0], [7.7, 1.35], [7.8, 1.75]],
    wF: 2.68, wB: [[-7.8, 2.72], [-5, 2.82], [-2, 2.86], [5, 2.86], [7.8, 2.74]],
    wR: [[-7.8, 2.2], [-6, 2.35], [-4.4, 2.44], [-4, 2.4], [-1.35, 2.06], [0.4, 2.02], [3.2, 1.98], [5.2, 1.95], [6.6, 2.05], [7.1, 2.25], [7.8, 2.4]],
    rF: 0.32, rB: 0.5, rB2: 0.4, rR: [[-7.8, 0.3], [-4, 0.36], [-1.3, 0.4], [6, 0.4], [7.5, 0.3]], rR2: [[-7.8, 0.7], [-4, 0.7], [-1.3, 0.66], [6, 0.66], [7.5, 0.5]],
    bulge: 0.07, bulgeU: 0.06,
    arches: [{ z: -4.93, y: 1.2, R: 1.38, fw: 0.42, fh: 0.045, wheel: whl }, { z: 4.55, y: 1.2, R: 1.38, fw: 0.42, fh: 0.045, wheel: whl }],
  });
  const { sk, H, g } = K;
  for (const a of H.arches) for (const sx of [1, -1]) sk.paint('plastic', RG.side(circlePoly(a.z, a.y, a.R + 0.075, 44), sx, 0, 1.4));     // black arch mouldings
  for (const sx of [1, -1]) sk.paint('plastic', RG.side(rectPoly(-3.6, 0, 3.3, 1.05), sx, 0, 1.4));                                            // black rocker
  // glazing: windshield, glass roof, fastback rear window, side windows with black trim
  sk.paint('glassW', RG.top(rpoly(K.topGlass(-4.7, -1.7, { inset: 0.28, bow: 0.75, bowT: 0.12 }), 0.14), 3.5), 'body', 'glass');
  sk.paint('plastic', RG.top(rpoly(K.topGlass(-4.88, -2.1, { inset: 0.14, bow: 0.75 }), 0.1), 3.4));
  sk.paint('glassP', RG.top(rpoly(K.topGlass(-1.54, 3.5, { inset: 0.36, bow: -0.12, bowT: 0.05 }), 0.2), 4.4), 'body', 'glass');
  sk.paint('glassP', RG.top(rpoly(K.topGlass(3.85, 6.66, { inset: 0.34, bow: 0.05, bowT: 0.22 }), 0.18), 3.8), 'body', 'glass');
  const dlo = rpoly(K.dlo(-4.2, 6.4, 0.28, 0.2), 0.12);
  for (const sx of [1, -1]) { sk.paint('glassP', RG.side(dlo, sx), 'body', 'glass'); sk.paint('gloss', RG.side(dlo, sx, 0.04));
    sk.paint('gloss', RG.side(rectPoly(0.08, 2, 0.4, 6), sx), 'glassP'); sk.paint('gloss', RG.side(rectPoly(3.86, 2, 3.98, 6), sx), 'glassP'); sk.paint('glassW', RG.side(rectPoly(-5, 2, 0.08, 6), sx), 'glassP'); }
  // lamps: swept headlamps on the fender corners, slim wrap-around tail lamps
  const hl = rpoly(hull2([[1.3, 2.94], [2.2, 2.84], [2.72, 2.96], [2.66, 3.2], [1.95, 3.22]]), 0.06, 3), tl = rpoly(hull2([[1.45, 3.5], [2.8, 3.42], [2.82, 3.86], [2.3, 3.98], [1.45, 3.76]]), 0.06, 3);
  for (const s of [1, -1]) {
    sk.paint('drl', RG.end(rpoly([[s * 1.42, 3.02], [s * 2.6, 3.06], [s * 2.6, 3.12], [s * 1.5, 3.08]], 0.01, 1), -1, -5.9));
    sk.paint('lensDark', RG.end(circlePoly(s * 2.2, 2.95, 0.07, 12), -1, -5.9));
    sk.paint('lens', RG.end(s > 0 ? hl : mirX(hl), -1, -5.9));
    sk.paint('gloss', RG.end(rectPoly(s * 1.9, 1.56, s * 2.5, 1.66, 0.03, 2), -1, -6.6));
    sk.paint('redLit', RG.end(rpoly([[s * 1.55, 3.72], [s * 2.74, 3.78], [s * 2.74, 3.84], [s * 1.55, 3.78]], 0.01, 1), 1, 6.3)); sk.paint('redLit', RG.end(rectPoly(s * 1.5, 3.54, s * 1.58, 3.78, 0.01, 1), 1, 6.3));
    sk.paint('red', RG.end(s > 0 ? tl : mirX(tl), 1, 6.3));
    sk.paint('red', RG.end(rectPoly(s * 1.9, 2.05, s * 2.45, 2.14, 0.02, 1), 1, 6.6));
  }
  sk.paint('plastic', RG.end(rpoly([[-1.75, 1.4], [1.75, 1.4], [1.55, 1.06], [-1.55, 1.06]], 0.08, 3), -1, -6.8));
  sk.paint('plastic', RG.end(rpoly([[-2.3, 1.95], [2.3, 1.95], [2.1, 1.15], [-2.1, 1.15]], 0.1, 3), 1, 6.5));
  // shut lines and flush handles
  K.sideLine([[-3.4, 1.05], [-3.4, 3.3], [-3.9, 3.56]]); K.sideLine([[0.24, 1.05], [0.24, 3.65]]);
  K.sideLine([[3.7, 3.96], [3.62, 3.2], [3.4, 2.6], [3.12, 2.05], [3.05, 1.5], [3.1, 1.05]]);
  K.sideLine([[-6.7, 2.85], [-5.4, 3.2], [-4.4, 3.42], [-3.9, 3.56]], 0.016);
  for (const [z, y] of [[-0.42, 3.24], [3.0, 3.4]]) K.sideLine([[z, y], [z + 0.5, y + 0.03], [z + 0.5, y + 0.11], [z, y + 0.08], [z, y]], 0.012);
  K.sideLine([[5.25, 3.56], [5.6, 3.59], [5.6, 3.32], [5.25, 3.29], [5.25, 3.56]], 0.012, 'gap', 'body', [-1]);                       // charge door
  K.endLine([[-2.15, 2.45], [2.15, 2.45]], 1, 6.5); K.endLine([[-2.15, 2.45], [-2.15, 3.35]], 1, 6.5); K.endLine([[2.15, 2.45], [2.15, 3.35]], 1, 6.5);
  const mats = { body: paint, glassW: [mt('glassW'), GLASS_OPT], glassP: [mt('glassP'), GLASS_OPT], gloss: mt('gloss'), plastic: mt('plastic'), gap: mt('gap'), lens: mt('lens'), lensDark: mt('lensDark'), drl: mt('drl'), red: mt('red'), redLit: mt('redLit') };
  K.finish(mats);
  g.add(box(1.0, 0.5, 0.02, mt('plate'), { r: 0.008, at: K.onEnd(0, 2.95, 1, 0.03) }));
  for (const sx of [1, -1]) g.add(K.mirror(-3.75, 3.86, sx, xm, { cap: paint, h: 0.36, d: 0.3 }));
  g.add(K.wiper(-0.3, -4.58, -2.0, -4.06), K.wiper(1.5, -4.28, -0.3, -4.56));
  g.add(K.cabin({ mat: M.paint(0xdcdad4, { rough: 0.6 }), rows: [{ z: -1.1, y: 1.5, seats: [-1.25, 1.25] }, { z: 2.3, y: 1.55, seats: [0], w: 4.0, tall: 1.75 }], dash: { w: 4.8, y: 3.62, z: -3.5, h: 0.7 } }));
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Matte black rear-engine 2+2 sports coupe
// ---------------------------------------------------------------------------------------------------------------------
function coupe(f, w) {
  const paint = M.car(0x0b0b0c, { matte: true }), xm = w / 2;
  const rm = mt('alloyBlack'), wf = { R: 1.11, w: 0.8, rim: 0.835, style: 'twin', n: 5, mat: rm, caliper: 0x9a1210, spokeT: 0.07, dish: 0.7 }, wr = { R: 1.175, w: 1.0, rim: 0.875, style: 'twin', n: 5, mat: rm, caliper: 0x9a1210, spokeT: 0.07, dish: 0.72 };
  const K = carKit({
    z0: -7.35, z1: 7.35, nose: { a: 2.2, p: 2.4 }, tail: { a: 1.7, p: 2.7 }, dz: 0.1,
    yT: [[-7.35, 1.95], [-7.3, 2.08], [-7.1, 2.22], [-6.5, 2.4], [-5, 2.66], [-3.6, 2.86], [-3.3, 2.93], [-3.1, 3.02], [-1.15, 4.06], [-0.7, 4.2], [-0.1, 4.25], [1, 4.18], [2.5, 3.85], [4.2, 3.3], [5.6, 2.9], [6.5, 2.72], [7.0, 2.58], [7.25, 2.4], [7.35, 2.1]],
    yR: [[-7.35, 1.9], [-7.2, 2.28], [-6.9, 2.52], [-6.3, 2.68], [-5, 2.8], [-3.6, 2.9], [-2.8, 3.0], [-0.8, 3.93], [-0.1, 4.06], [1, 3.98], [2.5, 3.64], [4.2, 3.12], [5.6, 2.78], [6.5, 2.62], [7, 2.48], [7.25, 2.3], [7.35, 2.0]],
    yB: [[-7.35, 1.6], [-6.8, 1.9], [-5.5, 2.15], [-4, 2.3], [-2.5, 2.5], [0, 2.58], [2, 2.6], [3.9, 2.45], [5.5, 2.3], [6.8, 2.12], [7.35, 1.75]],
    yF: [[-7.35, 1.25], [-7.25, 0.9], [-6.9, 0.65], [-6, 0.5], [-3, 0.45], [2.5, 0.45], [5.5, 0.55], [6.8, 0.8], [7.25, 1.1], [7.35, 1.45]],
    wF: [[-7.35, 2.4], [-2, 2.4], [2, 2.45], [3.9, 2.6], [7.35, 2.5]],
    wB: [[-7.35, 2.5], [-5.5, 2.58], [-4.1, 2.62], [-2.2, 2.5], [0, 2.47], [1.6, 2.52], [3, 2.68], [3.94, 2.76], [5.2, 2.74], [6.5, 2.66], [7.35, 2.55]],
    wR: [[-7.35, 2.0], [-6, 2.1], [-4.2, 2.18], [-3.2, 2.15], [-2.8, 2.1], [-0.8, 1.78], [0, 1.74], [1.2, 1.72], [2.5, 1.78], [4.2, 2.0], [5.6, 2.2], [6.5, 2.3], [7.35, 2.3]],
    rF: 0.3, rB: 0.55, rB2: 0.5, rR: [[-7.35, 0.45], [-3.2, 0.45], [-0.8, 0.36], [2.5, 0.4], [4.2, 0.55], [7.35, 0.5]], rR2: [[-7.35, 0.5], [-3.2, 0.5], [-0.8, 0.55], [2.5, 0.6], [4.2, 0.7], [7.35, 0.6]],
    bulge: 0.06, bulgeU: 0.06, ck: [[-7.35, 3.2], [-3.4, 3.2], [-2.8, 2], [7.35, 2]],
    arches: [{ z: -4.1, y: 1.13, R: 1.3, fw: 0.4, fh: 0.035, wheel: wf }, { z: 3.94, y: 1.2, R: 1.39, fw: 0.5, fh: 0.06, wheel: wr }],
  });
  const { sk, H, g } = K;
  // glazing
  sk.paint('glassW', RG.top(rpoly(K.topGlass(-3.28, -1.12, { inset: 0.26, bow: 0.6, bowT: 0.12 }), 0.14), 2.7), 'body', 'glass');
  sk.paint('plastic', RG.top(rpoly(K.topGlass(-3.42, -1.5, { inset: 0.14, bow: 0.6 }), 0.1), 2.6));
  sk.paint('glassP', RG.top(rpoly(K.topGlass(1.05, 4.3, { inset: 0.3, bow: 0.04, bowT: 0.3 }), 0.25), 2.9), 'body', 'glass');
  const dlo = rpoly(K.dlo(-2.7, 3.6, 0.22, 0.22, [[[3.55, 2.72], [2.75, 3.5]]]), 0.14);
  for (const sx of [1, -1]) { sk.paint('glassP', RG.side(dlo, sx), 'body', 'glass'); sk.paint('seal', RG.side(dlo, sx, 0.035)); sk.paint('seal', RG.side(rectPoly(1.5, 2, 1.58, 5), sx), 'glassP'); }
  // sliding-roof panel outline, engine-lid grille under the rear window
  sk.paint('gloss', RG.top(rectPoly(-1.25, -0.85, 1.25, 0.75, 0.2), 3.9));
  sk.paint('grille', RG.top(rpoly(K.topGlass(4.5, 5.5, { inset: 0.75, bow: 0.02, bowT: 0.25 }), 0.12), 2.6));
  // round headlamps on the raised fenders
  for (const s of [1, -1]) {
    sk.paint('drl', RG.end(circlePoly(s * 1.98, 2.3, 0.1, 14), -1, -5.4)); sk.paint('lensDark', RG.end(circlePoly(s * 1.98, 2.3, 0.2, 20), -1, -5.4));
    for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2; sk.paint('drl', RG.end(circlePoly(s * 1.98 + 0.25 * Math.cos(a), 2.3 + 0.25 * Math.sin(a), 0.04, 8), -1, -5.4)); }
    sk.paint('lens', RG.end(circlePoly(s * 1.98, 2.3, 0.34, 28), -1, -5.4)); sk.paint('seal', RG.end(circlePoly(s * 1.98, 2.3, 0.37, 28), -1, -5.4));
    // front bumper intakes with a slim light strip
    sk.paint('drl', RG.end(rectPoly(s * 1.35, 1.52, s * 2.25, 1.56, 0.01, 1), -1, -6.2));
    sk.paint('plastic', RG.end(rpoly([[s * 1.15, 1.62], [s * 2.38, 1.62], [s * 2.3, 1.05], [s * 1.15, 1.0]], 0.07, 3), -1, -6.2));
    // tail: lower vents and oval exhaust surrounds
    sk.paint('gap', RG.end(circlePoly(s * 1.25, 1.22, 0.16, 16).map(p => [s * 1.25 + (p[0] - s * 1.25) * 1.5, p[1]]), 1, 6.2)); sk.paint('satin', RG.end(circlePoly(s * 1.25, 1.22, 0.2, 16).map(p => [s * 1.25 + (p[0] - s * 1.25) * 1.5, p[1]]), 1, 6.2));
  }
  sk.paint('plastic', RG.end(rpoly([[-1.0, 1.55], [1.0, 1.55], [1.0, 1.02], [-1.0, 1.02]], 0.07, 3), -1, -6.2));
  // full-width rear light bar
  sk.paint('redLit', RG.end(rectPoly(-2.5, 2.42, 2.5, 2.48, 0.02, 1), 1, 5.8)); sk.paint('red', RG.end(rpoly([[-2.62, 2.34], [2.62, 2.34], [2.56, 2.58], [-2.56, 2.58]], 0.06, 3), 1, 5.8));
  sk.paint('plastic', RG.end(rpoly([[-2.3, 1.5], [2.3, 1.5], [2.1, 0.95], [-2.1, 0.95]], 0.1, 3), 1, 6.0));
  for (const s of [1, -1]) sk.paint('red', RG.end(rectPoly(s * 1.9, 1.62, s * 2.35, 1.7, 0.02, 1), 1, 6.4));
  // shut lines
  K.sideLine([[-2.55, 0.85], [-2.55, 2.62], [-2.3, 2.76]]); K.sideLine([[1.72, 0.85], [1.72, 2.4], [1.56, 2.82]]); K.sideLine([[-2.55, 0.85], [1.72, 0.85]]);
  K.sideLine([[0.95, 2.36], [1.42, 2.38], [1.42, 2.46], [0.95, 2.44], [0.95, 2.36]], 0.012);
  K.sideLine([[-6.1, 2.2], [-5, 2.5], [-3.6, 2.68], [-2.85, 2.78]], 0.016);
  const mats = { body: paint, glassW: [mt('glassW'), GLASS_OPT], glassP: [mt('glassP'), GLASS_OPT], gloss: mt('gloss'), seal: mt('seal'), plastic: mt('plastic'), satin: mt('satin'), gap: mt('gap'), lens: mt('lens'), lensDark: mt('lensDark'), drl: mt('drl'), red: mt('red'), redLit: mt('redLit'), grille: mt('plastic') };
  K.finish(mats, { shellDz: 0.35 });
  for (let i = 0; i < 7; i++) { const z = 4.58 + i * 0.13, hw = Math.max(0.3, H.F.wR(z) - 0.8); g.add(beam(K.onTop(-hw, z, 0.012), K.onTop(hw, z, 0.012), 0.05, 0.03, mt('gloss'))); }       // engine-lid slats
  for (const sx of [1, -1]) g.add(K.mirror(-2.2, 3.0, sx, xm, { cap: paint, h: 0.3, d: 0.26 }));
  g.add(K.wiper(-0.25, -3.18, -1.7, -2.76), K.wiper(1.3, -2.94, -0.2, -3.16));
  g.add(box(1.0, 0.45, 0.02, mt('plate'), { r: 0.008, at: K.onEnd(0, 1.9, 1, 0.03) }));
  g.add(K.cabin({ rows: [{ z: 0.1, y: 0.95, seats: [-1.1, 1.1], w: 1.45, tall: 1.75 }], dash: { w: 4.0, y: 2.85, z: -2.2, h: 0.7, d: 1.3, wheelX: 1.1 } }));
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Silver high-roof long-wheelbase camper van
// ---------------------------------------------------------------------------------------------------------------------
function van(f, w) {
  const paint = M.car(0xa1a6ac, { metal: 0.62 }), xm = w / 2, black = mt('plastic'), sat = mt('satin'), bm = M('blackMetal');
  const whl = { R: 1.32, w: 0.86, rim: 0.72, style: 'steel', n: 10, mat: mt('alloyBlack'), at: true, caliper: null, dish: 0.5, lugs: 6, inset: 0.07 };
  const AZ = -8.9, BZ = 5.27, AY = 1.5, AR = 1.6;
  const K = carKit({
    z0: -12.3, z1: 12.3, nose: { a: 1.6, p: 3.2 }, tail: { a: 0.7, p: 5 }, dz: 0.14,
    yT: [[-12.3, 3.5], [-12.25, 3.8], [-12.05, 4.15], [-11.5, 4.5], [-10.6, 4.85], [-10, 5.02], [-9.85, 5.1], [-9.7, 5.25], [-8, 7.6], [-7.6, 7.98], [-7, 8.4], [-6, 8.78], [-4.5, 8.97], [0, 9], [10, 8.98], [11.6, 8.9], [12, 8.7], [12.2, 8.3], [12.3, 7.6]],
    yR: [[-12.3, 3.4], [-12.05, 4.0], [-11.5, 4.32], [-10.6, 4.62], [-9.6, 4.9], [-9.3, 5.02], [-7.7, 7.3], [-7, 7.9], [-6, 8.32], [-4.5, 8.55], [0, 8.6], [10, 8.58], [11.6, 8.5], [12, 8.3], [12.2, 7.95], [12.3, 7.4]],
    yB: [[-12.3, 2.9], [-11.8, 3.2], [-10.5, 3.5], [-9.3, 4.0], [-8, 4.5], [-6, 4.6], [11.5, 4.6], [12.3, 4.4]],
    yF: [[-12.3, 2.0], [-12.2, 1.72], [-11.9, 1.52], [-10.8, 1.44], [0, 1.45], [11.6, 1.5], [12.1, 1.62], [12.3, 1.9]],
    wF: 2.93, wB: [[-12.3, 2.85], [-10.5, 2.95], [-8, 3.03], [-6, 3.04], [11, 3.04], [12.3, 3.0]],
    wR: [[-12.3, 2.45], [-10.5, 2.6], [-9.3, 2.68], [-7.7, 2.52], [-6, 2.58], [-4, 2.62], [11, 2.62], [12.3, 2.56]],
    rF: 0.22, rB: 1.0, rB2: 1.2, rR: [[-12.3, 0.3], [-9.3, 0.34], [-7.5, 0.45], [-4.5, 0.55], [12.3, 0.55]], rR2: [[-12.3, 0.6], [-9.3, 0.6], [-7.5, 0.8], [-4.5, 0.95], [12.3, 0.95]],
    bulge: 0.03, bulgeU: 0.035, ck: 2.6,
    arches: [{ z: AZ, y: AY, R: AR, fw: 0.3, fh: 0.09, sharp: true, depth: 1.3, lip: black, wheel: whl }, { z: BZ, y: AY, R: AR, fw: 0.3, fh: 0.09, sharp: true, depth: 1.3, lip: black, wheel: whl }],
  });
  const { sk, H, g } = K;
  // glazing: windshield with black frit, cab door glass, tinted window band, barn-door windows (the living-area glass is opaque dark privacy glass)
  sk.paint('glassW', RG.top(rpoly(K.topGlass(-9.7, -7.84, { inset: 0.3, bow: 0.42, bowT: 0.1 }), 0.14), 5.0), 'body', 'glass');
  sk.paint('gloss', RG.top(rpoly(K.topGlass(-9.9, -7.66, { inset: 0.12, bow: 0.44, bowT: 0.1 }), 0.1), 4.95));
  const cab = rpoly(clip2(K.dlo(-9.05, -6.4, 0.34, 0.5), [0, 7.32], [-1, 7.32]), 0.12);
  const wins = [rectPoly(-5.72, 5.2, -2.08, 7.36, 0.2), rectPoly(-1.32, 5.2, 4.5, 7.36, 0.2), rectPoly(4.92, 5.2, 10.9, 7.36, 0.2)];
  for (const sx of [1, -1]) { sk.paint('glassW', RG.side(cab, sx), 'body', 'glass'); sk.paint('gloss', RG.side(cab, sx, 0.07));
    for (const P of wins) { sk.paint('glassP', RG.side(P, sx)); sk.paint('gloss', RG.side(P, sx, 0.08)); } }
  for (const s of [1, -1]) { const P = rectPoly(s * 0.3, 5.3, s * 2.2, 7.55, 0.2); sk.paint('glassP', RG.end(P, 1, 11.7)); sk.paint('gloss', RG.end(P, 1, 11.7, 0.08)); }
  // front: headlamps on the hood corners, dark grille (no emblem), intake, fog lamps
  const lamp = rpoly(hull2([[1.52, 3.62], [2.6, 3.55], [2.92, 3.75], [2.9, 4.3], [2.45, 4.5], [1.56, 4.2]]), 0.06, 3);
  for (const s of [1, -1]) { const P = s > 0 ? lamp : mirX(lamp);
    for (const [cx, cy] of [[1.95, 3.92], [2.45, 3.98]]) sk.paint('lensDark', RG.end(circlePoly(s * cx, cy, 0.13, 16), -1, -10.6));
    sk.paint('drl', RG.end(rpoly([[s * 1.62, 4.16], [s * 2.5, 4.37], [s * 2.5, 4.43], [s * 1.62, 4.22]], 0.01, 1), -1, -10.6));
    sk.paint('lens', RG.end(P, -1, -10.6)); sk.paint('gloss', RG.end(P, -1, -10.6, 0.04));
    sk.paint('lens', RG.end(circlePoly(s * 2.3, 2.7, 0.13, 16), -1, -11.2)); sk.paint('gap', RG.end(rectPoly(s * 2.0, 2.5, s * 2.6, 2.9, 0.08, 2), -1, -11.2)); }
  const grille = rpoly([[-1.42, 4.28], [1.42, 4.28], [1.28, 3.34], [-1.28, 3.34]], 0.12, 4);
  sk.paint('grille', RG.end(grille, -1, -11.3)); sk.paint('gloss', RG.end(grille, -1, -11.3, 0.08));
  sk.paint('gap', RG.end(rpoly([[-1.55, 2.98], [1.55, 2.98], [1.45, 2.5], [-1.45, 2.5]], 0.08, 3), -1, -11.3));
  sk.paint('satin', RG.end(rpoly([[-1.5, 2.3], [1.5, 2.3], [1.3, 1.9], [-1.3, 1.9]], 0.05, 2), -1, -11.3));
  // rear: tall corner lamps, barn-door seams, high brake light
  for (const s of [1, -1]) {
    sk.paint('redLit', RG.end(rectPoly(s * 2.58, 3.95, s * 2.7, 6.7, 0.03, 2), 1, 11.7)); sk.paint('lens', RG.end(rectPoly(s * 2.4, 4.75, s * 3.1, 5.25, 0.02, 1), 1, 11.7));
    sk.paint('red', RG.end(rectPoly(s * 2.44, 3.7, s * 3.1, 6.95, 0.1, 3), 1, 11.7));
    K.endLine([[s * 2.36, 2.0], [s * 2.36, 8.4]], 1, 11.7);
  }
  sk.paint('redLit', RG.end(rectPoly(-0.7, 8.42, 0.7, 8.52, 0.02, 1), 1, 11.7));
  K.endLine([[0, 2.0], [0, 8.55]], 1, 11.7, 0.03); K.endLine([[-2.36, 2.0], [2.36, 2.0]], 1, 11.7);
  // shut lines: cab doors, sliding door + track (passenger side), hood, fuel door
  const dl = [[-9.42, 5.0]]; for (let a = 105; a >= 8; a -= 9.7) dl.push([AZ + 2 * Math.cos(a * Math.PI / 180), AY + 2 * Math.sin(a * Math.PI / 180)]); dl.push([-6.15, 1.78], [-6.15, 8.2]);
  K.sideLine(dl); K.sideLine([[-11.8, 3.95], [-10.6, 4.4], [-9.5, 4.7]], 0.016);
  K.sideLine([[-6.15, 8.3], [-1.7, 8.3], [-1.7, 1.78], [-6.15, 1.78]], 0.022, 'gap', 'body', [1]); K.sideLine([[-1.7, 4.9], [3.5, 4.9]], 0.06, 'gap', 'body', [1]);
  K.sideLine([[-1.7, 3.3], [-1.7, 8.3]], 0.016, 'gap', 'body', [-1]);
  K.sideLine([[-5.95, 4.05], [-5.45, 4.05], [-5.45, 3.55], [-5.95, 3.55], [-5.95, 4.05]], 0.014, 'gap', 'body', [-1]);
  // black lower cladding, flares and bumpers
  for (const z of [AZ, BZ]) for (const sx of [1, -1]) sk.paint('plastic', RG.side(circlePoly(z, AY, AR + 0.27, 44), sx, 0, 1.6));
  sk.paint('plastic', RG.side(rectPoly(-13, -1, 13, 3.25), 1, 0, -10));
  sk.paint('plastic', RG.end(rpoly([[-3.3, 0], [3.3, 0], [3.2, 3.52], [-3.2, 3.52]], 0.2, 3), -1, -10.4));
  const mats = { body: paint, glassW: [mt('glassW'), GLASS_OPT], glassP: mt('glassD'), gloss: mt('gloss'), plastic: black, satin: sat, gap: mt('gap'), lens: mt('lens'), lensDark: mt('lensDark'), drl: mt('drl'), red: mt('red'), redLit: mt('redLit'), grille: mt('lensDark') };
  // Only the cab has an interior. The living area is left completely open behind its opaque privacy glass (single-sided skin, no inner shell):
  // the garage light probe sits inside this volume and must see the room, not a dark box.
  const BK = -6.1; K.finish(mats, { shellDz: 0.3, shellClip: [[0, 0, 1, -BK]] });
  { const R = H.ring(BK), sh = new THREE.Shape(); R.forEach((q, i) => i ? sh.lineTo(q[0] - 0.06, q[1]) : sh.moveTo(0, q[1] + 0.06)); for (let i = R.length - 1; i >= 0; i--) sh.lineTo(-Math.max(R[i][0] - 0.06, 0), R[i][1]);
    const bg = new THREE.ShapeGeometry(sh); bg.rotateY(Math.PI); const bk = mesh(bg, mt('cabin'), { cast: false }); bk.position.z = BK; g.add(bk); }                      // cab bulkhead, visible from the cab side only
  // front detail
  for (const y of [3.56, 3.8, 4.04]) { const hw = 1.28 + (1.42 - 1.28) * (y - 3.34) / 0.94 - 0.06; g.add(K.endBar(-1, y, -hw, hw, 0.04, mt('plasticGrey'), 0.012)); }
  g.add(K.wiper(-0.3, -9.58, -2.1, -9.3), K.wiper(1.7, -9.4, -0.2, -9.58));
  for (const sx of [1, -1]) {
    g.add(K.mirror(-8.72, 5.5, sx, xm, { h: 0.82, d: 0.34, w: 0.36, mat: black, cap: black }));
    g.add(K.handle(-6.62, 4.12, sx, { mat: black, L: 0.6 }));
    g.add(box(0.42, 0.12, 5.3, black, { r: 0.04, at: [sx * 2.98, 1.3, -4.45] }));                                                    // running board
    for (const z of [-6.6, -4.45, -2.3]) g.add(box(0.5, 0.08, 0.14, bm, { at: [sx * 2.75, 1.26, z] }));
    g.add(box(0.04, 0.55, 0.8, black, { at: [sx * 2.72, 1.0, BZ + AR + 0.2] }));                                                    // rear mud flap
  }
  g.add(K.handle(-5.55, 4.12, 1, { mat: black, L: 0.6 }));
  // rear detail: step bumper, door handle, blank plate, hinges
  g.add(box(5.7, 0.32, 0.46, black, { r: 0.08, at: [0, 1.74, 12.22] }), box(3.4, 0.03, 0.34, M('diamondPlate'), { at: [0, 1.915, 12.24] }));
  g.add(box(0.55, 0.16, 0.05, mt('gloss'), { r: 0.02, at: K.onEnd(-0.38, 4.25, 1, 0.02) }), box(1.0, 0.5, 0.02, mt('plate'), { r: 0.008, at: K.onEnd(-1.25, 3.7, 1, 0.03) }));
  for (const s of [1, -1]) for (const y of [2.7, 5.0, 7.9]) g.add(box(0.1, 0.3, 0.07, black, { r: 0.02, at: K.onEnd(s * 2.3, y, 1, 0.02) }));
  // roof equipment: rack, light bar, low-profile air conditioner, solar panels, vent, antenna
  const yRoof = z => H.topY(0, z), rail = sx => { const pts = []; for (let z = -6.3; z <= 11.6; z += 0.6) pts.push([sx * 2.32, Math.min(H.topY(2.32, z) + 0.34, 9.3), z]); return pts; };
  for (const sx of [1, -1]) { const pts = rail(sx); g.add(tube(pts, 0.05, bm, { radial: 8, seg: 40 }));
    for (let k = 1; k < pts.length; k += 4) { const p = pts[k]; g.add(box(0.1, p[1] - H.topY(2.32, p[2]) + 0.06, 0.16, bm, { at: [p[0], (p[1] + H.topY(2.32, p[2])) / 2 - 0.02, p[2]] })); } }
  for (const z of [-3.9, -0.3, 3.3, 7.4, 11.3]) g.add(box(4.64, 0.07, 0.16, bm, { r: 0.02, at: [0, Math.min(H.topY(2.32, z) + 0.34, 9.3), z] }));
  g.add(box(3.9, 0.17, 0.2, bm, { r: 0.04, at: [0, yRoof(-6.5) + 0.2, -6.5] }), box(3.7, 0.1, 0.02, mt('lens'), { at: [0, yRoof(-6.5) + 0.2, -6.61] }));
  for (const sx of [1, -1]) g.add(rod([sx * 1.8, yRoof(-6.5) + 0.2, -6.5], [sx * 2.32, H.topY(2.32, -5.7) + 0.34, -5.7], 0.03, bm, { seg: 8 }));
  g.add(box(4.1, 0.1, 3.3, M.paint(0x0c1220, { rough: 0.12, metal: 0.5, clearcoat: 1, clearcoatRoughness: 0.05 }), { at: [0, 9.39, -2.1] }), box(4.2, 0.06, 3.4, sat, { at: [0, 9.36, -2.1] }));     // solar panel
  g.add(box(2.5, 0.6, 3.3, M.paint(0xe9eaea, { rough: 0.5 }), { r: 0.22, at: [0, 9.28, 5.35] }), box(1.9, 0.04, 0.9, black, { at: [0, 9.57, 6.1] }));                                   // low-profile A/C
  g.add(box(1.4, 0.3, 1.4, M.paint(0xe9eaea, { rough: 0.5 }), { r: 0.1, at: [0, 9.12, 9.4] }));                                                                                        // roof vent
  g.add(sphere(0.12, black, { seg: 12, hseg: 8, scale: [0.5, 0.9, 2.2], at: K.onTop(0, -5.6, 0.02) }));
  // awning cassette high on the passenger side
  g.add(box(0.34, 0.38, 12.4, mt('alloyBlack'), { r: 0.1, at: [3.0, 8.5, 2.7] }));
  for (const z of [-3.5, 8.9]) g.add(box(0.36, 0.4, 0.14, mt('plasticGrey'), { r: 0.05, at: [3.0, 8.5, z] }));
  for (const z of [-2.4, 2.7, 7.8]) g.add(box(0.3, 0.08, 0.2, bm, { at: [2.8, 8.34, z] }));
  // interior seen through the glass
  g.add(K.cabin({ rows: [{ z: -7.2, y: 2.9, seats: [-1.45, 1.45], tall: 2.3 }], dash: { w: 5.4, y: 4.95, z: -9.2, h: 1.1, d: 1.3, wheelX: 1.45 } }));
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Four-post drive-on storage lift (runway top at y = 6.5; clear below y = 6 between the posts)
// ---------------------------------------------------------------------------------------------------------------------
function lift(f, w, d) {
  const g = new THREE.Group(), pc = M.paint(0x868c93, { rough: 0.48, metal: 0.35 }), dark = M('blackMetal'), slot = mt('gap'), zn = M('zinc');
  const h = f.h || 8.4, PS = 0.5, px = w / 2 - 0.36, pz = d / 2 - 0.37, TOP = 6.5;
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    const x = sx * px, z = sz * pz, p = new THREE.Group();
    p.add(box(PS, h - 0.05, PS, pc, { r: 0.03, at: [0, (h - 0.05) / 2, 0] }), box(0.6, 0.05, 0.6, pc, { at: [0, h - 0.025, 0] }), box(0.7, 0.05, 0.7, pc, { at: [0, 0.025, 0] }));
    for (const ex of [1, -1]) for (const ez of [1, -1]) p.add(cyl(0.035, 0.1, zn, { seg: 6, at: [0.3 * ex, 0.04, 0.3 * ez] }));
    // safety-lock ladder: slotted strip on the face toward the other post of the same cross beam
    p.add(box(0.03, h - 1.0, 0.22, zn, { at: [-sx * (PS / 2 + 0.012), h / 2 + 0.2, 0] }));
    for (let y = 1.0; y < h - 0.5; y += 0.42) p.add(box(0.02, 0.2, 0.11, slot, { at: [-sx * (PS / 2 + 0.024), y, 0] }));
    // carriage collar where the cross beam rides the post
    p.add(box(0.1, 0.62, 0.74, pc, { r: 0.02, at: [sx * (PS / 2 + 0.05), 6.2, 0] }), box(0.7, 0.62, 0.1, pc, { r: 0.02, at: [0, 6.2, PS / 2 + 0.05] }), box(0.7, 0.62, 0.1, pc, { r: 0.02, at: [0, 6.2, -PS / 2 - 0.05] }));
    p.add(cyl(0.11, 0.08, dark, { seg: 16, axis: 'z', center: true, at: [-sx * 0.42, 6.22, sz * 0.31] }));                                 // cable sheave
    p.add(rod([-sx * 0.42, 6.33, sz * 0.31], [-sx * 0.42, h - 0.1, sz * 0.31], 0.014, zn, { seg: 6 }));                                    // lifting cable up to the post top
    p.add(box(0.5, 0.06, 0.12, pc, { at: [-sx * 0.2, h - 0.08, sz * 0.31] }));
    p.position.set(x, 0, z); g.add(p);
  }
  // cross beams front and rear
  for (const sz of [1, -1]) { const z = sz * pz, L = 2 * px - PS;
    g.add(box(L, 0.44, 0.46, pc, { r: 0.03, at: [0, 6.23, z] }));
    g.add(box(L - 0.4, 0.03, 0.3, dark, { at: [0, 6.0 + 0.02, z] }));
    for (const sx of [1, -1]) g.add(box(0.5, 0.2, 0.06, M.paint(0xd2ad1c, { rough: 0.5 }), { at: [sx * 3.7, 6.23, z + sz * 0.235] }));                             // blank caution label
  }
  // runways
  const RW = 1.85, rx = 2.42, z0 = -(d / 2 - 0.08), z1 = d / 2 - 0.08, RL = z1 - z0;
  for (const sx of [1, -1]) { const x = sx * rx;
    g.add(box(RW, 0.05, RL, M('diamondPlate'), { at: [x, TOP - 0.025, 0] }));
    for (const e of [1, -1]) g.add(box(0.12, 0.4, RL, pc, { r: 0.02, at: [x + e * (RW / 2 - 0.06), TOP - 0.24, 0] }));
    g.add(box(RW - 0.2, 0.05, RL - 1.2, pc, { at: [x, 6.1, 0] }));
    g.add(box(0.07, 0.12, RL - 0.5, pc, { r: 0.02, at: [x - sx * (RW / 2 - 0.035), TOP + 0.06, 0] }));                                       // inner guide rail
    // tyre stop at the nose end, folded approach-ramp hinge at the tail end
    const stop = box(RW, 0.05, 0.42, pc, { at: [x, TOP + 0.17, z0 + 0.2] }); stop.rotation.x = 0.95; g.add(stop);
    g.add(box(RW, 0.34, 0.06, pc, { at: [x, TOP + 0.15, z0 + 0.03] }));
    g.add(cyl(0.045, RW, zn, { seg: 10, axis: 'x', center: true, at: [x, TOP - 0.07, z1 + 0.03] }));
    for (const z of [-5.2, -1.8, 1.8, 5.2]) g.add(box(RW - 0.24, 0.3, 0.06, pc, { at: [x, 6.3, z] }));
  }
  // hydraulic cylinder under one runway, lock-release rod along the other
  g.add(cyl(0.16, 5.4, dark, { seg: 16, axis: 'z', center: true, at: [rx, 6.28, -3.2] }), cyl(0.07, 4.6, M('chrome'), { seg: 12, axis: 'z', center: true, at: [rx, 6.28, 1.6] }));
  g.add(rod([-rx - RW / 2 - 0.06, 6.2, z0 + 0.6], [-rx - RW / 2 - 0.06, 6.2, z1 - 0.6], 0.025, zn, { seg: 8 }));
  // drip trays between the runways
  const tray = M.paint(0x2a2c2f, { rough: 0.55, metal: 0.3 });
  for (const z of [-5.3, -1.75, 1.8, 5.35]) { g.add(box(2 * (rx - RW / 2) + 0.1, 0.03, 3.3, tray, { at: [0, 6.2, z] }));
    for (const e of [1, -1]) g.add(box(2 * (rx - RW / 2), 0.14, 0.04, tray, { at: [0, 6.26, z + e * 1.63] })); }
  // power unit on the driver-side tail post
  const ux = -px, uz = pz - PS / 2 - 0.33, u = new THREE.Group(), tank = M.paint(0xd9d6c6, { rough: 0.45 }), mot = M.paint(0x1d2a3a, { rough: 0.45, metal: 0.4 });
  u.add(box(0.46, 1.5, 0.06, pc, { at: [0, 4.15, 0.3] }), box(0.36, 0.95, 0.44, tank, { r: 0.07, at: [0, 3.55, 0] }), box(0.38, 0.3, 0.46, dark, { r: 0.03, at: [0, 4.17, 0] }),
    cyl(0.19, 0.72, mot, { seg: 20, at: [0, 4.32, 0] }), cyl(0.2, 0.08, dark, { seg: 20, at: [0, 5.04, 0] }), box(0.16, 0.22, 0.12, dark, { r: 0.02, at: [0.02, 4.75, -0.24] }),
    cyl(0.04, 0.03, M.paint(0x1f8a3a, { rough: 0.4 }), { seg: 10, axis: 'z', center: true, at: [0.02, 4.78, -0.31] }), rod([0.0, 4.2, -0.2], [0.05, 4.05, -0.62], 0.022, zn, { seg: 8 }), sphere(0.045, dark, { seg: 10, hseg: 8, at: [0.05, 4.05, -0.62] }),
    cyl(0.05, 0.06, dark, { seg: 10, at: [0, 3.06, 0.1] }));
  u.position.set(ux, 0, uz); g.add(u);
  g.add(tube([[ux + 0.2, 4.25, uz + 0.1], [ux + 0.33, 4.6, uz + 0.2], [ux + 0.36, 5.4, uz + 0.28], [ux + 0.42, 6.02, uz + 0.36], [ux + 0.9, 6.08, uz + 0.36]], 0.03, M('rubberBlack'), { radial: 6, seg: 24 }));
  return g;
}

export const _models = { suv, esuv, coupe, van, lift };
export function build(world) {
  register('suv', (f, w, d) => suv(f, w, d));
  register('esuv', (f, w, d) => esuv(f, w, d));
  register('coupe', (f, w, d) => coupe(f, w, d));
  register('van', (f, w, d) => van(f, w, d));
  register('lift', (f, w, d) => lift(f, w, d));
}

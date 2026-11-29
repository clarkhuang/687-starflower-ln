// Modeling toolkit for the 687 Starflower walkthrough (v2).
//
// UNITS AND AXES (everything in this project):
//   1 unit = 1 foot.  IN = 1/12 (one inch).
//   World: +X = plan x, +Y = up, +Z = plan y.  Plan y 0 = back (deck) wall of the house, 34 = front (porch) wall.
//   A furniture/equipment builder returns a THREE.Group in LOCAL space: origin on the floor at the centre of the
//   footprint, local X spans the footprint width (w), local Z spans its depth (d), Y is up.
//
// UVs: every primitive made here gets "world UVs" (box projection, 1 UV unit = 1 foot), and each material's textures carry
// their own repeat (1 / tile size in feet), so PBR textures always appear at real-world scale without per-mesh UV work.
// Pass {grain:'x'|'y'|'z'} to make wood grain / plank direction run along that local axis.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as BGU from 'three/addons/utils/BufferGeometryUtils.js';

export const IN = 1 / 12;
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const rad = d => d * Math.PI / 180;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

/** Deterministic PRNG (mulberry32). Never use Math.random in scene code: frames must be reproducible. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  const f = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  f.range = (lo, hi) => lo + (hi - lo) * f(); f.pick = arr => arr[Math.floor(f() * arr.length)]; f.int = (lo, hi) => Math.floor(f.range(lo, hi + 1));
  return f;
}

// ---------------------------------------------------------------------------------------------------------------------
// UV projection
// ---------------------------------------------------------------------------------------------------------------------
/** Box-projected UVs in feet from positions + normals. grain: axis the texture's V (plank/grain length) should follow. */
export function worldUV(geo, o = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo; if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2), s = o.scale || 1, grain = o.grain || null;
  const ox = o.ox || 0, oy = o.oy || 0;
  for (let i = 0; i < p.count; i += 3) { // per triangle: use the face normal so a face never splits across projections
    const ax = Math.abs(n.getX(i) + n.getX(i + 1) + n.getX(i + 2)), ay = Math.abs(n.getY(i) + n.getY(i + 1) + n.getY(i + 2)), az = Math.abs(n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2));
    for (let k = i; k < i + 3; k++) {
      const x = p.getX(k), y = p.getY(k), z = p.getZ(k); let u, v;
      if (ay >= ax && ay >= az) { u = x; v = z; if (grain === 'x') { u = z; v = x; } }            // horizontal faces
      else if (ax >= az) { u = z; v = y; if (grain === 'z') { u = y; v = z; } if (grain === 'x') { u = z; v = y; } }  // faces looking along X
      else { u = x; v = y; if (grain === 'x') { u = y; v = x; } }                                 // faces looking along Z
      if (grain === 'y' && !(ay >= ax && ay >= az)) { /* default: v already vertical */ }
      uv[k * 2] = u * s + ox; uv[k * 2 + 1] = v * s + oy;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

function finish(geo, mat, o = {}) {
  if (!o.keepUV) geo = worldUV(geo, o);
  if (o.smooth != null) geo = BGU.toCreasedNormals(geo, o.smooth);     // smooth shading across facets flatter than this angle (radians): curved extrusions, rims
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = o.cast !== false; m.receiveShadow = o.receive !== false;
  if (o.at) m.position.set(o.at[0], o.at[1], o.at[2]);
  if (o.rot) m.rotation.set(o.rot[0] || 0, o.rot[1] || 0, o.rot[2] || 0);
  if (o.name) m.name = o.name;
  if (o.noAO) m.userData.noAO = true;
  return m;
}
export const mesh = finish;

// ---------------------------------------------------------------------------------------------------------------------
// Primitives. All return a Mesh. o = { at:[x,y,z], rot:[rx,ry,rz], r:corner radius, grain, cast, receive, name }
// ---------------------------------------------------------------------------------------------------------------------
/** Box centred on o.at (default origin). r > 0 gives rounded/bevelled edges (use ~0.01-0.03 on furniture: no razor edges). */
export function box(w, h, d, mat, o = {}) {
  // every box is grown by a hair (about a quarter of a millimetre per face) so that boxes meant to butt together overlap instead:
  // exactly abutting coplanar faces leave T-junction cracks that sparkle as dashed bright lines.
  const E = o.exact ? 0 : 0.0016; w = Math.max(w, 1e-3) + E; h = Math.max(h, 1e-3) + E; d = Math.max(d, 1e-3) + E;
  const r = Math.min(o.r || 0, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
  const g = r > 0.002 ? new RoundedBoxGeometry(w, h, d, o.seg || 2, r) : new THREE.BoxGeometry(w, h, d);
  return finish(g, mat, o);
}
/** Box from min/max in THREE axes: x0..x1, y0..y1 (height), z0..z1. */
export function bx(x0, x1, y0, y1, z0, z1, mat, o = {}) {
  return box(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), mat, Object.assign({}, o, { at: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] }));
}
/** Box in PLAN order (matches v1 / house-data): plan x0,y0,x1,y1 then height z0..z1.  Plan y maps to THREE z. */
export function pb(x0, y0, x1, y1, z0, z1, mat, o = {}) { return bx(x0, x1, z0, z1, y0, y1, mat, o); }

/** Cylinder standing on y = 0 unless o.center. o.axis 'x' | 'y' | 'z', o.rTop for cones/tapers, o.open for no caps. */
export function cyl(r, h, mat, o = {}) {
  const g = new THREE.CylinderGeometry(o.rTop ?? r, r, h, o.seg || 28, o.hseg || 1, !!o.open, o.thetaStart || 0, o.thetaLength ?? Math.PI * 2);
  if (!o.center) g.translate(0, h / 2, 0);
  if (o.axis === 'x') g.rotateZ(-Math.PI / 2); else if (o.axis === 'z') g.rotateX(Math.PI / 2);
  return finish(g, mat, o);
}
export function sphere(r, mat, o = {}) {
  const g = new THREE.SphereGeometry(r, o.seg || 28, o.hseg || 18, 0, Math.PI * 2, o.phiStart || 0, o.phiLength ?? Math.PI);
  if (o.scale) g.scale(o.scale[0], o.scale[1], o.scale[2]);
  return finish(g, mat, o);
}
export function torus(R, r, mat, o = {}) {
  const g = new THREE.TorusGeometry(R, r, o.rseg || 12, o.seg || 40, o.arc ?? Math.PI * 2);
  if (o.axis === 'y') g.rotateX(Math.PI / 2); else if (o.axis === 'x') g.rotateY(Math.PI / 2);
  return finish(g, mat, o);
}
/** Horizontal rectangle (facing +Y) w along X, d along Z. */
export function plane(w, d, mat, o = {}) { const g = new THREE.PlaneGeometry(w, d, o.sx || 1, o.sz || 1); g.rotateX(-Math.PI / 2); return finish(g, mat, o); }
/** Vertical rectangle facing +Z, w along X, h along Y, centred. */
export function quad(w, h, mat, o = {}) { return finish(new THREE.PlaneGeometry(w, h), mat, o); }
export function disc(r, mat, o = {}) { const g = new THREE.CircleGeometry(r, o.seg || 32); g.rotateX(o.down ? Math.PI / 2 : -Math.PI / 2); return finish(g, mat, o); }

/** Solid of revolution about Y. profile = [[radius, y], ...] bottom to top. */
export function lathe(profile, mat, o = {}) {
  const g = new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(Math.max(p[0], 1e-4), p[1])), o.seg || 36);
  return finish(g, mat, Object.assign({ keepUV: false }, o));
}

/** Smooth round tube through points (Catmull-Rom). points = [[x,y,z], ...]. */
export function tube(points, r, mat, o = {}) {
  const c = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], p[1], p[2])), !!o.closed, 'catmullrom', o.tension ?? 0.5);
  return finish(new THREE.TubeGeometry(c, o.seg || Math.max(12, points.length * 10), r, o.radial || 12, !!o.closed), mat, o);
}
/** Bent round pipe: straight runs between points with filleted corners of radius o.bend (default 2.5 r). Good for steel frames, handles, rails. */
export function pipe(points, r, mat, o = {}) {
  const P = points.map(p => new THREE.Vector3(p[0], p[1], p[2])), bend = o.bend ?? r * 2.5, path = new THREE.CurvePath();
  let prev = P[0].clone();
  for (let i = 1; i < P.length; i++) {
    const cur = P[i];
    if (i < P.length - 1 && bend > 0) {
      const dIn = cur.clone().sub(P[i - 1]), dOut = P[i + 1].clone().sub(cur), b = Math.min(bend, dIn.length() / 2, dOut.length() / 2);
      const a = cur.clone().addScaledVector(dIn.normalize(), -b), c = cur.clone().addScaledVector(dOut.normalize(), b);
      path.add(new THREE.LineCurve3(prev, a)); path.add(new THREE.QuadraticBezierCurve3(a, cur.clone(), c)); prev = c;
    } else { path.add(new THREE.LineCurve3(prev, cur.clone())); prev = cur.clone(); }
  }
  const len = path.getLength();
  const g = new THREE.TubeGeometry(path, o.seg || Math.max(8, Math.round(len * 14)), r, o.radial || 12, false);
  const m = finish(g, mat, o);
  if (o.caps !== false) { const grp = new THREE.Group(); grp.add(m);
    for (const [pt, nb] of [[P[0], P[1]], [P[P.length - 1], P[P.length - 2]]]) { const c = sphere(r, mat, { seg: o.radial || 12, hseg: 8 }); c.position.copy(pt); c.scale.setScalar(0.999); grp.add(c); }
    if (o.at) { grp.position.set(...o.at); m.position.set(0, 0, 0); } return grp; }
  return m;
}
/** Straight rectangular bar/tube (w x h cross-section) from p0 to p1. For rack uprights, crossmembers, legs, rails. */
export function beam(p0, p1, w, h, mat, o = {}) {
  const a = new THREE.Vector3(...p0), b = new THREE.Vector3(...p1), L = a.distanceTo(b);
  const m = box(w, h, L, mat, { r: o.r || 0, grain: 'z', cast: o.cast, receive: o.receive });
  m.position.copy(a).add(b).multiplyScalar(0.5);
  const up = Math.abs(b.clone().sub(a).normalize().y) > 0.99 ? new THREE.Vector3(o.upX ? 1 : 0, 0, o.upX ? 0 : 1) : new THREE.Vector3(0, 1, 0);
  m.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(a, b, up));
  if (o.roll) m.rotateZ(o.roll);
  return m;
}
/** Round bar from p0 to p1. */
export function rod(p0, p1, r, mat, o = {}) {
  const a = new THREE.Vector3(...p0), b = new THREE.Vector3(...p1), L = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(o.r1 ?? r, r, L, o.seg || 16, 1, !!o.open); g.rotateX(Math.PI / 2);
  const m = finish(g, mat, o); m.position.copy(a).add(b).multiplyScalar(0.5); m.lookAt(b); return m;
}

/** Extrude a 2D outline. pts = [[x,y],...] in the XY plane, extruded +Z by depth (then o.rot/o.at). o.bevel = edge bevel size, o.holes = [[[x,y],...],...]. */
export function extrude(pts, depth, mat, o = {}) {
  const sh = pts instanceof THREE.Shape ? pts : new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
  (o.holes || []).forEach(h => sh.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1])))));
  const b = o.bevel || 0;
  const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(depth - 2 * b, 1e-4), bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: o.bevelSeg || 2, curveSegments: o.curveSeg || 24, steps: 1 });
  if (b > 0) g.translate(0, 0, b);
  if (o.lay) g.rotateX(-Math.PI / 2);   // lay flat: outline in XZ (y of outline -> -Z), thickness up (+Y)
  return finish(g, mat, o);
}
/** Plan-outline slab: pts = [[x,z],...] in the floor plane (as seen from above), thickness h upward from y = 0. */
export function slab(pts, h, mat, o = {}) {
  const m = extrude(pts.map(p => [p[0], -p[1]]), h, mat, Object.assign({}, o, { lay: true, at: undefined, rot: undefined }));
  if (o.at) m.position.set(...o.at); if (o.rot) m.rotation.set(...o.rot); return m;
}
/** Smooth closed outline through control points (for curved rims, organic table tops). Returns [[x,y],...]. */
export function smoothOutline(ctrl, n = 96, closed = true) {
  const c = new THREE.CatmullRomCurve3(ctrl.map(p => new THREE.Vector3(p[0], p[1], 0)), closed, 'centripetal');
  return c.getSpacedPoints(n).map(v => [v.x, v.y]);
}

/** Loft a surface through rings (each ring = array of [x,y,z], same length). o.closed: rings are closed loops; o.caps: fan-cap both ends. */
export function loft(rings, mat, o = {}) {
  const n = rings[0].length, m = rings.length, pos = [], idx = [], closed = o.closed !== false;
  for (const r of rings) for (const p of r) pos.push(p[0], p[1], p[2]);
  const cols = closed ? n : n - 1;
  for (let j = 0; j < m - 1; j++) for (let i = 0; i < cols; i++) {
    const a = j * n + i, b = j * n + (i + 1) % n, c = (j + 1) * n + i, d = (j + 1) * n + (i + 1) % n;
    if (o.flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  if (o.caps) for (const [j, f] of [[0, !o.flip], [m - 1, !!o.flip]]) {
    const c = [0, 0, 0]; rings[j].forEach(p => { c[0] += p[0] / n; c[1] += p[1] / n; c[2] += p[2] / n; }); const ci = pos.length / 3; pos.push(...c);
    for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; if (f) idx.push(ci, a, b); else idx.push(ci, b, a); }
  }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  if (o.crease != null) { g = BGU.toCreasedNormals(g, o.crease); }
  return finish(g, mat, o);
}

// ---------------------------------------------------------------------------------------------------------------------
// Soft goods
// ---------------------------------------------------------------------------------------------------------------------
/**
 * Upholstered cushion / pillow / mattress: a box with generously rounded edges, a crowned (puffed) top and optional button tufting.
 *   r     edge radius (default 30% of the thinnest dimension)
 *   puff  extra crown height at the centre of the top (and o.puffSides for the vertical faces)
 *   tuft  { nx, nz, depth, r }  button grid pulled into the +Y face;  tuft.face: 'y' (seat/top, default) or 'z' (front of a back cushion)
 *   welt  true adds a piped seam line around the top edge
 * Origin: centre of the bottom face (sits on y = 0) unless o.center.
 */
export function cushion(w, h, d, mat, o = {}) {
  const r = Math.min(o.r ?? Math.min(w, h, d) * 0.3, Math.min(w, h, d) / 2 - 1e-3), puff = o.puff ?? Math.min(w, d) * 0.03;
  const dens = o.dens || 7; const sx = clamp(Math.round(w * dens), 6, 64), sy = clamp(Math.round(h * dens), 4, 24), sz = clamp(Math.round(d * dens), 6, 64);
  const g = new THREE.BoxGeometry(w, h, d, sx, sy, sz), p = g.attributes.position, hx = w / 2, hy = h / 2, hz = d / 2, v = new THREE.Vector3(), c = new THREE.Vector3();
  const T = o.tuft, face = T?.face || 'y';
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const ox = v.x, oy = v.y, oz = v.z;
    c.set(clamp(v.x, -(hx - r), hx - r), clamp(v.y, -(hy - r), hy - r), clamp(v.z, -(hz - r), hz - r));
    const dd = v.clone().sub(c); if (dd.lengthSq() > 1e-12) v.copy(c).addScaledVector(dd.normalize(), r);
    const u = ox / hx, t = oz / hz, s = oy / hy;
    if (oy > hy - 1e-4) v.y += puff * (1 - u * u) * (1 - t * t);
    if (o.puffSides) { if (Math.abs(oz) > hz - 1e-4) v.z += Math.sign(oz) * o.puffSides * (1 - u * u) * (1 - s * s); if (Math.abs(ox) > hx - 1e-4) v.x += Math.sign(ox) * o.puffSides * (1 - t * t) * (1 - s * s); }
    if (T) {
      const onFace = face === 'y' ? oy > hy - 1e-4 : (face === 'z' ? oz > hz - 1e-4 : oz < -hz + 1e-4);
      if (onFace) {
        const a = ox, b = face === 'y' ? oz : oy, A = w, B = face === 'y' ? d : h, nx = T.nx, nz = T.nz, stag = T.stagger !== false;
        let dip = 0; const rad2 = (T.r || Math.min(A / nx, B / nz) * 0.42) ** 2;
        for (let j = 0; j < nz; j++) { const cnt = stag && j % 2 ? nx - 1 : nx; for (let k = 0; k < cnt; k++) {
          const px = -A / 2 + (k + 0.5 + (stag && j % 2 ? 0.5 : 0)) * A / nx, pz = -B / 2 + (j + 0.5) * B / nz, q = ((a - px) ** 2 + (b - pz) ** 2) / rad2;
          if (q < 4) dip = Math.max(dip, Math.exp(-q * 2.2)); } }
        const amt = (T.depth || 0.05) * dip;
        if (face === 'y') v.y -= amt; else v.z -= Math.sign(oz) * amt;
      }
    }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); if (!o.center) g.translate(0, hy, 0);
  const m = finish(g, mat, o);
  if (T && T.buttons !== false || o.welt) {
    const grp = new THREE.Group(); grp.add(m); const y0 = o.center ? 0 : hy;
    if (T && T.buttons !== false) { const bm = T.buttonMat || mat, A = w, B = face === 'y' ? d : h, stag = T.stagger !== false;
      for (let j = 0; j < T.nz; j++) { const cnt = stag && j % 2 ? T.nx - 1 : T.nx; for (let k = 0; k < cnt; k++) {
        const px = -A / 2 + (k + 0.5 + (stag && j % 2 ? 0.5 : 0)) * A / T.nx, pz = -B / 2 + (j + 0.5) * B / T.nz, u = px / hx, t = pz / (B / 2);
        const b = sphere(T.br || 0.03, bm, { seg: 10, hseg: 6, scale: [1, 0.5, 1] });
        if (face === 'y') b.position.set(px, y0 + hy + puff * (1 - u * u) * (1 - t * t) - (T.depth || 0.05) + 0.004, pz);
        else { b.rotation.x = Math.PI / 2; b.position.set(px, y0 + pz, (face === 'z' ? 1 : -1) * (hz + (o.puffSides || 0) * (1 - u * u) * (1 - t * t) - (T.depth || 0.05) + 0.004)); }
        grp.add(b); } } }
    if (o.welt) { const e = 0.012, yy = y0 + hy - r * 0.29, xx = hx - r * 0.29, zz = hz - r * 0.29;
      grp.add(pipe([[-xx, yy, -zz], [xx, yy, -zz], [xx, yy, zz], [-xx, yy, zz], [-xx, yy, -zz]], e, o.weltMat || mat, { bend: r * 0.7, caps: false, radial: 6 })); }
    if (o.at) { grp.position.set(...o.at); m.position.set(0, 0, 0); } if (o.rot) { grp.rotation.set(...o.rot); m.rotation.set(0, 0, 0); }
    return grp;
  }
  return m;
}

/** Thin fabric panel with soft vertical folds (curtains, hanging garments, shower curtains). Hangs down from y = 0, centred in X. */
export function drape(w, h, mat, o = {}) {
  const folds = o.folds || Math.max(3, Math.round(w * 2.2)), amp = o.amp ?? 0.08, sx = folds * 8, sy = 6;
  const g = new THREE.PlaneGeometry(w, h, sx, sy), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), t = (y / h + 0.5); // t: 1 at the top
    p.setXYZ(i, x * (1 - (o.gather || 0) * (1 - t) * 0), y - h / 2, Math.sin((x / w + 0.5) * folds * Math.PI * 2) * amp * (0.55 + 0.45 * (1 - t))); }
  g.computeVertexNormals(); const m = finish(g, mat, o); m.material = mat; return m;
}

// ---------------------------------------------------------------------------------------------------------------------
// Assemblies
// ---------------------------------------------------------------------------------------------------------------------
export function G(...items) { const g = new THREE.Group(); items.flat().forEach(k => k && g.add(k)); return g; }
export function at(o, x = 0, y = 0, z = 0) { o.position.set(x, y, z); return o; }
export function rot(o, rx = 0, ry = 0, rz = 0) { o.rotation.set(rx, ry, rz); return o; }
export function scl(o, x, y = x, z = x) { o.scale.set(x, y, z); return o; }
/** Four legs at the corners of a w x d footprint inset by `inset`. leg = function(x,z) => Object3D, or pass size/mat for square legs. */
export function legs4(w, d, h, size, mat, o = {}) {
  const ins = o.inset ?? size / 2, g = new THREE.Group();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = o.round ? cyl(size / 2, h, mat, { rTop: o.taper ? size / 2 : undefined, seg: 16 }) : box(size, h, size, mat, { r: o.r ?? 0.008, at: [0, h / 2, 0], grain: 'y' });
    if (o.round && o.taper) leg.geometry.dispose(), leg.geometry = worldUV(new THREE.CylinderGeometry(size / 2, size / 2 * o.taper, h, 16).translate(0, h / 2, 0));
    leg.position.x += sx * (w / 2 - ins); leg.position.z += sz * (d / 2 - ins); g.add(leg);
  }
  return g;
}

/**
 * Merge every static mesh under `root` that shares a material into one mesh (big draw-call saver). Returns a new Group.
 * Meshes (or ancestors) flagged userData.dynamic stay separate and keep their own transform hierarchy.
 */
export function mergeStatic(root, name, opt = {}) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), by = new Map(), out = new THREE.Group(), keep = [];
  out.name = name || root.name; out.position.copy(root.position); out.quaternion.copy(root.quaternion); out.scale.copy(root.scale);
  const isDyn = o => { for (let p = o; p && p !== root; p = p.parent) if (p.userData.dynamic) return p; return null; };
  const cell = opt.cell || 0, _c = new THREE.Vector3();
  root.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) { if ((o.isInstancedMesh || o.isLight || o.isSprite || o.isLOD) && !isDyn(o)) keep.push(o); return; }
    if (isDyn(o)) return;
    if (Array.isArray(o.material)) { keep.push(o); return; }
    // optional spatial chunking (cell size in feet): meshes are grouped by the grid cell of their centre so frustum culling still works after merging
    let cellKey = ''; if (cell) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); _c.copy(o.geometry.boundingBox.min).add(o.geometry.boundingBox.max).multiplyScalar(0.5).applyMatrix4(o.matrixWorld); cellKey = Math.floor(_c.x / cell) + ',' + Math.floor(_c.z / cell) + ',' + Math.floor(_c.y / 12); }
    const key = o.material.uuid + '|' + (o.castShadow ? 1 : 0) + (o.receiveShadow ? 1 : 0) + (o.userData.noAO ? 1 : 0) + '|' + (o.renderOrder || 0) + '|' + (o.userData.layer || '') + '|' + cellKey;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    const mtx = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld); g.applyMatrix4(mtx);
    if (mtx.determinant() < 0) { const ix = g.attributes.position; for (const a of [ix, g.attributes.normal, g.attributes.uv]) { const s = a.itemSize; for (let i = 0; i < a.count; i += 3) for (let k = 0; k < s; k++) { const t = a.array[(i + 1) * s + k]; a.array[(i + 1) * s + k] = a.array[(i + 2) * s + k]; a.array[(i + 2) * s + k] = t; } } }
    if (!by.has(key)) by.set(key, { mat: o.material, cast: o.castShadow, recv: o.receiveShadow, noAO: o.userData.noAO, ro: o.renderOrder, layer: o.userData.layer, geos: [] });
    by.get(key).geos.push(g);
  });
  for (const e of by.values()) {
    const g = BGU.mergeGeometries(e.geos, false); e.geos.forEach(x => x.dispose());
    const m = new THREE.Mesh(g, e.mat); m.castShadow = e.cast; m.receiveShadow = e.recv; if (e.noAO) m.userData.noAO = true; if (e.ro) m.renderOrder = e.ro; if (e.layer) m.userData.layer = e.layer; out.add(m);
  }
  const dyn = new Set(); root.traverse(o => { const d = isDyn(o); if (d && d === o) dyn.add(o); });
  for (const o of [...dyn, ...keep]) { if (o.parent && [...dyn].some(d => d !== o && isAncestor(d, o))) continue; const mw = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld); out.add(o); mw.decompose(o.position, o.quaternion, o.scale); }
  return out;
}
function isAncestor(a, o) { for (let p = o.parent; p; p = p.parent) if (p === a) return true; return false; }

// ---------------------------------------------------------------------------------------------------------------------
// Canvas textures (labels, screens, decals, procedural patterns)
// ---------------------------------------------------------------------------------------------------------------------
export function canvasTex(w, h, draw, o = {}) {
  // the backing canvas is always power-of-two (mip chains of odd sizes are unreliable on some software/mobile GL stacks);
  // the draw callback still works in the logical w x h space.
  const pot = v => Math.min(4096, 2 ** Math.ceil(Math.log2(Math.max(2, v)))), W = pot(w), H = pot(h);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d'); ctx.scale(W / w, H / h); draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = o.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = o.aniso ?? 8;
  if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
/** Flat decal/label quad (w x h ft) facing +Z with a canvas-drawn texture; transparent by default. Drawn with polygonOffset so it never z-fights. */
export function decal(w, h, px, draw, o = {}) {
  const tex = canvasTex(px, Math.round(px * h / w), draw, o);
  const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: o.opaque ? false : true, roughness: o.rough ?? 0.6, metalness: o.metal ?? 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    emissive: o.emissive ? new THREE.Color(0xffffff) : undefined, emissiveMap: o.emissive ? tex : undefined, emissiveIntensity: o.emissive || 0 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.castShadow = false; m.receiveShadow = !o.emissive; m.userData.noAO = !o.opaque; return m;
}

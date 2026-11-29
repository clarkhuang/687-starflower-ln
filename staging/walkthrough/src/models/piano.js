// Steinway & Sons Model B grand (6 ft 11 in), ebony, modelled to its real proportions:
// 211 cm long x 148 cm wide, rim top about 38 in, keybed about 25 in off the floor, 88 keys over 48.3 in.
// Local frame (see kit.js): keyboard at -Z, tail at +Z. The straight spine (bass side, lid hinges) is at +X, the curved
// bentside (treble side) at -X, so the open lid throws the sound toward -X.
import * as THREE from 'three';
import { box, bx, cyl, extrude, slab, rod, pipe, sphere, lathe, cushion, legs4, smoothOutline, canvasTex, decal, G, IN, worldUV, mergeStatic } from '../kit.js';
import M from '../materials.js';

const RIM_T = 0.27, RIM_Y0 = 2.15, RIM_Y1 = 3.19;       // rim thickness, underside and top of the case
const KEY_Y = 2.42, KEYBED_Y = 2.04;

/** Plan outline of the case, (u, v): u across from the spine (0) to the treble side (W), v from the keyboard front (0) to the tail. */
function caseOutline(W, L) {
  const s = W / 4.83, t = L / 6.92, P = (u, v) => [u * s, v * t];
  // treble side: straight cheek, convex shoulder, concave waist, convex tail; spine straight
  const curve = smoothOutline([P(4.83, 1.55), P(4.8, 2.15), P(4.62, 2.85), P(4.2, 3.5), P(3.62, 4.05), P(3.08, 4.6), P(2.72, 5.25), P(2.5, 5.9), P(2.2, 6.42), P(1.72, 6.78), P(1.1, 6.92), P(0.5, 6.82), P(0.12, 6.5), P(0, 6.0)], 110, false);
  return [P(0, 0), ...curve.slice().reverse(), P(4.83, 0)];   // from front-bass corner, up the spine, around the tail, down the bentside to the front-treble corner
}
function offsetIn(pts, t) {      // inward offset of an open polyline (interior is on the left when walking front-bass -> tail -> front-treble? computed by centroid test)
  const n = pts.length, cx = pts.reduce((a, p) => a + p[0], 0) / n, cy = pts.reduce((a, p) => a + p[1], 0) / n, out = [];
  for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    if ((cx - pts[i][0]) * nx + (cy - pts[i][1]) * ny < 0) { nx = -nx; ny = -ny; } out.push([pts[i][0] + nx * t, pts[i][1] + ny * t]); }
  return out;
}

export function buildGrandPiano(W, L, H) {
  const g = new THREE.Group(), eb = M('ebony'), X = u => W / 2 - u, Z = v => -L / 2 + v, toXZ = pts => pts.map(([u, v]) => [X(u), Z(v)]);
  const outer = caseOutline(W, L), CHEEK = 0.4;
  const inner = offsetIn(outer.slice(1, -1), RIM_T).filter(p => p[1] > 0.95);
  const innerU = [[CHEEK, 0], [CHEEK, 0.95], ...inner, [W - CHEEK, 0.95], [W - CHEEK, 0]];
  // ---- rim (U-shaped in plan: open at the keyboard) ---------------------------------------------------------------
  const rimPts = [...outer, ...innerU.slice().reverse()];
  g.add(slab(toXZ(rimPts), RIM_Y1 - RIM_Y0, eb, { at: [0, RIM_Y0, 0], bevel: 0.012, curveSeg: 4, smooth: 0.5 }));
  // case bottom + soundboard + iron plate + strings (inside the rim)
  const well = [[CHEEK, 0.95], ...inner, [W - CHEEK, 0.95]];
  g.add(slab(toXZ(well), 0.12, M('ebonySatin'), { at: [0, RIM_Y0, 0], cast: false }));
  g.add(slab(toXZ(well), 0.02, M.tex('oak_veneer_01', { tile: 2.2, color: 0xe9c88a, rough: 0.45 }), { at: [0, RIM_Y0 + 0.36, 0], cast: false, grain: 'z' }));     // spruce soundboard
  // cast plate (bronze-gold) with the typical openings and bars
  const plate = offsetIn(inner, 0.07), holes = []; const cx = W * 0.5;
  const hole = (u0, v0, u1, v1, r = 0.12) => { const p = []; const n = 6; for (const [cu, cv, a0] of [[u1 - r, v1 - r, 0], [u0 + r, v1 - r, 90], [u0 + r, v0 + r, 180], [u1 - r, v0 + r, 270]]) for (let i = 0; i <= n; i++) { const a = (a0 + 90 * i / n) * Math.PI / 180; p.push([X(cu + Math.cos(a) * r), -Z(cv + Math.sin(a) * r)]); } return p; };
  const plateShape = [[CHEEK + 0.05, 1.0], ...plate.filter(p => p[1] > 1.05), [W - CHEEK - 0.05, 1.0]];
  for (const [u0, v0, u1, v1] of [[0.65, 2.5, 1.55, 4.9], [1.75, 2.5, 2.65, 4.3], [2.85, 2.5, 3.7, 3.35], [0.7, 5.15, 1.5, 6.0]]) holes.push(hole(u0 * W / 4.83, v0 * L / 6.92, u1 * W / 4.83, v1 * L / 6.92));
  g.add(extrude(plateShape.map(([u, v]) => [X(u), -Z(v)]), 0.05, M('castGold'), { holes, lay: true, at: [0, RIM_Y0 + 0.52, 0], bevel: 0.008, cast: false }));
  for (const [u0, v0, u1, v1] of [[1.65, 1.2, 1.65, 5.6], [2.75, 1.2, 2.75, 4.6], [0.55, 1.2, 0.55, 6.1], [3.8, 1.2, 3.8, 3.4]]) g.add(rod([X(u0 * W / 4.83), RIM_Y0 + 0.62, Z(v0 * L / 6.92)], [X(u1 * W / 4.83), RIM_Y0 + 0.62, Z(v1 * L / 6.92)], 0.035, M('castGold'), { seg: 8 }));
  for (const [u, v] of [[1.0, 6.3], [1.6, 6.25], [2.1, 5.6], [2.45, 4.85], [3.0, 4.1], [3.55, 3.55]]) g.add(cyl(0.085, 0.012, M.paint(0x15120c, { rough: 0.6 }), { at: [X(u * W / 4.83), RIM_Y0 + 0.575, Z(v * L / 6.92)], seg: 16, cast: false }));   // rosette holes
  // strings: fine parallel wires over the plate, plus the over-strung copper-wound bass section crossing at an angle
  const wire = (n, c0, c1) => canvasTex(256, 8, (x, w, h) => { x.clearRect(0, 0, w, h); for (let i = 0; i < n; i++) { const px = (i + 0.5) * w / n; const gr = x.createLinearGradient(px - 2, 0, px + 2, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, c0); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(px - 2, 0, 4, h); } }, { repeat: true });
  const strMat = (tex, rotation) => { tex.repeat.set(1, 1); tex.rotation = rotation; const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.25, roughness: 0.3, metalness: 0.9, depthWrite: false }); return m; };
  const treb = [[1.55, 1.75], [W - CHEEK - 0.1, 1.75], ...plate.filter(p => p[1] > 1.8 && p[0] > 1.5).reverse()];
  const s1 = slab(toXZ(treb), 0.002, strMat(wire(22, 'rgba(215,220,225,1)'), 0), { at: [0, RIM_Y0 + 0.66, 0], cast: false, noAO: true, scale: 1 }); g.add(s1);
  const bass = [[0.5, 1.75], [1.9, 1.75], [2.9, 5.6], [1.9, 6.4], [1.0, 6.5], [0.5, 6.0]].map(([u, v]) => [u * W / 4.83, v * L / 6.92]);
  g.add(slab(toXZ(bass), 0.002, strMat(wire(11, 'rgba(196,132,82,1)'), 0.16), { at: [0, RIM_Y0 + 0.72, 0], cast: false, noAO: true }));
  // pin block: tuning pins (rows of bright pins) + red felt strip, and the damper row
  const pinTex = canvasTex(256, 64, (x, w, h) => { x.fillStyle = '#b08a3c'; x.fillRect(0, 0, w, h); for (let r = 0; r < 4; r++) for (let i = 0; i < 44; i++) { x.fillStyle = '#e9eaec'; x.beginPath(); x.arc((i + 0.5 + (r % 2) * 0.5) * w / 44, (r + 0.5) * h / 4, 1.7, 0, 6.3); x.fill(); x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.arc((i + 0.5 + (r % 2) * 0.5) * w / 44 + 1, (r + 0.5) * h / 4 + 1, 1.7, 0, 6.3); x.fill(); } });
  const pins = new THREE.Mesh(new THREE.PlaneGeometry(W - 2 * CHEEK - 0.2, 0.62), new THREE.MeshStandardMaterial({ map: pinTex, roughness: 0.4, metalness: 0.8 })); pins.rotation.x = -Math.PI / 2; pins.position.set(0, RIM_Y0 + 0.575, Z(1.38)); pins.receiveShadow = true; g.add(pins);
  g.add(bx(X(W - CHEEK - 0.1), X(CHEEK + 0.1), RIM_Y0 + 0.57, RIM_Y0 + 0.6, Z(1.72), Z(1.8), M('feltRed'), { cast: false }));
  const nd = 62; for (let i = 0; i < nd; i++) { const u = CHEEK + 0.25 + (W - 2 * CHEEK - 1.1) * i / (nd - 1), v = 2.02 + 0.22 * Math.sin(i / nd * 2.2);
    g.add(box(0.045, 0.06, 0.16, M('ebonySatin'), { at: [X(u), RIM_Y0 + 0.76, Z(v)], cast: false })); }
  g.add(bx(X(W - CHEEK - 0.35), X(CHEEK + 0.2), RIM_Y0 + 0.69, RIM_Y0 + 0.73, Z(1.94), Z(2.34), M('feltRed'), { cast: false }));
  // ---- keyboard --------------------------------------------------------------------------------------------------
  const kbW = 4.03 * W / 4.83, k0 = (W - kbW) / 2, ww = kbW / 52;
  g.add(bx(X(W), X(0), KEYBED_Y, KEYBED_Y + 0.17, Z(0.02), Z(1.0), eb));                                   // keybed
  g.add(bx(X(W - 0.02), X(0.02), KEYBED_Y + 0.17, KEY_Y - 0.035, Z(0), Z(0.075), eb, { r: 0.02 }));           // key slip
  for (let i = 0; i < 52; i++) g.add(bx(X(k0 + (i + 1) * ww - 0.004), X(k0 + i * ww + 0.004), KEY_Y - 0.07, KEY_Y, Z(0.085), Z(0.62), M('ivory'), { r: 0.006, cast: false }));
  const pat = [1, 1, 0, 1, 1, 1, 0];                       // black key after white key index in the A-B-C.. cycle starting at A0: A#, (B none), C#, D#, (E none), F#, G#
  for (let i = 0; i < 51; i++) { const n = i % 7; const has = [1, 0, 1, 1, 0, 1, 1][n]; if (!has) continue; const xc = k0 + (i + 1) * ww;
    g.add(bx(X(xc + ww * 0.3), X(xc - ww * 0.3), KEY_Y - 0.01, KEY_Y + 0.045, Z(0.3), Z(0.62), M('ebonySatin'), { r: 0.008, cast: false })); }
  g.add(bx(X(k0 + kbW), X(k0), KEY_Y, KEY_Y + 0.025, Z(0.62), Z(0.66), M('feltRed'), { cast: false }));
  for (const u of [0, W - CHEEK]) g.add(bx(X(u + CHEEK), X(u), KEYBED_Y + 0.17, KEY_Y + 0.14, Z(0.02), Z(0.66), eb, { r: 0.03 }));        // cheek blocks
  // fallboard (slightly reclined) with the maker's gold lettering
  const fb = new THREE.Group(), fbH = RIM_Y1 - 0.14 - KEY_Y; fb.add(box(kbW + 0.02, fbH, 0.06, eb, { at: [0, fbH / 2, 0], r: 0.012 }));
  const logo = decal(1.5, 0.15, 1024, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = '#e6c470'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `600 ${Math.round(h * 0.7)}px "Times New Roman", Georgia, serif`; try { x.letterSpacing = Math.round(h * 0.12) + 'px'; } catch (e) {} x.fillText('STEINWAY & SONS', w / 2, h * 0.54); }, { rough: 0.35, metal: 0.2, emissive: 0.22 });
  logo.rotation.y = Math.PI; logo.position.set(0, fbH * 0.47, -0.032); fb.add(logo);
  fb.position.set(0, KEY_Y + 0.02, Z(0.69)); fb.rotation.x = 0.1; g.add(fb);
  g.add(bx(X(W - CHEEK), X(CHEEK), RIM_Y1 - 0.2, RIM_Y1 - 0.02, Z(0.74), Z(0.97), eb, { r: 0.02 }));           // stretcher behind the fallboard
  // music desk, raised
  { const d = new THREE.Group(), dw = 3.05 * W / 4.83; d.add(box(dw, 0.95, 0.045, eb, { at: [0, 0.5, 0], r: 0.015 }), box(dw - 0.3, 0.06, 0.14, eb, { at: [0, 0.06, -0.07], r: 0.01 }), box(dw + 0.5, 0.05, 0.75, M('ebonySatin'), { at: [0, -0.02, 0.2], r: 0.01 }));
    d.rotation.x = 0.33; d.position.set(0, RIM_Y1 + 0.01, Z(1.12)); g.add(d); }
  // ---- lid: main lid hinged on the spine, propped fully open; front flap folded back on top of it -------------------
  const lidPts = outer.filter(p => p[1] >= 1.5); lidPts.unshift([0, 1.5]); lidPts.push([W, 1.5]);
  const hingeX = X(0) + 0.01, lid = new THREE.Group(), LT = 0.075, ANG = 0.66;                               // about 38 degrees
  const lidGeo = slab(lidPts.map(([u, v]) => [X(u) - hingeX, Z(v)]), LT, eb, { bevel: 0.02, curveSeg: 4, smooth: 0.5 }); lid.add(lidGeo);
  const FL = 1.5;                                                                                             // front flap depth: folded back about its hinge line onto the main lid
  const flap = slab([[0, 0.03], [W, 0.03], [W, FL], [0, FL]].map(([u, v]) => [X(u) - hingeX, Z(2 * FL - v)]), LT, eb, { bevel: 0.02 }); flap.position.y = LT + 0.004; lid.add(flap);
  lid.position.set(hingeX, RIM_Y1 + 0.005, 0); lid.rotation.z = -ANG; g.add(lid);
  for (const v of [2.2, 4.0, 5.6]) g.add(box(0.05, 0.05, 0.3, M('brass'), { at: [hingeX + 0.02, RIM_Y1 + 0.02, Z(v * L / 6.92)], r: 0.01 }));
  // lid prop: from the prop block inside the treble rim up to the cup under the lid
  { const base = new THREE.Vector3(X(W - RIM_T - 0.22), RIM_Y1 - 0.05, Z(2.55 * L / 6.92)); lid.updateMatrixWorld(true); g.updateMatrixWorld(true);
    const top = new THREE.Vector3(X(W - 0.75) - hingeX, -0.005, Z(2.75 * L / 6.92)).applyMatrix4(new THREE.Matrix4().compose(lid.position, lid.quaternion, lid.scale));
    g.add(rod(base.toArray(), top.toArray(), 0.045, eb, { seg: 10 }), sphere(0.06, M('brass'), { at: top.toArray(), seg: 10, hseg: 8 }), box(0.14, 0.08, 0.3, eb, { at: [base.x, base.y - 0.03, base.z], r: 0.01 })); }
  // ---- legs, casters, pedal lyre ------------------------------------------------------------------------------------
  const leg = (u, v) => { const lg = new THREE.Group(), top = RIM_Y0 + 0.02;
    lg.add(box(0.56, 0.3, 0.56, eb, { at: [0, top - 0.15, 0], r: 0.025 }));
    const sh = new THREE.CylinderGeometry(0.2, 0.15, top - 0.3 - 0.52, 4, 1); sh.rotateY(Math.PI / 4); sh.translate(0, 0.52 + (top - 0.3 - 0.52) / 2, 0); const m = new THREE.Mesh(worldUV(sh.toNonIndexed()), eb); m.geometry.computeVertexNormals(); m.castShadow = m.receiveShadow = true; lg.add(m);
    lg.add(box(0.36, 0.2, 0.36, eb, { at: [0, 0.42, 0], r: 0.03 }), cyl(0.09, 0.1, M('brass'), { at: [0, 0.22, 0], seg: 12 }));
    for (const s of [-1, 1]) lg.add(cyl(0.115, 0.07, M('brass'), { axis: 'x', center: true, at: [s * 0.06, 0.115, 0.03], seg: 18 }));
    lg.position.set(X(u), 0, Z(v)); return lg; };
  g.add(leg(0.3, 0.72), leg(W - 0.3, 0.72), leg(1.02 * W / 4.83, 6.18 * L / 6.92));
  { const ly = new THREE.Group(), lx = 0;
    ly.add(box(1.0, 0.36, 0.42, eb, { at: [0, 0.43, 0], r: 0.04 }));
    for (const s of [-1, 1]) ly.add(lathe([[0.05, 0], [0.085, 0.05], [0.06, 0.2], [0.075, 0.7], [0.055, 1.25], [0.085, 1.38], [0.05, 1.45]], eb, { at: [s * 0.3, 0.6, 0], seg: 14 }));
    ly.add(box(0.95, 0.12, 0.3, eb, { at: [0, KEYBED_Y - 0.06, 0], r: 0.02 }));
    for (const s of [-1, 0, 1]) { const p = new THREE.Group(); p.add(box(0.1, 0.035, 0.5, M('brass'), { at: [0, 0, -0.33], r: 0.015 }), box(0.14, 0.04, 0.2, M('brass'), { at: [0, -0.01, -0.62], r: 0.018 })); p.position.set(s * 0.27, 0.36, -0.05); p.rotation.x = -0.12; ly.add(p); }
    for (const s of [-1, 1]) ly.add(rod([s * 0.2, 0.55, 0.15], [s * 0.42, RIM_Y0 + 0.02, 1.15], 0.022, M('brass'), { seg: 8 }));
    ly.position.set(lx, 0, Z(1.1)); g.add(ly); }
  const out = mergeStatic(g, 'grand-piano'); out.userData.dynamic = true;      // kept as its own object: it has a dedicated high-resolution reflection probe
  return out;
}

/** Adjustable artist bench: tufted black leather top on an ebony frame with square tapered legs. */
export function buildArtistBench(w, d, h) {
  const g = new THREE.Group(), eb = M('ebonySatin');
  g.add(cushion(w - 0.04, 0.28, d - 0.04, M('leatherBlack'), { at: [0, h - 0.29, 0], r: 0.07, puff: 0.03, tuft: { nx: 7, nz: 3, depth: 0.045, br: 0.022 } }));
  g.add(box(w - 0.02, 0.2, d - 0.02, eb, { at: [0, h - 0.39, 0], r: 0.015 }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const sh = new THREE.CylinderGeometry(0.105, 0.07, h - 0.5, 4, 1); sh.rotateY(Math.PI / 4); sh.translate(sx * (w / 2 - 0.13), (h - 0.5) / 2, sz * (d / 2 - 0.13)); const m = new THREE.Mesh(worldUV(sh.toNonIndexed()), eb); m.geometry.computeVertexNormals(); m.castShadow = true; g.add(m); }
  for (const s of [-1, 1]) g.add(cyl(0.05, 0.1, M('chrome'), { axis: 'x', center: true, at: [s * (w / 2 + 0.02), h - 0.39, 0], seg: 12 }));
  return g;
}

// Great room (piano lounge): Steinway & Sons Model B, artist bench, two tufted black leather cigar chairs, the tufted leather
// bench / cocktail table, the carved mirrored panel over the mantel, the travertine fireplace wall with its arched built-ins
// (stocked as a cocktail bar: bottles and glassware), and the 55 in Samsung Frame TV in art mode.
import * as THREE from 'three';
import { box, bx, pb, cyl, sphere, lathe, loft, extrude, cushion, rod, pipe, beam, quad, canvasTex, rng, G, IN, worldUV, clamp } from '../kit.js';
import M from '../materials.js';
import { register } from '../place.js';
import { caseGoods, tvPanel, tvSize, barShelf } from '../models/common.js';
import { buildGrandPiano, buildArtistBench } from '../models/piano.js';

export const FRAME_TV = { x: 28.45, y: 14.56, centerH: 4.95, diag: 55 };     // south wall of the great room, between the dining arch and the stair

/** Tufted leather barrel ("cigar") chair. Front (seat opening) faces local +Z. */
function cigarChair(w, d, h) {
  const g = new THREE.Group(), L = M('leatherBlack'), hw = w / 2 - 0.02, hd = d / 2 - 0.02, T = 0.52, baseY = 0.36, armH = h - 0.32, R = 16;
  // centreline of the horseshoe: from the front of the left arm, around the back, to the front of the right arm
  const cl = [], N = 48, rx = hw - T / 2, rz = hd - T / 2, zArm = hd - T * 0.55, S = 0.2;
  for (let i = 0; i <= N; i++) { const t = i / N; let x, z, tx, tz;
    if (t < S) { const k = t / S; x = -rx; z = zArm * (1 - k); tx = 0; tz = -1; }
    else if (t > 1 - S) { const k = (t - (1 - S)) / S; x = rx; z = k * zArm; tx = 0; tz = 1; }
    else { const a = Math.PI * (t - S) / (1 - 2 * S); x = -rx * Math.cos(a); z = -rz * Math.sin(a); tx = rx * Math.sin(a); tz = -rz * Math.cos(a); const l = Math.hypot(tx, tz); tx /= l; tz /= l; }
    cl.push({ x, z, tx, tz, t }); }
  const topAt = t => armH + (h - armH) * Math.pow(Math.sin(Math.PI * clamp((t - 0.08) / 0.84, 0, 1)), 0.8);
  // cross-section: fat rounded shell, rolled outward at the top; rounded-off arm fronts
  const ringAt = (c, sc, push) => { const nx = c.tz, nz = -c.tx, top = topAt(c.t), ring = [], hh = (top - baseY) / 2, cy = baseY + hh;
    for (let k = 0; k < R; k++) { const a = k / R * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), ex = Math.sign(ca) * Math.pow(Math.abs(ca), 0.55), ey = Math.sign(sa) * Math.pow(Math.abs(sa), 0.55), yy = cy + ey * hh * sc;
      const roll = 1 + 0.25 * clamp((yy - (top - 0.5)) / 0.5, 0, 1) * (ex > 0 ? 1 : 0.15), off = ex * T / 2 * roll * sc;
      ring.push([c.x + nx * off - c.tx * push, yy, c.z + nz * off - c.tz * push]); } return ring; };
  const rings = [ringAt(cl[0], 0.25, 0.2), ringAt(cl[0], 0.72, 0.15), ringAt(cl[0], 0.94, 0.07), ...cl.map(c => ringAt(c, 1, 0)), ringAt(cl[N], 0.94, -0.07), ringAt(cl[N], 0.72, -0.15), ringAt(cl[N], 0.25, -0.2)];
  g.add(loft(rings, L, { closed: true, caps: true, flip: true }));
  // deep button tufting on the inside of the back and arms: buttons in a diamond pattern
  for (let r = 0; r < 4; r++) for (let i = 3 + (r % 2); i < N - 2; i += 2) { const c = cl[i], nx = c.tz, nz = -c.tx, top = topAt(c.t), y = 1.62 + r * 0.27; if (y > top - 0.3) continue;
    g.add(sphere(0.03, L, { at: [c.x - nx * (T / 2 - 0.02), y, c.z - nz * (T / 2 - 0.02)], seg: 8, hseg: 5, cast: false })); }
  // seat: upholstered base between the arms + loose crowned cushion
  const sw = 2 * (rx - T / 2) + 0.12, sz0 = -rz + T / 2 - 0.06, sz1 = zArm + T * 0.42;
  g.add(box(sw, 0.72, sz1 - sz0, L, { at: [0, baseY + 0.36, (sz0 + sz1) / 2], r: 0.07 }));
  g.add(cushion(sw - 0.1, 0.44, sz1 - sz0 - 0.12, L, { at: [0, baseY + 0.7, (sz0 + sz1) / 2 + 0.05], r: 0.15, puff: 0.08, welt: true }));
  // brass nailheads along the bottom edge of the front, turned feet
  const nail = M('brass'); for (let i = 0; i <= 18; i++) g.add(sphere(0.017, nail, { at: [-sw / 2 + 0.05 + i * (sw - 0.1) / 18, baseY + 0.07, sz1 + 0.012], seg: 6, hseg: 4, cast: false }));
  for (const s of [-1, 1]) for (let i = 0; i < 12; i++) g.add(sphere(0.017, nail, { at: [s * rx, baseY + 0.12 + i * (armH - baseY - 0.5) / 11, zArm + 0.17], seg: 6, hseg: 4, cast: false }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(lathe([[0.03, 0], [0.06, 0.03], [0.08, 0.15], [0.095, 0.3], [0.08, 0.4]], M('blackWood'), { at: [sx * (hw - 0.3), 0, sz * (hd - 0.32)], seg: 12 }));
  return g;
}

/** Tufted leather bench / cocktail table on an open black steel frame. */
function tuftedBench(w, d, h) {
  const g = new THREE.Group(), fr = M('blackMetal'), t = 0.085, top = h - 0.47, long = d > w, lw = long ? w : d, ll = long ? d : w, grp = new THREE.Group();
  grp.add(cushion(lw - 0.02, 0.45, ll - 0.02, M('leatherBlack'), { at: [0, top + 0.02, 0], r: 0.1, puff: 0.035, tuft: { nx: 4, nz: 8, depth: 0.055, br: 0.024 } }));
  grp.add(box(lw - 0.03, 0.06, ll - 0.03, fr, { at: [0, top - 0.01, 0] }));
  const x = lw / 2 - t / 2 - 0.02, z = ll / 2 - t / 2 - 0.02;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) grp.add(box(t, top, t, fr, { at: [sx * x, top / 2, sz * z] }));
  for (const sx of [-1, 1]) grp.add(box(t, t, 2 * z, fr, { at: [sx * x, 0.22, 0] })); for (const sz of [-1, 1]) grp.add(box(2 * x, t, t, fr, { at: [0, 0.22, sz * z] }));
  if (!long) grp.rotation.y = Math.PI / 2; g.add(grp); return g;
}

/** Carved dark-wood panel with mirrored mosaic inlay (hangs above the mantel). Thin along local X, faces +X. */
function carvedPanel(w, d, h) {
  const g = new THREE.Group(), tex = canvasTex(1024, 640, (x, W, H) => {
    x.fillStyle = '#c9d0d4'; x.fillRect(0, 0, W, H); const R = rng(7);
    for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(${200 + R() * 55 | 0},${205 + R() * 50 | 0},${210 + R() * 45 | 0},1)`; x.fillRect(R() * W, R() * H, 10 + R() * 14, 10 + R() * 14); }
    // pierced arabesque lattice in dark walnut over the mirror
    const wood = x.createLinearGradient(0, 0, W, H); wood.addColorStop(0, '#2a1a10'); wood.addColorStop(0.5, '#3a2416'); wood.addColorStop(1, '#22140c');
    const cell = 64, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const y = cv.getContext('2d'); y.fillStyle = wood; y.fillRect(0, 0, W, H); y.globalCompositeOperation = 'destination-out';
    for (let j = 0; j < H / cell + 1; j++) for (let i = 0; i < W / cell + 1; i++) { const cx = i * cell + (j % 2 ? cell / 2 : 0), cy = j * cell;
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; y.beginPath(); y.ellipse(cx + Math.cos(a) * 15, cy + Math.sin(a) * 15, 13, 6.5, a, 0, 6.3); y.fill(); }
      y.beginPath(); y.arc(cx + cell / 2, cy, 5, 0, 6.3); y.fill(); }
    y.globalCompositeOperation = 'source-over'; x.drawImage(cv, 0, 0);
    x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 1; for (let j = 0; j < H / cell + 1; j++) for (let i = 0; i < W / cell + 1; i++) { x.beginPath(); x.arc(i * cell + (j % 2 ? cell / 2 : 0), j * cell, 27, 0, 6.3); x.stroke(); }
    const cx = W / 2, cy = H / 2; x.fillStyle = '#2a1a10'; x.beginPath(); x.ellipse(cx, cy, 120, 120, 0, 0, 6.3); x.fill(); x.fillStyle = '#c9d0d4'; for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; x.beginPath(); x.ellipse(cx + Math.cos(a) * 62, cy + Math.sin(a) * 62, 30, 11, a, 0, 6.3); x.fill(); } x.beginPath(); x.arc(cx, cy, 22, 0, 6.3); x.fill();
  });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(d - 0.3, h - 0.3), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.3, metalness: 0.35 })); face.rotation.y = Math.PI / 2; face.position.set(w / 2 + 0.035, h / 2, 0); face.receiveShadow = true; g.add(face);
  g.add(box(0.06, h - 0.28, d - 0.28, M('darkWood'), { at: [w / 2 - 0.0, h / 2, 0] }));
  const fm = M('walnutDark'), fw = 0.16, fx = w / 2 + 0.03;
  g.add(box(0.12, fw, d, fm, { at: [fx, h - fw / 2, 0], r: 0.02 }), box(0.12, fw, d, fm, { at: [fx, fw / 2, 0], r: 0.02 }), box(0.12, h, fw, fm, { at: [fx, h / 2, -d / 2 + fw / 2], r: 0.02 }), box(0.12, h, fw, fm, { at: [fx, h / 2, d / 2 - fw / 2], r: 0.02 }));
  return g;
}

/** Framed artwork shown by the art-mode TV: a quiet abstract of dunes, water and sky. */
function artwork(x, W, H) {
  const R = rng(19); let g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#dfe6ea'); g.addColorStop(0.42, '#f1e9d8'); g.addColorStop(0.47, '#8fb0bd'); g.addColorStop(0.62, '#5d8597'); g.addColorStop(0.66, '#d9c59c'); g.addColorStop(1, '#b89668');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 520; i++) { const y = R() * H, a = 0.05 + R() * 0.12; x.strokeStyle = y < H * 0.45 ? `rgba(255,255,255,${a})` : y < H * 0.64 ? `rgba(30,70,90,${a})` : `rgba(120,85,45,${a})`; x.lineWidth = 2 + R() * 9; x.beginPath(); const x0 = R() * W; x.moveTo(x0, y); x.bezierCurveTo(x0 + 60, y + (R() - 0.5) * 20, x0 + 140, y + (R() - 0.5) * 20, x0 + 180 + R() * 160, y + (R() - 0.5) * 14); x.stroke(); }
  x.fillStyle = 'rgba(70,95,70,.75)'; x.beginPath(); x.moveTo(0, H * 0.47); for (let i = 0; i <= 40; i++) x.lineTo(i * W / 40, H * (0.47 - 0.05 * Math.abs(Math.sin(i * 0.9)) - 0.04 * R() - (i > 26 ? 0.06 : 0))); x.lineTo(W, H * 0.47); x.fill();
}

export function build(world) {
  const { D, groups } = world, g = groups.main;
  register('piano', (f, w, d) => buildGrandPiano(w, d, f.h));
  register('pbench', (f, w, d) => buildArtistBench(w, d, f.h));
  register('chair', (f, w, d) => cigarChair(w, d, f.h));
  register('ottoman', (f, w, d) => tuftedBench(w, d, f.h));
  register('art', (f, w, d) => carvedPanel(w, d, f.h));
  if (world.preview) return;

  // ---- fireplace wall (positions from the site fixed-item list) --------------------------------------------------------
  const MH = D.heights.main_ceiling, fp = D.fixed.find(b => b.t === 'fireplace'), fb = D.fixed.find(b => b.t === 'firebox'), mt = D.fixed.find(b => b.t === 'mantel');
  const X0 = 13.38, XF = fp.x1, Y0 = 22.19, Y1 = 29.65;                       // chimney breast between the two niches
  g.add(pb(X0, Y0, XF - 0.04, Y1, 0, MH, M('wall')));
  g.add(pb(XF - 0.04, Y0 - 0.0, XF, Y1 + 0.0, 0, MH, M('travertine')));        // travertine subway tile, floor to ceiling
  g.add(pb(XF - 0.04, Y0 - 0.4, XF, Y0, 0, MH, M('travertine')), pb(XF - 0.04, Y1, XF, Y1 + 0.4, 0, MH, M('travertine')));   // tile returns over the niche piers
  // linear electric fireplace: black frame, dark glass, ember bed
  const fy0 = fb.y0, fy1 = fb.y1, fz0 = fb.z0, fz1 = fb.z1;
  g.add(pb(XF, fy0 - 0.12, XF + 0.05, fy1 + 0.12, fz0 - 0.12, fz1 + 0.12, M('blackSatin')));
  g.add(pb(XF - 0.6, fy0, XF + 0.01, fy1, fz0, fz1, M.paint(0x050505, { rough: 0.9 })));
  const flame = canvasTex(512, 128, (x, W, H) => { x.fillStyle = '#050302'; x.fillRect(0, 0, W, H); const R = rng(3);
    for (let i = 0; i < 90; i++) { const px = R() * W, hh = 30 + R() * 70, gr = x.createLinearGradient(0, H, 0, H - hh); gr.addColorStop(0, 'rgba(255,210,120,.95)'); gr.addColorStop(0.35, 'rgba(255,120,30,.7)'); gr.addColorStop(1, 'rgba(180,30,0,0)'); x.fillStyle = gr; x.beginPath(); x.moveTo(px - 12, H); x.quadraticCurveTo(px - 4, H - hh * 0.6, px, H - hh); x.quadraticCurveTo(px + 5, H - hh * 0.5, px + 12, H); x.fill(); }
    x.fillStyle = 'rgba(255,170,70,.9)'; for (let i = 0; i < 300; i++) x.fillRect(R() * W, H - 6 - R() * 8, 3, 3); });
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(fy1 - fy0 - 0.1, fz1 - fz0 - 0.1), new THREE.MeshStandardMaterial({ map: flame, emissive: 0xffffff, emissiveMap: flame, emissiveIntensity: 1.6, roughness: 1 }));
  fl.rotation.y = Math.PI / 2; fl.position.set(XF - 0.25, (fz0 + fz1) / 2, (fy0 + fy1) / 2); g.add(fl);
  g.add(pb(XF + 0.02, fy0, XF + 0.03, fy1, fz0, fz1, M('glassTint'), { cast: false, noAO: true }));
  // floating mantel beam
  g.add(pb(mt.x0, mt.y0, mt.x1 + 0.1, mt.y1, mt.z0, mt.z1 + 0.08, M('walnutDark'), { r: 0.02, grain: 'z' }));

  // ---- arched built-ins both sides of the fireplace, stocked as a cocktail bar ----------------------------------------
  const builtins = D.fixed.filter(b => b.t === 'builtin' && b.z0 === 0);
  builtins.forEach((b, bi) => {
    const south = b.y0 < 25, ny0 = south ? 18.84 : 30.05, ny1 = south ? 21.78 : 33.32, nw = ny1 - ny0, yc = (ny0 + ny1) / 2, front = 15.3, white = M('cabWhite');
    // base cabinet: two shaker doors, black bar pulls, white top
    const cab = caseGoods(nw - 0.04, front - X0 - 0.1, 3.0, [{ cells: [{ type: 'doors' }] }], { style: 'shaker', pull: 'barV', pullLen: 0.42, toe: 0.33, top: { mat: white, t: 0.1, over: 0.05 } });
    cab.rotation.y = Math.PI / 2; cab.position.set((X0 + front) / 2 + 0.05, 0, yc); g.add(cab);
    // niche lining, two shelves, arched head
    g.add(pb(X0, ny0, X0 + 0.06, ny1, 3.0, MH, white, { cast: false }), pb(X0, ny0, front - 0.25, ny0 + 0.05, 3.0, MH, white, { cast: false }), pb(X0, ny1 - 0.05, front - 0.25, ny1, 3.0, MH, white, { cast: false }));
    const shelfZ = [4.38, 5.72];
    for (const z of shelfZ) g.add(pb(X0 + 0.06, ny0 + 0.05, front - 0.3, ny1 - 0.05, z, z + 0.11, white, { r: 0.01 }));
    { const n = 20, rise = 0.55, crown = 7.25, spring = crown - rise, pts = [[-nw / 2, MH], [-nw / 2, spring]]; for (let i = 0; i <= n; i++) { const t = -1 + 2 * i / n; pts.push([t * nw / 2, spring + rise * Math.sqrt(Math.max(0, 1 - t * t))]); } pts.push([nw / 2, spring], [nw / 2, MH]);
      const m = extrude(pts, 0.32, M('wall')); m.rotation.y = Math.PI / 2; m.position.set(front - 0.3, 0, yc); g.add(m);
      const tr = extrude(pts.map(([u, v]) => [u, v]), 0.03, M('trim')); tr.rotation.y = Math.PI / 2; tr.position.set(front + 0.02, 0, yc); tr.scale.set(1, 1, 1); g.add(tr); tr.visible = false; }
    // bottles and glassware: counter + two shelves
    const levels = [[3.0, 1.2, 'mixed'], [shelfZ[0] + 0.11, 1.15, 'bottles'], [shelfZ[1] + 0.11, 1.1, 'glasses']];
    levels.forEach(([z, clear, mode], li) => { const s = barShelf(nw - 0.4, 0.95, clear, 100 + bi * 10 + li, li === 0 ? 'mixed' : (south ? mode : (mode === 'bottles' ? 'mixed' : 'bottles')));
      s.rotation.y = Math.PI / 2; s.position.set(X0 + 0.62, z, yc); g.add(s); });
  });

  // ---- 55 in art-mode TV on the south wall of the great room ----------------------------------------------------------
  const tv = tvPanel(FRAME_TV.diag, { art: artwork, frame: 'slim', depth: 0.085 }); tv.position.set(FRAME_TV.x, FRAME_TV.centerH, FRAME_TV.y + 0.005); g.add(tv);
}

/** After placement: a high-resolution reflection probe at the piano so the lacquer shows crisp reflections of this room. */
export function finalize(world) {
  const piano = world.placed?.piano; if (!piano || world.preview) return;
  const f = piano.userData.fu; world.eng.addHero('piano', [(f.x0 + f.x1) / 2 - 0.4, 4.1, (f.y0 + f.y1) / 2 + 0.3], [M('ebony')], { hide: [piano], intensity: 5 });      // intensity 5 => about 1.6x on reflections (see the IBL patch in engine.js)
}

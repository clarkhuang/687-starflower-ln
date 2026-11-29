// Shared model helpers used by every room module: cabinet fronts and case goods, TVs, rugs, pulls, bottles and glassware, books.
// Also registers the generic builders (rugs, TVs, soundbar) so those items look the same everywhere.
import * as THREE from 'three';
import { box, bx, cyl, lathe, plane, quad, G, at, rot, pipe, rod, sphere, extrude, canvasTex, decal, rng, IN, cushion } from '../kit.js';
import M from '../materials.js';
import { register } from '../place.js';

// ---------------------------------------------------------------------------------------------------------------------
// Hardware
// ---------------------------------------------------------------------------------------------------------------------
/** Bar pull (matte black by default), length L, centred at origin, standing off +Z. vertical: along Y. */
export function barPull(L = 0.5, o = {}) {
  const m = o.mat || M('blackMetal'), g = new THREE.Group(), r = o.r || 0.018, off = 0.085;
  g.add(rod([-L / 2, 0, off], [L / 2, 0, off], r, m)); for (const s of [-1, 1]) g.add(rod([s * (L / 2 - 0.06), 0, 0], [s * (L / 2 - 0.06), 0, off], r * 0.8, m));
  if (o.vertical) g.rotation.z = Math.PI / 2; return g;
}
/** Arched cup/bin pull as on the listing's kitchen drawers. */
export function cupPull(L = 0.33, o = {}) { const m = o.mat || M('blackMetal'), g = new THREE.Group(); g.add(pipe([[-L / 2, 0, 0], [-L / 2, 0, 0.09], [L / 2, 0, 0.09], [L / 2, 0, 0]], 0.02, m, { bend: 0.06 })); return g; }
export function knob(o = {}) { const m = o.mat || M('blackMetal'), g = new THREE.Group(); g.add(rod([0, 0, 0], [0, 0, 0.06], 0.012, m), sphere(0.045, m, { at: [0, 0, 0.075], seg: 14, hseg: 10, scale: [1, 1, 0.6] })); return g; }

// ---------------------------------------------------------------------------------------------------------------------
// Cabinet fronts and case goods
// ---------------------------------------------------------------------------------------------------------------------
/**
 * One cabinet front (door or drawer face) w x h, facing +Z, centred at origin, face proud of z = 0 by its thickness.
 * style: 'shaker' (recessed flat panel with stiles/rails), 'raised' (shaker + inner raised panel, as in the listing kitchen), 'slab', 'glass'.
 * pull: 'bar' | 'barV' | 'cup' | 'knob' | null, pullAt: [x, y] offset from centre (defaults: sensible per style).
 */
export function cabinetFront(w, h, o = {}) {
  const mat = o.mat || M('cabWhite'), style = o.style || 'shaker', T = o.t || 0.065, g = new THREE.Group(), st = Math.min(o.stile || 0.2, w * 0.3, h * 0.3);
  if (style === 'slab') g.add(box(w, h, T, mat, { at: [0, 0, T / 2], r: 0.008, grain: o.grain }));
  else {
    g.add(box(w - st, h - st, T * 0.45, style === 'glass' ? M('glass') : mat, { at: [0, 0, T * 0.3], grain: o.grain, cast: style !== 'glass', noAO: style === 'glass' }));
    g.add(box(st, h, T, mat, { at: [-w / 2 + st / 2, 0, T / 2], r: 0.006, grain: 'y' }), box(st, h, T, mat, { at: [w / 2 - st / 2, 0, T / 2], r: 0.006, grain: 'y' }),
      box(w - 2 * st, st, T, mat, { at: [0, h / 2 - st / 2, T / 2], r: 0.006, grain: 'x' }), box(w - 2 * st, st, T, mat, { at: [0, -h / 2 + st / 2, T / 2], r: 0.006, grain: 'x' }));
    if (style === 'raised' && w > 0.7 && h > 0.7) g.add(box(w - 2 * st - 0.12, h - 2 * st - 0.12, T * 0.5, mat, { at: [0, 0, T * 0.62], r: 0.02 }));
  }
  const pm = o.pullMat || M('blackMetal');
  if (o.pull === 'bar') { const p = barPull(o.pullLen || Math.min(0.5, w * 0.5), { mat: pm }); p.position.set(o.pullAt?.[0] ?? 0, o.pullAt?.[1] ?? 0, T); g.add(p); }
  else if (o.pull === 'barV') { const p = barPull(o.pullLen || 0.45, { mat: pm, vertical: true }); p.position.set(o.pullAt?.[0] ?? (w / 2 - st / 2), o.pullAt?.[1] ?? 0, T); g.add(p); }
  else if (o.pull === 'cup') { const p = cupPull(o.pullLen || 0.33, { mat: pm }); p.position.set(o.pullAt?.[0] ?? 0, o.pullAt?.[1] ?? 0, T); g.add(p); }
  else if (o.pull === 'knob') { const p = knob({ mat: pm }); p.position.set(o.pullAt?.[0] ?? (w / 2 - st / 2), o.pullAt?.[1] ?? 0, T); g.add(p); }
  return g;
}

/**
 * Case goods (nightstand, dresser, chest, console, buffet, base or wall cabinet run): a carcass with a grid of fronts on the +Z face.
 *   layout: array of columns; each column = { w: fraction of width (optional), cells: [{ h: fraction, type:'drawer'|'door'|'doors'|'open'|'glass', ... }] }  (cells listed TOP to BOTTOM)
 *   o: { mat, frontMat, style, pull, legs: height (0 = plinth), toe: toe-kick height, top: { mat, t, over }, gap, back:false for open backs }
 * Origin: centre of the footprint on the floor; front faces +Z.
 */
export function caseGoods(w, d, h, layout, o = {}) {
  const mat = o.mat || M('cabWhite'), fm = o.frontMat || mat, g = new THREE.Group(), legs = o.legs || 0, toe = o.toe || 0, topT = o.top ? (o.top.t ?? 0.1) : 0, gap = o.gap ?? 0.012, T = 0.06;
  const y0 = legs + toe, y1 = h - topT, bodyH = y1 - y0, fz = d / 2;
  g.add(box(w, bodyH, d - 0.07, mat, { at: [0, y0 + bodyH / 2, -0.035], r: 0.006, grain: 'x' }));                     // carcass (fronts sit proud of it)
  if (toe) g.add(box(w - 0.02, toe, d - 0.3, o.toeMat || M.paint(0x1a1a1a, { rough: 0.8 }), { at: [0, toe / 2, -0.1] }));
  if (legs) for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(o.legRound ? cyl(0.07, legs, o.legMat || mat, { rTop: 0.09, seg: 14, at: [sx * (w / 2 - 0.14), 0, sz * (d / 2 - 0.14)] }) : box(0.14, legs, 0.14, o.legMat || mat, { at: [sx * (w / 2 - 0.1), legs / 2, sz * (d / 2 - 0.1)], r: 0.008 }));
  if (o.top) { const ov = o.top.over ?? 0.06; g.add(box(w + 2 * ov, topT, d + ov, o.top.mat || mat, { at: [0, h - topT / 2, ov / 2], r: Math.min(0.02, topT / 3), grain: 'x' })); }
  const tw = layout.reduce((s, c) => s + (c.w || 1), 0); let x = -w / 2;
  for (const col of layout) {
    const cw = w * (col.w || 1) / tw, th = col.cells.reduce((s, c) => s + (c.h || 1), 0); let y = y1;
    for (const c of col.cells) {
      const ch = bodyH * (c.h || 1) / th, cx = x + cw / 2, cy = y - ch / 2, style = c.style || o.style || 'shaker', pull = c.pull === undefined ? o.pull : c.pull;
      if (c.type === 'open') { g.add(box(cw - 0.1, ch - 0.08, d - 0.14, c.inner || M.paint(0x2a2826, { rough: 0.9 }), { at: [cx, cy, 0.03], cast: false })); }
      else if (c.type === 'doors') { const dw = (cw - 3 * gap) / 2; for (const s of [-1, 1]) { const f = cabinetFront(dw, ch - 2 * gap, { mat: fm, style, pull, pullAt: [-s * (dw / 2 - 0.1), c.pullY ?? (o.wall ? -(ch / 2 - 0.35) : (ch / 2 - 0.35))], pullMat: o.pullMat, pullLen: c.pullLen || o.pullLen }); f.position.set(cx + s * (dw / 2 + gap / 2), cy, fz - T); g.add(f); } }
      else if (c.type === 'door' || c.type === 'glass') { const s = c.hinge === 'left' ? 1 : -1; const f = cabinetFront(cw - 2 * gap, ch - 2 * gap, { mat: fm, style: c.type === 'glass' ? 'glass' : style, pull, pullAt: [s * ((cw - 2 * gap) / 2 - 0.1), c.pullY ?? (o.wall ? -(ch / 2 - 0.35) : (ch / 2 - 0.35))], pullMat: o.pullMat, pullLen: c.pullLen || o.pullLen }); f.position.set(cx, cy, fz - T); g.add(f); }
      else { const f = cabinetFront(cw - 2 * gap, ch - 2 * gap, { mat: fm, style: c.style || o.drawerStyle || style, pull: pull === 'barV' ? 'bar' : pull, pullMat: o.pullMat, pullLen: c.pullLen || o.pullLen, stile: Math.min(0.2, ch * 0.28) }); f.position.set(cx, cy, fz - T); g.add(f); }
      y -= ch;
    }
    x += cw;
  }
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------------------------------------------------
/** 16:9 panel size in feet for a diagonal in inches. */
export const tvSize = diag => ({ w: diag * 0.8716 / 12, h: diag * 0.4903 / 12 });
/**
 * Wall-mounted flat TV, centred at origin, screen facing +Z, back at z = 0.
 *   o.art: function(ctx, W, H) painting the screen (e.g. framed artwork for an art-mode set); otherwise a dark, softly reflective off screen
 *   o.frame: 'thin' (default black bezel) | 'wood' | 'white' picture-frame bezel;  o.matte: adds a white mat border (art mode)
 */
export function tvPanel(diag, o = {}) {
  const { w, h } = tvSize(diag), g = new THREE.Group(), depth = o.depth || 0.085, slim = o.frame === 'slim', bez = slim ? 0.045 : (o.frame && o.frame !== 'thin' ? 0.07 : 0.025);
  const fm = o.frame === 'wood' ? M('oak') : o.frame === 'white' ? M('trim') : slim ? M.paint(0x1b1b1c, { rough: 0.35, metal: 0.7 }) : M('plasticBlack');
  g.add(box(w + 2 * bez, h + 2 * bez, depth, fm, { at: [0, 0, depth / 2], r: slim ? 0.004 : 0.008 }));
  if (slim) { const lw = bez + 0.006, ld = 0.022, z = depth + ld / 2 - 0.004;                                        // the raised picture-frame lip of an art-mode TV (four bars around the display)
    for (const s of [-1, 1]) g.add(box(lw, h + 2 * bez + 0.012, ld, fm, { at: [s * (w / 2 + bez - lw / 2 + 0.006), 0, z], cast: false }), box(w + 2 * bez + 0.012, lw, ld, fm, { at: [0, s * (h / 2 + bez - lw / 2 + 0.006), z], cast: false })); }
  if (o.art) {
    // art mode: a matted artwork on a matte (anti-glare) display that glows faintly, so it reads as a framed piece on a screen
    const tex = canvasTex(1536, 864, (x, W, H) => { if (o.matte !== false) { x.fillStyle = '#efece4'; x.fillRect(0, 0, W, H); const m = Math.round(H * 0.13), mx = Math.round(m * 1.35); x.save(); x.beginPath(); x.rect(mx, m, W - 2 * mx, H - 2 * m); x.clip(); x.translate(mx, m); o.art(x, W - 2 * mx, H - 2 * m); x.restore();
        x.strokeStyle = 'rgba(0,0,0,.28)'; x.lineWidth = 3; x.strokeRect(mx, m, W - 2 * mx, H - 2 * m); x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 2; x.strokeRect(mx - 4, m - 4, W - 2 * mx + 8, H - 2 * m + 8); } else o.art(x, W, H); });
    const sm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82, metalness: 0, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.38 });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w, h), sm); s.position.z = depth + 0.006; s.castShadow = false; g.add(s);
  } else g.add(box(w, h, 0.006, M('screenOff'), { at: [0, 0, depth + 0.004], cast: false }));
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Rugs
// ---------------------------------------------------------------------------------------------------------------------
/** Area rug w x d with a soft rolled edge and (optionally) a border band. Lies on y = 0. */
export function rug(w, d, mat, o = {}) {
  const g = new THREE.Group(), t = o.t || 0.035;
  g.add(box(w, t, d, mat, { at: [0, t / 2, 0], r: t * 0.45, cast: false }));
  if (o.border) g.add(box(w - 2 * o.border, 0.004, d - 2 * o.border, o.fieldMat || mat, { at: [0, t + 0.001, 0], cast: false }));
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Bottles, glassware, books (bar shelves, pantry, bar cart)
// ---------------------------------------------------------------------------------------------------------------------
const glassMat = (c, op = 0.55) => op >= 0.9 ? M.paint(c, { rough: 0.07, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.3 }) : M.paint(c, { rough: 0.06, transparent: true, opacity: op, envMapIntensity: 1.6, depthWrite: false });
const BOTTLE_SHAPES = {
  wine: [[0.001, 0], [0.125, 0], [0.128, 0.02], [0.128, 0.62], [0.115, 0.7], [0.06, 0.8], [0.045, 0.86], [0.045, 1.02], [0.052, 1.03], [0.052, 1.06], [0.001, 1.06]],
  spirit: [[0.001, 0], [0.14, 0], [0.145, 0.03], [0.145, 0.55], [0.13, 0.63], [0.065, 0.7], [0.05, 0.74], [0.05, 0.86], [0.06, 0.87], [0.06, 0.9], [0.001, 0.9]],
  square: [[0.001, 0], [0.15, 0], [0.155, 0.03], [0.155, 0.5], [0.14, 0.56], [0.06, 0.6], [0.05, 0.64], [0.05, 0.78], [0.062, 0.79], [0.062, 0.83], [0.001, 0.83]],
  tall: [[0.001, 0], [0.11, 0], [0.115, 0.03], [0.115, 0.7], [0.1, 0.8], [0.05, 0.9], [0.042, 0.95], [0.042, 1.1], [0.05, 1.11], [0.05, 1.14], [0.001, 1.14]],
  decanter: [[0.001, 0], [0.17, 0], [0.2, 0.05], [0.21, 0.2], [0.17, 0.42], [0.08, 0.55], [0.06, 0.6], [0.06, 0.74], [0.075, 0.76], [0.001, 0.76]],
  stubby: [[0.001, 0], [0.17, 0], [0.175, 0.03], [0.175, 0.36], [0.15, 0.46], [0.07, 0.52], [0.055, 0.56], [0.055, 0.66], [0.066, 0.67], [0.066, 0.71], [0.001, 0.71]],
};
const LIQUOR = [0x5a2a0c, 0x7a3f12, 0x9a5a1a, 0xb9812e, 0x3a1608, 0xd9c79a, 0xe8e4d8, 0x1d3a22, 0x23402a, 0x101010, 0x6a1420, 0xc9a24a];
/** One liquor / wine bottle (label + cap), standing on y = 0. kind: wine | spirit | square | tall | decanter | stubby. Generic labels only (no brands). */
export function bottle(kind = 'spirit', color = 0x7a3f12, o = {}) {
  const g = new THREE.Group(), prof = BOTTLE_SHAPES[kind] || BOTTLE_SHAPES.spirit, s = o.s || 1, top = prof[prof.length - 1][1];
  const body = lathe(prof, glassMat(color, o.opacity ?? 0.95), { seg: kind === 'square' ? 4 : 20, cast: true }); if (kind === 'square') body.rotation.y = Math.PI / 4; g.add(body);
  const lw = (prof[3][0]) * 1.01;
  if (kind !== 'decanter' && o.label !== false) g.add(cyl(lw, prof[3][1] * 0.42, M.paint(o.labelColor ?? 0xe9e2cf, { rough: 0.8 }), { seg: kind === 'square' ? 4 : 20, open: true, at: [0, prof[3][1] * 0.22, 0], rot: [0, kind === 'square' ? Math.PI / 4 : 0, 0], cast: false }));
  g.add(cyl(prof[prof.length - 2][0] * 1.08, 0.07, o.cap || M.paint(o.capColor ?? 0x1a1a1a, { rough: 0.4, metal: 0.5 }), { seg: 14, at: [0, top - 0.02, 0], cast: false }));
  if (kind === 'decanter') g.add(sphere(0.07, glassMat(0xffffff, 0.5), { at: [0, top + 0.06, 0], seg: 12, hseg: 8 }));
  g.scale.setScalar(s); return g;
}
const GLASS_SHAPES = {
  rocks: [[0.001, 0.01], [0.11, 0.01], [0.125, 0.03], [0.135, 0.3], [0.128, 0.3], [0.118, 0.05], [0.001, 0.05]],
  highball: [[0.001, 0.01], [0.095, 0.01], [0.105, 0.03], [0.115, 0.48], [0.108, 0.48], [0.1, 0.05], [0.001, 0.05]],
  coupe: [[0.001, 0], [0.11, 0], [0.11, 0.012], [0.018, 0.03], [0.014, 0.3], [0.06, 0.34], [0.15, 0.42], [0.16, 0.5], [0.153, 0.5], [0.14, 0.43], [0.05, 0.355], [0.001, 0.34]],
  martini: [[0.001, 0], [0.11, 0], [0.11, 0.012], [0.016, 0.03], [0.013, 0.32], [0.17, 0.54], [0.163, 0.545], [0.001, 0.34]],
  wine: [[0.001, 0], [0.105, 0], [0.105, 0.012], [0.016, 0.03], [0.013, 0.3], [0.07, 0.36], [0.125, 0.5], [0.12, 0.68], [0.105, 0.74], [0.099, 0.74], [0.113, 0.68], [0.118, 0.5], [0.06, 0.375], [0.001, 0.35]],
  flute: [[0.001, 0], [0.095, 0], [0.095, 0.012], [0.014, 0.03], [0.012, 0.3], [0.05, 0.38], [0.075, 0.6], [0.07, 0.82], [0.064, 0.82], [0.069, 0.6], [0.045, 0.39], [0.001, 0.33]],
  shaker: [[0.001, 0], [0.11, 0], [0.14, 0.5], [0.13, 0.56], [0.1, 0.62], [0.07, 0.64], [0.07, 0.74], [0.001, 0.76]],
};
/** One piece of glassware / barware standing on y = 0. kind: rocks | highball | coupe | martini | wine | flute | shaker (steel). */
export function glassware(kind = 'rocks', o = {}) {
  const prof = GLASS_SHAPES[kind] || GLASS_SHAPES.rocks;
  const m = lathe(prof, kind === 'shaker' ? M('chrome') : glassMat(0xf4f8fa, 0.28), { seg: 18, cast: kind === 'shaker' }); if (kind !== 'shaker') m.userData.noAO = true; if (o.s) m.scale.setScalar(o.s); return m;
}
/**
 * Fill a shelf (width w, depth d, clear height hgt) with a seeded, natural-looking row arrangement. Local origin = centre of the shelf top surface at the front... 
 * returns a group positioned so y = 0 is the shelf surface, x spans [-w/2, w/2], items sit toward the back (z from -d/2 .. d/2, +Z = front).
 * mode: 'bottles' | 'glasses' | 'mixed'
 */
export function barShelf(w, d, hgt, seed = 1, mode = 'mixed') {
  const R = rng(seed), g = new THREE.Group(), kinds = ['spirit', 'wine', 'square', 'tall', 'stubby', 'spirit', 'decanter'], gk = ['rocks', 'highball', 'coupe', 'martini', 'wine', 'flute'];
  let x = -w / 2 + 0.16;
  while (x < w / 2 - 0.16) {
    const isBottle = mode === 'bottles' || (mode === 'mixed' && R() < 0.6);
    if (isBottle) { let k = R.pick(kinds), tries = 0; while (BOTTLE_SHAPES[k][BOTTLE_SHAPES[k].length - 1][1] > hgt - 0.08 && tries++ < 6) k = R.pick(['stubby', 'square', 'spirit', 'decanter']);
      const sc = Math.min(1, (hgt - 0.06) / BOTTLE_SHAPES[k][BOTTLE_SHAPES[k].length - 1][1]);
      const b = bottle(k, R.pick(LIQUOR), { s: sc, labelColor: R.pick([0xe9e2cf, 0x1a1a1a, 0x7a1420, 0xd9c79a, 0x23402a, 0xf4f1e8, 0x2a3550]), capColor: R.pick([0x1a1a1a, 0xb08a3c, 0x7a1420, 0xc9c9c9]) });
      b.position.set(x + 0.02, 0, -d / 2 + 0.2 + R() * Math.max(0, d - 0.42)); b.rotation.y = R() * 6.28; g.add(b); x += 0.33 + R() * 0.06; }
    else { const k = R.pick(gk), n = R() < 0.5 ? 2 : 1; for (let i = 0; i < n; i++) { if (GLASS_SHAPES[k][GLASS_SHAPES[k].length - 3][1] > hgt - 0.05) break; const gl = glassware(k); gl.position.set(x + 0.03, 0, -d / 2 + 0.2 + i * 0.3 + R() * 0.04); g.add(gl); } x += 0.34 + R() * 0.05; }
  }
  return g;
}
/** A run of books standing on y = 0, spines facing +Z, starting at x = 0 and running +X for about `len`. */
export function books(len, hgt = 0.8, d = 0.55, seed = 1) {
  const R = rng(seed), g = new THREE.Group(), cols = [0x7a2e2a, 0x2e4a6b, 0xc2a878, 0x3d5a3d, 0x1d1d1f, 0xb5683a, 0xe2dccd, 0x8a8f96, 0x4a3a5a, 0xd9d2c0, 0x26303a]; let x = 0;
  while (x < len - 0.06) { const t = 0.06 + R() * 0.09, h = hgt * (0.72 + R() * 0.28), dd = d * (0.8 + R() * 0.2), lean = R() < 0.06 ? 0.12 : 0;
    const b = box(t, h, dd, M.paint(R.pick(cols), { rough: 0.7 }), { at: [x + t / 2, h / 2, -(d - dd) / 2], r: 0.006 }); b.rotation.z = -lean; g.add(b); x += t + 0.004 + lean * 0.3; }
  return g;
}

// ---------------------------------------------------------------------------------------------------------------------
// Generic registrations
// ---------------------------------------------------------------------------------------------------------------------
export function build(world) {
  const RUGS = { rug1: ['rugCream', { t: 0.045 }], rug2: ['rugGray', { t: 0.045 }], srug: ['rugRed', { t: 0.04 }], orug: ['rugTan', {}], plmat: [null, { color: 0x3d6f8e }], mats: ['rubber', { t: 0.0625 }], mats2: ['rubber', { t: 0.0625 }], ropemat: [null, { color: 0x2c313a, t: 0.3, soft: true }] };
  register('rug', (f, w, d) => {
    const [name, o] = RUGS[f.id] || ['rugGray', {}];
    if (f.id === 'ropemat') return cushion(w, 0.3, d, M.tint('vinylBlack', 0x2c313a), { r: 0.05, puff: 0.01 });
    if (f.id === 'plmat') return box(w, 0.035, d, M.tint('rubber', 0x6a8ea6, { rough: 0.9 }), { at: [0, 0.0175, 0], r: 0.012, cast: false });
    if (name === 'rubber') return box(w, 0.0625, d, M('rubber'), { at: [0, 0.03125, 0], cast: false });
    return rug(w, d, M(name), o);
  });
  register('soundbar', (f, w, d) => { const g = new THREE.Group(); g.add(box(w, f.h, d, M('plasticBlack'), { at: [0, f.h / 2, 0], r: 0.04 }), box(w - 0.1, f.h - 0.06, 0.01, M.paint(0x202022, { rough: 0.95 }), { at: [0, f.h / 2, d / 2 + 0.002], cast: false })); return g; });
}

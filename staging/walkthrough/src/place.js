// Furniture / equipment / vehicle placement. Every rectangle comes from src/data/house.json (the site 3D model with the v7 garage,
// speakeasy and basement overrides) and is applied with exactly the same transform v1 used, so nothing moves:
//   position = (centre x, z0, centre y),  rotation about Y = -ang.
// A builder is registered per item id or per kind:  register('piano', (f, w, d) => Object3D)
//   f = the data row; w = footprint size along local X, d = along local Z (already swapped for rotated pieces, as in v1); f.h = height.
//   The builder returns a group whose origin is the centre of the footprint at floor level (see kit.js for axes).
import * as THREE from 'three';
import { box } from './kit.js';
import M from './materials.js';

const REG = new Map();
export function register(key, fn) { (Array.isArray(key) ? key : [key]).forEach(k => REG.set(k, fn)); }
export const missing = [];

export function placeAll(D, groups) {
  const placed = {};
  for (const f of D.fu) {
    const fn = REG.get(f.id) || REG.get(f.kind);
    const w = f.x1 - f.x0, d = f.y1 - f.y0, ang = (f.ang || 0) * Math.PI / 180; let ww = w, dd = d;
    if (Math.abs(Math.sin(ang)) > 0.7 && f.kind !== 'massage') { ww = d; dd = w; }
    const sq = f.kind === 'chair' || f.kind === 'massage'; if (sq) { ww = Math.min(w, d); dd = Math.max(w, d); }
    let obj;
    if (fn) obj = fn(f, ww, dd);
    else if (f.kind === 'zone') continue;                                   // planning zones are not objects
    else { missing.push(f.id + ':' + f.kind); obj = box(ww, Math.max(f.h, 0.05), dd, M.paint(0x9a9a9a, { rough: 1 }), { at: [0, Math.max(f.h, 0.05) / 2, 0] }); }
    if (!obj) continue;
    const g = new THREE.Group(); g.name = 'fu:' + f.id; g.add(obj);
    g.position.set((f.x0 + f.x1) / 2, f.z0, (f.y0 + f.y1) / 2); g.rotation.y = -ang;
    g.userData.fu = f; placed[f.id] = g;
    if (obj.userData.dynamic) { g.userData.dynamic = true; obj.userData.dynamic = false; }   // keep the whole placed item separate from static merging
    (groups[f.lv] || groups.main).add(g);
  }
  return placed;
}

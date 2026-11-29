// House + garage shell from the listing-plan trace (walls, openings, heights) and the fixed-item list:
// floors and finishes, walls, headers and sills, windows, doors and casings, baseboards, ceilings, coffers, stairs.
// Everything is positioned exactly where the plan data puts it; nothing here adds or moves a room, door or window
// except the items listed under "PLAN GAPS" below, each of which is documented in the README.
import * as THREE from 'three';
import { box, bx, pb, cyl, extrude, quad, plane, G, at, rot, pipe, beam, mergeStatic, IN, canvasTex, sphere, rod } from './kit.js';
import M from './materials.js';

const CASE = 3.5 * IN, CASE_T = 0.07, BASE_H = 5.25 * IN, BASE_T = 0.055;

// Interior door / opening treatment by opening index (see tools: `node -e` dump in README). Default for kind 'door': closed leaf.
//   leaf:'open'|'closed'|'none'|'pocket', hinge:'a'|'b' (low or high end along the wall), side:+1|-1 (which side of the wall it swings to), deg
export const DOORS = {
  // main level
  3: { arch: 0.9 },                                              // great room <-> dining: drywall arch
  4: { leaf: 'open', hinge: 'b', side: -1, deg: 92 },            // primary bedroom -> bath vestibule
  5: { leaf: 'none' },                                           // pantry (pocket door, open)
  6: { leaf: 'none' },                                           // kitchen <-> mud hall, cased
  7: { leaf: 'none' },                                           // vestibule <-> primary bath, cased
  8: { leaf: 'open', hinge: 'a', side: 1, deg: 90 },             // half bath
  19: { leaf: 'closed', garage: true },                          // garage <-> mud hall (fire door)
  20: { arch: 0.75, noCasing: true, leaf: 'none' },                         // primary bedroom <-> walk-in closet: drywall arch
  22: { leaf: 'closed', side: -1 },                              // primary bedroom second closet
  24: { leaf: 'closed' },                                        // laundry <-> bath pocket door
  25: { leaf: 'closed', glass: true },                           // laundry (French door)
  27: { leaf: 'closed', side: -1 },                              // coat closet
  // lower level
  29: { leaf: 'none' }, 36: { leaf: 'none' },
  30: { leaf: 'open', hinge: 'b', side: 1, deg: 88 },            // Bedroom 3
  31: { leaf: 'open', hinge: 'b', side: -1, deg: 88 },           // utility -> garage-stair landing
  32: { leaf: 'bookcase' },                                      // the hinged bookcase (built in rooms/lower.js)
  33: { leaf: 'closed', side: -1 },                              // bath linen closet
  34: { leaf: 'closed', double: true, side: 1 },                 // Bedroom 2 closet
  39: { leaf: 'closed', double: true, side: 1 },                 // Bedroom 3 closet
};

export function buildStructure(D) {
  const LZ = D.LZ, GZ = D.GZ, HT = D.heights, MH = HT.main_ceiling, LC = LZ + HT.lower_ceiling_finished;
  const out = { main: new THREE.Group(), lower: new THREE.Group(), garage: new THREE.Group(), ceilMain: new THREE.Group(), ceilLower: new THREE.Group(), ceilGarage: new THREE.Group(), dynamic: {} };
  for (const k of Object.keys(out)) if (out[k].isGroup) out[k].name = k;
  const lvG = lv => lv === 'garage' ? out.garage : lv === 'lower' ? out.lower : out.main;
  const floorOf = lv => lv === 'lower' ? LZ : lv === 'garage' ? GZ : 0;
  const wallMat = lv => lv === 'garage' ? M('wallWhite') : M('wall');

  // PLAN GAP: the walk-in closet has a window over the dressing vanity (listing photos, builder sheet, site fixed-item list);
  // the plan trace omits it. Split the back wall there and add the opening.
  { const i = D.walls.findIndex(w => w.lv === 'main' && Math.abs(w.x0 - 25.53) < 0.02 && Math.abs(w.x1 - 40.69) < 0.02 && w.y1 < 1);
    if (i >= 0 && !D.openings.some(o => o.added)) { const w = D.walls[i]; D.walls.splice(i, 1, Object.assign({}, w, { x1: 28.9 }), Object.assign({}, w, { x0: 31.9 }));
      D.openings.push({ lv: 'main', o: 'h', x0: 28.9, y0: w.y0, x1: 31.9, y1: w.y1, kind: 'window', sill: 3.75, head: 7, top: 9, w: 3, ext: true, added: true }); } }

  // ------------------------------------------------------------------------------------------------- floors
  const room = (lv, n) => D.rooms.find(r => r.lv === lv && r.name === n);
  const finish = (grp, r, y, mat, o = {}) => { const m = plane(r[2] - r[0], r[3] - r[1], mat, { at: [(r[0] + r[2]) / 2, y, (r[1] + r[3]) / 2], cast: false, grain: o.grain }); grp.add(m); return m; };
  const rectMinus = (R, holes) => { let rs = [R]; for (const [hx0, hy0, hx1, hy1] of holes) { const o = []; for (const [a, b, c, d] of rs) { if (hx1 <= a || hx0 >= c || hy1 <= b || hy0 >= d) { o.push([a, b, c, d]); continue; }
    if (hy0 > b) o.push([a, b, c, hy0]); if (hy1 < d) o.push([a, hy1, c, d]); const yb = Math.max(b, hy0), yt = Math.min(d, hy1); if (hx0 > a) o.push([a, yb, hx0, yt]); if (hx1 < c) o.push([hx1, yb, c, yt]); } rs = o; } return rs; };
  const STAIR = [32.5, 18.68, 42.41, 22.55];          // main-floor stair opening (between the two stair walls, up to the bath wall)
  const GSTAIR = [-4.23, 1.45, -0.03, 13.1];          // garage-slab opening over the garage stair
  // main level: plank floor everywhere, carpet in the primary bedroom + closet, tile in the baths and laundry
  const R = n => { const r = room('main', n); return [r.x0, r.y0, r.x1, r.y1]; };
  const mainCarpet = [[36.54, 0.5, 53.49, 18.31], [26.02, 0.5, 36.17, 14.2], [36.17, 4.29, 36.54, 9.75], [50.19, 11.71, 53.49, 18.31]];
  const mainTile = [[42.77, 18.68, 53.49, 33.27], [35.07, 22.92, 42.41, 33.27], [7.92, 27.69, 13.02, 33.32]];
  for (const r of rectMinus([0.2, 0.2, 53.8, 33.8], [STAIR, ...mainCarpet, ...mainTile])) finish(out.main, r, 0, M('floorWood'), { grain: 'x' });
  for (const r of mainCarpet) finish(out.main, r, 0.012, M('carpet'));
  for (const r of mainTile) finish(out.main, r, 0.004, M('tileFloor'));
  for (const r of rectMinus([0, 0, 54, 34], [STAIR])) out.main.add(pb(r[0], r[1], r[2], r[3], -0.95, -0.02, M('wall'), { receive: false }));   // floor structure (its edges line the stairwell)
  // lower level
  const lowCarpet = [[10.39, 0.89, 31.26, 18.83], [31.26, 14.75, 53.35, 22.94], [39.62, 0.89, 53.35, 14.38], [35.46, 23.31, 53.35, 33.66], [24.57, 18.83, 32.48, 22.94], [36.93, 12.3, 39.25, 14.75], [32.85, 23.31, 35.09, 33.66], [36.93, 0.89, 39.25, 7.94]];
  const lowTile = [[31.63, 0.89, 36.56, 14.75], [36.93, 8.31, 39.25, 11.94]];
  const speak = [0.89, 0.89, 10.06, 14.38];
  for (const r of rectMinus([0.4, 0.4, 53.8, 34.1], [...lowCarpet, ...lowTile, speak])) finish(out.lower, r, LZ, M('rubber'));
  for (const r of lowCarpet) finish(out.lower, r, LZ + 0.012, M('carpet'));
  for (const r of lowTile) finish(out.lower, r, LZ + 0.004, M('tileFloor'));
  finish(out.lower, speak, LZ + 0.006, M('floorWoodDark'), { grain: 'z' });
  out.lower.add(pb(0, 0, 54, 34.3, LZ - 0.5, LZ - 0.02, M('concreteRaw'), { cast: false }));
  // garage slab (opening over the stair) + stair-landing floor
  const gi = D.garage_inner, go = D.garage_outer;
  for (const r of rectMinus([go[0], go[1], go[2], go[3]], [GSTAIR])) out.garage.add(pb(r[0], r[1], r[2], r[3], GZ - 0.6, GZ, M('concrete'), { cast: false }));

  // ------------------------------------------------------------------------------------------------- walls
  // Trace clean-up (no wall moves more than about half an inch): the traced rectangles overlap with tiny offsets, which would
  // show as hairline steps on wall faces. Snap near-equal edges together, and rebuild the kitchen/dining/great-room pier as one box.
  { const snap = (lv, keys) => { const vals = []; D.walls.forEach(w => { if (w.lv === lv && !w.diag) keys.forEach(k => vals.push(w[k])); }); vals.sort((a, b) => a - b);
      const map = new Map(); let grp = [vals[0]]; const flush = () => { const m = grp.reduce((a, b) => a + b, 0) / grp.length; grp.forEach(v => map.set(v, m)); };
      for (let i = 1; i < vals.length; i++) { if (vals[i] - grp[0] <= 0.075) grp.push(vals[i]); else { flush(); grp = [vals[i]]; } } flush();
      D.walls.forEach(w => { if (w.lv === lv && !w.diag) keys.forEach(k => { w[k] = map.get(w[k]); }); }); };
    for (const lv of ['main', 'lower', 'garage']) { snap(lv, ['x0', 'x1']); snap(lv, ['y0', 'y1']); }
    const pier = D.walls.filter(w => w.lv === 'main' && !w.diag && w.x0 >= 13.5 && w.x1 <= 15.95 && w.y0 >= 12.8 && w.y1 <= 15.1);
    if (pier.length > 1) { const u = Object.assign({}, pier[0], { x0: Math.min(...pier.map(w => w.x0)), y0: Math.min(...pier.map(w => w.y0)), x1: Math.max(...pier.map(w => w.x1)), y1: Math.max(...pier.map(w => w.y1)) });
      D.walls = D.walls.filter(w => !pier.includes(w)); D.walls.push(u); } }
  const walls = D.walls.filter(w => !w.diag);
  const add = (lv, m) => { lvG(lv).add(m); return m; };
  for (const w of walls) {
    let z1 = w.z1; const mat = wallMat(w.lv);
    if (w.lv === 'lower' && Math.abs(w.x0 - 39.49) < 0.05 && Math.abs(w.y0 - 18.7) < 0.05) {       // wall under the stair run: stops at the stair soffit
      add('lower', pb(w.x0, 18.7, w.x1, 22.6, w.z0, -6.75, mat)); add('lower', pb(w.x0, 22.6, w.x1, w.y1, w.z0, z1, mat)); continue; }
    add(w.lv, pb(w.x0, w.y0, w.x1, w.y1, w.z0, z1, mat));
  }
  for (const w of D.walls.filter(w => w.diag)) { const [xa, ya, xb, yb] = w.diag, L = Math.hypot(xb - xa, yb - ya), a = Math.atan2(yb - ya, xb - xa);
    const m = box(L, w.z1 - w.z0, 0.34, M('wall'), { at: [(xa + xb) / 2, (w.z0 + w.z1) / 2, (ya + yb) / 2] }); m.rotation.y = -a; out.lower.add(m); }
  // PLAN GAPS (not in the trace; needed to close spaces the camera can see into)
  out.lower.add(pb(32.48, 19.07, 32.85, 22.54, LZ, -1.05, M('wall')));                              // under-stair closet end wall
  out.lower.add(pb(32.85, 22.55, 39.49, 22.94, LZ, -1.05, M('wall')));                              // stair north wall on the lower level
  out.main.add(pb(13.75, 4.33, 15.01, 12.85, 7.0, 9.0, M('wall')));                                 // kitchen <-> dining bulkhead (arched, see archFill)
  // garage stair shaft below the slab (from the fixed-item list)
  out.lower.add(pb(-4.76, 1.2, -4.23, 18.2, LZ, GZ - 0.6, M('concreteRaw'))); out.lower.add(pb(-4.76, 17.85, 0.36, 18.38, LZ, GZ - 0.6, M('concreteRaw')));
  out.lower.add(pb(-4.76, 0.9, 0.36, 1.45, LZ, GZ - 0.6, M('concreteRaw'))); out.lower.add(pb(-4.23, 1.45, 0.36, 18.0, LZ - 0.4, LZ, M('concreteRaw'), { cast: false }));
  out.lower.add(pb(-4.23, 13.1, 0.36, 17.9, GZ - 0.7, GZ - 0.6, M('ceiling'), { cast: false }));

  // ------------------------------------------------------------------------------------------------- openings
  const isHouseExt = o => o.ext && o.lv !== 'garage';
  D.openings.forEach((o, i) => {
    const h = o.o === 'h', fl = floorOf(o.lv), a = h ? o.x0 : o.y0, b = h ? o.x1 : o.y1, t0 = h ? o.y0 : o.x0, t1 = h ? o.y1 : o.x1, mid = (t0 + t1) / 2, th = t1 - t0, grp = lvG(o.lv), cfg = DOORS[i] || {};
    // u = along the wall, t = across it. place(): box in opening-local coords
    const P = (u0, u1, y0, y1, d0, d1, mat, opt) => { const m = h ? bx(u0, u1, y0, y1, d0, d1, mat, opt) : bx(d0, d1, y0, y1, u0, u1, mat, opt); grp.add(m); return m; };
    const wm = wallMat(o.lv);
    if (o.head < o.top - 0.02 && !cfg.arch) P(a, b, o.head, o.top, t0, t1, wm);
    if (cfg.arch) grp.add(archFill(a, b, fl, o.head + 0.35, o.top, cfg.arch, th, wm, h, mid));
    if (o.kind === 'window') {
      if (o.sill > fl + 0.05) P(a, b, fl, o.sill, t0, t1, wm);
      windowUnit(grp, o, h, a, b, mid, th, o.lv === 'garage');
    } else if (o.kind === 'overhead') {
      out.dynamic['overhead' + i] = overheadDoor(grp, o, a, b, mid, GZ);
    } else if (o.kind === 'extdoor') {
      if (o.w > 6) frenchDoors(grp, o, a, b, mid, th, out);
      else if (o.lv === 'main') frontDoor(grp, o, a, b, mid, th, out);
      else manDoor(grp, o, h, a, b, mid, th, fl);
    } else {                                                             // interior door or cased opening
      const lower = o.lv === 'lower', unfinished = false;
      if (!cfg.arch && o.lv !== 'garage') casing(grp, h, a, b, fl, o.head, mid, th);
      else if (o.lv === 'garage') casing(grp, h, a, b, fl, o.head, mid, th, true);
      const leaf = cfg.leaf ?? (o.kind === 'door' ? 'closed' : 'none');
      if (leaf === 'open' || leaf === 'closed') {
        if (cfg.double) { const m = (a + b) / 2; doorLeaf(grp, h, a, m, fl, o.head, mid, th, { hinge: 'a', side: cfg.side || 1, deg: 0 }); doorLeaf(grp, h, m, b, fl, o.head, mid, th, { hinge: 'b', side: cfg.side || 1, deg: 0 }); }
        else doorLeaf(grp, h, a, b, fl, o.head, mid, th, { hinge: cfg.hinge || 'a', side: cfg.side || 1, deg: leaf === 'open' ? (cfg.deg || 90) : 0, glass: cfg.glass });
      }
    }
  });
  // lower hall: the wide traced opening holds the bath door, a hall niche and the Bedroom 2 door (listing photos); infill + two open leaves
  { const y0 = 14.38, y1 = 14.75, mid = (y0 + y1) / 2, th = y1 - y0, hd = LZ + 6.8, g = out.lower, wm = M('wall');
    for (const [u0, u1] of [[33.62, 33.75], [36.45, 36.56], [39.62, 39.85], [42.55, 42.8]]) g.add(pb(u0, y0, u1, y1, LZ, -2.84, wm));
    for (const [u0, u1] of [[33.75, 36.45], [39.85, 42.55]]) { g.add(pb(u0, y0, u1, y1, hd, -2.84, wm)); casing(g, true, u0, u1, LZ, hd, mid, th); }
    doorLeaf(g, true, 33.75, 36.45, LZ, hd, mid, th, { hinge: 'b', side: -1, deg: 88 });
    doorLeaf(g, true, 39.85, 42.55, LZ, hd, mid, th, { hinge: 'a', side: -1, deg: 88 });
    g.add(pb(36.56, 14.2, 39.62, 14.38, LZ, -2.84 + 1.0, wm)); }       // niche back (hall side closed off from the closets)
  // angled utility door (between the two diagonal walls)
  { const xa = 25.65, ya = 19.95, xb = 27.3, yb = 21.55, L = Math.hypot(xb - xa, yb - ya), a = Math.atan2(yb - ya, xb - xa), g = new THREE.Group(); g.position.set(xa, LZ, ya); g.rotation.y = -a;
    const leaf = panelDoor(L - 0.1, 6.7, false); leaf.position.set(0.05, 0, 0); const piv = new THREE.Group(); piv.add(leaf); piv.rotation.y = -Math.PI * 0.52; piv.position.set(0.03, 0, 0); g.add(piv);
    g.add(box(CASE, 6.8 + CASE, 0.42, M('trim'), { at: [-CASE / 2, 3.4 + CASE / 2, 0] }), box(CASE, 6.8 + CASE, 0.42, M('trim'), { at: [L + CASE / 2, 3.4 + CASE / 2, 0] }), box(L + 2 * CASE, CASE, 0.42, M('trim'), { at: [L / 2, 6.8 + CASE / 2, 0] }));
    out.lower.add(g); }

  // ------------------------------------------------------------------------------------------------- baseboards
  const UTIL = (x, y) => (y > 19.07 && x < 32.48 && !(x > 24.5 && y < 22.9)) || (x < 10.06 && y > 14.75) || (x < 0.36);   // unfinished utility: no trim
  for (const w of walls) {
    if (w.lv === 'garage' || w.k === 'header') continue; const fl = floorOf(w.lv), horiz = (w.x1 - w.x0) >= (w.y1 - w.y0), g = lvG(w.lv);
    if (w.z0 > fl + 0.1) continue;
    const faces = horiz ? [[w.y0, -1], [w.y1, 1]] : [[w.x0, -1], [w.x1, 1]];
    for (const [c, s] of faces) {
      const lim = horiz ? [0.3, 33.6] : [0.3, 53.6]; if (c < lim[0] || c > lim[1]) continue;                            // exterior face
      const u0 = horiz ? w.x0 : w.y0, u1 = horiz ? w.x1 : w.y1, mx = horiz ? (u0 + u1) / 2 : c + s * 0.2, my = horiz ? c + s * 0.2 : (u0 + u1) / 2;
      if (w.lv === 'lower' && UTIL(mx, my)) continue;
      const m = horiz ? pb(u0 - BASE_T, c + (s > 0 ? 0 : -BASE_T), u1 + BASE_T, c + (s > 0 ? BASE_T : 0), fl, fl + BASE_H, M('trim'), { cast: false })
        : pb(c + (s > 0 ? 0 : -BASE_T), u0 - BASE_T, c + (s > 0 ? BASE_T : 0), u1 + BASE_T, fl, fl + BASE_H, M('trim'), { cast: false });
      g.add(m);
    }
  }

  // ------------------------------------------------------------------------------------------------- ceilings
  const cm = M('ceiling');
  const cb = D.fixed.filter(b => b.t === 'coffer'), cx = cb.filter(b => (b.y1 - b.y0) > (b.x1 - b.x0)), cy = cb.filter(b => (b.x1 - b.x0) >= (b.y1 - b.y0));
  const COF = [Math.min(...cx.map(b => b.x0)), Math.min(...cy.map(b => b.y0)), Math.max(...cx.map(b => b.x1)), Math.max(...cy.map(b => b.y1))];   // coffer field (great room)
  const DTRAY = [16.9, 2.0, 24.0, 12.2];                                // dining: stepped ceiling (builder sheet, listing photos)
  for (const r of rectMinus([0.2, 0.2, 53.8, 33.8], [COF, DTRAY])) out.ceilMain.add(pb(r[0], r[1], r[2], r[3], MH, MH + 0.07, cm, { cast: false }));
  out.ceilMain.add(pb(0, 0, 54, 34, MH + 1.25, MH + 1.3, cm, { receive: false }));                                       // lid: keeps the sun out when the roof is hidden
  coffers(out.ceilMain, cb, MH);
  recess(out.ceilMain, DTRAY, MH, 0.75, cm);
  // lower: drywall ceiling over the finished rooms; open joists over the unfinished utility
  const utilRects = [[0.89, 19.07, 32.48, 33.66], [0.89, 14.75, 10.06, 19.07]];
  const FTRAY = [12.4, 3.2, 28.6, 16.2];                                 // family room tray ceiling (listing photos)
  for (const r of rectMinus([0.4, 0.4, 53.8, 34.1], [...utilRects, [32.5, 18.9, 45.2, 22.6], FTRAY])) out.ceilLower.add(pb(r[0], r[1], r[2], r[3], LC, LC + 0.08, cm, { cast: false }));
  recess(out.ceilLower, FTRAY, LC, 0.6, cm);
  for (const r of utilRects) { out.ceilLower.add(pb(r[0], r[1], r[2], r[3], -1.02, -0.96, M('plywood'), { cast: false }));
    for (let x = r[0] + 0.3; x < r[2]; x += 16 * IN) out.ceilLower.add(pb(x, r[1], x + 1.75 * IN, r[3], -1.02 - 9.25 * IN, -1.02, M('framing'), { cast: false, grain: 'z' })); }
  out.ceilLower.add(pb(STAIR[2], 18.9, 45.2, 22.6, LC + 0.7, LC + 0.78, cm, { cast: false }));     // only past the main-floor stair opening: the flight itself is open to the main level
  // garage: 10 ft walls, 4/12 scissor vault to a 13 ft flat centre
  { const x0 = gi[0], x1 = gi[2], y0 = gi[1], y1 = gi[3], run = (HT.garage_flat - HT.garage_wall) / HT.garage_vault_pitch, sl = Math.atan(HT.garage_vault_pitch), Ls = run / Math.cos(sl), cy = (y0 + y1) / 2, wm = M('wallWhite');
    out.ceilGarage.add(pb(x0 + run, y0, x1 - run, y1, GZ + HT.garage_flat, GZ + HT.garage_flat + 0.1, wm));
    for (const [cx, sg] of [[x0 + run / 2, 1], [x1 - run / 2, -1]]) { const m = box(Ls, 0.1, y1 - y0, wm, { at: [cx, GZ + (HT.garage_wall + HT.garage_flat) / 2 + 0.05, cy] }); m.rotation.z = sg * sl; out.ceilGarage.add(m); }
    out.ceilGarage.add(pb(x1 - 0.06, y0, 0.02, y1, GZ + HT.garage_wall - 0.02, GZ + HT.garage_wall + 0.12, wm, { cast: false }));   // plate strip: the house-side wall face stands 0.47 ft east of the traced garage interior
    for (const yy of [y0 - 0.26, y1 + 0.26]) { const pts = [[x0, 0], [x0, 0], [x0 + run, HT.garage_flat - HT.garage_wall], [x1 - run, HT.garage_flat - HT.garage_wall], [x1, 0]];   // gable-end infill above the 10 ft plate
      const m = extrude([[x0 - 0.5, 0], [x1 + 0.5, 0], [x1 + 0.5, 0.01], [x1 - run, 3.2], [x0 + run, 3.2], [x0 - 0.5, 0.01]], 0.5, wm, { at: [0, GZ + HT.garage_wall - 0.02, yy - 0.25] }); out.ceilGarage.add(m); }
    // LED shop lights on the flat (rows) -- real fixtures in the listing photos
    for (const lx of [-27, -20, -13]) for (const ly of [2, 14, 26, 38]) { out.ceilGarage.add(box(0.45, 0.12, 4, M('plasticWhite'), { at: [lx, GZ + HT.garage_flat - 0.06, ly], cast: false })); out.ceilGarage.add(box(0.36, 0.02, 3.8, M('lightCool'), { at: [lx, GZ + HT.garage_flat - 0.13, ly], cast: false })); }
    for (const lx of [-36, -4.5]) for (const ly of [20, 34]) { out.ceilGarage.add(box(0.36, 0.03, 3.8, M('lightCool'), { at: [lx, GZ + HT.garage_wall + (lx < -20 ? 1.05 : 1.2), ly], rot: [0, 0, lx < -20 ? sl : -sl], cast: false })); }
  }
  recessedCans(out, D, MH, LC);

  // ------------------------------------------------------------------------------------------------- stairs
  mainStair(out, D, LZ);
  garageStair(out, D, LZ, GZ);
  return out;
}

// ======================================================================================================================
// parts
// ======================================================================================================================
function orient(g, h, u, y, t) { if (h) g.position.set(u, y, t); else { g.position.set(t, y, u); g.rotation.y = -Math.PI / 2; } return g; }

/** Wall fill above an arched opening: opening a..b wide, spring line at `spring`, crown rise `rise`, wall to `top`. */
function archFill(a, b, fl, crown, top, rise, th, mat, h, mid) {
  const w = b - a, spring = crown - rise, n = 24, pts = [[-w / 2 - 0.001, top - fl], [-w / 2 - 0.001, spring - fl]];
  for (let i = 0; i <= n; i++) { const t = -1 + 2 * i / n; pts.push([t * w / 2, spring - fl + rise * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(t), 2.6)))]); }
  pts.push([w / 2 + 0.001, spring - fl], [w / 2 + 0.001, top - fl]);
  const m = extrude(pts, th, mat); const g = new THREE.Group(); m.position.z = -th / 2; g.add(m);
  return orient(g, h, (a + b) / 2, fl, mid);
}

/** White casing on both faces + jamb liner. */
function casing(grp, h, a, b, fl, head, mid, th, plain) {
  const g = new THREE.Group(), tm = M('trim'), d = th / 2 + CASE_T, w = b - a;
  for (const s of [-1, 1]) {
    g.add(box(CASE, head - fl + CASE, CASE_T, tm, { at: [-w / 2 - CASE / 2 + 0.02, (head - fl + CASE) / 2, s * (d - CASE_T / 2)], r: 0.008, cast: false }));
    g.add(box(CASE, head - fl + CASE, CASE_T, tm, { at: [w / 2 + CASE / 2 - 0.02, (head - fl + CASE) / 2, s * (d - CASE_T / 2)], r: 0.008, cast: false }));
    g.add(box(w + 2 * CASE - 0.04, CASE, CASE_T, tm, { at: [0, head - fl + CASE / 2, s * (d - CASE_T / 2)], r: 0.008, cast: false }));
    if (!plain) g.add(box(w + 2 * CASE + 0.1, 0.07, CASE_T + 0.03, tm, { at: [0, head - fl + CASE + 0.035, s * (d - CASE_T / 2)], cast: false }));   // head cap
  }
  g.add(box(0.06, head - fl, th + 0.02, tm, { at: [-w / 2 + 0.03, (head - fl) / 2, 0], cast: false }), box(0.06, head - fl, th + 0.02, tm, { at: [w / 2 - 0.03, (head - fl) / 2, 0], cast: false }), box(w, 0.06, th + 0.02, tm, { at: [0, head - fl - 0.03, 0], cast: false }));
  grp.add(orient(g, h, (a + b) / 2, fl, mid));
}

/** Two-panel shaker door slab, origin at the hinge edge bottom, slab extends +X, thickness along Z. */
export function panelDoor(w, hgt, glass, mat) {
  const g = new THREE.Group(), tm = mat || M('trim'), T = 1.6 * IN, st = 0.42, rail = 0.5;
  if (glass) { // French door: glass with a grid
    g.add(box(st, hgt, T, tm, { at: [st / 2, hgt / 2, 0] }), box(st, hgt, T, tm, { at: [w - st / 2, hgt / 2, 0] }), box(w - 2 * st, rail, T, tm, { at: [w / 2, hgt - rail / 2, 0] }), box(w - 2 * st, 0.8, T, tm, { at: [w / 2, 0.4, 0] }));
    g.add(box(w - 2 * st, hgt - rail - 0.8, 0.02, M('glass'), { at: [w / 2, (hgt - rail + 0.8) / 2, 0], cast: false, noAO: true }));
    for (let i = 1; i < 5; i++) g.add(box(w - 2 * st, 0.06, T * 0.7, tm, { at: [w / 2, 0.8 + (hgt - rail - 0.8) * i / 5, 0], cast: false }));
    g.add(box(0.06, hgt - rail - 0.8, T * 0.7, tm, { at: [w / 2, (hgt - rail + 0.8) / 2, 0], cast: false }));
  } else {
    g.add(box(w, hgt, T * 0.55, tm, { at: [w / 2, hgt / 2, 0] }));
    g.add(box(st, hgt, T, tm, { at: [st / 2, hgt / 2, 0], r: 0.006 }), box(st, hgt, T, tm, { at: [w - st / 2, hgt / 2, 0], r: 0.006 }));
    for (const [y, hh] of [[hgt - rail / 2, rail], [0.4, 0.8], [hgt * 0.56, 0.42]]) g.add(box(w - 2 * st, hh, T, tm, { at: [w / 2, y, 0], r: 0.006 }));
  }
  for (const s of [-1, 1]) { // lever handle, matte black
    const hx = w - 0.23, hy = 3.0, hz = s * (T / 2);
    g.add(cyl(0.11, 0.02, M('blackMetal'), { axis: 'z', at: [hx, hy, hz + s * 0.0], center: true }), rod([hx, hy, hz], [hx, hy, hz + s * 0.17], 0.03, M('blackMetal')), rod([hx, hy, hz + s * 0.16], [hx - 0.36, hy, hz + s * 0.16], 0.028, M('blackMetal')));
  }
  for (const y of [0.6, hgt / 2, hgt - 0.6]) g.add(cyl(0.022, 0.3, M('blackMetal'), { at: [0, y - 0.15, T / 2 + 0.01], seg: 8 }));
  return g;
}
function doorLeaf(grp, h, a, b, fl, head, mid, th, o) {
  const w = b - a - 0.14, hgt = head - fl - 0.09, piv = new THREE.Group(), g = new THREE.Group(), leaf = panelDoor(w, hgt, o.glass);
  // local frame: X along the wall from a to b, Z across. Hinge at a (leaf extends +X) or b (leaf extends -X, mirrored)
  const s = o.side || 1, ang = (o.deg || 0) * Math.PI / 180;
  if (o.hinge === 'b') { leaf.scale.x = -1; piv.position.set(b - a - 0.07, 0, s * (o.deg ? th / 2 : 0)); piv.rotation.y = s * ang; }
  else { piv.position.set(0.07, 0, s * (o.deg ? th / 2 : 0)); piv.rotation.y = -s * ang; }
  piv.add(leaf); g.add(piv);
  if (h) g.position.set(a, fl + 0.03, mid); else { g.position.set(mid, fl + 0.03, a); g.rotation.y = -Math.PI / 2; }
  if (!h) { /* rotation maps local +X to world +Z, local +Z to world -X: flip the swing side so `side` still means +perpendicular */ piv.rotation.y *= -1; piv.position.z *= -1; }
  grp.add(g); return piv;
}

/** Black-framed window unit with white interior casing, stool and apron; white exterior trim; a folded roman shade at the head. */
function windowUnit(grp, o, h, a, b, mid, th, garage) {
  const g = new THREE.Group(), w = b - a, hh = o.head - o.sill, bm = M('blackMetal'), tm = M('trim'), F = 0.17, fd = 0.28;
  g.add(box(w, hh, 0.02, M('glass'), { at: [0, hh / 2, 0], cast: false, noAO: true }));
  g.add(box(F, hh, fd, bm, { at: [-w / 2 + F / 2, hh / 2, 0] }), box(F, hh, fd, bm, { at: [w / 2 - F / 2, hh / 2, 0] }), box(w, F, fd, bm, { at: [0, F / 2, 0] }), box(w, F, fd, bm, { at: [0, hh - F / 2, 0] }));
  const n = Math.max(1, Math.round(w / 3.3)); for (let i = 1; i < n; i++) g.add(box(0.2, hh, fd, bm, { at: [-w / 2 + w * i / n, hh / 2, 0] }));
  if (!garage && hh > 3) g.add(box(w, 0.12, 0.2, bm, { at: [0, hh * 0.5, 0], cast: false }));          // double-hung meeting rail
  // interior + exterior trim. Which side is "inside": toward the building centre
  const inside = h ? (mid < 17 ? 1 : -1) : (mid < (garage ? -20 : 27) ? 1 : -1), d = th / 2;
  const zi = inside * (d + CASE_T / 2), ze = -inside * (d + 0.05);
  if (!garage) {
    g.add(box(CASE, hh + CASE, CASE_T, tm, { at: [-w / 2 - CASE / 2, hh / 2 + CASE / 2, zi], cast: false }), box(CASE, hh + CASE, CASE_T, tm, { at: [w / 2 + CASE / 2, hh / 2 + CASE / 2, zi], cast: false }), box(w + 2 * CASE, CASE + 0.08, CASE_T, tm, { at: [0, hh + CASE / 2 + 0.04, zi], cast: false }));
    g.add(box(w + 2 * CASE + 0.16, 0.07, CASE_T + 0.05, tm, { at: [0, hh + CASE + 0.11, zi], cast: false }));
    g.add(box(w + 2 * CASE + 0.2, 0.09, d + 0.22, tm, { at: [0, -0.045, inside * (d + 0.22) / 2], r: 0.01, cast: false }), box(w + 2 * CASE, 0.3, CASE_T, tm, { at: [0, -0.24, zi], cast: false }));   // stool + apron
    for (const s of [-1, 1]) g.add(box(0.05, hh, d, tm, { at: [s * (w / 2 - 0.025 + 0.02), hh / 2, inside * d / 2], cast: false })); g.add(box(w, 0.05, d, tm, { at: [0, hh - 0.0, inside * d / 2], cast: false }));
    // roman shade, raised: stacked folds of linen with two dark bands (listing + concept photos)
    const sh = M('fabricBeige'), sy = hh - 0.42; g.add(box(w - 0.1, 0.84, 0.1, sh, { at: [0, sy, inside * (d * 0.55)], r: 0.03, cast: false }));
    for (const s of [-1, 1]) g.add(box(0.12, 0.86, 0.11, M('fabricCharcoal'), { at: [s * (w / 2 - 0.55), sy, inside * (d * 0.55)], cast: false }));
  }
  const et = 0.33; g.add(box(et, hh + et, 0.1, tm, { at: [-w / 2 - et / 2, hh / 2 + et / 2 - 0.05, ze] }), box(et, hh + et, 0.1, tm, { at: [w / 2 + et / 2, hh / 2 + et / 2 - 0.05, ze] }), box(w + 2 * et + 0.1, et + 0.05, 0.12, tm, { at: [0, hh + et / 2, ze] }), box(w + 2 * et + 0.1, 0.16, 0.16, tm, { at: [0, -0.08, ze] }));
  grp.add(orient(g, h, (a + b) / 2, o.sill, mid));
}

/** Sectional overhead door, closed: black outside (as built), white inside, a row of small lites in the second panel from the top. */
function overheadDoor(grp, o, a, b, mid, GZ) {
  const g = new THREE.Group(), w = b - a, hh = o.head - GZ, n = Math.round(hh / 2), ph = hh / n, out = M.paint(0x1b1c1e, { rough: 0.55 }), ins = M.paint(0xe9e9e6, { rough: 0.6 });
  for (let i = 0; i < n; i++) { const y = i * ph + ph / 2;
    g.add(box(w, ph - 0.02, 0.07, out, { at: [0, y, 0.06] }), box(w, ph - 0.02, 0.07, ins, { at: [0, y, -0.02] }));
    for (let k = 0; k < 4; k++) { const pw = w / 4, px = -w / 2 + pw * (k + 0.5); g.add(box(pw - 0.5, ph - 0.5, 0.03, out, { at: [px, y, 0.105], r: 0.01, cast: false }));
      if (i === n - 2) g.add(box(pw - 1.1, ph - 0.95, 0.2, M('glassTint'), { at: [px, y, 0.03], cast: false, noAO: true })); } }
  for (const s of [-1, 1]) g.add(box(0.12, hh + 0.4, 0.2, M('zinc'), { at: [s * (w / 2 + 0.1), hh / 2, -0.2], cast: false }));   // tracks
  g.add(box(w + 0.7, 0.45, 0.1, M('trim'), { at: [0, hh + 0.22, 0.3] }), box(0.4, hh + 0.45, 0.1, M('trim'), { at: [-w / 2 - 0.2, hh / 2 + 0.2, 0.3] }), box(0.4, hh + 0.45, 0.1, M('trim'), { at: [w / 2 + 0.2, hh / 2 + 0.2, 0.3] }));
  g.position.set((a + b) / 2, GZ, mid); grp.add(g); return g;
}

function manDoor(grp, o, h, a, b, mid, th, fl) {
  const g = new THREE.Group(), w = b - a, hh = o.head - fl; g.add(box(w - 0.2, hh - 0.1, 0.15, M('trim'), { at: [0, hh / 2, 0] }));
  g.add(box(w - 1.1, hh * 0.36, 0.17, M('glassTint'), { at: [0, hh * 0.68, 0], cast: false, noAO: true }));
  for (const s of [-1, 1]) g.add(box(0.3, hh + 0.3, th + 0.12, M('trim'), { at: [s * (w / 2 + 0.05), hh / 2 + 0.15, 0] })); g.add(box(w + 0.7, 0.3, th + 0.12, M('trim'), { at: [0, hh + 0.15, 0] }));
  for (const s of [-1, 1]) g.add(sphere(0.09, M('blackMetal'), { at: [w / 2 - 0.4, 3.0, s * 0.14], seg: 12, hseg: 8 }));
  grp.add(orient(g, h, (a + b) / 2, fl, mid));
}

/** Front entry: black door (open, swung in) with a 3-lite top and a sidelight on the great-room side. */
function frontDoor(grp, o, a, b, mid, th, out) {
  const hh = o.head, bm = M.paint(0x151617, { rough: 0.45 }), tm = M('trim'), g = new THREE.Group(), slW = 1.25, dx0 = a + slW + 0.25, dx1 = b - 0.12;
  // frame + sidelight
  g.add(bx(a, a + 0.12, 0, hh, mid - th / 2, mid + th / 2, tm), bx(b - 0.12, b, 0, hh, mid - th / 2, mid + th / 2, tm), bx(a, b, hh - 0.1, hh, mid - th / 2, mid + th / 2, tm), bx(a + slW + 0.1, dx0, 0, hh, mid - th / 2, mid + th / 2, tm));
  g.add(bx(a + 0.12, a + slW + 0.1, 0, hh - 0.1, mid - 0.08, mid + 0.08, bm)); g.children[g.children.length - 1].visible = false;
  g.add(bx(a + 0.12, a + 0.3, 0, hh - 0.1, mid - 0.08, mid + 0.08, bm), bx(a + slW - 0.08, a + slW + 0.1, 0, hh - 0.1, mid - 0.08, mid + 0.08, bm), bx(a + 0.3, a + slW - 0.08, 0, 0.8, mid - 0.08, mid + 0.08, bm), bx(a + 0.3, a + slW - 0.08, hh - 0.3, hh - 0.1, mid - 0.08, mid + 0.08, bm));
  g.add(bx(a + 0.3, a + slW - 0.08, 0.8, hh - 0.3, mid - 0.01, mid + 0.01, M('glass'), { cast: false, noAO: true }));
  // door slab, hinged on the east jamb, swung into the foyer
  const w = dx1 - dx0, slab = new THREE.Group(), T = 0.15;
  slab.add(box(w, hh - 0.14, T * 0.6, bm, { at: [-w / 2, (hh - 0.14) / 2, 0] }));
  for (const [x, ww] of [[-0.25, 0.5], [-w + 0.25, 0.5]]) slab.add(box(ww, hh - 0.14, T, bm, { at: [x, (hh - 0.14) / 2, 0], r: 0.006 }));
  for (const [y, hgt] of [[0.45, 0.9], [hh - 0.45, 0.62], [hh - 2.25, 0.4], [2.6, 0.4]]) slab.add(box(w - 1, hgt, T, bm, { at: [-w / 2, y, 0], r: 0.006 }));
  slab.add(box(w - 1.0, 1.35, 0.03, M('glass'), { at: [-w / 2, hh - 1.4, 0], cast: false, noAO: true }));
  for (const s of [-1, 1]) slab.add(rod([-w + 0.3, 3.0, s * 0.08], [-w + 0.3, 3.0, s * 0.25], 0.035, M('blackMetal')), rod([-w + 0.3, 3.0, s * 0.24], [-w + 0.75, 3.0, s * 0.24], 0.03, M('blackMetal')));
  const piv = new THREE.Group(); piv.position.set(dx1, 0.02, mid - th / 2 + 0.05); piv.add(slab); piv.rotation.y = -Math.PI * 0.51; piv.userData.dynamic = true; g.add(piv);
  out.dynamic.frontDoor = piv;
  casing(grp, true, a, b, 0, hh, mid, th);
  // exterior trim
  g.add(bx(a - 0.4, a, 0, hh + 0.45, mid + th / 2, mid + th / 2 + 0.1, tm), bx(b, b + 0.4, 0, hh + 0.45, mid + th / 2, mid + th / 2 + 0.1, tm), bx(a - 0.5, b + 0.5, hh, hh + 0.5, mid + th / 2, mid + th / 2 + 0.12, tm));
  grp.add(g);
}

/** Dining walk-out: black French doors with fixed sidelights (builder sheet: 6 ft French door between two fixed panels). Centre pair stands open onto the deck. */
function frenchDoors(grp, o, a, b, mid, th, out) {
  const hh = o.head, bm = M.paint(0x151617, { rough: 0.45 }), tm = M('trim'), g = new THREE.Group(), w = b - a, pw = w / 4, T = 0.15;
  const panel = () => { const p = new THREE.Group(), st = 0.36;
    p.add(box(st, hh - 0.12, T, bm, { at: [st / 2, hh / 2, 0] }), box(st, hh - 0.12, T, bm, { at: [pw - st / 2, hh / 2, 0] }), box(pw - 2 * st, 0.42, T, bm, { at: [pw / 2, hh - 0.27, 0] }), box(pw - 2 * st, 0.75, T, bm, { at: [pw / 2, 0.43, 0] }));
    p.add(box(pw - 2 * st, hh - 1.3, 0.03, M('glass'), { at: [pw / 2, hh / 2 + 0.17, 0], cast: false, noAO: true }));
    for (let i = 1; i < 3; i++) p.add(box(pw - 2 * st, 0.07, T * 0.7, bm, { at: [pw / 2, 0.8 + (hh - 1.28) * i / 3, 0], cast: false }));
    return p; };
  for (const i of [0, 3]) { const p = panel(); p.position.set(a + i * pw, 0, mid); g.add(p); }
  const L = new THREE.Group(), Rr = new THREE.Group(); { const p = panel(); L.add(p); L.position.set(a + pw, 0, mid); L.rotation.y = Math.PI * 0.56;        // hinge at the sidelight edge, swung out over the deck
    const q = panel(); q.scale.x = -1; Rr.add(q); Rr.position.set(a + 3 * pw, 0, mid); Rr.rotation.y = -Math.PI * 0.56; }
  for (const d of [L, Rr]) { d.userData.dynamic = true; g.add(d); } out.dynamic.french = [L, Rr];
  g.add(bx(a, b, hh - 0.12, hh, mid - th / 2, mid + th / 2, tm), bx(a - 0.02, a + 0.1, 0, hh, mid - th / 2, mid + th / 2, tm), bx(b - 0.1, b + 0.02, 0, hh, mid - th / 2, mid + th / 2, tm));
  g.add(bx(a - 0.4, a, 0, hh + 0.45, mid - th / 2 - 0.1, mid - th / 2, tm), bx(b, b + 0.4, 0, hh + 0.45, mid - th / 2 - 0.1, mid - th / 2, tm), bx(a - 0.5, b + 0.5, hh, hh + 0.5, mid - th / 2 - 0.12, mid - th / 2, tm));
  casing(grp, true, a, b, 0, hh, mid, th);
  grp.add(g);
}

/** Great-room coffers: drywall beams 12 in deep with a dark recessed panel and a small crown step inside each bay. */
function coffers(grp, beams, MH) {
  if (!beams.length) return; const tm = M('trim');
  const xs = beams.filter(b => (b.y1 - b.y0) > (b.x1 - b.x0)), ys = beams.filter(b => (b.x1 - b.x0) >= (b.y1 - b.y0));
  const X0 = Math.min(...xs.map(b => b.x0)), X1 = Math.max(...xs.map(b => b.x1)), Y0 = Math.min(...ys.map(b => b.y0)), Y1 = Math.max(...ys.map(b => b.y1)), z0 = MH - 1.0;
  // the listing shows a flat ceiling border with a coffer field recessed 12 in ABOVE the main ceiling plane (stepped ceiling):
  // model: beams drop from the raised field to the main ceiling plane, so the bay panels sit 12 in above the border.
  for (const b of beams) grp.add(pb(b.x0, b.y0, b.x1, b.y1, MH - 0.02, MH + 0.92, tm, { cast: false }));
  const bx_ = xs.map(b => [b.x0, b.x1]).sort((p, q) => p[0] - q[0]), by_ = ys.map(b => [b.y0, b.y1]).sort((p, q) => p[0] - q[0]);
  for (let i = 0; i < bx_.length - 1; i++) for (let j = 0; j < by_.length - 1; j++) {
    const x0 = bx_[i][1], x1 = bx_[i + 1][0], y0 = by_[j][1], y1 = by_[j + 1][0];
    grp.add(pb(x0, y0, x1, y1, MH + 0.9, MH + 0.93, M('cofferPanel'), { cast: false }));
    for (const [a0, b0, a1, b1] of [[x0, y0, x1, y0 + 0.22], [x0, y1 - 0.22, x1, y1], [x0, y0, x0 + 0.22, y1], [x1 - 0.22, y0, x1, y1]]) grp.add(pb(a0, b0, a1, b1, MH + 0.66, MH + 0.9, tm, { cast: false }));
  }
}
/** Recessed (stepped / tray) ceiling field: vertical faces around the rect and a panel `rise` above the ceiling plane C. */
function recess(grp, r, C, rise, mat) {
  const [x0, y0, x1, y1] = r, t = 0.06;
  grp.add(pb(x0, y0, x1, y1, C + rise, C + rise + t, mat, { cast: false }));
  grp.add(pb(x0 - t, y0 - t, x1 + t, y0, C, C + rise + t, mat, { cast: false }), pb(x0 - t, y1, x1 + t, y1 + t, C, C + rise + t, mat, { cast: false }), pb(x0 - t, y0, x0, y1, C, C + rise + t, mat, { cast: false }), pb(x1, y0, x1 + t, y1, C, C + rise + t, mat, { cast: false }));
}
function recessedCans(out, D, MH, LC) {
  const can = (grp, x, y, z) => { grp.add(cyl(0.21, 0.02, M('trim'), { at: [x, z - 0.02, y], seg: 20, cast: false }), cyl(0.15, 0.012, M('light'), { at: [x, z - 0.03, y], seg: 20, cast: false })); };
  const grid = (grp, x0, y0, x1, y1, z, nx, ny) => { for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) can(grp, x0 + (x1 - x0) * (i + 0.5) / nx, y0 + (y1 - y0) * (j + 0.5) / ny, z); };
  // main level
  grid(out.ceilMain, 1.5, 2.5, 13, 17.5, MH, 3, 4); grid(out.ceilMain, 16.5, 15.6, 31.5, 18.2, MH, 4, 1); grid(out.ceilMain, 28.6, 19.5, 32, 32.5, MH, 1, 3); grid(out.ceilMain, 33, 23.5, 34.6, 32.5, MH, 1, 2);
  grid(out.ceilMain, 27, 2, 35.5, 13, MH, 2, 2); grid(out.ceilMain, 38, 2, 52, 17, MH, 3, 3); grid(out.ceilMain, 44.5, 24, 51.5, 32.5, MH, 2, 2); grid(out.ceilMain, 1.5, 19.5, 8.5, 22, MH, 2, 1);
  grid(out.ceilMain, 2, 24, 12, 26.6, MH, 3, 1); grid(out.ceilMain, 9, 29, 12.5, 32.5, MH, 1, 1); grid(out.ceilMain, 36, 24, 42, 28.5, MH, 2, 1); grid(out.ceilMain, 16, 2.2, 25, 12.5, MH, 2, 2); grid(out.ceilMain, 36.9, 15.2, 49, 17.8, MH, 3, 1);
  // coffer bays: one can in the centre of each recessed panel
  const xs = [18.65, 22.35, 26.05], ys = [21.2, 25.6, 30.0]; for (const x of xs) for (const y of ys) can(out.ceilMain, x, y, MH + 0.9);
  // lower level
  grid(out.ceilLower, 12, 2.5, 30, 17, LC, 4, 3); grid(out.ceilLower, 1.8, 2, 9.2, 13.4, LC, 2, 2); grid(out.ceilLower, 32, 15.5, 52.5, 18, LC, 5, 1); grid(out.ceilLower, 40.5, 2, 52.5, 13, LC, 2, 2);
  grid(out.ceilLower, 36.5, 24.5, 52.5, 32.5, LC, 3, 2); grid(out.ceilLower, 32.2, 2, 36, 13.5, LC, 1, 3); grid(out.ceilLower, 46, 19.6, 52.5, 22, LC, 2, 1);
  // utility: bare-bulb / LED shop strips between joists
  for (const [x, y] of [[5, 17], [5, 23], [5, 29], [13, 23], [13, 29], [21, 23], [21, 29], [28, 23], [28, 29]]) out.ceilLower.add(box(0.3, 0.06, 3.6, M('lightCool'), { at: [x, -1.9, y], cast: false }));
}

// ---------------------------------------------------------------------------------------------------------------------
function mainStair(out, D, LZ) {
  // 15 risers of 7 7/8 in, 14 treads of 10 in, running east from the foyer (x 32.5) down to the lower hall, between the two stair walls
  const treads = D.fixed.filter(b => b.lv === 'stair'), g = new THREE.Group(), y0 = 18.68, y1 = 22.55, tm = M('trim'), tw = M('floorWood');
  treads.forEach((t, i) => {
    const top = t.z1; g.add(pb(t.x0 - 0.09, y0, t.x1 + 0.02, y1, top - 0.1, top, tw, { r: 0.025, grain: 'z' }));       // stained wood tread with a rounded nosing
    g.add(pb(t.x0 - 0.0, y0, t.x0 + 0.06, y1, top, top + 0.656 + 0.0, tm, { cast: false }));                         // white riser up to the tread above
  });
  const first = treads[0], last = treads[treads.length - 1], run = last.x1 - first.x0, drop = first.z1 - last.z1, ang = Math.atan2(drop, run - 0.83);
  // closed stringers / skirt boards on both walls and the stair soffit below
  for (const yy of [y0 + 0.04, y1 - 0.04]) { const L = Math.hypot(run, drop + 0.66); const m = box(L, 0.9, 0.07, tm, { at: [(first.x0 + last.x1) / 2, (first.z1 + last.z1) / 2 + 0.33, yy], cast: false }); m.rotation.z = -Math.atan2(drop + 0.66, run); g.add(m); }
  { const L = Math.hypot(run, drop + 0.66); const m = box(L, 0.08, y1 - y0, M('ceiling'), { at: [(first.x0 + last.x1) / 2, (first.z1 + last.z1) / 2 - 0.62, (y0 + y1) / 2] }); m.rotation.z = -Math.atan2(drop + 0.66, run); g.add(m); }
  // handrail on the north wall (round, matte black brackets)
  const hr = [[first.x0 + 0.5, first.z1 + 2.95, y1 - 0.22], [last.x1 - 0.2, last.z1 + 3.0, y1 - 0.22]]; g.add(pipe(hr, 0.07, M('darkWood'), { caps: true }));
  for (let i = 0; i < 4; i++) { const t = (i + 0.5) / 4, x = hr[0][0] + (hr[1][0] - hr[0][0]) * t, y = hr[0][1] + (hr[1][1] - hr[0][1]) * t; g.add(rod([x, y - 0.07, y1 - 0.22], [x, y - 0.2, y1 - 0.02], 0.025, M('blackMetal'))); }
  // top-of-stair guard on the foyer side (from the fixed-item list: rail x 32.5-34, y 22.4-22.7)
  out.main.add(pb(32.3, 22.55, 34.0, 22.92, 0, 3.0, M('wall')), pb(32.25, 22.5, 34.05, 22.97, 3.0, 3.09, tm));
  // lower hall: half wall with cap beside the last treads (fixed-item list)
  const hw = D.fixed.find(b => b.t === 'stair half-wall'); if (hw) { out.lower.add(pb(39.86, 18.7, 45.0, 19.07, LZ, LZ + 3.0, M('wall')), pb(39.82, 18.64, 45.06, 19.13, LZ + 3.0, LZ + 3.1, tm)); }
  out.lower.add(pb(39.86, 22.55, 45.2, 22.94, LZ, -1.05, M('wall')));
  out.stair = g; out.main.add(g);
}
function garageStair(out, D, LZ, GZ) {
  const treads = D.fixed.filter(b => b.lv === 'gstair' && b.t === 'garage stair'), g = new THREE.Group(), x0 = -4.23, x1 = -0.03, wood = M('pine');
  treads.forEach(t => { g.add(pb(x0, t.y0 - 0.08, x1, t.y1, t.z1 - 0.12, t.z1, wood, { r: 0.02, grain: 'x' })); g.add(pb(x0, t.y0, x1, t.y0 + 0.06, t.z1, t.z1 + 0.656, M('wallWhite'), { cast: false })); });
  const f = treads[0], l = treads[treads.length - 1];
  g.add(pipe([[x1 - 0.25, f.z1 + 3.6, f.y0 - 0.5], [x1 - 0.25, l.z1 + 3.0, l.y1]], 0.07, M('darkWood')));
  out.garage.add(g); out.gstair = g;
  // top landing guard is the traced stair enclosure; add the wall cap + a short guard at the open end
  out.garage.add(pb(-4.8, 2.21, -4.19, 13.63, GZ + 10 - 0.02, GZ + 10, M('wallWhite'), { cast: false }));
}

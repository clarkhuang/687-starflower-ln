// Interaction: first-person walk (WASD / arrows + drag to look, touch joystick), roof-off dollhouse orbit with a floor switcher,
// room labels, the guided tour player, and the frame-stepping API used by record.js.
import * as THREE from 'three';
import { compileTour, evalTour } from './tour.js';

const EYE = 5.3;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];

export async function initUI(WT) {
  const { world, eng } = WT, { D, S, groups } = world, cam = eng.camera, dom = eng.renderer.domElement, REC = eng.record;
  const LZ = D.LZ, GZ = D.GZ, Q = new URLSearchParams(location.search);
  const state = { mode: 'walk', floor: 'main', x: 33.6, z: 30.2, yaw: 2.35, pitch: -0.06, ground: 0, doll: { tx: 20, ty: 0, tz: 17, dist: 95, az: 0.55, pol: 0.62 }, dirty: true, tour: null, tourT: 0, tourPlaying: false };
  WT.state = state;

  // ------------------------------------------------------------------------------------------------ ground + collision
  const inR = (x, z, r) => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3];
  const STAIR = [32.5, 18.68, 45.0, 22.55], GST = [-4.23, 1.45, 0.36, 13.17], GLAND = [-4.23, 13.17, 0.9, 17.95], HOUSE = [0, 0, 54, 34], GAR = [-39.5, -4.44, 0, 45.6], DECK = [6.3, -12, 37.3, 0], PORCH = [27, 34, 41, 41];
  function groundAt(x, z, prev) {
    if (inR(x, z, STAIR) && (prev < 0.5)) { const u = THREE.MathUtils.clamp((x - 32.5) / 12.5, 0, 1); if (prev > -0.4 && u > 0.15 && x > 42.5) return 0; return -u * (-LZ); }
    if (inR(x, z, GST)) return GZ + (LZ - GZ) * THREE.MathUtils.clamp((z - 1.5) / 11.67, 0, 1);
    if (inR(x, z, GLAND) && prev < -4) return LZ;
    if (inR(x, z, HOUSE)) return prev > -4.5 ? 0 : LZ;
    if (inR(x, z, GAR)) return GZ;
    if (inR(x, z, DECK)) return -0.3; if (inR(x, z, PORCH)) return -0.15;
    return -1.3;
  }
  // blocked rectangles per level: traced walls, window/closed-door openings, tall furniture footprints
  const blocks = { main: [], lower: [], garage: [] };
  for (const w of D.walls) { if (w.diag) continue; (blocks[w.lv] || blocks.main).push([w.x0, w.y0, w.x1, w.y1]); if (w.lv === 'garage') blocks.main.push([w.x0, w.y0, w.x1, w.y1]); }
  const OPEN_DOORS = new Set([3, 4, 5, 6, 7, 8, 20, 29, 36, 30, 31, 32, 28, 14, 1]);
  D.openings.forEach((o, i) => { if (o.kind === 'opening' || OPEN_DOORS.has(i)) { if (i === 1) { const w = (o.x1 - o.x0) / 4; blocks.main.push([o.x0, o.y0, o.x0 + w, o.y1], [o.x1 - w, o.y0, o.x1, o.y1]); } return; }
    (blocks[o.lv] || blocks.main).push([o.x0, o.y0, o.x1, o.y1]); if (o.lv === 'garage') blocks.main.push([o.x0, o.y0, o.x1, o.y1]); });
  for (const f of D.fu) { if (f.h < 1.3 || ['rug', 'zone', 'pendant', 'tv', 'art', 'target', 'ring'].includes(f.kind) || f.z0 > (f.lv === 'lower' ? LZ : f.lv === 'garage' ? GZ : 0) + 1) continue;
    const m = 0.1; blocks[f.lv].push([f.x0 + m, f.y0 + m, f.x1 - m, f.y1 - m]); }
  for (const b of D.fixed) if (['island', 'perimeter cab', 'fridge', 'sink run', 'tub', 'vanity', 'washer/dryer', 'fireplace', 'builtin', 'tub/shower', 'closet'].includes(b.t) && b.z0 <= (b.lv === 'lower' ? LZ : 0) + 0.1) (blocks[b.lv] || blocks.main).push([b.x0, b.y0, b.x1, b.y1]);
  blocks.main.push([27.5, -8.5, 35, -1]);                                        // hot tub
  const levelOf = g => g < -4.5 ? 'lower' : 'main';
  function collide(x, z, level, r = 0.7) {
    const list = level === 'lower' ? blocks.lower : blocks.main.concat(blocks.garage);
    for (let it = 0; it < 3; it++) for (const b of list) { const cx = THREE.MathUtils.clamp(x, b[0], b[2]), cz = THREE.MathUtils.clamp(z, b[1], b[3]), dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
      if (d2 < r * r) { if (d2 > 1e-8) { const d = Math.sqrt(d2); x = cx + dx / d * r; z = cz + dz / d * r; } else { const l = x - b[0], rr = b[2] - x, t = z - b[1], bt = b[3] - z, m = Math.min(l, rr, t, bt); if (m === l) x = b[0] - r; else if (m === rr) x = b[2] + r; else if (m === t) z = b[1] - r; else z = b[3] + r; } } }
    return [x, z];
  }

  // ------------------------------------------------------------------------------------------------ visibility
  const all = { sMain: S.main, sLower: S.lower, sGarage: S.garage, cMain: S.ceilMain, cLower: S.ceilLower, cGarage: S.ceilGarage, main: groups.main, lower: groups.lower, garage: groups.garage, site: groups.site, roof: groups.roof };
  let lastVis = '';
  function applyView(doll, p) {
    const v = {}; for (const k in all) v[k] = true;
    if (doll) { v.roof = v.cMain = v.cGarage = false; if (doll === 'lower') { v.sMain = v.main = v.cLower = false; } else { v.sLower = v.lower = v.cLower = false; } }
    else if (!eng.renderer.shadowMap.needsUpdate && p) {                          // walk: skip the contents of levels the camera cannot see
      const lower = p.y < -3.2, onStair = inR(p.x, p.z, [30.5, 17, 47, 24.2]), inGar = p.x < 0.2 && p.x > -40 && p.z > -5 && p.z < 46.2, gStair = p.x < 1.2 && p.x > -6 && p.z < 19, outside = !inGar && !inR(p.x, p.z, [0, 0, 54, 34]) && p.y > -3;
      v.lower = lower || onStair || (gStair && p.y < -1.5); v.main = (!lower && !inGar) || onStair; v.garage = inGar || (gStair && p.y > -8) || (outside && p.z > 30);
      v.site = !lower || p.x > 38 || outside; v.roof = !lower || outside;   // roof group also holds the deck ceiling / beams and the porch gable seen through doors and windows
    }
    const key = JSON.stringify(v) + doll; if (key === lastVis) return; lastVis = key;
    for (const k in all) if (all[k]) all[k].visible = v[k];
    if ((doll || '') !== (applyView.doll || '')) { applyView.doll = doll || ''; eng.shadowDirty(); }
  }

  // ------------------------------------------------------------------------------------------------ camera modes
  function placeWalk() { cam.position.set(state.x, state.ground + EYE, state.z); cam.rotation.set(state.pitch, state.yaw, 0, 'YXZ'); if (cam.fov !== 62) { cam.fov = 62; cam.updateProjectionMatrix(); } }
  function placeDoll() { const d = state.doll, sp = Math.sin(d.pol), cp = Math.cos(d.pol); cam.position.set(d.tx + d.dist * sp * Math.sin(d.az), d.ty + d.dist * cp, d.tz + d.dist * sp * Math.cos(d.az)); cam.lookAt(d.tx, d.ty, d.tz); if (cam.fov !== 42) { cam.fov = 42; cam.updateProjectionMatrix(); } }
  const START = { outside: [12, 92, -1.3, Math.PI * 0.0 + 0.08], main: [33.6, 30.2, 0, 2.35], lower: [47.5, 20.6, LZ, 1.45], garage: [-20, 41, GZ, 0] };
  const DOLLT = { main: [27, 0, 17, 84], lower: [27, LZ, 17, 84], garage: [-20, GZ, 20, 80], outside: [10, 0, 20, 150] };
  function setFloor(f) { state.floor = f; $$('#floors button').forEach(b => b.classList.toggle('on', b.dataset.floor === f));
    if (state.mode === 'walk') { const s = START[f]; state.x = s[0]; state.z = s[1]; state.ground = s[2]; state.yaw = s[3]; state.pitch = -0.05; }
    else { const t = DOLLT[f]; Object.assign(state.doll, { tx: t[0], ty: t[1], tz: t[2], dist: t[3] }); }
    state.dirty = true; }
  function setMode(m) { if (state.mode === 'tour' && m !== 'tour') stopTour(); state.mode = m; document.body.dataset.mode = m; $$('#modes button').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
    if (m === 'doll') { if (state.floor === 'outside') state.floor = 'main'; setFloor(state.floor); } if (m === 'walk') { state.ground = groundAt(state.x, state.z, state.ground); }
    if (m === 'tour') startTour(); state.dirty = true; }
  WT.setMode = setMode; WT.setFloor = setFloor;

  // ------------------------------------------------------------------------------------------------ input
  const keys = new Set(); let drag = null;
  addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; const k = e.key.toLowerCase();
    if (state.mode === 'tour' && !['t', ' '].includes(k)) { setMode('walk'); return; }
    if (k === 'v') setMode(state.mode === 'doll' ? 'walk' : 'doll'); else if (k === 't') setMode(state.mode === 'tour' ? 'walk' : 'tour'); else if (k === '1') setFloor('main'); else if (k === '2') setFloor('lower'); else if (k === '3') setFloor('garage'); else if (k === '0') setFloor('outside');
    else if (k === 'b') { world.anim.bookcase = world.anim.bookcase > 0.5 ? 0 : 1; eng.shadowDirty(); state.dirty = true; }
    else keys.add(k); if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault(); });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
  const pointers = new Map();
  dom.addEventListener('pointerdown', e => { if (state.mode === 'tour') { setMode('walk'); return; } dom.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button, shift: e.shiftKey }); });
  dom.addEventListener('pointermove', e => { const p = pointers.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (pointers.size === 2 && state.mode === 'doll') { const o = [...pointers.values()], other = o.find(q => q !== p), d0 = Math.hypot(p.x - other.x, p.y - other.y), d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y); state.doll.dist = THREE.MathUtils.clamp(state.doll.dist * d0 / Math.max(d1, 1), 18, 420); pan(dx * 0.5, dy * 0.5); }
    else if (state.mode === 'walk') { state.yaw += dx * 0.0042; state.pitch = THREE.MathUtils.clamp(state.pitch + dy * 0.0042, -1.2, 1.2); }
    else if (p.button === 2 || p.shift) pan(dx, dy); else { state.doll.az -= dx * 0.006; state.doll.pol = THREE.MathUtils.clamp(state.doll.pol - dy * 0.005, 0.05, 1.45); }
    p.x = e.clientX; p.y = e.clientY; state.dirty = true; });
  const up = e => pointers.delete(e.pointerId); dom.addEventListener('pointerup', up); dom.addEventListener('pointercancel', up); dom.addEventListener('contextmenu', e => e.preventDefault());
  function pan(dx, dy) { const d = state.doll, k = d.dist * 0.0016, sa = Math.sin(d.az), ca = Math.cos(d.az); d.tx -= (ca * dx + sa * dy) * k; d.tz -= (-sa * dx + ca * dy) * k; }
  dom.addEventListener('wheel', e => { e.preventDefault(); if (state.mode === 'doll') { state.doll.dist = THREE.MathUtils.clamp(state.doll.dist * Math.exp(e.deltaY * 0.0012), 18, 420); state.dirty = true; } }, { passive: false });
  // touch joystick
  const joy = $('#joy'), knob = $('#joyKnob'); const jv = { x: 0, y: 0, id: null };
  if (joy) { joy.addEventListener('pointerdown', e => { jv.id = e.pointerId; joy.setPointerCapture(e.pointerId); e.stopPropagation(); });
    joy.addEventListener('pointermove', e => { if (e.pointerId !== jv.id) return; const r = joy.getBoundingClientRect(); jv.x = THREE.MathUtils.clamp((e.clientX - r.left - r.width / 2) / (r.width / 2), -1, 1); jv.y = THREE.MathUtils.clamp((e.clientY - r.top - r.height / 2) / (r.height / 2), -1, 1); knob.style.transform = `translate(${jv.x * 35}px,${jv.y * 35}px)`; });
    const end = () => { jv.id = null; jv.x = jv.y = 0; knob.style.transform = ''; }; joy.addEventListener('pointerup', end); joy.addEventListener('pointercancel', end); }

  function stepWalk(dt) {
    let f = 0, s = 0; if (keys.has('w') || keys.has('arrowup')) f += 1; if (keys.has('s') || keys.has('arrowdown')) f -= 1; if (keys.has('d')) s += 1; if (keys.has('a')) s -= 1;
    if (keys.has('arrowleft')) { state.yaw += 1.6 * dt; state.dirty = true; } if (keys.has('arrowright')) { state.yaw -= 1.6 * dt; state.dirty = true; }
    f -= jv.y; s += jv.x; if (!f && !s) return;
    const sp = (keys.has('shift') ? 13 : 6.5) * dt, sy = Math.sin(state.yaw), cy = Math.cos(state.yaw);
    let nx = state.x + (-sy * f + cy * s) * sp, nz = state.z + (-cy * f - sy * s) * sp;
    [nx, nz] = collide(nx, nz, levelOf(state.ground)); const g = groundAt(nx, nz, state.ground);
    if (Math.abs(g - state.ground) > 1.6) return;                                 // no jumping between levels except by the stairs
    state.x = nx; state.z = nz; state.ground += (g - state.ground) * Math.min(1, dt * 14); state.dirty = true;
  }

  // ------------------------------------------------------------------------------------------------ labels + HUD
  const labels = $('#labels'), lbs = [];
  if (labels) for (const r of D.rooms) { const el = document.createElement('div'); el.className = 'lb'; el.innerHTML = `<b>${r.name}</b>${r.size ? `<small>${r.size.replace(/'/g, '′').replace(/"/g, '″').replace(' x ', ' × ')}</small>` : ''}`; labels.appendChild(el);
    lbs.push({ el, lv: r.lv, p: new THREE.Vector3((r.x0 + r.x1) / 2, r.lv === 'lower' ? LZ + 1 : r.lv === 'garage' ? GZ + 1 : 1, (r.y0 + r.y1) / 2) }); }
  const v3 = new THREE.Vector3();
  function updateLabels() { if (!labels) return; const show = state.mode === 'doll' || (state.mode === 'tour' && WT.tourState?.doll);
    const lvl = state.mode === 'doll' ? (state.floor === 'lower' ? 'lower' : 'upper') : (WT.tourState?.doll === 'lower' ? 'lower' : 'upper');
    for (const l of lbs) { const vis = show && ((l.lv === 'lower') === (lvl === 'lower')); if (!vis) { l.el.style.display = 'none'; continue; }
      v3.copy(l.p).project(cam); if (v3.z > 1 || Math.abs(v3.x) > 1.05 || Math.abs(v3.y) > 1.05) { l.el.style.display = 'none'; continue; }
      l.el.style.display = 'block'; l.el.style.transform = `translate(-50%,-50%) translate(${(v3.x * 0.5 + 0.5) * eng.width}px,${(-v3.y * 0.5 + 0.5) * eng.height}px)`; } }
  const here = $('#here'); let hereName = '';
  function updateHere() { if (!here) return; let name = '', size = '';
    if (state.mode === 'walk') { const lv = state.ground < -4.5 ? 'lower' : (state.x < 0 ? 'garage' : 'main'); const r = D.rooms.find(r => r.lv === lv && inR(state.x, state.z, [r.x0, r.y0, r.x1, r.y1])); if (r) { name = r.name; size = r.size || ''; } else if (!inR(state.x, state.z, HOUSE) && lv !== 'garage') name = inR(state.x, state.z, DECK) ? 'Covered deck' : 'Outside'; }
    if (name !== hereName) { hereName = name; here.innerHTML = name ? `<b>${name}</b><span>${size.replace(/'/g, '′').replace(/"/g, '″').replace(' x ', ' × ')}</span>` : ''; here.classList.toggle('on', !!name); } }
  // room list
  const VIEW = { 'Kitchen': [11.8, 15.5, 3.9], 'Dining': [24, 12, 3.7], 'Walk-in closet': [34, 12, 3.9], 'Primary bedroom': [50, 15.5, 3.6], 'Great room': [30.5, 30.5, 3.85], 'Foyer': [33.6, 30.2, 2.35], 'Laundry': [36.5, 26.5, 4.5], 'Primary bath': [48, 24.2, 3.2],
    'Pantry': [4, 21, 1.6], 'Mud / hall': [11.5, 25.2, 1.6], 'Half bath': [9.6, 29, 3.9], 'Speakeasy': [9, 11.2, 0.9], 'Family room': [29, 16, 0.85], 'Bath': [35, 13.4, 0.2], 'Bedroom 2': [41.2, 12.8, 3.9], 'Hall': [47.5, 20.6, 1.45], 'Bedroom 3': [36.8, 32, 4.4], 'Office / utility': [24, 23, 1.4], 'Garage gym': [-20, 41, 0] };
  const list = $('#roomlist'); if (list) for (const r of D.rooms) { const li = document.createElement('li'), b = document.createElement('button'); b.innerHTML = `<b>${r.name}</b><span>${r.lv === 'lower' ? 'Lower level' : r.lv === 'garage' ? 'Garage' : 'Main floor'}${r.size ? ' · ' + r.size.replace(/'/g, '′').replace(/"/g, '″').replace(' x ', ' × ') : ''}</span>`;
    b.onclick = () => { const v = VIEW[r.name] || [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 0]; setMode('walk'); state.x = v[0]; state.z = v[1]; state.yaw = v[2]; state.pitch = -0.05; state.ground = r.lv === 'lower' ? LZ : r.lv === 'garage' ? GZ : 0; state.floor = r.lv === 'lower' ? 'lower' : r.lv === 'garage' ? 'garage' : 'main'; $$('#floors button').forEach(x => x.classList.toggle('on', x.dataset.floor === state.floor)); $('#rooms').classList.remove('open'); state.dirty = true; };
    li.appendChild(b); list.appendChild(li); }
  $$('#modes button').forEach(b => b.onclick = () => setMode(b.dataset.mode)); $$('#floors button').forEach(b => b.onclick = () => setFloor(b.dataset.floor));
  $('#roomsBtn') && ($('#roomsBtn').onclick = () => { $('#rooms').classList.toggle('open'); $('#help').classList.remove('open'); }); $('#helpBtn') && ($('#helpBtn').onclick = () => { $('#help').classList.toggle('open'); $('#rooms').classList.remove('open'); });
  $$('.panel .x').forEach(b => b.onclick = () => b.parentElement.classList.remove('open')); $('#tstop') && ($('#tstop').onclick = () => setMode('walk'));

  // ------------------------------------------------------------------------------------------------ tour
  const tp = await fetch('./' + (Q.get('tour') || 'tour_path.json')).then(r => r.ok ? r.json() : null).catch(() => null);
  if (tp) { try { WT.tour = compileTour(tp); } catch (e) { console.warn('tour_path.json: ' + e.message); } }
  const cap = $('#cap'), prog = $('#tprog'); let capSeg = null, lastAnim = '';
  /** Apply the tour state at time t (seconds): camera, lens, dollhouse view, animations, fade. Pure function of t. */
  function applyTour(t) {
    const C = WT.tour, st = evalTour(C, t); WT.tourState = st; WT.time = t;
    cam.position.set(st.pos[0], st.pos[2], st.pos[1]); if (Math.abs(cam.fov - st.fov) > 1e-4) { cam.fov = st.fov; cam.updateProjectionMatrix(); } cam.up.set(0, 1, 0); cam.lookAt(st.look[0], st.look[2], st.look[1]);
    const ak = JSON.stringify(st.anim); if (ak !== lastAnim) { lastAnim = ak; Object.assign(world.anim, st.anim); eng.shadowDirty(); }
    const outdoors = !st.doll && cam.position.y > -3 && cam.position.x > -41 && !inR(cam.position.x, cam.position.z, [-40.1, -13, 54.2, 46.3]);
    eng.setShadowRegion(st.doll || !outdoors ? 'home' : [cam.position.x, cam.position.z]);
    applyView(st.doll, cam.position); eng.exposureScale = 1 - st.fade;
    return st;
  }
  function startTour() { if (!WT.tour) { setMode('walk'); return; } state.tourT = 0; state.tourPlaying = true; $('#tourbar')?.classList.add('on'); }
  function stopTour() { state.tourPlaying = false; $('#tourbar')?.classList.remove('on'); cap?.classList.remove('on'); capSeg = null; eng.exposureScale = 1; world.anim.bookcase = 0; lastAnim = ''; eng.shadowDirty(); eng.setShadowRegion('home'); WT.tourState = null;
    const p = cam.position; state.x = p.x; state.z = p.z; state.ground = groundAt(p.x, p.z, p.y - EYE); const e = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ'); state.yaw = e.y; state.pitch = e.x; }
  /** Recorder entry point: render the frame for tour time t. Returns the segment id. */
  WT.frame = t => { const st = applyTour(t); for (const f of world.tick) f(t); eng.render(); return st.seg.id; };
  WT.tourInfo = () => WT.tour ? { fps: WT.tour.fps, total: WT.tour.total, frames: WT.tour.frames, segs: WT.tour.segs } : null;

  // ------------------------------------------------------------------------------------------------ main loop
  WT.render = () => { if (state.mode === 'walk') { placeWalk(); applyView(null, cam.position); } else if (state.mode === 'doll') { placeDoll(); applyView(state.floor === 'lower' ? 'lower' : 'main', cam.position); }
    for (const f of world.tick) f(WT.time || 0); eng.render(); updateLabels(); updateHere(); };
  WT.shot = (pos, look, fov) => { lastVis = ''; WT.setCam(pos, look, fov || 62); applyView(WT.dollShot || null, cam.position); for (const f of world.tick) f(0); eng.render(); };
  if (REC) return;
  addEventListener('resize', () => { eng.setSize(innerWidth, innerHeight); state.dirty = true; });
  let last = performance.now();
  const loop = now => { const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (state.mode === 'tour' && state.tourPlaying) { state.tourT += dt; if (state.tourT >= WT.tour.total) { setMode('walk'); } else { const st = applyTour(state.tourT); for (const f of world.tick) f(state.tourT); eng.render(); updateLabels();
        if (prog) prog.style.width = (100 * state.tourT / WT.tour.total).toFixed(2) + '%';
        if (cap && st.seg !== capSeg) { capSeg = st.seg; cap.innerHTML = `<b>${st.seg.title}</b><span>${st.seg.sub}</span>`; cap.classList.add('on'); clearTimeout(cap._t); cap._t = setTimeout(() => cap.classList.remove('on'), 4200); } } }
    else { if (state.mode === 'walk') stepWalk(dt); if (state.dirty || eng.renderer.shadowMap.needsUpdate) { state.dirty = false; WT.render(); } }
    requestAnimationFrame(loop); };
  if (Q.has('tour')) setMode('tour');
  requestAnimationFrame(loop);
}

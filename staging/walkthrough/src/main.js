// 687 Starflower Ln: interior walkthrough v2 (concept / future state). Entry point.
import * as THREE from 'three';
import { Engine } from './engine.js';
import { buildStructure } from './structure.js';
import { placeAll, missing } from './place.js';
import { mergeStatic } from './kit.js';
import M from './materials.js';

const Q = new URLSearchParams(location.search);
const REC = Q.has('rec');
const status = t => { const el = document.getElementById('loadmsg'); if (el) el.textContent = t; };

async function boot() {
  const mobile = matchMedia('(max-width: 820px)').matches || (('ontouchstart' in window) && innerWidth < 1100);
  const eng = new Engine({ container: document.getElementById('view'), record: REC, quality: Q.get('q') || (REC ? 'high' : mobile ? 'low' : 'medium'),
    width: REC ? (+Q.get('w') || 1920) : innerWidth, height: REC ? (+Q.get('h') || 1080) : innerHeight, pixelRatio: +Q.get('pr') || 1 });
  await eng.init(status);
  status('house');
  const D = await (await fetch('./src/data/house.json')).json();
  const S = buildStructure(D);
  const world = { D, eng, S, groups: {}, dynamic: S.dynamic, tick: [], anim: { bookcase: 0 } };
  // content groups per level (furniture, built-ins, equipment, vehicles)
  for (const lv of ['main', 'lower', 'garage', 'site', 'roof']) { const g = new THREE.Group(); g.name = 'content:' + lv; world.groups[lv] = g; }
  // ?mods=living,kitchen limits which content modules load (faster iteration); default: all
  const MODS = ['models/common', 'rooms/living', 'rooms/kitchen', 'rooms/primary', 'rooms/lower', 'rooms/utility', 'rooms/garage', 'models/vehicles', 'models/gym', 'exterior', 'landscape'];
  const want = Q.get('mods') ? Q.get('mods').split(',') : null;
  const mods = await Promise.all(MODS.filter(m => !want || want.some(w => m.endsWith(w))).map(m => import(`./${m}.js`).catch(e => { console.warn('module failed to load: ' + m + ': ' + e.message); return null; })));
  for (const m of mods) if (m && m.build) { try { await m.build(world); } catch (e) { console.error('build failed', e); } }
  world.placed = placeAll(D, world.groups);
  if (missing.length) console.warn('NO BUILDER for: ' + missing.join(', '));
  // assemble (merge static geometry per level to keep draw calls low)
  const merge = !Q.has('nomerge');
  for (const k of ['main', 'lower', 'garage', 'ceilMain', 'ceilLower', 'ceilGarage']) { const g = merge ? mergeStatic(S[k], k, { cell: 28 }) : S[k]; S[k] = g; eng.scene.add(g); }
  for (const k of Object.keys(world.groups)) { const g = merge ? mergeStatic(world.groups[k], 'content:' + k, { cell: k === 'site' || k === 'roof' ? 60 : 16 }) : world.groups[k]; world.groups[k] = g; eng.scene.add(g); }
  for (const m of mods) if (m && m.finalize) m.finalize(world);

  // light probes: one per room, plus manual ones
  const H = { main: 0, lower: D.LZ, garage: D.GZ };
  // probe positions: room centre unless that spot is inside furniture or a fixture (then a clear spot in the same room)
  const PP = { 'main:Great room': [21.6, 25.2], 'main:Walk-in closet': [34.2, 8.5], 'main:Kitchen': [12.2, 6], 'main:Dining': [24.5, 8], 'main:Primary bedroom': [43, 13], 'main:Foyer': [33.4, 28],
    'lower:Family room': [24.5, 14], 'lower:Speakeasy': [8.6, 10.8], 'lower:Bedroom 2': [43, 10.4], 'lower:Bedroom 3': [49.6, 26.5], 'lower:Bath': [34.7, 10.6], 'lower:Hall': [45.5, 16.8], 'lower:Office / utility': [16, 23] };
  for (const r of D.rooms) { if (r.lv === 'garage') continue; const y = H[r.lv], id = r.lv + ':' + r.name, c = PP[id] || [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2];
    eng.addProbe(id, [c[0], y + 4.7, c[1]], [r.x0, y - 1, r.y0, r.x1, y + 9, r.y1]); }
  eng.addProbe('main:hall', [41, 4.6, 16.5], [32.6, -1, 14.6, 49.8, 9, 18.3]);
  eng.addProbe('main:vestibule', [48, 4.6, 20.6], [46.4, -1, 18.7, 53.4, 9, 22.5]);
  eng.addProbe('main:stair', [38, -3, 20.6], [32.6, -9, 18.7, 45, 7.9, 22.5]);
  eng.addProbe('garage:gym', [-14.2, 5, 14.2], [-28, -1.6, -4.4, -0.5, 13, 18.5]);
  eng.addProbe('garage:west', [-33, 5, 9], [-39.5, -1.6, -4.4, -28, 13, 18.5]);
  eng.addProbe('garage:bays', [-26.1, 5, 32], [-39.5, -1.6, 18.5, -16.7, 13, 45.5]);
  eng.addProbe('garage:lift', [-14.8, 5, 30], [-16.7, -1.6, 18.5, -0.5, 13, 45.5]);
  eng.addProbe('garage:stair', [-2.1, -5, 9], [-4.2, -10, 1.5, 0.3, -1.4, 18]);
  eng.addProbe('out:front', [20, 7, 70], [-140, -12, 34.6, 200, 60, 400], { target: 0.9, fade: 6, gain: 1 });
  eng.addProbe('out:back', [20, 7, -45], [-140, -12, -500, 200, 60, -12.5], { target: 0.9, fade: 6, gain: 1 });
  eng.addProbe('out:deck', [21, 4.5, -6], [6.3, -2, -12, 37.3, 8.5, -0.1], { target: 0.75, fade: 4 });
  eng.addProbe('out:south', [-60, 7, 20], [-400, -12, -12, -40.6, 60, 34.6], { fade: 6, gain: 1 });
  eng.addProbe('out:north', [75, 7, 17], [54.6, -12, -12, 400, 60, 34.6], { fade: 6, gain: 1 });
  // while a probe is captured, skip the contents of levels it cannot see (pure speed-up)
  eng.onBeforeProbe = p => { const lv = p.id.split(':')[0], g = world.groups; g.main.visible = lv === 'main' || lv === 'out'; g.lower.visible = lv === 'lower' || p.id === 'main:stair' || p.id === 'garage:stair'; g.garage.visible = lv === 'garage'; };
  status('light probes');
  if (Q.get('probes')) { const re = new RegExp(Q.get('probes')); eng.probes = eng.probes.filter(p => re.test(p.id)); }   // ?probes=regex bakes only matching probes (faster iteration)
  eng.debugProbes = Q.has('debugprobes');
  if (!Q.has('noprobes')) await eng.bakeProbes(status);
  for (const k of Object.keys(world.groups)) world.groups[k].visible = true;

  const cam = eng.camera;
  /** Camera in plan coordinates: pos/look = [plan x, plan y, height above the main-floor datum]. */
  const setCam = (pos, look, fov) => { cam.position.set(pos[0], pos[2], pos[1]); if (fov) { cam.fov = fov; cam.updateProjectionMatrix(); } cam.lookAt(look[0], look[2], look[1]); };
  setCam([30, 30, 5.3], [22, 24, 4], 62);
  const WT = window.WT = { world, eng, setCam, THREE, M,
    render() { for (const f of world.tick) f(WT.time || 0); eng.render(); },
    shot(pos, look, fov) { setCam(pos, look, fov || 62); this.render(); },
    /** Block until the GPU has really finished the frame (texture uploads, mip generation, shader compiles). */
    sync() { const gl = eng.renderer.getContext(); gl.finish(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); },
    capture(type = 'image/jpeg', q = 0.93) { return eng.renderer.domElement.toDataURL(type, q); },
    info() { const i = eng.renderer.info; return { missing, gpu: eng.gpu, calls: i.render.calls, tris: i.render.triangles, geos: i.memory.geometries, tex: i.memory.textures, zone: eng.zone, exposure: eng.exposure, probes: eng.probes.map(p => [p.id, +p.gain.toFixed(2), +(p.mean || 0).toFixed(3)]) }; },
  };
  if (REC) document.body.classList.add('rec');
  const ui = await import('./ui.js').catch(e => { console.warn('ui not loaded:', e.message); return null; });
  if (ui) await ui.initUI(WT);
  WT.render();
  document.getElementById('loading')?.classList.add('done');
  window.WT_READY = true;
  if (!REC && !ui) { const loop = () => { WT.render(); requestAnimationFrame(loop); }; loop(); }
}
boot().catch(e => { console.error(e); status('Could not start: ' + e.message); window.WT_ERROR = String(e && e.stack || e); });

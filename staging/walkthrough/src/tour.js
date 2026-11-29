// Deterministic camera path. Pure functions of time, no three.js dependency, so the same code runs in the browser
// (interactive tour, frame recorder) and in Node (path checks, segments.json).
//
// tour_path.json:
//   { fps, segments: [ { id, title, sub, dur, keys: [ key, ... ] } ], anims: [ { name, seg, keys: [[t, value], ...] } ] }
//   key = { t, pos:[x, y, h], look:[x, y, h], fov?, cut?, fade?, doll?, hold? }
//     t     seconds from the start of the segment (0 .. dur)
//     pos   camera position in PLAN coordinates: x, plan y (0 = back wall, 34 = front wall), h = height above the main-floor datum
//     look  point the camera looks at (same coordinates)
//     cut   true: the camera jumps here (a new shot starts); the picture dips to black across the cut (fade seconds each side, default 0.45)
//   endFade (top level, seconds, default 0): fade to black at the very end. 0 keeps the last frames clean so the aerial finale can cross-fade in.
//     doll  null | 'main' | 'lower' | 'garage' | 'all': roof-off dollhouse view of that level for the shot that starts at this key
// Between keys of one shot the camera follows a C1 cubic Hermite spline (non-uniform Catmull-Rom tangents); it eases to rest at
// both ends of every shot. Segment boundaries inside a shot are only time markers, so walking through a doorway is seamless.

export function compileTour(path) {
  const segs = []; let t0 = 0;
  for (const s of path.segments) { segs.push({ id: s.id, title: s.title || '', sub: s.sub || '', t0, dur: s.dur, t1: t0 + s.dur }); t0 += s.dur; }
  const keys = [];
  path.segments.forEach((s, si) => (s.keys || []).forEach(k => keys.push(Object.assign({}, k, { T: segs[si].t0 + k.t, seg: s.id }))));
  keys.sort((a, b) => a.T - b.T);
  if (!keys.length) throw new Error('tour has no keys');
  keys[0].cut = true;
  const shots = []; let cur = null;
  for (const k of keys) { if (k.cut || !cur) { cur = { keys: [], doll: k.doll || null, fade: k.fade ?? 0.45, T0: k.T }; shots.push(cur); } cur.keys.push(k); }
  shots.forEach((sh, i) => { sh.T1 = i + 1 < shots.length ? shots[i + 1].T0 : t0; sh.fadeOut = i + 1 < shots.length ? shots[i + 1].fade : (path.endFade ?? 0); if (i === 0) sh.fade = Math.min(sh.fade, 0.8);
    // tangents (per component) for pos and look
    const K = sh.keys, n = K.length;
    for (const f of ['pos', 'look']) for (let j = 0; j < n; j++) {
      const m = [0, 0, 0];
      if (j > 0 && j < n - 1 && !K[j].hold) { const dt = K[j + 1].T - K[j - 1].T; for (let c = 0; c < 3; c++) m[c] = (K[j + 1][f][c] - K[j - 1][f][c]) / dt; }
      K[j]['m' + f] = m; }
  });
  const anims = (path.anims || []).map(a => { const s = segs.find(x => x.id === a.seg); return { name: a.name, keys: a.keys.map(([t, v]) => [s.t0 + t, v]) }; });
  return { fps: path.fps || 30, total: t0, segs, shots, anims, frames: Math.round(t0 * (path.fps || 30)) };
}

const hermite = (p0, m0, p1, m1, u, dt) => { const u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * dt * m0 + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * dt * m1; };
const sstep = u => u * u * (3 - 2 * u);

/** State of the tour at absolute time t (seconds). */
export function evalTour(C, t) {
  t = Math.max(0, Math.min(C.total - 1e-6, t));
  let sh = C.shots[0]; for (const s of C.shots) if (t >= s.T0) sh = s;
  const K = sh.keys; let j = 0; while (j < K.length - 2 && t >= K[j + 1].T) j++;
  const a = K[j], b = K[Math.min(j + 1, K.length - 1)], dt = Math.max(b.T - a.T, 1e-6), u = Math.max(0, Math.min(1, (t - a.T) / dt));
  const pos = [0, 0, 0], look = [0, 0, 0];
  if (a === b || t <= a.T) { for (let c = 0; c < 3; c++) { pos[c] = a.pos[c]; look[c] = a.look[c]; } }
  else for (let c = 0; c < 3; c++) { pos[c] = hermite(a.pos[c], a.mpos[c], b.pos[c], b.mpos[c], u, dt); look[c] = hermite(a.look[c], a.mlook[c], b.look[c], b.mlook[c], u, dt); }
  const fov = (a.fov ?? 62) + ((b.fov ?? a.fov ?? 62) - (a.fov ?? 62)) * sstep(u);
  // dip to black across cuts
  let fade = 0; if (t - sh.T0 < sh.fade) fade = Math.max(fade, 1 - (t - sh.T0) / sh.fade); if (sh.T1 - t < sh.fadeOut) fade = Math.max(fade, 1 - (sh.T1 - t) / sh.fadeOut);
  const anim = {}; for (const an of C.anims) { const ks = an.keys; let v = ks[0][1]; for (let i = 0; i < ks.length - 1; i++) { if (t >= ks[i + 1][0]) v = ks[i + 1][1]; else if (t >= ks[i][0]) { v = ks[i][1] + (ks[i + 1][1] - ks[i][1]) * sstep((t - ks[i][0]) / (ks[i + 1][0] - ks[i][0])); break; } } anim[an.name] = v; }
  let seg = C.segs[0]; for (const s of C.segs) if (t >= s.t0) seg = s;
  return { pos, look, fov, fade: sstep(Math.min(1, fade)), doll: sh.doll, anim, seg, shot: C.shots.indexOf(sh) };
}

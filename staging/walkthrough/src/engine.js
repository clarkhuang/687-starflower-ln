// Renderer, lighting and post-processing.
//
// Lighting model (kept cheap enough for software rendering, deterministic frame to frame):
//   * HDRI sky (Poly Haven, CC0) as the visible background, rotated so its sun matches the single directional "sun" light.
//   * The sun casts soft shadows through the real window openings (static shadow map, re-rendered only when something moves).
//   * Baked reflection/irradiance probes: one cube capture per room (two bounces), prefiltered to PBR environment maps at load time.
//     The environment used for a frame is a blend of the probes around the camera, so rooms pick up their own colour bleed,
//     window light and fixture highlights.  The blend is a pure function of the camera position.
//   * GTAO (screen-space ambient occlusion), subtle bloom, ACES filmic tone mapping, MSAA.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { initMaterials } from './materials.js';

export const QUALITY = {
  low: { msaa: 0, ao: false, bloom: false, shadow: 2048, probe: 64, hero: 256, pr: 1, bounces: 1 },
  medium: { msaa: 4, ao: true, aoSamples: 8, aoScale: 0.5, bloom: true, shadow: 4096, probe: 256, hero: 512, pr: 1.5, bounces: 2 },
  high: { msaa: 4, ao: true, aoSamples: 12, aoScale: 0.6, bloom: true, shadow: 4096, probe: 256, hero: 1024, pr: 2, bounces: 2 },
};
const SUN_AZ = { x: -0.52, z: 0.85 };      // direction TOWARD the sun in plan: front-left of the house (the south-east, late morning)

// The per-room probe gain is a fill-light for DIFFUSE lighting only (like bracketed real-estate photography). Mirror-like
// reflections must not be boosted with it, or black lacquer and glass read as chrome: specular IBL gets only a mild share.
THREE.ShaderChunk.envmap_physical_pars_fragment = THREE.ShaderChunk.envmap_physical_pars_fragment.replace(
  'vec3 reflectVec = reflect( - viewDir, normal );', '#ifdef MATTE_IBL\n\t\t\treturn vec3( 0.0 );\n\t\t\t#endif\n\t\t\tvec3 reflectVec = reflect( - viewDir, normal );').replace(   // matte materials (paint, carpet, fabric, lawn) skip the specular lookup entirely
  'vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );\n\t\t\treturn envMapColor.rgb * envMapIntensity;',
  'vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );\n\t\t\treturn envMapColor.rgb * pow( envMapIntensity, 0.3 );');
// Diffuse ambient comes from a spherical-harmonics light probe (blended per room) instead of a per-pixel environment-map lookup:
// same look, a fraction of the cost (the prefiltered-cube lookup was the single most expensive thing in the fragment shader).
THREE.ShaderChunk.envmap_physical_pars_fragment = THREE.ShaderChunk.envmap_physical_pars_fragment.replace(
  'vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );\n\t\t\treturn PI * envMapColor.rgb * envMapIntensity;', 'return vec3( 0.0 );');
if (!THREE.ShaderChunk.envmap_physical_pars_fragment.includes('pow( envMapIntensity, 0.3 )') || THREE.ShaderChunk.envmap_physical_pars_fragment.includes('PI * envMapColor.rgb')) console.warn('IBL shader patch did not apply');

// Cheaper sun-shadow filter: 9 taps instead of three.js' 17 (the shadow map is 4096 px over the house, so 9 is plenty).
{ const c = THREE.ShaderChunk.shadowmap_pars_fragment, a = c.indexOf('shadow = (', c.indexOf('#if defined( SHADOWMAP_TYPE_PCF )')), b = c.indexOf('* ( 1.0 / 17.0 );', a);
  if (a > 0 && b > a) { const T = (x, y) => `texture2DCompare( shadowMap, shadowCoord.xy + vec2( ${x}, ${y} ), shadowCoord.z )`;
    THREE.ShaderChunk.shadowmap_pars_fragment = c.slice(0, a) + 'shadow = ( ' + [['dx0', 'dy0'], ['0.0', 'dy0'], ['dx1', 'dy0'], ['dx0', '0.0'], ['0.0', '0.0'], ['dx1', '0.0'], ['dx0', 'dy1'], ['0.0', 'dy1'], ['dx1', 'dy1']].map(p => T(...p)).join(' + ') + ' ) * ( 1.0 / 9.0 );' + c.slice(b + '* ( 1.0 / 17.0 );'.length); }
  else console.warn('shadow filter patch did not apply'); }

// Never let a NaN / Inf pixel (degenerate normal, overflow) out of a material: one such pixel poisons bloom and the probe filters.
THREE.ShaderChunk.opaque_fragment += '\n{ vec3 c_ = gl_FragColor.rgb; gl_FragColor.rgb = vec3( c_.r >= 0.0 ? min( c_.r, 64.0 ) : 0.0, c_.g >= 0.0 ? min( c_.g, 64.0 ) : 0.0, c_.b >= 0.0 ? min( c_.b, 64.0 ) : 0.0 ); }\n';

/** Project a cube render target (half float) onto L2 spherical harmonics (three.js LightProbe convention). Texels are clamped so a visible sun disc or a lamp cannot blow up the result. */
function projectSH(renderer, cubeRT, size) {
  const sh = new THREE.SphericalHarmonics3(), co = sh.coefficients, buf = new Uint16Array(size * size * 4), hf = THREE.DataUtils.fromHalfFloat, coord = new THREE.Vector3(), dir = new THREE.Vector3(), basis = new Array(9).fill(0);
  const px = 2 / size, step = size > 64 ? 2 : 1, CL = 24; let total = 0;
  for (let face = 0; face < 6; face++) { renderer.readRenderTargetPixels(cubeRT, 0, 0, size, size, buf, face);
    for (let y = 0; y < size; y += step) for (let x = 0; x < size; x += step) { const i = (y * size + x) * 4; let r = hf(buf[i]), g = hf(buf[i + 1]), b = hf(buf[i + 2]);
      r = r > 0 ? Math.min(r, CL) : 0; g = g > 0 ? Math.min(g, CL) : 0; b = b > 0 ? Math.min(b, CL) : 0;        // also drops NaN
      const col = -(1 - (x + 0.5) * px), row = 1 - (y + 0.5) * px;
      switch (face) { case 0: coord.set(1, row, -col); break; case 1: coord.set(-1, row, col); break; case 2: coord.set(col, 1, -row); break; case 3: coord.set(col, -1, row); break; case 4: coord.set(col, row, 1); break; default: coord.set(-col, row, -1); }
      const l2 = coord.lengthSq(), w = 4 / (Math.sqrt(l2) * l2); total += w; dir.copy(coord).normalize(); THREE.SphericalHarmonics3.getBasisAt(dir, basis);
      for (let j = 0; j < 9; j++) { const k = basis[j] * w; co[j].x += r * k; co[j].y += g * k; co[j].z += b * k; } } }
  const norm = 4 * Math.PI / total; for (let j = 0; j < 9; j++) co[j].multiplyScalar(norm);
  return sh;
}

/**
 * RenderPass with a depth pre-pass: opaque geometry is first drawn depth-only (trivial shader), then shaded with the depth
 * test rejecting hidden fragments, so each pixel runs the expensive PBR shader about once instead of once per overlapping
 * surface. Interiors have a lot of overdraw (merged static meshes cannot be depth-sorted), and on software GL this is the
 * difference between minutes and seconds per frame. Transparent and alpha-tested materials skip the pre-pass.
 */
class PrepassRenderPass extends RenderPass {
  constructor(scene, camera) { super(scene, camera); this.depthMat = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }); this.prepass = true; this._hidden = []; }
  render(renderer, writeBuffer, readBuffer) {
    if (!this.prepass) return super.render(renderer, writeBuffer, readBuffer);
    const oldAutoClear = renderer.autoClear, scene = this.scene; renderer.autoClear = false;
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer); renderer.clear(true, true, true);
    const hid = this._hidden; hid.length = 0;
    scene.traverseVisible(o => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material) { const m = o.material; if (o.userData.noPrepass || Array.isArray(m) || m.transparent || m.alphaTest > 0 || m.depthWrite === false || m.side === THREE.DoubleSide || o.isSprite || o.isPoints || o.isLine) { o.visible = false; hid.push(o); } } });
    const bg = scene.background, sh = renderer.shadowMap.enabled, su = renderer.shadowMap.needsUpdate; scene.background = null; scene.overrideMaterial = this.depthMat; renderer.shadowMap.enabled = false;
    renderer.render(scene, this.camera);
    scene.overrideMaterial = null; scene.background = bg; renderer.shadowMap.enabled = sh; renderer.shadowMap.needsUpdate = su; for (const o of hid) o.visible = true;
    renderer.render(scene, this.camera);
    renderer.autoClear = oldAutoClear;
  }
}

export class Engine {
  constructor(o = {}) {
    this.q = Object.assign({}, QUALITY[o.quality] || QUALITY.medium, o.overrides || {});
    this.record = !!o.record; this.base = o.base || './';
    this.width = o.width || innerWidth; this.height = o.height || innerHeight;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: this.record, powerPreference: 'high-performance', stencil: false });
    r.setPixelRatio(this.record ? (o.pixelRatio || 1) : Math.min(devicePixelRatio || 1, this.q.pr)); r.setSize(this.width, this.height);
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0; r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false;
    (o.container || document.body).appendChild(r.domElement);
    const gl = r.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info'); this.gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'unknown'; r.userData = { gpu: this.gpu };
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(o.fov || 62, this.width / this.height, 0.15, 3000);
    this.camera.rotation.order = 'YXZ';
    this.probes = []; this.heroes = []; this.exposure = 1; this._lastBlend = '';
    this.shadowMode = '';
  }

  async init(onProgress = () => {}) {
    onProgress('materials'); await initMaterials(this.renderer, this.base);
    onProgress('sky'); await this._sky();
    this._post();
  }

  // ---- sky + sun ----------------------------------------------------------------------------------------------------
  async _sky() {
    const tex = await new HDRLoader().setDataType(THREE.FloatType).loadAsync(this.base + 'assets/hdri/kloofendal_48d_partly_cloudy_puresky_2k.hdr');
    tex.mapping = THREE.EquirectangularReflectionMapping;
    const { data, width: W, height: H } = tex.image; let best = -1, bi = 0;
    for (let i = 0; i < W * H; i += 3) { const l = data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]; if (l > best) { best = l; bi = i; } }
    for (let i = 0; i < data.length; i++) if (data[i] > 48) data[i] = 48;      // tame the sun disc: the directional light is the sun; an unclamped disc overflows half-float probes
    const u = ((bi % W) + 0.5) / W, v = 1 - (Math.floor(bi / W) + 0.5) / H, phi = (u - 0.5) * 2 * Math.PI, el = (v - 0.5) * Math.PI;
    const elev = THREE.MathUtils.clamp(el, 0.6, 0.95);                     // keep a good window-patch angle whatever the HDRI says
    const yaw = phi - Math.atan2(SUN_AZ.z, SUN_AZ.x);
    this.scene.background = tex; this.scene.backgroundRotation.set(0, yaw, 0); this.scene.backgroundIntensity = 0.55;
    const h = Math.hypot(SUN_AZ.x, SUN_AZ.z);
    this.sunDir = new THREE.Vector3(SUN_AZ.x / h * Math.cos(elev), Math.sin(elev), SUN_AZ.z / h * Math.cos(elev)).normalize();
    const sun = this.sun = new THREE.DirectionalLight(0xfff0dc, 4.2); sun.castShadow = true;
    sun.shadow.mapSize.set(this.q.shadow, this.q.shadow); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.035; sun.shadow.radius = 1.25;
    this.scene.add(sun, sun.target);
    this.setShadowRegion('home');
    // neutral bootstrap environment for the first probe bounce
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    const s = new THREE.Scene(); s.background = new THREE.Color(0.32, 0.32, 0.33);
    this.bootEnv = this.pmrem.fromScene(s, 0, 0.1, 10, { size: this.q.probe });
    const src = this.bootEnv.texture, im = src.image;
    this.blendRT = new THREE.WebGLRenderTarget(im.width, im.height, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false, colorSpace: THREE.LinearSRGBColorSpace });
    this.blendRT.texture.mapping = THREE.CubeUVReflectionMapping; this.blendRT.texture.name = 'env-blend';
    this.blendMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false,
      uniforms: { t0: { value: src }, t1: { value: src }, t2: { value: src }, t3: { value: src }, w: { value: new THREE.Vector4(1, 0, 0, 0) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D t0,t1,t2,t3; uniform vec4 w; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(t0,vUv).rgb*w.x + texture2D(t1,vUv).rgb*w.y + texture2D(t2,vUv).rgb*w.z + texture2D(t3,vUv).rgb*w.w, 1.0); }' });
    this.blendScene = new THREE.Scene(); this.blendScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blendMat)); this.blendCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this._blend([{ tex: src, w: 1 }]);
    this.scene.environment = this.blendRT.texture; this.scene.environmentIntensity = 1;
    this.lightProbe = new THREE.LightProbe(); this.lightProbe.sh.coefficients[0].setScalar(0.32 / 0.282095); this.scene.add(this.lightProbe);      // diffuse ambient (SH), set per frame by updateEnv
  }

  /** 'home': tight, crisp shadow frustum over the house + garage + deck.  [cx, cz]: wide frustum centred there (outdoor walks). */
  setShadowRegion(mode) {
    const key = typeof mode === 'string' ? mode : mode.map(v => Math.round(v / 24)).join(','); if (key === this.shadowMode) return; this.shadowMode = key;
    const sun = this.sun, c = sun.shadow.camera; let cx, cz, half;
    if (mode === 'home') { cx = 7; cz = 17; half = 62; } else { cx = Math.round(mode[0] / 24) * 24; cz = Math.round(mode[1] / 24) * 24; half = 150; }
    sun.target.position.set(cx, 0, cz); sun.position.copy(sun.target.position).addScaledVector(this.sunDir, 400);
    c.left = -half; c.right = half; c.top = half; c.bottom = -half; c.near = 150; c.far = 700; c.updateProjectionMatrix();
    sun.shadow.normalBias = mode === 'home' ? 0.035 : 0.09;
    sun.target.updateMatrixWorld(); this.shadowDirty();
  }
  shadowDirty() { this.renderer.shadowMap.needsUpdate = true; }

  // ---- post ---------------------------------------------------------------------------------------------------------
  _post() {
    const r = this.renderer, pr = r.getPixelRatio(), W = this.width * pr, H = this.height * pr;
    const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: this.q.msaa });
    const c = this.composer = new EffectComposer(r, rt); c.setPixelRatio(pr); c.setSize(this.width, this.height);
    c.addPass(this.renderPass = new PrepassRenderPass(this.scene, this.camera));
    if (this.q.ao) {
      // GTAOPass builds its noise texture from Math.random: seed it so every page load (and every recorder shard) renders identical pixels
      const rnd = Math.random; let sd = 0x9e3779b9; Math.random = () => { sd = sd + 0x6D2B79F5 | 0; let t = Math.imul(sd ^ sd >>> 15, 1 | sd); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
      const g = this.gtao = new GTAOPass(this.scene, this.camera, W, H); Math.random = rnd;
      { const ss = g.setSize.bind(g), k = this.q.aoScale || 0.5; g.setSize = (w, h) => ss(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))); g.setSize(W, H); }   // AO is low-frequency: compute it at reduced resolution
      g.updateGtaoMaterial({ radius: 2.4, distanceExponent: 1.0, thickness: 2.0, scale: 1.7, samples: this.q.aoSamples, distanceFallOff: 1, screenSpaceRadius: false });
      g.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 1, rings: 2, samples: 8 });
      g.blendIntensity = 1.0;
      const vis = g._overrideVisibility.bind(g), unvis = g._restoreVisibility.bind(g), cache = new Map();   // keep glass, decals and other non-occluders out of the AO pass
      g._overrideVisibility = () => { vis(); this.scene.traverse(o => { if (o.userData.noAO || (o.isMesh && o.material && o.material.transparent)) { cache.set(o, o.visible); o.visible = false; } }); };
      g._restoreVisibility = () => { for (const [o, v] of cache) o.visible = v; cache.clear(); unvis(); };
      c.addPass(g);
    }
    if (this.q.bloom) c.addPass(this.bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.11, 0.55, 1.15));
    c.addPass(new OutputPass());
  }
  setSize(w, h) { this.width = w; this.height = h; this.renderer.setSize(w, h); this.composer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }

  // ---- probes -------------------------------------------------------------------------------------------------------
  /** box = [x0,y0,z0,x1,y1,z1] region where this probe is the ambient; o.target = mean luminance the room is normalised to; o.exposure = camera exposure in this zone. */
  addProbe(id, pos, box, o = {}) { this.probes.push({ id, pos: new THREE.Vector3(...pos), box, target: o.target ?? 0.62, exposure: o.exposure ?? 1, fixedGain: o.gain, rt: null, gain: 1, fade: o.fade ?? 3 }); }

  async bakeProbes(onProgress = () => {}) {
    const r = this.renderer, size = this.q.probe, lp = this.lightProbe;
    const cubeRT = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false });
    const cam = new THREE.CubeCamera(0.2, 2500, cubeRT);
    for (let b = 0; b < this.q.bounces; b++) {
      const fresh = [];
      for (let i = 0; i < this.probes.length; i++) {
        const p = this.probes[i];
        // light the scene for this capture: neutral grey on the first bounce, the room's own normalised first-bounce probe on the next
        if (b === 0) { this._blend([{ tex: this.bootEnv.texture, w: 1 }]); this.scene.environmentIntensity = 1; lp.sh.zero(); lp.sh.coefficients[0].setScalar(0.32 / 0.282095); lp.intensity = 1; }
        else { this._blend([{ tex: p.rt.texture, w: 1 }]); this.scene.environmentIntensity = p.gain; lp.sh.copy(p.sh); lp.intensity = p.gain; }
        this.onBeforeProbe?.(p);
        const far = p.id.startsWith('out') ? 2500 : 170; for (const c of cam.children) if (c.isPerspectiveCamera && c.far !== far) { c.far = far; c.updateProjectionMatrix(); }   // indoor probes do not need the distant forest
        cam.position.copy(p.pos); cam.update(r, this.scene);
        const sh = projectSH(r, cubeRT, size), c0 = sh.coefficients[0];
        { const k = p.id.startsWith('out') ? 0.6 : 0.3; for (const c of sh.coefficients) { const l = 0.2126 * c.x + 0.7152 * c.y + 0.0722 * c.z; c.set(c.x + (l - c.x) * k, c.y + (l - c.y) * k, c.z + (l - c.z) * k); } }   // colour bleed is exaggerated by a single centre probe (green lawn, brown floor): pull it back toward neutral
        const mean = Math.min(2.5, (0.2126 * c0.x + 0.7152 * c0.y + 0.0722 * c0.z) * 0.282095), gain = p.fixedGain ?? THREE.MathUtils.clamp(p.target / Math.max(mean, 1e-3), 0.35, 14);
        if (this.debugProbes) console.log('probe', p.id, 'bounce', b, 'mean', mean.toFixed(3), 'c0', c0.x.toFixed(2), c0.y.toFixed(2), c0.z.toFixed(2));
        fresh.push({ rt: this.pmrem.fromCubemap(cubeRT.texture), gain, mean, sh });
        onProgress(`light probes ${b * this.probes.length + i + 1}/${this.q.bounces * this.probes.length}`);
        if (!this.record && i % 3 === 2) await new Promise(res => setTimeout(res, 0));
      }
      // each bounce is lit by the previous bounce's normalised probe, so its own mean is already near the target: re-solve the gain from scratch
      this.probes.forEach((p, i) => { p.rt?.dispose(); p.rt = fresh[i].rt; p.mean = fresh[i].mean; p.gain = fresh[i].gain; p.sh = fresh[i].sh; });
    }
    cubeRT.dispose(); this._lastBlend = '';
    // hero reflection probes: one high-resolution capture for mirror-like showpieces (piano lacquer, car paint), used as that material's own envMap
    for (const h of this.heroes) {
      const size = Math.min(h.size || this.q.hero, this.q.hero), rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false }), cc = new THREE.CubeCamera(0.15, 2500, rt);
      this.updateEnv(h.pos); const vis = h.hide.map(o => o.visible); h.hide.forEach(o => { o.visible = false; });
      cc.position.copy(h.pos); cc.update(r, this.scene); h.hide.forEach((o, i) => { o.visible = vis[i]; });
      h.rt?.dispose(); h.rt = this.pmrem.fromCubemap(rt.texture); rt.dispose();
      for (const m of h.materials) { m.envMap = h.rt.texture; m.envMapIntensity = h.intensity; m.needsUpdate = true; }
      onProgress('reflections ' + h.id);
    }
    this._lastBlend = ''; this.shadowDirty();
  }
  /** High-resolution local reflection probe for glossy hero materials. hide: objects to hide while capturing (the object itself). */
  addHero(id, pos, materials, o = {}) { this.heroes.push({ id, pos: new THREE.Vector3(...pos), materials, hide: o.hide || [], size: o.size, intensity: o.intensity ?? 1, rt: null }); }

  _blend(list) {
    const u = this.blendMat.uniforms, r = this.renderer, w = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) { const e = list[i]; u['t' + i].value = e ? e.tex : list[0].tex; w[i] = e ? e.w : 0; }
    u.w.value.set(...w);
    const prev = r.getRenderTarget(), xr = r.xr.enabled, tm = r.toneMapping; r.xr.enabled = false; r.toneMapping = THREE.NoToneMapping;
    r.setRenderTarget(this.blendRT); r.render(this.blendScene, this.blendCam); r.setRenderTarget(prev); r.xr.enabled = xr; r.toneMapping = tm;
  }

  /** Choose and blend the probes for a camera position. Deterministic. */
  updateEnv(pos) {
    if (!this.probes.length || !this.probes[0].rt) return;
    const ws = [];
    for (const p of this.probes) { const b = p.box, dx = Math.max(b[0] - pos.x, 0, pos.x - b[3]), dy = Math.max(b[1] - pos.y, 0, pos.y - b[4]), dz = Math.max(b[2] - pos.z, 0, pos.z - b[5]);
      const d = Math.hypot(dx, dy, dz), w = Math.max(0, 1 - d / p.fade); if (w > 0) ws.push({ p, w: w * w * (3 - 2 * w) * (p.priority || 1) }); }
    if (!ws.length) { let best = null, bd = 1e9; for (const p of this.probes) { const d = p.pos.distanceTo(pos); if (d < bd) { bd = d; best = p; } } ws.push({ p: best, w: 1 }); }
    ws.sort((a, b) => b.w - a.w); ws.length = Math.min(ws.length, 4); const tot = ws.reduce((s, e) => s + e.w, 0);
    let exp = 0, gain = 0; const sh = this.lightProbe.sh; sh.zero(); const list = ws.map(e => { const w = e.w / tot; exp += w * e.p.exposure; gain += w * e.p.gain; sh.addScaledSH(e.p.sh, w); return { tex: e.p.rt.texture, w }; });
    const key = ws.map(e => e.p.id + ':' + (e.w / tot).toFixed(3)).join('|');
    if (key !== this._lastBlend) { this._blend(list); this._lastBlend = key; }
    this.scene.environmentIntensity = gain; this.lightProbe.intensity = gain;
    this.exposure = exp; this.renderer.toneMappingExposure = exp * (this.exposureScale || 1);
    this.zone = ws[0].p.id;
  }

  render() { this.updateEnv(this.camera.position); this.composer.render(); }
}

// PBR material library. Textures: Poly Haven (CC0) as KTX2, plus a few procedural canvas textures (granite, travertine tile,
// lap siding, mosaic). Use M('name') for a shared named material, or M.paint / M.tint for one-off colours.
// All texture repeats are set so that 1 UV unit = 1 foot (see kit.worldUV).
import * as THREE from 'three';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { rng } from './kit.js';

const TEX = {};            // id -> { diff, nor, arm } base textures
const cache = new Map();   // name / key -> material
let ANISO = 8;

export async function initMaterials(renderer, base = './') {
  ANISO = Math.min(/swiftshader|llvmpipe|software/i.test(String(renderer.userData?.gpu || '')) ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
  const index = await (await fetch(base + 'assets/tex/index.json')).json();
  const loader = new KTX2Loader().setTranscoderPath(base + 'vendor/three/addons/libs/basis/').detectSupport(renderer);
  const jobs = [];
  for (const [id, info] of Object.entries(index.textures)) { TEX[id] = {};
    for (const m of info.maps) jobs.push(loader.loadAsync(`${base}assets/tex/${id}/${m}.ktx2`).then(t => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO; t.colorSpace = m === 'diff' ? THREE.SRGBColorSpace : THREE.NoColorSpace; TEX[id][m] = t; })); }
  await Promise.all(jobs); loader.dispose();
  buildProcedural();
}
function tex(id, map, tile, rotate) { const b = TEX[id]?.[map]; if (!b) return null; const t = b.clone(); t.repeat.set(1 / tile, 1 / tile); if (rotate) { t.rotation = rotate; t.center.set(0, 0); } t.needsUpdate = true; return t; }

/**
 * std({ tex:'poly_haven_id', tile:feet, color, rough, metal, normal:strength, useDiff:false to ignore the colour map, ... })
 * rough multiplies the texture roughness when a map is present.
 */
function std(o) {
  const P = o.physical || o.clearcoat != null || o.sheen != null || o.transmission != null || o.ior != null;
  const m = new (P ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ color: o.color ?? 0xffffff, roughness: o.rough ?? 0.7, metalness: o.metal ?? 0 });
  if (o.tex) { const tile = o.tile || 4;
    if (o.useDiff !== false) { const d = tex(o.tex, 'diff', tile, o.rotate); if (d) m.map = d; }
    const n = tex(o.tex, 'nor', tile, o.rotate); if (n) { m.normalMap = n; m.normalScale.setScalar(o.normal ?? 1); }
    const a = tex(o.tex, 'arm', tile, o.rotate); if (a) { m.roughnessMap = a; if (o.ao !== false) { m.aoMap = a; m.aoMapIntensity = o.ao ?? 0.8; } if (o.metalMap) m.metalnessMap = a; }
  }
  for (const k of ['clearcoat', 'clearcoatRoughness', 'sheen', 'sheenRoughness', 'sheenColor', 'transmission', 'ior', 'thickness', 'opacity', 'transparent', 'emissive', 'emissiveIntensity', 'side', 'envMapIntensity', 'depthWrite', 'alphaTest', 'flatShading', 'specularIntensity', 'toneMapped'])
    if (o[k] != null) { if (k === 'emissive' || k === 'sheenColor') m[k] = new THREE.Color(o[k]); else m[k] = o[k]; }
  if (o.maps) Object.assign(m, o.maps);
  // matte surfaces: no specular environment lookup (see the IBL patch in engine.js). Big saving on software GL, invisible on paint / fabric / grass.
  if (o.matte ?? ((o.rough ?? 0.7) >= 0.8 && !o.metal && o.clearcoat == null && o.transparent !== true)) m.defines = Object.assign(m.defines || {}, { MATTE_IBL: '' });
  return m;
}

// ---------------------------------------------------------------------------------------------------------------------
// Procedural canvas textures
// ---------------------------------------------------------------------------------------------------------------------
const PROC = {};
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function ctex(c, srgb, tile) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = ANISO; t.repeat.set(1 / tile, 1 / tile); return t; }
/** Height canvas (grayscale) -> tangent-space normal map canvas. */
function normalFromHeight(hc, strength = 2) {
  const w = hc.width, h = hc.height, src = hc.getContext('2d').getImageData(0, 0, w, h).data, [c, x] = canvas(w, h), out = x.createImageData(w, h);
  const H = (i, j) => src[(((j + h) % h) * w + (i + w) % w) * 4] / 255;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const dx = (H(i + 1, j) - H(i - 1, j)) * strength, dy = (H(i, j + 1) - H(i, j - 1)) * strength, l = Math.hypot(dx, dy, 1), k = (j * w + i) * 4;
    out.data[k] = (-dx / l * 0.5 + 0.5) * 255; out.data[k + 1] = (dy / l * 0.5 + 0.5) * 255; out.data[k + 2] = (1 / l * 0.5 + 0.5) * 255; out.data[k + 3] = 255; }
  x.putImageData(out, 0, 0); return c;
}
function speckle(x, w, h, R, n, cols, rmin, rmax, alpha = 1) { for (let i = 0; i < n; i++) { x.globalAlpha = alpha * (0.4 + 0.6 * R()); x.fillStyle = cols[Math.floor(R() * cols.length)]; const r = rmin + (rmax - rmin) * R() * R(), px = R() * w, py = R() * h;
  for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) { x.beginPath(); x.ellipse(px + ox, py + oy, r * (0.6 + R()), r * (0.5 + 0.8 * R()), R() * 3.14, 0, 6.283); x.fill(); } } x.globalAlpha = 1; }
function veins(x, w, h, R, n, col, lw, alpha) { x.strokeStyle = col; for (let i = 0; i < n; i++) { x.globalAlpha = alpha * (0.3 + 0.7 * R()); x.lineWidth = lw * (0.4 + R()); let px = R() * w, py = R() * h, a = R() * 6.283; x.beginPath(); x.moveTo(px, py);
  for (let k = 0; k < 14; k++) { a += (R() - 0.5) * 1.1; px += Math.cos(a) * w * 0.035; py += Math.sin(a) * h * 0.035; x.lineTo(px, py); } x.stroke(); } x.globalAlpha = 1; }

function buildProcedural() {
  { // cream / white granite with taupe, grey and black mineral flecks (kitchen + bath counters, as in the listing photos)
    const [c, x] = canvas(1024, 1024), R = rng(11); x.fillStyle = '#d9d2c6'; x.fillRect(0, 0, 1024, 1024);
    speckle(x, 1024, 1024, R, 260, ['#c9bfb0', '#e6e0d6', '#b9ad9c', '#efeae2'], 18, 70, 0.5);
    veins(x, 1024, 1024, R, 26, '#8d8172', 9, 0.35); veins(x, 1024, 1024, R, 16, '#5d554c', 5, 0.3);
    speckle(x, 1024, 1024, R, 5200, ['#8a7f72', '#6e655b', '#a39685', '#f4f1ea', '#b7aa97'], 1.2, 5.5, 0.8);
    speckle(x, 1024, 1024, R, 1500, ['#2f2b28', '#45403a', '#1f1c1a'], 0.8, 3.6, 0.85); speckle(x, 1024, 1024, R, 500, ['#7a4f3a', '#8f6347'], 1, 3.5, 0.5);
    PROC.granite = c; }
  { // travertine subway tile, running bond, 3 x 6 in tiles with tight grout lines (fireplace surround + kitchen backsplash)
    const W = 1024, Hh = 1024, [c, x] = canvas(W, Hh), [hc, hx] = canvas(W, Hh), R = rng(5), rows = 16, cols = 8, tw = W / cols, th = Hh / rows, g = 3;
    x.fillStyle = '#b3a48e'; x.fillRect(0, 0, W, Hh); hx.fillStyle = '#000'; hx.fillRect(0, 0, W, Hh);
    const base = ['#d8c3a0', '#cdb590', '#e0cdaa', '#c6ad86', '#d3bb95', '#dcc8a6', '#bfa680', '#e4d3b3'];
    for (let j = 0; j < rows; j++) for (let i = -1; i < cols; i++) { const px = i * tw + (j % 2 ? tw / 2 : 0), py = j * th, col = base[Math.floor(R() * base.length)];
      for (const ox of [0, W]) { x.fillStyle = col; x.fillRect(px + ox + g / 2, py + g / 2, tw - g, th - g);
        const gr = x.createLinearGradient(px + ox, py, px + ox + tw, py + th); gr.addColorStop(0, `rgba(255,245,225,${0.10 * R()})`); gr.addColorStop(1, `rgba(90,60,30,${0.14 * R()})`); x.fillStyle = gr; x.fillRect(px + ox + g / 2, py + g / 2, tw - g, th - g);
        hx.fillStyle = '#fff'; hx.fillRect(px + ox + g, py + g, tw - 2 * g, th - 2 * g); } }
    for (let i = 0; i < 2600; i++) { const px = R() * W, py = R() * Hh, L = 6 + R() * 46; x.globalAlpha = 0.05 + R() * 0.16; x.fillStyle = R() > 0.5 ? '#8f7652' : '#f3e7cf'; x.fillRect(px, py, L, 1 + R() * 2.2);
      if (R() > 0.72) { hx.globalAlpha = 0.5; hx.fillStyle = '#555'; hx.fillRect(px, py, L * 0.5, 1.5); hx.globalAlpha = 1; } } x.globalAlpha = 1;
    PROC.travertine = c; PROC.travertineN = normalFromHeight(hc, 2.2); }
  { // horizontal lap siding: one board per 0.5 ft, shadow line under each lap (normal map only)
    const [hc, hx] = canvas(64, 512); const boards = 8, bh = 512 / boards;
    for (let b = 0; b < boards; b++) { const gr = hx.createLinearGradient(0, b * bh, 0, (b + 1) * bh); gr.addColorStop(0, '#000'); gr.addColorStop(0.07, '#2a2a2a'); gr.addColorStop(0.12, '#ffffff'); gr.addColorStop(1, '#8c8c8c'); hx.fillStyle = gr; hx.fillRect(0, b * bh, 64, bh); }
    PROC.sidingN = normalFromHeight(hc, 5); }
  { // glass mosaic (tub niche): small mixed grey / white / blue chips
    const [c, x] = canvas(512, 512), R = rng(21), n = 32, s = 512 / n; x.fillStyle = '#d9d9d6'; x.fillRect(0, 0, 512, 512);
    const cols = ['#eef1f2', '#c9d3d9', '#9fb0bb', '#6f8796', '#dfe4e6', '#b4c0c7', '#f7f7f5', '#8799a5', '#56697a'];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { x.fillStyle = cols[Math.floor(R() * cols.length)]; x.fillRect(i * s + 1, j * s + 1, s - 2, s - 2); }
    PROC.mosaic = c; }
  { // carpet colour noise (subtle), multiplied by the base colour
    const [c, x] = canvas(512, 512), R = rng(31), id = x.createImageData(512, 512); for (let i = 0; i < 512 * 512; i++) { const v = 200 + R() * 55; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; } x.putImageData(id, 0, 0); PROC.noise = c; }
  { // large-format porcelain floor tile 12 x 24 in, light warm grey, thin grout
    const W = 1024, [c, x] = canvas(W, W), [hc, hx] = canvas(W, W), R = rng(41); x.fillStyle = '#b9b3aa'; x.fillRect(0, 0, W, W); hx.fillStyle = '#000'; hx.fillRect(0, 0, W, W);
    const rows = 4, cols = 2, tw = W / cols, th = W / rows;
    for (let j = 0; j < rows; j++) for (let i = -1; i < cols; i++) for (const ox of [0, W]) { const px = i * tw + (j % 2 ? tw / 2 : 0) + ox, py = j * th; const v = 222 + Math.floor(R() * 14);
      x.fillStyle = `rgb(${v},${v - 4},${v - 11})`; x.fillRect(px + 2, py + 2, tw - 4, th - 4); hx.fillStyle = '#fff'; hx.fillRect(px + 4, py + 4, tw - 8, th - 8); }
    veins(x, W, W, R, 40, '#a59a8a', 10, 0.12); speckle(x, W, W, R, 900, ['#cfc7ba', '#f1ede6'], 2, 14, 0.25);
    PROC.floortile = c; PROC.floortileN = normalFromHeight(hc, 1.6); }
}

// ---------------------------------------------------------------------------------------------------------------------
// Named materials
// ---------------------------------------------------------------------------------------------------------------------
const DEF = {
  // --- architecture ---------------------------------------------------------------------------------------------------
  wall: () => std({ tex: 'painted_plaster_wall', tile: 5, color: 0xcfc9be, rough: 0.92, normal: 0.25, ao: 0 }),        // greige flat paint
  wallWhite: () => std({ tex: 'painted_plaster_wall', tile: 5, color: 0xeeece7, rough: 0.9, normal: 0.25, ao: 0 }),   // garage / utility white
  wallOrange: () => std({ tex: 'painted_plaster_wall', tile: 5, color: 0xb9591f, rough: 0.9, normal: 0.25, ao: 0 }),  // speakeasy burnt orange (as built)
  ceiling: () => std({ tex: 'white_plaster_02', tile: 6, color: 0xf3f2ee, rough: 0.95, normal: 0.18, ao: 0 }),
  cofferPanel: () => std({ color: 0x55585c, rough: 0.9 }),                                                              // dark grey recessed coffer panels
  trim: () => std({ color: 0xf4f3ef, rough: 0.42 }),                                                                    // white semi-gloss trim, doors, casings
  cabWhite: () => std({ color: 0xf1efe9, rough: 0.38 }),                                                                // painted shaker cabinets / built-ins
  floorWood: () => std({ tex: 'wood_floor', tile: 7, color: 0x8a6a55, rough: 0.78, normal: 0.8 }),                      // dark plank floor (main level)
  floorWoodDark: () => std({ tex: 'wood_floor', tile: 7, color: 0x6b4c3b, rough: 0.8, normal: 0.8 }),                   // speakeasy floor
  carpet: () => std({ tex: 'wool_boucle', tile: 1.6, color: 0xd6cfc4, rough: 1, normal: 1.3, sheen: 0.5, sheenRoughness: 0.9, sheenColor: 0xe8e2d8, maps: { map: ctex(PROC.noise, true, 2.3) } }),
  tileFloor: () => std({ color: 0xffffff, rough: 0.35, maps: { map: ctex(PROC.floortile, true, 4), normalMap: ctex(PROC.floortileN, false, 4) } }),
  tileShower: () => std({ tex: 'long_white_tiles', tile: 4, color: 0xf2efe9, rough: 0.5 }),
  tileMarble: () => std({ tex: 'marble_01', tile: 4, color: 0xf2ece2, rough: 0.5 }),
  travertine: () => std({ color: 0xffffff, rough: 0.62, maps: { map: ctex(PROC.travertine, true, 4), normalMap: ctex(PROC.travertineN, false, 4) } }),   // 3x6 running bond: 4 ft tile = 8 tiles wide, 16 rows
  mosaic: () => std({ color: 0xffffff, rough: 0.25, maps: { map: ctex(PROC.mosaic, true, 2) } }),
  granite: () => std({ color: 0xffffff, rough: 0.18, maps: { map: ctex(PROC.granite, true, 3.2) }, clearcoat: 0.6, clearcoatRoughness: 0.12 }),
  quartzWhite: () => std({ color: 0xf2f1ee, rough: 0.25 }),
  concrete: () => std({ tex: 'concrete_floor_02', tile: 12, useDiff: false, color: 0xbfbdb8, rough: 0.7, normal: 0.35, ao: 0.5 }),   // garage slab: light grey sealed concrete (as in the listing photos)
  concreteRaw: () => std({ tex: 'concrete_floor_02', tile: 10, useDiff: false, color: 0xa9a7a2, rough: 1, normal: 0.7, ao: 0.6 }),   // foundation walls, pads
  rubber: () => std({ tex: 'rubber_tiles', tile: 4, color: 0xe6e6e6, rough: 0.78, normal: 1 }),                          // black rubber gym flooring, 4 ft stall mats
  plywood: () => std({ tex: 'plywood', tile: 4, color: 0xffffff, rough: 0.85 }),
  framing: () => std({ tex: 'raw_plank_wall', tile: 4, color: 0xf0dcb8, rough: 0.9 }),                                  // SPF studs / joists
  siding: () => std({ color: 0xc9c9c4, rough: 0.8, maps: { normalMap: ctex(PROC.sidingN, false, 4) } }),                // light grey lap siding, 6 in exposure
  roof: () => std({ tex: 'grey_roof_01', tile: 5, color: 0x6a6c72, rough: 0.95 }),
  deckBoard: () => std({ tex: 'brown_planks_03', tile: 4, color: 0x9a6a55, rough: 0.8 }),                               // reddish-brown composite decking
  cedar: () => std({ tex: 'hinoki_planks', tile: 4, color: 0xc88a52, rough: 0.6 }),                                     // stained tongue-and-groove porch ceiling, screens
  hemlock: () => std({ tex: 'hinoki_planks', tile: 3, color: 0xf0d2a4, rough: 0.7 }),                                   // sauna cabin (light softwood)
  // --- woods ----------------------------------------------------------------------------------------------------------
  oak: () => std({ tex: 'oak_veneer_01', tile: 3, color: 0xffffff, rough: 0.6 }),
  oakHoney: () => std({ tex: 'oak_veneer_01', tile: 3, color: 0xe2ab62, rough: 0.5 }),
  pine: () => std({ tex: 'oak_veneer_01', tile: 3, color: 0xf2d9ac, rough: 0.65 }),
  walnut: () => std({ tex: 'walnut_veneer', tile: 3, color: 0xffffff, rough: 0.55 }),
  walnutDark: () => std({ tex: 'walnut_veneer', tile: 3, color: 0x8a6a55, rough: 0.5 }),
  espresso: () => std({ tex: 'fine_grained_wood', tile: 3, color: 0x7a5f52, rough: 0.5 }),                              // dark espresso / java stain
  darkWood: () => std({ tex: 'black_oak_veneer', tile: 3, color: 0x6d5a4c, rough: 0.55 }),
  blackWood: () => std({ tex: 'black_oak_veneer', tile: 3, color: 0x3a3836, rough: 0.5 }),
  cherry: () => std({ tex: 'wood_table_001', tile: 4, color: 0xb98a62, rough: 0.45 }),                                  // warm honey / cherry table tops
  whiteLaminate: () => std({ color: 0xf2f0ea, rough: 0.45 }),
  // --- soft goods -----------------------------------------------------------------------------------------------------
  leatherBlack: () => std({ tex: 'fabric_leather_02', tile: 1.5, useDiff: false, color: 0x17110f, rough: 0.55, normal: 0.7, ao: 0.4, clearcoat: 0.25, clearcoatRoughness: 0.45 }),
  leatherBrown: () => std({ tex: 'fabric_leather_02', tile: 1.5, useDiff: false, color: 0x4a2a1a, rough: 0.6, normal: 0.7, ao: 0.4 }),
  leatherWhite: () => std({ tex: 'leather_white', tile: 1.5, useDiff: false, color: 0xeeeae2, rough: 0.6, normal: 0.6, ao: 0.4 }),
  leatherTaupe: () => std({ tex: 'leather_white', tile: 1.5, useDiff: false, color: 0x9a8a78, rough: 0.65, normal: 0.6, ao: 0.4 }),
  vinylBlack: () => std({ tex: 'leather_white', tile: 1.2, useDiff: false, color: 0x161616, rough: 0.55, normal: 0.5, ao: 0.3 }),   // gym pads
  fabricGray: () => std({ tex: 'poly_wool_herringbone', tile: 1.2, color: 0xc9c9c7, rough: 1, normal: 0.8, sheen: 0.4, sheenRoughness: 0.8, sheenColor: 0xdadada }),
  fabricGrayDark: () => std({ tex: 'poly_wool_herringbone', tile: 1.2, color: 0x77787a, rough: 1, normal: 0.8, sheen: 0.3, sheenRoughness: 0.8, sheenColor: 0x999999 }),
  fabricBeige: () => std({ tex: 'rough_linen', tile: 1.5, useDiff: false, color: 0xc9bca8, rough: 1, normal: 0.8, sheen: 0.4, sheenRoughness: 0.8, sheenColor: 0xe0d6c6 }),
  fabricTaupe: () => std({ tex: 'rough_linen', tile: 1.5, useDiff: false, color: 0x8f8375, rough: 1, normal: 0.8 }),
  fabricCharcoal: () => std({ tex: 'rough_linen', tile: 1.5, useDiff: false, color: 0x4b4b4f, rough: 1, normal: 0.8 }),
  linenWhite: () => std({ tex: 'rough_linen', tile: 1.5, useDiff: false, color: 0xf1eee7, rough: 1, normal: 0.6 }),
  bedding: () => std({ tex: 'cotton_jersey', tile: 2, useDiff: false, color: 0xf3f1ec, rough: 1, normal: 0.7, sheen: 0.3, sheenRoughness: 0.9, sheenColor: 0xffffff }),
  beddingTaupe: () => std({ tex: 'cotton_jersey', tile: 2, useDiff: false, color: 0xb7aa98, rough: 1, normal: 0.7 }),
  beddingNavy: () => std({ tex: 'cotton_jersey', tile: 2, useDiff: false, color: 0x2a3550, rough: 1, normal: 0.7 }),
  velvetNavy: () => std({ tex: 'velour_velvet', tile: 1.5, useDiff: false, color: 0x1f2a48, rough: 0.9, normal: 0.6, sheen: 1, sheenRoughness: 0.5, sheenColor: 0x5a6a9a }),
  rugCream: () => std({ tex: 'wool_boucle', tile: 1.2, useDiff: false, color: 0xddd2bf, rough: 1, normal: 1.5, sheen: 0.4, sheenRoughness: 0.9, sheenColor: 0xefe6d6 }),
  rugGray: () => std({ tex: 'wool_boucle', tile: 1.2, useDiff: false, color: 0xb9b5ae, rough: 1, normal: 1.5 }),
  rugRed: () => std({ tex: 'wool_boucle', tile: 1.2, useDiff: false, color: 0x6a1a1c, rough: 1, normal: 1.5, sheen: 0.4, sheenRoughness: 0.9, sheenColor: 0x9a3a3a }),
  rugTan: () => std({ tex: 'wool_boucle', tile: 1.2, useDiff: false, color: 0xb9a48c, rough: 1, normal: 1.5 }),
  // --- metals, glass, plastics ----------------------------------------------------------------------------------------
  blackMetal: () => std({ color: 0x121212, rough: 0.5, metal: 0.6 }),          // matte black hardware, window frames, powder coat
  blackSatin: () => std({ color: 0x0c0c0d, rough: 0.35, metal: 0.3 }),
  steel: () => std({ color: 0xb9bcc0, rough: 0.32, metal: 1 }),                // brushed stainless appliances
  steelDark: () => std({ color: 0x4a4d52, rough: 0.35, metal: 1 }),            // black stainless
  chrome: () => std({ color: 0xe8e8ea, rough: 0.08, metal: 1 }),
  zinc: () => std({ color: 0x8e9297, rough: 0.5, metal: 0.9 }),                // galvanized / grey powder coat
  brass: () => std({ color: 0xc9a24a, rough: 0.28, metal: 1 }),
  copper: () => std({ color: 0xc87840, rough: 0.3, metal: 1 }),
  bronze: () => std({ color: 0x3a2c22, rough: 0.4, metal: 0.8 }),              // oil-rubbed bronze fixtures
  glass: () => std({ color: 0xdfeaf0, rough: 0.03, metal: 0, transparent: true, opacity: 0.14, envMapIntensity: 1.6, depthWrite: false, side: THREE.DoubleSide, specularIntensity: 1 }),
  glassClear: () => std({ color: 0xeef4f5, rough: 0.03, transparent: true, opacity: 0.16, envMapIntensity: 1.5, depthWrite: false, side: THREE.DoubleSide }),
  glassTint: () => std({ color: 0x10161c, rough: 0.05, metal: 0.4, transparent: true, opacity: 0.72, envMapIntensity: 1.4, depthWrite: false }),   // car glazing
  screenOff: () => std({ color: 0x050607, rough: 0.12, metal: 0.4, envMapIntensity: 1.2 }),
  mirror: () => std({ color: 0xf2f4f5, rough: 0.02, metal: 1, envMapIntensity: 1.25 }),
  porcelain: () => std({ color: 0xf6f5f1, rough: 0.12, clearcoat: 1, clearcoatRoughness: 0.08 }),
  acrylic: () => std({ color: 0xf4f4f2, rough: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.15 }),
  plasticBlack: () => std({ color: 0x151516, rough: 0.55 }),
  plasticGray: () => std({ color: 0x6b6e73, rough: 0.55 }),
  plasticWhite: () => std({ color: 0xeeeeea, rough: 0.45 }),
  rubberBlack: () => std({ color: 0x0e0e0e, rough: 0.92 }),                    // tyres, bumper plates, grips
  ebony: () => std({ color: 0x030303, rough: 0.45, metal: 0, specularIntensity: 0.25, clearcoat: 1, clearcoatRoughness: 0.045 }),   // piano black polyester: near-black base, all the gloss in the clearcoat (4% Fresnel)
  ebonySatin: () => std({ color: 0x070707, rough: 0.38 }),
  ivory: () => std({ color: 0xf3efe4, rough: 0.22, clearcoat: 0.4, clearcoatRoughness: 0.2 }),
  feltRed: () => std({ color: 0x8a1420, rough: 1, sheen: 0.6, sheenColor: 0xb03040, sheenRoughness: 0.7 }),
  castGold: () => std({ color: 0xb08a3c, rough: 0.42, metal: 1 }),             // piano plate (bronze-gold lacquer)
  water: () => std({ color: 0x9fd4e8, rough: 0.04, transparent: true, opacity: 0.72, envMapIntensity: 1.5 }),
  light: () => std({ color: 0xffffff, emissive: 0xfff1dc, emissiveIntensity: 3.2, rough: 1 }),         // recessed can lens (warm)
  lightCool: () => std({ color: 0xffffff, emissive: 0xf4f8ff, emissiveIntensity: 3.2, rough: 1 }),     // shop LED
  lightRed: () => std({ color: 0xff2a1a, emissive: 0xff2010, emissiveIntensity: 2.6, rough: 0.6 }),    // red light therapy LEDs
  flame: () => std({ color: 0xff7a1a, emissive: 0xff6a10, emissiveIntensity: 2.4, rough: 1 }),
  // --- outdoors -------------------------------------------------------------------------------------------------------
  lawn: () => std({ tex: 'leafy_grass', tile: 9, color: 0x9fb07a, rough: 1, normal: 1 }),
  forestFloor: () => std({ tex: 'forest_leaves_02', tile: 10, color: 0xa8a090, rough: 1 }),
  trailDirt: () => std({ tex: 'stony_dirt_path', tile: 6, color: 0xb9ad98, rough: 1 }),
  asphalt: () => std({ tex: 'asphalt_02', tile: 8, color: 0x8a8a8c, rough: 0.95 }),
  pavement: () => std({ tex: 'concrete_pavement', tile: 8, color: 0xd8d6d0, rough: 0.9 }),
  bark: () => std({ tex: 'bark_brown_02', tile: 3, color: 0xb0a698, rough: 1 }),
  barkPine: () => std({ tex: 'pine_bark', tile: 3, color: 0xa89888, rough: 1 }),
  diamondPlate: () => std({ tex: 'metal_plate', tile: 1.5, useDiff: false, color: 0x9a9da2, rough: 0.6, metal: 0.9, ao: 0.3 }),
};

/** Shared named material. */
export function M(name) {
  if (!cache.has(name)) { const f = DEF[name]; if (!f) throw new Error('unknown material: ' + name); const m = f(); m.name = name; cache.set(name, m); }
  return cache.get(name);
}
/** One-off flat colour (cached). M.paint(0x223344, { rough:0.5, metal:0, clearcoat:1, emissive:0x.., emissiveIntensity }) */
M.paint = (color, o = {}) => { const k = 'p|' + color + '|' + JSON.stringify(o); if (!cache.has(k)) { const m = std(Object.assign({ color, rough: 0.6 }, o)); m.name = 'paint'; cache.set(k, m); } return cache.get(k); };
/** A named material re-tinted (cached clone that shares the textures). M.tint('leatherBlack', 0x442211, { rough:0.4 }) */
M.tint = (name, color, o = {}) => { const k = 't|' + name + '|' + color + '|' + JSON.stringify(o); if (!cache.has(k)) { const m = M(name).clone(); m.color.set(color);
  if (o.rough != null) m.roughness = o.rough; if (o.metal != null) m.metalness = o.metal; if (o.normal != null && m.normalScale) m.normalScale.setScalar(o.normal); if (o.sheenColor != null && m.sheenColor) m.sheenColor.set(o.sheenColor);
  m.name = name + '*'; cache.set(k, m); } return cache.get(k); };
/** A Poly Haven texture set at a custom tile size / tint: M.tex('walnut_veneer', { tile:2, color, rough, rotate }) */
M.tex = (id, o = {}) => { const k = 'x|' + id + '|' + JSON.stringify(o); if (!cache.has(k)) { const m = std(Object.assign({ tex: id }, o)); m.name = id; cache.set(k, m); } return cache.get(k); };
/** High-gloss automotive paint. M.car(0x0a0a0a) or matte: M.car(0x111111, { matte:true }) */
M.car = (color, o = {}) => { const k = 'c|' + color + '|' + JSON.stringify(o); if (!cache.has(k)) { const m = std(o.matte ? { color, rough: 0.62, metal: 0.25, clearcoat: 0.15, clearcoatRoughness: 0.7 } : { color, rough: 0.32, metal: o.metal ?? 0.55, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.1 }); m.name = 'carpaint'; cache.set(k, m); } return cache.get(k); };
M.names = () => Object.keys(DEF);
M.proc = () => PROC;
export default M;

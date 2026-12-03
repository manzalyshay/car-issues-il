/**
 * Real-world scale for Sketchfab AR files.
 *
 * Sketchfab's automatic GLB/USDZ exports ignore real size: models come out anywhere from
 * centimetres to kilometres (its USDZ export squeezes every model to 1 cm - 3 m), some are
 * lying on their nose (length along the vertical axis) and some float above the floor.
 * AR viewers read glTF units as metres and USDZ by its metersPerUnit, so a car shows up as
 * a toy. This module measures the model from the GLB's own metadata and works out one
 * transform that, applied on top of the model, makes it upright, `targetLength` metres
 * long, centred and standing on the floor. The same transform is applied to:
 *   - the GLB (Android Scene Viewer): a new root node in the JSON chunk; the binary chunk
 *     streams through untouched.
 *   - the USDZ (iOS Quick Look): a small root layer, added as the package's first file, that
 *     sublayers Sketchfab's scene.usdc and overrides the /scene/Meshes scale Sketchfab uses
 *     for its own normalisation. Below /scene/Meshes the USDZ has the same node tree and
 *     units as the GLB.
 */

/** Typical length in metres per car_models.category. */
const LENGTH_BY_CATEGORY: Record<string, number> = {
  sedan: 4.7, suv: 4.6, hatchback: 4.2, pickup: 5.3, van: 4.9, coupe: 4.5, electric: 4.6,
};
export const DEFAULT_CAR_LENGTH_M = 4.5;
export function carLengthForCategory(category: string | null | undefined): number {
  return (category && LENGTH_BY_CATEGORY[category]) || DEFAULT_CAR_LENGTH_M;
}

// ---- glTF measurement -------------------------------------------------------------------

type Mat4 = number[]; // column-major, like glTF
interface GltfNode {
  matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[];
  mesh?: number; children?: number[]; name?: string;
}
interface Gltf {
  scene?: number;
  scenes?: { nodes?: number[] }[];
  nodes?: GltfNode[];
  meshes?: { primitives: { attributes: Record<string, number> }[] }[];
  accessors?: { min?: number[]; max?: number[] }[];
}

const IDENTITY: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

function mul(a: Mat4, b: Mat4): Mat4 {
  const o = new Array<number>(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return o;
}

function nodeMatrix(n: GltfNode): Mat4 {
  if (n.matrix?.length === 16) return n.matrix;
  const [tx, ty, tz] = n.translation ?? [0, 0, 0];
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = n.scale ?? [1, 1, 1];
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
}

function apply(m: Mat4, p: number[]): number[] {
  return [0, 1, 2].map(r => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
}

/** World-space bounding box of the default scene, from accessor min/max (no vertex reads). */
export function gltfBounds(g: Gltf): { min: number[]; max: number[] } | null {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const seen = new Set<number>();
  const walk = (i: number, parent: Mat4) => {
    const n = g.nodes?.[i];
    if (!n || seen.has(i)) return;
    seen.add(i);
    const m = mul(parent, nodeMatrix(n));
    if (n.mesh != null) {
      for (const prim of g.meshes?.[n.mesh]?.primitives ?? []) {
        const acc = g.accessors?.[prim.attributes.POSITION];
        if (!acc?.min || !acc.max) continue;
        for (const x of [acc.min[0], acc.max[0]]) for (const y of [acc.min[1], acc.max[1]]) for (const z of [acc.min[2], acc.max[2]]) {
          const p = apply(m, [x, y, z]);
          for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[k]); max[k] = Math.max(max[k], p[k]); }
        }
      }
    }
    for (const c of n.children ?? []) walk(c, m);
  };
  for (const r of g.scenes?.[g.scene ?? 0]?.nodes ?? []) walk(r, IDENTITY);
  return Number.isFinite(min[0]) ? { min, max } : null;
}

/** Transform applied on top of the model: translate * rotateX(rotateXDeg) * scale. */
export interface ArFit { scale: number; rotateXDeg: 0 | -90; translate: number[] }

export function computeFit(g: Gltf, targetLength: number): ArFit | null {
  const b = gltfBounds(g);
  if (!b) return null;
  const size = [0, 1, 2].map(k => b.max[k] - b.min[k]);
  // A car's longest side is its length. If that is the vertical (Y) axis the model was
  // exported Z-up without conversion: rotate -90 deg about X so Z becomes up (y' = z, z' = -y).
  const rotateXDeg: 0 | -90 = size[1] > size[0] && size[1] > size[2] ? -90 : 0;
  const lo = rotateXDeg ? [b.min[0], b.min[2], -b.max[1]] : b.min;
  const hi = rotateXDeg ? [b.max[0], b.max[2], -b.min[1]] : b.max;
  const length = Math.max(hi[0] - lo[0], hi[2] - lo[2]);
  if (!(length > 0)) return null;
  const scale = targetLength / length;
  // Centre on X/Z, bottom on the floor (y = 0).
  const translate = [-(lo[0] + hi[0]) / 2 * scale, -lo[1] * scale, -(lo[2] + hi[2]) / 2 * scale];
  return { scale, rotateXDeg, translate };
}

// ---- GLB ----------------------------------------------------------------------------------

const GLB_MAGIC = 0x46546c67; // "glTF"
const CHUNK_JSON = 0x4e4f534a;

function jsonChunkBytes(g: unknown): Uint8Array {
  let text = JSON.stringify(g);
  while (text.length % 4) text += ' ';
  return new TextEncoder().encode(text);
}

function readGlbHeader(head: Uint8Array): { total: number; jsonLength: number } {
  const v = new DataView(head.buffer, head.byteOffset, 20);
  if (v.getUint32(0, true) !== GLB_MAGIC || v.getUint32(16, true) !== CHUNK_JSON) throw new Error('not a GLB');
  return { total: v.getUint32(8, true), jsonLength: v.getUint32(12, true) };
}

/** The glTF JSON of a remote GLB, read with two Range requests instead of the whole file. */
export async function fetchGlbJson(url: string): Promise<Gltf> {
  const r1 = await fetch(url, { headers: { Range: 'bytes=0-19' } });
  const head = new Uint8Array(await r1.arrayBuffer()).slice(0, 20);
  const { jsonLength } = readGlbHeader(head);
  const r2 = await fetch(url, { headers: { Range: `bytes=20-${19 + jsonLength}` } });
  const json = new Uint8Array(await r2.arrayBuffer());
  if (json.length < jsonLength) throw new Error('GLB JSON range not honoured');
  return JSON.parse(new TextDecoder().decode(json.subarray(0, jsonLength)));
}

/**
 * Streams a GLB with the real-world fit applied as a new root node. Only the JSON chunk is
 * held in memory; the binary chunk passes through as it arrives.
 */
export async function scaleGlbStream(
  body: ReadableStream<Uint8Array>, targetLength: number,
): Promise<{ stream: ReadableStream<Uint8Array>; length: number }> {
  const reader = body.getReader();
  let buf = new Uint8Array(0);
  const need = async (n: number) => {
    while (buf.length < n) {
      const { done, value } = await reader.read();
      if (done) throw new Error('GLB ended early');
      const next = new Uint8Array(buf.length + value.length);
      next.set(buf); next.set(value, buf.length); buf = next;
    }
  };
  await need(20);
  const { total, jsonLength } = readGlbHeader(buf);
  await need(20 + jsonLength);
  const g = JSON.parse(new TextDecoder().decode(buf.subarray(20, 20 + jsonLength))) as Gltf & { nodes: GltfNode[]; scenes: { nodes?: number[] }[] };

  const fit = computeFit(g, targetLength);
  if (fit) {
    const sceneIdx = g.scene ?? 0;
    const s = Math.SQRT1_2;
    g.nodes.push({
      name: 'carissues_ar_fit',
      translation: fit.translate,
      rotation: fit.rotateXDeg ? [-s, 0, 0, s] : [0, 0, 0, 1],
      scale: [fit.scale, fit.scale, fit.scale],
      children: g.scenes[sceneIdx].nodes ?? [],
    });
    g.scenes[sceneIdx].nodes = [g.nodes.length - 1];
  }
  const json = jsonChunkBytes(g);
  const length = total - jsonLength + json.length;
  const head = new Uint8Array(20);
  const hv = new DataView(head.buffer);
  hv.setUint32(0, GLB_MAGIC, true); hv.setUint32(4, 2, true); hv.setUint32(8, length, true);
  hv.setUint32(12, json.length, true); hv.setUint32(16, CHUNK_JSON, true);
  const rest = buf.subarray(20 + jsonLength);

  let sentHead = false;
  const stream = new ReadableStream<Uint8Array>({
    async pull(ctrl) {
      if (!sentHead) {
        sentHead = true;
        ctrl.enqueue(head); ctrl.enqueue(json);
        if (rest.length) ctrl.enqueue(rest);
        return;
      }
      const { done, value } = await reader.read();
      if (done) ctrl.close(); else ctrl.enqueue(value);
    },
    cancel(reason) { return reader.cancel(reason); },
  });
  return { stream, length };
}

// ---- USDZ ---------------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of data) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const f = (n: number) => Number(n.toPrecision(9)).toString();

function rootLayer(fit: ArFit, sceneFile: string): string {
  // Sketchfab's USDZ is in centimetres (metersPerUnit 0.01) and /scene/Meshes holds its own
  // normalisation scale; replacing that op with ours gives the same result as the GLB.
  const cm = (m: number) => f(m * 100);
  return `#usda 1.0
(
    defaultPrim = "scene"
    metersPerUnit = 0.01
    upAxis = "Y"
    subLayers = [@${sceneFile}@]
)

over "scene"
{
    over "Meshes"
    {
        double3 xformOp:translate:arFit = (${fit.translate.map(cm).join(', ')})
        float xformOp:rotateX:arFit = ${fit.rotateXDeg}
        float3 xformOp:scale = (${cm(fit.scale)}, ${cm(fit.scale)}, ${cm(fit.scale)})
        uniform token[] xformOpOrder = ["xformOp:translate:arFit", "xformOp:rotateX:arFit", "xformOp:scale"]
    }
}
`;
}

/**
 * Returns a new USDZ whose first file (the root layer Quick Look opens) applies the fit on
 * top of the original package's first .usdc. The original entries are copied byte for byte;
 * the new entry is padded to a multiple of 64 bytes so their 64-byte data alignment, which
 * USDZ requires, still holds.
 */
export function scaleUsdz(src: Uint8Array, fit: ArFit): Uint8Array<ArrayBuffer> {
  const v = new DataView(src.buffer, src.byteOffset, src.byteLength);
  let eocd = -1;
  for (let i = src.length - 22; i >= Math.max(0, src.length - 65557); i--) {
    if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('USDZ: no end of central directory');
  const entries = v.getUint16(eocd + 10, true);
  const cdSize = v.getUint32(eocd + 12, true);
  const cdOffset = v.getUint32(eocd + 16, true);

  // Name of the original root layer: the first entry in the central directory.
  const nameLen = v.getUint16(cdOffset + 28, true);
  const sceneFile = new TextDecoder().decode(src.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
  if (!/\.usdc?$/.test(sceneFile)) throw new Error(`USDZ: unexpected first file ${sceneFile}`);

  const name = new TextEncoder().encode('carissues_ar_root.usda');
  let text = rootLayer(fit, sceneFile);
  const header = 30 + name.length;
  const extra = (64 - ((header + 4) % 64)) % 64 + 4; // data starts on a 64-byte boundary
  while ((header + extra + new TextEncoder().encode(text).length) % 64) text += '\n';
  const data = new TextEncoder().encode(text);
  const crc = crc32(data);
  const entrySize = header + extra + data.length;

  const local = new Uint8Array(entrySize);
  const lv = new DataView(local.buffer);
  lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); // version needed
  lv.setUint32(14, crc, true); lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true);
  lv.setUint16(26, name.length, true); lv.setUint16(28, extra, true);
  local.set(name, 30);
  lv.setUint16(30 + name.length, 0x1986, true); // padding extra field, as usdzip writes
  lv.setUint16(32 + name.length, extra - 4, true);
  local.set(data, header + extra);

  const cdEntry = new Uint8Array(46 + name.length);
  const cv = new DataView(cdEntry.buffer);
  cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
  cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
  cv.setUint16(28, name.length, true); cv.setUint32(42, 0, true);
  cdEntry.set(name, 46);

  // Original central directory with every local-header offset moved by entrySize.
  const cd = src.slice(cdOffset, cdOffset + cdSize);
  const dv = new DataView(cd.buffer);
  for (let p = 0, i = 0; i < entries; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('USDZ: bad central directory');
    dv.setUint32(p + 42, dv.getUint32(p + 42, true) + entrySize, true);
    p += 46 + dv.getUint16(p + 28, true) + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
  }

  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries + 1, true); ev.setUint16(10, entries + 1, true);
  ev.setUint32(12, cdEntry.length + cdSize, true);
  ev.setUint32(16, entrySize + cdOffset, true);

  const out = new Uint8Array(entrySize + cdOffset + cdEntry.length + cdSize + 22);
  let o = 0;
  for (const part of [local, src.subarray(0, cdOffset), cdEntry, cd, end]) { out.set(part, o); o += part.length; }
  return out;
}

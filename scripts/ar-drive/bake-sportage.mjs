// Prepares a Sketchfab GLB for the "drive this car" AR page (/ar-drive): real length in metres,
// front towards +z, one mesh per material, and each wheel a node of its own (wheel_fl/fr/rl/rr)
// centred on its hub so it can spin and steer. Written for one file; see README.md here.
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds, flatten, joinPrimitives, transformPrimitive, weld, prune, dedup, meshopt, unpartition } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

const [src, out] = process.argv.slice(2);
const LENGTH_M = 4.45; // Kia Sportage (SL): 4,440-4,450 mm
const WHEELS = { fl: [1, 1], fr: [-1, 1], rl: [1, -1], rr: [-1, -1] }; // sign of x, z; front is +z
// Colours the Sketchfab export leaves flat: [metalness, roughness]
const FINISH = { Body_1: [0.1, 0.28], DoorFrRigh_6: [0.1, 0.28], window_glass: [0.2, 0.08], Zchrome_matte1: [0.8, 0.35], chrome_shiny: [0.95, 0.15], Zchrome_matte_DARK: [0.5, 0.45], Glass_lights: [0.3, 0.1], Translucent_Glass_Gray: [0.1, 0.15] };

await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(src);
const root = doc.getRoot(), scene = root.getDefaultScene() ?? root.listScenes()[0];
const nodes = root.listNodes().filter(n => n.getMesh());

// The tyres (material "Wheel") locate the wheels; anything inside a tyre's box turns with it.
const tyres = {};
for (const n of nodes) if (n.getMesh().listPrimitives()[0].getMaterial()?.getName() === 'Wheel') {
  const b = getBounds(n), sx = Math.sign(b.min[0] + b.max[0]), sz = Math.sign(b.min[2] + b.max[2]);
  const k = Object.keys(WHEELS).find(k => WHEELS[k][0] === sx && WHEELS[k][1] === sz);
  tyres[k] = b;
}
if (Object.keys(tyres).length !== 4) throw new Error('expected 4 tyres');
const inside = (b, t) => [0, 1, 2].every(i => b.min[i] >= t.min[i] - 0.06 * (i === 0) - 0.005 && b.max[i] <= t.max[i] + 0.06 * (i === 0) + 0.005);

const groups = { body: new Map() }; for (const k in WHEELS) groups[k] = new Map();
for (const n of nodes) {
  const b = getBounds(n), key = Object.keys(tyres).find(k => inside(b, tyres[k])) ?? 'body', m = n.getWorldMatrix();
  for (const p of n.getMesh().listPrimitives()) {
    if (p.getMode() !== 4) continue; // edge lines from SketchUp
    const c = p.clone();
    for (const s of c.listSemantics()) {
      if (s !== 'POSITION' && s !== 'NORMAL' && !(s === 'TEXCOORD_0' && c.getMaterial()?.getBaseColorTexture())) c.setAttribute(s, null);
      else c.setAttribute(s, c.getAttribute(s).clone());
    }
    if (c.getIndices()) c.setIndices(c.getIndices().clone());
    transformPrimitive(c, m);
    const mat = c.getMaterial(), list = groups[key].get(mat) ?? groups[key].set(mat, []).get(mat); list.push(c);
  }
}
const all = getBounds(scene), s = LENGTH_M / (all.max[2] - all.min[2]);
const car = doc.createNode('car').setScale([s, s, s]);
for (const key in groups) {
  const mesh = doc.createMesh(key), node = doc.createNode(key === 'body' ? 'body' : `wheel_${key}`)
    // The mesh hangs on a child: quantization moves the mesh's own node, and the wheel node
    // must stay at the hub so the viewer can spin and steer it.
    .addChild(doc.createNode(`${key}_mesh`).setMesh(mesh));
  const c = key === 'body' ? [0, 0, 0] : [0, 1, 2].map(i => (tyres[key].min[i] + tyres[key].max[i]) / 2);
  for (const prims of groups[key].values()) {
    const p = prims.length > 1 ? joinPrimitives(prims) : prims[0];
    transformPrimitive(p, [1,0,0,0, 0,1,0,0, 0,0,1,0, -c[0], -c[1], -c[2], 1]);
    mesh.addPrimitive(p);
  }
  car.addChild(node.setTranslation(c));
}
for (const c of scene.listChildren()) scene.removeChild(c);
for (const n of nodes) n.dispose();
scene.addChild(car);
for (const m of root.listMaterials()) { const f = FINISH[m.getName()]; m.setMetallicFactor(f?.[0] ?? 0).setRoughnessFactor(f?.[1] ?? 0.7).setMetallicRoughnessTexture(null); }
await doc.transform(prune(), dedup(), weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }), unpartition());
await io.write(out, doc);
console.log(out, 'scale', s, Object.fromEntries(Object.entries(groups).map(([k, g]) => [k, g.size])), 'tyres', JSON.stringify(tyres));

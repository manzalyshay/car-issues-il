// Prepares a Sketchfab GLB for the "drive this car" AR page (/ar-drive): real length in metres,
// front towards +z, one mesh per material, and each wheel a node of its own (wheel_fl/fr/rl/rr)
// centred on its hub so it can spin and steer. Written for one file; see README.md here.
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds, joinPrimitives, transformPrimitive, weld, simplifyPrimitive, prune, dedup, meshopt, unpartition, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';

const [src, out] = process.argv.slice(2);
const LENGTH_M = 4.6; // the size the site's own AR file has
const WHEELS = { fl: [1, 1], fr: [-1, 1], rl: [1, -1], rr: [-1, -1] }; // sign of x, z; front is +z
const TYRE = 'tucsondummy_material_1';
const PAINT = 'tucsonMI_1402060001_008';
const DROP = /Engine|Suspension/; // under the bonnet and the floor, never seen here
// Glass that let light through with KHR_materials_transmission, which needs a second render of the
// scene and cannot see the camera image: plain see-through colours instead. [r, g, b, alpha]
const GLASS = { tucsonMI_Glass1: [0.02, 0.025, 0.03, 0.6], tucsonMI_Glass_012: [0.6, 0.65, 0.7, 0.2], tucsonMI_Glass_Light1: [0.3, 0.3, 0.32, 0.25], red_glass: [0.22, 0, 0, 0.7], oraange_glass: [0.7, 0.2, 0, 0.6] };

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(src);
const root = doc.getRoot(), scene = root.getDefaultScene() ?? root.listScenes()[0];
const nodes = root.listNodes().filter(n => n.getMesh());
const all = getBounds(scene), s = LENGTH_M / (all.max[2] - all.min[2]);
const mid = (b, i) => (b.min[i] + b.max[i]) / 2;

// The tyres locate the wheels. What shares a tyre's hub turns with it; the brake calipers, off
// centre, stay with the body.
const tyres = {};
for (const n of nodes) if (n.getMesh().listPrimitives()[0].getMaterial()?.getName() === TYRE) {
  const b = getBounds(n);
  tyres[Object.keys(WHEELS).find(k => WHEELS[k][0] === Math.sign(mid(b, 0)) && WHEELS[k][1] === Math.sign(mid(b, 2)))] = b;
}
if (Object.keys(tyres).length !== 4) throw new Error('expected 4 tyres');
const onHub = (b, t) => Math.abs(mid(b, 0) - mid(t, 0)) < 0.15 && [1, 2].every(i => Math.abs(mid(b, i) - mid(t, i)) < 0.03 && b.max[i] <= t.max[i] + 0.01);

const groups = { body: new Map() }; for (const k in WHEELS) groups[k] = new Map();
for (const n of nodes) {
  const b = getBounds(n), key = Object.keys(tyres).find(k => onHub(b, tyres[k])) ?? 'body', m = n.getWorldMatrix();
  for (const p of n.getMesh().listPrimitives()) {
    const mat = p.getMaterial();
    if (p.getMode() !== 4 || DROP.test(mat.getName())) continue;
    const c = p.clone();
    for (const name of c.listSemantics()) {
      if (name !== 'POSITION' && name !== 'NORMAL' && name !== 'TEXCOORD_0') c.setAttribute(name, null);
      else c.setAttribute(name, c.getAttribute(name).clone());
    }
    if (c.getIndices()) c.setIndices(c.getIndices().clone());
    transformPrimitive(c, m);
    (groups[key].get(mat) ?? groups[key].set(mat, []).get(mat)).push(c);
  }
}
const car = doc.createNode('car').setScale([s, s, s]);
for (const key in groups) {
  const mesh = doc.createMesh(key), node = doc.createNode(key === 'body' ? 'body' : `wheel_${key}`)
    // The mesh hangs on a child: quantization moves the mesh's own node, and the wheel node
    // must stay at the hub so the viewer can spin and steer it.
    .addChild(doc.createNode(`${key}_mesh`).setMesh(mesh));
  const c = key === 'body' ? [0, 0, 0] : [0, 1, 2].map(i => mid(tyres[key], i));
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
for (const m of root.listMaterials()) {
  m.setExtension('KHR_materials_transmission', null).setExtension('KHR_materials_specular', null);
  const g = GLASS[m.getName()];
  if (g) m.setAlphaMode('BLEND').setBaseColorFactor(g).setMetallicFactor(0).setRoughnessFactor(0.05);
}
await doc.transform(prune(), dedup(), weld());
// The paint keeps every triangle: reflections show the smallest dent.
for (const p of root.listMeshes().flatMap(m => m.listPrimitives())) {
  if (p.getMaterial().getName() !== PAINT) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: 0.25, error: 0.0006 });
}
await doc.transform(
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 80 }),
  prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }), unpartition(),
);
await io.write(out, doc);
const tris = root.listMeshes().flatMap(m => m.listPrimitives()).reduce((a, p) => a + p.getIndices().getCount() / 3, 0);
console.log(out, 'scale', s, 'triangles', tris, Object.fromEntries(Object.entries(groups).map(([k, g]) => [k, [...g.keys()].length])));

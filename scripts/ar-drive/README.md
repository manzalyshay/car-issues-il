# AR drive cars

`public/ar-drive/kia-sportage-2011.glb` is made from "Kia Sportage (SL 2011-2014)" by farhad.Guli
(https://sketchfab.com/3d-models/f15205a444fb42f7a2ebf6765a36026a), CC Attribution 4.0. Changes:
edge lines and unused data removed, parts merged by material, wheels split into their own nodes,
materials adjusted, scaled to 4.45 m, compressed (4 MB -> 0.9 MB).

The 2023 Sportage shown on the model page is CC BY-**NC**-SA, so it is not used here.

```bash
mkdir /tmp/bake && cd /tmp/bake && npm init -y
npm i @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions meshoptimizer
curl -o in.glb 'https://carissues.co.il/api/ar/f15205a444fb42f7a2ebf6765a36026a/model.glb?v=2'
cp <repo>/scripts/ar-drive/bake-sportage.mjs . && node bake-sportage.mjs in.glb kia-sportage-2011.glb
```

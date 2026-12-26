# AR drive cars

`public/ar-drive/hyundai-tucson-2025.glb` is made from "2025 Hyundai Tucson Plug-In Hybrid" by 007
(https://sketchfab.com/3d-models/d475600c7ede4ff1ad2c2e7315c869b8), CC Attribution 4.0, the model
shown on /cars/hyundai/tucson. Changes: engine and suspension removed, parts merged by material and
simplified, glass made plain see-through, wheels split into their own nodes, textures and geometry
compressed (23 MB -> 2 MB). `hyundai-tucson-2025.webp`, the picture on the entry card, is a render of it.

The Sportage shown on the site is CC BY-**NC**-SA, so it cannot be used here.

```bash
mkdir /tmp/bake && cd /tmp/bake && npm init -y
npm i @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions meshoptimizer sharp
curl -o in.glb 'https://carissues.co.il/api/ar/d475600c7ede4ff1ad2c2e7315c869b8/model.glb?v=2'
cp <repo>/scripts/ar-drive/bake-tucson.mjs . && node bake-tucson.mjs in.glb hyundai-tucson-2025.glb
```

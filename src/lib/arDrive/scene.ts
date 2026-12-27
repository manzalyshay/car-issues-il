import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { DriveCar } from './cars';
import { newDriveState, stepDrive, topSpeed, type DriveInput, type DriveState } from './driveModel';
import { blocked, findBay, furnitureFrom, inside, parkingScore, type Point, type Rect } from './obstacles';
import type { DriveSound } from './sound';
import type { Pose } from './tracker';

const STRIPE_H = 0.07; // barrier height, metres
const DROP_S = 0.55;   // the car drops onto the floor
const DAZED_S = 0.35;  // no throttle right after a bump, so the bounce shows

/** Black and yellow barrier tape. */
function stripes(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  x.fillStyle = '#ffd43b'; x.fillRect(0, 0, 64, 64);
  x.fillStyle = '#14181f';
  for (const o of [-64, 0]) { x.beginPath(); x.moveTo(o + 32, 64); x.lineTo(o + 64, 64); x.lineTo(o + 128, 0); x.lineTo(o + 96, 0); x.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

function parkingSign(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const x = c.getContext('2d')!;
  x.fillStyle = 'rgba(47,98,224,.55)'; x.fillRect(0, 0, 128, 256);
  x.strokeStyle = '#fff'; x.lineWidth = 10; x.strokeRect(5, 5, 118, 246);
  x.fillStyle = '#fff'; x.font = '800 84px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('P', 64, 132);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const easeOutBounce = (t: number) => {
  const n = 7.5625, d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
};

/** The floor, the car and its shadow. Used over the camera image (AR) and alone (plain 3D). */
export class DriveScene {
  readonly camera = new THREE.PerspectiveCamera(50, 1, 0.01, 200);
  readonly input: DriveInput = { throttle: 0, steer: 0 };
  /** car length on the floor, metres */
  length: number;
  placed = false;

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private root = new THREE.Group();
  private reticle: THREE.Mesh;
  private light = new THREE.DirectionalLight(0xffffff, 2);
  private wheels: { hub: THREE.Object3D; front: boolean }[] = [];
  private state: DriveState = newDriveState();
  private last = 0;
  private ray = new THREE.Raycaster();
  private floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private disposed = false;

  sound: DriveSound | null = null;
  onBump: (() => void) | null = null;
  onParked: ((r: { points: number; stars: 1 | 2 | 3 }) => void) | null = null;
  private things: { rect: Rect; view: THREE.Group }[] = [];
  private drag: { from: Point; to: Point; view: THREE.Group } | null = null;
  private tape = stripes();
  private bay: { rect: Rect; view: THREE.Mesh; seconds: number; bumps: number; still: number } | null = null;
  private body: THREE.Object3D | null = null;
  private rear: THREE.MeshStandardMaterial[] = [];
  private tilt = { pitch: 0, roll: 0 };
  private sincePlaced = 0;
  private sinceBump = 9;
  private sparks: THREE.Points;
  private sparkSpeed: number[] = [];

  constructor(
    private car: DriveCar,
    private ar: boolean,
    canvas: HTMLCanvasElement,
    width: number, height: number, length: number,
    context?: WebGLRenderingContext | WebGL2RenderingContext,
  ) {
    this.length = length;
    this.renderer = new THREE.WebGLRenderer({ canvas, context: context as WebGL2RenderingContext | undefined, antialias: true });
    this.renderer.autoClear = !ar; // in AR the camera image is already there
    this.renderer.shadowMap.enabled = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    if (ar) this.renderer.resetState();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();

    this.light.castShadow = true;
    this.light.shadow.mapSize.set(1024, 1024);
    this.light.shadow.radius = 6;
    this.scene.add(this.light, this.light.target);

    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.45, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.receiveShadow = true;
    this.scene.add(shadow);

    this.reticle = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.5, 48),
      new THREE.MeshBasicMaterial({ color: 0xffd43b, transparent: true, opacity: 0.9, depthTest: false }),
    );
    this.reticle.rotation.x = -Math.PI / 2;
    this.reticle.visible = false;
    this.scene.add(this.reticle);

    this.root.visible = false;
    this.scene.add(this.root);

    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(48), 3));
    this.sparks = new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xffd43b, transparent: true, depthWrite: false }));
    this.sparks.visible = this.sparks.frustumCulled = false;
    this.scene.add(this.sparks);

    if (!ar) {
      this.scene.background = new THREE.Color(0xdfe5ec);
      this.scene.fog = new THREE.Fog(0xdfe5ec, 2, 9);
      // Tiled floor, drawn first and without depth, so it never fights with the shadow plane.
      const tile = document.createElement('canvas');
      tile.width = tile.height = 128;
      const ctx = tile.getContext('2d')!;
      ctx.fillStyle = '#cfd8e2'; ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = '#c3cdd9'; ctx.fillRect(0, 0, 64, 64); ctx.fillRect(64, 64, 64, 64);
      const map = new THREE.CanvasTexture(tile);
      map.colorSpace = THREE.SRGBColorSpace;
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(250, 250); // 40 cm per repeat: 20 cm tiles
      map.anisotropy = 8;
      const tiles = new THREE.Mesh(new THREE.PlaneGeometry(100, 100), new THREE.MeshBasicMaterial({ map, depthTest: false, depthWrite: false }));
      tiles.rotation.x = -Math.PI / 2;
      tiles.renderOrder = -1;
      this.scene.add(tiles);
    }
    this.resize(width, height);
  }

  async load(): Promise<void> {
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(this.car.file);
    if (this.disposed) return;
    gltf.scene.traverse(o => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
      if (o.name === 'body') this.body = o;
      const m = /^wheel_([fr])[lr]$/.exec(o.name);
      if (m) { o.rotation.order = 'YXZ'; this.wheels.push({ hub: o, front: m[1] === 'f' }); }
    });
    gltf.scene.traverse(o => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m?.name === this.car.lamps.rear && !this.rear.includes(m)) { m.emissive.set(0xff1a10); this.rear.push(m); }
      if (m?.name === this.car.lamps.front) { m.emissive.set(0xfff4dc); m.emissiveIntensity = 0.7; }
    });
    this.root.add(gltf.scene);
  }

  resize(width: number, height: number) {
    this.renderer.setSize(width, height, false);
    if (!this.ar) { this.camera.aspect = width / height; this.camera.updateProjectionMatrix(); }
  }

  setPose(p: Pose) {
    this.camera.position.copy(p.position as THREE.Vector3);
    this.camera.quaternion.copy(p.rotation as THREE.Quaternion);
    this.camera.projectionMatrix.fromArray(p.projection as number[]);
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
    this.camera.updateMatrixWorld(true);
  }

  /** Floor point under a screen position (-1..1 each way), null above the horizon or too far to see the car. */
  private floorPoint(x: number, y: number): THREE.Vector3 | null {
    this.ray.setFromCamera(new THREE.Vector2(x, y), this.camera);
    const hit = this.ray.ray.intersectPlane(this.floor, new THREE.Vector3());
    return hit && hit.distanceTo(this.camera.position) < Math.max(3.5, this.length * 3) ? hit : null;
  }

  /** Put the car on the floor there, side-on to the viewer. */
  place(x: number, y: number): boolean {
    const p = this.floorPoint(x, y);
    if (!p) return false;
    const away = Math.atan2(p.x - this.camera.position.x, p.z - this.camera.position.z);
    this.state = newDriveState(p.x, p.z, away + Math.PI * 0.6);
    this.placed = true;
    this.sincePlaced = 0;
    this.sinceBump = 9;
    this.tilt = { pitch: 0, roll: 0 };
    return true;
  }

  /** The car's outline at a given state. */
  private outline(s: DriveState): Rect {
    return { x: s.x, z: s.z, heading: s.heading, hw: (this.length * this.car.width) / this.car.length / 2, hl: this.length / 2 };
  }

  /** Tape around a piece of furniture. */
  private barrier(r: Rect): THREE.Group {
    const g = new THREE.Group();
    const side = new THREE.MeshBasicMaterial({ map: this.tape, side: THREE.DoubleSide });
    for (const [len, x, z, turn] of [[r.hw * 2, 0, r.hl, 0], [r.hw * 2, 0, -r.hl, 0], [r.hl * 2, r.hw, 0, Math.PI / 2], [r.hl * 2, -r.hw, 0, Math.PI / 2]]) {
      const plane = new THREE.PlaneGeometry(len, STRIPE_H), uv = plane.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * Math.max(1, Math.round(len / STRIPE_H)));
      const m = new THREE.Mesh(plane, side);
      m.position.set(x, STRIPE_H / 2, z);
      m.rotation.y = turn;
      m.castShadow = true;
      g.add(m);
    }
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(r.hw * 2, r.hl * 2), new THREE.MeshBasicMaterial({ color: 0xffd43b, transparent: true, opacity: 0.18, depthWrite: false }));
    fill.rotation.x = -Math.PI / 2;
    fill.position.y = 0.002;
    g.add(fill);
    g.position.set(r.x, 0, r.z);
    g.rotation.y = r.heading;
    this.scene.add(g);
    return g;
  }

  private remove(o: THREE.Object3D) {
    this.scene.remove(o);
    o.traverse(c => { const m = c as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
  }

  get furniture(): number { return this.things.length; }

  /** Mark furniture: a finger along its front edge on the floor. Screen positions as in place(). */
  markStart(x: number, y: number): boolean {
    this.markCancel();
    const p = this.floorPoint(x, y);
    if (!p) return false;
    this.drag = { from: p, to: p, view: this.barrier(furnitureFrom(p, p, this.camera.position)) };
    return true;
  }
  markMove(x: number, y: number) {
    const p = this.drag && this.floorPoint(x, y);
    if (!p || !this.drag) return;
    this.drag.to = p;
    this.remove(this.drag.view);
    this.drag.view = this.barrier(furnitureFrom(this.drag.from, p, this.camera.position));
  }
  markEnd() {
    if (!this.drag) return;
    this.things.push({ rect: furnitureFrom(this.drag.from, this.drag.to, this.camera.position), view: this.drag.view });
    this.drag = null;
  }
  markCancel() { if (this.drag) this.remove(this.drag.view); this.drag = null; }
  markUndo() { const t = this.things.pop(); if (t) this.remove(t.view); }

  /** Put a parking bay where the visitor is looking. False when there is no room for one. */
  startParking(): boolean {
    this.stopParking();
    const eye = this.camera.position, far = Math.max(3.5, this.length * 6), v = new THREE.Vector3();
    // On screen now, and above the buttons.
    const seen = (p: Point) => {
      if (Math.hypot(p.x - eye.x, p.z - eye.z) > far) return false;
      v.set(p.x, 0, p.z).applyMatrix4(this.camera.matrixWorldInverse);
      if (v.z > -0.01) return false;
      v.applyMatrix4(this.camera.projectionMatrix);
      return Math.abs(v.x) < 0.7 && v.y > -0.3 && v.y < 0.75;
    };
    const rect = findBay(this.outline(this.state), this.things.map(t => t.rect), seen);
    if (!rect) return false;
    const view = new THREE.Mesh(new THREE.PlaneGeometry(rect.hw * 2, rect.hl * 2), new THREE.MeshBasicMaterial({ map: parkingSign(), transparent: true, depthWrite: false }));
    view.rotation.set(-Math.PI / 2, 0, rect.heading);
    view.position.set(rect.x, 0.003, rect.z);
    this.scene.add(view);
    this.bay = { rect, view, seconds: 0, bumps: 0, still: 0 };
    return true;
  }
  stopParking() {
    if (!this.bay) return;
    (this.bay.view.material as THREE.MeshBasicMaterial).map?.dispose();
    this.remove(this.bay.view);
    this.bay = null;
  }
  get parkingSeconds(): number | null { return this.bay && this.bay.seconds; }

  private bump(at: DriveState, direction: number) {
    this.sinceBump = 0;
    if (this.bay) this.bay.bumps++;
    const nose = this.length / 2 * direction, p = this.sparks.geometry.attributes.position as THREE.BufferAttribute;
    this.sparkSpeed = [];
    for (let i = 0; i < p.count; i++) {
      p.setXYZ(i, at.x + Math.sin(at.heading) * nose, this.length * 0.15, at.z + Math.cos(at.heading) * nose);
      const a = Math.random() * Math.PI * 2, v = this.length * (1 + Math.random() * 2);
      this.sparkSpeed.push(Math.cos(a) * v, this.length * (2 + Math.random() * 3), Math.sin(a) * v);
    }
    (this.sparks.material as THREE.PointsMaterial).size = this.length * 0.05;
    this.sound?.bump();
    this.onBump?.();
  }

  /** One step of driving, with everything the car can hit. */
  private drive(raw: number) {
    const dt = Math.min(raw, 0.05), k = this.length / this.car.length;
    const size = { length: this.length, wheelbase: this.car.wheelbase * k, wheelRadius: this.car.wheelRadius * k };
    const top = topSpeed(size), before = this.state, landed = this.sincePlaced >= DROP_S;
    if (this.sincePlaced < DROP_S * 0.36 && this.sincePlaced + dt >= DROP_S * 0.36) this.sound?.land();
    this.sincePlaced += dt; this.sinceBump += dt;
    const gas = landed && this.sinceBump > DAZED_S ? this.input.throttle : 0;
    let next = stepDrive(before, { throttle: gas, steer: this.input.steer }, size, dt);
    if (this.things.length && blocked(this.outline(before), this.outline(next), this.things.map(t => t.rect))) {
      const hard = Math.abs(next.speed) > top * 0.2 && this.sinceBump > DAZED_S;
      if (hard) this.bump(before, Math.sign(next.speed));
      next = { ...before, steer: next.steer, speed: hard ? -next.speed * 0.45 : 0 };
    }
    this.state = next;

    // The body leans on its springs, and shakes after a bump.
    const ease = 1 - Math.exp(-9 * dt), pull = dt ? (next.speed - before.speed) / dt / top : 0;
    const turn = (next.speed / size.wheelbase) * Math.tan(next.steer) * (next.speed / top);
    this.tilt.pitch += (THREE.MathUtils.clamp(-pull * 0.014, -0.05, 0.05) - this.tilt.pitch) * ease;
    this.tilt.roll += (THREE.MathUtils.clamp(-turn * 0.025, -0.06, 0.06) - this.tilt.roll) * ease;
    const shake = this.sinceBump < 1 ? Math.sin(this.sinceBump * 38) * 0.05 * Math.exp(-5 * this.sinceBump) : 0;
    this.body?.rotation.set(this.tilt.pitch + shake, 0, this.tilt.roll + shake * 0.6);

    const braking = Math.abs(gas) < 0.05 || gas * next.speed < 0;
    for (const m of this.rear) m.emissiveIntensity = braking ? 1.6 : 0.25;
    this.sound?.run(landed, Math.abs(next.speed) / top, Math.abs(gas));

    const p = this.sparks.geometry.attributes.position as THREE.BufferAttribute;
    this.sparks.visible = this.sinceBump < 0.6 && this.sparkSpeed.length > 0;
    if (this.sparks.visible) {
      for (let i = 0; i < p.count; i++) {
        const v = this.sparkSpeed;
        v[i * 3 + 1] -= this.length * 14 * dt;
        p.setXYZ(i, p.getX(i) + v[i * 3] * dt, Math.max(0, p.getY(i) + v[i * 3 + 1] * dt), p.getZ(i) + v[i * 3 + 2] * dt);
      }
      p.needsUpdate = true;
      (this.sparks.material as THREE.PointsMaterial).opacity = 1 - this.sinceBump / 0.6;
    }

    const b = this.bay;
    if (b) {
      b.seconds += Math.min(raw, 1);
      b.still = Math.abs(next.speed) < top * 0.03 && inside(this.outline(next), b.rect) ? b.still + dt : 0;
      if (b.still > 0.5) {
        const result = parkingScore(b.seconds, b.bumps);
        this.stopParking();
        this.sound?.win();
        this.onParked?.(result);
      }
    }
  }

  frame(now: number) {
    const dt = this.last ? (now - this.last) / 1000 : 0;
    this.last = now;
    const k = this.length / this.car.length;
    if (this.placed) {
      this.drive(dt);
      const s = this.state;
      this.root.position.set(s.x, this.length * 0.6 * (1 - easeOutBounce(Math.min(1, this.sincePlaced / DROP_S))), s.z);
      this.root.rotation.y = s.heading;
      this.root.scale.setScalar(k);
      for (const w of this.wheels) w.hub.rotation.set(s.spin, w.front ? -s.steer : 0, 0);

      const r = this.length;
      this.light.target.position.set(s.x, 0, s.z);
      this.light.position.set(s.x + r * 0.8, r * 2.5, s.z + r * 0.5);
      const cam = this.light.shadow.camera;
      if (cam.right !== r) {
        cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = r * 0.1; cam.far = r * 5;
        this.light.shadow.normalBias = r * 0.004;
        cam.updateProjectionMatrix();
      }
      if (!this.ar) this.chase(dt);
    } else {
      this.sound?.run(false, 0, 0);
      this.sparks.visible = false;
    }
    this.root.visible = this.placed;
    const aim = this.placed ? null : this.floorPoint(0, 0);
    this.reticle.visible = !!aim;
    if (aim) { this.reticle.position.copy(aim); this.reticle.scale.setScalar(this.length); }

    if (this.ar) { this.renderer.resetState(); this.renderer.clearDepth(); } // the engine draws in the same context
    this.renderer.render(this.scene, this.camera);
    if (this.ar) this.renderer.resetState();
  }

  /** Plain 3D: follow the car from behind and above. */
  private chase(dt: number) {
    const { x, z, heading } = this.state, d = this.length * 2.6;
    const goal = new THREE.Vector3(x - Math.sin(heading) * d, d * 0.55, z - Math.cos(heading) * d);
    this.camera.position.lerp(goal, dt ? 1 - Math.exp(-3 * dt) : 1);
    this.camera.lookAt(x, this.length * 0.15, z);
    this.camera.updateMatrixWorld(true);
  }

  /** For checks: where the car is now. */
  get car3(): Readonly<DriveState> { return this.state; }

  dispose() {
    this.disposed = true;
    this.renderer.dispose();
  }
}

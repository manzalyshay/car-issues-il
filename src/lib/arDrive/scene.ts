import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { DriveCar } from './cars';
import { newDriveState, stepDrive, topSpeed, type DriveInput, type DriveState } from './driveModel';
import { findBay, inside, parkingScore, type Point, type Rect } from './parking';
import type { DriveSound } from './sound';
import type { Pose } from './tracker';

const DROP_S = 0.55;   // the car drops onto the floor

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
  onParked: ((r: { points: number; stars: 1 | 2 | 3 }) => void) | null = null;
  private bay: { rect: Rect; view: THREE.Mesh; seconds: number; still: number } | null = null;
  private body: THREE.Object3D | null = null;
  private rear: THREE.MeshStandardMaterial[] = [];
  private tilt = { pitch: 0, roll: 0 };
  private sincePlaced = 0;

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
    this.tilt = { pitch: 0, roll: 0 };
    return true;
  }

  /** The car's outline at a given state. */
  private outline(s: DriveState): Rect {
    return { x: s.x, z: s.z, heading: s.heading, hw: (this.length * this.car.width) / this.car.length / 2, hl: this.length / 2 };
  }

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
    const rect = findBay(this.outline(this.state), seen);
    if (!rect) return false;
    const view = new THREE.Mesh(new THREE.PlaneGeometry(rect.hw * 2, rect.hl * 2), new THREE.MeshBasicMaterial({ map: parkingSign(), transparent: true, depthWrite: false }));
    view.rotation.set(-Math.PI / 2, 0, rect.heading);
    view.position.set(rect.x, 0.003, rect.z);
    this.scene.add(view);
    this.bay = { rect, view, seconds: 0, still: 0 };
    return true;
  }
  stopParking() {
    if (!this.bay) return;
    (this.bay.view.material as THREE.MeshBasicMaterial).map?.dispose();
    this.scene.remove(this.bay.view);
    this.bay.view.geometry.dispose();
    (this.bay.view.material as THREE.MeshBasicMaterial).dispose();
    this.bay = null;
  }
  get parkingSeconds(): number | null { return this.bay && this.bay.seconds; }

  /** One step of driving. */
  private drive(raw: number) {
    const dt = Math.min(raw, 0.05), k = this.length / this.car.length;
    const size = { length: this.length, wheelbase: this.car.wheelbase * k, wheelRadius: this.car.wheelRadius * k };
    const top = topSpeed(size), before = this.state, landed = this.sincePlaced >= DROP_S;
    if (this.sincePlaced < DROP_S * 0.36 && this.sincePlaced + dt >= DROP_S * 0.36) this.sound?.land();
    this.sincePlaced += dt;
    const gas = landed ? this.input.throttle : 0;
    const next = stepDrive(before, { throttle: gas, steer: this.input.steer }, size, dt);
    this.state = next;

    // The body leans on its springs.
    const ease = 1 - Math.exp(-9 * dt), pull = dt ? (next.speed - before.speed) / dt / top : 0;
    const turn = (next.speed / size.wheelbase) * Math.tan(next.steer) * (next.speed / top);
    this.tilt.pitch += (THREE.MathUtils.clamp(-pull * 0.014, -0.05, 0.05) - this.tilt.pitch) * ease;
    this.tilt.roll += (THREE.MathUtils.clamp(-turn * 0.025, -0.06, 0.06) - this.tilt.roll) * ease;
    this.body?.rotation.set(this.tilt.pitch, 0, this.tilt.roll);

    const braking = Math.abs(gas) < 0.05 || gas * next.speed < 0;
    for (const m of this.rear) m.emissiveIntensity = braking ? 1.6 : 0.25;
    this.sound?.run(landed, Math.abs(next.speed) / top, Math.abs(gas));

    const b = this.bay;
    if (b) {
      b.seconds += Math.min(raw, 1);
      b.still = Math.abs(next.speed) < top * 0.03 && inside(this.outline(next), b.rect) ? b.still + dt : 0;
      if (b.still > 0.5) {
        const result = parkingScore(b.seconds);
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

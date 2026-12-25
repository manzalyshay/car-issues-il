import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { DriveCar } from './cars';
import { newDriveState, stepDrive, type DriveInput, type DriveState } from './driveModel';
import type { Pose } from './tracker';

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
      const m = /^wheel_([fr])[lr]$/.exec(o.name);
      if (m) { o.rotation.order = 'YXZ'; this.wheels.push({ hub: o, front: m[1] === 'f' }); }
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
    return true;
  }

  frame(now: number) {
    const dt = this.last ? (now - this.last) / 1000 : 0;
    this.last = now;
    const k = this.length / this.car.length;
    if (this.placed) {
      this.state = stepDrive(this.state, this.input, {
        length: this.length, wheelbase: this.car.wheelbase * k, wheelRadius: this.car.wheelRadius * k,
      }, dt);
      const s = this.state;
      this.root.position.set(s.x, 0, s.z);
      this.root.rotation.y = s.heading;
      this.root.scale.setScalar(k);
      for (const w of this.wheels) w.hub.rotation.set(s.spin, w.front ? -s.steer : 0, 0);

      const r = this.length;
      this.light.target.position.copy(this.root.position);
      this.light.position.set(s.x + r * 0.8, r * 2.5, s.z + r * 0.5);
      const cam = this.light.shadow.camera;
      if (cam.right !== r) {
        cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = r * 0.1; cam.far = r * 5;
        this.light.shadow.normalBias = r * 0.004;
        cam.updateProjectionMatrix();
      }
      if (!this.ar) this.chase(dt);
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

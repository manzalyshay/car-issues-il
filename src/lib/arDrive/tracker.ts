/**
 * World tracking for /ar-drive behind a small interface, so the engine can be replaced (native
 * WebXR, Variant Launch...) without touching the scene.
 *
 * Today's engine is the 8th Wall "XR engine" binary by Niantic Spatial. It runs on the camera
 * image and motion sensors, so it works in iPhone browsers, which have no WebXR AR. Closed
 * source, no updates promised, and its licence can be ended with 5 days' notice: keep it
 * replaceable, unmodified, and credited on screen (ENGINE_CREDIT).
 */
export interface Pose {
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number; w: number };
  /** column-major 4x4 projection matrix */
  projection: ArrayLike<number>;
}

export interface TrackerCallbacks {
  /** The camera runs; draw into this context, which already holds the camera image each frame. */
  onStart(gl: WebGLRenderingContext | WebGL2RenderingContext, width: number, height: number): void;
  onResize(width: number, height: number): void;
  onPose(pose: Pose): void;
  onRender(): void;
  onTracking(ok: boolean): void;
  onError(kind: 'camera' | 'engine', err?: unknown): void;
}

export interface Tracker { recenter(): void; stop(): void }

export const ENGINE_CREDIT = {
  text: 'XR Engine © 2026 Niantic Spatial, Inc.',
  licenseUrl: 'https://github.com/8thwall/engine/blob/main/LICENSE',
};

/** Height the phone is assumed to be held at. The engine puts the floor at y = 0 from it. */
export const START_HEIGHT_M = 1.4;

const ENGINE_URL = 'https://cdn.jsdelivr.net/npm/@8thwall/engine-binary@1.0.0/dist/xr.js';
const LOAD_TIMEOUT_MS = 60_000;

interface Reality { position?: Pose['position']; rotation?: Pose['rotation']; intrinsics?: ArrayLike<number> }
interface SizeArgs { canvasWidth: number; canvasHeight: number }
interface PipelineModule {
  name: string;
  onStart?(a: SizeArgs & { GLctx: WebGLRenderingContext }): void;
  onCanvasSizeChange?(a: SizeArgs): void;
  onUpdate?(a: { processCpuResult: { reality?: Reality } }): void;
  onRender?(): void;
  onCameraStatusChange?(a: { status: string }): void;
  onException?(err: unknown): void;
  listeners?: { event: string; process(e: { detail: { status: string } }): void }[];
}
interface XR8Api {
  addCameraPipelineModules(m: unknown[]): void;
  clearCameraPipelineModules(): void;
  run(o: { canvas: HTMLCanvasElement }): void;
  stop(): void;
  GlTextureRenderer: { pipelineModule(): unknown };
  XrController: {
    configure(o: { scale: 'responsive' | 'absolute' }): void;
    updateCameraProjectionMatrix(o: { origin: Pose['position']; facing: Pose['rotation'] }): void;
    recenter(): void;
    pipelineModule(): unknown;
  };
}
declare global { interface Window { XR8?: XR8Api } }

let loading: Promise<XR8Api> | null = null;

function loadEngine(): Promise<XR8Api> {
  if (window.XR8) return Promise.resolve(window.XR8);
  loading ??= new Promise<XR8Api>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = (why: string) => { loading = null; script.remove(); reject(new Error(why)); };
    const timer = setTimeout(() => fail('engine load timeout'), LOAD_TIMEOUT_MS);
    window.addEventListener('xrloaded', () => {
      clearTimeout(timer);
      if (window.XR8) resolve(window.XR8); else fail('engine missing');
    }, { once: true });
    script.src = ENGINE_URL;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.dataset.preloadChunks = 'slam';
    script.onerror = () => { clearTimeout(timer); fail('engine download failed'); };
    document.head.appendChild(script);
  });
  return loading;
}

type AskPermission = { requestPermission?: () => Promise<string> };

/** iPhone: motion sensors need permission, asked straight from a tap. True elsewhere. */
export async function askMotionPermission(): Promise<boolean> {
  const events = [
    typeof DeviceMotionEvent !== 'undefined' ? DeviceMotionEvent : null,
    typeof DeviceOrientationEvent !== 'undefined' ? DeviceOrientationEvent : null,
  ] as unknown as (AskPermission | null)[];
  const answers = await Promise.all(events.map(e => e?.requestPermission?.().catch(() => 'denied') ?? 'granted'));
  return answers.every(a => a === 'granted');
}

export async function startTracker(canvas: HTMLCanvasElement, cb: TrackerCallbacks, signal: AbortSignal): Promise<Tracker | null> {
  const XR8 = await loadEngine();
  if (signal.aborted) return null;

  const main: PipelineModule = {
    name: 'carissues-drive',
    onStart({ GLctx, canvasWidth, canvasHeight }) {
      cb.onStart(GLctx, canvasWidth, canvasHeight);
      XR8.XrController.updateCameraProjectionMatrix({
        origin: { x: 0, y: START_HEIGHT_M, z: 0 },
        facing: { w: 1, x: 0, y: 0, z: 0 },
      });
    },
    onCanvasSizeChange({ canvasWidth, canvasHeight }) { cb.onResize(canvasWidth, canvasHeight); },
    onUpdate({ processCpuResult }) {
      const r = processCpuResult.reality;
      if (r?.position && r.rotation && r.intrinsics) {
        cb.onPose({ position: r.position, rotation: r.rotation, projection: r.intrinsics });
      }
    },
    onRender() { cb.onRender(); },
    onCameraStatusChange({ status }) { if (status === 'failed') cb.onError('camera'); },
    onException(err) { cb.onError('engine', err); },
    listeners: [{ event: 'reality.trackingstatus', process: e => cb.onTracking(e.detail.status === 'NORMAL') }],
  };

  // 'responsive' starts at once; 'absolute' would ask the visitor to walk around first.
  XR8.XrController.configure({ scale: 'responsive' });
  XR8.addCameraPipelineModules([
    XR8.GlTextureRenderer.pipelineModule(), // the camera image, drawn first
    XR8.XrController.pipelineModule(),
    main,
  ]);
  XR8.run({ canvas });
  return {
    recenter: () => XR8.XrController.recenter(),
    stop: () => { XR8.stop(); XR8.clearCameraPipelineModules(); },
  };
}

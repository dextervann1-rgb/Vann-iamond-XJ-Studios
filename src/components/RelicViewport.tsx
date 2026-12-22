import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { FALLBACK_RENDER_URL, PRESETS } from '../data/presets';
import { RelicAudioEngine } from '../lib/audioEngine';
import { createPostPipeline, PostPipeline } from '../three/postProcessing';
import {
  buildRelicRig,
  INTERACTIVE_BLOCK_LAYER,
  RelicRig,
} from '../three/relicBuilder';
import {
  CameraAction,
  CameraPose,
  QualityTier,
  SpatialBlockId,
  ViewerSettings,
} from '../types/viewer';

export interface RelicViewportHandle {
  triggerCamera: (action: CameraAction) => void;
  setCameraPose: (pose: CameraPose) => void;
  getCameraPose: () => CameraPose;
  getCanvasElement: () => HTMLCanvasElement | null;
  capturePng: () => string | null;
  loadCustomGlb: (file: File) => Promise<{ ok: boolean; message: string }>;
  clearCustomGlb: () => void;
}

interface RelicViewportProps {
  settings: ViewerSettings;
  qualityTier: QualityTier;
  manualTierOverride: boolean;
  selectedBlock: SpatialBlockId | null;
  initialCameraPose: CameraPose | null;
  forceFallbackPreview: boolean;
  screensaverActive?: boolean;
  screensaverMotion?: boolean;
  audioEngine: RelicAudioEngine;
  onSelectBlock: (id: SpatialBlockId | null) => void;
  onUserOrbit: () => void;
  onStageProgress: (stage: { percent: number; label: string; done: boolean }) => void;
  onFirstFrame: (loadTimeMs: number, gpuInfo: { renderer: string; isSoftwareGl: boolean; recommendedTier: QualityTier }) => void;
  onFpsSample: (fpsAvg: number, fps1Low: number) => void;
  onAutoDegrade: (nextTier: QualityTier) => void;
  onTourProgress: (active: boolean, progress: number) => void;
  onErrorEvent: (code: 'WEBGL_UNAVAILABLE' | 'WEBGL_CONTEXT_LOST' | 'GLB_LOAD_FAIL' | 'LOW_FPS_DEGRADE', message: string) => void;
  onGlbTelemetry: (result: 'attempt' | 'success' | 'fallback') => void;
  onExitFallbackPreview: () => void;
}

const DEFAULT_TARGET = new THREE.Vector3(0, 2.15, 0);
const HERO_POS = new THREE.Vector3(2.22, 2.74, 4.92);
const HERO_TARGET = new THREE.Vector3(0, 2.18, 0);
const RESET_POS = new THREE.Vector3(2.65, 2.95, 5.75);
const FOCUS_POS = new THREE.Vector3(1.18, 2.58, 3.25);
const FOCUS_TARGET = new THREE.Vector3(0, 2.22, 0);
const DOLLY_START_POS = new THREE.Vector3(0.65, 3.35, 8.65);

// Module-scoped pre-allocated math helpers (Zero GC in animation loop)
const _tmpColor = new THREE.Color();
const _tmpTargetColor = new THREE.Color();
const _tmpVec = new THREE.Vector3();
const _tmpMatrix = new THREE.Matrix4();
const _tmpQuat = new THREE.Quaternion();
const _tmpScale = new THREE.Vector3();
const _tmpEuler = new THREE.Euler();
const _pointerNdc = new THREE.Vector2();

function detectGpuCapabilities(): {
  supported: boolean;
  rendererString: string;
  isSoftwareGl: boolean;
  recommendedTier: QualityTier;
} {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      return {
        supported: false,
        rendererString: 'WebGL Unavailable',
        isSoftwareGl: true,
        recommendedTier: 'lite',
      };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || 'Standard WebGL GPU');
    gl.getExtension('WEBGL_lose_context')?.loseContext();

    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    const isSmallScreen = typeof window !== 'undefined' && window.innerWidth < 768;
    const isIntegrated = /Intel|UHD|Iris|Mali|Adreno 6|Apple GPU/i.test(gpu);

    let recommendedTier: QualityTier = 'high';
    if (isSoftwareGl || isSmallScreen) {
      recommendedTier = 'lite';
    } else if (isIntegrated && window.innerWidth < 1180) {
      recommendedTier = 'balanced';
    }

    return {
      supported: true,
      rendererString: gpu,
      isSoftwareGl,
      recommendedTier,
    };
  } catch {
    return {
      supported: false,
      rendererString: 'WebGL Error',
      isSoftwareGl: true,
      recommendedTier: 'lite',
    };
  }
}

export const RelicViewport = forwardRef<RelicViewportHandle, RelicViewportProps>(
  function RelicViewport(props, ref) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [webglUnavailable, setWebglUnavailable] = useState(false);
    const [contextLost, setContextLost] = useState(false);
    const [fallbackImgError, setFallbackImgError] = useState(false);
    const [retrySeed, setRetrySeed] = useState(0);

    // Keep latest props in refs so WebGL scene never tears down on UI state changes
    const settingsRef = useRef(props.settings);
    settingsRef.current = props.settings;
    const qualityRef = useRef(props.qualityTier);
    qualityRef.current = props.qualityTier;
    const manualTierRef = useRef(props.manualTierOverride);
    manualTierRef.current = props.manualTierOverride;
    const selectedBlockRef = useRef(props.selectedBlock);
    selectedBlockRef.current = props.selectedBlock;
    const callbacksRef = useRef(props);
    callbacksRef.current = props;

    // Scene imperative internals
    const engineRef = useRef<{
      renderer: THREE.WebGLRenderer;
      scene: THREE.Scene;
      camera: THREE.PerspectiveCamera;
      controls: OrbitControls;
      rig: RelicRig;
      post: PostPipeline | null;
      isSoftwareGl: boolean;
      customGlbGroup: THREE.Group | null;
      applyQualityTier: (tier: QualityTier) => void;
      startCameraGlide: (pos: THREE.Vector3, target: THREE.Vector3) => void;
      startTour: () => void;
      renderNow: () => void;
    } | null>(null);

    const lastSpecimenRef = useRef(props.settings.specimenId);

    // Update specimen geometry cleanly when changed
    useEffect(() => {
      if (lastSpecimenRef.current !== props.settings.specimenId && engineRef.current) {
        engineRef.current.rig.setSpecimenGeometry(props.settings.specimenId);
        lastSpecimenRef.current = props.settings.specimenId;
      }
    }, [props.settings.specimenId]);

    // Apply quality tier changes dynamically without recreating WebGL context
    useEffect(() => {
      if (engineRef.current) {
        engineRef.current.applyQualityTier(props.qualityTier);
      }
    }, [props.qualityTier]);

    useImperativeHandle(ref, () => ({
      triggerCamera(action: CameraAction) {
        const eng = engineRef.current;
        if (!eng) return;
        if (action === 'hero') {
          eng.startCameraGlide(HERO_POS, HERO_TARGET);
        } else if (action === 'reset') {
          eng.startCameraGlide(RESET_POS, DEFAULT_TARGET);
        } else if (action === 'focus') {
          eng.startCameraGlide(FOCUS_POS, FOCUS_TARGET);
        } else if (action === 'dolly') {
          eng.camera.position.copy(DOLLY_START_POS);
          eng.startCameraGlide(HERO_POS, HERO_TARGET);
        } else if (action === 'tour') {
          eng.startTour();
        }
      },
      setCameraPose(pose: CameraPose) {
        const eng = engineRef.current;
        if (!eng) return;
        eng.startCameraGlide(
          new THREE.Vector3(...pose.position),
          new THREE.Vector3(...pose.target)
        );
      },
      getCameraPose(): CameraPose {
        const eng = engineRef.current;
        if (!eng) {
          return {
            position: [HERO_POS.x, HERO_POS.y, HERO_POS.z],
            target: [HERO_TARGET.x, HERO_TARGET.y, HERO_TARGET.z],
          };
        }
        return {
          position: [eng.camera.position.x, eng.camera.position.y, eng.camera.position.z],
          target: [eng.controls.target.x, eng.controls.target.y, eng.controls.target.z],
        };
      },
      getCanvasElement(): HTMLCanvasElement | null {
        return engineRef.current?.renderer.domElement ?? null;
      },
      capturePng(): string | null {
        const eng = engineRef.current;
        if (!eng) return null;
        try {
          // Render synchronously immediately before toDataURL so drawing buffer is crisp
          eng.renderNow();
          return eng.renderer.domElement.toDataURL('image/png', 1.0);
        } catch {
          return null;
        }
      },
      async loadCustomGlb(file: File): Promise<{ ok: boolean; message: string }> {
        const eng = engineRef.current;
        if (!eng) return { ok: false, message: '3D viewport is not active.' };
        callbacksRef.current.onGlbTelemetry('attempt');

        const loader = new GLTFLoader();
        const draco = new DRACOLoader();
        loader.setDRACOLoader(draco);

        const tryParse = async (buffer: ArrayBuffer): Promise<THREE.Group> => {
          return new Promise((resolve, reject) => {
            loader.parse(
              buffer,
              '',
              (gltf) => resolve(gltf.scene),
              (err) => reject(err)
            );
          });
        };

        try {
          const buffer = await file.arrayBuffer();
          // Cache in Cache API for instant return visits when supported
          if ('caches' in window) {
            try {
              const cache = await caches.open('richdiamond-relic-assets-v1');
              await cache.put(
                `/cached-relic/${encodeURIComponent(file.name)}`,
                new Response(buffer.slice(0), {
                  headers: { 'Content-Type': 'model/gltf-binary' },
                })
              );
            } catch {
              // Optional cache enhancement
            }
          }

          let loadedScene: THREE.Group;
          try {
            loadedScene = await tryParse(buffer.slice(0));
          } catch {
            // Phase 4: Retry once before falling back to procedural Relic
            loadedScene = await tryParse(buffer.slice(0));
          }

          // Normalize scale & center above pedestal
          const box = new THREE.Box3().setFromObject(loadedScene);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          const maxDim = Math.max(size.x, size.y, size.z, 0.001);
          const scale = 2.1 / maxDim;
          loadedScene.scale.setScalar(scale);
          loadedScene.position.set(
            -center.x * scale,
            2.22 - center.y * scale,
            -center.z * scale
          );

          if (eng.customGlbGroup) {
            eng.scene.remove(eng.customGlbGroup);
          }
          eng.customGlbGroup = loadedScene;
          eng.scene.add(loadedScene);
          eng.rig.diamondGroup.visible = false;
          draco.dispose();
          callbacksRef.current.onGlbTelemetry('success');
          return { ok: true, message: `Loaded ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB)` };
        } catch (err) {
          draco.dispose();
          eng.rig.diamondGroup.visible = true;
          callbacksRef.current.onGlbTelemetry('fallback');
          callbacksRef.current.onErrorEvent(
            'GLB_LOAD_FAIL',
            `GLB load failed after retry (${file.name}); restored cached procedural Relic.`
          );
          return {
            ok: false,
            message:
              err instanceof Error
                ? `Could not parse GLB after retry — showing procedural Relic.`
                : 'GLB fallback active.',
          };
        }
      },
      clearCustomGlb() {
        const eng = engineRef.current;
        if (!eng) return;
        if (eng.customGlbGroup) {
          eng.scene.remove(eng.customGlbGroup);
          eng.customGlbGroup = null;
        }
        eng.rig.diamondGroup.visible = true;
      },
    }));

    useEffect(() => {
      const mount = mountRef.current;
      if (!mount || props.forceFallbackPreview) return;

      const tStart = performance.now();
      callbacksRef.current.onStageProgress({
        percent: 24,
        label: 'Preparing Relic · Spatial Shell',
        done: false,
      });

      const caps = detectGpuCapabilities();
      if (!caps.supported) {
        setWebglUnavailable(true);
        callbacksRef.current.onErrorEvent(
          'WEBGL_UNAVAILABLE',
          'WebGL context unavailable on this device. Displaying studio 2D fallback.'
        );
        callbacksRef.current.onStageProgress({ percent: 100, label: 'Fallback Ready', done: true });
        return;
      }

      setWebglUnavailable(false);
      const isSoftwareGl = caps.isSoftwareGl;

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
          preserveDrawingBuffer: false,
        });
      } catch {
        setWebglUnavailable(true);
        callbacksRef.current.onErrorEvent(
          'WEBGL_UNAVAILABLE',
          'WebGLRenderer initialization failed. Displaying studio 2D fallback.'
        );
        callbacksRef.current.onStageProgress({ percent: 100, label: 'Fallback Ready', done: true });
        return;
      }

      const width = Math.max(1, mount.clientWidth);
      const height = Math.max(1, mount.clientHeight);
      renderer.setSize(width, height);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = settingsRef.current.exposure;
      renderer.shadowMap.enabled = !isSoftwareGl && qualityRef.current === 'high';
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      mount.innerHTML = '';
      mount.appendChild(renderer.domElement);

      const initialPreset = PRESETS[settingsRef.current.preset];
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(initialPreset.backgroundHex);
      const fog = new THREE.FogExp2(initialPreset.fogHex, initialPreset.fogDensity);
      scene.fog = fog;

      // Mandatory Studio Environment Reflection (RoomEnvironment on every device)
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envTarget.texture;
      pmremGenerator.dispose();

      const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 80);
      if (props.initialCameraPose) {
        camera.position.set(...props.initialCameraPose.position);
      } else {
        camera.position.copy(DOLLY_START_POS);
      }

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.copy(
        props.initialCameraPose
          ? new THREE.Vector3(...props.initialCameraPose.target)
          : HERO_TARGET
      );
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.06;
      controls.minDistance = 2.4;
      controls.maxDistance = 12.5;
      controls.maxPolarAngle = Math.PI * 0.495;
      controls.minPolarAngle = 0.18;
      controls.enablePan = true;
      controls.autoRotate = false; // Handled manually for smooth reduced-motion & tour coordination

      callbacksRef.current.onStageProgress({
        percent: 58,
        label: 'Preparing Relic · Faceted Crystal & XR Blocks',
        done: false,
      });

      const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      const rig = buildRelicRig(isSoftwareGl, maxAnisotropy, settingsRef.current.specimenId);
      scene.add(rig.root);

      // 3-Point Studio Lighting Rig (warm/cool contrast, <= 3 shadow casters)
      const keyLight = new THREE.DirectionalLight(
        initialPreset.keyColor,
        initialPreset.keyIntensity
      );
      keyLight.position.set(4.5, 7.2, 4.8);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 20;
      keyLight.shadow.camera.left = -4.5;
      keyLight.shadow.camera.right = 4.5;
      keyLight.shadow.camera.top = 4.5;
      keyLight.shadow.camera.bottom = -4.5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const hemiLight = new THREE.HemisphereLight(
        initialPreset.fillSkyColor,
        initialPreset.fillGroundColor,
        initialPreset.fillIntensity
      );
      scene.add(hemiLight);

      const rimLight = new THREE.DirectionalLight(
        initialPreset.rimColor,
        initialPreset.rimIntensity
      );
      rimLight.position.set(-4.6, 4.4, -4.8);
      scene.add(rimLight);

      // Studio Softboxes (RectAreaLight on GPU only, skipped on isSoftwareGl)
      let softboxLeft: THREE.RectAreaLight | null = null;
      let softboxRight: THREE.RectAreaLight | null = null;
      if (!isSoftwareGl) {
        RectAreaLightUniformsLib.init();
        softboxLeft = new THREE.RectAreaLight(0xe0f2fe, 2.2, 4.2, 2.4);
        softboxLeft.position.set(-4.2, 3.8, 2.6);
        softboxLeft.lookAt(0, 2.2, 0);
        scene.add(softboxLeft);

        softboxRight = new THREE.RectAreaLight(0xfff7ed, 1.8, 3.6, 2.2);
        softboxRight.position.set(4.4, 3.5, -1.8);
        softboxRight.lookAt(0, 2.2, 0);
        scene.add(softboxRight);
      }

      callbacksRef.current.onStageProgress({
        percent: 84,
        label: 'Preparing Relic · Studio Softboxes & Glow Pass',
        done: false,
      });

      // Phase 3 Post-Processing Pipeline (GPU only)
      let post: PostPipeline | null = null;
      if (!isSoftwareGl) {
        post = createPostPipeline(renderer, scene, camera, width, height);
      }

      const applyQualityTier = (tier: QualityTier) => {
        const dpr = window.devicePixelRatio || 1;
        const targetRatio = isSoftwareGl
          ? 1
          : tier === 'high'
            ? Math.min(dpr, 2)
            : tier === 'balanced'
              ? Math.min(dpr, 1.5)
              : 1;

        renderer.setPixelRatio(targetRatio);
        renderer.shadowMap.enabled = !isSoftwareGl && tier === 'high';
        keyLight.castShadow = !isSoftwareGl && tier === 'high';
        if (softboxLeft) softboxLeft.visible = !isSoftwareGl && tier !== 'lite';
        if (softboxRight) softboxRight.visible = !isSoftwareGl && tier !== 'lite';
        if (post) {
          post.resize(mount.clientWidth, mount.clientHeight, targetRatio);
        }
      };

      applyQualityTier(qualityRef.current);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      // Camera transition & 15s showcase tour state
      let glideActive = !props.initialCameraPose;
      const glideGoalPos = HERO_POS.clone();
      const glideGoalTarget = HERO_TARGET.clone();
      let tourActive = false;
      let tourElapsed = 0;
      const TOUR_DURATION = 15;
      let currentExploded = settingsRef.current.exploded;

      const startCameraGlide = (pos: THREE.Vector3, target: THREE.Vector3) => {
        tourActive = false;
        callbacksRef.current.onTourProgress(false, 0);
        glideGoalPos.copy(pos);
        glideGoalTarget.copy(target);
        glideActive = true;
      };

      const startTour = () => {
        glideActive = false;
        tourActive = true;
        tourElapsed = 0;
        callbacksRef.current.onTourProgress(true, 0);
      };

      // Immediately yield scripted camera motion when user grabs OrbitControls
      const handleControlStart = () => {
        glideActive = false;
        if (tourActive) {
          tourActive = false;
          callbacksRef.current.onTourProgress(false, 0);
        }
        callbacksRef.current.onUserOrbit();
      };
      controls.addEventListener('start', handleControlStart);

      // Raycasting for 4 interactive XR Spatial Blocks (throttled hover + click)
      const raycaster = new THREE.Raycaster();
      raycaster.layers.set(INTERACTIVE_BLOCK_LAYER);
      let hoveredBlockId: SpatialBlockId | null = null;
      let lastMoveCheck = 0;
      let pointerDownPos = { x: 0, y: 0 };

      const getBlockHit = (clientX: number, clientY: number): SpatialBlockId | null => {
        if (!settingsRef.current.showSpatialBlocks) return null;
        const rect = renderer.domElement.getBoundingClientRect();
        _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(_pointerNdc, camera);
        const hits = raycaster.intersectObjects(rig.spatialBlocksGroup.children, true);
        if (hits.length > 0 && hits[0].object.userData?.blockId) {
          return hits[0].object.userData.blockId as SpatialBlockId;
        }
        return null;
      };

      const onPointerMove = (e: PointerEvent) => {
        const now = performance.now();
        if (now - lastMoveCheck < 50) return;
        lastMoveCheck = now;
        const hit = getBlockHit(e.clientX, e.clientY);
        if (hit !== hoveredBlockId) {
          hoveredBlockId = hit;
          renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
        }
      };

      const onPointerDown = (e: PointerEvent) => {
        pointerDownPos = { x: e.clientX, y: e.clientY };
      };

      const onPointerUp = (e: PointerEvent) => {
        const dx = e.clientX - pointerDownPos.x;
        const dy = e.clientY - pointerDownPos.y;
        if (Math.hypot(dx, dy) > 6) return; // Was an orbit drag, not a click
        const hit = getBlockHit(e.clientX, e.clientY);
        if (hit) {
          callbacksRef.current.onSelectBlock(hit);
        }
      };

      renderer.domElement.addEventListener('pointermove', onPointerMove);
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      // WebGL context loss & restoration handlers (Phase 4 Reliability)
      const onContextLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
        callbacksRef.current.onErrorEvent(
          'WEBGL_CONTEXT_LOST',
          'WebGL context was temporarily lost by the GPU driver.'
        );
      };
      const onContextRestored = () => {
        setContextLost(false);
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

      const renderFrame = () => {
        const s = settingsRef.current;
        const q = qualityRef.current;
        const usePost =
          !isSoftwareGl && post !== null && s.glowPass && q !== 'lite' && !s.reducedMotion;
        if (usePost && post) {
          post.render();
        } else {
          renderer.render(scene, camera);
        }
      };

      engineRef.current = {
        renderer,
        scene,
        camera,
        controls,
        rig,
        post,
        isSoftwareGl,
        customGlbGroup: null,
        applyQualityTier,
        startCameraGlide,
        startTour,
        renderNow: renderFrame,
      };

      // Resize observer
      const resizeObserver = new ResizeObserver(() => {
        if (!mount) return;
        const w = Math.max(1, mount.clientWidth);
        const h = Math.max(1, mount.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        if (post) {
          post.resize(w, h, renderer.getPixelRatio());
        }
      });
      resizeObserver.observe(mount);

      // Performance & FPS rolling window (Phase 0 + Phase 1 auto-degrade)
      const frameDeltas: number[] = [];
      let lastReportTime = performance.now();
      let lowFpsSeconds = 0;
      let firstFrameReported = false;
      let destroyed = false;
      let frameId = 0;
      let prevTime = performance.now();
      let elapsed = 0;

      // Software WebGL GPU sync pacing (Three.js skill §2.3)
      function afterDraw(cb: () => void) {
        if (destroyed) return;
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (destroyed) {
              if (sync) gl.deleteSync(sync);
              return;
            }
            const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (state === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              frameId = window.setTimeout(cb, 80);
            }
          };
          frameId = window.setTimeout(poll, 5);
        } else {
          frameId = window.setTimeout(cb, 80);
        }
      }

      const tick = () => {
        if (destroyed) return;

        const now = performance.now();
        const rawDt = (now - prevTime) / 1000;
        prevTime = now;
        const dt = Math.min(rawDt, 0.08);
        elapsed += dt;

        const s = settingsRef.current;
        const q = qualityRef.current;
        const preset = PRESETS[s.preset];

        // 600ms smooth cross-fade damping factor (lambda ≈ 5.5 settles in ~600ms)
        const fadeFactor = 1 - Math.exp(-5.8 * dt);

        // Background & Fog cross-fade
        _tmpTargetColor.set(preset.backgroundHex);
        (scene.background as THREE.Color).lerp(_tmpTargetColor, fadeFactor);
        _tmpTargetColor.set(preset.fogHex);
        fog.color.lerp(_tmpTargetColor, fadeFactor);
        const targetFogDensity = q === 'lite' ? preset.fogDensity * 0.65 : preset.fogDensity;
        fog.density = THREE.MathUtils.damp(fog.density, targetFogDensity, 5.5, dt);

        // Lighting cross-fade
        _tmpTargetColor.set(preset.keyColor);
        keyLight.color.lerp(_tmpTargetColor, fadeFactor);
        keyLight.intensity = THREE.MathUtils.damp(
          keyLight.intensity,
          preset.keyIntensity * s.keyLightBoost,
          5.5,
          dt
        );

        _tmpTargetColor.set(preset.fillSkyColor);
        hemiLight.color.lerp(_tmpTargetColor, fadeFactor);
        _tmpTargetColor.set(preset.fillGroundColor);
        hemiLight.groundColor.lerp(_tmpTargetColor, fadeFactor);
        hemiLight.intensity = THREE.MathUtils.damp(hemiLight.intensity, preset.fillIntensity, 5.5, dt);

        _tmpTargetColor.set(preset.rimColor);
        rimLight.color.lerp(_tmpTargetColor, fadeFactor);
        rimLight.intensity = THREE.MathUtils.damp(
          rimLight.intensity,
          preset.rimIntensity * s.rimLightBoost,
          5.5,
          dt
        );

        // Exposure easing
        renderer.toneMappingExposure = THREE.MathUtils.damp(
          renderer.toneMappingExposure,
          s.exposure,
          6.0,
          dt
        );

        // Diamond & emissive material cross-fade + live audio acoustic breathing
        const audioEnergy = callbacksRef.current.audioEngine.getEnergy();
        _tmpTargetColor.set(preset.diamondTint);
        rig.diamondMaterial.color.lerp(_tmpTargetColor, fadeFactor);
        rig.diamondMaterial.iridescence = THREE.MathUtils.damp(
          rig.diamondMaterial.iridescence,
          preset.iridescence,
          5.5,
          dt
        );

        _tmpTargetColor.set(preset.emissiveColor);
        rig.haloRingMaterial.emissive.lerp(_tmpTargetColor, fadeFactor);
        rig.pedestalAccentMaterial.emissive.lerp(_tmpTargetColor, fadeFactor);
        rig.acousticCoreMaterial.emissive.lerp(_tmpTargetColor, fadeFactor);
        rig.causticMaterial.color.lerp(_tmpTargetColor, fadeFactor);

        const targetEmissive = preset.emissiveIntensity + audioEnergy * 1.65;
        rig.haloRingMaterial.emissiveIntensity = THREE.MathUtils.damp(
          rig.haloRingMaterial.emissiveIntensity,
          targetEmissive,
          7.0,
          dt
        );
        rig.acousticCoreMaterial.emissiveIntensity = THREE.MathUtils.damp(
          rig.acousticCoreMaterial.emissiveIntensity,
          targetEmissive * 1.15,
          8.0,
          dt
        );
        const targetCausticOpacity =
          (0.24 + s.rimLightBoost * 0.16 + audioEnergy * 0.25) *
          (s.reducedMotion ? 0.55 : 1.0);
        rig.causticMaterial.opacity = THREE.MathUtils.damp(
          rig.causticMaterial.opacity,
          Math.min(0.85, targetCausticOpacity),
          6.0,
          dt
        );
        const coreScale = 1 + audioEnergy * 0.24;
        rig.acousticCoreMesh.scale.setScalar(
          THREE.MathUtils.damp(rig.acousticCoreMesh.scale.x, coreScale, 10, dt)
        );

        // Toggles
        rig.gridHelper.visible = s.showGrid;
        rig.spatialBlocksGroup.visible = s.showSpatialBlocks;
        rig.particleMesh.visible = !s.reducedMotion && q !== 'lite';

        // Smooth Exploded-View mechanical damping
        currentExploded = THREE.MathUtils.damp(currentExploded, s.exploded, 7.5, dt);
        rig.updateExploded(currentExploded);

        // Gentle relic motion (paused cleanly in Reduced Motion or static Screensaver mode)
        const ssActive = Boolean(callbacksRef.current.screensaverActive);
        const ssMotion = callbacksRef.current.screensaverMotion !== false;
        const allowMotion = !s.reducedMotion && (!ssActive || ssMotion);

        if (allowMotion) {
          const rotSpeed = ssActive ? 0.28 : s.autoRotate ? 0.34 : 0.05;
          rig.diamondMesh.rotation.y += dt * rotSpeed;
          rig.causticMesh.rotation.z -= dt * (rotSpeed * 0.55);
          rig.acousticCoreMesh.rotation.y -= dt * (rotSpeed * 1.45);
          rig.acousticCoreMesh.rotation.x = Math.sin(elapsed * 0.6) * 0.18;
          rig.innerGimbalGroup.rotation.y = Math.sin(elapsed * 0.35) * 0.28;
          rig.innerGimbalGroup.rotation.x = Math.cos(elapsed * 0.27) * 0.14;

          // Update instanced orbital micro-prisms (Zero GC)
          if (rig.particleMesh.visible) {
            for (let i = 0; i < rig.particleData.length; i++) {
              const p = rig.particleData[i];
              const a = p.angle + elapsed * p.speed;
              const y = p.height + Math.sin(elapsed * 0.9 + p.phase) * 0.12;
              _tmpVec.set(Math.cos(a) * p.radius, y, Math.sin(a) * p.radius);
              _tmpEuler.set(elapsed * 0.7 + p.phase, a, 0);
              _tmpQuat.setFromEuler(_tmpEuler);
              _tmpScale.setScalar(p.scale * (1 + audioEnergy * 0.3));
              _tmpMatrix.compose(_tmpVec, _tmpQuat, _tmpScale);
              rig.particleMesh.setMatrixAt(i, _tmpMatrix);
            }
            rig.particleMesh.instanceMatrix.needsUpdate = true;
          }
        }

        // Update XR Spatial Block hover/selection highlights & conduit flares
        rig.blockEntries.forEach((entry, id) => {
          const isSelected = selectedBlockRef.current === id;
          const isHovered = hoveredBlockId === id;
          const targetEmissiveFrame = isSelected ? 0.45 : isHovered ? 0.26 : 0.07;
          entry.frameMaterial.emissiveIntensity = THREE.MathUtils.damp(
            entry.frameMaterial.emissiveIntensity,
            targetEmissiveFrame,
            9,
            dt
          );
          entry.beaconMaterial.emissiveIntensity = THREE.MathUtils.damp(
            entry.beaconMaterial.emissiveIntensity,
            isSelected ? 2.2 : isHovered ? 1.7 : 1.15,
            9,
            dt
          );
          entry.conduitMaterial.emissiveIntensity = THREE.MathUtils.damp(
            entry.conduitMaterial.emissiveIntensity,
            isSelected ? 2.4 : isHovered ? 1.45 : 0.52 + audioEnergy * 0.9,
            8,
            dt
          );
          if (!s.reducedMotion) {
            entry.beaconMesh.rotation.y += dt * (isSelected ? 1.8 : 0.75);
            entry.beaconMesh.position.y =
              0.72 + Math.sin(elapsed * 2.1 + entry.basePosition.x) * 0.045;
          }
        });

        // Cinematic Camera Choreography
        if (tourActive) {
          tourElapsed += dt;
          const progress = Math.min(1, tourElapsed / TOUR_DURATION);
          const angle = progress * Math.PI * 2 + 0.45;
          const radius = 5.35 - Math.sin(progress * Math.PI) * 0.85;
          const camY = 2.65 + Math.sin(progress * Math.PI * 2) * 0.72;
          _tmpVec.set(Math.cos(angle) * radius, camY, Math.sin(angle) * radius);
          camera.position.lerp(_tmpVec, 1 - Math.exp(-4.5 * dt));
          controls.target.lerp(HERO_TARGET, 1 - Math.exp(-5.0 * dt));
          callbacksRef.current.onTourProgress(progress < 1, progress);
          if (progress >= 1) {
            tourActive = false;
            callbacksRef.current.onTourProgress(false, 0);
          }
        } else if (glideActive) {
          const glideAlpha = 1 - Math.exp(-4.2 * dt);
          camera.position.lerp(glideGoalPos, glideAlpha);
          controls.target.lerp(glideGoalTarget, glideAlpha);
          if (
            camera.position.distanceToSquared(glideGoalPos) < 0.0012 &&
            controls.target.distanceToSquared(glideGoalTarget) < 0.0012
          ) {
            glideActive = false;
          }
        } else if (ssActive && ssMotion && !s.reducedMotion && !isSoftwareGl) {
          // Sculptural slow gallery screensaver drift
          const offset = _tmpVec.copy(camera.position).sub(controls.target);
          offset.applyAxisAngle(THREE.Object3D.DEFAULT_UP, dt * 0.13);
          const targetY = 2.65 + Math.sin(elapsed * 0.22) * 0.55;
          camera.position.x = controls.target.x + offset.x;
          camera.position.z = controls.target.z + offset.z;
          camera.position.y = THREE.MathUtils.damp(camera.position.y, targetY, 1.4, dt);
        } else if (!ssActive && s.autoRotate && !s.reducedMotion && !isSoftwareGl) {
          // Smooth horizontal orbit auto-rotate around target
          const offset = _tmpVec.copy(camera.position).sub(controls.target);
          offset.applyAxisAngle(THREE.Object3D.DEFAULT_UP, dt * 0.16);
          camera.position.copy(controls.target).add(offset);
        }

        controls.update();

        // Update Glow Pass v2 post-processing uniforms
        if (post && !isSoftwareGl) {
          post.updateUniforms({
            time: elapsed,
            bloomStrength:
              q === 'balanced' ? preset.bloomStrength * 0.7 : preset.bloomStrength,
            bloomThreshold: preset.bloomThreshold,
            chromaticAberration: s.reducedMotion ? 0 : preset.chromaticAberration,
            vignetteDarkness: preset.vignetteDarkness,
            grainIntensity: s.reducedMotion || q !== 'high' ? 0 : 0.022,
            bloomEnabled: s.glowPass && q !== 'lite' && !s.reducedMotion,
          });
        }

        renderFrame();

        // First-frame timing report (Phase 0 + Phase 1 staged loading completion)
        if (!firstFrameReported) {
          firstFrameReported = true;
          const loadMs = Math.round(performance.now() - tStart);
          callbacksRef.current.onFirstFrame(loadMs, {
            renderer: caps.rendererString,
            isSoftwareGl,
            recommendedTier: caps.recommendedTier,
          });
          callbacksRef.current.onStageProgress({
            percent: 100,
            label: 'Relic Ready',
            done: true,
          });
        }

        // FPS telemetry & Phase 1 3-second <45 FPS auto-degrade
        if (rawDt > 0.0005 && rawDt < 0.5) {
          frameDeltas.push(rawDt);
          if (frameDeltas.length > 90) frameDeltas.shift();
        }
        if (now - lastReportTime >= 1000 && frameDeltas.length > 4) {
          lastReportTime = now;
          const sorted = [...frameDeltas].sort((a, b) => b - a); // slowest frames first
          const avgDt = frameDeltas.reduce((acc, v) => acc + v, 0) / frameDeltas.length;
          const avgFps = Math.min(120, Math.round(1 / avgDt));
          const lowIdx = Math.max(0, Math.floor(sorted.length * 0.01));
          const onePercentLow = Math.min(avgFps, Math.round(1 / sorted[lowIdx]));
          callbacksRef.current.onFpsSample(avgFps, onePercentLow);

          if (!isSoftwareGl && !manualTierRef.current) {
            if (avgFps < 45) {
              lowFpsSeconds += 1;
              if (lowFpsSeconds >= 3) {
                lowFpsSeconds = 0;
                const current = qualityRef.current;
                if (current === 'high') {
                  callbacksRef.current.onAutoDegrade('balanced');
                } else if (current === 'balanced') {
                  callbacksRef.current.onAutoDegrade('lite');
                }
              }
            } else {
              lowFpsSeconds = 0;
            }
          }
        }

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      };

      if (isSoftwareGl) {
        frameId = window.setTimeout(tick, 16);
      } else {
        frameId = requestAnimationFrame(tick);
      }

      return () => {
        destroyed = true;
        cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
        resizeObserver.disconnect();
        controls.removeEventListener('start', handleControlStart);
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
        controls.dispose();
        post?.dispose();
        rig.dispose();
        envTarget.dispose();
        renderer.dispose();
        engineRef.current = null;
      };
    }, [props.forceFallbackPreview, retrySeed]);

    // Phase 4: WebGL Unavailable / Fallback Studio 2D Render View
    if (webglUnavailable || props.forceFallbackPreview) {
      return (
        <div className="relative w-full h-full flex items-center justify-center bg-[#090b10] overflow-hidden">
          {!fallbackImgError ? (
            <img
              src={FALLBACK_RENDER_URL}
              alt="High-resolution studio 2D render of the VannÐiamond XJ Studios Audio Relic inside its brushed titanium gimbal cradle"
              referrerPolicy="no-referrer"
              onError={() => setFallbackImgError(true)}
              className="w-full h-full object-cover opacity-90"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-b from-slate-900 via-[#0a0f18] to-slate-950 flex items-center justify-center">
              <div className="w-40 h-40 rotate-45 border border-cyan-400/40 bg-cyan-500/10" />
            </div>
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/50 pointer-events-none" />

          <div className="absolute bottom-28 left-1/2 -translate-x-1/2 w-[min(92vw,460px)] rounded-xl bg-[#0d1119]/95 border border-slate-700/80 p-5 text-center shadow-2xl">
            <p className="text-sm font-semibold text-white">
              {props.forceFallbackPreview
                ? 'Studio 2D Fallback Preview Active'
                : 'WebGL Unavailable on This Device'}
            </p>
            <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
              Showing the calibrated high-resolution studio render of VannÐiamond XJ Studios Audio Relic so you can inspect the asset without a blank screen.
            </p>
            <div className="mt-4 flex items-center justify-center gap-3">
              {props.forceFallbackPreview ? (
                <button
                  type="button"
                  onClick={props.onExitFallbackPreview}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-white text-slate-950 hover:bg-slate-200 transition-colors whitespace-nowrap"
                >
                  Return to Live 3D
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setWebglUnavailable(false);
                    setRetrySeed((n) => n + 1);
                  }}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-white text-slate-950 hover:bg-slate-200 transition-colors whitespace-nowrap"
                >
                  Retry WebGL Engine
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="relative w-full h-full bg-[#090b10]">
        {/* Isolated WebGL canvas mount — sibling overlays never mutate this node */}
        <div
          ref={mountRef}
          className="w-full h-full touch-none"
          role="application"
          aria-label="Interactive 3D VannÐiamond XJ Studios Audio Relic and XR Spatial Block viewport. Drag to orbit, scroll to zoom, click spatial blocks to inspect."
        />

        {/* Context Lost Recovery Banner */}
        {contextLost && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#090b10]/90 p-6">
            <div className="max-w-sm rounded-xl bg-[#111622] border border-amber-500/40 p-5 text-center">
              <p className="text-sm font-semibold text-white">Graphics Context Interrupted</p>
              <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                Your device paused WebGL rendering. We are restoring the scene automatically.
              </p>
              <button
                type="button"
                onClick={() => setRetrySeed((n) => n + 1)}
                className="mt-4 px-4 py-2 rounded-lg text-xs font-semibold bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors"
              >
                Reinitialize 3D Scene
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }
);

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/**
 * Combined Optical Finish Pass (Phase 3 — Glow Pass v2):
 * Subtle rim chromatic aberration + calibrated gallery vignette + low-opacity film grain.
 */
const OpticalFinishShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uChromaticAmount: { value: 0.0022 },
    uVignetteDarkness: { value: 0.42 },
    uGrainIntensity: { value: 0.022 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uChromaticAmount;
    uniform float uVignetteDarkness;
    uniform float uGrainIntensity;
    varying vec2 vUv;

    float random(vec2 p) {
      return fract(sin(dot(p.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 offset = vUv - 0.5;
      float dist = length(offset);
      vec2 caShift = offset * uChromaticAmount * (dist * dist * 1.9);

      float r = texture2D(tDiffuse, clamp(vUv - caShift, 0.0, 1.0)).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, clamp(vUv + caShift, 0.0, 1.0)).b;

      vec3 col = vec3(r, g, b);

      // Subtle low-opacity film grain
      if (uGrainIntensity > 0.0001) {
        float grain = (random(vUv + fract(uTime * 0.13)) - 0.5) * uGrainIntensity;
        col += grain;
      }

      // Smooth gallery vignette
      float vig = smoothstep(0.32, 0.96, dist);
      col *= mix(1.0, 1.0 - uVignetteDarkness, vig);

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

export interface PostPipeline {
  composer: EffectComposer;
  bloomPass: UnrealBloomPass;
  opticalPass: ShaderPass;
  resize: (width: number, height: number, pixelRatio: number) => void;
  updateUniforms: (params: {
    time: number;
    bloomStrength: number;
    bloomThreshold: number;
    chromaticAberration: number;
    vignetteDarkness: number;
    grainIntensity: number;
    bloomEnabled: boolean;
  }) => void;
  render: () => void;
  dispose: () => void;
}

export function createPostPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number
): PostPipeline {
  const composer = new EffectComposer(renderer);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, width / 2), Math.max(1, height / 2)),
    0.58,
    0.42,
    0.72
  );
  composer.addPass(bloomPass);

  const opticalPass = new ShaderPass(OpticalFinishShader);
  composer.addPass(opticalPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  const resize = (w: number, h: number, pixelRatio: number) => {
    const safeW = Math.max(1, w);
    const safeH = Math.max(1, h);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(safeW, safeH);
    bloomPass.resolution.set(Math.max(1, safeW / 2), Math.max(1, safeH / 2));
  };

  const updateUniforms: PostPipeline['updateUniforms'] = ({
    time,
    bloomStrength,
    bloomThreshold,
    chromaticAberration,
    vignetteDarkness,
    grainIntensity,
    bloomEnabled,
  }) => {
    bloomPass.enabled = bloomEnabled;
    bloomPass.strength = bloomStrength;
    bloomPass.threshold = bloomThreshold;
    opticalPass.uniforms.uTime.value = time;
    opticalPass.uniforms.uChromaticAmount.value = chromaticAberration;
    opticalPass.uniforms.uVignetteDarkness.value = vignetteDarkness;
    opticalPass.uniforms.uGrainIntensity.value = grainIntensity;
  };

  const render = () => {
    composer.render();
  };

  const dispose = () => {
    bloomPass.dispose();
    composer.dispose();
  };

  return {
    composer,
    bloomPass,
    opticalPass,
    resize,
    updateUniforms,
    render,
    dispose,
  };
}

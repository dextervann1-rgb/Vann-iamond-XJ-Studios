export type PresetId = 'aurora' | 'ember' | 'moon' | 'prism' | 'void' | 'sovereign';

export type QualityTier = 'high' | 'balanced' | 'lite';

export type CameraAction = 'dolly' | 'hero' | 'tour' | 'focus' | 'reset';

export type SpatialBlockId = 'provenance' | 'acoustic' | 'tokenization' | 'blueprint';

export type RelicSpecimenId = '001' | '002' | '003' | '004' | '005';

export type DockTab = 'presets' | 'lighting' | 'camera' | 'blocks';

export interface PresetConfig {
  id: PresetId;
  storyName: string;
  originalName: string;
  tagline: string;
  swatch: string;
  accentHex: string;
  unlockRequirement?: number; // Captures required to unlock
  backgroundHex: string;
  fogHex: string;
  fogDensity: number;
  keyColor: string;
  keyIntensity: number;
  fillSkyColor: string;
  fillGroundColor: string;
  fillIntensity: number;
  rimColor: string;
  rimIntensity: number;
  diamondTint: string;
  emissiveColor: string;
  emissiveIntensity: number;
  iridescence: number;
  bloomStrength: number;
  bloomThreshold: number;
  chromaticAberration: number;
  vignetteDarkness: number;
  defaultExposure: number;
  audioDescription: string;
}

export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
}

export interface ViewerSettings {
  preset: PresetId;
  exposure: number;
  keyLightBoost: number;
  rimLightBoost: number;
  glowPass: boolean;
  showGrid: boolean;
  showSpatialBlocks: boolean;
  autoRotate: boolean;
  exploded: number; // 0 to 1
  reducedMotion: boolean;
  soundEnabled: boolean;
  specimenId: RelicSpecimenId;
}

export interface SavedLook {
  settings: ViewerSettings;
  camera: CameraPose;
  savedAt: string;
}

export interface SpatialBlockSpec {
  id: SpatialBlockId;
  title: string;
  category: string;
  summary: string;
  position: [number, number, number];
  accentHex: string;
  metrics: Array<{ label: string; value: string }>;
  tokenProof: string;
}

export interface RelicSpecimen {
  id: RelicSpecimenId;
  indexLabel: string;
  name: string;
  cutStyle: 'brilliant' | 'octahedral' | 'cushion' | 'sovereign' | 'chronos';
  caratWeight: string;
  clarityGrade: string;
  vaultLocation: string;
  tokenStandard: string;
  acousticFrequency: string;
  unlockedByDefault: boolean;
  capturesToUnlock: number;
}

export interface TelemetryErrorEvent {
  timestamp: string;
  code: 'WEBGL_UNAVAILABLE' | 'WEBGL_CONTEXT_LOST' | 'GLB_LOAD_FAIL' | 'LOW_FPS_DEGRADE';
  message: string;
}

export interface TelemetryData {
  loadTimeMs: number | null;
  glbAttempts: number;
  glbSuccesses: number;
  glbFallbacks: number;
  fpsAverage: number;
  fpsOnePercentLow: number;
  gpuRenderer: string;
  isSoftwareGl: boolean;
  screenSize: string;
  devicePixelRatio: number;
  presetUsage: Record<PresetId, number>;
  toggleUsage: {
    glowPass: number;
    grid: number;
    autoRotate: number;
    soundField: number;
    spatialBlocks: number;
  };
  actions: {
    captures: number;
    saves: number;
    restores: number;
    resets: number;
    shares: number;
  };
  visitCount: number;
  errors: TelemetryErrorEvent[];
}

export interface RatingsScorecard {
  performance: number;
  visuals: number;
  controls: number;
  stability: number;
  delight: number;
  updatedAt: string;
}

export interface PrivateFeedbackEntry {
  id: string;
  dimension: string;
  note: string;
  createdAt: string;
}

export interface CaptureArtifact {
  dataUrl: string;
  preset: PresetId;
  specimenId: RelicSpecimenId;
  shareUrl: string;
  timestamp: string;
  captureNumber: number;
  justUnlockedSovereign: boolean;
}

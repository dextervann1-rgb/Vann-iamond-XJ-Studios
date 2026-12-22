import { DEFAULT_VIEWER_SETTINGS, PRESETS } from '../data/presets';
import {
  CameraPose,
  PresetId,
  RelicSpecimenId,
  SavedLook,
  ViewerSettings,
} from '../types/viewer';

const SAVED_LOOK_KEY = 'rd_viewer_saved_look_v2';

const VALID_PRESETS = new Set<PresetId>([
  'aurora',
  'ember',
  'moon',
  'prism',
  'void',
  'sovereign',
]);

const VALID_SPECIMENS = new Set<RelicSpecimenId>(['001', '002', '003', '004', '005']);

export function saveLookToStorage(settings: ViewerSettings, camera: CameraPose): SavedLook {
  const payload: SavedLook = {
    settings,
    camera,
    savedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(SAVED_LOOK_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota issues
  }
  return payload;
}

export function loadLookFromStorage(): SavedLook | null {
  try {
    const raw = localStorage.getItem(SAVED_LOOK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedLook;
    if (!parsed?.settings || !parsed?.camera) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseVector3Tuple(raw: string | null): [number, number, number] | null {
  if (!raw) return null;
  const parts = raw.split(',').map((n) => Number(n));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  return [parts[0], parts[1], parts[2]];
}

export function parseInitialStateFromUrl(): {
  settings: ViewerSettings;
  cameraPose: CameraPose | null;
  fromShareLink: boolean;
} {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const base: ViewerSettings = {
    ...DEFAULT_VIEWER_SETTINGS,
    reducedMotion: prefersReduced,
    autoRotate: !prefersReduced,
    glowPass: !prefersReduced,
  };

  if (typeof window === 'undefined') {
    return { settings: base, cameraPose: null, fromShareLink: false };
  }

  const params = new URLSearchParams(window.location.search);
  if (Array.from(params.keys()).length === 0) {
    return { settings: base, cameraPose: null, fromShareLink: false };
  }

  const next = { ...base };
  let fromShareLink = false;

  const presetParam = params.get('preset') as PresetId | null;
  if (presetParam && VALID_PRESETS.has(presetParam)) {
    next.preset = presetParam;
    next.exposure = PRESETS[presetParam].defaultExposure;
    fromShareLink = true;
  }

  const exposureParam = Number(params.get('exposure'));
  if (Number.isFinite(exposureParam) && exposureParam >= 0.5 && exposureParam <= 2.2) {
    next.exposure = exposureParam;
    fromShareLink = true;
  }

  const keyParam = Number(params.get('key'));
  if (Number.isFinite(keyParam) && keyParam >= 0.2 && keyParam <= 2.0) {
    next.keyLightBoost = keyParam;
    fromShareLink = true;
  }

  const rimParam = Number(params.get('rim'));
  if (Number.isFinite(rimParam) && rimParam >= 0.2 && rimParam <= 2.0) {
    next.rimLightBoost = rimParam;
    fromShareLink = true;
  }

  const glowParam = params.get('glow');
  if (glowParam === '0' || glowParam === '1') {
    next.glowPass = glowParam === '1';
    fromShareLink = true;
  }

  const gridParam = params.get('grid');
  if (gridParam === '0' || gridParam === '1') {
    next.showGrid = gridParam === '1';
    fromShareLink = true;
  }

  const blocksParam = params.get('blocks');
  if (blocksParam === '0' || blocksParam === '1') {
    next.showSpatialBlocks = blocksParam === '1';
    fromShareLink = true;
  }

  const explodedParam = Number(params.get('explode'));
  if (Number.isFinite(explodedParam) && explodedParam >= 0 && explodedParam <= 1) {
    next.exploded = explodedParam;
    fromShareLink = true;
  }

  const relicParam = params.get('relic') as RelicSpecimenId | null;
  if (relicParam && VALID_SPECIMENS.has(relicParam)) {
    next.specimenId = relicParam;
    fromShareLink = true;
  }

  const camPos = parseVector3Tuple(params.get('cam'));
  const camTarget = parseVector3Tuple(params.get('target'));
  const cameraPose: CameraPose | null = camPos
    ? { position: camPos, target: camTarget ?? [0, 2.15, 0] }
    : null;

  return { settings: next, cameraPose, fromShareLink };
}

export function buildShareableLookUrl(settings: ViewerSettings, camera: CameraPose): string {
  const url = new URL(window.location.href);
  const p = url.searchParams;
  p.set('preset', settings.preset);
  p.set('exposure', settings.exposure.toFixed(2));
  p.set('key', settings.keyLightBoost.toFixed(2));
  p.set('rim', settings.rimLightBoost.toFixed(2));
  p.set('glow', settings.glowPass ? '1' : '0');
  p.set('grid', settings.showGrid ? '1' : '0');
  p.set('blocks', settings.showSpatialBlocks ? '1' : '0');
  p.set('relic', settings.specimenId);
  if (settings.exploded > 0.01) {
    p.set('explode', settings.exploded.toFixed(2));
  } else {
    p.delete('explode');
  }
  p.set(
    'cam',
    camera.position.map((v) => v.toFixed(2)).join(',')
  );
  p.set(
    'target',
    camera.target.map((v) => v.toFixed(2)).join(',')
  );
  return url.toString();
}

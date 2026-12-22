import {
  PresetId,
  PrivateFeedbackEntry,
  RatingsScorecard,
  TelemetryData,
  TelemetryErrorEvent,
} from '../types/viewer';

const TELEMETRY_KEY = 'rd_viewer_telemetry_v1';
const SCORECARD_KEY = 'rd_viewer_scorecard_v1';
const RATING_PROMPT_KEY = 'rd_viewer_rating_prompt_v1';
const FEEDBACK_KEY = 'rd_viewer_private_feedback_v1';
const ONBOARDING_KEY = 'rd_viewer_onboarding_done_v1';

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export function createInitialTelemetry(): TelemetryData {
  return {
    loadTimeMs: null,
    glbAttempts: 0,
    glbSuccesses: 0,
    glbFallbacks: 0,
    fpsAverage: 60,
    fpsOnePercentLow: 58,
    gpuRenderer: 'Detecting…',
    isSoftwareGl: false,
    screenSize:
      typeof window !== 'undefined' ? `${window.innerWidth}×${window.innerHeight}` : '1440×900',
    devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    presetUsage: {
      aurora: 1,
      ember: 0,
      moon: 0,
      prism: 0,
      void: 0,
      sovereign: 0,
    },
    toggleUsage: {
      glowPass: 0,
      grid: 0,
      autoRotate: 0,
      soundField: 0,
      spatialBlocks: 0,
    },
    actions: {
      captures: 0,
      saves: 0,
      restores: 0,
      resets: 0,
      shares: 0,
    },
    visitCount: 1,
    errors: [],
  };
}

export function loadTelemetry(): TelemetryData {
  try {
    const raw = localStorage.getItem(TELEMETRY_KEY);
    if (!raw) {
      const fresh = createInitialTelemetry();
      saveTelemetry(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<TelemetryData>;
    const base = createInitialTelemetry();
    const merged: TelemetryData = {
      ...base,
      ...parsed,
      presetUsage: { ...base.presetUsage, ...(parsed.presetUsage ?? {}) },
      toggleUsage: { ...base.toggleUsage, ...(parsed.toggleUsage ?? {}) },
      actions: { ...base.actions, ...(parsed.actions ?? {}) },
      errors: Array.isArray(parsed.errors) ? parsed.errors.slice(-20) : [],
      visitCount: (parsed.visitCount ?? 0) + 1,
      screenSize:
        typeof window !== 'undefined' ? `${window.innerWidth}×${window.innerHeight}` : base.screenSize,
      devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    };
    saveTelemetry(merged);
    return merged;
  } catch {
    return createInitialTelemetry();
  }
}

export function saveTelemetry(data: TelemetryData): void {
  try {
    localStorage.setItem(TELEMETRY_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function appendTelemetryError(
  data: TelemetryData,
  code: TelemetryErrorEvent['code'],
  message: string
): TelemetryData {
  const next: TelemetryData = {
    ...data,
    errors: [
      ...data.errors.slice(-19),
      {
        timestamp: new Date().toISOString(),
        code,
        message,
      },
    ],
  };
  saveTelemetry(next);
  return next;
}

export function getMostUsedPreset(data: TelemetryData): PresetId {
  let top: PresetId = 'aurora';
  let best = -1;
  (Object.keys(data.presetUsage) as PresetId[]).forEach((id) => {
    if (data.presetUsage[id] > best) {
      best = data.presetUsage[id];
      top = id;
    }
  });
  return top;
}

export function loadRatingsScorecard(): RatingsScorecard {
  try {
    const raw = localStorage.getItem(SCORECARD_KEY);
    if (raw) {
      return JSON.parse(raw) as RatingsScorecard;
    }
  } catch {
    // Fallback to baseline
  }
  return {
    performance: 4,
    visuals: 5,
    controls: 4,
    stability: 5,
    delight: 4,
    updatedAt: new Date().toISOString(),
  };
}

export function saveRatingsScorecard(scorecard: RatingsScorecard): void {
  try {
    localStorage.setItem(SCORECARD_KEY, JSON.stringify(scorecard));
  } catch {
    // Ignore storage errors
  }
}

export function isOnboardingDismissed(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissOnboardingForever(): void {
  try {
    localStorage.setItem(ONBOARDING_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}

export function canShowRatingPrompt(captures: number, visitCount: number): boolean {
  // Never on first load without earned success
  if (captures < 3 && visitCount < 2) {
    return false;
  }
  try {
    const raw = localStorage.getItem(RATING_PROMPT_KEY);
    if (!raw) return true;
    const lastShown = Number(raw);
    if (!Number.isFinite(lastShown)) return true;
    return Date.now() - lastShown >= THIRTY_DAYS_MS;
  } catch {
    return false;
  }
}

export function markRatingPromptShown(): void {
  try {
    localStorage.setItem(RATING_PROMPT_KEY, String(Date.now()));
  } catch {
    // Ignore
  }
}

export function loadPrivateFeedback(): PrivateFeedbackEntry[] {
  try {
    const raw = localStorage.getItem(FEEDBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePrivateFeedback(dimension: string, note: string): PrivateFeedbackEntry[] {
  const existing = loadPrivateFeedback();
  const entry: PrivateFeedbackEntry = {
    id: `fb_${Date.now()}`,
    dimension,
    note: note.trim(),
    createdAt: new Date().toISOString(),
  };
  const next = [entry, ...existing].slice(0, 25);
  try {
    localStorage.setItem(FEEDBACK_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

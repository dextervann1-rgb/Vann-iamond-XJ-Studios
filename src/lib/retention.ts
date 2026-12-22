import { CameraPose, PresetId, SpatialBlockId, ViewerSettings } from '../types/viewer';

const RETENTION_KEY = 'vxj_retention_state_v1';
const LOOKBOOK_KEY = 'vxj_lookbook_v1';

export interface SavedLookEntry {
  id: string;
  name: string;
  settings: ViewerSettings;
  camera: CameraPose;
  createdAt: string;
}

export interface RetentionState {
  currentStreak: number;
  longestStreak: number;
  lastVisitDate: string; // YYYY-MM-DD
  uniquePresetsTried: PresetId[];
  uniqueBlocksInspected: SpatialBlockId[];
  hasUsedSoundField: boolean;
  hasCompletedTour: boolean;
  hasVerifiedCustody: boolean;
  hasSharedLook: boolean;
  completedChallengeDates: string[];
  announcedMilestones: string[];
}

export interface MilestoneItem {
  id: string;
  title: string;
  description: string;
  rewardLabel: string;
  xp: number;
  current: number;
  target: number;
  unlocked: boolean;
}

export interface DailyChallenge {
  id: string;
  dateKey: string;
  title: string;
  detail: string;
  xp: number;
  completed: boolean;
}

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysBetween(prevDateKey: string, nextDateKey: string): number {
  const a = new Date(`${prevDateKey}T00:00:00`).getTime();
  const b = new Date(`${nextDateKey}T00:00:00`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 999;
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

export function loadRetentionState(): RetentionState {
  const today = getLocalDateKey();
  const fallback: RetentionState = {
    currentStreak: 1,
    longestStreak: 1,
    lastVisitDate: today,
    uniquePresetsTried: ['aurora'],
    uniqueBlocksInspected: [],
    hasUsedSoundField: false,
    hasCompletedTour: false,
    hasVerifiedCustody: false,
    hasSharedLook: false,
    completedChallengeDates: [],
    announcedMilestones: [],
  };

  try {
    const raw = localStorage.getItem(RETENTION_KEY);
    if (!raw) {
      saveRetentionState(fallback);
      return fallback;
    }
    const parsed = JSON.parse(raw) as Partial<RetentionState>;
    const merged: RetentionState = {
      ...fallback,
      ...parsed,
      uniquePresetsTried: Array.isArray(parsed.uniquePresetsTried)
        ? parsed.uniquePresetsTried
        : ['aurora'],
      uniqueBlocksInspected: Array.isArray(parsed.uniqueBlocksInspected)
        ? parsed.uniqueBlocksInspected
        : [],
      completedChallengeDates: Array.isArray(parsed.completedChallengeDates)
        ? parsed.completedChallengeDates
        : [],
      announcedMilestones: Array.isArray(parsed.announcedMilestones)
        ? parsed.announcedMilestones
        : [],
    };

    const diff = daysBetween(merged.lastVisitDate, today);
    if (diff === 1) {
      merged.currentStreak += 1;
      merged.longestStreak = Math.max(merged.longestStreak, merged.currentStreak);
      merged.lastVisitDate = today;
    } else if (diff > 1) {
      merged.currentStreak = 1;
      merged.lastVisitDate = today;
    }

    saveRetentionState(merged);
    return merged;
  } catch {
    return fallback;
  }
}

export function saveRetentionState(state: RetentionState): void {
  try {
    localStorage.setItem(RETENTION_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function computeMilestones(
  state: RetentionState,
  captureCount: number
): MilestoneItem[] {
  return [
    {
      id: 'first_light',
      title: 'First Light',
      description: 'Capture your first high-resolution studio PNG of the Relic.',
      rewardLabel: '+100 XP · Studio Stamp',
      xp: 100,
      current: Math.min(1, captureCount),
      target: 1,
      unlocked: captureCount >= 1,
    },
    {
      id: 'prism_explorer',
      title: 'Prism Explorer',
      description: 'Experience 3 distinct lighting stories across the diamond facets.',
      rewardLabel: '+150 XP · Colorist Badge',
      xp: 150,
      current: Math.min(3, state.uniquePresetsTried.length),
      target: 3,
      unlocked: state.uniquePresetsTried.length >= 3,
    },
    {
      id: 'spatial_auditor',
      title: 'Spatial RWA+ Auditor',
      description: 'Inspect all 4 interactive XR Spatial Blocks around the vault.',
      rewardLabel: '+200 XP · Auditor Title',
      xp: 200,
      current: Math.min(4, state.uniqueBlocksInspected.length),
      target: 4,
      unlocked: state.uniqueBlocksInspected.length >= 4,
    },
    {
      id: 'acoustic_architect',
      title: 'Acoustic Architect',
      description: 'Activate the generative Sound-Field and run an Orbit Showcase.',
      rewardLabel: '+200 XP · Resonance Sync',
      xp: 200,
      current: (state.hasUsedSoundField ? 1 : 0) + (state.hasCompletedTour ? 1 : 0),
      target: 2,
      unlocked: state.hasUsedSoundField && state.hasCompletedTour,
    },
    {
      id: 'relic_curator',
      title: 'Relic Curator',
      description: 'Capture 3 studio shots to unlock Relic 004: Sovereign Crown Shard.',
      rewardLabel: '+300 XP · Relic 004 Unlocked',
      xp: 300,
      current: Math.min(3, captureCount),
      target: 3,
      unlocked: captureCount >= 3,
    },
    {
      id: 'master_sovereign',
      title: 'Master Sovereign',
      description: 'Capture 5 studio shots to unlock Sovereign lighting and Relic 005.',
      rewardLabel: '+500 XP · Sovereign Preset & Relic 005',
      xp: 500,
      current: Math.min(5, captureCount),
      target: 5,
      unlocked: captureCount >= 5,
    },
  ];
}

export function getDailyChallenge(
  state: RetentionState,
  captureCount: number
): DailyChallenge {
  const today = getLocalDateKey();
  const dayIndex =
    Math.floor(new Date(`${today}T00:00:00`).getTime() / (24 * 60 * 60 * 1000)) % 4;
  const alreadyDone = state.completedChallengeDates.includes(today);

  const templates = [
    {
      id: 'daily_preset_capture',
      title: 'Capture a Relic Look Today',
      detail: 'Switch to Energy, Gallery, or Void and capture a studio PNG.',
      xp: 120,
      met: captureCount >= 1 && state.uniquePresetsTried.length >= 2,
    },
    {
      id: 'daily_custody_check',
      title: 'Attest Vault Custody Proof',
      detail: 'Open the Vault Provenance XR Block and verify its SHA-256 hash.',
      xp: 120,
      met: state.hasVerifiedCustody,
    },
    {
      id: 'daily_sound_orbit',
      title: 'Harmonic Showcase Session',
      detail: 'Toggle the Sound-Field (Cmd/Ctrl+K) and launch a 15s Orbit Showcase.',
      xp: 120,
      met: state.hasUsedSoundField && state.hasCompletedTour,
    },
    {
      id: 'daily_share_look',
      title: 'Curate & Share Your Look',
      detail: 'Copy a Share My Look URL or save a custom angle to your Lookbook.',
      xp: 120,
      met: state.hasSharedLook,
    },
  ];

  const picked = templates[Math.abs(dayIndex) % templates.length];
  return {
    id: picked.id,
    dateKey: today,
    title: picked.title,
    detail: picked.detail,
    xp: picked.xp,
    completed: alreadyDone || picked.met,
  };
}

export function computeCollectorRank(
  milestones: MilestoneItem[],
  completedDailyCount: number
): {
  title: string;
  xp: number;
  nextRankTitle: string | null;
  nextRankXp: number | null;
} {
  const milestoneXp = milestones.reduce((sum, m) => sum + (m.unlocked ? m.xp : 0), 0);
  const totalXp = milestoneXp + completedDailyCount * 120;

  if (totalXp >= 1200) {
    return {
      title: 'Sovereign Collector',
      xp: totalXp,
      nextRankTitle: null,
      nextRankXp: null,
    };
  }
  if (totalXp >= 650) {
    return {
      title: 'Vault Steward',
      xp: totalXp,
      nextRankTitle: 'Sovereign Collector',
      nextRankXp: 1200,
    };
  }
  if (totalXp >= 250) {
    return {
      title: 'Relic Curator',
      xp: totalXp,
      nextRankTitle: 'Vault Steward',
      nextRankXp: 650,
    };
  }
  return {
    title: 'Studio Initiate',
    xp: totalXp,
    nextRankTitle: 'Relic Curator',
    nextRankXp: 250,
  };
}

export function loadLookbook(): SavedLookEntry[] {
  try {
    const raw = localStorage.getItem(LOOKBOOK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch {
    return [];
  }
}

export function saveLookbookEntry(
  name: string,
  settings: ViewerSettings,
  camera: CameraPose
): SavedLookEntry[] {
  const existing = loadLookbook();
  const entry: SavedLookEntry = {
    id: `look_${Date.now()}`,
    name: name.trim() || `Studio Look #${existing.length + 1}`,
    settings,
    camera,
    createdAt: new Date().toISOString(),
  };
  const next = [entry, ...existing].slice(0, 8);
  try {
    localStorage.setItem(LOOKBOOK_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function deleteLookbookEntry(id: string): SavedLookEntry[] {
  const next = loadLookbook().filter((item) => item.id !== id);
  try {
    localStorage.setItem(LOOKBOOK_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

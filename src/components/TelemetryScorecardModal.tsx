import { useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Eye,
  RotateCcw,
  Star,
  Upload,
  X,
} from 'lucide-react';
import { PRESETS, PRESET_ORDER } from '../data/presets';
import { getMostUsedPreset } from '../lib/telemetry';
import {
  PrivateFeedbackEntry,
  QualityTier,
  RatingsScorecard,
  TelemetryData,
} from '../types/viewer';

interface TelemetryScorecardModalProps {
  open: boolean;
  telemetry: TelemetryData;
  fpsHistory: number[];
  scorecard: RatingsScorecard;
  qualityTier: QualityTier;
  manualTierOverride: boolean;
  privateFeedback: PrivateFeedbackEntry[];
  hasCustomGlb: boolean;
  onClose: () => void;
  onUpdateScorecard: (next: RatingsScorecard) => void;
  onSetQualityTier: (tier: QualityTier) => void;
  onUploadGlb: (file: File) => Promise<{ ok: boolean; message: string }>;
  onClearCustomGlb: () => void;
  onTriggerFallbackPreview: () => void;
  onOpenRatingPrompt: () => void;
}

const DIMENSIONS: Array<{
  key: keyof Omit<RatingsScorecard, 'updatedAt'>;
  label: string;
  phaseHint: string;
}> = [
  {
    key: 'performance',
    label: 'Performance',
    phaseHint: 'Phase 1 · Adaptive tiers, 60 FPS target, <3s interactive',
  },
  {
    key: 'visuals',
    label: 'Visual Quality',
    phaseHint: 'Phase 3 · Clearcoat/iridescence, Glow Pass v2, caustics',
  },
  {
    key: 'controls',
    label: 'Usability & Controls',
    phaseHint: 'Phase 2 · One-thumb mobile bar, shortcuts, onboarding',
  },
  {
    key: 'stability',
    label: 'Reliability',
    phaseHint: 'Phase 4 · Context recovery, 2D fallback, URL look sharing',
  },
  {
    key: 'delight',
    label: 'Delight & Shareability',
    phaseHint: 'Phase 5 · Generative sound-field, unlocks, share loop',
  },
];

export function TelemetryScorecardModal({
  open,
  telemetry,
  fpsHistory,
  scorecard,
  qualityTier,
  manualTierOverride,
  privateFeedback,
  hasCustomGlb,
  onClose,
  onUpdateScorecard,
  onSetQualityTier,
  onUploadGlb,
  onClearCustomGlb,
  onTriggerFallbackPreview,
  onOpenRatingPrompt,
}: TelemetryScorecardModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [glbStatus, setGlbStatus] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  if (!open) return null;

  // Identify weakest rating first (Phase 0 goal)
  let weakest = DIMENSIONS[0];
  let weakestScore = scorecard[weakest.key];
  DIMENSIONS.forEach((d) => {
    if (scorecard[d.key] < weakestScore) {
      weakest = d;
      weakestScore = scorecard[d.key];
    }
  });

  const overallAvg = (
    (scorecard.performance +
      scorecard.visuals +
      scorecard.controls +
      scorecard.stability +
      scorecard.delight) /
    5
  ).toFixed(1);

  const mostUsedPreset = PRESETS[getMostUsedPreset(telemetry)];
  const totalPresetClicks = Math.max(
    1,
    PRESET_ORDER.reduce((sum, id) => sum + (telemetry.presetUsage[id] ?? 0), 0)
  );
  const glbSuccessRate =
    telemetry.glbAttempts === 0
      ? '100% (Procedural)'
      : `${Math.round((telemetry.glbSuccesses / telemetry.glbAttempts) * 100)}%`;

  // Build SVG sparkline path for rolling FPS history
  const sparkPoints = (fpsHistory.length > 1 ? fpsHistory : [telemetry.fpsAverage, telemetry.fpsAverage])
    .map((fps, idx, arr) => {
      const x = (idx / Math.max(1, arr.length - 1)) * 240;
      const clamped = Math.max(0, Math.min(90, fps));
      const y = 44 - (clamped / 90) * 40;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setGlbStatus('Parsing GLB with Draco support & caching…');
    const res = await onUploadGlb(file);
    setGlbStatus(res.message);
    setUploading(false);
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Ratings Scorecard and Anonymous Telemetry"
    >
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#0c1018] border border-slate-700/90 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-[#0c1018] border-b border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-white">
              Ratings Scorecard & Anonymous Telemetry
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Phase 0–5 system health · Zero PII collected · Stored locally in this browser
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scorecard"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-6">
          {/* Top Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5">
              <div className="text-[11px] text-slate-400">Overall Rating</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-white">
                {overallAvg} <span className="text-xs text-slate-400">/ 5.0</span>
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                Weakest: <span className="text-amber-300">{weakest.label}</span>
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5">
              <div className="text-[11px] text-slate-400">First Frame Load</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-white">
                {telemetry.loadTimeMs !== null ? `${telemetry.loadTimeMs} ms` : '—'}
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                Asset Load: {glbSuccessRate}
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5">
              <div className="text-[11px] text-slate-400">FPS Average / 1% Low</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-cyan-300">
                {telemetry.fpsAverage} <span className="text-xs text-slate-400">/ {telemetry.fpsOnePercentLow}</span>
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                Tier: <span className="capitalize text-slate-200">{qualityTier}</span>
                {manualTierOverride ? ' (Locked)' : ' (Auto)'}
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5">
              <div className="text-[11px] text-slate-400">Usage & Visits</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-white">
                {telemetry.actions.captures} <span className="text-xs text-slate-400">captures</span>
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                Visits: {telemetry.visitCount} · Shares: {telemetry.actions.shares}
              </div>
            </div>
          </div>

          {/* 2-Column Split: Weekly 5-Dimension Scorecard + Live FPS & Hardware Telemetry */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left: Interactive 5-Dimension Weekly Ratings Scorecard */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Weekly 5-Dimension Scorecard</h3>
                <button
                  type="button"
                  onClick={onOpenRatingPrompt}
                  className="text-xs text-cyan-400 hover:text-cyan-300 underline"
                >
                  Preview Rating Prompt
                </button>
              </div>

              <div className="space-y-2.5">
                {DIMENSIONS.map((dim) => {
                  const val = scorecard[dim.key];
                  const isWeakest = dim.key === weakest.key;
                  return (
                    <div
                      key={dim.key}
                      className={`rounded-xl p-3 border ${
                        isWeakest
                          ? 'bg-amber-500/8 border-amber-500/40'
                          : 'bg-slate-900/75 border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-white">
                            {dim.label}
                            {isWeakest && (
                              <span className="ml-2 text-[11px] font-normal text-amber-300">
                                · Priority focus
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">{dim.phaseHint}</div>
                        </div>

                        <div className="flex items-center gap-1" role="radiogroup" aria-label={`Rate ${dim.label}`}>
                          {[1, 2, 3, 4, 5].map((score) => (
                            <button
                              key={score}
                              type="button"
                              onClick={() =>
                                onUpdateScorecard({
                                  ...scorecard,
                                  [dim.key]: score,
                                  updatedAt: new Date().toISOString(),
                                })
                              }
                              aria-label={`${dim.label} ${score} out of 5`}
                              className={`w-7 h-7 rounded-md flex items-center justify-center text-xs font-mono transition-colors ${
                                score <= val
                                  ? 'bg-cyan-400 text-slate-950 font-semibold'
                                  : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                              }`}
                            >
                              {score}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right: Live FPS Sparkline, Hardware Profile & Preset Distribution */}
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-semibold text-white flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Frame-Rate Stability</span>
                  </span>
                  <span className="font-mono text-slate-400">{telemetry.screenSize} · {telemetry.devicePixelRatio.toFixed(1)}x DPR</span>
                </div>
                <div className="rounded-xl bg-[#070a10] border border-slate-800 p-3">
                  <svg viewBox="0 0 240 48" className="w-full h-14 overflow-visible" aria-label="FPS trend sparkline">
                    <line x1="0" y1="24" x2="240" y2="24" stroke="#334155" strokeDasharray="3 3" strokeWidth="1" />
                    <polyline
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth="2"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={sparkPoints}
                    />
                  </svg>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400 font-mono">
                    <span className="truncate max-w-[70%]" title={telemetry.gpuRenderer}>
                      GPU: {telemetry.gpuRenderer}
                    </span>
                    <span>45 FPS Auto-Degrade Guard</span>
                  </div>
                </div>
              </div>

              {/* Adaptive Quality Override */}
              <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-900/75 border border-slate-800 p-3">
                <div className="text-xs">
                  <div className="font-semibold text-white">Adaptive Quality Tier</div>
                  <div className="text-[11px] text-slate-400">
                    High (2x DPR + Shadows) · Balanced (1.5x) · Lite (1x)
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {(['high', 'balanced', 'lite'] as QualityTier[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => onSetQualityTier(t)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium capitalize ${
                        qualityTier === t
                          ? 'bg-slate-100 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Most Used Presets */}
              <div className="rounded-xl bg-slate-900/75 border border-slate-800 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">Preset Usage</span>
                  <span className="text-slate-400">Top: {mostUsedPreset.storyName}</span>
                </div>
                <div className="space-y-1.5">
                  {PRESET_ORDER.map((id) => {
                    const count = telemetry.presetUsage[id] ?? 0;
                    const pct = Math.round((count / totalPresetClicks) * 100);
                    return (
                      <div key={id} className="flex items-center gap-2 text-xs">
                        <span className="w-20 text-slate-300 truncate">{PRESETS[id].storyName}</span>
                        <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: PRESETS[id].swatch,
                            }}
                          />
                        </div>
                        <span className="w-8 text-right font-mono tabular-nums text-slate-400">
                          {count}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Phase 4 Reliability & Asset Testing Tools */}
          <div className="rounded-xl bg-slate-900/75 border border-slate-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Phase 4 Reliability & GLB Asset Pipeline
                </h3>
                <p className="text-xs text-slate-400">
                  Test Draco-ready local `.glb` loading (retry-once + browser Cache API) or inspect the WebGL 2D studio fallback.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".glb,.gltf"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-800 border border-slate-700 text-slate-100 hover:border-slate-500 transition-colors whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploading ? 'Loading GLB…' : 'Load Local .GLB'}</span>
                </button>
                {hasCustomGlb && (
                  <button
                    type="button"
                    onClick={() => {
                      onClearCustomGlb();
                      setGlbStatus('Restored procedural VannÐiamond Audio Relic.');
                    }}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-800 border border-slate-700 text-slate-200 hover:border-slate-500 whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore Relic</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onTriggerFallbackPreview();
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-800 border border-slate-700 text-slate-200 hover:border-slate-500 whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Test WebGL Fallback</span>
                </button>
              </div>
            </div>
            {glbStatus && (
              <div className="text-xs font-mono text-cyan-300 pt-1">{glbStatus}</div>
            )}
          </div>

          {/* Error Telemetry & Private Feedback Logs */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl bg-slate-900/75 border border-slate-800 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-white mb-2">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                <span>Error Telemetry ({telemetry.errors.length})</span>
              </div>
              {telemetry.errors.length === 0 ? (
                <div className="flex items-center gap-2 text-xs text-emerald-300 py-2">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Zero WebGL context losses or asset crashes recorded.</span>
                </div>
              ) : (
                <div className="space-y-1.5 max-h-32 overflow-y-auto">
                  {telemetry.errors.map((err, i) => (
                    <div key={i} className="text-[11px] font-mono text-slate-300 border-b border-slate-800/80 pb-1">
                      <span className="text-amber-300">{err.code}</span> · {err.message}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl bg-slate-900/75 border border-slate-800 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-white mb-2">
                <Star className="w-3.5 h-3.5 text-cyan-400" />
                <span>Private Feedback Inbox ({privateFeedback.length})</span>
              </div>
              {privateFeedback.length === 0 ? (
                <div className="text-xs text-slate-400 py-2">
                  Negative rating responses route here privately instead of public stores.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-32 overflow-y-auto">
                  {privateFeedback.map((fb) => (
                    <div key={fb.id} className="text-[11px] text-slate-300 border-b border-slate-800/80 pb-1">
                      <span className="text-cyan-300 font-medium">{fb.dimension}:</span> {fb.note}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

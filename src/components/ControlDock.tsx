import {
  Camera,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Grid,
  Layers,
  Link2,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  Sun,
  Video,
  Volume2,
  VolumeX,
  Box,
  History,
  Accessibility,
  Film,
  Flame,
  MonitorPlay,
} from 'lucide-react';
import { PRESETS, PRESET_ORDER, RELIC_SPECIMENS, SPATIAL_BLOCKS } from '../data/presets';
import { PublicDeployedContract } from './BaseContractStudioModal';
import { EcosystemLogoBar } from './BrandLogos';
import { StudioPlanId } from './PricingModal';
import {
  CameraAction,
  DockTab,
  PresetId,
  QualityTier,
  RelicSpecimenId,
  SpatialBlockId,
  ViewerSettings,
} from '../types/viewer';

interface ControlDockProps {
  settings: ViewerSettings;
  activeTab: DockTab;
  collapsed: boolean;
  qualityTier: QualityTier;
  autoDegraded: boolean;
  captureCount: number;
  activePlan: StudioPlanId;
  walletLabel?: string | null;
  hasSavedLook: boolean;
  tourActive: boolean;
  tourProgress: number;
  selectedBlock: SpatialBlockId | null;
  onSetTab: (tab: DockTab) => void;
  onToggleCollapsed: () => void;
  onSelectPreset: (id: PresetId) => void;
  onUpdateSettings: (patch: Partial<ViewerSettings>, toggleKey?: keyof {
    glowPass: number;
    grid: number;
    autoRotate: number;
    soundField: number;
    spatialBlocks: number;
  }) => void;
  onTriggerCamera: (action: CameraAction) => void;
  onCapture: () => void;
  onSaveLook: () => void;
  onRestoreLook: () => void;
  onShareLook: () => void;
  onSetQualityTier: (tier: QualityTier) => void;
  onSelectBlock: (id: SpatialBlockId) => void;
  onSelectSpecimen: (id: RelicSpecimenId) => void;
  onOpenLegal: (topic: 'privacy' | 'terms' | 'rwa') => void;
  onOpenNftStudio: () => void;
  onOpenFxStudio: () => void;
  onOpenTrilogy: () => void;
  onOpenMarketplace: () => void;
  onOpenMaps: () => void;
  onOpenPricing: () => void;
  onOpenWalletConnect: () => void;
  onOpenScorecard: () => void;
  onEnterScreensaver: () => void;
  onOpenShortcuts: () => void;
  onOpenMilestones: () => void;
  onOpenAiTab: (tab: 'chat' | 'elevenlabs' | 'pinata' | 'vault') => void;
  onOpenContractStudio: () => void;
  productionSealed: boolean;
  activeContract: PublicDeployedContract | null;
  cloudUserLabel?: string | null;
}

export function ControlDock({
  settings,
  activeTab,
  collapsed,
  qualityTier,
  autoDegraded,
  captureCount,
  activePlan,
  walletLabel,
  hasSavedLook,
  tourActive,
  tourProgress,
  selectedBlock,
  onSetTab,
  onToggleCollapsed,
  onSelectPreset,
  onUpdateSettings,
  onTriggerCamera,
  onCapture,
  onSaveLook,
  onRestoreLook,
  onShareLook,
  onSetQualityTier,
  onSelectBlock,
  onSelectSpecimen,
  onOpenLegal,
  onOpenNftStudio,
  onOpenFxStudio,
  onOpenTrilogy,
  onOpenMarketplace,
  onOpenMaps,
  onOpenPricing,
  onOpenWalletConnect,
  onOpenScorecard,
  onEnterScreensaver,
  onOpenShortcuts,
  onOpenMilestones,
  onOpenAiTab,
  onOpenContractStudio,
  productionSealed,
  activeContract,
  cloudUserLabel,
}: ControlDockProps) {
  const sovereignUnlocked = captureCount >= 5 || activePlan === 'sovereign';

  return (
    <div className="fixed bottom-0 inset-x-0 z-20 pointer-events-none flex flex-col items-center pb-1.5 md:pb-2.5 px-3">
      {/* Collapse / Expand Handle (Zen Mode — H) */}
      <div className="pointer-events-auto mb-2 flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Show studio controls (H)' : 'Hide studio controls (H)'}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0d111a]/95 border border-slate-700/80 text-xs font-medium text-slate-200 hover:text-white hover:border-slate-500 transition-colors shadow-lg whitespace-nowrap shrink-0"
        >
          {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>{collapsed ? 'Show Controls' : 'Hide Controls'}</span>
          <span className="hidden sm:inline text-[11px] font-mono text-slate-400">H</span>
        </button>

        {tourActive && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0d111a]/95 border border-cyan-500/40 text-xs text-cyan-200 shadow-lg whitespace-nowrap">
            <span>Orbit Showcase</span>
            <span className="font-mono tabular-nums text-cyan-400">
              {Math.round(tourProgress * 100)}%
            </span>
          </div>
        )}

        {autoDegraded && (
          <button
            type="button"
            onClick={() => onSetQualityTier('high')}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#14110a]/95 border border-amber-500/50 text-xs text-amber-200 hover:border-amber-400 transition-colors shadow-lg whitespace-nowrap"
            title="FPS dipped below 45 for 3s. Click to override back to High."
          >
            <span>Performance Mode ({qualityTier})</span>
            <span className="text-amber-400 underline">Override</span>
          </button>
        )}
      </div>

      {/* Unified Collapsible Dock Container */}
      <div
        className={`pointer-events-auto w-full max-w-[920px] rounded-2xl bg-[#0c1018]/96 border border-slate-800 shadow-2xl transition-transform duration-200 ease-out ${
          collapsed ? 'translate-y-[120%] opacity-0 pointer-events-none h-0 overflow-hidden border-0' : 'translate-y-0 opacity-100'
        }`}
      >
        {/* Top Row: Tabs + Quick Studio Actions */}
        <div className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-2 border-b border-slate-800/90 overflow-x-auto">
          <div className="flex items-center gap-1 shrink-0" role="tablist" aria-label="Control categories">
            {(
              [
                { id: 'presets', label: 'Presets', icon: Sparkles },
                { id: 'lighting', label: 'Light & FX', icon: Sun },
                { id: 'camera', label: 'Camera', icon: Video },
                { id: 'blocks', label: 'XR Blocks', icon: Box },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSetTab(id)}
                  className={`flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-100 text-slate-950'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Right Quick Actions (Sound-Field Cmd+K, HD FX GIF, NFT Studio, Share, Capture) */}
          <div className="hidden md:flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ soundEnabled: !settings.soundEnabled }, 'soundField')
              }
              aria-pressed={settings.soundEnabled}
              aria-label="Toggle generative sound-field (Command or Control K)"
              className={`flex items-center gap-1.5 px-2.5 py-2 min-h-[40px] rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                settings.soundEnabled
                  ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-200'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
              }`}
            >
              {settings.soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-cyan-300" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              <span>Audio</span>
              <span className="font-mono text-[10px] text-slate-400">⌘K</span>
            </button>

            <button
              type="button"
              onClick={onOpenFxStudio}
              aria-label="Open 7-second HD FX Meme & Emoji GIF Studio"
              className="flex items-center gap-1.5 px-2.5 py-2 min-h-[40px] rounded-lg text-xs font-medium bg-slate-900 border border-slate-800 text-slate-200 hover:text-white hover:border-cyan-500/60 transition-colors whitespace-nowrap shrink-0"
            >
              <Flame className="w-3.5 h-3.5 text-amber-300" />
              <span>HD FX</span>
            </button>

            <button
              type="button"
              onClick={onOpenNftStudio}
              aria-label="Open NFT Motion, Audio and OpenSea Studio"
              className="flex items-center gap-1.5 px-2.5 py-2 min-h-[40px] rounded-lg text-xs font-medium bg-slate-900 border border-slate-800 text-slate-200 hover:text-white hover:border-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Film className="w-3.5 h-3.5 text-cyan-300" />
              <span>NFT</span>
            </button>

            <button
              type="button"
              onClick={onShareLook}
              aria-label="Copy shareable link for current look"
              className="flex items-center gap-1.5 px-2.5 py-2 min-h-[40px] rounded-lg text-xs font-medium bg-slate-900 border border-slate-800 text-slate-200 hover:text-white hover:border-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Share</span>
            </button>

            <button
              type="button"
              onClick={onCapture}
              aria-label="Capture studio shot"
              className="flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Capture</span>
            </button>
          </div>
        </div>

        {/* Active Tab Panel */}
        <div className="px-3.5 py-3">
          {activeTab === 'presets' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                {PRESET_ORDER.map((id, idx) => {
                  const preset = PRESETS[id];
                  const isLocked = Boolean(preset.unlockRequirement && !sovereignUnlocked);
                  const active = settings.preset === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={isLocked}
                      onClick={() => onSelectPreset(id)}
                      aria-pressed={active}
                      aria-label={
                        isLocked
                          ? `${preset.storyName} preset locked. Capture ${preset.unlockRequirement} shots to unlock.`
                          : `${preset.storyName} lighting story (${preset.originalName}), shortcut ${idx + 1}`
                      }
                      className={`group flex flex-col items-start justify-between p-2.5 min-h-[58px] rounded-xl border text-left transition-colors ${
                        active
                          ? 'bg-slate-800/95 border-cyan-400/70 text-white'
                          : isLocked
                            ? 'bg-slate-900/50 border-slate-800/70 text-slate-500 cursor-not-allowed'
                            : 'bg-slate-900/90 border-slate-800 text-slate-200 hover:border-slate-600'
                      }`}
                    >
                      <div className="w-full flex items-center justify-between gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: preset.swatch }}
                        />
                        {isLocked ? (
                          <Lock className="w-3 h-3 text-slate-500" />
                        ) : (
                          <span className="font-mono text-[10px] text-slate-500">{idx + 1}</span>
                        )}
                      </div>
                      <div className="mt-1.5 w-full">
                        <div className="text-xs font-semibold truncate">{preset.storyName}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {isLocked ? `${captureCount}/5 captures` : preset.originalName}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Relic Vault Collection Switcher (001 / 005 .. 005 / 005) */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                <div className="text-xs text-slate-400 flex items-center gap-2">
                  <span className="text-slate-200 font-medium">Vault Collection</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-slate-300">
                    Relic {settings.specimenId} / 005
                  </span>
                </div>
                <div className="flex items-center gap-1 overflow-x-auto">
                  {RELIC_SPECIMENS.map((spec) => {
                    const unlocked =
                      spec.unlockedByDefault ||
                      captureCount >= spec.capturesToUnlock ||
                      activePlan === 'sovereign';
                    const active = settings.specimenId === spec.id;
                    return (
                      <button
                        key={spec.id}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => onSelectSpecimen(spec.id)}
                        className={`px-2.5 py-1.5 min-h-[34px] rounded-md text-xs font-mono tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-slate-100 text-slate-950 font-semibold'
                            : unlocked
                              ? 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                              : 'bg-slate-950 text-slate-600 border border-slate-900 cursor-not-allowed'
                        }`}
                        title={
                          unlocked
                            ? `${spec.name} · ${spec.caratWeight}`
                            : `Capture ${spec.capturesToUnlock} shots to unlock ${spec.name}`
                        }
                      >
                        {unlocked ? `#${spec.id}` : `#${spec.id} 🔒`}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'lighting' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 font-medium">Exposure</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {settings.exposure.toFixed(2)} EV
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.65}
                    max={1.85}
                    step={0.02}
                    value={settings.exposure}
                    onChange={(e) => onUpdateSettings({ exposure: Number(e.target.value) })}
                    className="studio-slider w-full h-7"
                    aria-label="Exposure"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 font-medium">Key Light</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {Math.round(settings.keyLightBoost * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.35}
                    max={1.8}
                    step={0.05}
                    value={settings.keyLightBoost}
                    onChange={(e) => onUpdateSettings({ keyLightBoost: Number(e.target.value) })}
                    className="studio-slider w-full h-7"
                    aria-label="Key light intensity"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 font-medium">Rim Fire</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {Math.round(settings.rimLightBoost * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.25}
                    max={1.9}
                    step={0.05}
                    value={settings.rimLightBoost}
                    onChange={(e) => onUpdateSettings({ rimLightBoost: Number(e.target.value) })}
                    className="studio-slider w-full h-7"
                    aria-label="Rim light intensity"
                  />
                </label>
              </div>

              {/* Optical Toggles & Adaptive Quality Tier */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ glowPass: !settings.glowPass }, 'glowPass')}
                    aria-pressed={settings.glowPass}
                    className={`flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                      settings.glowPass && !settings.reducedMotion
                        ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-200'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Glow Pass v2</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ showGrid: !settings.showGrid }, 'grid')}
                    aria-pressed={settings.showGrid}
                    className={`flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                      settings.showGrid
                        ? 'bg-slate-800 border-slate-600 text-white'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <Grid className="w-3.5 h-3.5" />
                    <span>Grid</span>
                    <span className="font-mono text-[10px] text-slate-400">G</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        reducedMotion: !settings.reducedMotion,
                        autoRotate: settings.reducedMotion ? true : false,
                        glowPass: settings.reducedMotion ? true : false,
                      })
                    }
                    aria-pressed={settings.reducedMotion}
                    className={`flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                      settings.reducedMotion
                        ? 'bg-slate-100 border-slate-100 text-slate-950'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <Accessibility className="w-3.5 h-3.5" />
                    <span>Reduced Motion</span>
                  </button>
                </div>

                {/* Quality Tier Override */}
                <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800">
                  <span className="px-2 text-[11px] text-slate-400 whitespace-nowrap">Quality</span>
                  {(['high', 'balanced', 'lite'] as QualityTier[]).map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => onSetQualityTier(tier)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                        qualityTier === tier
                          ? 'bg-slate-100 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {tier}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'camera' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onTriggerCamera('hero')}
                  className="flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-lg text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-white transition-colors whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Hero Angle</span>
                </button>

                <button
                  type="button"
                  onClick={() => onTriggerCamera('tour')}
                  className={`flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                    tourActive
                      ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                      : 'bg-slate-900 border-slate-800 text-slate-200 hover:border-slate-600'
                  }`}
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>Orbit Showcase (15s)</span>
                </button>

                <button
                  type="button"
                  onClick={() => onTriggerCamera('focus')}
                  className="flex items-center gap-1.5 px-3 py-2 min-h-[42px] rounded-lg text-xs font-medium bg-slate-900 border border-slate-800 text-slate-200 hover:border-slate-600 transition-colors whitespace-nowrap"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>Focus</span>
                  <span className="font-mono text-[10px] text-slate-400">F</span>
                </button>

                <button
                  type="button"
                  onClick={() => onTriggerCamera('reset')}
                  className="flex items-center gap-1.5 px-3 py-2 min-h-[42px] rounded-lg text-xs font-medium bg-slate-900 border border-slate-800 text-slate-200 hover:border-slate-600 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                  <span className="font-mono text-[10px] text-slate-400">R</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ autoRotate: !settings.autoRotate }, 'autoRotate')
                  }
                  aria-pressed={settings.autoRotate}
                  className="flex items-center gap-1.5 px-3 py-2 min-h-[42px] rounded-lg text-xs font-medium bg-slate-900 border border-slate-800 text-slate-200 hover:border-slate-600 transition-colors whitespace-nowrap"
                >
                  {settings.autoRotate ? (
                    <Pause className="w-3.5 h-3.5" />
                  ) : (
                    <Play className="w-3.5 h-3.5" />
                  )}
                  <span>{settings.autoRotate ? 'Pause Spin' : 'Auto-Rotate'}</span>
                  <span className="font-mono text-[10px] text-slate-400">Space</span>
                </button>
                <button
                  type="button"
                  onClick={onEnterScreensaver}
                  className="flex items-center gap-1.5 px-3 py-2 min-h-[42px] rounded-lg text-xs font-medium bg-slate-900 border border-slate-800 text-cyan-200 hover:border-cyan-400/60 transition-colors whitespace-nowrap"
                >
                  <MonitorPlay className="w-3.5 h-3.5" />
                  <span>Screensaver</span>
                  <span className="font-mono text-[10px] text-slate-400">S</span>
                </button>
              </div>

              {/* Persistence v2: Save / Restore Look + Camera */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onSaveLook}
                  className="flex items-center gap-1.5 px-3 py-2 min-h-[42px] rounded-lg text-xs font-medium bg-slate-900 border border-slate-800 text-slate-200 hover:border-slate-600 transition-colors whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Look</span>
                </button>
                <button
                  type="button"
                  disabled={!hasSavedLook}
                  onClick={onRestoreLook}
                  className={`flex items-center gap-1.5 px-3 py-2 min-h-[42px] rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                    hasSavedLook
                      ? 'bg-slate-900 border-slate-800 text-slate-200 hover:border-slate-600'
                      : 'bg-slate-950 border-slate-900 text-slate-600 cursor-not-allowed'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Restore</span>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'blocks' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {SPATIAL_BLOCKS.map((block) => {
                  const active = selectedBlock === block.id;
                  return (
                    <button
                      key={block.id}
                      type="button"
                      onClick={() => onSelectBlock(block.id)}
                      className={`p-2.5 min-h-[56px] rounded-xl border text-left transition-colors ${
                        active
                          ? 'bg-slate-800 border-cyan-400/70 text-white'
                          : 'bg-slate-900/90 border-slate-800 text-slate-200 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: block.accentHex }}
                        />
                        <span className="text-xs font-semibold truncate">{block.title}</span>
                      </div>
                      <div className="mt-1 text-[11px] text-slate-400 truncate">
                        {block.category}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Exploded Spatial View Slider + XR Layer Visibility */}
              <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-800/80">
                <label className="flex items-center gap-3 flex-1 min-w-[200px]">
                  <span className="text-xs font-medium text-slate-300 whitespace-nowrap">
                    Exploded Assembly
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={settings.exploded}
                    onChange={(e) => onUpdateSettings({ exploded: Number(e.target.value) })}
                    className="studio-slider flex-1 h-7"
                    aria-label="Exploded view separation"
                  />
                  <span className="font-mono text-xs tabular-nums text-slate-400 w-9 text-right">
                    {Math.round(settings.exploded * 100)}%
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings(
                      { showSpatialBlocks: !settings.showSpatialBlocks },
                      'spatialBlocks'
                    )
                  }
                  aria-pressed={settings.showSpatialBlocks}
                  className={`flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                    settings.showSpatialBlocks
                      ? 'bg-slate-800 border-slate-600 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{settings.showSpatialBlocks ? 'Blocks Visible' : 'Blocks Hidden'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Connected Ecosystem Logos & Working Links Strip (collapses cleanly in Zen Mode) */}
        <div className="px-3.5 py-2 border-t border-slate-800/80 bg-slate-950/60 rounded-b-2xl">
          <EcosystemLogoBar
            compact
            onOpenMarketplace={onOpenMarketplace}
            onOpenWallet={onOpenWalletConnect}
            onOpenNftStudio={onOpenNftStudio}
            onOpenPinata={() => onOpenAiTab('pinata')}
            onOpenElevenLabs={() => onOpenAiTab('elevenlabs')}
            onOpenGemini={() => onOpenAiTab('chat')}
            onOpenMaps={onOpenMaps}
            onOpenVault={() => onOpenAiTab('vault')}
          />
        </div>
      </div>

      {/* Mobile One-Thumb Sticky Bar (< md, >= 44px touch targets, <= 15% viewport height) */}
      <div className="md:hidden pointer-events-auto mt-2 w-full max-w-[520px] grid grid-cols-5 gap-1.5 p-1.5 rounded-2xl bg-[#0c1018]/98 border border-slate-800 shadow-2xl">
        <button
          type="button"
          onClick={() => onTriggerCamera('focus')}
          aria-label="Focus Relic"
          className="flex flex-col items-center justify-center min-h-[48px] rounded-xl text-slate-200 hover:bg-slate-800 active:bg-slate-800"
        >
          <Crosshair className="w-4 h-4" />
          <span className="mt-0.5 text-[10px] font-medium">Focus</span>
        </button>

        <button
          type="button"
          onClick={() => onTriggerCamera('reset')}
          aria-label="Reset camera"
          className="flex flex-col items-center justify-center min-h-[48px] rounded-xl text-slate-200 hover:bg-slate-800 active:bg-slate-800"
        >
          <RotateCcw className="w-4 h-4" />
          <span className="mt-0.5 text-[10px] font-medium">Reset</span>
        </button>

        <button
          type="button"
          onClick={onCapture}
          aria-label="Capture Relic shot"
          className="flex flex-col items-center justify-center min-h-[48px] rounded-xl bg-cyan-400 text-slate-950 font-semibold active:bg-cyan-300"
        >
          <Camera className="w-4 h-4" />
          <span className="mt-0.5 text-[10px]">Capture</span>
        </button>

        <button
          type="button"
          onClick={() =>
            onUpdateSettings({ soundEnabled: !settings.soundEnabled }, 'soundField')
          }
          aria-label="Toggle Sound-Field"
          className={`flex flex-col items-center justify-center min-h-[48px] rounded-xl ${
            settings.soundEnabled ? 'text-cyan-300 bg-cyan-500/15' : 'text-slate-200 hover:bg-slate-800'
          }`}
        >
          {settings.soundEnabled ? (
            <Volume2 className="w-4 h-4" />
          ) : (
            <VolumeX className="w-4 h-4" />
          )}
          <span className="mt-0.5 text-[10px] font-medium">Audio</span>
        </button>

        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-label="Toggle studio dock"
          className="flex flex-col items-center justify-center min-h-[48px] rounded-xl text-slate-200 hover:bg-slate-800 active:bg-slate-800"
        >
          <Sliders className="w-4 h-4" />
          <span className="mt-0.5 text-[10px] font-medium">{collapsed ? 'Studio' : 'Close'}</span>
        </button>
      </div>

      {/* Quiet Vann Family Ventures LLC Legal Footer */}
      <footer
        className="pointer-events-auto mt-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 px-3 py-0.5 text-[11px] text-slate-400/90"
        aria-label="Legal footer"
      >
        <span className="whitespace-nowrap">© {new Date().getFullYear()} Vann Family Ventures LLC</span>
        <span aria-hidden="true">·</span>
        <span className="hidden sm:inline whitespace-nowrap">VannÐiamond XJ Studios</span>
        <span className="hidden sm:inline" aria-hidden="true">·</span>
        <button
          type="button"
          onClick={() => onOpenLegal('terms')}
          className="hover:text-slate-200 underline-offset-2 hover:underline transition-colors whitespace-nowrap"
        >
          Terms
        </button>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={() => onOpenLegal('privacy')}
          className="hover:text-slate-200 underline-offset-2 hover:underline transition-colors whitespace-nowrap"
        >
          Privacy
        </button>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={() => onOpenLegal('rwa')}
          className="hover:text-slate-200 underline-offset-2 hover:underline transition-colors whitespace-nowrap"
        >
          RWA+ Disclosure
        </button>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={onOpenTrilogy}
          className="hover:text-cyan-300 underline-offset-2 hover:underline transition-colors whitespace-nowrap"
        >
          3×7s Trilogy
        </button>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={onOpenMarketplace}
          className="hover:text-cyan-300 underline-offset-2 hover:underline transition-colors whitespace-nowrap"
        >
          Marketplace
        </button>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={onOpenMaps}
          className="hover:text-slate-200 underline-offset-2 hover:underline transition-colors whitespace-nowrap"
        >
          Vault Map
        </button>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={onOpenWalletConnect}
          className={`underline-offset-2 hover:underline transition-colors whitespace-nowrap ${
            walletLabel ? 'text-emerald-300 hover:text-emerald-200' : 'hover:text-slate-200'
          }`}
        >
          {walletLabel ? `Base · ${walletLabel}` : 'Base / WalletConnect'}
        </button>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={onOpenPricing}
          className="hover:text-slate-200 underline-offset-2 hover:underline transition-colors whitespace-nowrap"
        >
          Plans
        </button>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={() => onOpenAiTab('elevenlabs')}
          className="hover:text-cyan-300 underline-offset-2 hover:underline transition-colors whitespace-nowrap"
        >
          ElevenLabs VB
        </button>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={() => onOpenAiTab('pinata')}
          className="hover:text-cyan-300 underline-offset-2 hover:underline transition-colors whitespace-nowrap"
        >
          Pinata IPFS
        </button>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={() => onOpenAiTab('vault')}
          className={`underline-offset-2 hover:underline transition-colors whitespace-nowrap ${
            cloudUserLabel ? 'text-cyan-300 hover:text-cyan-200' : 'hover:text-slate-200'
          }`}
        >
          {cloudUserLabel ? `Vault · ${cloudUserLabel}` : 'Cloud Vault'}
        </button>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={onOpenContractStudio}
          className={`underline-offset-2 hover:underline transition-colors whitespace-nowrap ${
            productionSealed
              ? 'text-emerald-300 hover:text-emerald-200 font-medium'
              : 'text-amber-300 hover:text-amber-200 font-medium'
          }`}
        >
          {productionSealed
            ? activeContract?.verified
              ? 'BaseScan Verified Contract'
              : 'Base Contract'
            : 'Deploy Base .sol (Dev)'}
        </button>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={onOpenMilestones}
          className="hover:text-slate-200 underline-offset-2 hover:underline transition-colors whitespace-nowrap"
        >
          Milestones
        </button>
        {!productionSealed && (
          <>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onOpenScorecard}
              className="hover:text-slate-200 underline-offset-2 hover:underline transition-colors whitespace-nowrap"
            >
              Scorecard
            </button>
          </>
        )}
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={onOpenShortcuts}
          className="hover:text-slate-200 underline-offset-2 hover:underline transition-colors whitespace-nowrap"
        >
          Shortcuts
        </button>
      </footer>
    </div>
  );
}

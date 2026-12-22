import { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { PRESETS, PRESET_ORDER } from '../data/presets';
import { PresetId } from '../types/viewer';

interface ScreensaverOverlayProps {
  active: boolean;
  motionEnabled: boolean;
  soundEnabled: boolean;
  ambientCycle: boolean;
  activePreset: PresetId;
  sovereignUnlocked: boolean;
  specimenName: string;
  onToggleMotion: () => void;
  onToggleSound: () => void;
  onToggleAmbientCycle: () => void;
  onSelectPreset: (id: PresetId) => void;
  onExit: () => void;
}

export function ScreensaverOverlay({
  active,
  motionEnabled,
  soundEnabled,
  ambientCycle,
  activePreset,
  sovereignUnlocked,
  specimenName,
  onToggleMotion,
  onToggleSound,
  onToggleAmbientCycle,
  onSelectPreset,
  onExit,
}: ScreensaverOverlayProps) {
  const [controlsVisible, setControlsVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const hideTimerRef = useRef<number | null>(null);

  // Auto-hide controls after 3.5 seconds of cursor stillness for pure unobstructed artistry
  useEffect(() => {
    if (!active) return;

    const wakeControls = () => {
      setControlsVisible(true);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 3500);
    };

    wakeControls();
    window.addEventListener('pointermove', wakeControls);
    window.addEventListener('pointerdown', wakeControls);
    window.addEventListener('keydown', wakeControls);

    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      window.removeEventListener('pointermove', wakeControls);
      window.removeEventListener('pointerdown', wakeControls);
      window.removeEventListener('keydown', wakeControls);
    };
  }, [active]);

  // Ambient lighting story drift every 18s when Ambient Cycle is enabled
  useEffect(() => {
    if (!active || !ambientCycle) return;
    const available = PRESET_ORDER.filter(
      (id) => !PRESETS[id].unlockRequirement || sovereignUnlocked
    );
    const interval = window.setInterval(() => {
      const idx = available.indexOf(activePreset);
      const next = available[(idx + 1) % available.length];
      if (next) onSelectPreset(next);
    }, 18000);
    return () => window.clearInterval(interval);
  }, [active, ambientCycle, activePreset, sovereignUnlocked, onSelectPreset]);

  // Sync fullscreen status
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  if (!active) return null;

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be restricted inside embedded iframes; full-viewport screensaver stays active
    }
  };

  const preset = PRESETS[activePreset];

  return (
    <div
      className="fixed inset-0 z-30 pointer-events-none flex flex-col justify-between p-5"
      aria-label="Personal Creative Screensaver Mode"
    >
      {/* Subtle auto-hiding top-left signature watermark */}
      <div
        className={`transition-opacity duration-500 ${
          controlsVisible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="text-xs font-semibold text-white tracking-tight">
          VannÐiamond XJ Studios
        </div>
        <div className="text-[11px] text-slate-400">
          {specimenName} · {preset.storyName} · Creative Screensaver
        </div>
      </div>

      {/* Auto-hiding minimal bottom control bar */}
      <div
        className={`pointer-events-auto mx-auto transition-opacity duration-500 ${
          controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-[#0b0f17]/94 border border-slate-700/80 px-3.5 py-2.5 shadow-2xl">
          <button
            type="button"
            onClick={onToggleMotion}
            aria-pressed={motionEnabled}
            className={`flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
              motionEnabled
                ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-100'
                : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
            }`}
          >
            {motionEnabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>Motion {motionEnabled ? 'On' : 'Off'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            className={`flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
              soundEnabled
                ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-100'
                : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            <span>Sound {soundEnabled ? 'On' : 'Off'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleAmbientCycle}
            aria-pressed={ambientCycle}
            className={`flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
              ambientCycle
                ? 'bg-slate-100 border-slate-100 text-slate-950'
                : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Auto-Mood {ambientCycle ? 'On' : 'Off'}</span>
          </button>

          {/* Compact Lighting Swatches */}
          <div className="hidden sm:flex items-center gap-1.5 px-2 border-l border-r border-slate-800">
            {PRESET_ORDER.map((id) => {
              const p = PRESETS[id];
              const locked = Boolean(p.unlockRequirement && !sovereignUnlocked);
              if (locked) return null;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectPreset(id)}
                  title={p.storyName}
                  aria-label={`Screensaver mood ${p.storyName}`}
                  className={`w-5 h-5 rounded-full border-2 transition-transform ${
                    activePreset === id
                      ? 'border-white scale-110'
                      : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: p.swatch }}
                />
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium bg-slate-900 border border-slate-800 text-slate-200 hover:border-slate-600 transition-colors whitespace-nowrap"
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">{isFullscreen ? 'Window' : 'Fullscreen'}</span>
          </button>

          <button
            type="button"
            onClick={onExit}
            aria-label="Exit screensaver mode (Escape)"
            className="flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold bg-white text-slate-950 hover:bg-slate-200 transition-colors whitespace-nowrap"
          >
            <X className="w-3.5 h-3.5" />
            <span>Exit</span>
          </button>
        </div>
      </div>
    </div>
  );
}

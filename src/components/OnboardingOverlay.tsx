import { Check, X } from 'lucide-react';
import { PresetId } from '../types/viewer';

interface OnboardingOverlayProps {
  visible: boolean;
  hasOrbited: boolean;
  hasTriedPreset: boolean;
  hasCaptured: boolean;
  onQuickPreset: (id: PresetId) => void;
  onQuickCapture: () => void;
  onDismiss: () => void;
}

export function OnboardingOverlay({
  visible,
  hasOrbited,
  hasTriedPreset,
  hasCaptured,
  onQuickPreset,
  onQuickCapture,
  onDismiss,
}: OnboardingOverlayProps) {
  if (!visible) return null;

  const completedAll = hasOrbited && hasTriedPreset && hasCaptured;

  return (
    <div
      className="fixed top-20 left-1/2 -translate-x-1/2 z-20 w-[min(92vw,540px)] rounded-xl bg-[#0c1018]/95 border border-slate-700/80 px-4 py-3 shadow-2xl"
      role="region"
      aria-label="Quick start guide"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="text-xs font-semibold text-white">
          {completedAll ? 'Ready to explore' : '10-Second Studio Walkthrough'}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss guide forever"
          className="flex items-center gap-1 text-xs text-slate-400 hover:text-white transition-colors whitespace-nowrap"
        >
          <span>Dismiss</span>
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div
          className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs ${
            hasOrbited
              ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
              : 'bg-slate-900/90 border-slate-800 text-slate-200'
          }`}
        >
          <span className="w-4 h-4 rounded-full flex items-center justify-center bg-slate-800 text-[10px] font-mono shrink-0">
            {hasOrbited ? <Check className="w-3 h-3 text-emerald-300" /> : '1'}
          </span>
          <span className="truncate">Drag to orbit</span>
        </div>

        <button
          type="button"
          onClick={() => onQuickPreset('ember')}
          className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs text-left transition-colors ${
            hasTriedPreset
              ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
              : 'bg-slate-900/90 border-slate-800 text-slate-200 hover:border-slate-600'
          }`}
        >
          <span className="w-4 h-4 rounded-full flex items-center justify-center bg-slate-800 text-[10px] font-mono shrink-0">
            {hasTriedPreset ? <Check className="w-3 h-3 text-emerald-300" /> : '2'}
          </span>
          <span className="truncate">Try Signature → Energy</span>
        </button>

        <button
          type="button"
          onClick={onQuickCapture}
          className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs text-left transition-colors ${
            hasCaptured
              ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
              : 'bg-slate-900/90 border-slate-800 text-slate-200 hover:border-slate-600'
          }`}
        >
          <span className="w-4 h-4 rounded-full flex items-center justify-center bg-slate-800 text-[10px] font-mono shrink-0">
            {hasCaptured ? <Check className="w-3 h-3 text-emerald-300" /> : '3'}
          </span>
          <span className="truncate">Tap Capture</span>
        </button>
      </div>
    </div>
  );
}

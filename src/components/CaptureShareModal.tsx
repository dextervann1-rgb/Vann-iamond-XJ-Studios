import { useState } from 'react';
import { Award, Check, Copy, Download, Share2, X } from 'lucide-react';
import { PRESETS, RELIC_SPECIMENS } from '../data/presets';
import { CaptureArtifact } from '../types/viewer';

interface CaptureShareModalProps {
  artifact: CaptureArtifact | null;
  onClose: () => void;
  onShareTracked: () => void;
  onSelectSovereign: () => void;
  onOpenNftStudio: () => void;
}

export function CaptureShareModal({
  artifact,
  onClose,
  onShareTracked,
  onSelectSovereign,
  onOpenNftStudio,
}: CaptureShareModalProps) {
  const [includeSpecStamp, setIncludeSpecStamp] = useState(true);
  const [copiedShare, setCopiedShare] = useState(false);

  if (!artifact) return null;

  const preset = PRESETS[artifact.preset];
  const specimen =
    RELIC_SPECIMENS.find((s) => s.id === artifact.specimenId) ?? RELIC_SPECIMENS[2];
  const progressPct = Math.min(100, (artifact.captureNumber / 5) * 100);
  const remaining = Math.max(0, 5 - artifact.captureNumber);

  const shareCaption = `Captured ${specimen.name} (${specimen.caratWeight}) in "${preset.storyName}" studio lighting at VannÐiamond XJ Studios. Inspect my exact RWA+ look: ${artifact.shareUrl} #VannDiamondXJ #RWA #Spatial3D`;

  const renderFinalDataUrl = async (): Promise<string> => {
    if (!includeSpecStamp) return artifact.dataUrl;
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || 1280;
        const h = img.naturalHeight || 720;
        const footerH = Math.max(64, Math.round(h * 0.085));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h + footerH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(artifact.dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);

        // Editorial museum spec footer strip
        ctx.fillStyle = '#090c12';
        ctx.fillRect(0, h, w, footerH);
        ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
        ctx.fillRect(0, h, w, 1);

        const padX = Math.round(w * 0.032);
        const fontSizeTitle = Math.max(15, Math.round(footerH * 0.31));
        const fontSizeMeta = Math.max(12, Math.round(footerH * 0.23));

        ctx.fillStyle = '#f8fafc';
        ctx.font = `600 ${fontSizeTitle}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(
          `VannÐiamond XJ Studios · ${specimen.name} (${specimen.indexLabel})`,
          padX,
          h + Math.round(footerH * 0.6)
        );

        const rightLabel = `${preset.storyName} · ${specimen.caratWeight} · © Vann Family Ventures LLC`;
        ctx.fillStyle = '#94a3b8';
        ctx.font = `500 ${fontSizeMeta}px "JetBrains Mono", monospace`;
        const textWidth = ctx.measureText(rightLabel).width;
        ctx.fillText(rightLabel, w - padX - textWidth, h + Math.round(footerH * 0.6));

        resolve(canvas.toDataURL('image/png', 1.0));
      };
      img.onerror = () => resolve(artifact.dataUrl);
      img.src = artifact.dataUrl;
    });
  };

  const handleDownload = async () => {
    const url = await renderFinalDataUrl();
    const a = document.createElement('a');
    a.href = url;
    a.download = `vanndiamond-xj-relic-${specimen.id}-${preset.id}.png`;
    a.click();
  };

  const handleShare = async () => {
    onShareTracked();
    if (navigator.share) {
      try {
        await navigator.share({
          title: `VannÐiamond XJ Studios — ${specimen.name}`,
          text: shareCaption,
          url: artifact.shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    try {
      await navigator.clipboard.writeText(shareCaption);
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 2400);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Captured studio shot preview"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-[#0c1018] border border-slate-700/90 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-white">Studio Capture Ready</h2>
            <div className="mt-0.5 text-xs text-slate-400 flex items-center gap-2">
              <span>{specimen.name}</span>
              <span aria-hidden="true">·</span>
              <span>{preset.storyName} Light</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">Shot #{artifact.captureNumber}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close capture preview"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Captured Image Frame */}
        <div className="p-5 space-y-4">
          <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-[#06080d]">
            <img
              src={artifact.dataUrl}
              alt={`Captured 3D studio render of ${specimen.name} in ${preset.storyName} lighting`}
              className="w-full max-h-[340px] object-contain mx-auto block"
            />
            {includeSpecStamp && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#090c12] border-t border-slate-800 text-[11px]">
                <span className="font-semibold text-slate-100">
                  VannÐiamond XJ Studios · {specimen.name} ({specimen.indexLabel})
                </span>
                <span className="font-mono text-slate-400">
                  {preset.storyName} · {specimen.caratWeight} · {specimen.tokenStandard}
                </span>
              </div>
            )}
          </div>

          {/* Unlock Celebratory Banner or Progression Bar (Phase 5) */}
          {artifact.justUnlockedSovereign ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-500/12 border border-amber-400/40 p-3.5">
              <div className="flex items-center gap-2.5 text-xs text-amber-100">
                <Award className="w-4 h-4 text-amber-300 shrink-0" />
                <span>
                  <strong>Sovereign Collector Preset Unlocked</strong> — plus Relic 005 Master Reserve in your Vault Collection.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSelectSovereign();
                  onClose();
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors whitespace-nowrap"
              >
                Apply Sovereign
              </button>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">
                  {remaining === 0
                    ? 'Sovereign Collector Preset Unlocked'
                    : `Unlock Sovereign Preset (${remaining} more ${remaining === 1 ? 'capture' : 'captures'})`}
                </span>
                <span className="font-mono tabular-nums text-slate-400">
                  {Math.min(5, artifact.captureNumber)} / 5
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-cyan-400 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          {/* Actions Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeSpecStamp}
                onChange={(e) => setIncludeSpecStamp(e.target.checked)}
                className="rounded border-slate-600 bg-slate-900 accent-cyan-400"
              />
              <span>Include RWA+ Museum Spec Bar</span>
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenNftStudio();
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-cyan-300 hover:border-cyan-400 transition-colors whitespace-nowrap"
              >
                <span>Mint / OpenSea</span>
              </button>

              <button
                type="button"
                onClick={handleShare}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-100 hover:border-slate-500 transition-colors whitespace-nowrap"
              >
                {copiedShare ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Caption & Link Copied</span>
                  </>
                ) : (
                  <>
                    {typeof navigator !== 'undefined' && 'share' in navigator ? (
                      <Share2 className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>Share Shot + Look</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleDownload}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PNG</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

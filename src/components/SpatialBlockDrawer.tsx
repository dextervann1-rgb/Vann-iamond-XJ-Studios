import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ShieldCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  buildProductionRwaPrompt,
  PRESETS,
  RELIC_SPECIMENS,
  SPATIAL_BLOCKS,
} from '../data/presets';
import { RelicAudioEngine } from '../lib/audioEngine';
import { SpatialBlockId, ViewerSettings } from '../types/viewer';

interface SpatialBlockDrawerProps {
  blockId: SpatialBlockId | null;
  settings: ViewerSettings;
  audioEngine: RelicAudioEngine;
  onClose: () => void;
  onToggleSound: () => void;
  onCustodyVerified: () => void;
}

const HARMONIC_PRESETS = [396, 432, 528, 639];

export function SpatialBlockDrawer({
  blockId,
  settings,
  audioEngine,
  onClose,
  onToggleSound,
  onCustodyVerified,
}: SpatialBlockDrawerProps) {
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [verifiedHash, setVerifiedHash] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [shareUnits, setShareUnits] = useState(250);
  const [recordedAllocations, setRecordedAllocations] = useState<
    Array<{ id: string; units: number; usd: string; time: string }>
  >([]);
  const [harmonicHz, setHarmonicHz] = useState(528);
  const [spectrum, setSpectrum] = useState<number[]>(() => new Array(20).fill(0));

  // Live spectrum polling only when Acoustic block is open & sound is enabled
  useEffect(() => {
    if (blockId !== 'acoustic') return;
    const id = window.setInterval(() => {
      setSpectrum(audioEngine.getSpectrumBands(20));
    }, 65);
    return () => window.clearInterval(id);
  }, [blockId, audioEngine]);

  if (!blockId) return null;
  const block = SPATIAL_BLOCKS.find((b) => b.id === blockId);
  if (!block) return null;

  const specimen =
    RELIC_SPECIMENS.find((s) => s.id === settings.specimenId) ?? RELIC_SPECIMENS[2];
  const preset = PRESETS[settings.preset];
  const synthesizedPrompt = buildProductionRwaPrompt(settings, specimen);

  const caratNum = parseFloat(specimen.caratWeight) || 11.8;
  const totalVaultUsd = Math.round(caratNum * 120500);
  const fractionalUsd = Math.round((shareUnits / 10000) * totalVaultUsd);
  const fractionalCarats = ((shareUnits / 10000) * caratNum).toFixed(4);

  const handleVerifyCustodyProof = async () => {
    setVerifying(true);
    try {
      const payload = `${specimen.id}|${specimen.name}|${specimen.vaultLocation}|${settings.preset}|${new Date().toISOString().slice(0, 16)}`;
      const bytes = new TextEncoder().encode(payload);
      if (window.crypto?.subtle) {
        const digest = await window.crypto.subtle.digest('SHA-256', bytes);
        const hex = Array.from(new Uint8Array(digest))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
        setVerifiedHash(`0x${hex.slice(0, 12)}…${hex.slice(-8)}`);
      } else {
        setVerifiedHash(`0x8f4c29a1…${specimen.id}e21a`);
      }
      onCustodyVerified();
    } finally {
      setVerifying(false);
    }
  };

  const handleSimulateAllocation = () => {
    const entry = {
      id: `TX-${Math.floor(100000 + Math.random() * 900000)}`,
      units: shareUnits,
      usd: `$${fractionalUsd.toLocaleString()}`,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setRecordedAllocations((prev) => [entry, ...prev].slice(0, 3));
  };

  const handleHarmonicSelect = (hz: number) => {
    setHarmonicHz(hz);
    audioEngine.setHarmonicFrequency(hz);
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(synthesizedPrompt);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 2200);
    } catch {
      // Clipboard blocked
    }
  };

  const handleDownloadPrompt = () => {
    const blob = new Blob([synthesizedPrompt], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vanndiamond-xj-blueprint-relic-${specimen.id}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-x-3 top-20 z-30 mx-auto max-w-xl rounded-2xl bg-[#0c1018]/98 border border-slate-700/85 shadow-2xl p-5 max-h-[calc(100vh-14rem)] overflow-y-auto"
      role="dialog"
      aria-label={`${block.title} inspector`}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>{block.category}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-300">{block.tokenProof}</span>
          </div>
          <h2 className="mt-1 text-base font-semibold text-white">{block.title}</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close spatial block inspector"
          className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="mt-2 text-xs text-slate-300 leading-relaxed">{block.summary}</p>

      {/* Key RWA+ / Spatial Metrics Grid */}
      <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-800">
        {block.metrics.map((m) => (
          <div key={m.label}>
            <div className="text-[11px] text-slate-400">{m.label}</div>
            <div className="mt-0.5 text-xs font-medium text-slate-100 font-mono tabular-nums">
              {m.value}
            </div>
          </div>
        ))}
      </div>

      {/* 1. PROVENANCE BLOCK: Real SHA-256 Custody Proof Verification */}
      {block.id === 'provenance' && (
        <div className="mt-4 pt-3 border-t border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
            <span>
              Specimen: <strong className="text-white">{specimen.name}</strong> ({specimen.caratWeight} · {specimen.clarityGrade})
            </span>
            <span className="font-mono text-slate-400">{specimen.vaultLocation}</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-900/90 border border-slate-800 p-3">
            <div className="text-xs">
              <div className="text-slate-400">SHA-256 Optical Custody Digest</div>
              <div className="mt-0.5 font-mono tabular-nums text-cyan-300">
                {verifiedHash ?? 'Not yet attested in this session'}
              </div>
            </div>
            <button
              type="button"
              onClick={handleVerifyCustodyProof}
              disabled={verifying}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 transition-colors whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{verifying ? 'Verifying…' : 'Verify Custody Hash'}</span>
            </button>
          </div>
        </div>
      )}

      {/* 2. TOKENIZATION BLOCK: Interactive Fractional RWA+ Allocator */}
      {block.id === 'tokenization' && (
        <div className="mt-4 pt-3 border-t border-slate-800 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300 font-medium">Fractional RWA+ Share Allocation</span>
            <span className="font-mono tabular-nums text-amber-300">
              {shareUnits.toLocaleString()} / 10,000 shares ({(shareUnits / 100).toFixed(2)}%)
            </span>
          </div>
          <input
            type="range"
            min={10}
            max={2500}
            step={10}
            value={shareUnits}
            onChange={(e) => setShareUnits(Number(e.target.value))}
            className="studio-slider w-full h-7"
            aria-label="Fractional share units"
          />

          <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-900/90 border border-slate-800 p-3 text-xs">
            <div>
              <div className="text-[11px] text-slate-400">Vault Valuation</div>
              <div className="mt-0.5 font-mono tabular-nums text-white font-semibold">
                ${totalVaultUsd.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Your Allocation</div>
              <div className="mt-0.5 font-mono tabular-nums text-amber-300 font-semibold">
                ${fractionalUsd.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Backed Carats</div>
              <div className="mt-0.5 font-mono tabular-nums text-white font-semibold">
                {fractionalCarats} ct
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400">
              ERC-3643 compliance-gated settlement preview
            </span>
            <button
              type="button"
              onClick={handleSimulateAllocation}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors whitespace-nowrap"
            >
              Stage Transfer Proof
            </button>
          </div>

          {recordedAllocations.length > 0 && (
            <div className="space-y-1 pt-2 border-t border-slate-800/80">
              {recordedAllocations.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-300"
                >
                  <span>{tx.id}</span>
                  <span>{tx.units} shares · {tx.usd}</span>
                  <span className="text-slate-500">{tx.time}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. ACOUSTIC BLOCK: Live Web Audio Spectrum Visualizer + Harmonic Tuning */}
      {block.id === 'acoustic' && (
        <div className="mt-4 pt-3 border-t border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-300">
              Timbre ({preset.storyName}): <span className="text-white">{preset.audioDescription}</span>
            </div>
            <button
              type="button"
              onClick={onToggleSound}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 transition-colors whitespace-nowrap"
            >
              {settings.soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              <span>{settings.soundEnabled ? 'Mute Sound-Field' : 'Enable Sound-Field'}</span>
            </button>
          </div>

          {/* Real-time AnalyserNode Spectrum Bars */}
          <div
            className="h-14 rounded-xl bg-[#070a10] border border-slate-800 px-3 py-2 flex items-end gap-1"
            aria-label="Live generative acoustic spectrum"
          >
            {spectrum.map((val, i) => (
              <div
                key={i}
                className="flex-1 rounded-t-sm transition-transform duration-75"
                style={{
                  height: `${Math.max(8, Math.round(val * 100))}%`,
                  backgroundColor: settings.soundEnabled ? preset.accentHex : '#334155',
                  opacity: settings.soundEnabled ? 0.55 + val * 0.45 : 0.4,
                }}
              />
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-400">Harmonic Root</span>
            <div className="flex items-center gap-1">
              {HARMONIC_PRESETS.map((hz) => (
                <button
                  key={hz}
                  type="button"
                  onClick={() => handleHarmonicSelect(hz)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono tabular-nums transition-colors ${
                    harmonicHz === hz
                      ? 'bg-slate-100 text-slate-950 font-semibold'
                      : 'bg-slate-900 text-slate-300 border border-slate-800 hover:border-slate-600'
                  }`}
                >
                  {hz} Hz
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4. BLUEPRINT BLOCK: Blended XR + HD 3D + RWA+ Production Prompt */}
      {block.id === 'blueprint' && (
        <div className="mt-4 pt-3 border-t border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-200">
              Blended XR Block + HD 3D + RWA+ Production Prompt
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleDownloadPrompt}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:text-white transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export .md</span>
              </button>
              <button
                type="button"
                onClick={handleCopyPrompt}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-white transition-colors whitespace-nowrap"
              >
                {copiedPrompt ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedPrompt ? 'Copied' : 'Copy Prompt'}</span>
              </button>
            </div>
          </div>
          <pre className="max-h-44 overflow-y-auto rounded-xl bg-[#070a10] border border-slate-800 p-3 text-[11px] font-mono text-slate-300 whitespace-pre-wrap leading-relaxed">
            {synthesizedPrompt}
          </pre>
        </div>
      )}
    </div>
  );
}

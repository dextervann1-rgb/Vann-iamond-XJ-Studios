import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CloudUpload,
  Download,
  ExternalLink,
  Film,
  Layers,
  Play,
  Repeat,
  Square,
  Store,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { PRESETS, PRESET_ORDER, RELIC_SPECIMENS } from '../data/presets';
import { RelicAudioEngine } from '../lib/audioEngine';
import { OPENSEA_STUDIO_CREATE_URL } from '../lib/nftStudio';
import { CameraAction, PresetId, RelicSpecimenId } from '../types/viewer';
import { OpenSeaLogo, PinataLogo, VannDiamondLogo } from './BrandLogos';

export type TrilogyTransition = 'crossfade' | 'prism_flash' | 'hard_cut';
export type TrilogyFxStyle = 'clean' | 'prism_pulse' | 'hologram_drip' | 'vibe_shake' | 'spotlight';

export interface TrilogyActConfig {
  actNumber: 1 | 2 | 3;
  title: string;
  caption: string;
  emoji: string;
  preset: PresetId;
  specimenId: RelicSpecimenId;
  cameraAction: CameraAction;
  fxStyle: TrilogyFxStyle;
  includeAudio: boolean;
}

export interface PublishedTrilogyDraft {
  title: string;
  description: string;
  durationSec: number;
  hasAudio: boolean;
  hasMotion: boolean;
  previewDataUrl: string | null;
  ipfsCid?: string;
  acts: Array<{
    act: number;
    title: string;
    preset: PresetId;
    specimenId: RelicSpecimenId;
    durationSec: number;
  }>;
}

interface TrilogySequencerModalProps {
  open: boolean;
  audioEngine: RelicAudioEngine;
  sovereignUnlocked: boolean;
  getCanvas: () => HTMLCanvasElement | null;
  captureSnapshot: () => string | null;
  onApplyStageStep: (step: {
    preset: PresetId;
    specimenId: RelicSpecimenId;
    cameraAction: CameraAction;
    enableAudio: boolean;
  }) => void;
  onPublishToMarketplace: (draft: PublishedTrilogyDraft) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

const DEFAULT_ACTS: [TrilogyActConfig, TrilogyActConfig, TrilogyActConfig] = [
  {
    actNumber: 1,
    title: 'Act I · Starlight Awakening',
    caption: 'ACT I · GENESIS',
    emoji: '💎',
    preset: 'aurora',
    specimenId: '001',
    cameraAction: 'hero',
    fxStyle: 'prism_pulse',
    includeAudio: true,
  },
  {
    actNumber: 2,
    title: 'Act II · Chromatic Fracture',
    caption: 'ACT II · PRISM FIRE',
    emoji: '✨',
    preset: 'prism',
    specimenId: '002',
    cameraAction: 'tour',
    fxStyle: 'hologram_drip',
    includeAudio: true,
  },
  {
    actNumber: 3,
    title: 'Act III · Vault Crown Finale',
    caption: 'ACT III · VANNDIAMOND XJ',
    emoji: '👑',
    preset: 'ember',
    specimenId: '003',
    cameraAction: 'focus',
    fxStyle: 'spotlight',
    includeAudio: true,
  },
];

export function TrilogySequencerModal({
  open,
  audioEngine,
  sovereignUnlocked,
  getCanvas,
  captureSnapshot,
  onApplyStageStep,
  onPublishToMarketplace,
  onClose,
  onToast,
}: TrilogySequencerModalProps) {
  const [trilogyTitle, setTrilogyTitle] = useState('VannÐiamond XJ — 3×7s Master Trilogy');
  const [acts, setActs] = useState<[TrilogyActConfig, TrilogyActConfig, TrilogyActConfig]>(DEFAULT_ACTS);
  const [selectedActIdx, setSelectedActIdx] = useState<0 | 1 | 2>(0);
  const [actDurationSec, setActDurationSec] = useState<7 | 3>(7);
  const [transition, setTransition] = useState<TrilogyTransition>('crossfade');
  const [loopMaster, setLoopMaster] = useState(true);

  // Recording state
  const [recording, setRecording] = useState(false);
  const [activeRecAct, setActiveRecAct] = useState<number | null>(null);
  const [recordPct, setRecordPct] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedMime, setRecordedMime] = useState('video/webm');
  const [masterThumb, setMasterThumb] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Pinata IPFS pin state
  const [pinning, setPinning] = useState(false);
  const [pinnedCid, setPinnedCid] = useState<{ cid: string; ipfsUri: string; gatewayUrl: string } | null>(null);

  const cancelRef = useRef<(() => void) | null>(null);
  const livePreviewRef = useRef<HTMLCanvasElement | null>(null);

  // Live preview compositor mirroring the active 3D stage + selected Act FX
  useEffect(() => {
    if (!open || recording) return;
    let rafId = 0;
    const startMs = performance.now();
    const render = (now: number) => {
      const target = livePreviewRef.current;
      const src = getCanvas();
      if (target && src) {
        const ctx = target.getContext('2d');
        if (ctx) {
          const t = (now - startMs) / 1000;
          const act = acts[selectedActIdx];
          drawTrilogyFrame({
            ctx,
            srcCanvas: src,
            width: target.width,
            height: target.height,
            actTimeSec: t % actDurationSec,
            actDurationSec,
            act,
            transition,
            isTransitioningIn: false,
            transitionAlpha: 0,
            totalActCount: 3,
          });
        }
      }
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [open, recording, acts, selectedActIdx, actDurationSec, transition, getCanvas]);

  useEffect(() => {
    return () => {
      cancelRef.current?.();
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl]);

  if (!open) return null;

  const totalSec = actDurationSec * 3;
  const activeAct = acts[selectedActIdx];

  const updateAct = (idx: 0 | 1 | 2, patch: Partial<TrilogyActConfig>) => {
    setActs((prev) => {
      const next = [...prev] as [TrilogyActConfig, TrilogyActConfig, TrilogyActConfig];
      next[idx] = { ...next[idx], ...patch };
      return next;
    });
  };

  const previewActOnStage = (idx: 0 | 1 | 2) => {
    setSelectedActIdx(idx);
    const act = acts[idx];
    onApplyStageStep({
      preset: act.preset,
      specimenId: act.specimenId,
      cameraAction: act.cameraAction,
      enableAudio: act.includeAudio,
    });
  };

  const handleRecordTrilogy = async () => {
    const srcCanvas = getCanvas();
    if (!srcCanvas) {
      setError('Live 3D WebGL stage is required to record the 3×7s Trilogy.');
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      setError('MediaRecorder is unavailable in this browser.');
      return;
    }

    setError(null);
    setRecording(true);
    setRecordPct(0);
    setActiveRecAct(0);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = 1280;
    outCanvas.height = 720;
    const ctx = outCanvas.getContext('2d');
    if (!ctx) {
      setRecording(false);
      setError('Unable to initialize 2D master compositor.');
      return;
    }

    const anyAudio = acts.some((a) => a.includeAudio);
    const audioStream = anyAudio ? audioEngine.getAudioStream(acts[0].preset) : null;
    const videoStream = outCanvas.captureStream(30);
    const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
    if (audioStream) {
      audioStream.getAudioTracks().forEach((t) => tracks.push(t));
    }

    const combined = new MediaStream(tracks);
    const mimeCandidates = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
      'video/mp4',
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
    const recorder = new MediaRecorder(
      combined,
      mimeType ? { mimeType, videoBitsPerSecond: 7_500_000 } : undefined
    );

    const chunks: BlobPart[] = [];
    let cancelled = false;
    let rafId = 0;
    let lastAppliedAct = -1;
    let transitionStartMs = 0;

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const finished = new Promise<{ blob: Blob; mime: string }>((resolve, reject) => {
      recorder.onerror = () => reject(new Error('Trilogy video encoding failed.'));
      recorder.onstop = () => {
        cancelAnimationFrame(rafId);
        videoStream.getTracks().forEach((t) => t.stop());
        if (cancelled) {
          reject(new Error('Trilogy recording cancelled.'));
          return;
        }
        const finalMime = mimeType || 'video/webm';
        resolve({ blob: new Blob(chunks, { type: finalMime }), mime: finalMime });
      };
    });

    cancelRef.current = () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (recorder.state !== 'inactive') recorder.stop();
    };

    const startMs = performance.now();
    const totalMs = totalSec * 1000;
    const actMs = actDurationSec * 1000;
    let capturedMasterFrame = false;

    const tick = (now: number) => {
      if (cancelled) return;
      const elapsed = now - startMs;
      const pct = Math.min(100, Math.round((elapsed / totalMs) * 100));
      setRecordPct(pct);

      const actIdx = Math.min(2, Math.floor(elapsed / actMs)) as 0 | 1 | 2;
      if (actIdx !== lastAppliedAct) {
        lastAppliedAct = actIdx;
        transitionStartMs = now;
        setActiveRecAct(actIdx);
        const step = acts[actIdx];
        onApplyStageStep({
          preset: step.preset,
          specimenId: step.specimenId,
          cameraAction: step.cameraAction,
          enableAudio: step.includeAudio,
        });
      }

      const actElapsedSec = (elapsed - actIdx * actMs) / 1000;
      const transProgress = Math.min(1, (now - transitionStartMs) / 550);
      const isTrans = actIdx > 0 && transProgress < 1;

      drawTrilogyFrame({
        ctx,
        srcCanvas,
        width: outCanvas.width,
        height: outCanvas.height,
        actTimeSec: actElapsedSec,
        actDurationSec,
        act: acts[actIdx],
        transition,
        isTransitioningIn: isTrans,
        transitionAlpha: 1 - transProgress,
        totalActCount: 3,
      });

      // Mirror to visible preview canvas while recording
      const preview = livePreviewRef.current;
      if (preview) {
        const pCtx = preview.getContext('2d');
        if (pCtx) {
          pCtx.drawImage(outCanvas, 0, 0, preview.width, preview.height);
        }
      }

      if (!capturedMasterFrame && elapsed > 1200) {
        capturedMasterFrame = true;
        try {
          setMasterThumb(outCanvas.toDataURL('image/jpeg', 0.85));
        } catch {
          // ignore
        }
      }

      if (elapsed >= totalMs) {
        if (recorder.state !== 'inactive') recorder.stop();
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    recorder.start(250);
    rafId = requestAnimationFrame(tick);

    try {
      const { blob, mime } = await finished;
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
      const nextUrl = URL.createObjectURL(blob);
      setRecordedUrl(nextUrl);
      setRecordedMime(mime);
      onToast(`${totalSec}s Trilogy Master recorded (${acts.length} chained acts)`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete Trilogy recording.');
    } finally {
      setRecording(false);
      setActiveRecAct(null);
      cancelRef.current = null;
    }
  };

  const handlePinTrilogyMetadata = async () => {
    setPinning(true);
    setError(null);
    try {
      const metadata = {
        name: trilogyTitle.trim() || 'VannÐiamond XJ 3×7s Trilogy',
        description: `Three chained ${actDurationSec}-second audio-visual acts (${totalSec}s continuous master) built in VannÐiamond XJ Studios.`,
        attributes: [
          { trait_type: 'Format', value: `3×${actDurationSec}s Chained Trilogy (${totalSec}s)` },
          { trait_type: 'Transition', value: transition },
          { trait_type: 'Seamless Loop', value: loopMaster ? 'On' : 'Off' },
          ...acts.map((a) => ({
            trait_type: `Act ${a.actNumber}`,
            value: `${a.title} · ${PRESETS[a.preset].storyName} · Relic #${a.specimenId}`,
          })),
        ],
      };

      const res = await fetch('/api/pinata/pin-json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `${trilogyTitle.trim().slice(0, 80)}-trilogy.json`,
          metadata,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Pinata pinning failed.');
      setPinnedCid(data);
      onToast(`Pinned 3×7s Trilogy metadata to Pinata IPFS`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to pin Trilogy metadata.');
    } finally {
      setPinning(false);
    }
  };

  const handleSendToMarketplace = () => {
    const thumb = masterThumb || captureSnapshot();
    onPublishToMarketplace({
      title: trilogyTitle.trim() || 'VannÐiamond XJ 3×7s Trilogy',
      description: `3-Act Chained Audio-Visual NFT Trilogy (${totalSec}s continuous): ${acts
        .map((a) => `${a.title} [${PRESETS[a.preset].storyName}]`)
        .join(' -> ')}.`,
      durationSec: totalSec,
      hasAudio: acts.some((a) => a.includeAudio),
      hasMotion: true,
      previewDataUrl: thumb,
      ipfsCid: pinnedCid?.cid,
      acts: acts.map((a) => ({
        act: a.actNumber,
        title: a.title,
        preset: a.preset,
        specimenId: a.specimenId,
        durationSec: actDurationSec,
      })),
    });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="3x7s NFT Trilogy Sequencer"
    >
      <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#0c1018] border border-slate-700/90 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-[#0c1018] border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <VannDiamondLogo size={22} className="text-cyan-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-white truncate">
                Phase 2 · 3×7s NFT Trilogy Sequencer ({totalSec}s Master)
              </h2>
              <p className="mt-0.5 text-xs text-slate-400 truncate">
                String 3 independent 7-second audio-visual NFT acts into one continuous 21-second collector reel
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              cancelRef.current?.();
              onClose();
            }}
            aria-label="Close Trilogy Sequencer"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* 3-Act Timeline Strip (Interactive Sequencer Slots) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {acts.map((act, idx) => {
              const i = idx as 0 | 1 | 2;
              const isSelected = selectedActIdx === i;
              const isRecActive = activeRecAct === i;
              const preset = PRESETS[act.preset];
              return (
                <button
                  key={act.actNumber}
                  type="button"
                  disabled={recording}
                  onClick={() => previewActOnStage(i)}
                  className={`rounded-xl p-3.5 text-left border transition-colors ${
                    isRecActive
                      ? 'bg-cyan-500/20 border-cyan-400 text-white'
                      : isSelected
                        ? 'bg-slate-800/90 border-cyan-400/70 text-white'
                        : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono tabular-nums text-cyan-300">
                      Act {act.actNumber} · {i * actDurationSec}s–{(i + 1) * actDurationSec}s
                    </span>
                    <span className="text-slate-400 font-mono text-[11px]">
                      Relic #{act.specimenId}
                    </span>
                  </div>
                  <div className="mt-1.5 text-sm font-semibold text-white truncate">
                    {act.title}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400 flex items-center gap-1.5 truncate">
                    <span>{preset.storyName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{act.fxStyle.replace('_', ' ')}</span>
                    <span aria-hidden="true">·</span>
                    <span>{act.includeAudio ? 'Audio On' : 'Silent'}</span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left 7 cols: Live Compositor Preview + Master Video Output */}
            <div className="lg:col-span-7 space-y-4">
              <div className="rounded-xl overflow-hidden border border-slate-800 bg-black">
                {recordedUrl && !recording ? (
                  <video
                    src={recordedUrl}
                    controls
                    loop={loopMaster}
                    playsInline
                    className="w-full aspect-video bg-black"
                  />
                ) : (
                  <canvas
                    ref={livePreviewRef}
                    width={960}
                    height={540}
                    className="w-full aspect-video block bg-[#06090f]"
                  />
                )}
              </div>

              {/* Master Title + Length + Transition Controls */}
              <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-3.5">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-300">Trilogy Collection Title</span>
                  <input
                    type="text"
                    value={trilogyTitle}
                    onChange={(e) => setTrilogyTitle(e.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-400">Per-Act Length:</span>
                    {([7, 3] as const).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        disabled={recording}
                        onClick={() => setActDurationSec(sec)}
                        className={`px-2.5 py-1 rounded-md font-mono text-xs ${
                          actDurationSec === sec
                            ? 'bg-slate-100 text-slate-950 font-semibold'
                            : 'bg-slate-950 border border-slate-800 text-slate-300'
                        }`}
                      >
                        3×{sec}s ({sec * 3}s)
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-400">Cut:</span>
                    {(
                      [
                        { id: 'crossfade', label: 'Crossfade' },
                        { id: 'prism_flash', label: 'Prism Flash' },
                        { id: 'hard_cut', label: 'Hard Cut' },
                      ] as const
                    ).map((tr) => (
                      <button
                        key={tr.id}
                        type="button"
                        disabled={recording}
                        onClick={() => setTransition(tr.id)}
                        className={`px-2.5 py-1 rounded-md text-xs ${
                          transition === tr.id
                            ? 'bg-cyan-400 text-slate-950 font-semibold'
                            : 'bg-slate-950 border border-slate-800 text-slate-300'
                        }`}
                      >
                        {tr.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setLoopMaster((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs ${
                      loopMaster
                        ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-200'
                        : 'bg-slate-950 border-slate-800 text-slate-400'
                    }`}
                  >
                    <Repeat className="w-3 h-3" />
                    <span>{loopMaster ? 'Loop On' : 'Play Once'}</span>
                  </button>
                </div>

                {/* Record Action or Progress */}
                {recording ? (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-cyan-300 font-medium">
                        Recording Act {(activeRecAct ?? 0) + 1} of 3 ({totalSec}s Master)…
                      </span>
                      <span className="font-mono tabular-nums text-white">{recordPct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-cyan-400 transition-all duration-100"
                        style={{ width: `${recordPct}%` }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => cancelRef.current?.()}
                      className="inline-flex items-center gap-1.5 text-xs text-rose-300 hover:text-rose-200"
                    >
                      <Square className="w-3 h-3" />
                      <span>Cancel recording</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleRecordTrilogy()}
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 whitespace-nowrap"
                    >
                      <Film className="w-3.5 h-3.5" />
                      <span>Record 3×{actDurationSec}s Trilogy ({totalSec}s Master)</span>
                    </button>

                    {recordedUrl && (
                      <a
                        href={recordedUrl}
                        download={`vanndiamond-xj-trilogy-${totalSec}s.${
                          recordedMime.includes('mp4') ? 'mp4' : 'webm'
                        }`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-white whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download {totalSec}s</span>
                      </a>
                    )}
                  </div>
                )}

                {error && <p className="text-xs text-amber-300">{error}</p>}

                {/* Distribution Strip: In-App Marketplace, Pinata IPFS, OpenSea */}
                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={handleSendToMarketplace}
                    className="flex-1 flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-white whitespace-nowrap"
                  >
                    <Store className="w-3.5 h-3.5" />
                    <span>Publish to In-App Marketplace & Set Floor</span>
                  </button>

                  <button
                    type="button"
                    disabled={pinning}
                    onClick={() => void handlePinTrilogyMetadata()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-slate-950 border border-slate-700 text-slate-200 hover:border-cyan-400 whitespace-nowrap"
                  >
                    <PinataLogo size={14} />
                    <span>{pinning ? 'Pinning…' : pinnedCid ? 'Pinned IPFS' : 'Pin IPFS'}</span>
                    {pinnedCid && <Check className="w-3 h-3 text-emerald-400" />}
                  </button>

                  <a
                    href={OPENSEA_STUDIO_CREATE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-slate-950 border border-slate-700 text-slate-200 hover:border-cyan-400 whitespace-nowrap"
                  >
                    <OpenSeaLogo size={14} />
                    <span>OpenSea</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                {pinnedCid && (
                  <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/40 px-3 py-2 text-[11px] flex items-center justify-between gap-2">
                    <span className="font-mono text-emerald-200 truncate">{pinnedCid.ipfsUri}</span>
                    <a
                      href={pinnedCid.gatewayUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-cyan-300 hover:underline whitespace-nowrap"
                    >
                      Gateway →
                    </a>
                  </div>
                )}
              </div>
            </div>

            {/* Right 5 cols: Active Act Editor */}
            <div className="lg:col-span-5 rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-cyan-400" />
                  <h3 className="text-xs font-semibold text-white">
                    Edit Act {activeAct.actNumber} ({selectedActIdx * actDurationSec}s–
                    {(selectedActIdx + 1) * actDurationSec}s)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => previewActOnStage(selectedActIdx)}
                  className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:underline"
                >
                  <Play className="w-3 h-3" />
                  <span>Stage Preview</span>
                </button>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="text-slate-300">Act Name</span>
                <input
                  type="text"
                  value={activeAct.title}
                  onChange={(e) => updateAct(selectedActIdx, { title: e.target.value })}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </label>

              <div className="grid grid-cols-3 gap-2">
                <label className="col-span-2 block space-y-1 text-xs">
                  <span className="text-slate-300">On-Screen Caption</span>
                  <input
                    type="text"
                    value={activeAct.caption}
                    onChange={(e) => updateAct(selectedActIdx, { caption: e.target.value })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                </label>
                <label className="block space-y-1 text-xs">
                  <span className="text-slate-300">Emoji</span>
                  <input
                    type="text"
                    value={activeAct.emoji}
                    onChange={(e) => updateAct(selectedActIdx, { emoji: e.target.value.slice(0, 4) })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-center text-white"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <label className="block space-y-1">
                  <span className="text-slate-300">Lighting Story</span>
                  <select
                    value={activeAct.preset}
                    onChange={(e) => {
                      const nextPreset = e.target.value as PresetId;
                      updateAct(selectedActIdx, { preset: nextPreset });
                      onApplyStageStep({
                        preset: nextPreset,
                        specimenId: activeAct.specimenId,
                        cameraAction: activeAct.cameraAction,
                        enableAudio: activeAct.includeAudio,
                      });
                    }}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-white"
                  >
                    {PRESET_ORDER.map((id) => {
                      const locked = Boolean(PRESETS[id].unlockRequirement && !sovereignUnlocked);
                      return (
                        <option key={id} value={id} disabled={locked}>
                          {PRESETS[id].storyName} {locked ? '(Locked)' : ''}
                        </option>
                      );
                    })}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-slate-300">Relic Specimen</span>
                  <select
                    value={activeAct.specimenId}
                    onChange={(e) => {
                      const nextSpec = e.target.value as RelicSpecimenId;
                      updateAct(selectedActIdx, { specimenId: nextSpec });
                      onApplyStageStep({
                        preset: activeAct.preset,
                        specimenId: nextSpec,
                        cameraAction: activeAct.cameraAction,
                        enableAudio: activeAct.includeAudio,
                      });
                    }}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-white"
                  >
                    {RELIC_SPECIMENS.map((s) => (
                      <option key={s.id} value={s.id}>
                        #{s.id} · {s.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <label className="block space-y-1">
                  <span className="text-slate-300">Camera Move</span>
                  <select
                    value={activeAct.cameraAction}
                    onChange={(e) =>
                      updateAct(selectedActIdx, { cameraAction: e.target.value as CameraAction })
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-white"
                  >
                    <option value="hero">Hero Angle</option>
                    <option value="tour">Orbit Showcase</option>
                    <option value="focus">Macro Focus</option>
                    <option value="reset">Wide Stage</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-slate-300">Visual FX Layer</span>
                  <select
                    value={activeAct.fxStyle}
                    onChange={(e) =>
                      updateAct(selectedActIdx, { fxStyle: e.target.value as TrilogyFxStyle })
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-white"
                  >
                    <option value="clean">Clean Studio</option>
                    <option value="prism_pulse">Prism Pulse</option>
                    <option value="hologram_drip">Hologram Drip</option>
                    <option value="vibe_shake">Beat Shake</option>
                    <option value="spotlight">Cinema Letterbox</option>
                  </select>
                </label>
              </div>

              <button
                type="button"
                onClick={() =>
                  updateAct(selectedActIdx, { includeAudio: !activeAct.includeAudio })
                }
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-xs font-medium ${
                  activeAct.includeAudio
                    ? 'bg-cyan-500/15 border-cyan-400/60 text-cyan-100'
                    : 'bg-slate-950 border-slate-800 text-slate-400'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  {activeAct.includeAudio ? (
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )}
                  <span>Act {activeAct.actNumber} Sound-Field Harmonic</span>
                </span>
                <span className="font-mono text-[11px]">
                  {activeAct.includeAudio ? 'ON' : 'MUTED'}
                </span>
              </button>

              <p className="text-[11px] text-slate-400 leading-relaxed">
                During recording, the studio automatically choreographs all 3 acts across the live Three.js diamond stage, switching lighting, specimens, camera motion, and audio chords cleanly on each 7-second boundary.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function drawTrilogyFrame(params: {
  ctx: CanvasRenderingContext2D;
  srcCanvas: HTMLCanvasElement;
  width: number;
  height: number;
  actTimeSec: number;
  actDurationSec: number;
  act: TrilogyActConfig;
  transition: TrilogyTransition;
  isTransitioningIn: boolean;
  transitionAlpha: number;
  totalActCount: number;
}) {
  const {
    ctx,
    srcCanvas,
    width,
    height,
    actTimeSec,
    actDurationSec,
    act,
    transition,
    isTransitioningIn,
    transitionAlpha,
    totalActCount,
  } = params;

  ctx.save();
  ctx.fillStyle = '#070a10';
  ctx.fillRect(0, 0, width, height);

  const srcW = srcCanvas.width || 1280;
  const srcH = srcCanvas.height || 720;
  const scale = Math.max(width / srcW, height / srcH);
  let drawW = srcW * scale;
  let drawH = srcH * scale;
  let ox = (width - drawW) / 2;
  let oy = (height - drawH) / 2;

  if (act.fxStyle === 'prism_pulse') {
    const pulse = 1 + Math.sin(actTimeSec * Math.PI * 2.5) * 0.04;
    drawW *= pulse;
    drawH *= pulse;
    ox = (width - drawW) / 2;
    oy = (height - drawH) / 2;
  } else if (act.fxStyle === 'vibe_shake') {
    const beat = Math.pow(Math.max(0, Math.sin(actTimeSec * Math.PI * 3.5)), 4);
    ox += Math.sin(actTimeSec * 40) * width * 0.01 * beat;
    oy += Math.cos(actTimeSec * 36) * height * 0.01 * beat;
  }

  try {
    ctx.drawImage(srcCanvas, ox, oy, drawW, drawH);
  } catch {
    // ignore transient WebGL state
  }

  if (act.fxStyle === 'hologram_drip') {
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      width * 0.14,
      width / 2,
      height / 2,
      width * 0.65
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0.24)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (act.fxStyle === 'spotlight') {
    const barH = Math.round(height * 0.09);
    ctx.fillStyle = '#04060b';
    ctx.fillRect(0, 0, width, barH);
    ctx.fillRect(0, height - barH, width, barH);
  }

  // Subtle top chapter progress bars (3 acts)
  const barGap = 8;
  const totalBarW = width * 0.42;
  const segW = (totalBarW - barGap * (totalActCount - 1)) / totalActCount;
  const startX = (width - totalBarW) / 2;
  const barY = height * 0.045;
  for (let i = 0; i < totalActCount; i++) {
    const x = startX + i * (segW + barGap);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(x, barY, segW, 3);
    if (i < act.actNumber - 1) {
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(x, barY, segW, 3);
    } else if (i === act.actNumber - 1) {
      const fillRatio = Math.max(0, Math.min(1, actTimeSec / actDurationSec));
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(x, barY, segW * fillRatio, 3);
    }
  }

  // Bottom editorial caption + emoji
  if (act.caption.trim()) {
    const fontSize = Math.round(width * 0.042);
    ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = act.emoji ? `${act.emoji}  ${act.caption.trim()}` : act.caption.trim();
    ctx.lineWidth = Math.max(3, Math.round(fontSize * 0.14));
    ctx.strokeStyle = 'rgba(4, 6, 12, 0.9)';
    ctx.strokeText(label, width / 2, height * 0.88, width * 0.88);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, width / 2, height * 0.88, width * 0.88);
  }

  // Transition effect on act boundary
  if (isTransitioningIn && transition !== 'hard_cut') {
    if (transition === 'prism_flash') {
      ctx.fillStyle = `rgba(186, 230, 253, ${transitionAlpha * 0.72})`;
      ctx.fillRect(0, 0, width, height);
    } else {
      ctx.fillStyle = `rgba(6, 9, 15, ${transitionAlpha * 0.88})`;
      ctx.fillRect(0, 0, width, height);
    }
  }

  ctx.restore();
}

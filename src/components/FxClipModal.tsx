import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Film,
  Flame,
  Repeat,
  Share2,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { PRESETS } from '../data/presets';
import { RelicAudioEngine } from '../lib/audioEngine';
import { StudioPlanId } from './PricingModal';
import { PresetId, ViewerSettings } from '../types/viewer';

export type FxStyleId =
  | 'prism_pulse'
  | 'hyper_spin'
  | 'vibe_shake'
  | 'hologram_drip'
  | 'spotlight_flex';

interface FxStyleSpec {
  id: FxStyleId;
  name: string;
  tag: string;
  presetHint: PresetId;
  defaultTop: string;
  defaultBottom: string;
  defaultEmojis: string[];
}

const FX_STYLES: FxStyleSpec[] = [
  {
    id: 'prism_pulse',
    name: 'Prism Pulse',
    tag: 'Beat Zoom + Diamond Fire',
    presetHint: 'prism',
    defaultTop: 'WHEN THE FACETS HIT',
    defaultBottom: 'PURE HD ENERGY',
    defaultEmojis: ['💎', '✨'],
  },
  {
    id: 'vibe_shake',
    name: 'Vibe Shake',
    tag: 'Meme Impact Bounce',
    presetHint: 'ember',
    defaultTop: 'CERTIFIED RARE',
    defaultBottom: 'NO CAP · 100% YOURS',
    defaultEmojis: ['🔥', '👑'],
  },
  {
    id: 'hyper_spin',
    name: 'Hyper-Spin',
    tag: 'Kinetic Light Sweep',
    presetHint: 'aurora',
    defaultTop: 'BUILT ON BASE',
    defaultBottom: 'SPATIAL FLEX',
    defaultEmojis: ['⚡', '🛸'],
  },
  {
    id: 'hologram_drip',
    name: 'Hologram Drip',
    tag: 'Dreamy Chromatic Glow',
    presetHint: 'moon',
    defaultTop: 'MAIN CHARACTER',
    defaultBottom: 'AMBIENT LOOP',
    defaultEmojis: ['✨', '🤯'],
  },
  {
    id: 'spotlight_flex',
    name: 'Spotlight Flex',
    tag: 'Cinema Letterbox Flash',
    presetHint: 'void',
    defaultTop: 'VAULT EDITION',
    defaultBottom: 'VANNÐIAMOND XJ',
    defaultEmojis: ['🏆', '💎'],
  },
];

const EMOJI_PALETTE = ['💎', '🔥', '👑', '⚡', '🛸', '🤯', '✨', '🏆', '🚀', '🎵'];

const TREND_COUNTS_KEY = 'vxj_fx_trends_v1';

function loadTrendCounts(): Record<FxStyleId, number> {
  const base: Record<FxStyleId, number> = {
    prism_pulse: 142,
    vibe_shake: 118,
    hyper_spin: 96,
    hologram_drip: 84,
    spotlight_flex: 73,
  };
  try {
    const raw = localStorage.getItem(TREND_COUNTS_KEY);
    if (!raw) return base;
    return { ...base, ...(JSON.parse(raw) as Partial<Record<FxStyleId, number>>) };
  } catch {
    return base;
  }
}

interface FxClipModalProps {
  open: boolean;
  settings: ViewerSettings;
  activePlan: StudioPlanId;
  audioEngine: RelicAudioEngine;
  shareUrl: string;
  getCanvas: () => HTMLCanvasElement | null;
  onClose: () => void;
  onSelectPreset: (id: PresetId) => void;
  onStartMotionOrbit: () => void;
  onEnableSound: () => void;
  onOpenNftStudio: () => void;
}

export function FxClipModal({
  open,
  settings,
  activePlan,
  audioEngine,
  shareUrl,
  getCanvas,
  onClose,
  onSelectPreset,
  onStartMotionOrbit,
  onEnableSound,
  onOpenNftStudio,
}: FxClipModalProps) {
  const [fxStyle, setFxStyle] = useState<FxStyleId>('prism_pulse');
  const [durationSec, setDurationSec] = useState<3 | 5 | 7>(5);
  const [loopEnabled, setLoopEnabled] = useState(true);
  const [includeAudio, setIncludeAudio] = useState(true);
  const [aspect, setAspect] = useState<'square' | 'wide'>('square');
  const [topCaption, setTopCaption] = useState('WHEN THE FACETS HIT');
  const [bottomCaption, setBottomCaption] = useState('PURE HD ENERGY');
  const [selectedEmojis, setSelectedEmojis] = useState<string[]>(['💎', '✨']);

  const [trends, setTrends] = useState<Record<FxStyleId, number>>(() => loadTrendCounts());
  const [recording, setRecording] = useState(false);
  const [progress, setProgress] = useState(0);
  const [clipUrl, setClipUrl] = useState<string | null>(null);
  const [clipBlob, setClipBlob] = useState<Blob | null>(null);
  const [clipMime, setClipMime] = useState('video/webm');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedPost, setCopiedPost] = useState(false);

  const stopFnRef = useRef<(() => void) | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveStateRef = useRef({
    fxStyle,
    topCaption,
    bottomCaption,
    selectedEmojis,
    showFreeWatermark: activePlan === 'free',
    aspect,
  });
  liveStateRef.current = {
    fxStyle,
    topCaption,
    bottomCaption,
    selectedEmojis,
    showFreeWatermark: activePlan === 'free',
    aspect,
  };

  useEffect(() => {
    return () => {
      if (clipUrl) URL.revokeObjectURL(clipUrl);
    };
  }, [clipUrl]);

  // Live real-time HD FX preview loop while modal is open (before or between recordings)
  useEffect(() => {
    if (!open || clipUrl) return;
    let rafId = 0;
    const startMs = performance.now();

    const tick = () => {
      const preview = previewCanvasRef.current;
      const srcCanvas = getCanvas();
      if (preview && srcCanvas) {
        const st = liveStateRef.current;
        const targetW = st.aspect === 'square' ? 480 : 640;
        const targetH = st.aspect === 'square' ? 480 : 360;
        if (preview.width !== targetW || preview.height !== targetH) {
          preview.width = targetW;
          preview.height = targetH;
        }
        const ctx = preview.getContext('2d');
        if (ctx) {
          const t = (performance.now() - startMs) / 1000;
          renderCompositeFxFrame({
            ctx,
            srcCanvas,
            width: targetW,
            height: targetH,
            t,
            fxStyle: st.fxStyle,
            topCaption: st.topCaption,
            bottomCaption: st.bottomCaption,
            selectedEmojis: st.selectedEmojis,
            showFreeWatermark: st.showFreeWatermark,
          });
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [open, clipUrl, getCanvas]);

  if (!open) return null;

  const activeFx = FX_STYLES.find((f) => f.id === fxStyle) ?? FX_STYLES[0];
  const preset = PRESETS[settings.preset];
  const showFreeWatermark = activePlan === 'free';

  const handleSelectFx = (spec: FxStyleSpec) => {
    setFxStyle(spec.id);
    setTopCaption(spec.defaultTop);
    setBottomCaption(spec.defaultBottom);
    setSelectedEmojis(spec.defaultEmojis);
    onSelectPreset(spec.presetHint);
  };

  const toggleEmoji = (em: string) => {
    setSelectedEmojis((prev) => {
      if (prev.includes(em)) return prev.filter((e) => e !== em);
      if (prev.length >= 4) return [...prev.slice(1), em];
      return [...prev, em];
    });
  };

  const bumpTrend = (id: FxStyleId) => {
    setTrends((prev) => {
      const next = { ...prev, [id]: (prev[id] ?? 0) + 1 };
      try {
        localStorage.setItem(TREND_COUNTS_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const handleRecordFxClip = async () => {
    const srcCanvas = getCanvas();
    if (!srcCanvas) {
      setErrorMsg('Live 3D canvas is required to record HD FX loops.');
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      setErrorMsg('Video recording is not supported in this browser.');
      return;
    }

    setErrorMsg(null);
    setRecording(true);
    setProgress(0);
    onStartMotionOrbit();

    let audioStream: MediaStream | null = null;
    if (includeAudio) {
      onEnableSound();
      audioStream = audioEngine.getAudioStream(settings.preset);
    }

    // HD Compositing Canvas (1080x1080 square meme-GIF or 1280x720 wide HD)
    const width = aspect === 'square' ? 900 : 1280;
    const height = aspect === 'square' ? 900 : 720;
    const comp = document.createElement('canvas');
    comp.width = width;
    comp.height = height;
    const ctx = comp.getContext('2d')!;

    const clampedSec = Math.min(7, Math.max(1, durationSec));
    const totalMs = clampedSec * 1000;
    const startMs = performance.now();
    let rafId = 0;
    let active = true;

    const drawFrame = () => {
      if (!active) return;
      const elapsedMs = performance.now() - startMs;
      const t = elapsedMs / 1000;
      const pct = Math.min(99, Math.round((elapsedMs / totalMs) * 100));
      setProgress(pct);

      renderCompositeFxFrame({
        ctx,
        srcCanvas,
        width,
        height,
        t,
        fxStyle,
        topCaption,
        bottomCaption,
        selectedEmojis,
        showFreeWatermark,
      });

      rafId = requestAnimationFrame(drawFrame);
    };

    drawFrame();

    try {
      const videoStream = comp.captureStream(30);
      const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
      if (audioStream) {
        audioStream.getAudioTracks().forEach((tr) => tracks.push(tr));
      }
      const combined = new MediaStream(tracks);
      const candidates = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
        'video/mp4',
      ];
      const mimeType = candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';

      const recorder = new MediaRecorder(
        combined,
        mimeType ? { mimeType, videoBitsPerSecond: 6_500_000 } : undefined
      );
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const cleanup = () => {
        active = false;
        cancelAnimationFrame(rafId);
        videoStream.getTracks().forEach((tr) => tr.stop());
        setRecording(false);
        stopFnRef.current = null;
      };

      recorder.onstop = () => {
        cleanup();
        const finalMime = mimeType || 'video/webm';
        const blob = new Blob(chunks, { type: finalMime });
        if (clipUrl) URL.revokeObjectURL(clipUrl);
        setClipBlob(blob);
        setClipMime(finalMime);
        setClipUrl(URL.createObjectURL(blob));
        setProgress(100);
        bumpTrend(fxStyle);
      };

      recorder.onerror = () => {
        cleanup();
        setErrorMsg('Could not encode HD FX loop in this browser.');
      };

      const timer = window.setTimeout(() => {
        if (recorder.state !== 'inactive') recorder.stop();
      }, totalMs);

      stopFnRef.current = () => {
        window.clearTimeout(timer);
        if (recorder.state !== 'inactive') recorder.stop();
      };

      recorder.start(200);
    } catch (err) {
      active = false;
      cancelAnimationFrame(rafId);
      setRecording(false);
      stopFnRef.current = null;
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to start HD FX recording in this browser.'
      );
    }
  };

  const handleDownloadClip = () => {
    if (!clipUrl) return;
    const ext = clipMime.includes('mp4') ? 'mp4' : 'webm';
    const a = document.createElement('a');
    a.href = clipUrl;
    a.download = `vanndiamond-xj-fx-${fxStyle}-${durationSec}s${loopEnabled ? '-loop' : ''}.${ext}`;
    a.click();
  };

  const viralPostText = `${selectedEmojis.join(' ')} ${topCaption || 'HD Spatial FX'} — Made in ${activeFx.name} (${durationSec}s${loopEnabled ? ' Loop' : ''}) at VannÐiamond XJ Studios! Try my exact 3D look: ${shareUrl} #VannDiamondXJ #3DFX #MemeGIF #Base`;

  const xPostUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(viralPostText)}`;
  const warpcastPostUrl = `https://warpcast.com/~/compose?text=${encodeURIComponent(viralPostText)}&embeds[]=${encodeURIComponent(shareUrl)}`;
  const redditPostUrl = `https://www.reddit.com/submit?url=${encodeURIComponent(shareUrl)}&title=${encodeURIComponent(`${topCaption || activeFx.name} — VannÐiamond XJ Studios 3D HD FX`)}`;
  const linkedinPostUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`;

  const handleNativeOrCopyShare = async () => {
    if (navigator.share && clipBlob) {
      try {
        const ext = clipMime.includes('mp4') ? 'mp4' : 'webm';
        const file = new File([clipBlob], `vanndiamond-xj-${fxStyle}.${ext}`, {
          type: clipMime,
        });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({
            title: `VannÐiamond XJ — ${activeFx.name}`,
            text: viralPostText,
            files: [file],
          });
          return;
        }
      } catch {
        // Fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(viralPostText);
      setCopiedPost(true);
      window.setTimeout(() => setCopiedPost(false), 2400);
    } catch {
      // Ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Trending HD FX Meme-GIF Loop Studio"
    >
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#0c1018] border border-slate-700/90 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-[#0c1018] border-b border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-white">
              HD FX Loops · Memes Meets Emoji GIF
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              7-second max HD motion FX + optional seamless loop & audio · 100% owned by you · Post directly to socials
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopFnRef.current?.();
              onClose();
            }}
            aria-label="Close HD FX Loop Studio"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left: Trending HD FX Selector, Meme Text & Emoji Picker */}
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-amber-400" />
                  <span>Trending HD Visual Effects</span>
                </span>
                <span className="text-slate-400">Tap to apply live</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {FX_STYLES.map((fx) => {
                  const active = fxStyle === fx.id;
                  return (
                    <button
                      key={fx.id}
                      type="button"
                      onClick={() => handleSelectFx(fx)}
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        active
                          ? 'bg-slate-800 border-cyan-400/80 text-white'
                          : 'bg-slate-900/85 border-slate-800 text-slate-200 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">{fx.name}</span>
                        <span className="font-mono text-[11px] tabular-nums text-amber-300">
                          {trends[fx.id]} trends
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">{fx.tag}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Meme Caption Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-xs text-slate-300 font-medium">Top Meme Caption</span>
                <input
                  type="text"
                  maxLength={36}
                  value={topCaption}
                  onChange={(e) => setTopCaption(e.target.value)}
                  placeholder="Optional top text…"
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-slate-300 font-medium">Bottom Meme Caption</span>
                <input
                  type="text"
                  maxLength={36}
                  value={bottomCaption}
                  onChange={(e) => setBottomCaption(e.target.value)}
                  placeholder="Optional bottom text…"
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
              </label>
            </div>

            {/* Emoji GIF Stamp Picker */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-medium">
                  Animated Emoji Stamps (up to 4)
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedEmojis([])}
                  className="text-[11px] text-slate-400 hover:text-white"
                >
                  Clear
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {EMOJI_PALETTE.map((em) => {
                  const chosen = selectedEmojis.includes(em);
                  return (
                    <button
                      key={em}
                      type="button"
                      onClick={() => toggleEmoji(em)}
                      className={`w-10 h-10 rounded-xl text-lg flex items-center justify-center border transition-colors ${
                        chosen
                          ? 'bg-cyan-500/20 border-cyan-400'
                          : 'bg-slate-900 border-slate-800 hover:border-slate-600'
                      }`}
                      aria-pressed={chosen}
                      aria-label={`Toggle ${em} emoji stamp`}
                    >
                      {em}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: 7s Max Controls, Live Recording, Preview & Social Posting */}
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">Motion Duration (7s Max)</span>
                <div className="flex items-center gap-1">
                  {([3, 5, 7] as const).map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      disabled={recording}
                      onClick={() => setDurationSec(sec)}
                      className={`px-3 py-1.5 rounded-md font-mono text-xs transition-colors ${
                        durationSec === sec
                          ? 'bg-slate-100 text-slate-950 font-semibold'
                          : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      {sec}s{sec === 7 ? ' max' : ''}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setLoopEnabled((v) => !v)}
                  aria-pressed={loopEnabled}
                  className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-medium ${
                    loopEnabled
                      ? 'bg-cyan-500/15 border-cyan-400/60 text-cyan-100'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <Repeat className="w-3.5 h-3.5" />
                  <span>Loop {loopEnabled ? 'On' : 'Off'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIncludeAudio((v) => !v)}
                  aria-pressed={includeAudio}
                  className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-medium ${
                    includeAudio
                      ? 'bg-cyan-500/15 border-cyan-400/60 text-cyan-100'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  {includeAudio ? (
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )}
                  <span>Audio {includeAudio ? 'On' : 'Off'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAspect((a) => (a === 'square' ? 'wide' : 'square'))}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-800 bg-slate-950 text-xs font-medium text-slate-200 hover:border-slate-600"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{aspect === 'square' ? '1:1 GIF' : '16:9 HD'}</span>
                </button>
              </div>

              {recording ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-cyan-300 font-medium">
                      Capturing {durationSec}s {activeFx.name}…
                    </span>
                    <span className="font-mono tabular-nums text-white">{progress}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-cyan-400 transition-all duration-100"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleRecordFxClip}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 transition-colors"
                >
                  <Film className="w-4 h-4" />
                  <span>
                    Record {durationSec}s HD FX {loopEnabled ? 'Loop' : 'Clip'}
                  </span>
                </button>
              )}

              {errorMsg && <p className="text-xs text-amber-300">{errorMsg}</p>}

              {clipUrl ? (
                <div className="space-y-2.5 pt-2 border-t border-slate-800">
                  <video
                    src={clipUrl}
                    controls
                    autoPlay
                    loop={loopEnabled}
                    playsInline
                    className="w-full max-h-52 rounded-lg border border-slate-800 bg-black object-contain"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleDownloadClip}
                        className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-white whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download HD Clip</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (clipUrl) URL.revokeObjectURL(clipUrl);
                          setClipUrl(null);
                          setClipBlob(null);
                        }}
                        className="px-2.5 py-2 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-300 hover:text-white whitespace-nowrap"
                      >
                        Live Preview
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenNftStudio();
                      }}
                      className="px-3 py-2 rounded-lg text-xs font-medium bg-slate-800 border border-slate-700 text-cyan-300 hover:border-cyan-400 whitespace-nowrap"
                    >
                      List as NFT
                    </button>
                  </div>
                </div>
              ) : (
                <div className="pt-2 border-t border-slate-800">
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
                    <span>Live HD FX Preview</span>
                    <span className="font-mono">{aspect === 'square' ? '1:1 Meme GIF' : '16:9 HD'}</span>
                  </div>
                  <div className="w-full flex justify-center rounded-lg border border-slate-800 bg-[#06080e] overflow-hidden">
                    <canvas
                      ref={previewCanvasRef}
                      className="max-h-48 w-auto object-contain"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Post Directly to Socials */}
            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">Post & Trend on Socials</span>
                <span className="text-slate-400 font-mono text-[11px]">{preset.storyName}</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <a
                  href={xPostUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-medium text-slate-100 hover:border-cyan-400 transition-colors"
                >
                  <span>Post on X</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <a
                  href={warpcastPostUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-medium text-slate-100 hover:border-cyan-400 transition-colors"
                >
                  <span>Warpcast</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <a
                  href={redditPostUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-medium text-slate-100 hover:border-cyan-400 transition-colors"
                >
                  <span>Reddit</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <a
                  href={linkedinPostUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs font-medium text-slate-100 hover:border-cyan-400 transition-colors"
                >
                  <span>LinkedIn</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <button
                type="button"
                onClick={handleNativeOrCopyShare}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium bg-slate-800 text-slate-100 hover:bg-slate-700 transition-colors"
              >
                {copiedPost ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Viral Caption & Link Copied</span>
                  </>
                ) : (
                  <>
                    {clipBlob && typeof navigator !== 'undefined' && 'share' in navigator ? (
                      <Share2 className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>Share Clip / Copy Social Caption</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function renderCompositeFxFrame(params: {
  ctx: CanvasRenderingContext2D;
  srcCanvas: HTMLCanvasElement;
  width: number;
  height: number;
  t: number;
  fxStyle: FxStyleId;
  topCaption: string;
  bottomCaption: string;
  selectedEmojis: string[];
  showFreeWatermark: boolean;
}) {
  const {
    ctx,
    srcCanvas,
    width,
    height,
    t,
    fxStyle,
    topCaption,
    bottomCaption,
    selectedEmojis,
    showFreeWatermark,
  } = params;

  ctx.save();
  ctx.fillStyle = '#070a10';
  ctx.fillRect(0, 0, width, height);

  const srcW = srcCanvas.width || 1280;
  const srcH = srcCanvas.height || 720;
  const scaleCover = Math.max(width / srcW, height / srcH);
  let drawW = srcW * scaleCover;
  let drawH = srcH * scaleCover;
  let ox = (width - drawW) / 2;
  let oy = (height - drawH) / 2;

  if (fxStyle === 'prism_pulse') {
    const pulse = 1 + Math.sin(t * Math.PI * 3.2) * 0.045;
    drawW *= pulse;
    drawH *= pulse;
    ox = (width - drawW) / 2;
    oy = (height - drawH) / 2;
  } else if (fxStyle === 'vibe_shake') {
    const beat = Math.pow(Math.max(0, Math.sin(t * Math.PI * 4)), 4);
    const zoom = 1.04 + beat * 0.03;
    drawW *= zoom;
    drawH *= zoom;
    ox = (width - drawW) / 2 + Math.sin(t * 42) * (width * 0.011) * beat;
    oy = (height - drawH) / 2 + Math.cos(t * 38) * (height * 0.011) * beat;
  } else if (fxStyle === 'hyper_spin') {
    const zoom = 1.03 + Math.sin(t * 2.5) * 0.03;
    drawW *= zoom;
    drawH *= zoom;
    ox = (width - drawW) / 2;
    oy = (height - drawH) / 2;
  }

  try {
    ctx.drawImage(srcCanvas, ox, oy, drawW, drawH);
  } catch {
    // Ignore transient WebGL context state
  }

  if (fxStyle === 'hyper_spin' || fxStyle === 'prism_pulse') {
    const sweepX = (((t * 0.65) % 1.4) - 0.2) * width;
    const grad = ctx.createLinearGradient(sweepX - width * 0.15, 0, sweepX + width * 0.15, height);
    grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    grad.addColorStop(0.5, 'rgba(125, 211, 252, 0.16)');
    grad.addColorStop(1, 'rgba(192, 132, 252, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (fxStyle === 'hologram_drip') {
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      width * 0.15,
      width / 2,
      height / 2,
      width * 0.65
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (fxStyle === 'spotlight_flex') {
    const barH = Math.round(height * 0.09);
    ctx.fillStyle = '#05070c';
    ctx.fillRect(0, 0, width, barH);
    ctx.fillRect(0, height - barH, width, barH);
  }

  if (selectedEmojis.length > 0) {
    const emojiSize = Math.round(width * 0.082);
    ctx.font = `${emojiSize}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const corners = [
      [width * 0.12, height * 0.23],
      [width * 0.88, height * 0.23],
      [width * 0.12, height * 0.77],
      [width * 0.88, height * 0.77],
    ];
    selectedEmojis.forEach((em, idx) => {
      const [cx, cy] = corners[idx % corners.length];
      const bob = Math.sin(t * 5.2 + idx * 1.4) * (height * 0.018);
      const rot = Math.sin(t * 3.4 + idx) * 0.18;
      ctx.save();
      ctx.translate(cx, cy + bob);
      ctx.rotate(rot);
      ctx.fillText(em, 0, 0);
      ctx.restore();
    });
  }

  const drawMemeLine = (text: string, yPos: number) => {
    const clean = text.trim();
    if (!clean) return;
    const fontSize = Math.round(width * 0.062);
    ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", Impact, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(4, Math.round(fontSize * 0.14));
    ctx.strokeStyle = 'rgba(4, 6, 12, 0.92)';
    ctx.strokeText(clean, width / 2, yPos, width * 0.9);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(clean, width / 2, yPos, width * 0.9);
  };

  drawMemeLine(topCaption, height * 0.11);
  drawMemeLine(bottomCaption, height * 0.89);

  if (showFreeWatermark) {
    const wmSize = Math.max(11, Math.round(width * 0.02));
    ctx.font = `600 ${wmSize}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.65)';
    ctx.fillText('VannÐiamond XJ Studios', width - Math.round(width * 0.025), height - Math.round(height * 0.025));
  }

  ctx.restore();
}

function renderCompositeFxFrame(params: {
  ctx: CanvasRenderingContext2D;
  srcCanvas: HTMLCanvasElement;
  width: number;
  height: number;
  t: number;
  fxStyle: FxStyleId;
  topCaption: string;
  bottomCaption: string;
  selectedEmojis: string[];
  showFreeWatermark: boolean;
}) {
  const {
    ctx,
    srcCanvas,
    width,
    height,
    t,
    fxStyle,
    topCaption,
    bottomCaption,
    selectedEmojis,
    showFreeWatermark,
  } = params;

  ctx.save();
  ctx.fillStyle = '#070a10';
  ctx.fillRect(0, 0, width, height);

  const srcW = srcCanvas.width || 1280;
  const srcH = srcCanvas.height || 720;
  const scaleCover = Math.max(width / srcW, height / srcH);
  let drawW = srcW * scaleCover;
  let drawH = srcH * scaleCover;
  let ox = (width - drawW) / 2;
  let oy = (height - drawH) / 2;

  if (fxStyle === 'prism_pulse') {
    const pulse = 1 + Math.sin(t * Math.PI * 3.2) * 0.045;
    drawW *= pulse;
    drawH *= pulse;
    ox = (width - drawW) / 2;
    oy = (height - drawH) / 2;
  } else if (fxStyle === 'vibe_shake') {
    const beat = Math.pow(Math.max(0, Math.sin(t * Math.PI * 4)), 4);
    const zoom = 1.04 + beat * 0.03;
    drawW *= zoom;
    drawH *= zoom;
    ox = (width - drawW) / 2 + Math.sin(t * 42) * (width * 0.011) * beat;
    oy = (height - drawH) / 2 + Math.cos(t * 38) * (height * 0.011) * beat;
  } else if (fxStyle === 'hyper_spin') {
    const zoom = 1.03 + Math.sin(t * 2.5) * 0.03;
    drawW *= zoom;
    drawH *= zoom;
    ox = (width - drawW) / 2;
    oy = (height - drawH) / 2;
  }

  try {
    ctx.drawImage(srcCanvas, ox, oy, drawW, drawH);
  } catch {
    // Ignore transient WebGL context state
  }

  if (fxStyle === 'hyper_spin' || fxStyle === 'prism_pulse') {
    const sweepX = (((t * 0.65) % 1.4) - 0.2) * width;
    const grad = ctx.createLinearGradient(sweepX - width * 0.15, 0, sweepX + width * 0.15, height);
    grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    grad.addColorStop(0.5, 'rgba(125, 211, 252, 0.16)');
    grad.addColorStop(1, 'rgba(192, 132, 252, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (fxStyle === 'hologram_drip') {
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      width * 0.15,
      width / 2,
      height / 2,
      width * 0.65
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (fxStyle === 'spotlight_flex') {
    const barH = Math.round(height * 0.09);
    ctx.fillStyle = '#05070c';
    ctx.fillRect(0, 0, width, barH);
    ctx.fillRect(0, height - barH, width, barH);
  }

  if (selectedEmojis.length > 0) {
    const emojiSize = Math.round(width * 0.082);
    ctx.font = `${emojiSize}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const corners = [
      [width * 0.12, height * 0.23],
      [width * 0.88, height * 0.23],
      [width * 0.12, height * 0.77],
      [width * 0.88, height * 0.77],
    ];
    selectedEmojis.forEach((em, idx) => {
      const [cx, cy] = corners[idx % corners.length];
      const bob = Math.sin(t * 5.2 + idx * 1.4) * (height * 0.018);
      const rot = Math.sin(t * 3.4 + idx) * 0.18;
      ctx.save();
      ctx.translate(cx, cy + bob);
      ctx.rotate(rot);
      ctx.fillText(em, 0, 0);
      ctx.restore();
    });
  }

  const drawMemeLine = (text: string, yPos: number) => {
    const clean = text.trim();
    if (!clean) return;
    const fontSize = Math.round(width * 0.062);
    ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", Impact, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(4, Math.round(fontSize * 0.14));
    ctx.strokeStyle = 'rgba(4, 6, 12, 0.92)';
    ctx.strokeText(clean, width / 2, yPos, width * 0.9);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(clean, width / 2, yPos, width * 0.9);
  };

  drawMemeLine(topCaption, height * 0.11);
  drawMemeLine(bottomCaption, height * 0.89);

  if (showFreeWatermark) {
    const wmSize = Math.max(11, Math.round(width * 0.02));
    ctx.font = `600 ${wmSize}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.65)';
    ctx.fillText('VannÐiamond XJ Studios', width - Math.round(width * 0.025), height - Math.round(height * 0.025));
  }

  ctx.restore();
}

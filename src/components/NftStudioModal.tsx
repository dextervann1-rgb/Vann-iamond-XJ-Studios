import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  ExternalLink,
  FileJson,
  Film,
  Music,
  Plus,
  Repeat,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BaseLogo,
  OpenSeaLogo,
  PinataLogo,
  VannDiamondLogo,
  WalletConnectLogo,
} from './BrandLogos';
import { PRESETS, RELIC_SPECIMENS } from '../data/presets';
import { RelicAudioEngine, synthesizePresetWavBlob } from '../lib/audioEngine';
import {
  buildOpenSeaMetadataJson,
  NftChain,
  NftListingRecord,
  OPENSEA_MARKETPLACE_URL,
  OPENSEA_STUDIO_CREATE_URL,
  recordCanvasMotionNft,
} from '../lib/nftStudio';
import { ConnectedWalletState, formatShortAddress } from '../lib/walletConnect';
import { CameraPose, PresetId, ViewerSettings } from '../types/viewer';

interface NftStudioModalProps {
  open: boolean;
  settings: ViewerSettings;
  audioEngine: RelicAudioEngine;
  listings: NftListingRecord[];
  wallet: ConnectedWalletState | null;
  shareUrl: string;
  getCanvas: () => HTMLCanvasElement | null;
  captureSnapshot: () => string | null;
  getCameraPose: () => CameraPose;
  onClose: () => void;
  onStartOrbitForRecording: () => void;
  onEnableSoundForRecording: () => void;
  onSaveListing: (record: NftListingRecord) => void;
  onDeleteListing: (id: string) => void;
  onUploadGlbToStage: (file: File) => Promise<{ ok: boolean; message: string }>;
  onOpenWalletConnect: () => void;
  onOpenFxStudio: () => void;
  onOpenTrilogy: () => void;
  onOpenMarketplace: () => void;
}

type StudioTab = 'mint' | 'upload' | 'listings';

export function NftStudioModal({
  open,
  settings,
  audioEngine,
  listings,
  wallet,
  shareUrl,
  getCanvas,
  captureSnapshot,
  onClose,
  onStartOrbitForRecording,
  onEnableSoundForRecording,
  onSaveListing,
  onDeleteListing,
  onUploadGlbToStage,
  onOpenWalletConnect,
  onOpenFxStudio,
  onOpenTrilogy,
  onOpenMarketplace,
}: NftStudioModalProps) {
  const [tab, setTab] = useState<StudioTab>('mint');
  const specimen =
    RELIC_SPECIMENS.find((s) => s.id === settings.specimenId) ?? RELIC_SPECIMENS[2];
  const preset = PRESETS[settings.preset];

  // Form state for Mint / Upload
  const [title, setTitle] = useState(`${specimen.name} — ${preset.storyName} Edition`);
  const [collectionName, setCollectionName] = useState('VannÐiamond XJ Relics');
  const [description, setDescription] = useState(
    `${specimen.name} (${specimen.caratWeight}, ${specimen.clarityGrade}) rendered in ${preset.storyName} lighting by VannÐiamond XJ Studios. 100% Creator-Owned.`
  );
  const [chain, setChain] = useState<NftChain>('Base');
  const [priceEth, setPriceEth] = useState('0.08');
  const [royaltyPct, setRoyaltyPct] = useState(5);
  const [openSeaUrl, setOpenSeaUrl] = useState(OPENSEA_STUDIO_CREATE_URL);

  // Motion & Audio capabilities (strictly capped at 7s max with Loop On/Off)
  const [includeMotion, setIncludeMotion] = useState(true);
  const [loopEnabled, setLoopEnabled] = useState(true);
  const [includeAudio, setIncludeAudio] = useState(true);
  const [durationSec, setDurationSec] = useState<3 | 5 | 7>(5);

  // Recording state
  const [recording, setRecording] = useState(false);
  const [recordPct, setRecordPct] = useState(0);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [recordedVideoUrl, setRecordedVideoUrl] = useState<string | null>(null);
  const [recordedMime, setRecordedMime] = useState<string>('video/webm');
  const cancelRecordRef = useRef<(() => void) | null>(null);

  // Upload NFT state
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [uploadedIsVideo, setUploadedIsVideo] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [pinningIpfs, setPinningIpfs] = useState(false);
  const [ipfsResult, setIpfsResult] = useState<{ ipfsUri: string; gatewayUrl: string } | null>(null);
  const [ipfsError, setIpfsError] = useState<string | null>(null);

  // Keep default title synced when modal opens on a new preset/specimen
  useEffect(() => {
    if (open) {
      setTitle(`${specimen.name} — ${preset.storyName} Edition`);
      setDescription(
        `${specimen.name} (${specimen.caratWeight}, ${specimen.clarityGrade}) rendered in ${preset.storyName} lighting by VannÐiamond XJ Studios (Vann Family Ventures LLC).`
      );
      setRecordError(null);
      setSavedFeedback(false);
    }
  }, [open, specimen.name, specimen.caratWeight, specimen.clarityGrade, preset.storyName]);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      if (recordedVideoUrl) URL.revokeObjectURL(recordedVideoUrl);
    };
  }, [recordedVideoUrl]);

  if (!open) return null;

  const handleRecordMotionNft = async () => {
    const canvas = getCanvas();
    if (!canvas) {
      setRecordError('Live 3D WebGL canvas is required to record motion NFTs.');
      return;
    }

    setRecordError(null);
    setRecording(true);
    setRecordPct(0);

    if (includeMotion) {
      onStartOrbitForRecording();
    }
    let audioStream: MediaStream | null = null;
    if (includeAudio) {
      onEnableSoundForRecording();
      audioStream = audioEngine.getAudioStream(settings.preset);
    }

    const { promise, cancel } = recordCanvasMotionNft({
      canvas,
      audioStream,
      durationSec,
      onProgress: (pct) => setRecordPct(pct),
    });
    cancelRecordRef.current = cancel;

    try {
      const { blob, mimeType } = await promise;
      if (recordedVideoUrl) URL.revokeObjectURL(recordedVideoUrl);
      const nextUrl = URL.createObjectURL(blob);
      setRecordedVideoUrl(nextUrl);
      setRecordedMime(mimeType);
    } catch (err) {
      setRecordError(err instanceof Error ? err.message : 'Unable to complete NFT capture.');
    } finally {
      setRecording(false);
      cancelRecordRef.current = null;
    }
  };

  const handleDownloadVideo = () => {
    if (!recordedVideoUrl) return;
    const ext = recordedMime.includes('mp4') ? 'mp4' : 'webm';
    const a = document.createElement('a');
    a.href = recordedVideoUrl;
    a.download = `vanndiamond-xj-nft-${specimen.id}-${preset.id}.${ext}`;
    a.click();
  };

  const handleDownloadAudioWav = (targetPreset: PresetId = settings.preset, hz?: number) => {
    const rootHz = hz ?? audioEngine.getHarmonicHz();
    const wavBlob = synthesizePresetWavBlob(targetPreset, rootHz, durationSec);
    const url = URL.createObjectURL(wavBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vanndiamond-xj-audio-${targetPreset}-${rootHz}hz.wav`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadMetadata = (record: NftListingRecord) => {
    const json = buildOpenSeaMetadataJson(record);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${record.id}-opensea-metadata.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadNotice(null);
    setUploadedFileName(file.name);

    const lower = file.name.toLowerCase();
    if (lower.endsWith('.glb') || lower.endsWith('.gltf')) {
      setUploadNotice('Loading 3D model onto the VannÐiamond XJ stage…');
      const res = await onUploadGlbToStage(file);
      setUploadNotice(
        res.ok
          ? `${res.message} — switch to Create Motion/Audio NFT to record it with studio light & audio.`
          : res.message
      );
      const snap = captureSnapshot();
      if (snap) {
        setUploadedPreviewUrl(snap);
        setUploadedIsVideo(false);
      }
      e.target.value = '';
      return;
    }

    const isVideo = file.type.startsWith('video/');
    setUploadedIsVideo(isVideo);
    if (isVideo) {
      setUploadedPreviewUrl(URL.createObjectURL(file));
      setIncludeMotion(true);
      setUploadNotice(`Loaded motion artwork (${file.name}). Ready to package and list on OpenSea.`);
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setUploadedPreviewUrl(reader.result);
          setUploadNotice(`Loaded artwork (${file.name}). Attach studio audio or list directly on OpenSea.`);
        }
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const buildCurrentRecord = (mediaKind: '3d-capture' | 'uploaded-media'): NftListingRecord => {
    const preview =
      mediaKind === 'uploaded-media' && uploadedPreviewUrl && !uploadedIsVideo
        ? uploadedPreviewUrl
        : captureSnapshot() ?? '';

    const normalizedUrl = openSeaUrl.trim().startsWith('http')
      ? openSeaUrl.trim()
      : OPENSEA_STUDIO_CREATE_URL;

    return {
      id: `vxj_nft_${Date.now()}`,
      title: title.trim() || `${specimen.name} NFT`,
      collectionName: collectionName.trim() || 'VannÐiamond XJ Relics',
      description: description.trim(),
      chain,
      priceEth: priceEth.trim() || '0.08',
      royaltyPct,
      hasMotion: includeMotion,
      loopEnabled,
      durationSec,
      hasAudio: includeAudio,
      harmonicHz: audioEngine.getHarmonicHz(),
      creatorAddress: wallet?.address,
      preset: settings.preset,
      specimenId: settings.specimenId,
      previewDataUrl: preview,
      mediaKind,
      uploadedFileName: uploadedFileName ?? undefined,
      openSeaUrl: normalizedUrl,
      shareUrl,
      createdAt: new Date().toISOString(),
    };
  };

  const handleSaveToListings = (mediaKind: '3d-capture' | 'uploaded-media') => {
    const record = buildCurrentRecord(mediaKind);
    onSaveListing(record);
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 2400);
  };

  const handlePinMetadataToPinata = async (mediaKind: '3d-capture' | 'uploaded-media') => {
    setPinningIpfs(true);
    setIpfsError(null);
    setIpfsResult(null);
    try {
      const record = buildCurrentRecord(mediaKind);
      const metadata = JSON.parse(buildOpenSeaMetadataJson(record)) as Record<string, unknown>;
      const res = await fetch('/api/pinata/pin-json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: `${record.title}-metadata.json`,
          metadata,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Pinata pinning failed.');
      setIpfsResult({ ipfsUri: data.ipfsUri, gatewayUrl: data.gatewayUrl });
    } catch (err) {
      setIpfsError(err instanceof Error ? err.message : 'Unable to pin to Pinata IPFS.');
    } finally {
      setPinningIpfs(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="NFT Motion, Audio & OpenSea Listing Studio"
    >
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#0c1018] border border-slate-700/90 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-[#0c1018] border-b border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-white">
              NFT Motion, Audio & OpenSea Studio
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              VannÐiamond XJ Studios · Export motion + generative audio NFTs or upload and list directly on OpenSea
            </p>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={OPENSEA_MARKETPLACE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-cyan-300 hover:border-cyan-400 transition-colors whitespace-nowrap"
            >
              <OpenSeaLogo size={14} />
              <span>OpenSea</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={() => {
                cancelRecordRef.current?.();
                onClose();
              }}
              aria-label="Close NFT studio"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Workspace Tabs + Optional Wallet / Creator Ownership Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-3 pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-1 overflow-x-auto">
            {(
              [
                { id: 'mint', label: 'Create Motion & Audio NFT', icon: Film },
                { id: 'upload', label: 'Upload & List Your NFT', icon: Upload },
                { id: 'listings', label: `My Listings (${listings.length})`, icon: FileJson },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  tab === id
                    ? 'bg-slate-100 text-slate-950'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenTrilogy();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 border border-cyan-500/40 text-cyan-200 hover:border-cyan-400 transition-colors whitespace-nowrap"
            >
              <Film className="w-3.5 h-3.5" />
              <span>3×7s Trilogy</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFxStudio();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-400 transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>7s HD FX</span>
            </button>

            <button
              type="button"
              onClick={onOpenWalletConnect}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                wallet
                  ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                  : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-slate-500'
              }`}
            >
              <BaseLogo size={14} />
              <WalletConnectLogo size={14} />
              <span>
                {wallet ? formatShortAddress(wallet.address) : 'Base / WalletConnect'}
              </span>
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {/* 100% Creator Ownership & No-Wallet-Required Banner */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-900/75 border border-slate-800 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-slate-200">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                <strong>100% Owned by You</strong> · No wallet required to create, export, or list for sale · Zero studio commission
              </span>
            </div>
            {wallet && (
              <span className="font-mono text-[11px] text-cyan-300">
                Owner Tag: {formatShortAddress(wallet.address)} ({wallet.chainName})
              </span>
            )}
          </div>
          {/* TAB 1 & TAB 2: CREATE OR UPLOAD NFT */}
          {(tab === 'mint' || tab === 'upload') && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Left Column: Media Capture / Upload & Motion/Audio Controls */}
              <div className="space-y-4">
                {tab === 'mint' ? (
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-white">
                        Live 3D NFT Media Configuration
                      </h3>
                      <span className="font-mono text-[11px] text-slate-400">
                        {preset.storyName} · {audioEngine.getHarmonicHz()} Hz
                      </span>
                    </div>

                    {/* Motion & Audio Optional Toggles */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setIncludeMotion((v) => !v)}
                        aria-pressed={includeMotion}
                        className={`flex items-center justify-between px-3 py-2.5 rounded-xl border text-xs font-medium transition-colors ${
                          includeMotion
                            ? 'bg-cyan-500/15 border-cyan-400/60 text-cyan-100'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <Video className="w-3.5 h-3.5" />
                          <span>Motion</span>
                        </span>
                        <span className="font-mono text-[11px]">{includeMotion ? 'ON' : 'OFF'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIncludeAudio((v) => !v)}
                        aria-pressed={includeAudio}
                        className={`flex items-center justify-between px-3 py-2.5 rounded-xl border text-xs font-medium transition-colors ${
                          includeAudio
                            ? 'bg-cyan-500/15 border-cyan-400/60 text-cyan-100'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          {includeAudio ? (
                            <Volume2 className="w-3.5 h-3.5" />
                          ) : (
                            <VolumeX className="w-3.5 h-3.5" />
                          )}
                          <span>Audio</span>
                        </span>
                        <span className="font-mono text-[11px]">{includeAudio ? 'ON' : 'OFF'}</span>
                      </button>
                    </div>

                    {/* Duration Selector (Strictly 7s Max) + Loop On/Off */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-slate-300">Clip Length (7s max)</span>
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
                            {sec === 7 ? '7s max' : `${sec}s`}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setLoopEnabled((v) => !v)}
                      aria-pressed={loopEnabled}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-medium transition-colors ${
                        loopEnabled
                          ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-100'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <Repeat className="w-3.5 h-3.5" />
                        <span>Seamless Loop Playback</span>
                      </span>
                      <span className="font-mono text-[11px]">{loopEnabled ? 'LOOP ON' : 'PLAY ONCE'}</span>
                    </button>

                    {/* Record Button or Progress */}
                    {recording ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-cyan-300 font-medium">
                            Recording {includeMotion ? 'Motion' : 'Static'}
                            {includeAudio ? ' + Generative Audio' : ''}…
                          </span>
                          <span className="font-mono tabular-nums text-slate-200">{recordPct}%</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-cyan-400 transition-all duration-100"
                            style={{ width: `${recordPct}%` }}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => cancelRecordRef.current?.()}
                          className="text-xs text-slate-400 hover:text-white underline"
                        >
                          Cancel recording
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={handleRecordMotionNft}
                          className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 transition-colors whitespace-nowrap"
                        >
                          <Film className="w-3.5 h-3.5" />
                          <span>
                            Record {durationSec}s {includeMotion ? 'Motion' : 'Frame'}
                            {includeAudio ? ' + Audio' : ''} NFT
                          </span>
                        </button>
                        {includeAudio && (
                          <button
                            type="button"
                            onClick={() => handleDownloadAudioWav()}
                            className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-medium bg-slate-950 border border-slate-700 text-slate-200 hover:border-slate-500 transition-colors whitespace-nowrap"
                            title="Export standalone lossless .wav audio track"
                          >
                            <Music className="w-3.5 h-3.5" />
                            <span>.WAV</span>
                          </button>
                        )}
                      </div>
                    )}

                    {recordError && (
                      <p className="text-xs text-amber-300">{recordError}</p>
                    )}

                    {/* Recorded Video Preview */}
                    {recordedVideoUrl && (
                      <div className="space-y-2.5 pt-2 border-t border-slate-800">
                        <video
                          src={recordedVideoUrl}
                          controls
                          loop={loopEnabled}
                          playsInline
                          className="w-full rounded-lg border border-slate-800 bg-black max-h-48"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-emerald-300">
                            {durationSec}s {loopEnabled ? 'looping' : 'one-shot'} clip ready for OpenSea
                          </span>
                          <button
                            type="button"
                            onClick={handleDownloadVideo}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-white whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download Video</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  /* Upload Your Own NFT Tab */
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-4">
                    <div>
                      <h3 className="text-xs font-semibold text-white">
                        Upload Artwork, Video, or 3D Model (.GLB)
                      </h3>
                      <p className="mt-1 text-xs text-slate-400">
                        Upload PNG, JPG, WEBP, MP4, WEBM, or a `.glb` 3D file to list in your VannÐiamond XJ collection or stage directly in 3D.
                      </p>
                    </div>

                    <input
                      ref={uploadInputRef}
                      type="file"
                      accept="image/*,video/*,.glb,.gltf"
                      onChange={handleFileUpload}
                      className="hidden"
                    />

                    <button
                      type="button"
                      onClick={() => uploadInputRef.current?.click()}
                      className="w-full flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 bg-slate-950/80 px-4 py-8 text-center hover:border-cyan-400/70 transition-colors"
                    >
                      <Upload className="w-5 h-5 text-cyan-400" />
                      <span className="text-xs font-medium text-slate-200">
                        {uploadedFileName ? `Selected: ${uploadedFileName}` : 'Choose NFT media or .GLB file'}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Processed locally on your device · Zero server lock-in
                      </span>
                    </button>

                    {uploadNotice && (
                      <p className="text-xs text-cyan-300 leading-relaxed">{uploadNotice}</p>
                    )}

                    {uploadedPreviewUrl && (
                      <div className="rounded-lg overflow-hidden border border-slate-800 bg-black">
                        {uploadedIsVideo ? (
                          <video
                            src={uploadedPreviewUrl}
                            controls
                            loop
                            playsInline
                            className="w-full max-h-48 object-contain"
                          />
                        ) : (
                          <img
                            src={uploadedPreviewUrl}
                            alt="Uploaded NFT preview"
                            className="w-full max-h-48 object-contain mx-auto"
                          />
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={() => setIncludeMotion((v) => !v)}
                        className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs ${
                          includeMotion
                            ? 'bg-cyan-500/15 border-cyan-400/60 text-cyan-100'
                            : 'bg-slate-950 border-slate-800 text-slate-400'
                        }`}
                      >
                        <span>Motion Tag</span>
                        <span className="font-mono">{includeMotion ? 'ON' : 'OFF'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIncludeAudio((v) => !v)}
                        className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs ${
                          includeAudio
                            ? 'bg-cyan-500/15 border-cyan-400/60 text-cyan-100'
                            : 'bg-slate-950 border-slate-800 text-slate-400'
                        }`}
                      >
                        <span>Studio Audio</span>
                        <span className="font-mono">{includeAudio ? 'ON' : 'OFF'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column: Listing Metadata & OpenSea Publishing */}
              <div className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs text-slate-300 font-medium">NFT Title</span>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs text-slate-300 font-medium">Collection</span>
                    <input
                      type="text"
                      value={collectionName}
                      onChange={(e) => setCollectionName(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs text-slate-300 font-medium">Description</span>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                  />
                </label>

                <div className="grid grid-cols-3 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-xs text-slate-300 font-medium">Network</span>
                    <select
                      value={chain}
                      onChange={(e) => setChain(e.target.value as NftChain)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                    >
                      <option value="Base">Base (Low Gas)</option>
                      <option value="Ethereum">Ethereum</option>
                      <option value="Polygon">Polygon</option>
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs text-slate-300 font-medium">List Price (ETH)</span>
                    <input
                      type="text"
                      value={priceEth}
                      onChange={(e) => setPriceEth(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono tabular-nums text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs text-slate-300 font-medium">Royalty %</span>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      step={0.5}
                      value={royaltyPct}
                      onChange={(e) => setRoyaltyPct(Number(e.target.value))}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono tabular-nums text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs text-slate-300 font-medium">
                    OpenSea Listing / Collection URL
                  </span>
                  <input
                    type="url"
                    value={openSeaUrl}
                    onChange={(e) => setOpenSeaUrl(e.target.value)}
                    placeholder="https://opensea.io/studio/create"
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono text-slate-200 focus:border-cyan-400 focus:outline-none"
                  />
                </label>

                {/* Save Listing + Export JSON + OpenSea Direct Link */}
                <div className="pt-2 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleSaveToListings(tab === 'upload' ? 'uploaded-media' : '3d-capture')
                      }
                      className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-white transition-colors whitespace-nowrap"
                    >
                      {savedFeedback ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Saved to My Listings</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          <span>Save to My Listings</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadMetadata(
                          buildCurrentRecord(tab === 'upload' ? 'uploaded-media' : '3d-capture')
                        )
                      }
                      className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:border-slate-500 transition-colors whitespace-nowrap"
                    >
                      <FileJson className="w-3.5 h-3.5" />
                      <span>OpenSea JSON</span>
                    </button>

                    <button
                      type="button"
                      disabled={pinningIpfs}
                      onClick={() =>
                        void handlePinMetadataToPinata(
                          tab === 'upload' ? 'uploaded-media' : '3d-capture'
                        )
                      }
                      className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-medium bg-slate-900 border border-cyan-500/40 text-cyan-200 hover:border-cyan-400 transition-colors whitespace-nowrap disabled:opacity-60"
                    >
                      <PinataLogo size={14} />
                      <span>{pinningIpfs ? 'Pinning…' : 'Pin to Pinata IPFS'}</span>
                    </button>
                  </div>

                  {ipfsError && (
                    <p className="text-xs text-amber-300">{ipfsError}</p>
                  )}

                  {ipfsResult && (
                    <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/40 px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-emerald-200 truncate">{ipfsResult.ipfsUri}</span>
                      <a
                        href={ipfsResult.gatewayUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-cyan-300 hover:underline whitespace-nowrap"
                      >
                        Pinata Gateway →
                      </a>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <a
                      href={
                        openSeaUrl.trim().startsWith('http')
                          ? openSeaUrl.trim()
                          : OPENSEA_STUDIO_CREATE_URL
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-900 border border-slate-700 text-white hover:border-cyan-400 transition-colors"
                    >
                      <OpenSeaLogo size={15} />
                      <span>OpenSea Studio</span>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                    </a>

                    <button
                      type="button"
                      onClick={() => {
                        handleSaveToListings(tab === 'upload' ? 'uploaded-media' : '3d-capture');
                        onClose();
                        onOpenMarketplace();
                      }}
                      className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 transition-colors"
                    >
                      <VannDiamondLogo size={15} />
                      <span>Host on VXJ Marketplace</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: MY STUDIO NFT LISTINGS */}
          {tab === 'listings' && (
            <div className="space-y-3">
              {listings.length === 0 ? (
                <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-8 text-center">
                  <p className="text-sm font-medium text-white">No NFT listings saved yet</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Record a Motion + Audio 3D Relic or upload your own artwork to prepare OpenSea metadata and track your listings here.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {listings.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl bg-slate-900/85 border border-slate-800 overflow-hidden flex flex-col"
                    >
                      <div className="h-36 bg-[#06080d] border-b border-slate-800 flex items-center justify-center overflow-hidden">
                        {item.previewDataUrl ? (
                          <img
                            src={item.previewDataUrl}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Film className="w-8 h-8 text-slate-600" />
                        )}
                      </div>
                      <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-xs font-semibold text-white truncate">
                              {item.title}
                            </h3>
                            <span className="font-mono text-xs tabular-nums text-cyan-300 shrink-0">
                              {item.priceEth} ETH
                            </span>
                          </div>
                          <div className="mt-1 text-[11px] text-slate-400 flex flex-wrap items-center gap-1.5">
                            <span>{item.chain}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {item.hasMotion
                                ? `${Math.min(7, item.durationSec ?? 5)}s ${item.loopEnabled === false ? 'One-Shot' : 'Loop'}`
                                : 'Static'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {item.hasAudio ? `Audio ${item.harmonicHz}Hz` : 'Silent'}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDownloadMetadata(item)}
                              className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-slate-800 text-slate-200 hover:bg-slate-700"
                            >
                              JSON
                            </button>
                            {item.hasAudio && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleDownloadAudioWav(item.preset, item.harmonicHz)
                                }
                                className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-slate-800 text-slate-200 hover:bg-slate-700"
                              >
                                .WAV
                              </button>
                            )}
                            <a
                              href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(
                                `Just created "${item.title}" (${item.priceEth} ETH on ${item.chain}) at VannÐiamond XJ Studios 💎 100% creator-owned! #Base #VannDiamondXJ #NFT`
                              )}&url=${encodeURIComponent(item.openSeaUrl || item.shareUrl)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-slate-800 text-slate-200 hover:bg-slate-700"
                            >
                              Post X
                            </a>
                            <a
                              href={`https://warpcast.com/~/compose?text=${encodeURIComponent(
                                `Created "${item.title}" on ${item.chain} via VannÐiamond XJ Studios 💎`
                              )}&embeds[]=${encodeURIComponent(item.openSeaUrl || item.shareUrl)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-slate-800 text-slate-200 hover:bg-slate-700"
                            >
                              Warpcast
                            </a>
                            <button
                              type="button"
                              onClick={() => onDeleteListing(item.id)}
                              aria-label={`Delete ${item.title}`}
                              className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-rose-300 hover:bg-slate-700"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenMarketplace();
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-800 text-cyan-300 hover:bg-slate-700 transition-colors whitespace-nowrap"
                            >
                              <VannDiamondLogo size={12} />
                              <span>Floor</span>
                            </button>
                            <a
                              href={item.openSeaUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 transition-colors whitespace-nowrap"
                            >
                              <OpenSeaLogo size={12} />
                              <span>OpenSea</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

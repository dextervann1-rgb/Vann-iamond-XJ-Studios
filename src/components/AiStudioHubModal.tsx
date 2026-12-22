import { useEffect, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import type { User } from 'firebase/auth';
import {
  AudioLines,
  BookOpen,
  Check,
  Cloud,
  CloudUpload,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileText,
  Film,
  Gamepad2,
  Globe,
  Layers,
  MapPin,
  MessageSquare,
  Mic,
  MicOff,
  Music,
  Scale,
  Search,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { PRESETS, RELIC_SPECIMENS } from '../data/presets';
import { authFetch } from '../lib/firebase';
import { NftListingRecord } from '../lib/nftStudio';
import { LiveMicStreamer, LivePcmPlayer } from '../lib/pcmAudio';
import { GenieWorldPanel } from './GenieWorldPanel';
import {
  ElevenLabsLogo,
  GeminiLogo,
  PARTNER_URLS,
  PinataLogo,
} from './BrandLogos';

export type AiHubTab =
  | 'chat'
  | 'live'
  | 'elevenlabs'
  | 'pinata'
  | 'media'
  | 'svg'
  | 'decide'
  | 'docs'
  | 'genie'
  | 'vault';

export interface CloudVaultItem {
  id: number;
  kind: string;
  title: string;
  summary: string | null;
  externalUrl: string | null;
  ipfsCid: string | null;
  createdAt: string;
}

interface AiStudioHubModalProps {
  open: boolean;
  initialTab?: AiHubTab;
  firebaseUser: User | null;
  nftListings: NftListingRecord[];
  captureRelicPng: () => string | null;
  onSignInGoogle: () => Promise<void>;
  onSignOutGoogle: () => Promise<void>;
  onClose: () => void;
  onToast: (msg: string) => void;
}

interface ChatTurn {
  role: 'user' | 'model';
  text: string;
  citations?: Array<{ title: string; url: string }>;
  places?: Array<{ title: string; uri: string }>;
}

interface ElevenVoice {
  voiceId: string;
  name: string;
  category: string;
  accent: string;
  description: string;
  previewUrl: string;
}

interface PinataPinRow {
  cid: string;
  name: string;
  size: number;
  datePinned: string;
  ipfsUri: string;
  gatewayUrl: string;
}

export function AiStudioHubModal({
  open,
  initialTab = 'chat',
  firebaseUser,
  nftListings,
  captureRelicPng,
  onSignInGoogle,
  onSignOutGoogle,
  onClose,
  onToast,
}: AiStudioHubModalProps) {
  const [tab, setTab] = useState<AiHubTab>(initialTab);
  const [statusInfo, setStatusInfo] = useState<{
    geminiConfigured: boolean;
    elevenLabsConfigured: boolean;
    pinataConfigured: boolean;
    pinataGateway: string;
    cloudSqlConfigured: boolean;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      void fetch('/api/integrations/status')
        .then((r) => r.json())
        .then((d) => setStatusInfo(d))
        .catch(() => {});
    }
  }, [open, initialTab]);

  // ── 1. Chat & Grounding ──
  const [chatModel, setChatModel] = useState('gemini-helium');
  const [chatGrounding, setChatGrounding] = useState<'none' | 'search' | 'maps'>('none');
  const [chatInput, setChatInput] = useState('');
  const [chatTurns, setChatTurns] = useState<ChatTurn[]>([]);
  const [chatInteractionId, setChatInteractionId] = useState<string | null>(null);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // ── 2. Live Voice / Translate / Transcribe ──
  const [liveMode, setLiveMode] = useState<'voice' | 'translate' | 'transcribe'>('voice');
  const [targetLang, setTargetLang] = useState('Spanish');
  const [liveConnected, setLiveConnected] = useState(false);
  const [liveLogs, setLiveLogs] = useState<string[]>([]);
  const [liveError, setLiveError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const micRef = useRef<LiveMicStreamer | null>(null);
  const playerRef = useRef<LivePcmPlayer | null>(null);
  const [transcribeResult, setTranscribeResult] = useState<string | null>(null);
  const [transcribeLoading, setTranscribeLoading] = useState(false);

  // ── 3. ElevenLabs Voice & SFX ──
  const [elVoices, setElVoices] = useState<ElevenVoice[]>([]);
  const [elVoiceId, setElVoiceId] = useState('EXAVITQu4vr4xnSDxMaL');
  const [elText, setElText] = useState(
    'Welcome to VannÐiamond XJ Studios. Witness Sovereign Obsidian starlight refracting across pure digital artistry.'
  );
  const [elSfxPrompt, setElSfxPrompt] = useState(
    'Crystalline diamond chime with warm sub-bass shimmer, futuristic gallery reveal'
  );
  const [elSfxSec, setElSfxSec] = useState(5);
  const [elAudioUrl, setElAudioUrl] = useState<string | null>(null);
  const [elLoading, setElLoading] = useState(false);
  const [elError, setElError] = useState<string | null>(null);

  // ── 4. Pinata Cloud IPFS ──
  const [pinataPins, setPinataPins] = useState<PinataPinRow[]>([]);
  const [pinataLoading, setPinataLoading] = useState(false);
  const [pinataError, setPinataError] = useState<string | null>(null);
  const [pinataLastResult, setPinataLastResult] = useState<{
    cid: string;
    ipfsUri: string;
    gatewayUrl: string;
  } | null>(null);
  const [pinJsonTitle, setPinJsonTitle] = useState('VannÐiamond XJ Sovereign Relic #003');
  const [pinJsonDesc, setPinJsonDesc] = useState(
    '100% Creator-Owned Audio-Visual 3D Diamond Relic pinned to Pinata IPFS.'
  );
  const [copiedCid, setCopiedCid] = useState(false);

  // ── 5. Music & Video ──
  const [musicModel, setMusicModel] = useState('lyria-4');
  const [musicPrompt, setMusicPrompt] = useState(
    'Atmospheric luxury showroom ambient synth with crystalline arpeggios and gentle deep bass, 92 BPM'
  );
  const [musicInteractionId, setMusicInteractionId] = useState<string | null>(null);
  const [musicUrl, setMusicUrl] = useState<string | null>(null);
  const [musicLoading, setMusicLoading] = useState(false);
  const [musicError, setMusicError] = useState<string | null>(null);

  const [videoPrompt, setVideoPrompt] = useState(
    'Slow cinematic macro orbit around a luminous prismatic diamond floating over dark obsidian water with volumetric cyan rays'
  );
  const [videoAspect, setVideoAspect] = useState<'16:9' | '9:16'>('16:9');
  const [videoUseRelicSnapshot, setVideoUseRelicSnapshot] = useState(true);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoLoading, setVideoLoading] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);

  // ── 6. Editable SVG Layers (Nano Banana 3) ──
  const [svgPrompt, setSvgPrompt] = useState(
    'Minimalist luxury cyber-diamond crest badge for VannÐiamond XJ Studios with geometric facets and clean title'
  );
  const [rawSvg, setRawSvg] = useState<string | null>(null);
  const [svgLayers, setSvgLayers] = useState<Array<{ id: string; visible: boolean }>>([]);
  const [svgAccent, setSvgAccent] = useState('#22d3ee');
  const [svgHeadingOverride, setSvgHeadingOverride] = useState('');
  const [svgLoading, setSvgLoading] = useState(false);
  const [svgError, setSvgError] = useState<string | null>(null);

  // ── 7. Decisions & Smart Match ──
  const [decideSubject, setDecideSubject] = useState(
    'Obsidian Diamond Relic #003 — Starlight Edition. 7-second looping HD FX motion NFT with 432Hz generative audio, Base low-gas drop, 100% creator-owned.'
  );
  const [decideResult, setDecideResult] = useState<Record<string, unknown> | null>(null);
  const [decideLoading, setDecideLoading] = useState(false);
  const [decideError, setDecideError] = useState<string | null>(null);

  const [embedQuery, setEmbedQuery] = useState('warm golden sovereign vault diamond');
  const [embedResults, setEmbedResults] = useState<
    Array<{ id: string; title: string; text: string; score: number }>
  >([]);
  const [embedLoading, setEmbedLoading] = useState(false);
  const [embedError, setEmbedError] = useState<string | null>(null);

  // ── 8. Docs & Deep Research ──
  const [docPrompt, setDocPrompt] = useState(
    'Summarize this document and extract key creative, collector, or legal points.'
  );
  const [docAnalysis, setDocAnalysis] = useState<string | null>(null);
  const [docLoading, setDocLoading] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);

  const [researchPrompt, setResearchPrompt] = useState(
    'Compare Base L2 vs Ethereum Mainnet collector trends for audio-visual 3D art NFTs and IPFS pinning best practices'
  );
  const [researchId, setResearchId] = useState<string | null>(null);
  const [researchStatus, setResearchStatus] = useState<string | null>(null);
  const [researchThoughts, setResearchThoughts] = useState<string[]>([]);
  const [researchReport, setResearchReport] = useState<string | null>(null);
  const [researchError, setResearchError] = useState<string | null>(null);

  // ── 9. Cloud SQL Vault ──
  const [vaultItems, setVaultItems] = useState<CloudVaultItem[]>([]);
  const [vaultLoading, setVaultLoading] = useState(false);
  const [vaultError, setVaultError] = useState<string | null>(null);

  // Stop live session cleanly on close or unmount
  const stopLiveSession = () => {
    micRef.current?.stop();
    micRef.current = null;
    playerRef.current?.dispose();
    playerRef.current = null;
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setLiveConnected(false);
  };

  useEffect(() => {
    if (!open) {
      stopLiveSession();
    }
    return () => {
      stopLiveSession();
    };
  }, [open]);

  // Load ElevenLabs voices when opening ElevenLabs tab
  useEffect(() => {
    if (!open || tab !== 'elevenlabs') return;
    if (elVoices.length > 0) return;
    void fetch('/api/elevenlabs/voices')
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) {
          setElError(d.error || 'ElevenLabs not configured.');
          return;
        }
        setElError(null);
        setElVoices(d.voices ?? []);
        if (d.voices?.[0]?.voiceId) setElVoiceId(d.voices[0].voiceId);
      })
      .catch(() => {});
  }, [open, tab, elVoices.length]);

  // Load Pinata pins when opening Pinata tab
  const refreshPinataPins = async () => {
    setPinataLoading(true);
    setPinataError(null);
    try {
      const r = await fetch('/api/pinata/pins');
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Unable to load Pinata pins.');
      setPinataPins(d.pins ?? []);
    } catch (err) {
      setPinataError(err instanceof Error ? err.message : 'Unable to reach Pinata.');
    } finally {
      setPinataLoading(false);
    }
  };

  useEffect(() => {
    if (open && tab === 'pinata') {
      void refreshPinataPins();
    }
  }, [open, tab]);

  // Load Cloud SQL Vault items when opening Vault tab and signed in
  const refreshVaultItems = async () => {
    if (!firebaseUser) return;
    setVaultLoading(true);
    setVaultError(null);
    try {
      const r = await authFetch('/api/vault-items');
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Unable to load Cloud Vault.');
      setVaultItems(d.items ?? []);
    } catch (err) {
      setVaultError(err instanceof Error ? err.message : 'Cloud Vault unavailable.');
    } finally {
      setVaultLoading(false);
    }
  };

  useEffect(() => {
    if (open && tab === 'vault' && firebaseUser) {
      void refreshVaultItems();
    }
  }, [open, tab, firebaseUser]);

  // Poll Deep Research job while running
  useEffect(() => {
    if (!researchId || researchStatus === 'completed' || researchStatus === 'failed') return;
    const timer = window.setInterval(async () => {
      try {
        const r = await fetch(`/api/ai/research/${encodeURIComponent(researchId)}`);
        const d = await r.json();
        if (!r.ok) {
          setResearchError(d.error || 'Research poll failed.');
          setResearchStatus('failed');
          return;
        }
        setResearchStatus(d.status);
        if (Array.isArray(d.thoughts)) setResearchThoughts(d.thoughts);
        if (d.report) setResearchReport(d.report);
      } catch {
        // retry next tick
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [researchId, researchStatus]);

  // Compute sanitized & interactively edited SVG for Nano Banana 3
  const renderedSvg = useMemo(() => {
    if (!rawSvg) return null;
    const sanitized = DOMPurify.sanitize(rawSvg, { USE_PROFILES: { svg: true } });
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(sanitized, 'image/svg+xml');
      const svgEl = doc.querySelector('svg');
      if (!svgEl) return sanitized;
      for (const layer of svgLayers) {
        const g = doc.getElementById(layer.id);
        if (g) {
          g.setAttribute('display', layer.visible ? 'inline' : 'none');
        }
      }
      if (svgHeadingOverride.trim()) {
        const firstText = svgEl.querySelector('text');
        if (firstText) firstText.textContent = svgHeadingOverride.trim();
      }
      svgEl.style.setProperty('--studio-accent', svgAccent);
      return new XMLSerializer().serializeToString(svgEl);
    } catch {
      return sanitized;
    }
  }, [rawSvg, svgLayers, svgHeadingOverride, svgAccent]);

  if (!open) return null;

  const saveToCloudVault = async (item: {
    kind: 'nft_listing' | 'look' | 'ipfs_pin' | 'ai_artifact' | 'voice_clip';
    title: string;
    summary?: string;
    externalUrl?: string;
    ipfsCid?: string;
    payload?: Record<string, unknown>;
  }) => {
    if (!firebaseUser) {
      onToast('Sign in with Google in the Cloud Vault tab to sync to PostgreSQL.');
      return;
    }
    try {
      const r = await authFetch('/api/vault-items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item),
      });
      if (!r.ok) {
        const d = await r.json();
        throw new Error(d.error || 'Sync failed.');
      }
      onToast(`Synced "${item.title}" to Cloud SQL Vault`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to sync to Cloud Vault');
    }
  };

  // ── Handlers ──
  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || chatLoading) return;
    const userMsg = chatInput.trim();
    setChatInput('');
    setChatError(null);
    setChatTurns((prev) => [...prev, { role: 'user', text: userMsg }]);
    setChatLoading(true);
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: userMsg,
          model: chatModel,
          grounding: chatGrounding,
          previousInteractionId: chatInteractionId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Chat failed.');
      setChatInteractionId(data.interactionId ?? null);
      setChatTurns((prev) => [
        ...prev,
        {
          role: 'model',
          text: data.text,
          citations: data.citations ?? [],
          places: data.places ?? [],
        },
      ]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Chat error.');
    } finally {
      setChatLoading(false);
    }
  };

  const handleStartLive = async () => {
    setLiveError(null);
    stopLiveSession();
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/api/live-ws?mode=${encodeURIComponent(
        liveMode
      )}&targetLang=${encodeURIComponent(targetLang)}`;

      const ws = new WebSocket(url);
      wsRef.current = ws;
      const player = new LivePcmPlayer();
      playerRef.current = player;
      const mic = new LiveMicStreamer();
      micRef.current = mic;

      ws.onopen = async () => {
        setLiveConnected(true);
        setLiveLogs((prev) => [...prev, `Connected (${liveMode}) — microphone streaming…`]);
        try {
          await mic.start((b64) => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'audio', data: b64 }));
            }
          });
        } catch (err) {
          setLiveError(err instanceof Error ? err.message : 'Microphone access denied.');
          stopLiveSession();
        }
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'audio' && msg.data) {
            player.enqueueBase64Pcm24k(msg.data);
          } else if (msg.type === 'interrupted') {
            player.interrupt();
          } else if (msg.type === 'text' && msg.text) {
            setLiveLogs((prev) => [...prev.slice(-30), `AI: ${msg.text}`]);
          } else if (msg.type === 'transcript' && msg.text) {
            setLiveLogs((prev) => [
              ...prev.slice(-30),
              `${msg.speaker === 'user' ? 'You' : 'Gemini'}: ${msg.text}`,
            ]);
          } else if (msg.type === 'error') {
            setLiveError(msg.message || 'Live API error');
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        setLiveConnected(false);
      };
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Unable to start live session.');
      stopLiveSession();
    }
  };

  const handleUploadTranscribe = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setTranscribeLoading(true);
    setLiveError(null);
    try {
      const fd = new FormData();
      fd.append('audio', file);
      const r = await fetch('/api/ai/transcribe', { method: 'POST', body: fd });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Transcription failed.');
      setTranscribeResult(d.transcript);
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Unable to transcribe audio.');
    } finally {
      setTranscribeLoading(false);
      e.target.value = '';
    }
  };

  const handleElevenTts = async () => {
    setElLoading(true);
    setElError(null);
    try {
      const r = await fetch('/api/elevenlabs/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: elText, voiceId: elVoiceId }),
      });
      if (!r.ok) {
        const d = await r.json();
        throw new Error(d.error || 'ElevenLabs TTS failed.');
      }
      const blob = await r.blob();
      if (elAudioUrl) URL.revokeObjectURL(elAudioUrl);
      setElAudioUrl(URL.createObjectURL(blob));
      onToast('ElevenLabs voice narration ready');
    } catch (err) {
      setElError(err instanceof Error ? err.message : 'ElevenLabs request failed.');
    } finally {
      setElLoading(false);
    }
  };

  const handleElevenSfx = async () => {
    setElLoading(true);
    setElError(null);
    try {
      const r = await fetch('/api/elevenlabs/sfx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: elSfxPrompt, durationSeconds: elSfxSec }),
      });
      if (!r.ok) {
        const d = await r.json();
        throw new Error(d.error || 'ElevenLabs SFX failed.');
      }
      const blob = await r.blob();
      if (elAudioUrl) URL.revokeObjectURL(elAudioUrl);
      setElAudioUrl(URL.createObjectURL(blob));
      onToast('ElevenLabs sound effect ready');
    } catch (err) {
      setElError(err instanceof Error ? err.message : 'ElevenLabs SFX failed.');
    } finally {
      setElLoading(false);
    }
  };

  const handlePinFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPinataLoading(true);
    setPinataError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('name', file.name);
      const r = await fetch('/api/pinata/pin-file', { method: 'POST', body: fd });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Pinata upload failed.');
      setPinataLastResult(d);
      onToast(`Pinned to Pinata IPFS: ${d.cid.slice(0, 12)}…`);
      void refreshPinataPins();
    } catch (err) {
      setPinataError(err instanceof Error ? err.message : 'Pinata upload failed.');
    } finally {
      setPinataLoading(false);
      e.target.value = '';
    }
  };

  const handlePinCurrentRelicPng = async () => {
    const dataUrl = captureRelicPng();
    if (!dataUrl) {
      setPinataError('Live 3D Relic snapshot unavailable.');
      return;
    }
    setPinataLoading(true);
    setPinataError(null);
    try {
      const blob = await (await fetch(dataUrl)).blob();
      const fd = new FormData();
      fd.append('file', blob, `vanndiamond-relic-${Date.now()}.png`);
      fd.append('name', pinJsonTitle || 'VannDiamond-Relic.png');
      const r = await fetch('/api/pinata/pin-file', { method: 'POST', body: fd });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Pinata snapshot pin failed.');
      setPinataLastResult(d);
      onToast(`Pinned 3D Relic snapshot to IPFS`);
      void refreshPinataPins();
    } catch (err) {
      setPinataError(err instanceof Error ? err.message : 'Pinata snapshot pin failed.');
    } finally {
      setPinataLoading(false);
    }
  };

  const handlePinJson = async () => {
    setPinataLoading(true);
    setPinataError(null);
    try {
      const metadata = {
        name: pinJsonTitle.trim() || 'VannÐiamond XJ Relic',
        description: pinJsonDesc.trim(),
        external_url: window.location.origin,
        image: pinataLastResult?.ipfsUri ?? '',
        attributes: [
          { trait_type: 'Studio', value: 'VannÐiamond XJ Studios' },
          { trait_type: 'Ownership', value: '100% Creator-Owned' },
        ],
      };
      const r = await fetch('/api/pinata/pin-json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: `${pinJsonTitle.trim()}.json`, metadata }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Pinata JSON pin failed.');
      setPinataLastResult(d);
      onToast(`Pinned ERC-721 metadata to IPFS`);
      void refreshPinataPins();
    } catch (err) {
      setPinataError(err instanceof Error ? err.message : 'Pinata JSON pin failed.');
    } finally {
      setPinataLoading(false);
    }
  };

  const handleGenerateMusic = async (isFollowUp: boolean) => {
    setMusicLoading(true);
    setMusicError(null);
    try {
      const r = await fetch('/api/ai/music', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: musicPrompt,
          model: musicModel,
          previousInteractionId: isFollowUp ? musicInteractionId : undefined,
        }),
      });
      if (!r.ok) {
        const d = await r.json();
        throw new Error(d.error || 'Music generation failed.');
      }
      const nextId = r.headers.get('X-Interaction-Id');
      if (nextId) setMusicInteractionId(nextId);
      const blob = await r.blob();
      if (musicUrl) URL.revokeObjectURL(musicUrl);
      setMusicUrl(URL.createObjectURL(blob));
      onToast('Lyria music track ready');
    } catch (err) {
      setMusicError(err instanceof Error ? err.message : 'Lyria request failed.');
    } finally {
      setMusicLoading(false);
    }
  };

  const handleGenerateVideo = async () => {
    setVideoLoading(true);
    setVideoError(null);
    try {
      let imageBase64: string | undefined;
      if (videoUseRelicSnapshot) {
        const png = captureRelicPng();
        if (png && png.includes(',')) {
          imageBase64 = png.split(',')[1];
        }
      }
      const r = await fetch('/api/ai/video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: videoPrompt,
          aspectRatio: videoAspect,
          imageBase64,
          imageMimeType: 'image/png',
        }),
      });
      if (!r.ok) {
        const d = await r.json();
        throw new Error(d.error || 'Video generation failed.');
      }
      const blob = await r.blob();
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      setVideoUrl(URL.createObjectURL(blob));
      onToast('Gemini Omni video ready');
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : 'Video generation failed.');
    } finally {
      setVideoLoading(false);
    }
  };

  const handleGenerateSvg = async () => {
    setSvgLoading(true);
    setSvgError(null);
    try {
      const r = await fetch('/api/ai/layers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: svgPrompt }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Layered SVG generation failed.');
      setRawSvg(d.svg);
      const doc = new DOMParser().parseFromString(
        DOMPurify.sanitize(d.svg, { USE_PROFILES: { svg: true } }),
        'image/svg+xml'
      );
      const groups = Array.from(doc.querySelectorAll('g[id]')).map((g) => ({
        id: g.id,
        visible: true,
      }));
      setSvgLayers(groups);
    } catch (err) {
      setSvgError(err instanceof Error ? err.message : 'SVG layering failed.');
    } finally {
      setSvgLoading(false);
    }
  };

  const handleRunDecision = async () => {
    setDecideLoading(true);
    setDecideError(null);
    try {
      const r = await fetch('/api/ai/decide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject: decideSubject }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Decision evaluation failed.');
      setDecideResult(d.result);
    } catch (err) {
      setDecideError(err instanceof Error ? err.message : 'Decision request failed.');
    } finally {
      setDecideLoading(false);
    }
  };

  const handleRunEmbedSearch = async () => {
    setEmbedLoading(true);
    setEmbedError(null);
    try {
      const candidates = [
        ...RELIC_SPECIMENS.map((s) => ({
          id: `relic_${s.id}`,
          title: `${s.indexLabel} · ${s.name}`,
          text: `${s.caratWeight}, ${s.clarityGrade}, ${s.cutStyle} cut, ${s.vaultLocation}`,
        })),
        ...Object.values(PRESETS).map((p) => ({
          id: `preset_${p.id}`,
          title: `Lighting Story: ${p.storyName}`,
          text: `${p.originalName} lighting story preset`,
        })),
        ...nftListings.map((n) => ({
          id: `nft_${n.id}`,
          title: `NFT Listing: ${n.title}`,
          text: `${n.description} (${n.chain}, ${n.priceEth} ETH)`,
        })),
      ];
      const r = await fetch('/api/ai/embed-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: embedQuery, candidates }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Semantic search failed.');
      setEmbedResults(d.results ?? []);
    } catch (err) {
      setEmbedError(err instanceof Error ? err.message : 'Embedding search failed.');
    } finally {
      setEmbedLoading(false);
    }
  };

  const handleDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocLoading(true);
    setDocError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('prompt', docPrompt);
      const r = await fetch('/api/ai/analyze-doc', { method: 'POST', body: fd });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Document analysis failed.');
      setDocAnalysis(d.text);
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Document analysis failed.');
    } finally {
      setDocLoading(false);
      e.target.value = '';
    }
  };

  const handleStartResearch = async () => {
    setResearchError(null);
    setResearchReport(null);
    setResearchThoughts([]);
    setResearchStatus('in_progress');
    try {
      const r = await authFetch('/api/ai/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: researchPrompt }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Deep Research failed to start.');
      setResearchId(d.interactionId);
      setResearchStatus(d.status);
    } catch (err) {
      setResearchError(err instanceof Error ? err.message : 'Deep Research failed.');
      setResearchStatus('failed');
    }
  };

  const handleDeleteVaultItem = async (id: number) => {
    try {
      const r = await authFetch(`/api/vault-items/${id}`, { method: 'DELETE' });
      if (r.ok) {
        setVaultItems((prev) => prev.filter((item) => item.id !== id));
        onToast('Removed item from Cloud Vault');
      }
    } catch {
      // ignore
    }
  };

  const TABS: Array<{ id: AiHubTab; label: string; icon: typeof Sparkles }> = [
    { id: 'chat', label: 'Gemini Chat', icon: MessageSquare },
    { id: 'live', label: 'Live Voice', icon: Mic },
    { id: 'elevenlabs', label: 'ElevenLabs VB', icon: AudioLines },
    { id: 'pinata', label: 'Pinata IPFS', icon: CloudUpload },
    { id: 'media', label: 'Music & Video', icon: Music },
    { id: 'svg', label: 'SVG Layers', icon: Layers },
    { id: 'decide', label: 'Decide & Match', icon: Scale },
    { id: 'docs', label: 'Docs & Research', icon: BookOpen },
    { id: 'genie', label: 'Genie 4', icon: Gamepad2 },
    { id: 'vault', label: 'Cloud Vault', icon: Database },
  ];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="VannÐiamond XJ AI, ElevenLabs VB & Pinata Cloud Studio"
    >
      <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#0c1018] border border-slate-700/90 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-4 bg-[#0c1018] border-b border-slate-800">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <GeminiLogo size={18} className="shrink-0" />
              <span className="truncate">AI Studio · ElevenLabs VB · Pinata Cloud · Vault</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              VannÐiamond XJ Studios — Gemini AI suite, ElevenLabs Voicebox/SFX, Pinata IPFS pinning & Cloud SQL sync
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={PARTNER_URLS.gemini}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-400 transition-colors whitespace-nowrap"
            >
              <GeminiLogo size={13} />
              <span>Gemini</span>
              <ExternalLink className="w-3 h-3 text-slate-400" />
            </a>
            <a
              href={PARTNER_URLS.elevenlabs}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-400 transition-colors whitespace-nowrap"
            >
              <ElevenLabsLogo size={13} />
              <span>ElevenLabs</span>
              <ExternalLink className="w-3 h-3 text-slate-400" />
            </a>
            <a
              href={PARTNER_URLS.pinata}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:border-cyan-400 transition-colors whitespace-nowrap"
            >
              <PinataLogo size={13} />
              <span>Pinata</span>
              <ExternalLink className="w-3 h-3 text-slate-400" />
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI Studio"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 px-5 py-2.5 border-b border-slate-800/80 overflow-x-auto">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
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

        <div className="p-5 space-y-5">
          {/* ═══════════ TAB: CHAT & GROUNDING ═══════════ */}
          {tab === 'chat' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={chatModel}
                    onChange={(e) => setChatModel(e.target.value)}
                    className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="gemini-helium">gemini-helium (Default)</option>
                    <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Fast)</option>
                    <option value="gemini-4-neon">gemini-4-neon (Pro)</option>
                    <option value="gemini-4-carbon">gemini-4-carbon (Deep Think)</option>
                  </select>

                  <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800">
                    {(
                      [
                        { id: 'none', label: 'Standard', icon: Sparkles },
                        { id: 'search', label: 'Google Search', icon: Globe },
                        { id: 'maps', label: 'Google Maps', icon: MapPin },
                      ] as const
                    ).map(({ id, label, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setChatGrounding(id)}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium ${
                          chatGrounding === id
                            ? 'bg-cyan-400 text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {chatTurns.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setChatTurns([]);
                      setChatInteractionId(null);
                    }}
                    className="text-xs text-slate-400 hover:text-white"
                  >
                    New thread
                  </button>
                )}
              </div>

              <div className="h-[300px] overflow-y-auto rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-3">
                {chatTurns.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-xs text-slate-400">
                    <Sparkles className="w-6 h-6 text-cyan-400/70 mb-2" />
                    <p className="text-slate-200 font-medium">Multi-Turn Gemini Studio Advisor</p>
                    <p className="mt-1 max-w-md">
                      Ask for NFT storytelling copy, 3D lighting direction, live web trends (Google Search), or gallery locations (Google Maps).
                    </p>
                  </div>
                ) : (
                  chatTurns.map((turn, i) => (
                    <div
                      key={i}
                      className={`rounded-xl p-3 text-xs leading-relaxed ${
                        turn.role === 'user'
                          ? 'bg-cyan-500/15 border border-cyan-400/30 text-cyan-50 ml-8'
                          : 'bg-slate-900 border border-slate-800 text-slate-200 mr-8'
                      }`}
                    >
                      <div className="whitespace-pre-wrap">{turn.text}</div>
                      {turn.citations && turn.citations.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-slate-800 flex flex-wrap gap-1.5">
                          {turn.citations.map((c, idx) => (
                            <a
                              key={idx}
                              href={c.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 text-[11px] text-cyan-300 hover:underline"
                            >
                              <span>{c.title.slice(0, 38)}</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ))}
                        </div>
                      )}
                      {turn.places && turn.places.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-slate-800 flex flex-wrap gap-1.5">
                          {turn.places.map((p, idx) => (
                            <a
                              key={idx}
                              href={p.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-cyan-500/15 text-[11px] text-cyan-200 hover:underline"
                            >
                              <MapPin className="w-3 h-3" />
                              <span>{p.title}</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              {chatError && <p className="text-xs text-amber-300">{chatError}</p>}

              <form onSubmit={handleSendChat} className="flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask Gemini about your Relic drop, market trends, or nearby galleries…"
                  className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={chatLoading}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{chatLoading ? 'Thinking…' : 'Send'}</span>
                </button>
              </form>
            </div>
          )}

          {/* ═══════════ TAB: LIVE VOICE, TRANSLATE & TRANSCRIBE ═══════════ */}
          {tab === 'live' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-4">
                <h3 className="text-xs font-semibold text-white">
                  Real-Time Gemini Live Audio (`gemini-4-live`)
                </h3>

                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'voice', label: 'Live Voice' },
                      { id: 'translate', label: 'Live Translate' },
                      { id: 'transcribe', label: 'Live Captions' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      disabled={liveConnected}
                      onClick={() => setLiveMode(m.id)}
                      className={`px-2.5 py-2 rounded-lg text-xs font-medium border ${
                        liveMode === m.id
                          ? 'bg-cyan-500/15 border-cyan-400/60 text-cyan-100'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {liveMode === 'translate' && (
                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-300">Target Translation Language</span>
                    <select
                      value={targetLang}
                      disabled={liveConnected}
                      onChange={(e) => setTargetLang(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                    >
                      {['Spanish', 'French', 'Japanese', 'Korean', 'German', 'Portuguese', 'Italian'].map(
                        (lang) => (
                          <option key={lang} value={lang}>
                            {lang}
                          </option>
                        )
                      )}
                    </select>
                  </label>
                )}

                <div className="flex gap-2">
                  {!liveConnected ? (
                    <button
                      type="button"
                      onClick={() => void handleStartLive()}
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300"
                    >
                      <Mic className="w-4 h-4" />
                      <span>Start Live Mic Session</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={stopLiveSession}
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-rose-500 text-white hover:bg-rose-400"
                    >
                      <MicOff className="w-4 h-4" />
                      <span>Stop Live Session</span>
                    </button>
                  )}
                </div>

                {liveError && <p className="text-xs text-amber-300">{liveError}</p>}

                <div className="h-44 overflow-y-auto rounded-lg bg-slate-950 border border-slate-800 p-3 space-y-1.5 text-xs text-slate-300 font-mono">
                  {liveLogs.length === 0 ? (
                    <p className="text-slate-500">
                      16kHz PCM mic input → 24kHz gapless voice output over WebSocket bridge.
                    </p>
                  ) : (
                    liveLogs.map((line, i) => <div key={i}>{line}</div>)
                  )}
                </div>
              </div>

              <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-4">
                <h3 className="text-xs font-semibold text-white">
                  Pre-Recorded Audio Transcription (`gemini-3.5-transcribe`)
                </h3>
                <p className="text-xs text-slate-400">
                  Upload a voice memo, podcast snippet, or NFT audio commentary (.mp3, .wav, .m4a, .webm) for an instant studio transcript.
                </p>
                <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 bg-slate-950 px-4 py-6 cursor-pointer hover:border-cyan-400/70">
                  <Upload className="w-5 h-5 text-cyan-400" />
                  <span className="text-xs text-slate-200 font-medium">
                    {transcribeLoading ? 'Transcribing audio…' : 'Choose audio file to transcribe'}
                  </span>
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={handleUploadTranscribe}
                    className="hidden"
                  />
                </label>

                {transcribeResult && (
                  <div className="rounded-lg bg-slate-950 border border-slate-800 p-3 text-xs text-slate-200 whitespace-pre-wrap max-h-48 overflow-y-auto">
                    {transcribeResult}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ═══════════ TAB: ELEVENLABS VB (VOICEBOX & SFX STUDIO) ═══════════ */}
          {tab === 'elevenlabs' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-900/80 border border-slate-800 px-4 py-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <ElevenLabsLogo size={18} />
                  <div>
                    <span className="font-semibold text-white">ElevenLabs VB · Voicebox & Sound Effects Studio</span>
                    <span className="ml-2 font-mono text-[11px] text-slate-400">Multilingual v2 + SFX</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`font-mono text-[11px] ${
                      statusInfo?.elevenLabsConfigured ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {statusInfo?.elevenLabsConfigured
                      ? 'Connected via ELEVENLABS_API_KEY'
                      : 'Set ELEVENLABS_API_KEY in Settings > Secrets'}
                  </span>
                  <a
                    href={PARTNER_URLS.elevenlabsVoicebox}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-cyan-300 hover:border-cyan-400 transition-colors"
                  >
                    <span>Voice Lab</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href={PARTNER_URLS.elevenlabs}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-slate-200 hover:border-slate-500 transition-colors"
                  >
                    <span>elevenlabs.io</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              {/* ElevenLabs VB (Voice Branding / Voicebox) One-Click Studio Presets */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-slate-400 mr-1">VB Presets:</span>
                {[
                  {
                    label: '3×7s Trilogy Intro',
                    script:
                      'VannÐiamond XJ Studios presents a twenty-one-second Sovereign Trilogy. Three faceted acts, one unstoppable floor on Base.',
                    sfx: 'Crystalline prism ignition sweep with lush sub-bass shimmer, 3-act cinematic transition',
                  },
                  {
                    label: 'Base RWA Vault Proof',
                    script:
                      'Authenticated real-world diamond provenance on Base Mainnet. One hundred percent creator-owned, vaulted with zero commission.',
                    sfx: 'Heavy luxury vault door locking smoothly followed by pure high-frequency diamond resonance',
                  },
                  {
                    label: '7s Meme-GIF Tag',
                    script:
                      'VannÐiamond XJ. Pure diamond fire. Loop it, mint it, own the floor.',
                    sfx: 'Punchy glitch-sparkle whoosh with energetic synth riser for viral 7 second loop',
                  },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setElText(preset.script);
                      setElSfxPrompt(preset.sfx);
                      onToast(`Loaded ElevenLabs VB preset: ${preset.label}`);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] font-medium text-slate-200 hover:border-cyan-400 hover:text-white transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Text-to-Speech Narration */}
                <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-3">
                  <h3 className="text-xs font-semibold text-white">
                    Voice Narration (Multilingual v2)
                  </h3>
                  <label className="block space-y-1 text-xs">
                    <span className="text-slate-300">Voice</span>
                    <select
                      value={elVoiceId}
                      onChange={(e) => setElVoiceId(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                    >
                      {elVoices.length > 0 ? (
                        elVoices.map((v) => (
                          <option key={v.voiceId} value={v.voiceId}>
                            {v.name} {v.accent ? `(${v.accent})` : ''}
                          </option>
                        ))
                      ) : (
                        <>
                          <option value="EXAVITQu4vr4xnSDxMaL">Sarah (Studio Default)</option>
                          <option value="JBFqnCBsd6RMkjVDRZzb">George (Warm Narrator)</option>
                          <option value="21m00Tcm4TlvDq8ikWAM">Rachel (Clear Editorial)</option>
                        </>
                      )}
                    </select>
                  </label>
                  <textarea
                    rows={3}
                    value={elText}
                    onChange={(e) => setElText(e.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                    placeholder="Write your NFT lore or screensaver voiceover…"
                  />
                  <button
                    type="button"
                    disabled={elLoading}
                    onClick={() => void handleElevenTts()}
                    className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 disabled:opacity-60"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>{elLoading ? 'Synthesizing…' : 'Generate ElevenLabs Voice (.MP3)'}</span>
                  </button>
                </div>

                {/* Sound Effects Generator (0.5 - 7s) */}
                <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-white">
                      Sound FX Designer (Up to 7s Loop Cap)
                    </h3>
                    <span className="font-mono text-[11px] text-slate-400">{elSfxSec}s</span>
                  </div>
                  <textarea
                    rows={3}
                    value={elSfxPrompt}
                    onChange={(e) => setElSfxPrompt(e.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                    placeholder="Describe a sound effect for your 7s HD FX clip or NFT…"
                  />
                  <input
                    type="range"
                    min={1}
                    max={7}
                    step={0.5}
                    value={elSfxSec}
                    onChange={(e) => setElSfxSec(Number(e.target.value))}
                    className="studio-slider w-full h-6"
                  />
                  <button
                    type="button"
                    disabled={elLoading}
                    onClick={() => void handleElevenSfx()}
                    className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-white disabled:opacity-60"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{elLoading ? 'Generating SFX…' : `Generate ${elSfxSec}s Sound Effect`}</span>
                  </button>
                </div>
              </div>

              {elError && (
                <div className="rounded-lg bg-amber-500/10 border border-amber-500/40 px-3.5 py-2.5 text-xs text-amber-200">
                  {elError}
                </div>
              )}

              {elAudioUrl && (
                <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
                  <audio src={elAudioUrl} controls className="flex-1 min-w-[220px]" />
                  <div className="flex items-center gap-2">
                    <a
                      href={elAudioUrl}
                      download="vanndiamond-elevenlabs.mp3"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download .MP3</span>
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        void saveToCloudVault({
                          kind: 'voice_clip',
                          title: `ElevenLabs Audio · ${elText.slice(0, 36)}`,
                          summary: elText.slice(0, 140),
                          payload: { voiceId: elVoiceId },
                        })
                      }
                      className="px-3 py-2 rounded-lg text-xs font-medium bg-slate-800 text-slate-200 hover:bg-slate-700"
                    >
                      Save Note to Vault
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ═══════════ TAB: PINATA CLOUD IPFS ═══════════ */}
          {tab === 'pinata' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-900/80 border border-slate-800 px-4 py-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <PinataLogo size={18} />
                  <span className="font-semibold text-white">Pinata Cloud IPFS Storage</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`font-mono text-[11px] ${
                      statusInfo?.pinataConfigured ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {statusInfo?.pinataConfigured
                      ? `Connected · ${statusInfo.pinataGateway}`
                      : 'Set PINATA_JWT in Settings > Secrets'}
                  </span>
                  <a
                    href={PARTNER_URLS.pinata}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-cyan-300 hover:border-cyan-400 transition-colors"
                  >
                    <span>app.pinata.cloud</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-3">
                  <h3 className="text-xs font-semibold text-white">
                    Pin Artwork, Video, Audio, or 3D Snapshot to IPFS
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={pinataLoading}
                      onClick={() => void handlePinCurrentRelicPng()}
                      className="flex-1 flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 disabled:opacity-60"
                    >
                      <Cloud className="w-3.5 h-3.5" />
                      <span>Pin Current 3D Relic PNG</span>
                    </button>
                    <label className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-white cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Any File</span>
                      <input type="file" onChange={handlePinFile} className="hidden" />
                    </label>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Uploads pass securely through your server-side `/api/pinata/pin-file` proxy. Your Pinata JWT never touches the browser.
                  </p>
                </div>

                <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-3">
                  <h3 className="text-xs font-semibold text-white">
                    Pin OpenSea ERC-721 Metadata JSON
                  </h3>
                  <input
                    type="text"
                    value={pinJsonTitle}
                    onChange={(e) => setPinJsonTitle(e.target.value)}
                    placeholder="NFT Title"
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={pinJsonDesc}
                    onChange={(e) => setPinJsonDesc(e.target.value)}
                    placeholder="NFT Description"
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                  <button
                    type="button"
                    disabled={pinataLoading}
                    onClick={() => void handlePinJson()}
                    className="w-full flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-white disabled:opacity-60"
                  >
                    <CloudUpload className="w-3.5 h-3.5" />
                    <span>Pin ERC-721 JSON to IPFS</span>
                  </button>
                </div>
              </div>

              {pinataError && (
                <div className="rounded-lg bg-amber-500/10 border border-amber-500/40 px-3.5 py-2.5 text-xs text-amber-200">
                  {pinataError}
                </div>
              )}

              {pinataLastResult && (
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/40 p-4 space-y-2 text-xs">
                  <div className="font-semibold text-emerald-200">Pinned to IPFS Successfully</div>
                  <div className="font-mono text-[11px] text-slate-200 break-all">
                    {pinataLastResult.ipfsUri}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(pinataLastResult.ipfsUri);
                        setCopiedCid(true);
                        setTimeout(() => setCopiedCid(false), 1800);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-slate-200 hover:bg-slate-800"
                    >
                      {copiedCid ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>Copy ipfs:// URI</span>
                    </button>
                    <a
                      href={pinataLastResult.gatewayUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-400 text-slate-950 font-semibold"
                    >
                      <span>Open Gateway</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        void saveToCloudVault({
                          kind: 'ipfs_pin',
                          title: pinJsonTitle || `IPFS Pin ${pinataLastResult.cid.slice(0, 8)}`,
                          externalUrl: pinataLastResult.gatewayUrl,
                          ipfsCid: pinataLastResult.cid,
                          payload: pinataLastResult,
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700"
                    >
                      Save CID to Cloud Vault
                    </button>
                  </div>
                </div>
              )}

              {pinataPins.length > 0 && (
                <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-4 space-y-2">
                  <div className="text-xs font-semibold text-white">Recent Pinata Cloud Pins</div>
                  <div className="divide-y divide-slate-800/80 text-xs">
                    {pinataPins.slice(0, 8).map((p) => (
                      <div key={p.cid} className="py-2 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-slate-200 font-medium truncate">{p.name}</div>
                          <div className="font-mono text-[11px] text-slate-400 truncate">{p.ipfsUri}</div>
                        </div>
                        <a
                          href={p.gatewayUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0 inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:underline"
                        >
                          <span>View</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ═══════════ TAB: MUSIC (LYRIA) & VIDEO (OMNI 1.2 FLASH) ═══════════ */}
          {tab === 'media' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Music */}
              <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Music className="w-4 h-4 text-cyan-400" />
                    <span>Lyria Music Studio</span>
                  </h3>
                  <select
                    value={musicModel}
                    onChange={(e) => setMusicModel(e.target.value)}
                    className="rounded-md bg-slate-950 border border-slate-700 px-2 py-1 text-[11px] text-white"
                  >
                    <option value="lyria-4">lyria-4 (Default)</option>
                    <option value="lyria-3.5">lyria-3.5</option>
                    <option value="lyria-3-clip-preview">lyria-3-clip-preview (30s)</option>
                  </select>
                </div>
                <textarea
                  rows={3}
                  value={musicPrompt}
                  onChange={(e) => setMusicPrompt(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={musicLoading}
                    onClick={() => void handleGenerateMusic(false)}
                    className="flex-1 px-3.5 py-2 rounded-xl text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 disabled:opacity-60"
                  >
                    {musicLoading ? 'Composing…' : 'Generate Track'}
                  </button>
                  {musicInteractionId && (
                    <button
                      type="button"
                      disabled={musicLoading}
                      onClick={() => void handleGenerateMusic(true)}
                      className="px-3.5 py-2 rounded-xl text-xs font-medium bg-slate-800 text-slate-200 hover:bg-slate-700"
                    >
                      Edit Previous Track
                    </button>
                  )}
                </div>
                {musicError && <p className="text-xs text-amber-300">{musicError}</p>}
                {musicUrl && (
                  <div className="space-y-2 pt-2 border-t border-slate-800">
                    <audio src={musicUrl} controls className="w-full" />
                    <a
                      href={musicUrl}
                      download="vanndiamond-lyria-track.wav"
                      className="inline-flex items-center gap-1.5 text-xs text-cyan-300 hover:underline"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Audio</span>
                    </a>
                  </div>
                )}
              </div>

              {/* Video */}
              <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Film className="w-4 h-4 text-cyan-400" />
                    <span>Gemini Omni Video (`gemini-omni-1.2-flash`)</span>
                  </h3>
                  <div className="flex items-center gap-1">
                    {(['16:9', '9:16'] as const).map((ar) => (
                      <button
                        key={ar}
                        type="button"
                        onClick={() => setVideoAspect(ar)}
                        className={`px-2 py-1 rounded text-[11px] font-mono ${
                          videoAspect === ar
                            ? 'bg-slate-100 text-slate-950 font-semibold'
                            : 'bg-slate-950 text-slate-400 border border-slate-800'
                        }`}
                      >
                        {ar}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={3}
                  value={videoPrompt}
                  onChange={(e) => setVideoPrompt(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                />
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={videoUseRelicSnapshot}
                    onChange={(e) => setVideoUseRelicSnapshot(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  <span>Animate current live 3D Relic snapshot (Image-to-Video)</span>
                </label>
                <button
                  type="button"
                  disabled={videoLoading}
                  onClick={() => void handleGenerateVideo()}
                  className="w-full px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-white disabled:opacity-60"
                >
                  {videoLoading ? 'Rendering MP4…' : 'Generate Cinematic Video'}
                </button>
                {videoError && <p className="text-xs text-amber-300">{videoError}</p>}
                {videoUrl && (
                  <div className="space-y-2 pt-2 border-t border-slate-800">
                    <video src={videoUrl} controls loop playsInline className="w-full rounded-lg max-h-48 bg-black" />
                    <a
                      href={videoUrl}
                      download="vanndiamond-omni-video.mp4"
                      className="inline-flex items-center gap-1.5 text-xs text-cyan-300 hover:underline"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download .MP4</span>
                    </a>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ═══════════ TAB: EDITABLE SVG LAYERS (NANO BANANA 3) ═══════════ */}
          {tab === 'svg' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="space-y-3 rounded-xl bg-slate-900/80 border border-slate-800 p-4">
                <h3 className="text-xs font-semibold text-white">
                  Editable Layered SVG (`gemini-nano-banana-3`)
                </h3>
                <textarea
                  rows={3}
                  value={svgPrompt}
                  onChange={(e) => setSvgPrompt(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                />
                <button
                  type="button"
                  disabled={svgLoading}
                  onClick={() => void handleGenerateSvg()}
                  className="w-full px-4 py-2 rounded-xl text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 disabled:opacity-60"
                >
                  {svgLoading ? 'Generating Layered SVG…' : 'Generate Editable Graphic'}
                </button>
                {svgError && <p className="text-xs text-amber-300">{svgError}</p>}

                {renderedSvg && (
                  <div className="space-y-3 pt-3 border-t border-slate-800">
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-xs space-y-1">
                        <span className="text-slate-400">Live Headline Override</span>
                        <input
                          type="text"
                          value={svgHeadingOverride}
                          onChange={(e) => setSvgHeadingOverride(e.target.value)}
                          placeholder="Edit SVG text…"
                          className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                        />
                      </label>
                      <label className="text-xs space-y-1">
                        <span className="text-slate-400">Accent Color</span>
                        <input
                          type="color"
                          value={svgAccent}
                          onChange={(e) => setSvgAccent(e.target.value)}
                          className="w-full h-8 rounded bg-slate-950 border border-slate-700"
                        />
                      </label>
                    </div>

                    {svgLayers.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-medium text-slate-400">Toggle `&lt;g&gt;` Layers</div>
                        <div className="flex flex-wrap gap-1.5">
                          {svgLayers.map((layer) => (
                            <button
                              key={layer.id}
                              type="button"
                              onClick={() =>
                                setSvgLayers((prev) =>
                                  prev.map((l) =>
                                    l.id === layer.id ? { ...l, visible: !l.visible } : l
                                  )
                                )
                              }
                              className={`px-2.5 py-1 rounded-md text-[11px] font-mono border ${
                                layer.visible
                                  ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-200'
                                  : 'bg-slate-950 border-slate-800 text-slate-500 line-through'
                              }`}
                            >
                              {layer.id}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        const blob = new Blob([renderedSvg], { type: 'image/svg+xml' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'vanndiamond-xj-layered.svg';
                        a.click();
                        setTimeout(() => URL.revokeObjectURL(url), 1000);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-950"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export .SVG</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 min-h-[260px] flex items-center justify-center overflow-hidden">
                {renderedSvg ? (
                  <div
                    className="w-full max-w-[360px]"
                    dangerouslySetInnerHTML={{ __html: renderedSvg }}
                  />
                ) : (
                  <p className="text-xs text-slate-500 text-center">
                    Sanitized vector preview (`DOMPurify`) will appear here.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* ═══════════ TAB: DECISIONS & SEMANTIC MATCH ═══════════ */}
          {tab === 'decide' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-3">
                <h3 className="text-xs font-semibold text-white">
                  Calibrated Drop Rubric (`gemini-decision-2`)
                </h3>
                <textarea
                  rows={3}
                  value={decideSubject}
                  onChange={(e) => setDecideSubject(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                />
                <button
                  type="button"
                  disabled={decideLoading}
                  onClick={() => void handleRunDecision()}
                  className="w-full px-4 py-2 rounded-xl text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 disabled:opacity-60"
                >
                  {decideLoading ? 'Scoring…' : 'Score & Classify Listing'}
                </button>
                {decideError && <p className="text-xs text-amber-300">{decideError}</p>}
                {decideResult && (
                  <pre className="rounded-lg bg-slate-950 border border-slate-800 p-3 text-[11px] font-mono text-cyan-200 overflow-x-auto max-h-56">
                    {JSON.stringify(decideResult, null, 2)}
                  </pre>
                )}
              </div>

              <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-3">
                <h3 className="text-xs font-semibold text-white">
                  Smart Relic & Listing Search (`gemini-embedding-2`)
                </h3>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={embedQuery}
                    onChange={(e) => setEmbedQuery(e.target.value)}
                    className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                    placeholder="Search by vibe, mood, or material…"
                  />
                  <button
                    type="button"
                    disabled={embedLoading}
                    onClick={() => void handleRunEmbedSearch()}
                    className="flex items-center gap-1 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-950 disabled:opacity-60"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>Match</span>
                  </button>
                </div>
                {embedError && <p className="text-xs text-amber-300">{embedError}</p>}
                {embedResults.length > 0 && (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {embedResults.slice(0, 6).map((r) => (
                      <div
                        key={r.id}
                        className="rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="text-slate-100 font-medium truncate">{r.title}</div>
                          <div className="text-[11px] text-slate-400 truncate">{r.text}</div>
                        </div>
                        <span className="font-mono text-[11px] text-cyan-300 shrink-0">
                          {(r.score * 100).toFixed(1)}%
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ═══════════ TAB: DOCS & DEEP RESEARCH ═══════════ */}
          {tab === 'docs' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-3">
                <h3 className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-cyan-400" />
                  <span>Document & File Analyzer (`gemini-helium`)</span>
                </h3>
                <input
                  type="text"
                  value={docPrompt}
                  onChange={(e) => setDocPrompt(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                />
                <label className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-700 bg-slate-950 px-4 py-6 cursor-pointer hover:border-cyan-400/70">
                  <Upload className="w-5 h-5 text-cyan-400" />
                  <span className="text-xs text-slate-200 font-medium">
                    {docLoading ? 'Analyzing file…' : 'Upload PDF, DOCX, XLSX, PPTX, or Image'}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.docx,.xlsx,.pptx,.txt,image/*"
                    onChange={handleDocUpload}
                    className="hidden"
                  />
                </label>
                {docError && <p className="text-xs text-amber-300">{docError}</p>}
                {docAnalysis && (
                  <div className="rounded-lg bg-slate-950 border border-slate-800 p-3 text-xs text-slate-200 whitespace-pre-wrap max-h-56 overflow-y-auto">
                    {docAnalysis}
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-3">
                <h3 className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-cyan-400" />
                  <span>Autonomous Deep Research (`deep-research-preview-04-2026`)</span>
                </h3>
                <textarea
                  rows={3}
                  value={researchPrompt}
                  onChange={(e) => setResearchPrompt(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                />
                <button
                  type="button"
                  disabled={researchStatus === 'in_progress'}
                  onClick={() => void handleStartResearch()}
                  className="w-full px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-white disabled:opacity-60"
                >
                  {researchStatus === 'in_progress'
                    ? 'Researching in Background…'
                    : 'Launch Deep Research Agent'}
                </button>
                {researchError && <p className="text-xs text-amber-300">{researchError}</p>}
                {researchThoughts.length > 0 && (
                  <div className="text-[11px] text-cyan-300 space-y-1">
                    {researchThoughts.slice(-3).map((t, i) => (
                      <div key={i}>• {t}</div>
                    ))}
                  </div>
                )}
                {researchReport && (
                  <div className="rounded-lg bg-slate-950 border border-slate-800 p-3 text-xs text-slate-200 whitespace-pre-wrap max-h-56 overflow-y-auto">
                    {researchReport}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ═══════════ TAB: GENIE 4 PLAYABLE WORLD ═══════════ */}
          {tab === 'genie' && <GenieWorldPanel />}

          {/* ═══════════ TAB: CLOUD SQL POSTGRESQL VAULT ═══════════ */}
          {tab === 'vault' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-900/80 border border-slate-800 p-4">
                <div>
                  <h3 className="text-xs font-semibold text-white">
                    Google Sign-In & Cloud SQL PostgreSQL Vault
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {firebaseUser
                      ? `Signed in as ${firebaseUser.displayName || firebaseUser.email} — synced looks, IPFS CIDs & NFTs are stored privately in Cloud SQL.`
                      : 'Sign in with Google to sync your saved looks, Pinata IPFS CIDs, and NFT listings across devices. Local creation always stays unlocked.'}
                  </p>
                </div>
                {firebaseUser ? (
                  <button
                    type="button"
                    onClick={() => void onSignOutGoogle()}
                    className="px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-800 text-slate-200 hover:bg-slate-700"
                  >
                    Sign Out
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void onSignInGoogle()}
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300"
                  >
                    Sign in with Google
                  </button>
                )}
              </div>

              {vaultError && <p className="text-xs text-amber-300">{vaultError}</p>}

              {firebaseUser && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 font-medium">
                      Synced Cloud Vault Records ({vaultItems.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => void refreshVaultItems()}
                      className="text-cyan-300 hover:underline"
                    >
                      {vaultLoading ? 'Refreshing…' : 'Refresh'}
                    </button>
                  </div>

                  {vaultItems.length === 0 ? (
                    <div className="rounded-xl bg-slate-950 border border-slate-800 p-6 text-center text-xs text-slate-400">
                      No Cloud Vault items synced yet. Save a Look, NFT listing, or Pinata IPFS CID to persist it here.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-800 rounded-xl bg-slate-950 border border-slate-800">
                      {vaultItems.map((item) => (
                        <div
                          key={item.id}
                          className="p-3 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="px-1.5 py-0.5 rounded bg-slate-800 font-mono text-[10px] text-cyan-300">
                                {item.kind}
                              </span>
                              <span className="font-medium text-white truncate">{item.title}</span>
                            </div>
                            {item.ipfsCid && (
                              <div className="mt-1 font-mono text-[11px] text-emerald-300 truncate">
                                ipfs://{item.ipfsCid}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {item.externalUrl && (
                              <a
                                href={item.externalUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-cyan-300 hover:underline"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDeleteVaultItem(item.id)}
                              className="text-slate-400 hover:text-rose-300"
                              aria-label="Delete vault item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

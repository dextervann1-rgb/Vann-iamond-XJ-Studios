import { PRESETS, RELIC_SPECIMENS } from '../data/presets';
import { PresetId, RelicSpecimenId } from '../types/viewer';

const NFT_LISTINGS_KEY = 'vxj_nft_listings_v1';

export type NftChain = 'Ethereum' | 'Polygon' | 'Base';

export interface NftListingRecord {
  id: string;
  title: string;
  collectionName: string;
  description: string;
  chain: NftChain;
  priceEth: string;
  royaltyPct: number;
  hasMotion: boolean;
  loopEnabled?: boolean;
  durationSec?: number;
  hasAudio: boolean;
  harmonicHz: number;
  creatorAddress?: string;
  preset: PresetId;
  specimenId: RelicSpecimenId;
  previewDataUrl: string;
  mediaKind: '3d-capture' | 'uploaded-media';
  uploadedFileName?: string;
  openSeaUrl: string;
  shareUrl: string;
  createdAt: string;
}

export const OPENSEA_STUDIO_CREATE_URL = 'https://opensea.io/studio/create';
export const OPENSEA_MARKETPLACE_URL = 'https://opensea.io/';

export function loadNftListings(): NftListingRecord[] {
  try {
    const raw = localStorage.getItem(NFT_LISTINGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
  } catch {
    return [];
  }
}

export function saveNftListing(record: NftListingRecord): NftListingRecord[] {
  const existing = loadNftListings();
  const next = [record, ...existing].slice(0, 12);
  try {
    localStorage.setItem(NFT_LISTINGS_KEY, JSON.stringify(next));
  } catch {
    // Handle storage quota by trimming older preview images if needed
    try {
      const compact = next.slice(0, 6);
      localStorage.setItem(NFT_LISTINGS_KEY, JSON.stringify(compact));
      return compact;
    } catch {
      return next;
    }
  }
  return next;
}

export function deleteNftListing(id: string): NftListingRecord[] {
  const next = loadNftListings().filter((item) => item.id !== id);
  try {
    localStorage.setItem(NFT_LISTINGS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

/**
 * Generates an OpenSea-compliant ERC-721 / ERC-1155 metadata JSON payload
 * supporting image, animation_url (Motion+Audio video), and studio attributes.
 */
export function buildOpenSeaMetadataJson(record: NftListingRecord): string {
  const preset = PRESETS[record.preset];
  const specimen =
    RELIC_SPECIMENS.find((s) => s.id === record.specimenId) ?? RELIC_SPECIMENS[2];
  const cappedDuration = Math.min(7, Math.max(1, record.durationSec ?? 5));

  const payload = {
    name: record.title,
    description: record.description,
    external_url: record.shareUrl,
    creator_ownership: '100% User-Owned · Zero Platform Commission',
    creator_address: record.creatorAddress || 'Creator Owned (No Wallet Required)',
    image: `ipfs://REPLACE_WITH_UPLOADED_PNG_CID/${record.id}.png`,
    ...(record.hasMotion || record.hasAudio
      ? {
          animation_url: record.hasMotion
            ? `ipfs://REPLACE_WITH_UPLOADED_VIDEO_CID/${record.id}.webm`
            : `ipfs://REPLACE_WITH_UPLOADED_AUDIO_CID/${record.id}.wav`,
        }
      : {}),
    seller_fee_basis_points: Math.round(record.royaltyPct * 100),
    attributes: [
      { trait_type: 'Studio', value: 'VannÐiamond XJ Studios' },
      { trait_type: 'Platform', value: 'Vann Family Ventures LLC' },
      { trait_type: 'Ownership', value: '100% Creator Owned' },
      { trait_type: 'Collection', value: record.collectionName },
      { trait_type: 'Relic Specimen', value: `${specimen.indexLabel} · ${specimen.name}` },
      { trait_type: 'Lighting Story', value: preset.storyName },
      { trait_type: 'Carat Weight', value: specimen.caratWeight },
      { trait_type: 'RWA+ Standard', value: specimen.tokenStandard },
      { trait_type: 'Motion Enabled', value: record.hasMotion ? 'Yes' : 'No' },
      ...(record.hasMotion
        ? [
            { trait_type: 'Motion Clip Length', value: `${cappedDuration}s (7s Max)` },
            { trait_type: 'Seamless Loop', value: record.loopEnabled === false ? 'Off' : 'On' },
          ]
        : []),
      { trait_type: 'Audio Enabled', value: record.hasAudio ? 'Yes' : 'No' },
      ...(record.hasAudio
        ? [{ trait_type: 'Acoustic Root', value: `${record.harmonicHz} Hz` }]
        : []),
      { trait_type: 'Target Chain', value: record.chain },
      { trait_type: 'List Price', value: `${record.priceEth} ETH` },
    ],
  };

  return JSON.stringify(payload, null, 2);
}

/**
 * Records a live WebM / MP4 video clip directly from the Three.js WebGL canvas,
 * optionally muxing the live generative Web Audio sound-field track.
 */
export function recordCanvasMotionNft(params: {
  canvas: HTMLCanvasElement;
  audioStream: MediaStream | null;
  durationSec: number;
  onProgress: (pct: number) => void;
}): { promise: Promise<{ blob: Blob; mimeType: string }>; cancel: () => void } {
  const { canvas, audioStream, durationSec, onProgress } = params;

  let recorder: MediaRecorder | null = null;
  let progressTimer: number | null = null;
  let stopTimer: number | null = null;
  let cancelled = false;

  const promise = new Promise<{ blob: Blob; mimeType: string }>((resolve, reject) => {
    if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
      reject(new Error('Live video recording is not supported in this browser.'));
      return;
    }

    try {
      const videoStream = canvas.captureStream(30);
      const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
      if (audioStream) {
        audioStream.getAudioTracks().forEach((t) => tracks.push(t));
      }
      const combined = new MediaStream(tracks);

      const candidates = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
        'video/mp4',
      ];
      const mimeType =
        candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';

      recorder = new MediaRecorder(
        combined,
        mimeType ? { mimeType, videoBitsPerSecond: 6_500_000 } : undefined
      );

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onerror = () => {
        reject(new Error('Recording failed while encoding frames.'));
      };
      recorder.onstop = () => {
        if (progressTimer) window.clearInterval(progressTimer);
        if (stopTimer) window.clearTimeout(stopTimer);
        videoStream.getTracks().forEach((t) => t.stop());
        if (cancelled) {
          reject(new Error('Recording cancelled.'));
          return;
        }
        const finalType = mimeType || 'video/webm';
        const blob = new Blob(chunks, { type: finalType });
        onProgress(100);
        resolve({ blob, mimeType: finalType });
      };

      const startMs = performance.now();
      const totalMs = durationSec * 1000;
      progressTimer = window.setInterval(() => {
        const pct = Math.min(99, Math.round(((performance.now() - startMs) / totalMs) * 100));
        onProgress(pct);
      }, 100);

      recorder.start(250);
      stopTimer = window.setTimeout(() => {
        if (recorder && recorder.state !== 'inactive') {
          recorder.stop();
        }
      }, totalMs);
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Unable to start NFT motion recording.'));
    }
  });

  const cancel = () => {
    cancelled = true;
    if (progressTimer) window.clearInterval(progressTimer);
    if (stopTimer) window.clearTimeout(stopTimer);
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
  };

  return { promise, cancel };
}

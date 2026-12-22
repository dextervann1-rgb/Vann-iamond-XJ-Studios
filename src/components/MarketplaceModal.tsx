import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ExternalLink,
  Film,
  Gavel,
  Layers,
  Plus,
  RefreshCw,
  ShieldCheck,
  Store,
  TrendingUp,
  X,
} from 'lucide-react';
import { PRESETS, RELIC_SPECIMENS } from '../data/presets';
import { authFetch } from '../lib/firebase';
import { NftListingRecord, OPENSEA_STUDIO_CREATE_URL } from '../lib/nftStudio';
import { ConnectedWalletState, formatShortAddress } from '../lib/walletConnect';
import { ViewerSettings } from '../types/viewer';
import {
  BaseLogo,
  EcosystemLogoBar,
  OpenSeaLogo,
  PARTNER_URLS,
  PinataLogo,
  VannDiamondLogo,
} from './BrandLogos';
import { PublishedTrilogyDraft } from './TrilogySequencerModal';

export interface MarketplaceListing {
  id: number;
  collectionName: string;
  title: string;
  description: string;
  assetType: 'nft_single' | 'trilogy_3x7s' | 'rwa_base_mint' | string;
  chain: 'Base' | 'Ethereum' | 'Polygon' | string;
  priceEth: number;
  royaltyPct: number;
  creatorName: string;
  creatorAddress: string | null;
  contractAddress: string | null;
  tokenId: string | null;
  txHash: string | null;
  rwaVaultProof: string | null;
  rwaCaratWeight: string | null;
  ipfsCid: string | null;
  openSeaUrl: string | null;
  previewDataUrl: string | null;
  durationSec: number;
  hasMotion: boolean;
  hasAudio: boolean;
  actsMetadata: Array<Record<string, unknown>> | null;
  status: 'listed' | 'sold' | 'vaulted' | string;
  createdAt: string;
}

export interface MarketplaceOffer {
  id: number;
  listingId: number | null;
  collectionName: string;
  bidderName: string;
  bidderAddress: string | null;
  offerEth: number;
  note: string | null;
  status: string;
  createdAt: string;
}

interface MarketplaceStats {
  floorEth: number;
  bestBidEth: number;
  totalListedVolumeEth: number;
  listedCount: number;
  totalCount: number;
  rwaBaseCount: number;
  trilogyCount: number;
  collections: Array<{ name: string; count: number; floorEth: number; totalEth: number }>;
}

interface MarketplaceModalProps {
  open: boolean;
  initialTab?: 'showcase' | 'publish' | 'bids';
  pendingTrilogyDraft?: PublishedTrilogyDraft | null;
  settings: ViewerSettings;
  wallet: ConnectedWalletState | null;
  localNftListings: NftListingRecord[];
  captureSnapshot: () => string | null;
  onClearPendingDraft: () => void;
  onOpenWalletConnect: () => void;
  onOpenTrilogy: () => void;
  onOpenNftStudio: () => void;
  onOpenAiTab: (tab: 'chat' | 'pinata' | 'elevenlabs' | 'vault') => void;
  onOpenMaps: () => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

type MarketTab = 'showcase' | 'publish' | 'bids';
type AssetFilter = 'all' | 'rwa_base_mint' | 'trilogy_3x7s' | 'nft_single';
type SortMode = 'floor_asc' | 'price_desc' | 'newest';

export function MarketplaceModal({
  open,
  initialTab = 'showcase',
  pendingTrilogyDraft,
  settings,
  wallet,
  localNftListings,
  captureSnapshot,
  onClearPendingDraft,
  onOpenWalletConnect,
  onOpenTrilogy,
  onOpenNftStudio,
  onOpenAiTab,
  onOpenMaps,
  onClose,
  onToast,
}: MarketplaceModalProps) {
  const [tab, setTab] = useState<MarketTab>(initialTab);
  const [listings, setListings] = useState<MarketplaceListing[]>([]);
  const [offers, setOffers] = useState<MarketplaceOffer[]>([]);
  const [stats, setStats] = useState<MarketplaceStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Showcase filters & inline floor edit
  const [filter, setFilter] = useState<AssetFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('floor_asc');
  const [editingFloorId, setEditingFloorId] = useState<number | null>(null);
  const [editingFloorValue, setEditingFloorValue] = useState('');
  const [biddingListing, setBiddingListing] = useState<MarketplaceListing | null>(null);
  const [quickBidEth, setQuickBidEth] = useState('0.15');
  const [quickBidNote, setQuickBidNote] = useState('');

  // Publish / Take Base RWA Mint form
  const specimen =
    RELIC_SPECIMENS.find((s) => s.id === settings.specimenId) ?? RELIC_SPECIMENS[2];
  const preset = PRESETS[settings.preset];

  const [collectionName, setCollectionName] = useState('VannÐiamond XJ Genesis RWA+');
  const [title, setTitle] = useState(`${specimen.name} — Base RWA+ Mint`);
  const [description, setDescription] = useState(
    `${specimen.name} (${specimen.caratWeight}, ${specimen.clarityGrade}) in ${preset.storyName} lighting. Hosted on VannÐiamond XJ Marketplace with Base L2 provenance.`
  );
  const [assetType, setAssetType] = useState<'rwa_base_mint' | 'trilogy_3x7s' | 'nft_single'>(
    'rwa_base_mint'
  );
  const [chain, setChain] = useState<'Base' | 'Ethereum' | 'Polygon'>('Base');
  const [priceEth, setPriceEth] = useState('0.15');
  const [royaltyPct, setRoyaltyPct] = useState('5');
  const [contractAddress, setContractAddress] = useState('');
  const [tokenId, setTokenId] = useState('');
  const [txHash, setTxHash] = useState('');
  const [rwaVaultProof, setRwaVaultProof] = useState(
    `GIA-VXJ-${new Date().getFullYear()}-${specimen.id} · ${specimen.vaultLocation}`
  );
  const [rwaCaratWeight, setRwaCaratWeight] = useState(
    `${specimen.caratWeight} · ${specimen.clarityGrade}`
  );
  const [ipfsCid, setIpfsCid] = useState('');
  const [openSeaUrl, setOpenSeaUrl] = useState(OPENSEA_STUDIO_CREATE_URL);
  const [durationSec, setDurationSec] = useState(7);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [actsMetadata, setActsMetadata] = useState<Array<Record<string, unknown>> | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [signingBase, setSigningBase] = useState(false);

  // Collection-wide floor bid form
  const [floorBidEth, setFloorBidEth] = useState('0.12');
  const [floorBidCollection, setFloorBidCollection] = useState('VannÐiamond XJ Genesis RWA+');
  const [floorBidNote, setFloorBidNote] = useState('Collection floor support bid on Base');
  const [placingBid, setPlacingBid] = useState(false);

  const loadMarketplace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch('/api/marketplace');
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Unable to load marketplace.');
      setListings(d.listings ?? []);
      setOffers(d.offers ?? []);
      setStats(d.stats ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Marketplace unavailable.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void loadMarketplace();
    if (pendingTrilogyDraft) {
      setTab('publish');
      setAssetType('trilogy_3x7s');
      setTitle(pendingTrilogyDraft.title);
      setDescription(pendingTrilogyDraft.description);
      setDurationSec(pendingTrilogyDraft.durationSec);
      setPreviewUrl(pendingTrilogyDraft.previewDataUrl);
      setIpfsCid(pendingTrilogyDraft.ipfsCid ?? '');
      setActsMetadata(pendingTrilogyDraft.acts);
      setPriceEth('0.25');
      onClearPendingDraft();
    } else {
      setTab(initialTab);
    }
  }, [open, initialTab, pendingTrilogyDraft, onClearPendingDraft, loadMarketplace]);

  const filteredListings = useMemo(() => {
    const base =
      filter === 'all' ? listings : listings.filter((item) => item.assetType === filter);
    return [...base].sort((a, b) => {
      if (sortMode === 'floor_asc') return a.priceEth - b.priceEth;
      if (sortMode === 'price_desc') return b.priceEth - a.priceEth;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [listings, filter, sortMode]);

  if (!open) return null;

  const handleSignBaseAttestation = async () => {
    const eth = (window as unknown as {
      ethereum?: { request: (args: { method: string; params?: unknown[] }) => Promise<unknown> };
    }).ethereum;
    if (!eth || !wallet) {
      onOpenWalletConnect();
      return;
    }
    setSigningBase(true);
    try {
      const msg = `VannÐiamond XJ Studios Base RWA+ Mint Attestation\nTitle: ${title}\nCollection: ${collectionName}\nFloor: ${priceEth} ETH\nVault: ${rwaVaultProof}\nTimestamp: ${new Date().toISOString()}`;
      const sig = (await eth.request({
        method: 'personal_sign',
        params: [msg, wallet.address],
      })) as string;
      if (sig) {
        setTxHash(sig.slice(0, 66));
        onToast('Base creator attestation signed and attached');
      }
    } catch {
      onToast('Wallet signature cancelled — you can still publish without a wallet');
    } finally {
      setSigningBase(false);
    }
  };

  const handlePublishListing = async (e: React.FormEvent) => {
    e.preventDefault();
    setPublishing(true);
    setError(null);
    try {
      const snap = previewUrl || captureSnapshot();
      const res = await authFetch('/api/marketplace/listings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          collectionName,
          title,
          description,
          assetType,
          chain,
          priceEth: Number(priceEth),
          royaltyPct: Number(royaltyPct),
          creatorAddress: wallet?.address ?? null,
          contractAddress: contractAddress.trim() || null,
          tokenId: tokenId.trim() || null,
          txHash: txHash.trim() || null,
          rwaVaultProof: rwaVaultProof.trim() || null,
          rwaCaratWeight: rwaCaratWeight.trim() || null,
          ipfsCid: ipfsCid.trim() || null,
          openSeaUrl: openSeaUrl.trim() || OPENSEA_STUDIO_CREATE_URL,
          previewDataUrl: snap,
          durationSec,
          hasMotion: true,
          hasAudio: true,
          actsMetadata,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to publish listing.');
      onToast(`Listed "${data.listing.title}" at ${data.listing.priceEth} ETH on Marketplace`);
      await loadMarketplace();
      setTab('showcase');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish listing.');
    } finally {
      setPublishing(false);
    }
  };

  const handleImportLocalNft = (item: NftListingRecord) => {
    setTitle(item.title);
    setCollectionName(item.collectionName || 'VannÐiamond XJ Genesis RWA+');
    setDescription(item.description);
    setChain(item.chain);
    setPriceEth(item.priceEth);
    setRoyaltyPct(String(item.royaltyPct));
    setOpenSeaUrl(item.openSeaUrl || OPENSEA_STUDIO_CREATE_URL);
    setDurationSec(item.durationSec ?? 7);
    setPreviewUrl(item.previewDataUrl || null);
    setAssetType(item.chain === 'Base' ? 'rwa_base_mint' : 'nft_single');
    onToast(`Loaded "${item.title}" into Marketplace publisher`);
  };

  const handleUpdateFloor = async (id: number) => {
    const val = Number(editingFloorValue);
    if (!Number.isFinite(val) || val <= 0) return;
    try {
      const r = await authFetch(`/api/marketplace/listings/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ priceEth: val }),
      });
      if (!r.ok) throw new Error('Could not update floor price.');
      setEditingFloorId(null);
      onToast(`Updated floor price to ${val} ETH`);
      await loadMarketplace();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleCollectItem = async (item: MarketplaceListing) => {
    try {
      const r = await authFetch(`/api/marketplace/listings/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'sold' }),
      });
      if (!r.ok) throw new Error('Unable to reserve item.');
      onToast(`Collected "${item.title}" at ${item.priceEth} ETH · Collection floor recalculated`);
      await loadMarketplace();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Collection action failed.');
    }
  };

  const handlePlaceOffer = async (params: {
    listingId: number | null;
    collection: string;
    ethAmount: number;
    note: string;
  }) => {
    setPlacingBid(true);
    try {
      const r = await authFetch('/api/marketplace/offers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          listingId: params.listingId,
          collectionName: params.collection,
          offerEth: params.ethAmount,
          bidderAddress: wallet?.address ?? null,
          note: params.note,
        }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Could not place bid.');
      setBiddingListing(null);
      onToast(`Placed ${params.ethAmount} ETH floor bid`);
      await loadMarketplace();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Bid failed.');
    } finally {
      setPlacingBid(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="VannÐiamond XJ In-App Collection Marketplace & Base RWA Floor"
    >
      <div className="w-full max-w-6xl max-h-[93vh] overflow-y-auto rounded-2xl bg-[#0b0f17] border border-slate-800 shadow-2xl">
        {/* Top Modal Bar */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 px-5 py-4 bg-[#0b0f17]/95 backdrop-blur border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <VannDiamondLogo size={24} className="text-cyan-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-white truncate">
                VannÐiamond XJ Collection Marketplace & Base RWA+ Floor
              </h2>
              <p className="text-xs text-slate-400 truncate">
                Host & showcase your 7s NFTs, 3×7s Trilogies, and Base RWA+ Mints · Establish live collection floors
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadMarketplace()}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              title="Refresh live floor"
              aria-label="Refresh marketplace"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close marketplace"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {/* 4-Column Collection Floor KPI Strip (Tabular Numerals, Zero-Pill Editorial Style) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-4 py-3.5">
              <div className="text-[11px] text-slate-400 font-medium">Collection Floor</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-white">
                {stats ? `${stats.floorEth.toFixed(3)} ETH` : '—'}
              </div>
              <div className="mt-0.5 text-[11px] text-cyan-300">
                Lowest active listing across vault
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-4 py-3.5">
              <div className="text-[11px] text-slate-400 font-medium">Top Floor Bid</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-white">
                {stats ? `${stats.bestBidEth.toFixed(3)} ETH` : '—'}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                {offers.length} active collector bids
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-4 py-3.5">
              <div className="text-[11px] text-slate-400 font-medium">Listed Vault Value</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-white">
                {stats ? `${stats.totalListedVolumeEth.toFixed(3)} ETH` : '—'}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                {stats ? `${stats.listedCount} listed / ${stats.totalCount} total` : 'Loading…'}
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/80 border border-slate-800 px-4 py-3.5">
              <div className="text-[11px] text-slate-400 font-medium">Base RWA+ & 3×7s Reels</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-white">
                {stats ? `${stats.rwaBaseCount} Base · ${stats.trilogyCount} Reels` : '—'}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                0% studio commission · Cloud SQL backed
              </div>
            </div>
          </div>

          {/* Interactive Brand Logos Bar (Gemini, Base, Pinata, OpenSea, WalletConnect, ElevenLabs, etc.) */}
          <div className="flex flex-wrap items-center justify-between gap-3 py-2 border-y border-slate-800/80">
            <EcosystemLogoBar
              compact
              onOpenMarketplace={() => setTab('showcase')}
              onOpenWallet={onOpenWalletConnect}
              onOpenNftStudio={() => {
                onClose();
                onOpenNftStudio();
              }}
              onOpenPinata={() => {
                onClose();
                onOpenAiTab('pinata');
              }}
              onOpenElevenLabs={() => {
                onClose();
                onOpenAiTab('elevenlabs');
              }}
              onOpenGemini={() => {
                onClose();
                onOpenAiTab('chat');
              }}
              onOpenMaps={() => {
                onClose();
                onOpenMaps();
              }}
              onOpenVault={() => {
                onClose();
                onOpenAiTab('vault');
              }}
            />

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenTrilogy();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 whitespace-nowrap shrink-0"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Build 3×7s Trilogy</span>
            </button>
          </div>

          {/* Workspace Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800">
              {(
                [
                  { id: 'showcase', label: 'Collection Showcase & Floor', icon: Store },
                  { id: 'publish', label: 'List & Take Base RWA Mint', icon: Plus },
                  { id: 'bids', label: `Floor Bids (${offers.length})`, icon: Gavel },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    tab === id
                      ? 'bg-slate-100 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {tab === 'showcase' && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'rwa_base_mint', label: 'Base RWA+' },
                      { id: 'trilogy_3x7s', label: '3×7s Trilogies' },
                      { id: 'nft_single', label: '7s NFTs' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilter(f.id)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                        filter === f.id
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  className="rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-xs text-slate-200"
                >
                  <option value="floor_asc">Floor: Low → High</option>
                  <option value="price_desc">Price: High → Low</option>
                  <option value="newest">Newest Listed</option>
                </select>
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/40 px-4 py-3 text-xs text-amber-200">
              {error}
            </div>
          )}

          {/* ═══════════ TAB 1: COLLECTION SHOWCASE & FLOOR ═══════════ */}
          {tab === 'showcase' && (
            <div className="space-y-4">
              {filteredListings.length === 0 ? (
                <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-10 text-center space-y-2">
                  <p className="text-sm font-medium text-white">No listings match this filter yet</p>
                  <p className="text-xs text-slate-400">
                    Publish a Base RWA+ Mint, a 3×7s Trilogy, or a single 7s Audio Relic to establish your floor.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredListings.map((item) => {
                    const isFloorLeader =
                      item.status === 'listed' &&
                      stats !== null &&
                      Math.abs(item.priceEth - stats.floorEth) < 0.0001;
                    return (
                      <article
                        key={item.id}
                        className="group rounded-xl bg-slate-900/85 border border-slate-800 overflow-hidden flex flex-col transition-transform duration-150 hover:-translate-y-0.5"
                      >
                        {/* Uniform 4:3 Media Frame */}
                        <div className="relative aspect-[4/3] bg-gradient-to-br from-[#0f172a] via-[#090d16] to-[#082f49] border-b border-slate-800 overflow-hidden flex items-center justify-center">
                          {item.previewDataUrl ? (
                            <img
                              src={item.previewDataUrl}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="flex flex-col items-center justify-center text-center px-4">
                              <VannDiamondLogo size={46} className="text-cyan-400/80 mb-2" />
                              <span className="font-mono text-[11px] text-slate-300">
                                {item.rwaCaratWeight || `${item.durationSec}s Master Relic`}
                              </span>
                            </div>
                          )}
                          <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/80 to-transparent pointer-events-none" />
                          <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] text-slate-200 font-mono">
                            <span>
                              {item.assetType === 'trilogy_3x7s'
                                ? `3×7s · ${item.durationSec}s`
                                : item.assetType === 'rwa_base_mint'
                                  ? 'Base RWA+'
                                  : `${item.durationSec}s NFT`}
                            </span>
                            <span>
                              {isFloorLeader
                                ? 'Collection Floor'
                                : item.status === 'sold'
                                  ? 'Collected'
                                  : item.chain}
                            </span>
                          </div>
                        </div>

                        {/* Clean Uniform Card Body */}
                        <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                              <BaseLogo size={12} />
                              <span className="truncate">{item.collectionName}</span>
                              {item.rwaCaratWeight && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono shrink-0">{item.rwaCaratWeight}</span>
                                </>
                              )}
                            </div>

                            <h3 className="text-sm font-semibold text-white leading-snug line-clamp-2">
                              {item.title}
                            </h3>

                            <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                              {item.description}
                            </p>

                            {item.rwaVaultProof && (
                              <div className="pt-1 text-[11px] text-slate-300 flex items-center gap-1.5 truncate">
                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                <span className="truncate">{item.rwaVaultProof}</span>
                              </div>
                            )}
                          </div>

                          <div className="space-y-3 pt-3 border-t border-slate-800/80">
                            <div className="flex items-baseline justify-between gap-2">
                              <div>
                                <div className="text-[11px] text-slate-400">
                                  {item.status === 'sold' ? 'Collected Price' : 'List / Floor Price'}
                                </div>
                                {editingFloorId === item.id ? (
                                  <div className="mt-1 flex items-center gap-1.5">
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0.001"
                                      value={editingFloorValue}
                                      onChange={(e) => setEditingFloorValue(e.target.value)}
                                      className="w-24 rounded bg-slate-950 border border-cyan-400 px-2 py-1 text-xs font-mono text-white"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => void handleUpdateFloor(item.id)}
                                      className="px-2 py-1 rounded bg-cyan-400 text-slate-950 text-[11px] font-semibold"
                                    >
                                      Set
                                    </button>
                                  </div>
                                ) : (
                                  <div className="text-base font-semibold font-mono tabular-nums text-white">
                                    {item.priceEth.toFixed(3)} ETH
                                  </div>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  if (editingFloorId === item.id) {
                                    setEditingFloorId(null);
                                  } else {
                                    setEditingFloorId(item.id);
                                    setEditingFloorValue(String(item.priceEth));
                                  }
                                }}
                                className="text-[11px] text-slate-400 hover:text-cyan-300 underline-offset-2 hover:underline"
                              >
                                {editingFloorId === item.id ? 'Cancel' : 'Adjust Floor'}
                              </button>
                            </div>

                            {/* Actions: Collect / Bid + OpenSea / Pinata / BaseScan Links */}
                            <div className="flex items-center gap-2">
                              {item.status === 'listed' ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void handleCollectItem(item)}
                                    className="flex-1 py-2 px-3 rounded-lg text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 transition-colors whitespace-nowrap"
                                  >
                                    Collect Now
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setBiddingListing(item);
                                      setQuickBidEth(
                                        Math.max(0.01, Number((item.priceEth * 0.9).toFixed(3))).toString()
                                      );
                                      setQuickBidNote(`Offer for ${item.title}`);
                                    }}
                                    className="py-2 px-3 rounded-lg text-xs font-medium bg-slate-800 text-slate-100 hover:bg-slate-700 transition-colors whitespace-nowrap"
                                  >
                                    Bid
                                  </button>
                                </>
                              ) : (
                                <div className="flex-1 py-2 px-3 rounded-lg text-xs font-medium bg-slate-950 border border-slate-800 text-emerald-300 text-center">
                                  Collected in Vault
                                </div>
                              )}
                            </div>

                            {/* Working Partner Links */}
                            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                              <div className="flex items-center gap-3">
                                <a
                                  href={item.openSeaUrl || PARTNER_URLS.opensea}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 hover:text-white transition-colors"
                                  title="View or list on OpenSea"
                                >
                                  <OpenSeaLogo size={13} />
                                  <span>OpenSea</span>
                                </a>
                                {item.ipfsCid && (
                                  <a
                                    href={`https://gateway.pinata.cloud/ipfs/${item.ipfsCid}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 hover:text-white transition-colors"
                                    title="Open Pinata IPFS metadata"
                                  >
                                    <PinataLogo size={13} />
                                    <span>IPFS</span>
                                  </a>
                                )}
                                {item.txHash && (
                                  <a
                                    href={`https://basescan.org/tx/${item.txHash}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 hover:text-white transition-colors"
                                    title="Inspect Base provenance"
                                  >
                                    <BaseLogo size={12} />
                                    <span>BaseScan</span>
                                  </a>
                                )}
                              </div>
                              <span className="font-mono text-[10px] text-slate-500">
                                {item.royaltyPct}% royalty
                              </span>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ═══════════ TAB 2: PUBLISH / TAKE BASE RWA+ MINT ═══════════ */}
          {tab === 'publish' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handlePublishListing}
                className="lg:col-span-8 rounded-xl bg-slate-900/80 border border-slate-800 p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      Host Collection Piece, 3×7s Trilogy, or Base RWA+ Mint
                    </h3>
                    <p className="text-xs text-slate-400">
                      Publish directly into your in-app collection to establish a live ETH floor — works with or without a wallet.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const snap = captureSnapshot();
                      if (snap) {
                        setPreviewUrl(snap);
                        onToast('Captured live 3D Relic frame for Marketplace listing');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 text-cyan-200 hover:bg-slate-700 whitespace-nowrap"
                  >
                    Use Live 3D Snapshot
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'rwa_base_mint', label: 'Base RWA+ Mint' },
                      { id: 'trilogy_3x7s', label: '3×7s Trilogy (21s)' },
                      { id: 'nft_single', label: 'Single 7s NFT' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setAssetType(opt.id);
                        if (opt.id === 'trilogy_3x7s') setDurationSec(21);
                        else setDurationSec(7);
                        if (opt.id === 'rwa_base_mint') setChain('Base');
                      }}
                      className={`py-2 px-3 rounded-lg text-xs font-medium border transition-colors ${
                        assetType === opt.id
                          ? 'bg-cyan-500/15 border-cyan-400/60 text-cyan-100'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <label className="block space-y-1">
                    <span className="text-slate-300 font-medium">Listing Title</span>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-slate-300 font-medium">Collection Name</span>
                    <input
                      type="text"
                      required
                      value={collectionName}
                      onChange={(e) => setCollectionName(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                    />
                  </label>
                </div>

                <label className="block space-y-1 text-xs">
                  <span className="text-slate-300 font-medium">Collector Story & Provenance</span>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                </label>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <label className="block space-y-1">
                    <span className="text-slate-300 font-medium">Floor Price (ETH)</span>
                    <input
                      type="number"
                      step="0.005"
                      min="0.001"
                      required
                      value={priceEth}
                      onChange={(e) => setPriceEth(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono text-white"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-slate-300 font-medium">Chain</span>
                    <select
                      value={chain}
                      onChange={(e) => setChain(e.target.value as 'Base' | 'Ethereum' | 'Polygon')}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-2 text-xs text-white"
                    >
                      <option value="Base">Base L2</option>
                      <option value="Ethereum">Ethereum</option>
                      <option value="Polygon">Polygon</option>
                    </select>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-slate-300 font-medium">Royalty %</span>
                    <input
                      type="number"
                      min="0"
                      max="15"
                      step="0.5"
                      value={royaltyPct}
                      onChange={(e) => setRoyaltyPct(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono text-white"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-slate-300 font-medium">Carat / Spec</span>
                    <input
                      type="text"
                      value={rwaCaratWeight}
                      onChange={(e) => setRwaCaratWeight(e.target.value)}
                      placeholder="8.42 ct · D-FL"
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                    />
                  </label>
                </div>

                {/* Base RWA+ Mint On-Chain & Custody Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-800">
                  <label className="block space-y-1">
                    <span className="text-slate-300 font-medium">RWA+ Vault Custody Certificate</span>
                    <input
                      type="text"
                      value={rwaVaultProof}
                      onChange={(e) => setRwaVaultProof(e.target.value)}
                      placeholder="GIA-VXJ-2026-003 · Insured Vault"
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-slate-300 font-medium">Pinata IPFS CID (Optional)</span>
                    <input
                      type="text"
                      value={ipfsCid}
                      onChange={(e) => setIpfsCid(e.target.value)}
                      placeholder="bafybeig..."
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono text-white"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-slate-300 font-medium">Base Contract Address (Optional)</span>
                    <input
                      type="text"
                      value={contractAddress}
                      onChange={(e) => setContractAddress(e.target.value)}
                      placeholder="0x..."
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono text-white"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-slate-300 font-medium">
                      Base Mint Tx Hash / Signature (Optional)
                    </span>
                    <input
                      type="text"
                      value={txHash}
                      onChange={(e) => setTxHash(e.target.value)}
                      placeholder="0x..."
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono text-white"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <label className="block space-y-1">
                    <span className="text-slate-300 font-medium">Token ID (Optional)</span>
                    <input
                      type="text"
                      value={tokenId}
                      onChange={(e) => setTokenId(e.target.value)}
                      placeholder="#004"
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-slate-300 font-medium">OpenSea Cross-List URL</span>
                    <input
                      type="url"
                      value={openSeaUrl}
                      onChange={(e) => setOpenSeaUrl(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono text-slate-200"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={publishing}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 disabled:opacity-60 whitespace-nowrap"
                  >
                    <Store className="w-3.5 h-3.5" />
                    <span>
                      {publishing
                        ? 'Publishing to Collection…'
                        : `Publish to Marketplace (${priceEth} ETH)`}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={signingBase}
                    onClick={() => void handleSignBaseAttestation()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-medium bg-slate-950 border border-slate-700 text-slate-200 hover:border-blue-500 whitespace-nowrap"
                  >
                    <BaseLogo size={14} />
                    <span>
                      {wallet
                        ? signingBase
                          ? 'Signing…'
                          : `Sign Base Proof (${formatShortAddress(wallet.address)})`
                        : 'Connect Base (Optional)'}
                    </span>
                  </button>
                </div>
              </form>

              {/* Right 4 cols: Preview + Quick Import from Local NFT Studio */}
              <div className="lg:col-span-4 space-y-4">
                <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-3">
                  <div className="text-xs font-semibold text-white">Listing Preview</div>
                  <div className="aspect-[4/3] rounded-lg overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center">
                    {previewUrl ? (
                      <img
                        src={previewUrl}
                        alt="Marketplace listing preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <VannDiamondLogo size={42} className="text-cyan-400/70" />
                    )}
                  </div>
                  <div className="text-xs text-slate-300 font-medium truncate">{title}</div>
                  <div className="text-xs font-mono text-cyan-300">
                    {priceEth} ETH · {chain} · {durationSec}s
                  </div>
                </div>

                {localNftListings.length > 0 && (
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-2.5">
                    <div className="text-xs font-semibold text-white">
                      Import from Your NFT Studio ({localNftListings.length})
                    </div>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {localNftListings.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleImportLocalNft(item)}
                          className="w-full text-left p-2.5 rounded-lg bg-slate-950 border border-slate-800 hover:border-cyan-400/60 transition-colors"
                        >
                          <div className="text-xs font-medium text-white truncate">{item.title}</div>
                          <div className="text-[11px] font-mono text-slate-400">
                            {item.priceEth} ETH · {item.chain}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ═══════════ TAB 3: FLOOR BIDS & COLLECTION ORDERBOOK ═══════════ */}
          {tab === 'bids' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 rounded-xl bg-slate-900/80 border border-slate-800 p-5 space-y-3.5">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-cyan-400" />
                  <h3 className="text-sm font-semibold text-white">
                    Establish Collection Floor Bid
                  </h3>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Place an open collection-wide floor offer persisted in Cloud SQL to set transparent bid-side price discovery for your Base RWA+ Relics.
                </p>

                <label className="block space-y-1 text-xs">
                  <span className="text-slate-300 font-medium">Collection</span>
                  <input
                    type="text"
                    value={floorBidCollection}
                    onChange={(e) => setFloorBidCollection(e.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                </label>

                <label className="block space-y-1 text-xs">
                  <span className="text-slate-300 font-medium">Floor Bid Amount (ETH)</span>
                  <input
                    type="number"
                    step="0.005"
                    min="0.001"
                    value={floorBidEth}
                    onChange={(e) => setFloorBidEth(e.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono text-white"
                  />
                </label>

                <label className="block space-y-1 text-xs">
                  <span className="text-slate-300 font-medium">Collector Note</span>
                  <input
                    type="text"
                    value={floorBidNote}
                    onChange={(e) => setFloorBidNote(e.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                </label>

                <button
                  type="button"
                  disabled={placingBid}
                  onClick={() =>
                    void handlePlaceOffer({
                      listingId: null,
                      collection: floorBidCollection,
                      ethAmount: Number(floorBidEth),
                      note: floorBidNote,
                    })
                  }
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 disabled:opacity-60"
                >
                  {placingBid ? 'Posting Floor Bid…' : `Post ${floorBidEth} ETH Floor Bid`}
                </button>
              </div>

              <div className="lg:col-span-7 rounded-xl bg-slate-900/80 border border-slate-800 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">Live Floor Orderbook</h3>
                  <span className="text-xs font-mono text-cyan-300">
                    Best Bid: {stats ? `${stats.bestBidEth.toFixed(3)} ETH` : '—'}
                  </span>
                </div>

                {offers.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center">
                    No active floor bids yet. Post the first offer to anchor collection discovery.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-800/80">
                    {offers.map((o) => (
                      <div
                        key={o.id}
                        className="py-3 flex items-center justify-between gap-4 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-white truncate">
                            {o.bidderName}{' '}
                            {o.bidderAddress && (
                              <span className="font-mono text-[11px] text-slate-400">
                                ({o.bidderAddress})
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {o.collectionName}
                            {o.note ? ` · ${o.note}` : ''}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono font-semibold tabular-nums text-cyan-300">
                            {o.offerEth.toFixed(3)} ETH
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {o.listingId ? `Item #${o.listingId}` : 'Collection Floor'}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Inline Item Bid Sub-Modal */}
      {biddingListing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#0c1018] border border-slate-700 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">
                Place Bid · {biddingListing.title}
              </h3>
              <button
                type="button"
                onClick={() => setBiddingListing(null)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-slate-400">
              Current ask: <span className="font-mono text-white">{biddingListing.priceEth.toFixed(3)} ETH</span>
            </div>
            <label className="block space-y-1 text-xs">
              <span className="text-slate-300">Your Offer (ETH)</span>
              <input
                type="number"
                step="0.005"
                min="0.001"
                value={quickBidEth}
                onChange={(e) => setQuickBidEth(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono text-white"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-slate-300">Note (Optional)</span>
              <input
                type="text"
                value={quickBidNote}
                onChange={(e) => setQuickBidNote(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              />
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setBiddingListing(null)}
                className="flex-1 py-2 rounded-lg text-xs font-medium bg-slate-800 text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={placingBid}
                onClick={() =>
                  void handlePlaceOffer({
                    listingId: biddingListing.id,
                    collection: biddingListing.collectionName,
                    ethAmount: Number(quickBidEth),
                    note: quickBidNote,
                  })
                }
                className="flex-1 py-2 rounded-lg text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300"
              >
                {placingBid ? 'Submitting…' : `Bid ${quickBidEth} ETH`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  DbDeployedContract,
  DbMarketplaceListing,
  DbMarketplaceOffer,
  DbStudioItem,
  DbUser,
  deployedContracts,
  marketplaceListings,
  marketplaceOffers,
  researchJobs,
  studioItems,
  users,
} from './schema.ts';

export async function getOrCreateUser(input: {
  firebaseUid: string;
  email?: string | null;
  displayName?: string | null;
  photoUrl?: string | null;
}): Promise<DbUser> {
  const [user] = await db
    .insert(users)
    .values({
      firebaseUid: input.firebaseUid,
      email: input.email ?? null,
      displayName: input.displayName ?? null,
      photoUrl: input.photoUrl ?? null,
    })
    .onConflictDoUpdate({
      target: users.firebaseUid,
      set: {
        email: input.email ?? null,
        displayName: input.displayName ?? null,
        photoUrl: input.photoUrl ?? null,
        updatedAt: new Date(),
      },
    })
    .returning();

  return user;
}

export async function listStudioItemsForUser(userId: number): Promise<DbStudioItem[]> {
  return db
    .select()
    .from(studioItems)
    .where(eq(studioItems.userId, userId))
    .orderBy(desc(studioItems.createdAt))
    .limit(100);
}

export async function createStudioItem(input: {
  userId: number;
  kind: string;
  title: string;
  summary?: string | null;
  externalUrl?: string | null;
  ipfsCid?: string | null;
  payload: Record<string, unknown>;
}): Promise<DbStudioItem> {
  const [row] = await db
    .insert(studioItems)
    .values({
      userId: input.userId,
      kind: input.kind,
      title: input.title,
      summary: input.summary ?? null,
      externalUrl: input.externalUrl ?? null,
      ipfsCid: input.ipfsCid ?? null,
      payload: input.payload,
    })
    .returning();
  return row;
}

export async function deleteStudioItemForUser(
  userId: number,
  itemId: number
): Promise<boolean> {
  const deleted = await db
    .delete(studioItems)
    .where(and(eq(studioItems.id, itemId), eq(studioItems.userId, userId)))
    .returning({ id: studioItems.id });
  return deleted.length > 0;
}

export async function upsertResearchJob(input: {
  userId?: number | null;
  interactionId: string;
  prompt: string;
  status: string;
  report?: string | null;
}): Promise<void> {
  await db
    .insert(researchJobs)
    .values({
      userId: input.userId ?? null,
      interactionId: input.interactionId,
      prompt: input.prompt,
      status: input.status,
      report: input.report ?? null,
    })
    .onConflictDoUpdate({
      target: researchJobs.interactionId,
      set: {
        status: input.status,
        report: input.report ?? null,
        updatedAt: new Date(),
      },
    });
}

// ============================================================================
// IN-APP MARKETPLACE, BASE RWA+ MINTS & COLLECTION FLOOR QUERIES
// ============================================================================

const GENESIS_BASE_RWA_SEED = [
  {
    collectionName: 'VannÐiamond XJ Genesis RWA+',
    title: 'Obsidian Sovereign #003 — Base RWA+ Relic',
    description:
      'Flagship 8.42 ct D-Flawless cushion-cut Audio Relic tokenized on Base L2 with 432Hz generative sound-field and custodial vault attestation.',
    assetType: 'rwa_base_mint',
    chain: 'Base',
    priceEth: 0.45,
    royaltyPct: 5,
    creatorName: 'VannÐiamond XJ Studios',
    creatorAddress: '0x71C9...4F2A',
    contractAddress: '0x8453000000000000000000000000000000000XJ3',
    tokenId: '3',
    rwaVaultProof: 'GIA-VXJ-2026-003 · Insured Beverly Hills Vault',
    rwaCaratWeight: '8.42 ct · D-FL',
    openSeaUrl: 'https://opensea.io/studio/create',
    durationSec: 7,
    hasMotion: true,
    hasAudio: true,
    status: 'listed',
  },
  {
    collectionName: 'VannÐiamond XJ Genesis RWA+',
    title: 'Starlight Prism Trilogy (3×7s / 21s Master)',
    description:
      'Three chained 7-second audio-visual acts (Aurora -> Prism -> Sovereign) cut into a seamless 21-second collector reel with harmonic progression.',
    assetType: 'trilogy_3x7s',
    chain: 'Base',
    priceEth: 0.28,
    royaltyPct: 5,
    creatorName: 'VannÐiamond XJ Studios',
    creatorAddress: '0x71C9...4F2A',
    contractAddress: '0x8453000000000000000000000000000000000XJ2',
    tokenId: '2',
    rwaVaultProof: 'VXJ-TRILOGY-21S · Master Audio-Visual Edition',
    rwaCaratWeight: '6.18 ct · IF',
    openSeaUrl: 'https://opensea.io/studio/create',
    durationSec: 21,
    hasMotion: true,
    hasAudio: true,
    actsMetadata: [
      { act: 1, title: 'Act I · Starlight Awakening', preset: 'aurora', durationSec: 7 },
      { act: 2, title: 'Act II · Chromatic Fracture', preset: 'prism', durationSec: 7 },
      { act: 3, title: 'Act III · Sovereign Crown', preset: 'sovereign', durationSec: 7 },
    ],
    status: 'listed',
  },
  {
    collectionName: 'VannÐiamond XJ Genesis RWA+',
    title: 'Ember Vault Octahedron #001 — Base Mint',
    description:
      'Floor-entry Base L2 Audio Relic with 7s looping volcanic rim lighting and 100% creator ownership provenance.',
    assetType: 'rwa_base_mint',
    chain: 'Base',
    priceEth: 0.12,
    royaltyPct: 5,
    creatorName: 'VannÐiamond XJ Studios',
    creatorAddress: '0x71C9...4F2A',
    contractAddress: '0x8453000000000000000000000000000000000XJ1',
    tokenId: '1',
    rwaVaultProof: 'GIA-VXJ-2026-001 · Zurich Custody Verified',
    rwaCaratWeight: '4.10 ct · VVS1',
    openSeaUrl: 'https://opensea.io/studio/create',
    durationSec: 7,
    hasMotion: true,
    hasAudio: true,
    status: 'listed',
  },
];

export async function ensureGenesisMarketplaceSeed(): Promise<void> {
  const existing = await db.select({ id: marketplaceListings.id }).from(marketplaceListings).limit(1);
  if (existing.length > 0) return;
  await db.insert(marketplaceListings).values(GENESIS_BASE_RWA_SEED);
  await db.insert(marketplaceOffers).values({
    collectionName: 'VannÐiamond XJ Genesis RWA+',
    bidderName: 'Genesis Vault Collector',
    bidderAddress: '0x9A42...19E0',
    offerEth: 0.1,
    note: 'Collection-wide Base RWA+ floor bid',
    status: 'open',
  });
}

export async function listMarketplaceState(): Promise<{
  listings: DbMarketplaceListing[];
  offers: DbMarketplaceOffer[];
}> {
  await ensureGenesisMarketplaceSeed();
  const [listings, offers] = await Promise.all([
    db
      .select()
      .from(marketplaceListings)
      .orderBy(desc(marketplaceListings.createdAt))
      .limit(100),
    db
      .select()
      .from(marketplaceOffers)
      .orderBy(desc(marketplaceOffers.offerEth), desc(marketplaceOffers.createdAt))
      .limit(60),
  ]);
  return { listings, offers };
}

export async function createMarketplaceListing(input: {
  userId?: number | null;
  collectionName: string;
  title: string;
  description: string;
  assetType: string;
  chain: string;
  priceEth: number;
  royaltyPct: number;
  creatorName: string;
  creatorAddress?: string | null;
  contractAddress?: string | null;
  tokenId?: string | null;
  txHash?: string | null;
  rwaVaultProof?: string | null;
  rwaCaratWeight?: string | null;
  ipfsCid?: string | null;
  openSeaUrl?: string | null;
  previewDataUrl?: string | null;
  durationSec: number;
  hasMotion: boolean;
  hasAudio: boolean;
  actsMetadata?: Array<Record<string, unknown>> | null;
}): Promise<DbMarketplaceListing> {
  const [row] = await db
    .insert(marketplaceListings)
    .values({
      userId: input.userId ?? null,
      collectionName: input.collectionName,
      title: input.title,
      description: input.description,
      assetType: input.assetType,
      chain: input.chain,
      priceEth: input.priceEth,
      royaltyPct: input.royaltyPct,
      creatorName: input.creatorName,
      creatorAddress: input.creatorAddress ?? null,
      contractAddress: input.contractAddress ?? null,
      tokenId: input.tokenId ?? null,
      txHash: input.txHash ?? null,
      rwaVaultProof: input.rwaVaultProof ?? null,
      rwaCaratWeight: input.rwaCaratWeight ?? null,
      ipfsCid: input.ipfsCid ?? null,
      openSeaUrl: input.openSeaUrl ?? null,
      previewDataUrl: input.previewDataUrl ?? null,
      durationSec: input.durationSec,
      hasMotion: input.hasMotion,
      hasAudio: input.hasAudio,
      actsMetadata: input.actsMetadata ?? null,
      status: 'listed',
    })
    .returning();
  return row;
}

export async function updateMarketplaceListingPriceOrStatus(input: {
  id: number;
  priceEth?: number;
  status?: string;
}): Promise<DbMarketplaceListing | null> {
  const patch: Record<string, unknown> = {};
  if (typeof input.priceEth === 'number' && Number.isFinite(input.priceEth) && input.priceEth > 0) {
    patch.priceEth = input.priceEth;
  }
  if (input.status && ['listed', 'sold', 'vaulted'].includes(input.status)) {
    patch.status = input.status;
  }
  if (Object.keys(patch).length === 0) return null;

  const [row] = await db
    .update(marketplaceListings)
    .set(patch)
    .where(eq(marketplaceListings.id, input.id))
    .returning();
  return row ?? null;
}

export async function createMarketplaceOffer(input: {
  listingId?: number | null;
  collectionName: string;
  bidderName: string;
  bidderAddress?: string | null;
  offerEth: number;
  note?: string | null;
}): Promise<DbMarketplaceOffer> {
  const [row] = await db
    .insert(marketplaceOffers)
    .values({
      listingId: input.listingId ?? null,
      collectionName: input.collectionName,
      bidderName: input.bidderName,
      bidderAddress: input.bidderAddress ?? null,
      offerEth: input.offerEth,
      note: input.note ?? null,
      status: 'open',
    })
    .returning();
  return row;
}

// ============================================================================
// BASE SMART CONTRACT DEPLOYMENTS & PRODUCTION SEAL QUERIES
// ============================================================================

export async function listDeployedContracts(): Promise<DbDeployedContract[]> {
  return db
    .select()
    .from(deployedContracts)
    .orderBy(desc(deployedContracts.createdAt))
    .limit(20);
}

export async function getActiveDeployedContract(): Promise<DbDeployedContract | null> {
  const rows = await db
    .select()
    .from(deployedContracts)
    .orderBy(desc(deployedContracts.productionSealed), desc(deployedContracts.createdAt))
    .limit(1);
  return rows[0] ?? null;
}

export async function isProductionSealedInDb(): Promise<boolean> {
  const rows = await db
    .select({ id: deployedContracts.id })
    .from(deployedContracts)
    .where(eq(deployedContracts.productionSealed, true))
    .limit(1);
  return rows.length > 0;
}

export async function createDeployedContract(input: {
  userId?: number | null;
  contractName: string;
  symbol: string;
  network: string;
  chainId: number;
  contractAddress: string;
  txHash?: string | null;
  deployerAddress?: string | null;
  compilerVersion: string;
  optimizationRuns: number;
  constructorArgsHex?: string | null;
  basescanUrl: string;
  openSeaUrl?: string | null;
  abiJson?: Array<Record<string, unknown>> | null;
}): Promise<DbDeployedContract> {
  const [row] = await db
    .insert(deployedContracts)
    .values({
      userId: input.userId ?? null,
      contractName: input.contractName,
      symbol: input.symbol,
      network: input.network,
      chainId: input.chainId,
      contractAddress: input.contractAddress,
      txHash: input.txHash ?? null,
      deployerAddress: input.deployerAddress ?? null,
      compilerVersion: input.compilerVersion,
      optimizationRuns: input.optimizationRuns,
      constructorArgsHex: input.constructorArgsHex ?? null,
      verified: false,
      basescanUrl: input.basescanUrl,
      openSeaUrl: input.openSeaUrl ?? null,
      abiJson: input.abiJson ?? null,
      productionSealed: false,
    })
    .returning();
  return row;
}

export async function updateDeployedContractVerification(input: {
  contractAddress: string;
  verified: boolean;
  basescanGuid?: string | null;
}): Promise<DbDeployedContract | null> {
  const [row] = await db
    .update(deployedContracts)
    .set({
      verified: input.verified,
      ...(input.basescanGuid !== undefined ? { basescanGuid: input.basescanGuid } : {}),
      updatedAt: new Date(),
    })
    .where(eq(deployedContracts.contractAddress, input.contractAddress))
    .returning();
  return row ?? null;
}

export async function setContractProductionSealed(input: {
  contractAddress: string;
  sealed: boolean;
}): Promise<DbDeployedContract | null> {
  const [row] = await db
    .update(deployedContracts)
    .set({
      productionSealed: input.sealed,
      updatedAt: new Date(),
    })
    .where(eq(deployedContracts.contractAddress, input.contractAddress))
    .returning();
  return row ?? null;
}


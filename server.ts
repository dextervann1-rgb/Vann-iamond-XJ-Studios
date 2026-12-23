import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import multer from 'multer';
import { WebSocketServer, type WebSocket } from 'ws';
import { Modality } from '@google/genai';
import {
  ai,
  audioAi,
  decisionsAi,
  genieAi,
  imageBetaAi,
  isGeminiConfigured,
  liveAi,
  mediaBetaAi,
} from './src/server/geminiClients.ts';
import {
  optionalAuth,
  requireAuth,
  type AuthenticatedRequest,
} from './src/middleware/auth.ts';
import {
  createDeployedContract,
  createMarketplaceListing,
  createMarketplaceOffer,
  createStudioItem,
  deleteStudioItemForUser,
  getActiveDeployedContract,
  isProductionSealedInDb,
  listDeployedContracts,
  listMarketplaceState,
  listStudioItemsForUser,
  setContractProductionSealed,
  updateDeployedContractVerification,
  updateMarketplaceListingPriceOrStatus,
  upsertResearchJob,
} from './src/db/queries.ts';
import {
  auditSoliditySource,
  checkBaseScanVerificationStatus,
  compileSoliditySource,
  submitBaseScanVerification,
} from './src/server/solidityService.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3000);
const isProd = process.env.NODE_ENV === 'production';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB cap
});

function getSanitizedPinataGateway(): string {
  const raw = (process.env.PINATA_GATEWAY ?? 'gateway.pinata.cloud').trim();
  const stripped = raw.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  return /^[a-zA-Z0-9.-]+$/.test(stripped) ? stripped : 'gateway.pinata.cloud';
}

function getSafeErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const anyErr = err as { status?: number; message?: string };
    const msg = typeof anyErr.message === 'string' ? anyErr.message : fallback;
    if (anyErr.status === 403 || msg.includes('PERMISSION_DENIED') || msg.includes('billing')) {
      return 'This model or feature requires a paid API key in AI Studio Settings > Secrets. Free-tier studio tools remain ready to use.';
    }
    if (anyErr.status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
      return 'Rate limit or quota reached. Please wait a moment and try again.';
    }
    return msg.slice(0, 400);
  }
  return fallback;
}

function getErrorStatus(err: unknown): number {
  if (err && typeof err === 'object') {
    const s = (err as { status?: unknown }).status;
    if (typeof s === 'number' && s >= 400 && s <= 599) return s;
  }
  return 500;
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function assertAllowedGoogleMediaUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error('Disallowed media protocol');
  }
  if (parsed.hostname !== 'generativelanguage.googleapis.com') {
    throw new Error('Disallowed media host');
  }
  return parsed;
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '15mb' }));

// ============================================================================
// INTEGRATION STATUS & CLOUD SQL VAULT ROUTES
// ============================================================================

app.get('/api/integrations/status', async (_req: Request, res: Response) => {
  let sealed = false;
  try {
    sealed = await isProductionSealedInDb();
  } catch {
    sealed = false;
  }
  if (sealed) {
    res.json({
      productionSealed: true,
      geminiConfigured: isGeminiConfigured(),
      pinataGateway: getSanitizedPinataGateway(),
    });
    return;
  }
  res.json({
    productionSealed: false,
    geminiConfigured: isGeminiConfigured(),
    elevenLabsConfigured: Boolean(process.env.ELEVENLABS_API_KEY?.trim()),
    pinataConfigured: Boolean(process.env.PINATA_JWT?.trim()),
    pinataGateway: getSanitizedPinataGateway(),
    cloudSqlConfigured: Boolean(process.env.SQL_HOST && process.env.SQL_DB_NAME),
    basescanConfigured: Boolean(process.env.BASESCAN_API_KEY?.trim()),
  });
});

app.get('/api/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({ user: req.dbUser });
});

app.get('/api/vault-items', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const items = await listStudioItemsForUser(req.dbUser!.id);
    res.json({ items });
  } catch (err) {
    console.error('GET /api/vault-items failed:', err instanceof Error ? err.message : err);
    res.status(500).json({ error: 'Unable to load Cloud Vault items right now.' });
  }
});

app.post('/api/vault-items', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { kind, title, summary, externalUrl, ipfsCid, payload } = req.body ?? {};
    const allowedKinds = new Set([
      'nft_listing',
      'look',
      'ipfs_pin',
      'ai_artifact',
      'voice_clip',
      'trilogy_3x7s',
    ]);
    if (typeof kind !== 'string' || !allowedKinds.has(kind)) {
      res.status(400).json({ error: 'Invalid vault item kind.' });
      return;
    }
    if (typeof title !== 'string' || title.trim().length === 0 || title.length > 200) {
      res.status(400).json({ error: 'Item title is required (max 200 chars).' });
      return;
    }
    const item = await createStudioItem({
      userId: req.dbUser!.id,
      kind,
      title: title.trim(),
      summary: typeof summary === 'string' ? summary.slice(0, 600) : null,
      externalUrl: typeof externalUrl === 'string' && externalUrl.startsWith('http') ? externalUrl.slice(0, 1000) : null,
      ipfsCid: typeof ipfsCid === 'string' ? ipfsCid.slice(0, 160) : null,
      payload: payload && typeof payload === 'object' ? payload : {},
    });
    res.status(201).json({ item });
  } catch (err) {
    console.error('POST /api/vault-items failed:', err instanceof Error ? err.message : err);
    res.status(500).json({ error: 'Unable to save item to Cloud Vault.' });
  }
});

app.delete('/api/vault-items/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid item ID.' });
      return;
    }
    const deleted = await deleteStudioItemForUser(req.dbUser!.id, id);
    if (!deleted) {
      res.status(404).json({ error: 'Vault item not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/vault-items failed:', err instanceof Error ? err.message : err);
    res.status(500).json({ error: 'Unable to delete vault item.' });
  }
});

// ============================================================================
// IN-APP MARKETPLACE, BASE RWA+ MINTS & COLLECTION FLOOR ROUTES
// ============================================================================

app.get('/api/marketplace', async (_req: Request, res: Response) => {
  try {
    const { listings, offers } = await listMarketplaceState();
    const activeListed = listings.filter((l) => l.status === 'listed');
    const floorEth =
      activeListed.length > 0
        ? Math.min(...activeListed.map((l) => Number(l.priceEth)))
        : 0;
    const openOffers = offers.filter((o) => o.status === 'open');
    const bestBidEth =
      openOffers.length > 0
        ? Math.max(...openOffers.map((o) => Number(o.offerEth)))
        : 0;
    const totalListedVolumeEth = activeListed.reduce(
      (sum, l) => sum + Number(l.priceEth || 0),
      0
    );
    const rwaBaseCount = listings.filter(
      (l) => l.assetType === 'rwa_base_mint' || l.chain === 'Base'
    ).length;
    const trilogyCount = listings.filter((l) => l.assetType === 'trilogy_3x7s').length;

    const collectionsMap: Record<
      string,
      { name: string; count: number; floorEth: number; totalEth: number }
    > = {};
    for (const item of listings) {
      const key = item.collectionName;
      if (!collectionsMap[key]) {
        collectionsMap[key] = {
          name: key,
          count: 0,
          floorEth: item.status === 'listed' ? Number(item.priceEth) : Infinity,
          totalEth: 0,
        };
      }
      collectionsMap[key].count += 1;
      if (item.status === 'listed') {
        collectionsMap[key].floorEth = Math.min(
          collectionsMap[key].floorEth,
          Number(item.priceEth)
        );
        collectionsMap[key].totalEth += Number(item.priceEth);
      }
    }

    const collections = Object.values(collectionsMap).map((c) => ({
      name: c.name,
      count: c.count,
      floorEth: Number.isFinite(c.floorEth) ? Number(c.floorEth.toFixed(4)) : 0,
      totalEth: Number(c.totalEth.toFixed(4)),
    }));

    res.json({
      listings,
      offers,
      stats: {
        floorEth: Number(floorEth.toFixed(4)),
        bestBidEth: Number(bestBidEth.toFixed(4)),
        totalListedVolumeEth: Number(totalListedVolumeEth.toFixed(4)),
        listedCount: activeListed.length,
        totalCount: listings.length,
        rwaBaseCount,
        trilogyCount,
        collections,
      },
    });
  } catch (err) {
    console.error('GET /api/marketplace failed:', err instanceof Error ? err.message : err);
    res.status(500).json({ error: 'Unable to load marketplace right now.' });
  }
});

app.post('/api/marketplace/listings', optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const body = req.body ?? {};
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const collectionName =
      typeof body.collectionName === 'string' && body.collectionName.trim()
        ? body.collectionName.trim().slice(0, 120)
        : 'VannÐiamond XJ Genesis RWA+';
    const description =
      typeof body.description === 'string' && body.description.trim()
        ? body.description.trim().slice(0, 1200)
        : '100% Creator-Owned Relic hosted on VannÐiamond XJ Marketplace.';
    const assetType =
      typeof body.assetType === 'string' &&
      ['nft_single', 'trilogy_3x7s', 'rwa_base_mint'].includes(body.assetType)
        ? body.assetType
        : 'nft_single';
    const chain =
      typeof body.chain === 'string' && ['Base', 'Ethereum', 'Polygon'].includes(body.chain)
        ? body.chain
        : 'Base';
    const priceEth = Number(body.priceEth);

    if (!title || title.length > 160) {
      res.status(400).json({ error: 'Listing title is required (max 160 chars).' });
      return;
    }
    if (!Number.isFinite(priceEth) || priceEth <= 0 || priceEth > 10000) {
      res.status(400).json({ error: 'Please enter a valid ETH floor price greater than 0.' });
      return;
    }

    const royaltyRaw = Number(body.royaltyPct ?? 5);
    const royaltyPct = Number.isFinite(royaltyRaw) ? Math.max(0, Math.min(15, royaltyRaw)) : 5;
    const durationRaw = Number(body.durationSec ?? (assetType === 'trilogy_3x7s' ? 21 : 7));
    const durationSec = Number.isFinite(durationRaw) ? Math.max(1, Math.min(21, Math.round(durationRaw))) : 7;

    const previewDataUrl =
      typeof body.previewDataUrl === 'string' &&
      body.previewDataUrl.startsWith('data:image/') &&
      body.previewDataUrl.length < 2_500_000
        ? body.previewDataUrl
        : null;

    const listing = await createMarketplaceListing({
      userId: req.dbUser?.id ?? null,
      collectionName,
      title,
      description,
      assetType,
      chain,
      priceEth,
      royaltyPct,
      creatorName:
        typeof body.creatorName === 'string' && body.creatorName.trim()
          ? body.creatorName.trim().slice(0, 80)
          : req.dbUser?.displayName || 'VannÐiamond Creator',
      creatorAddress:
        typeof body.creatorAddress === 'string' ? body.creatorAddress.trim().slice(0, 80) : null,
      contractAddress:
        typeof body.contractAddress === 'string' ? body.contractAddress.trim().slice(0, 80) : null,
      tokenId: typeof body.tokenId === 'string' ? body.tokenId.trim().slice(0, 48) : null,
      txHash: typeof body.txHash === 'string' ? body.txHash.trim().slice(0, 100) : null,
      rwaVaultProof:
        typeof body.rwaVaultProof === 'string' ? body.rwaVaultProof.trim().slice(0, 180) : null,
      rwaCaratWeight:
        typeof body.rwaCaratWeight === 'string' ? body.rwaCaratWeight.trim().slice(0, 60) : null,
      ipfsCid: typeof body.ipfsCid === 'string' ? body.ipfsCid.trim().slice(0, 160) : null,
      openSeaUrl:
        typeof body.openSeaUrl === 'string' && body.openSeaUrl.startsWith('http')
          ? body.openSeaUrl.trim().slice(0, 500)
          : 'https://opensea.io/studio/create',
      previewDataUrl,
      durationSec,
      hasMotion: body.hasMotion !== false,
      hasAudio: body.hasAudio !== false,
      actsMetadata: Array.isArray(body.actsMetadata) ? body.actsMetadata.slice(0, 3) : null,
    });

    res.status(201).json({ listing });
  } catch (err) {
    console.error('POST /api/marketplace/listings failed:', err instanceof Error ? err.message : err);
    res.status(500).json({ error: 'Unable to publish listing to marketplace.' });
  }
});

app.patch('/api/marketplace/listings/:id', optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid listing ID.' });
      return;
    }
    const { priceEth, status } = req.body ?? {};
    const updated = await updateMarketplaceListingPriceOrStatus({
      id,
      priceEth: typeof priceEth === 'number' ? priceEth : undefined,
      status: typeof status === 'string' ? status : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'Listing not found or no valid update provided.' });
      return;
    }
    res.json({ listing: updated });
  } catch (err) {
    console.error('PATCH /api/marketplace/listings failed:', err instanceof Error ? err.message : err);
    res.status(500).json({ error: 'Unable to update listing.' });
  }
});

app.post('/api/marketplace/offers', optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const body = req.body ?? {};
    const offerEth = Number(body.offerEth);
    if (!Number.isFinite(offerEth) || offerEth <= 0 || offerEth > 10000) {
      res.status(400).json({ error: 'Offer must be a valid ETH amount greater than 0.' });
      return;
    }
    const listingId =
      typeof body.listingId === 'number' && Number.isInteger(body.listingId) && body.listingId > 0
        ? body.listingId
        : null;
    const collectionName =
      typeof body.collectionName === 'string' && body.collectionName.trim()
        ? body.collectionName.trim().slice(0, 120)
        : 'VannÐiamond XJ Genesis RWA+';

    const offer = await createMarketplaceOffer({
      listingId,
      collectionName,
      bidderName:
        typeof body.bidderName === 'string' && body.bidderName.trim()
          ? body.bidderName.trim().slice(0, 80)
          : req.dbUser?.displayName || 'Collector',
      bidderAddress:
        typeof body.bidderAddress === 'string' ? body.bidderAddress.trim().slice(0, 80) : null,
      offerEth,
      note: typeof body.note === 'string' ? body.note.trim().slice(0, 240) : null,
    });

    res.status(201).json({ offer });
  } catch (err) {
    console.error('POST /api/marketplace/offers failed:', err instanceof Error ? err.message : err);
    res.status(500).json({ error: 'Unable to place floor bid right now.' });
  }
});

// ============================================================================
// BASE SMART CONTRACT STUDIO (DEV AUDIT / COMPILE / BASESCAN VERIFY / SEAL)
// ============================================================================

const EVM_ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const TX_HASH_RE = /^0x[a-fA-F0-9]{64}$/;

function sanitizePublicContract(row: Awaited<ReturnType<typeof getActiveDeployedContract>>) {
  if (!row) return null;
  return {
    id: row.id,
    contractName: row.contractName,
    symbol: row.symbol,
    network: row.network,
    chainId: row.chainId,
    contractAddress: row.contractAddress,
    txHash: row.txHash,
    verified: row.verified,
    basescanUrl: row.basescanUrl,
    openSeaUrl: row.openSeaUrl,
    productionSealed: row.productionSealed,
    createdAt: row.createdAt,
  };
}

app.get('/api/contracts/state', async (_req: Request, res: Response) => {
  try {
    const [activeContract, deployments] = await Promise.all([
      getActiveDeployedContract(),
      listDeployedContracts(),
    ]);
    const productionSealed = deployments.some((d) => d.productionSealed);

    if (productionSealed) {
      // Production sealed: strip all dev flags, constructor internals, GUIDs, and ABIs from public response
      res.json({
        productionSealed: true,
        activeContract: sanitizePublicContract(activeContract),
        deployments: deployments.filter((d) => d.productionSealed).map(sanitizePublicContract),
      });
      return;
    }

    res.json({
      productionSealed: false,
      basescanConfigured: Boolean(process.env.BASESCAN_API_KEY?.trim()),
      activeContract,
      deployments,
    });
  } catch (err) {
    console.error('GET /api/contracts/state failed:', err instanceof Error ? err.message : err);
    res.status(500).json({ error: 'Unable to load Base contract state.' });
  }
});

app.post('/api/contracts/audit', async (req: Request, res: Response) => {
  try {
    if (await isProductionSealedInDb()) {
      res.status(403).json({ error: 'Production mode is sealed. Dev contract auditing is disabled.' });
      return;
    }
    const { source } = req.body ?? {};
    if (typeof source !== 'string' || source.trim().length === 0) {
      res.status(400).json({ error: 'Solidity source code is required.' });
      return;
    }
    const report = auditSoliditySource(source);
    res.json({ report });
  } catch (err) {
    console.error('POST /api/contracts/audit failed:', err instanceof Error ? err.message : err);
    res.status(500).json({ error: 'Unable to audit Solidity contract.' });
  }
});

app.post('/api/contracts/compile', async (req: Request, res: Response) => {
  try {
    if (await isProductionSealedInDb()) {
      res.status(403).json({ error: 'Production mode is sealed. Dev contract compilation is disabled.' });
      return;
    }
    const { source, contractName, optimizationRuns } = req.body ?? {};
    if (typeof source !== 'string' || source.trim().length === 0) {
      res.status(400).json({ error: 'Solidity source code is required.' });
      return;
    }
    const result = compileSoliditySource(
      source,
      typeof contractName === 'string' ? contractName.trim() : undefined,
      typeof optimizationRuns === 'number' ? optimizationRuns : 200
    );
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json(result);
  } catch (err) {
    console.error('POST /api/contracts/compile failed:', err instanceof Error ? err.message : err);
    res.status(500).json({ error: 'Solidity compilation failed.' });
  }
});

app.post('/api/contracts/deployments', optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (await isProductionSealedInDb()) {
      res.status(403).json({ error: 'Production mode is sealed.' });
      return;
    }
    const body = req.body ?? {};
    const contractAddress = typeof body.contractAddress === 'string' ? body.contractAddress.trim() : '';
    if (!EVM_ADDRESS_RE.test(contractAddress)) {
      res.status(400).json({ error: 'Valid 0x EVM contract address is required.' });
      return;
    }
    const chainId = Number(body.chainId) === 84532 ? 84532 : 8453;
    const network = chainId === 84532 ? 'base_sepolia' : 'base_mainnet';
    const txHash =
      typeof body.txHash === 'string' && TX_HASH_RE.test(body.txHash.trim())
        ? body.txHash.trim()
        : null;
    const deployerAddress =
      typeof body.deployerAddress === 'string' && EVM_ADDRESS_RE.test(body.deployerAddress.trim())
        ? body.deployerAddress.trim()
        : null;

    const explorerBase = chainId === 84532 ? 'https://sepolia.basescan.org' : 'https://basescan.org';
    const basescanUrl = `${explorerBase}/address/${contractAddress}#code`;
    const openSeaUrl =
      chainId === 84532
        ? `https://testnets.opensea.io/assets/base-sepolia/${contractAddress}`
        : `https://opensea.io/assets/base/${contractAddress}`;

    const deployment = await createDeployedContract({
      userId: req.dbUser?.id ?? null,
      contractName:
        typeof body.contractName === 'string' && body.contractName.trim()
          ? body.contractName.trim().slice(0, 120)
          : 'VannDiamondBaseRelics',
      symbol:
        typeof body.symbol === 'string' && body.symbol.trim()
          ? body.symbol.trim().slice(0, 24)
          : 'VXJR',
      network,
      chainId,
      contractAddress,
      txHash,
      deployerAddress,
      compilerVersion:
        typeof body.compilerVersion === 'string' && body.compilerVersion.trim()
          ? body.compilerVersion.trim().slice(0, 80)
          : 'v0.8.28+commit.7893614a',
      optimizationRuns: Math.max(1, Math.min(100_000, Number(body.optimizationRuns) || 200)),
      constructorArgsHex:
        typeof body.constructorArgsHex === 'string'
          ? body.constructorArgsHex.replace(/^0x/i, '').slice(0, 4000)
          : null,
      basescanUrl,
      openSeaUrl,
      abiJson: Array.isArray(body.abi) ? body.abi.slice(0, 200) : null,
    });

    res.status(201).json({ deployment });
  } catch (err) {
    console.error('POST /api/contracts/deployments failed:', err instanceof Error ? err.message : err);
    res.status(500).json({ error: 'Unable to save Base contract deployment.' });
  }
});

app.post('/api/contracts/verify-basescan', async (req: Request, res: Response) => {
  try {
    if (await isProductionSealedInDb()) {
      res.status(403).json({ error: 'Production mode is sealed.' });
      return;
    }
    const body = req.body ?? {};
    const contractAddress = typeof body.contractAddress === 'string' ? body.contractAddress.trim() : '';
    if (!EVM_ADDRESS_RE.test(contractAddress)) {
      res.status(400).json({ error: 'Valid 0x contract address is required.' });
      return;
    }
    const sourceCode = typeof body.sourceCode === 'string' ? body.sourceCode : '';
    if (!sourceCode.trim()) {
      res.status(400).json({ error: 'Solidity source code is required for BaseScan verification.' });
      return;
    }
    const chainId: 8453 | 84532 = Number(body.chainId) === 84532 ? 84532 : 8453;
    const contractName =
      typeof body.contractName === 'string' && body.contractName.trim()
        ? body.contractName.trim().slice(0, 120)
        : 'VannDiamondBaseRelics';
    const compilerVersion =
      typeof body.compilerVersion === 'string' && body.compilerVersion.trim()
        ? body.compilerVersion.trim().slice(0, 80)
        : 'v0.8.28+commit.7893614a';
    const optimizationRuns = Math.max(1, Math.min(100_000, Number(body.optimizationRuns) || 200));
    const constructorArgsHex =
      typeof body.constructorArgsHex === 'string' ? body.constructorArgsHex.trim() : '';

    const result = await submitBaseScanVerification({
      chainId,
      contractAddress,
      contractName,
      sourceCode,
      compilerVersion,
      optimizationRuns,
      constructorArgsHex,
    });

    if (!result.ok) {
      res.status(400).json(result);
      return;
    }

    await updateDeployedContractVerification({
      contractAddress,
      verified: false,
      basescanGuid: result.guid,
    });

    res.json(result);
  } catch (err) {
    console.error('POST /api/contracts/verify-basescan failed:', err instanceof Error ? err.message : err);
    res.status(502).json({ error: 'BaseScan verification request failed.' });
  }
});

app.get('/api/contracts/verify-status', async (req: Request, res: Response) => {
  try {
    const guid = typeof req.query.guid === 'string' ? req.query.guid.trim() : '';
    const contractAddress =
      typeof req.query.contractAddress === 'string' ? req.query.contractAddress.trim() : '';
    const chainId: 8453 | 84532 = Number(req.query.chainId) === 84532 ? 84532 : 8453;
    if (!guid) {
      res.status(400).json({ error: 'Verification GUID is required.' });
      return;
    }
    const result = await checkBaseScanVerificationStatus(chainId, guid);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    if (result.verified && EVM_ADDRESS_RE.test(contractAddress)) {
      await updateDeployedContractVerification({
        contractAddress,
        verified: true,
      });
    }
    res.json(result);
  } catch (err) {
    console.error('GET /api/contracts/verify-status failed:', err instanceof Error ? err.message : err);
    res.status(502).json({ error: 'Unable to check BaseScan verification status.' });
  }
});

app.post('/api/contracts/mark-verified', optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (await isProductionSealedInDb()) {
      res.status(403).json({ error: 'Production mode is sealed.' });
      return;
    }
    const contractAddress =
      typeof req.body?.contractAddress === 'string' ? req.body.contractAddress.trim() : '';
    if (!EVM_ADDRESS_RE.test(contractAddress)) {
      res.status(400).json({ error: 'Valid 0x contract address is required.' });
      return;
    }
    const updated = await updateDeployedContractVerification({
      contractAddress,
      verified: true,
    });
    if (!updated) {
      res.status(404).json({ error: 'Deployment record not found.' });
      return;
    }
    res.json({ deployment: updated });
  } catch (err) {
    console.error('POST /api/contracts/mark-verified failed:', err instanceof Error ? err.message : err);
    res.status(500).json({ error: 'Unable to update verification flag.' });
  }
});

app.post('/api/contracts/seal', optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const contractAddress =
      typeof req.body?.contractAddress === 'string' ? req.body.contractAddress.trim() : '';
    if (!EVM_ADDRESS_RE.test(contractAddress)) {
      res.status(400).json({ error: 'Deploy and register a valid 0x contract address before sealing production.' });
      return;
    }
    const updated = await setContractProductionSealed({
      contractAddress,
      sealed: true,
    });
    if (!updated) {
      res.status(404).json({ error: 'Deployed contract record not found.' });
      return;
    }
    res.json({
      productionSealed: true,
      activeContract: sanitizePublicContract(updated),
    });
  } catch (err) {
    console.error('POST /api/contracts/seal failed:', err instanceof Error ? err.message : err);
    res.status(500).json({ error: 'Unable to seal production mode.' });
  }
});

// ============================================================================
// ELEVENLABS SERVER-SIDE PROXY ROUTES (TTS & SOUND EFFECTS)
// ============================================================================

app.get('/api/elevenlabs/voices', async (_req: Request, res: Response) => {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) {
    res.status(503).json({
      configured: false,
      error: 'ELEVENLABS_API_KEY is not configured yet. Add ELEVENLABS_API_KEY in AI Studio Settings > Secrets to connect ElevenLabs.',
    });
    return;
  }

  try {
    const upstream = await fetch('https://api.elevenlabs.io/v1/voices', {
      headers: { 'xi-api-key': apiKey, Accept: 'application/json' },
    });
    if (!upstream.ok) {
      const detail = await upstream.text();
      res.status(upstream.status).json({
        configured: true,
        error: `ElevenLabs returned ${upstream.status}: ${detail.slice(0, 200)}`,
      });
      return;
    }
    const data = (await upstream.json()) as {
      voices?: Array<{
        voice_id: string;
        name: string;
        category?: string;
        labels?: Record<string, string>;
        preview_url?: string;
      }>;
    };
    const voices = (data.voices ?? []).slice(0, 40).map((v) => ({
      voiceId: v.voice_id,
      name: v.name,
      category: v.category ?? 'premade',
      accent: v.labels?.accent ?? '',
      description: v.labels?.description ?? '',
      previewUrl: v.preview_url ?? '',
    }));
    res.json({ configured: true, voices });
  } catch (err) {
    res.status(502).json({
      configured: true,
      error: err instanceof Error ? err.message : 'Unable to reach ElevenLabs API.',
    });
  }
});

app.post('/api/elevenlabs/tts', async (req: Request, res: Response) => {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) {
    res.status(503).json({
      error: 'ELEVENLABS_API_KEY is not set. Add ELEVENLABS_API_KEY in AI Studio Settings > Secrets.',
    });
    return;
  }

  const { text, voiceId, modelId, stability, similarityBoost } = req.body ?? {};
  if (typeof text !== 'string' || text.trim().length === 0 || text.length > 2500) {
    res.status(400).json({ error: 'Please provide text between 1 and 2,500 characters.' });
    return;
  }
  const safeVoiceId =
    typeof voiceId === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(voiceId.trim())
      ? voiceId.trim()
      : 'EXAVITQu4vr4xnSDxMaL'; // Sarah default premade voice

  const safeModelId =
    typeof modelId === 'string' &&
    ['eleven_multilingual_v2', 'eleven_turbo_v2_5', 'eleven_flash_v2_5'].includes(modelId)
      ? modelId
      : 'eleven_multilingual_v2';

  try {
    const upstream = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(safeVoiceId)}?output_format=mp3_44100_128`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text: text.trim(),
          model_id: safeModelId,
          voice_settings: {
            stability: typeof stability === 'number' ? Math.max(0, Math.min(1, stability)) : 0.5,
            similarity_boost:
              typeof similarityBoost === 'number' ? Math.max(0, Math.min(1, similarityBoost)) : 0.75,
          },
        }),
      }
    );

    if (!upstream.ok) {
      const detail = await upstream.text();
      res.status(upstream.status).json({
        error: `ElevenLabs TTS failed (${upstream.status}): ${detail.slice(0, 220)}`,
      });
      return;
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Disposition', 'inline; filename="vanndiamond-elevenlabs-voice.mp3"');
    res.send(buf);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'ElevenLabs synthesis request failed.',
    });
  }
});

app.post('/api/elevenlabs/sfx', async (req: Request, res: Response) => {
  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) {
    res.status(503).json({
      error: 'ELEVENLABS_API_KEY is not set. Add ELEVENLABS_API_KEY in AI Studio Settings > Secrets.',
    });
    return;
  }

  const { prompt, durationSeconds } = req.body ?? {};
  if (typeof prompt !== 'string' || prompt.trim().length === 0 || prompt.length > 500) {
    res.status(400).json({ error: 'Sound effect prompt is required (max 500 chars).' });
    return;
  }
  const dur =
    typeof durationSeconds === 'number'
      ? Math.max(0.5, Math.min(7, durationSeconds))
      : 5;

  try {
    const upstream = await fetch('https://api.elevenlabs.io/v1/sound-generation', {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text: prompt.trim(),
        duration_seconds: dur,
        prompt_influence: 0.35,
      }),
    });

    if (!upstream.ok) {
      const detail = await upstream.text();
      res.status(upstream.status).json({
        error: `ElevenLabs Sound FX failed (${upstream.status}): ${detail.slice(0, 220)}`,
      });
      return;
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Disposition', 'inline; filename="vanndiamond-elevenlabs-sfx.mp3"');
    res.send(buf);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'ElevenLabs SFX request failed.',
    });
  }
});

// ============================================================================
// PINATA CLOUD (IPFS) SERVER-SIDE PROXY ROUTES
// ============================================================================

app.get('/api/pinata/pins', async (_req: Request, res: Response) => {
  const jwt = process.env.PINATA_JWT?.trim();
  if (!jwt) {
    res.status(503).json({
      configured: false,
      error: 'PINATA_JWT is not configured yet. Add PINATA_JWT in AI Studio Settings > Secrets to connect Pinata Cloud IPFS.',
    });
    return;
  }

  try {
    const upstream = await fetch('https://api.pinata.cloud/data/pinList?status=pinned&pageLimit=20', {
      headers: { Authorization: `Bearer ${jwt}` },
    });
    if (!upstream.ok) {
      const detail = await upstream.text();
      res.status(upstream.status).json({
        configured: true,
        error: `Pinata returned ${upstream.status}: ${detail.slice(0, 200)}`,
      });
      return;
    }
    const data = (await upstream.json()) as {
      rows?: Array<{
        ipfs_pin_hash: string;
        size: number;
        date_pinned: string;
        metadata?: { name?: string };
      }>;
    };
    const gateway = getSanitizedPinataGateway();
    const pins = (data.rows ?? []).map((row) => ({
      cid: row.ipfs_pin_hash,
      name: row.metadata?.name ?? row.ipfs_pin_hash,
      size: row.size,
      datePinned: row.date_pinned,
      ipfsUri: `ipfs://${row.ipfs_pin_hash}`,
      gatewayUrl: `https://${gateway}/ipfs/${row.ipfs_pin_hash}`,
    }));
    res.json({ configured: true, gateway, pins });
  } catch (err) {
    res.status(502).json({
      configured: true,
      error: err instanceof Error ? err.message : 'Unable to reach Pinata Cloud.',
    });
  }
});

app.post('/api/pinata/pin-file', upload.single('file'), async (req: Request, res: Response) => {
  const jwt = process.env.PINATA_JWT?.trim();
  if (!jwt) {
    res.status(503).json({
      error: 'PINATA_JWT is not set. Add PINATA_JWT in AI Studio Settings > Secrets to pin files to IPFS.',
    });
    return;
  }

  const file = req.file;
  if (!file) {
    res.status(400).json({ error: 'Please attach a file to pin to Pinata IPFS.' });
    return;
  }

  try {
    const formData = new FormData();
    const blob = new Blob([new Uint8Array(file.buffer)], {
      type: file.mimetype || 'application/octet-stream',
    });
    const safeName = (typeof req.body?.name === 'string' && req.body.name.trim())
      ? req.body.name.trim().slice(0, 120)
      : file.originalname;

    formData.append('file', blob, file.originalname);
    formData.append(
      'pinataMetadata',
      JSON.stringify({
        name: safeName,
        keyvalues: { studio: 'VannDiamond-XJ-Studios' },
      })
    );

    const upstream = await fetch('https://api.pinata.cloud/pinning/pinFileToIPFS', {
      method: 'POST',
      headers: { Authorization: `Bearer ${jwt}` },
      body: formData,
    });

    if (!upstream.ok) {
      const detail = await upstream.text();
      res.status(upstream.status).json({
        error: `Pinata file pin failed (${upstream.status}): ${detail.slice(0, 220)}`,
      });
      return;
    }

    const data = (await upstream.json()) as {
      IpfsHash: string;
      PinSize: number;
      Timestamp: string;
    };
    const gateway = getSanitizedPinataGateway();
    res.json({
      cid: data.IpfsHash,
      size: data.PinSize,
      timestamp: data.Timestamp,
      ipfsUri: `ipfs://${data.IpfsHash}`,
      gatewayUrl: `https://${gateway}/ipfs/${data.IpfsHash}`,
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Pinata file upload failed.',
    });
  }
});

app.post('/api/pinata/pin-json', async (req: Request, res: Response) => {
  const jwt = process.env.PINATA_JWT?.trim();
  if (!jwt) {
    res.status(503).json({
      error: 'PINATA_JWT is not set. Add PINATA_JWT in AI Studio Settings > Secrets to pin NFT metadata.',
    });
    return;
  }

  const { name, metadata } = req.body ?? {};
  if (!metadata || typeof metadata !== 'object') {
    res.status(400).json({ error: 'Valid JSON metadata object is required.' });
    return;
  }

  try {
    const upstream = await fetch('https://api.pinata.cloud/pinning/pinJSONToIPFS', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${jwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        pinataMetadata: {
          name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 120) : 'vxj-nft-metadata.json',
          keyvalues: { studio: 'VannDiamond-XJ-Studios' },
        },
        pinataContent: metadata,
      }),
    });

    if (!upstream.ok) {
      const detail = await upstream.text();
      res.status(upstream.status).json({
        error: `Pinata JSON pin failed (${upstream.status}): ${detail.slice(0, 220)}`,
      });
      return;
    }

    const data = (await upstream.json()) as {
      IpfsHash: string;
      PinSize: number;
      Timestamp: string;
    };
    const gateway = getSanitizedPinataGateway();
    res.json({
      cid: data.IpfsHash,
      size: data.PinSize,
      timestamp: data.Timestamp,
      ipfsUri: `ipfs://${data.IpfsHash}`,
      gatewayUrl: `https://${gateway}/ipfs/${data.IpfsHash}`,
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Pinata JSON pin failed.',
    });
  }
});

// ============================================================================
// GEMINI AI STUDIO SUITE ROUTES
// ============================================================================

// 1. Multi-Turn Chat + Google Search Grounding + Google Maps Grounding
app.post('/api/ai/chat', async (req: Request, res: Response) => {
  const {
    prompt,
    previousInteractionId,
    model = 'gemini-helium',
    grounding = 'none',
    latLng,
  } = req.body ?? {};

  if (typeof prompt !== 'string' || prompt.trim().length === 0) {
    res.status(400).json({ error: 'Prompt is required.' });
    return;
  }

  const allowedModels = new Set([
    'gemini-helium',
    'gemini-3.5-flash-lite',
    'gemini-4-neon',
    'gemini-4-carbon',
  ]);
  const selectedModel = allowedModels.has(model) ? model : 'gemini-helium';

  const tools: Array<Record<string, unknown>> = [];
  if (grounding === 'search') {
    tools.push({ type: 'google_search' });
  } else if (grounding === 'maps') {
    const mapsTool: Record<string, unknown> = { type: 'google_maps' };
    if (
      latLng &&
      typeof latLng.latitude === 'number' &&
      typeof latLng.longitude === 'number'
    ) {
      mapsTool.latitude = latLng.latitude;
      mapsTool.longitude = latLng.longitude;
    }
    tools.push(mapsTool);
  }

  try {
    const interaction = await (ai.interactions.create as unknown as (params: Record<string, unknown>) => Promise<Record<string, unknown>>)({
      model: selectedModel,
      input: prompt.trim(),
      ...(typeof previousInteractionId === 'string' && previousInteractionId.trim()
        ? { previous_interaction_id: previousInteractionId.trim() }
        : {}),
      system_instruction:
        'You are the creative and technical studio advisor inside VannÐiamond XJ Studios (Vann Family Ventures LLC), specializing in 3D diamond relic lighting, spatial audio, NFT storytelling, and gallery discovery. Be concise, practical, and accurate.',
      ...(tools.length > 0 ? { tools } : {}),
    });

    const outputs = Array.isArray(interaction.outputs)
      ? (interaction.outputs as Array<Record<string, unknown>>)
      : [];

    const textParts: string[] = [];
    const citations: Array<{ title: string; url: string }> = [];
    const places: Array<{ title: string; uri: string; placeId?: string }> = [];

    for (const out of outputs) {
      if (out.type === 'text' && typeof out.text === 'string') {
        textParts.push(out.text);
        if (Array.isArray(out.annotations)) {
          for (const ann of out.annotations as Array<Record<string, unknown>>) {
            if (ann.type === 'url_citation' && typeof ann.url === 'string') {
              citations.push({
                title: typeof ann.title === 'string' ? ann.title : ann.url,
                url: ann.url,
              });
            } else if (ann.type === 'place_citation' && typeof ann.uri === 'string') {
              places.push({
                title: typeof ann.title === 'string' ? ann.title : 'View on Google Maps',
                uri: ann.uri,
                placeId: typeof ann.place_id === 'string' ? ann.place_id : undefined,
              });
            }
          }
        }
      } else if (out.type === 'google_maps_result' && Array.isArray(out.result)) {
        for (const r of out.result as Array<Record<string, unknown>>) {
          if (typeof r.url === 'string' || typeof r.uri === 'string') {
            places.push({
              title: typeof r.name === 'string' ? r.name : typeof r.title === 'string' ? r.title : 'Google Maps Place',
              uri: String(r.url ?? r.uri),
              placeId: typeof r.place_id === 'string' ? r.place_id : undefined,
            });
          }
        }
      }
    }

    res.json({
      interactionId: interaction.id,
      model: selectedModel,
      text: textParts.join('\n\n') || 'No text returned.',
      citations,
      places,
    });
  } catch (err) {
    res.status(getErrorStatus(err)).json({
      error: getSafeErrorMessage(err, 'Chat request failed.'),
    });
  }
});

// 2. Document & File Analysis (.pdf, .docx, .xlsx, .pptx, images, text)
app.post('/api/ai/analyze-doc', upload.single('file'), async (req: Request, res: Response) => {
  const file = req.file;
  const prompt =
    typeof req.body?.prompt === 'string' && req.body.prompt.trim()
      ? req.body.prompt.trim()
      : 'Summarize the key points, creative specifications, and actionable next steps from this file.';

  if (!file) {
    res.status(400).json({ error: 'Please upload a document or image file.' });
    return;
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-helium',
      contents: [
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                mimeType: file.mimetype || 'application/pdf',
                data: file.buffer.toString('base64'),
              },
            },
            { text: prompt },
          ],
        },
      ],
    });
    res.json({
      fileName: file.originalname,
      mimeType: file.mimetype,
      text: response.text ?? 'No analysis returned.',
    });
  } catch (err) {
    res.status(getErrorStatus(err)).json({
      error: getSafeErrorMessage(err, 'Document analysis failed.'),
    });
  }
});

// 3. Pre-Recorded Audio Transcription (gemini-3.5-transcribe on v1beta)
app.post('/api/ai/transcribe', upload.single('audio'), async (req: Request, res: Response) => {
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: 'Please upload an audio clip to transcribe.' });
    return;
  }

  try {
    const response = await audioAi.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: [
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                mimeType: file.mimetype || 'audio/mp3',
                data: file.buffer.toString('base64'),
              },
            },
            { text: 'Transcribe this audio accurately with speaker breaks where clear.' },
          ],
        },
      ],
    });
    res.json({
      fileName: file.originalname,
      transcript: response.text ?? '',
    });
  } catch (err) {
    res.status(getErrorStatus(err)).json({
      error: getSafeErrorMessage(err, 'Audio transcription failed.'),
    });
  }
});

// 4. Sort, Score & Decide (gemini-decision-2 via Decisions API on v1beta)
app.post('/api/ai/decide', async (req: Request, res: Response) => {
  const { subject } = req.body ?? {};
  if (typeof subject !== 'string' || subject.trim().length === 0) {
    res.status(400).json({ error: 'Please provide NFT/Relic copy or listing details to evaluate.' });
    return;
  }

  try {
    const decisionsClient = decisionsAi as unknown as {
      decisions: {
        create: (params: Record<string, unknown>) => Promise<Record<string, unknown>>;
      };
    };

    const result = await decisionsClient.decisions.create({
      model: 'gemini-decision-2',
      contents: [
        {
          role: 'user',
          parts: [{ text: subject.trim() }],
        },
      ],
      decisions: [
        {
          id: 'collector_ready',
          noul: {
            question: 'Is this artwork description clear, original, and ready for a public collector drop?',
          },
        },
        {
          id: 'release_tier',
          choice: {
            question: 'Which studio drop lane fits this release best?',
            choices: [
              { id: 'viral_fx', label: '7s Viral HD FX Meme-GIF' },
              { id: 'gallery_nft', label: 'Collector Audio-Visual NFT' },
              { id: 'sovereign_rwa', label: 'Flagship Sovereign RWA+ Relic' },
            ],
          },
        },
        {
          id: 'collectibility_score',
          score: {
            question: 'Rate overall presentation clarity and collector appeal.',
            minScore: 1,
            maxScore: 10,
          },
        },
      ],
    });

    res.json({ result });
  } catch (err) {
    res.status(getErrorStatus(err)).json({
      error: getSafeErrorMessage(err, 'Decision evaluation failed.'),
    });
  }
});

// 5. Smart Search & Match (gemini-embedding-2 with server-side cosine similarity)
app.post('/api/ai/embed-search', async (req: Request, res: Response) => {
  const { query, candidates } = req.body ?? {};
  if (typeof query !== 'string' || query.trim().length === 0) {
    res.status(400).json({ error: 'Search query is required.' });
    return;
  }
  const items: Array<{ id: string; title: string; text: string; tag?: string }> =
    Array.isArray(candidates) && candidates.length > 0
      ? candidates.slice(0, 24)
      : [];

  if (items.length === 0) {
    res.status(400).json({ error: 'At least one catalog item is required.' });
    return;
  }

  try {
    const [queryRes, ...itemRes] = await Promise.all([
      ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents: query.trim(),
      }),
      ...items.map((item) =>
        ai.models.embedContent({
          model: 'gemini-embedding-2',
          contents: `${item.title}. ${item.text}`,
        })
      ),
    ]);

    const qVec = queryRes.embeddings?.[0]?.values ?? [];
    const ranked = items
      .map((item, idx) => {
        const vec = itemRes[idx]?.embeddings?.[0]?.values ?? [];
        const score = cosineSimilarity(qVec, vec);
        return { ...item, score: Number(score.toFixed(4)) };
      })
      .sort((a, b) => b.score - a.score);

    res.json({ query: query.trim(), results: ranked });
  } catch (err) {
    res.status(getErrorStatus(err)).json({
      error: getSafeErrorMessage(err, 'Semantic search failed.'),
    });
  }
});

// 6. Music Generation (lyria-4 / lyria-3.5 / lyria-3-clip-preview on v1beta)
app.post('/api/ai/music', async (req: Request, res: Response) => {
  const { prompt, model = 'lyria-4', previousInteractionId } = req.body ?? {};
  if (typeof prompt !== 'string' || prompt.trim().length === 0) {
    res.status(400).json({ error: 'Music prompt is required.' });
    return;
  }

  const allowed = new Set(['lyria-4', 'lyria-3.5', 'lyria-3-clip-preview']);
  const selectedModel = allowed.has(model) ? model : 'lyria-4';

  try {
    const interaction = await (mediaBetaAi.interactions.create as unknown as (params: Record<string, unknown>) => Promise<Record<string, unknown>>)({
      model: selectedModel,
      input: prompt.trim(),
      response_modalities: ['audio'],
      ...(typeof previousInteractionId === 'string' && previousInteractionId.trim()
        ? { previous_interaction_id: previousInteractionId.trim() }
        : {}),
    });

    const outputs = Array.isArray(interaction.outputs)
      ? (interaction.outputs as Array<Record<string, unknown>>)
      : [];
    const audioOut = outputs.find(
      (o) => o.type === 'audio' && typeof o.data === 'string'
    );

    if (!audioOut || typeof audioOut.data !== 'string') {
      res.status(502).json({ error: 'No audio payload was returned by Lyria.' });
      return;
    }

    const mimeType = typeof audioOut.mime_type === 'string' ? audioOut.mime_type : 'audio/wav';
    const audioBuf = Buffer.from(audioOut.data, 'base64');
    res.setHeader('Content-Type', mimeType);
    if (typeof interaction.id === 'string') {
      res.setHeader('X-Interaction-Id', interaction.id);
      res.setHeader('Access-Control-Expose-Headers', 'X-Interaction-Id');
    }
    res.send(audioBuf);
  } catch (err) {
    res.status(getErrorStatus(err)).json({
      error: getSafeErrorMessage(err, 'Lyria music generation failed.'),
    });
  }
});

// 7. Video Generation & Image-to-Video (gemini-omni-1.2-flash on v1beta)
app.post('/api/ai/video', async (req: Request, res: Response) => {
  const { prompt, aspectRatio = '16:9', imageBase64, imageMimeType } = req.body ?? {};
  if (typeof prompt !== 'string' || prompt.trim().length === 0) {
    res.status(400).json({ error: 'Video prompt is required.' });
    return;
  }
  const safeAspect = aspectRatio === '9:16' ? '9:16' : '16:9';

  const input: unknown =
    typeof imageBase64 === 'string' && imageBase64.length > 0
      ? [
          { type: 'text', text: prompt.trim() },
          {
            type: 'image',
            data: imageBase64,
            mime_type: typeof imageMimeType === 'string' ? imageMimeType : 'image/png',
          },
        ]
      : prompt.trim();

  try {
    const interaction = await (mediaBetaAi.interactions.create as unknown as (params: Record<string, unknown>) => Promise<Record<string, unknown>>)({
      model: 'gemini-omni-1.2-flash',
      input,
      response_modalities: ['video'],
      response_format: { type: 'video', aspect_ratio: safeAspect },
    });

    const outputs = Array.isArray(interaction.outputs)
      ? (interaction.outputs as Array<Record<string, unknown>>)
      : [];
    const videoOut = outputs.find((o) => o.type === 'video' || o.type === 'output_video');

    if (videoOut && typeof videoOut.data === 'string') {
      res.setHeader('Content-Type', typeof videoOut.mime_type === 'string' ? videoOut.mime_type : 'video/mp4');
      res.send(Buffer.from(videoOut.data, 'base64'));
      return;
    }

    const uri = videoOut && typeof videoOut.uri === 'string' ? videoOut.uri : null;
    if (uri) {
      const safeUrl = assertAllowedGoogleMediaUrl(uri);
      const videoRes = await fetch(safeUrl.toString(), {
        headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY ?? '' },
      });
      if (!videoRes.ok) {
        res.status(502).json({ error: `Failed to fetch generated video (${videoRes.status}).` });
        return;
      }
      const buf = Buffer.from(await videoRes.arrayBuffer());
      res.setHeader('Content-Type', videoRes.headers.get('content-type') || 'video/mp4');
      res.send(buf);
      return;
    }

    res.status(502).json({ error: 'No video output returned by Gemini Omni.' });
  } catch (err) {
    res.status(getErrorStatus(err)).json({
      error: getSafeErrorMessage(err, 'Video generation failed.'),
    });
  }
});

// 8. Editable Layered SVG Graphics (gemini-nano-banana-3 on v1beta)
app.post('/api/ai/layers', async (req: Request, res: Response) => {
  const { prompt } = req.body ?? {};
  if (typeof prompt !== 'string' || prompt.trim().length === 0) {
    res.status(400).json({ error: 'Graphic prompt is required.' });
    return;
  }

  try {
    const interaction = await (imageBetaAi.interactions.create as unknown as (params: Record<string, unknown>) => Promise<Record<string, unknown>>)({
      model: 'gemini-nano-banana-3',
      input: prompt.trim(),
      generation_config: {
        task: 'svg_layering',
      },
    });

    const outputs = Array.isArray(interaction.outputs)
      ? (interaction.outputs as Array<Record<string, unknown>>)
      : [];

    let svg = '';
    for (const out of outputs) {
      if (typeof out.text === 'string' && out.text.includes('<svg')) {
        svg = out.text;
        break;
      }
      if (out.type === 'image' && out.mime_type === 'image/svg+xml' && typeof out.data === 'string') {
        svg = Buffer.from(out.data, 'base64').toString('utf8');
        break;
      }
    }

    if (!svg) {
      res.status(502).json({ error: 'No SVG layers returned by Nano Banana 3.' });
      return;
    }

    res.json({ interactionId: interaction.id, svg });
  } catch (err) {
    res.status(getErrorStatus(err)).json({
      error: getSafeErrorMessage(err, 'Layered SVG generation failed.'),
    });
  }
});

// 9. Autonomous Deep Research (deep-research-preview-04-2026)
app.post('/api/ai/research', optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
  const { prompt } = req.body ?? {};
  if (typeof prompt !== 'string' || prompt.trim().length === 0) {
    res.status(400).json({ error: 'Research topic is required.' });
    return;
  }

  try {
    const interaction = await (ai.interactions.create as unknown as (params: Record<string, unknown>) => Promise<Record<string, unknown>>)({
      agent: 'deep-research-preview-04-2026',
      input: prompt.trim(),
      background: true,
    });

    const id = String(interaction.id ?? '');
    const status = String(interaction.status ?? 'in_progress');
    if (id && process.env.SQL_HOST) {
      upsertResearchJob({
        userId: req.dbUser?.id ?? null,
        interactionId: id,
        prompt: prompt.trim(),
        status,
      }).catch(() => {});
    }

    res.json({ interactionId: id, status });
  } catch (err) {
    res.status(getErrorStatus(err)).json({
      error: getSafeErrorMessage(err, 'Unable to start Deep Research.'),
    });
  }
});

app.get('/api/ai/research/:id', async (req: Request, res: Response) => {
  const id = String(req.params.id ?? '').trim();
  if (!id || id.length > 160) {
    res.status(400).json({ error: 'Invalid research interaction ID.' });
    return;
  }

  try {
    const interaction = await (ai.interactions.get as (id: string) => Promise<Record<string, unknown>>)(id);
    const outputs = Array.isArray(interaction.outputs)
      ? (interaction.outputs as Array<Record<string, unknown>>)
      : [];

    const thoughts: string[] = [];
    const reportParts: string[] = [];
    for (const out of outputs) {
      if (out.type === 'thought' && typeof out.summary === 'string') {
        thoughts.push(out.summary);
      } else if (out.type === 'text' && typeof out.text === 'string') {
        reportParts.push(out.text);
      }
    }

    const report = reportParts.join('\n\n');
    const status = String(interaction.status ?? 'in_progress');
    if (status === 'completed' && report && process.env.SQL_HOST) {
      upsertResearchJob({
        interactionId: id,
        prompt: '',
        status,
        report,
      }).catch(() => {});
    }

    res.json({
      interactionId: id,
      status,
      thoughts,
      report,
    });
  } catch (err) {
    res.status(getErrorStatus(err)).json({
      error: getSafeErrorMessage(err, 'Unable to poll Deep Research job.'),
    });
  }
});

// 10. Genie 4 Interactive Playable World Session Minting
app.post('/api/ai/genie/session', async (req: Request, res: Response) => {
  const { prompt } = req.body ?? {};
  const worldPrompt =
    typeof prompt === 'string' && prompt.trim()
      ? prompt.trim()
      : 'A luminous obsidian diamond sanctuary vault with floating crystal arches and volumetric cyan starlight';

  try {
    const interaction = await (genieAi.interactions.create as unknown as (params: Record<string, unknown>) => Promise<Record<string, unknown>>)({
      model: 'models/genie-4',
      input: [
        {
          type: 'world_setup',
          prompt: worldPrompt,
        },
      ],
    });

    const interactionId = String(interaction.id ?? '');
    const authTokensApi = (genieAi.interactions as unknown as {
      authTokens?: {
        create: (params: Record<string, unknown>) => Promise<{ token?: string; auth_token?: string }>;
      };
    }).authTokens;

    if (!authTokensApi) {
      res.status(501).json({
        error: 'Genie 4 ephemeral token API is unavailable in this SDK version.',
      });
      return;
    }

    const tokenRes = await authTokensApi.create({ interaction_id: interactionId });
    const authToken = tokenRes.token ?? tokenRes.auth_token;
    if (!authToken) {
      res.status(502).json({ error: 'Failed to mint ephemeral Genie 4 auth token.' });
      return;
    }

    res.json({ interactionId, authToken });
  } catch (err) {
    res.status(getErrorStatus(err)).json({
      error: getSafeErrorMessage(err, 'Unable to initialize Genie 4 playable world.'),
    });
  }
});

// ============================================================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC + WEBSOCKET LIVE BRIDGE
// ============================================================================

async function startServer() {
  const server = http.createServer(app);

  // Attach Live API WebSocket bridge strictly on /api/live-ws
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`);
    if (reqUrl.pathname === '/api/live-ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  wss.on('connection', async (ws: WebSocket, req: http.IncomingMessage) => {
    const reqUrl = new URL(req.url ?? '/api/live-ws', `http://${req.headers.host ?? 'localhost'}`);
    const mode = reqUrl.searchParams.get('mode') ?? 'voice';
    const targetLang = reqUrl.searchParams.get('targetLang') ?? 'Spanish';

    let model = 'gemini-4-live';
    let config: Record<string, unknown> = {
      responseModalities: [Modality.AUDIO],
      systemInstruction:
        'You are the VannÐiamond XJ Studios live creative voice companion. Keep responses warm, concise, and helpful.',
    };

    if (mode === 'translate') {
      model = 'gemini-4-live-translate';
      config = {
        responseModalities: [Modality.AUDIO],
        translationConfig: {
          targetLanguage: targetLang,
        },
      };
    } else if (mode === 'transcribe') {
      model = 'gemini-3.5-transcribe-live';
      config = {
        responseModalities: [Modality.TEXT],
      };
    }

    let liveSession: {
      sendRealtimeInput: (params: Record<string, unknown>) => void;
      close: () => void;
    } | null = null;

    try {
      const liveConnect = (liveAi.live as unknown as {
        connect: (params: Record<string, unknown>) => Promise<{
          sendRealtimeInput: (params: Record<string, unknown>) => void;
          close: () => void;
        }>;
      }).connect;

      liveSession = await liveConnect({
        model,
        config,
        callbacks: {
          onopen: () => {
            if (ws.readyState === ws.OPEN) {
              ws.send(JSON.stringify({ type: 'ready', mode, model }));
            }
          },
          onmessage: (msg: Record<string, unknown>) => {
            if (ws.readyState !== ws.OPEN) return;
            const sc = msg.serverContent as Record<string, unknown> | undefined;
            if (!sc) return;

            if (sc.interrupted) {
              ws.send(JSON.stringify({ type: 'interrupted' }));
            }

            const modelTurn = sc.modelTurn as { parts?: Array<Record<string, unknown>> } | undefined;
            if (modelTurn?.parts) {
              for (const part of modelTurn.parts) {
                const inlineData = part.inlineData as { data?: string; mimeType?: string } | undefined;
                if (inlineData?.data) {
                  ws.send(
                    JSON.stringify({
                      type: 'audio',
                      data: inlineData.data,
                      mimeType: inlineData.mimeType ?? 'audio/pcm;rate=24000',
                    })
                  );
                }
                if (typeof part.text === 'string' && part.text.length > 0) {
                  ws.send(JSON.stringify({ type: 'text', text: part.text }));
                }
              }
            }

            const outTr = sc.outputTranscription as { text?: string } | undefined;
            if (outTr?.text) {
              ws.send(JSON.stringify({ type: 'transcript', speaker: 'model', text: outTr.text }));
            }
            const inTr = sc.inputTranscription as { text?: string } | undefined;
            if (inTr?.text) {
              ws.send(JSON.stringify({ type: 'transcript', speaker: 'user', text: inTr.text }));
            }
          },
          onerror: (err: unknown) => {
            if (ws.readyState === ws.OPEN) {
              ws.send(
                JSON.stringify({
                  type: 'error',
                  message: getSafeErrorMessage(err, 'Live session error.'),
                })
              );
            }
          },
          onclose: () => {
            if (ws.readyState === ws.OPEN) {
              ws.send(JSON.stringify({ type: 'closed' }));
            }
          },
        },
      });
    } catch (err) {
      if (ws.readyState === ws.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'error',
            message: getSafeErrorMessage(err, 'Failed to connect to Gemini Live.'),
          })
        );
        ws.close();
      }
      return;
    }

    ws.on('message', (raw) => {
      if (!liveSession) return;
      try {
        const parsed = JSON.parse(raw.toString()) as {
          type?: string;
          data?: string;
          text?: string;
        };
        if (parsed.type === 'audio' && typeof parsed.data === 'string') {
          liveSession.sendRealtimeInput({
            audio: {
              data: parsed.data,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } else if (parsed.type === 'text' && typeof parsed.text === 'string') {
          liveSession.sendRealtimeInput({ text: parsed.text });
        }
      } catch {
        // ignore malformed frames
      }
    });

    ws.on('close', () => {
      try {
        liveSession?.close();
      } catch {
        // ignore
      }
      liveSession = null;
    });
  });

  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`VannÐiamond XJ Studios server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server boot failed:', err);
  process.exit(1);
});

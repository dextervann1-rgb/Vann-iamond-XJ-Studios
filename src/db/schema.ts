import {
  pgTable,
  serial,
  text,
  timestamp,
  jsonb,
  integer,
  doublePrecision,
  boolean,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  firebaseUid: text('firebase_uid').notNull().unique(),
  email: text('email'),
  displayName: text('display_name'),
  photoUrl: text('photo_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const studioItems = pgTable('studio_items', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(), // 'nft_listing' | 'look' | 'ipfs_pin' | 'ai_artifact' | 'voice_clip' | 'trilogy_3x7s'
  title: text('title').notNull(),
  summary: text('summary'),
  externalUrl: text('external_url'),
  ipfsCid: text('ipfs_cid'),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const researchJobs = pgTable('research_jobs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  interactionId: text('interaction_id').notNull().unique(),
  prompt: text('prompt').notNull(),
  status: text('status').notNull(),
  report: text('report'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const marketplaceListings = pgTable('marketplace_listings', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  collectionName: text('collection_name').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  assetType: text('asset_type').notNull(), // 'nft_single' | 'trilogy_3x7s' | 'rwa_base_mint'
  chain: text('chain').notNull(), // 'Base' | 'Ethereum' | 'Polygon'
  priceEth: doublePrecision('price_eth').notNull(),
  royaltyPct: doublePrecision('royalty_pct').default(5).notNull(),
  creatorName: text('creator_name').notNull(),
  creatorAddress: text('creator_address'),
  contractAddress: text('contract_address'),
  tokenId: text('token_id'),
  txHash: text('tx_hash'),
  rwaVaultProof: text('rwa_vault_proof'),
  rwaCaratWeight: text('rwa_carat_weight'),
  ipfsCid: text('ipfs_cid'),
  openSeaUrl: text('open_sea_url'),
  previewDataUrl: text('preview_data_url'),
  durationSec: integer('duration_sec').default(7).notNull(),
  hasMotion: boolean('has_motion').default(true).notNull(),
  hasAudio: boolean('has_audio').default(true).notNull(),
  actsMetadata: jsonb('acts_metadata').$type<Array<Record<string, unknown>>>(),
  status: text('status').default('listed').notNull(), // 'listed' | 'sold' | 'vaulted'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const marketplaceOffers = pgTable('marketplace_offers', {
  id: serial('id').primaryKey(),
  listingId: integer('listing_id').references(() => marketplaceListings.id, {
    onDelete: 'cascade',
  }),
  collectionName: text('collection_name').notNull(),
  bidderName: text('bidder_name').notNull(),
  bidderAddress: text('bidder_address'),
  offerEth: doublePrecision('offer_eth').notNull(),
  note: text('note'),
  status: text('status').default('open').notNull(), // 'open' | 'accepted' | 'cancelled'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const deployedContracts = pgTable('deployed_contracts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  contractName: text('contract_name').notNull(),
  symbol: text('symbol').notNull(),
  network: text('network').notNull(), // 'base_mainnet' | 'base_sepolia'
  chainId: integer('chain_id').notNull(), // 8453 | 84532
  contractAddress: text('contract_address').notNull(),
  txHash: text('tx_hash'),
  deployerAddress: text('deployer_address'),
  compilerVersion: text('compiler_version').notNull(),
  optimizationRuns: integer('optimization_runs').default(200).notNull(),
  constructorArgsHex: text('constructor_args_hex'),
  verified: boolean('verified').default(false).notNull(),
  basescanGuid: text('basescan_guid'),
  basescanUrl: text('basescan_url').notNull(),
  openSeaUrl: text('open_sea_url'),
  abiJson: jsonb('abi_json').$type<Array<Record<string, unknown>>>(),
  productionSealed: boolean('production_sealed').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export type DbUser = typeof users.$inferSelect;
export type DbStudioItem = typeof studioItems.$inferSelect;
export type DbResearchJob = typeof researchJobs.$inferSelect;
export type DbMarketplaceListing = typeof marketplaceListings.$inferSelect;
export type DbMarketplaceOffer = typeof marketplaceOffers.$inferSelect;
export type DbDeployedContract = typeof deployedContracts.$inferSelect;


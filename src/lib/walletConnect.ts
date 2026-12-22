export type WalletProviderKind = 'base-smart' | 'injected' | 'walletconnect' | 'manual';

export interface ConnectedWalletState {
  address: string;
  chainIdHex: string;
  chainName: string;
  provider: WalletProviderKind;
  isBaseNetwork: boolean;
}

export const BASE_MAINNET_CHAIN_ID = '0x2105'; // 8453
export const BASE_SEPOLIA_CHAIN_ID = '0x14a34'; // 84532

export const BASE_ORG_URL = 'https://www.base.org/';
export const COINBASE_SMART_WALLET_URL = 'https://wallet.coinbase.com/';
export const WALLETCONNECT_ORG_URL = 'https://walletconnect.org/';
export const OPENSEA_BASE_CREATE_URL = 'https://opensea.io/studio/create';

const WALLET_STORAGE_KEY = 'vxj_optional_wallet_v1';

interface Eip1193Provider {
  isCoinbaseWallet?: boolean;
  isMetaMask?: boolean;
  providers?: Eip1193Provider[];
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
}

declare global {
  interface Window {
    ethereum?: Eip1193Provider;
    coinbaseWalletExtension?: Eip1193Provider;
  }
}

export function formatShortAddress(address: string): string {
  if (!address) return '';
  if (address.endsWith('.base.eth') || address.endsWith('.eth')) return address;
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function getChainLabel(chainIdHex: string): string {
  const norm = chainIdHex.toLowerCase();
  if (norm === BASE_MAINNET_CHAIN_ID) return 'Base Mainnet';
  if (norm === BASE_SEPOLIA_CHAIN_ID) return 'Base Sepolia';
  if (norm === '0x1') return 'Ethereum';
  if (norm === '0x89') return 'Polygon';
  return `Chain ${chainIdHex}`;
}

export function loadSavedWallet(): ConnectedWalletState | null {
  try {
    const raw = localStorage.getItem(WALLET_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ConnectedWalletState;
    if (!parsed?.address) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function persistWallet(state: ConnectedWalletState | null): void {
  try {
    if (!state) localStorage.removeItem(WALLET_STORAGE_KEY);
    else localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

function resolveProvider(preferred: 'base-smart' | 'injected'): Eip1193Provider | null {
  if (typeof window === 'undefined') return null;
  if (preferred === 'base-smart') {
    if (window.coinbaseWalletExtension) return window.coinbaseWalletExtension;
    const providers = window.ethereum?.providers;
    if (Array.isArray(providers)) {
      const cb = providers.find((p) => p.isCoinbaseWallet);
      if (cb) return cb;
    }
    if (window.ethereum?.isCoinbaseWallet) return window.ethereum;
  }
  return window.ethereum ?? window.coinbaseWalletExtension ?? null;
}

export async function switchOrAddBaseChain(
  provider: Eip1193Provider,
  testnet = false
): Promise<string> {
  const targetId = testnet ? BASE_SEPOLIA_CHAIN_ID : BASE_MAINNET_CHAIN_ID;
  try {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: targetId }],
    });
    return targetId;
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code;
    if (code === 4902) {
      await provider.request({
        method: 'wallet_addEthereumChain',
        params: [
          testnet
            ? {
                chainId: BASE_SEPOLIA_CHAIN_ID,
                chainName: 'Base Sepolia',
                nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
                rpcUrls: ['https://sepolia.base.org'],
                blockExplorerUrls: ['https://sepolia.basescan.org'],
              }
            : {
                chainId: BASE_MAINNET_CHAIN_ID,
                chainName: 'Base',
                nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
                rpcUrls: ['https://mainnet.base.org'],
                blockExplorerUrls: ['https://basescan.org'],
              },
        ],
      });
      return targetId;
    }
    throw err;
  }
}

export async function connectEvmWallet(
  preferred: 'base-smart' | 'injected',
  requestBaseSwitch = true
): Promise<{ ok: true; wallet: ConnectedWalletState } | { ok: false; message: string }> {
  const provider = resolveProvider(preferred);
  if (!provider) {
    return {
      ok: false,
      message:
        preferred === 'base-smart'
          ? 'No Coinbase / Base browser extension detected. Use WalletConnect or enter a .base.eth / 0x address below — or continue without a wallet.'
          : 'No browser Web3 wallet detected. Use WalletConnect or continue without a wallet.',
    };
  }

  try {
    const accounts = (await provider.request({
      method: 'eth_requestAccounts',
    })) as string[];
    const address = accounts?.[0];
    if (!address) {
      return { ok: false, message: 'Connection cancelled in wallet.' };
    }

    let chainIdHex = String(
      (await provider.request({ method: 'eth_chainId' })) ?? BASE_MAINNET_CHAIN_ID
    ).toLowerCase();

    if (requestBaseSwitch && chainIdHex !== BASE_MAINNET_CHAIN_ID) {
      try {
        chainIdHex = await switchOrAddBaseChain(provider, false);
      } catch {
        // Keep connected on user's chosen network
      }
    }

    const wallet: ConnectedWalletState = {
      address,
      chainIdHex,
      chainName: getChainLabel(chainIdHex),
      provider: preferred,
      isBaseNetwork:
        chainIdHex === BASE_MAINNET_CHAIN_ID || chainIdHex === BASE_SEPOLIA_CHAIN_ID,
    };
    persistWallet(wallet);
    return { ok: true, wallet };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Wallet connection was declined.',
    };
  }
}

/**
 * Generates a session WalletConnect v2 pairing URI targeting Base (eip155:8453)
 * for mobile wallet handoff or manual .org/WalletConnect pairing.
 */
export function createWalletConnectPairingUri(): string {
  const bytes = new Uint8Array(16);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  }
  const topic = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `wc:${topic}@2?relay-protocol=irn&symKey=${topic}&chains=eip155:8453`;
}

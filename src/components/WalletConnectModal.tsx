import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  LogOut,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import {
  BASE_MAINNET_CHAIN_ID,
  BASE_ORG_URL,
  COINBASE_SMART_WALLET_URL,
  ConnectedWalletState,
  connectEvmWallet,
  createWalletConnectPairingUri,
  formatShortAddress,
  persistWallet,
  WALLETCONNECT_ORG_URL,
} from '../lib/walletConnect';

interface WalletConnectModalProps {
  open: boolean;
  wallet: ConnectedWalletState | null;
  onWalletChange: (next: ConnectedWalletState | null) => void;
  onClose: () => void;
}

export function WalletConnectModal({
  open,
  wallet,
  onWalletChange,
  onClose,
}: WalletConnectModalProps) {
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [showWcUri, setShowWcUri] = useState(false);
  const [copiedUri, setCopiedUri] = useState(false);
  const [manualAddress, setManualAddress] = useState('');

  const wcUri = useMemo(() => createWalletConnectPairingUri(), []);

  if (!open) return null;

  const handleConnect = async (kind: 'base-smart' | 'injected') => {
    setConnecting(true);
    setStatusMsg(null);
    const res = await connectEvmWallet(kind, true);
    setConnecting(false);
    if (res.ok) {
      onWalletChange(res.wallet);
      setStatusMsg(`Connected on ${res.wallet.chainName}`);
    } else {
      setStatusMsg(res.message);
    }
  };

  const handleBindManualAddress = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualAddress.trim();
    if (!cleaned) return;
    const isValid =
      /^0x[a-fA-F0-9]{40}$/.test(cleaned) ||
      /^[a-z0-9-]+\.(base\.eth|eth)$/i.test(cleaned);
    if (!isValid) {
      setStatusMsg('Enter a valid 0x… address or .base.eth / .eth name.');
      return;
    }
    const next: ConnectedWalletState = {
      address: cleaned,
      chainIdHex: BASE_MAINNET_CHAIN_ID,
      chainName: 'Base Mainnet',
      provider: 'manual',
      isBaseNetwork: true,
    };
    persistWallet(next);
    onWalletChange(next);
    setManualAddress('');
    setStatusMsg('Creator attribution address bound on Base.');
  };

  const handleCopyWcUri = async () => {
    try {
      await navigator.clipboard.writeText(wcUri);
      setCopiedUri(true);
      window.setTimeout(() => setCopiedUri(false), 2000);
    } catch {
      // Ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Optional Base and WalletConnect Connection"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#0c1018] border border-slate-700/90 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Optional Base & WalletConnect
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Not required to create, export, or list for sale · 100% creator-owned
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wallet connection"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs text-emerald-100">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Connect optionally to attach your Base address to OpenSea royalty metadata. You can close this anytime and still create, record HD FX loops, and export everything freely.
            </span>
          </div>

          {wallet && (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-900 border border-cyan-500/40 p-3.5">
              <div>
                <div className="text-[11px] text-slate-400">
                  Connected · {wallet.chainName}
                </div>
                <div className="mt-0.5 font-mono text-xs font-semibold text-cyan-300">
                  {formatShortAddress(wallet.address)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  persistWallet(null);
                  onWalletChange(null);
                  setStatusMsg('Disconnected wallet. Studio remains fully unlocked.');
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 text-slate-200 hover:bg-slate-700"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </button>
            </div>
          )}

          {/* Primary Base & WalletConnect Options */}
          <div className="space-y-2">
            <button
              type="button"
              disabled={connecting}
              onClick={() => handleConnect('base-smart')}
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-cyan-400 text-slate-950 hover:bg-cyan-300 transition-colors text-xs font-semibold"
            >
              <span className="flex items-center gap-2">
                <Wallet className="w-4 h-4" />
                <span>Base Smart Wallet / Coinbase Wallet</span>
              </span>
              <span className="font-mono text-[11px]">Base · 8453</span>
            </button>

            <button
              type="button"
              disabled={connecting}
              onClick={() => handleConnect('injected')}
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 hover:border-slate-500 transition-colors text-xs font-medium"
            >
              <span>Browser Web3 Wallet (MetaMask · Rabby · Rainbow)</span>
              <span className="font-mono text-[11px] text-slate-400">EIP-1193</span>
            </button>

            <button
              type="button"
              onClick={() => setShowWcUri((v) => !v)}
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-slate-100 hover:border-slate-500 transition-colors text-xs font-medium"
            >
              <span>WalletConnect (walletconnect.org · Base eip155:8453)</span>
              <span className="font-mono text-[11px] text-cyan-300">
                {showWcUri ? 'Hide URI' : 'Pair URI'}
              </span>
            </button>
          </div>

          {showWcUri && (
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-medium">WalletConnect Base Pairing URI</span>
                <button
                  type="button"
                  onClick={handleCopyWcUri}
                  className="flex items-center gap-1 text-cyan-300 hover:text-cyan-200"
                >
                  {copiedUri ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedUri ? 'Copied' : 'Copy URI'}</span>
                </button>
              </div>
              <div className="font-mono text-[10px] text-slate-400 break-all bg-slate-900 rounded-lg p-2">
                {wcUri}
              </div>
            </div>
          )}

          {/* Optional Basename / 0x Attribution Bind */}
          <form onSubmit={handleBindManualAddress} className="space-y-1.5 pt-2 border-t border-slate-800">
            <label className="text-xs text-slate-300 font-medium block">
              Or bind your .base.eth / 0x address for royalty metadata (read-only)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={manualAddress}
                onChange={(e) => setManualAddress(e.target.value)}
                placeholder="yourname.base.eth or 0x…"
                className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-white whitespace-nowrap"
              >
                Bind
              </button>
            </div>
          </form>

          {statusMsg && <p className="text-xs text-cyan-300">{statusMsg}</p>}

          {/* Official Ecosystem Links (.org) */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800 text-[11px] text-slate-400">
            <div className="flex items-center gap-3">
              <a
                href={BASE_ORG_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-white transition-colors"
              >
                <span>base.org</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href={WALLETCONNECT_ORG_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-white transition-colors"
              >
                <span>walletconnect.org</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href={COINBASE_SMART_WALLET_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 hover:text-white transition-colors"
              >
                <span>Smart Wallet</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-200 hover:text-white underline"
            >
              Continue without wallet
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

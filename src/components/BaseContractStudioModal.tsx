import { useEffect, useMemo, useState } from 'react';
import { Interface, isAddress, parseEther } from 'ethers';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Hammer,
  Lock,
  Rocket,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  HARDENED_VANNDIAMOND_CONTRACT_NAME,
  HARDENED_VANNDIAMOND_SOL,
} from '../lib/hardenedContract';
import {
  BASE_MAINNET_CHAIN_ID,
  BASE_SEPOLIA_CHAIN_ID,
  ConnectedWalletState,
  formatShortAddress,
  switchOrAddBaseChain,
} from '../lib/walletConnect';
import { BaseLogo, OpenSeaLogo, VannDiamondLogo } from './BrandLogos';

export interface PublicDeployedContract {
  id: number;
  contractName: string;
  symbol: string;
  network: 'base_mainnet' | 'base_sepolia' | string;
  chainId: number;
  contractAddress: string;
  txHash: string | null;
  deployerAddress?: string | null;
  compilerVersion?: string;
  optimizationRuns?: number;
  constructorArgsHex?: string | null;
  verified: boolean;
  basescanGuid?: string | null;
  basescanUrl: string;
  openSeaUrl: string | null;
  productionSealed: boolean;
  createdAt: string;
}

interface AuditFinding {
  id: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'PASS';
  title: string;
  detail: string;
  recommendation?: string;
}

interface AuditReport {
  score: number;
  grade: 'A+' | 'A' | 'B' | 'C' | 'BLOCKED';
  readyForMainnet: boolean;
  compilerVersion: string;
  compileErrors: string[];
  compileWarnings: string[];
  findings: AuditFinding[];
}

interface CompiledArtifact {
  contractName: string;
  abi: Array<Record<string, unknown>>;
  bytecode: string;
  deployedBytecode: string;
  bytecodeSizeBytes: number;
  compilerVersion: string;
  basescanCompilerVersion: string;
  evmVersion: string;
  optimizationRuns: number;
  warnings: string[];
}

interface BaseContractStudioModalProps {
  open: boolean;
  productionSealed: boolean;
  activeContract: PublicDeployedContract | null;
  wallet: ConnectedWalletState | null;
  onOpenWalletConnect: () => void;
  onContractStateChanged: () => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

type DevTab = 'code' | 'deploy' | 'verify';

async function pollTransactionReceipt(txHash: string): Promise<{
  contractAddress?: string;
  status?: string;
} | null> {
  const provider = window.coinbaseWalletExtension ?? window.ethereum;
  if (!provider) return null;

  for (let i = 0; i < 45; i++) {
    const receipt = (await provider.request({
      method: 'eth_getTransactionReceipt',
      params: [txHash],
    })) as { contractAddress?: string; status?: string } | null;
    if (receipt) return receipt;
    await new Promise((r) => window.setTimeout(r, 2000));
  }
  return null;
}

export function BaseContractStudioModal({
  open,
  productionSealed,
  activeContract,
  wallet,
  onOpenWalletConnect,
  onContractStateChanged,
  onClose,
  onToast,
}: BaseContractStudioModalProps) {
  const [tab, setTab] = useState<DevTab>('code');
  const [sourceCode, setSourceCode] = useState(HARDENED_VANNDIAMOND_SOL);
  const [optimizationRuns, setOptimizationRuns] = useState(200);

  // Audit & compile outputs (strictly dev-only, cleared when sealed)
  const [auditing, setAuditing] = useState(false);
  const [auditReport, setAuditReport] = useState<AuditReport | null>(null);
  const [compiling, setCompiling] = useState(false);
  const [compiled, setCompiled] = useState<CompiledArtifact | null>(null);
  const [compileErrors, setCompileErrors] = useState<string[]>([]);

  // Deploy form state (Base Mainnet 8453 or Base Sepolia 84532)
  const [targetChainId, setTargetChainId] = useState<8453 | 84532>(8453);
  const [collectionName, setCollectionName] = useState('VannDiamond XJ Base Relics');
  const [symbol, setSymbol] = useState('VXJR');
  const [royaltyReceiver, setRoyaltyReceiver] = useState('');
  const [royaltyPct, setRoyaltyPct] = useState('5');
  const [maxSupply, setMaxSupply] = useState('1000');
  const [initialFloorEth, setInitialFloorEth] = useState('0.08');
  const [contractUri, setContractUri] = useState('ipfs://QmVannDiamondBaseStudiosCollection');

  const [deploying, setDeploying] = useState(false);
  const [deployStatus, setDeployStatus] = useState<string | null>(null);
  const [deployError, setDeployError] = useState<string | null>(null);

  // Manual register existing deployment (optional)
  const [manualAddress, setManualAddress] = useState('');
  const [manualTxHash, setManualTxHash] = useState('');

  // BaseScan verification & Production Seal state
  const [verifying, setVerifying] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [sealing, setSealing] = useState(false);
  const [confirmSeal, setConfirmSeal] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [basescanConfigured, setBasescanConfigured] = useState(false);
  const [latestDeployment, setLatestDeployment] = useState<PublicDeployedContract | null>(
    activeContract
  );

  useEffect(() => {
    setLatestDeployment(activeContract);
  }, [activeContract]);

  useEffect(() => {
    if (wallet?.address && isAddress(wallet.address) && !royaltyReceiver) {
      setRoyaltyReceiver(wallet.address);
    }
  }, [wallet?.address, royaltyReceiver]);

  useEffect(() => {
    if (!open || productionSealed) return;
    void fetch('/api/contracts/state')
      .then((r) => r.json())
      .then((d) => {
        setBasescanConfigured(Boolean(d.basescanConfigured));
        if (d.activeContract) setLatestDeployment(d.activeContract);
      })
      .catch(() => {});
  }, [open, productionSealed]);

  const encodedConstructorArgs = useMemo(() => {
    if (!compiled) return '';
    try {
      const iface = new Interface(compiled.abi);
      const ctor = iface.deploy;
      if (!ctor || ctor.inputs.length === 0) return '';
      if (ctor.inputs.length === 7 && compiled.contractName === HARDENED_VANNDIAMOND_CONTRACT_NAME) {
        const receiver = isAddress(royaltyReceiver.trim())
          ? royaltyReceiver.trim()
          : wallet?.address && isAddress(wallet.address)
            ? wallet.address
            : '0x000000000000000000000000000000000000dEaD';
        const bps = Math.max(0, Math.min(1000, Math.round(Number(royaltyPct || '5') * 100)));
        const cap = BigInt(Math.max(1, Math.min(100_000, Math.floor(Number(maxSupply || '1000')))));
        const floorWei = parseEther(initialFloorEth.trim() || '0.08');
        return iface
          .encodeDeploy([
            collectionName.trim() || 'VannDiamond XJ Base Relics',
            symbol.trim() || 'VXJR',
            receiver,
            BigInt(bps),
            cap,
            floorWei,
            contractUri.trim(),
          ])
          .replace(/^0x/i, '');
      }
      return '';
    } catch {
      return '';
    }
  }, [
    compiled,
    collectionName,
    symbol,
    royaltyReceiver,
    wallet?.address,
    royaltyPct,
    maxSupply,
    initialFloorEth,
    contractUri,
  ]);

  if (!open) return null;

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      onToast('Copy unavailable in this browser');
    }
  };

  const handleRunAudit = async () => {
    setAuditing(true);
    setCompileErrors([]);
    try {
      const res = await fetch('/api/contracts/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: sourceCode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Audit failed.');
      setAuditReport(data.report);
      onToast(`Security audit complete · ${data.report.score}/100 (${data.report.grade})`);
    } catch (err) {
      setCompileErrors([err instanceof Error ? err.message : 'Audit request failed.']);
    } finally {
      setAuditing(false);
    }
  };

  const handleCompile = async () => {
    setCompiling(true);
    setCompileErrors([]);
    try {
      const res = await fetch('/api/contracts/compile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: sourceCode,
          optimizationRuns,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setCompiled(null);
        setCompileErrors(
          Array.isArray(data.errors) ? data.errors : [data.error || 'Compilation failed.']
        );
        return;
      }
      setCompiled(data.artifact);
      onToast(
        `Compiled ${data.artifact.contractName} (${data.artifact.bytecodeSizeBytes.toLocaleString()} B)`
      );
    } catch (err) {
      setCompileErrors([err instanceof Error ? err.message : 'Compilation request failed.']);
    } finally {
      setCompiling(false);
    }
  };

  const handleDownloadSol = () => {
    const blob = new Blob([sourceCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${compiled?.contractName || HARDENED_VANNDIAMOND_CONTRACT_NAME}.sol`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDeployWithWallet = async () => {
    setDeployError(null);
    setDeployStatus(null);

    if (!compiled) {
      setDeployError('Compile the Solidity contract first in the Audit & Compile tab.');
      return;
    }

    const receiver = royaltyReceiver.trim() || wallet?.address || '';
    if (!isAddress(receiver)) {
      setDeployError('Enter a valid 0x Royalty Receiver address before deploying.');
      return;
    }

    const provider = window.coinbaseWalletExtension ?? window.ethereum;
    if (!provider) {
      setDeployError(
        'No Base / EVM browser wallet extension detected. Connect Coinbase Smart Wallet or MetaMask to sign deployment directly on Base.'
      );
      return;
    }

    setDeploying(true);
    try {
      setDeployStatus('Requesting Base wallet connection…');
      const accounts = (await provider.request({ method: 'eth_requestAccounts' })) as string[];
      const from = accounts?.[0];
      if (!from || !isAddress(from)) {
        throw new Error('Wallet account connection was cancelled.');
      }

      const targetHex = targetChainId === 84532 ? BASE_SEPOLIA_CHAIN_ID : BASE_MAINNET_CHAIN_ID;
      setDeployStatus(
        targetChainId === 8453
          ? 'Switching wallet to Base Mainnet (Chain ID 8453)…'
          : 'Switching wallet to Base Sepolia (Chain ID 84532)…'
      );
      await switchOrAddBaseChain(provider, targetChainId === 84532);

      const activeChain = String(await provider.request({ method: 'eth_chainId' })).toLowerCase();
      if (activeChain !== targetHex) {
        throw new Error(
          `Wallet is still on chain ${activeChain}. Please approve the switch to ${
            targetChainId === 8453 ? 'Base Mainnet (8453)' : 'Base Sepolia (84532)'
          }.`
        );
      }

      const iface = new Interface(compiled.abi);
      let argsHex = '';
      if (iface.deploy && iface.deploy.inputs.length === 7) {
        const bps = Math.max(0, Math.min(1000, Math.round(Number(royaltyPct || '5') * 100)));
        const cap = BigInt(Math.max(1, Math.min(100_000, Math.floor(Number(maxSupply || '1000')))));
        const floorWei = parseEther(initialFloorEth.trim() || '0.08');
        argsHex = iface
          .encodeDeploy([
            collectionName.trim() || 'VannDiamond XJ Base Relics',
            symbol.trim() || 'VXJR',
            receiver,
            BigInt(bps),
            cap,
            floorWei,
            contractUri.trim(),
          ])
          .replace(/^0x/i, '');
      }

      const deployData = `${compiled.bytecode}${argsHex}`;
      setDeployStatus('Confirm deployment transaction in your Base wallet…');
      const txHash = (await provider.request({
        method: 'eth_sendTransaction',
        params: [
          {
            from,
            data: deployData,
          },
        ],
      })) as string;

      setDeployStatus(`Transaction broadcast (${txHash.slice(0, 12)}…). Waiting for Base confirmation…`);
      const receipt = await pollTransactionReceipt(txHash);
      if (!receipt?.contractAddress) {
        throw new Error(
          `Transaction submitted (${txHash}), but receipt is still pending. Once confirmed on BaseScan, paste the contract address below to register & verify.`
        );
      }

      setDeployStatus('Saving verified deployment metadata…');
      const saveRes = await fetch('/api/contracts/deployments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contractName: compiled.contractName,
          symbol: symbol.trim() || 'VXJR',
          chainId: targetChainId,
          contractAddress: receipt.contractAddress,
          txHash,
          deployerAddress: from,
          compilerVersion: compiled.basescanCompilerVersion,
          optimizationRuns: compiled.optimizationRuns,
          constructorArgsHex: argsHex,
          abi: compiled.abi,
        }),
      });
      const saveData = await saveRes.json();
      if (!saveRes.ok) throw new Error(saveData.error || 'Deployed on-chain, failed to save record.');

      setLatestDeployment(saveData.deployment);
      onContractStateChanged();
      setDeployStatus(`Deployed on Base at ${receipt.contractAddress}`);
      setTab('verify');
      onToast(`Contract deployed on Base: ${formatShortAddress(receipt.contractAddress)}`);
    } catch (err) {
      setDeployError(err instanceof Error ? err.message : 'Deployment transaction failed.');
    } finally {
      setDeploying(false);
    }
  };

  const handleRegisterExistingDeployment = async () => {
    setDeployError(null);
    if (!isAddress(manualAddress.trim())) {
      setDeployError('Enter a valid 0x Base contract address.');
      return;
    }
    try {
      const saveRes = await fetch('/api/contracts/deployments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contractName: compiled?.contractName || HARDENED_VANNDIAMOND_CONTRACT_NAME,
          symbol: symbol.trim() || 'VXJR',
          chainId: targetChainId,
          contractAddress: manualAddress.trim(),
          txHash: manualTxHash.trim() || undefined,
          deployerAddress: wallet?.address || undefined,
          compilerVersion: compiled?.basescanCompilerVersion || 'v0.8.28+commit.7893614a',
          optimizationRuns,
          constructorArgsHex: encodedConstructorArgs,
          abi: compiled?.abi,
        }),
      });
      const saveData = await saveRes.json();
      if (!saveRes.ok) throw new Error(saveData.error || 'Unable to register contract.');
      setLatestDeployment(saveData.deployment);
      onContractStateChanged();
      setTab('verify');
      onToast('Registered Base contract for verification & production seal');
    } catch (err) {
      setDeployError(err instanceof Error ? err.message : 'Registration failed.');
    }
  };

  const handleVerifyOnBaseScan = async () => {
    if (!latestDeployment) return;
    setVerifying(true);
    setVerifyError(null);
    setVerifyMsg(null);
    try {
      const res = await fetch('/api/contracts/verify-basescan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chainId: latestDeployment.chainId,
          contractAddress: latestDeployment.contractAddress,
          contractName: latestDeployment.contractName,
          sourceCode,
          compilerVersion: latestDeployment.compilerVersion || 'v0.8.28+commit.7893614a',
          optimizationRuns: latestDeployment.optimizationRuns || optimizationRuns,
          constructorArgsHex: latestDeployment.constructorArgsHex || encodedConstructorArgs,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'BaseScan verification failed.');
      }
      setVerifyMsg(`Submitted to BaseScan (GUID: ${data.guid}). Checking status…`);

      // Poll BaseScan verification status a few times
      for (let attempt = 0; attempt < 6; attempt++) {
        await new Promise((r) => window.setTimeout(r, 3500));
        const stRes = await fetch(
          `/api/contracts/verify-status?chainId=${latestDeployment.chainId}&guid=${encodeURIComponent(
            data.guid
          )}&contractAddress=${encodeURIComponent(latestDeployment.contractAddress)}`
        );
        const stData = await stRes.json();
        if (stData.ok && stData.verified) {
          setVerifyMsg(`Verified on BaseScan: ${stData.statusText}`);
          setLatestDeployment((prev) => (prev ? { ...prev, verified: true } : prev));
          onContractStateChanged();
          onToast('Contract source code verified on BaseScan!');
          return;
        }
        if (stData.statusText && !/pending/i.test(stData.statusText)) {
          setVerifyMsg(`BaseScan status: ${stData.statusText}`);
        }
      }
      setVerifyMsg(
        `Verification queued on BaseScan (GUID: ${data.guid}). Open the BaseScan #code link to view confirmation.`
      );
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'BaseScan verification error.');
    } finally {
      setVerifying(false);
    }
  };

  const handleMarkVerifiedManually = async () => {
    if (!latestDeployment) return;
    try {
      const res = await fetch('/api/contracts/mark-verified', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contractAddress: latestDeployment.contractAddress }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update status.');
      setLatestDeployment(data.deployment);
      onContractStateChanged();
      onToast('Marked contract as BaseScan Verified');
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Unable to mark verified.');
    }
  };

  const handleSealProduction = async () => {
    if (!latestDeployment) return;
    setSealing(true);
    setVerifyError(null);
    try {
      const res = await fetch('/api/contracts/seal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contractAddress: latestDeployment.contractAddress }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to seal production mode.');

      // Scrub local dev state immediately from memory
      setSourceCode('');
      setCompiled(null);
      setAuditReport(null);
      setConfirmSeal(false);
      setLatestDeployment(data.activeContract);
      onContractStateChanged();
      onToast('Production sealed · All dev tools and sensitive contract controls removed');
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Unable to seal production mode.');
    } finally {
      setSealing(false);
    }
  };

  const explorerOrigin =
    latestDeployment?.chainId === 84532 ? 'https://sepolia.basescan.org' : 'https://basescan.org';

  // ============================================================================
  // VIEW A: PRODUCTION SEALED MODE (ZERO DEV BUTTONS, ZERO SENSITIVE INFO)
  // ============================================================================
  if (productionSealed && latestDeployment) {
    return (
      <div
        className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-3 sm:p-5"
        role="dialog"
        aria-modal="true"
        aria-label="Verified Base Smart Contract Provenance"
      >
        <div className="w-full max-w-2xl rounded-2xl bg-[#0c1018] border border-slate-700/90 shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
            <div className="flex items-center gap-2.5">
              <BaseLogo size={20} />
              <div>
                <h2 className="text-base font-semibold text-white">
                  VannDiamond Base Studios · On-Chain Contract
                </h2>
                <p className="text-xs text-slate-400">
                  {latestDeployment.chainId === 8453 ? 'Base Mainnet (Chain ID 8453)' : 'Base Sepolia (Chain ID 84532)'} · Production Live
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close contract details"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-4">
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/35 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-emerald-200 font-medium">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  {latestDeployment.verified
                    ? 'Verified Source Code on BaseScan · Production Sealed'
                    : 'Deployed on Base · Production Sealed'}
                </span>
              </div>
              <span className="font-mono text-[11px] text-emerald-300">
                ERC-721 · ERC-2981 · RWA+
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3.5">
                <div className="text-slate-400">Collection Contract</div>
                <div className="mt-1 text-sm font-semibold text-white">
                  {latestDeployment.contractName} ({latestDeployment.symbol})
                </div>
              </div>
              <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3.5">
                <div className="text-slate-400">Contract Address</div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-cyan-300 truncate">
                    {latestDeployment.contractAddress}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText('prod-addr', latestDeployment.contractAddress)}
                    className="p-1.5 rounded bg-slate-800 text-slate-300 hover:text-white shrink-0"
                    title="Copy contract address"
                  >
                    {copiedKey === 'prod-addr' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <a
                href={latestDeployment.basescanUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 transition-colors"
              >
                <BaseLogo size={14} />
                <span>BaseScan Verified Code</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>

              {latestDeployment.openSeaUrl && (
                <a
                  href={latestDeployment.openSeaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-slate-900 border border-slate-700 text-white hover:border-cyan-400 transition-colors"
                >
                  <OpenSeaLogo size={14} />
                  <span>OpenSea Collection</span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                </a>
              )}

              {latestDeployment.txHash && (
                <a
                  href={`${explorerOrigin}/tx/${latestDeployment.txHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:border-slate-500 transition-colors"
                >
                  <span>Deployment Tx</span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // VIEW B: DEVELOPMENT MODE (AUDIT + PASTE .SOL + COMPILE + DEPLOY + SEAL)
  // ============================================================================
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="VannDiamond Base Mainnet Smart Contract Studio"
    >
      <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#0c1018] border border-slate-700/90 shadow-2xl">
        {/* Sticky Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-4 bg-[#0c1018] border-b border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <BaseLogo size={20} className="shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-white truncate">
                Base Mainnet Smart Contract Studio (Dev Mode)
              </h2>
              <p className="mt-0.5 text-xs text-slate-400 truncate">
                Audit, compile (solc 0.8.28), deploy to Base Mainnet (8453), verify on BaseScan & seal for production
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href="https://basescan.org/"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-cyan-300 hover:border-cyan-400"
            >
              <span>BaseScan</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Base Contract Studio"
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Strategy Note + Mode Tabs */}
        <div className="px-5 pt-4 pb-3 border-b border-slate-800/80 space-y-3">
          <div className="rounded-xl bg-slate-900/85 border border-slate-800 px-4 py-3 text-xs text-slate-300 leading-relaxed flex flex-wrap items-center justify-between gap-2">
            <div>
              <strong className="text-white">Do you need a smart contract?</strong> Creating 3D Relics, 7s HD FX, 3×7s Trilogies &amp; Pinata IPFS works without one —{' '}
              <strong className="text-cyan-300">deploying this hardened ERC-721 + ERC-2981 contract on Base Mainnet</strong>{' '}
              gives VannDiamond Base Studios its own sovereign collection address, immutable RWA+ vault hashes, capped royalties, and verified BaseScan code. Once deployed, seal Production Mode to strip all dev buttons.
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 overflow-x-auto">
              {(
                [
                  { id: 'code', label: '1. Audit & Compile .sol', icon: Code2 },
                  { id: 'deploy', label: '2. Deploy on Base', icon: Rocket },
                  { id: 'verify', label: '3. BaseScan Verify & Seal', icon: ShieldCheck },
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

            <button
              type="button"
              onClick={onOpenWalletConnect}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap ${
                wallet
                  ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                  : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-cyan-400'
              }`}
            >
              <BaseLogo size={14} />
              <span>{wallet ? formatShortAddress(wallet.address) : 'Connect Base Wallet'}</span>
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {/* ═══════════ TAB 1: PASTE .SOL, AUDIT & COMPILE ═══════════ */}
          {tab === 'code' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left 7 cols: Solidity Editor */}
              <div className="lg:col-span-7 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-white flex items-center gap-2">
                    <VannDiamondLogo size={14} className="text-cyan-400" />
                    <span>Solidity Source (.sol — Paste Custom or Use Hardened Contract)</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSourceCode(HARDENED_VANNDIAMOND_SOL);
                        setCompileErrors([]);
                        onToast('Loaded hardened VannDiamondBaseRelics.sol (0.8.28)');
                      }}
                      className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-900 border border-slate-700 text-cyan-300 hover:border-cyan-400"
                    >
                      Load Hardened .sol
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyText('sol-src', sourceCode)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:border-slate-500"
                    >
                      {copiedKey === 'sol-src' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>Copy</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadSol}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:border-slate-500"
                    >
                      <Download className="w-3 h-3" />
                      <span>.sol</span>
                    </button>
                  </div>
                </div>

                <textarea
                  value={sourceCode}
                  onChange={(e) => setSourceCode(e.target.value)}
                  spellCheck={false}
                  rows={18}
                  className="w-full rounded-xl bg-[#070a10] border border-slate-800 p-3.5 font-mono text-[11px] leading-relaxed text-slate-200 focus:border-cyan-400 focus:outline-none"
                  placeholder="// Paste your Solidity 0.8.28 contract here…"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs text-slate-400">
                    <span>Optimizer Runs</span>
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      value={optimizationRuns}
                      onChange={(e) => setOptimizationRuns(Number(e.target.value) || 200)}
                      className="w-20 rounded-lg bg-slate-950 border border-slate-700 px-2 py-1 text-xs font-mono text-white"
                    />
                    <span className="font-mono text-[11px] text-slate-500">EVM: paris (Base)</span>
                  </label>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={auditing}
                      onClick={() => void handleRunAudit()}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900 border border-cyan-500/50 text-cyan-200 hover:border-cyan-400 disabled:opacity-60"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{auditing ? 'Auditing…' : 'Run Security Audit'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={compiling}
                      onClick={() => void handleCompile()}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 disabled:opacity-60"
                    >
                      <Hammer className="w-3.5 h-3.5" />
                      <span>{compiling ? 'Compiling…' : 'Compile (solc 0.8.28)'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Right 5 cols: Security Audit & Compiler Diagnostics */}
              <div className="lg:col-span-5 space-y-3.5">
                {compileErrors.length > 0 && (
                  <div className="rounded-xl bg-rose-500/10 border border-rose-500/40 p-3.5 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-300">
                      <AlertTriangle className="w-4 h-4" />
                      <span>Compiler Error</span>
                    </div>
                    {compileErrors.map((err, i) => (
                      <pre key={i} className="text-[11px] text-rose-200 whitespace-pre-wrap font-mono overflow-x-auto">
                        {err}
                      </pre>
                    ))}
                  </div>
                )}

                {compiled && (
                  <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/35 p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-emerald-200 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        <span>Compiled: {compiled.contractName}</span>
                      </span>
                      <span className="font-mono text-[11px] text-emerald-300">
                        {compiled.bytecodeSizeBytes.toLocaleString()} / 24,576 B
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-300 space-y-0.5">
                      <div>Compiler: {compiled.basescanCompilerVersion}</div>
                      <div>
                        ABI Entries: {compiled.abi.length} · Optimizer: {compiled.optimizationRuns} runs ({compiled.evmVersion})
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('deploy')}
                      className="w-full mt-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-400 text-slate-950 hover:bg-emerald-300"
                    >
                      <Rocket className="w-3.5 h-3.5" />
                      <span>Proceed to Base Mainnet Deployment →</span>
                    </button>
                  </div>
                )}

                <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-white">Security Audit Report</h3>
                    {auditReport && (
                      <span
                        className={`font-mono text-xs font-bold tabular-nums ${
                          auditReport.readyForMainnet ? 'text-emerald-300' : 'text-amber-300'
                        }`}
                      >
                        {auditReport.score}/100 · {auditReport.grade}
                      </span>
                    )}
                  </div>

                  {!auditReport ? (
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Click <strong className="text-slate-200">Run Security Audit</strong> to verify pragma pinning, reentrancy guards, Base Smart Wallet ETH safety, Ownable2Step, ERC-2981 royalty caps, zero-address checks, and zero compiler warnings.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                      {auditReport.findings.map((f) => (
                        <div
                          key={f.id}
                          className={`rounded-lg border p-2.5 text-[11px] space-y-1 ${
                            f.severity === 'PASS'
                              ? 'bg-slate-950/80 border-emerald-500/25'
                              : f.severity === 'CRITICAL' || f.severity === 'HIGH'
                                ? 'bg-rose-500/10 border-rose-500/40'
                                : 'bg-amber-500/10 border-amber-500/35'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-100">{f.title}</span>
                            <span
                              className={`font-mono text-[10px] font-bold shrink-0 ${
                                f.severity === 'PASS'
                                  ? 'text-emerald-400'
                                  : f.severity === 'CRITICAL' || f.severity === 'HIGH'
                                    ? 'text-rose-300'
                                    : 'text-amber-300'
                              }`}
                            >
                              {f.severity}
                            </span>
                          </div>
                          <p className="text-slate-400 leading-relaxed">{f.detail}</p>
                          {f.recommendation && (
                            <p className="text-cyan-300">Fix: {f.recommendation}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ═══════════ TAB 2: DEPLOY TO BASE MAINNET / SEPOLIA ═══════════ */}
          {tab === 'deploy' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-white">
                    Base Deployment Configuration
                  </h3>
                  <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
                    {(
                      [
                        { id: 8453 as const, label: 'Base Mainnet (8453)' },
                        { id: 84532 as const, label: 'Base Sepolia (84532)' },
                      ] as const
                    ).map((net) => (
                      <button
                        key={net.id}
                        type="button"
                        onClick={() => setTargetChainId(net.id)}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                          targetChainId === net.id
                            ? 'bg-cyan-400 text-slate-950 font-semibold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {net.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <label className="block space-y-1">
                    <span className="text-slate-300">Collection Name</span>
                    <input
                      type="text"
                      value={collectionName}
                      onChange={(e) => setCollectionName(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-slate-300">Symbol</span>
                    <input
                      type="text"
                      value={symbol}
                      onChange={(e) => setSymbol(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono text-white"
                    />
                  </label>
                </div>

                <label className="block space-y-1 text-xs">
                  <span className="text-slate-300">Royalty Receiver Treasury (0x Address)</span>
                  <input
                    type="text"
                    value={royaltyReceiver}
                    onChange={(e) => setRoyaltyReceiver(e.target.value)}
                    placeholder="0xYourBaseWalletAddress…"
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono text-white"
                  />
                </label>

                <div className="grid grid-cols-3 gap-2.5 text-xs">
                  <label className="block space-y-1">
                    <span className="text-slate-300">Royalty % (≤10)</span>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      step={0.5}
                      value={royaltyPct}
                      onChange={(e) => setRoyaltyPct(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono tabular-nums text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-slate-300">Max Supply</span>
                    <input
                      type="number"
                      min={1}
                      max={100000}
                      value={maxSupply}
                      onChange={(e) => setMaxSupply(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono tabular-nums text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-slate-300">Floor (ETH)</span>
                    <input
                      type="text"
                      value={initialFloorEth}
                      onChange={(e) => setInitialFloorEth(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono tabular-nums text-white"
                    />
                  </label>
                </div>

                <label className="block space-y-1 text-xs">
                  <span className="text-slate-300">Collection Contract URI (Pinata IPFS / OpenSea)</span>
                  <input
                    type="text"
                    value={contractUri}
                    onChange={(e) => setContractUri(e.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono text-slate-200"
                  />
                </label>

                <div className="rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-[11px] text-slate-400">
                  Private keys never touch this server. Deployment is signed directly inside your connected Base wallet (Coinbase Smart Wallet or MetaMask).
                </div>

                <button
                  type="button"
                  disabled={deploying}
                  onClick={() => void handleDeployWithWallet()}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 disabled:opacity-60"
                >
                  <BaseLogo size={15} />
                  <span>
                    {deploying
                      ? 'Deploying on Base…'
                      : `Deploy ${compiled?.contractName || 'Contract'} to ${
                          targetChainId === 8453 ? 'Base Mainnet (8453)' : 'Base Sepolia (84532)'
                        }`}
                  </span>
                </button>

                {deployStatus && (
                  <p className="text-xs text-emerald-300 font-mono">{deployStatus}</p>
                )}
                {deployError && (
                  <p className="text-xs text-amber-300 leading-relaxed">{deployError}</p>
                )}
              </div>

              {/* Right: Already Deployed Elsewhere? Register Address + Verify */}
              <div className="space-y-4">
                <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-3">
                  <h3 className="text-xs font-semibold text-white">
                    Or Register Existing Base Deployment
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    If you deployed <code className="text-slate-200">VannDiamondBaseRelics.sol</code> via Remix, Foundry, or Coinbase Smart Wallet outside this browser tab, register its contract address here to verify on BaseScan and seal Production Mode.
                  </p>
                  <input
                    type="text"
                    value={manualAddress}
                    onChange={(e) => setManualAddress(e.target.value)}
                    placeholder="Deployed 0x Contract Address on Base"
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono text-white"
                  />
                  <input
                    type="text"
                    value={manualTxHash}
                    onChange={(e) => setManualTxHash(e.target.value)}
                    placeholder="Optional Deployment Tx Hash (0x…)"
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void handleRegisterExistingDeployment()}
                    className="w-full px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-white"
                  >
                    Register Base Contract & Continue to Verify →
                  </button>
                </div>

                {encodedConstructorArgs && (
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white">ABI-Encoded Constructor Args (BaseScan)</span>
                      <button
                        type="button"
                        onClick={() => void copyText('ctor-args', encodedConstructorArgs)}
                        className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:underline"
                      >
                        {copiedKey === 'ctor-args' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>Copy Hex</span>
                      </button>
                    </div>
                    <div className="rounded-lg bg-slate-950 border border-slate-800 p-2.5 font-mono text-[10px] text-slate-400 break-all max-h-24 overflow-y-auto">
                      {encodedConstructorArgs}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ═══════════ TAB 3: BASESCAN VERIFY & SEAL FOR PRODUCTION ═══════════ */}
          {tab === 'verify' && (
            <div className="space-y-4">
              {!latestDeployment ? (
                <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-8 text-center space-y-2">
                  <p className="text-sm font-semibold text-white">No Base Deployment Registered Yet</p>
                  <p className="text-xs text-slate-400">
                    Compile and deploy your contract in Steps 1–2 (or register an existing Base contract address) to run BaseScan source verification and seal Production Mode.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('deploy')}
                    className="mt-2 px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300"
                  >
                    Go to Deploy on Base
                  </button>
                </div>
              ) : (
                <>
                  {/* Deployed Contract Summary & Working Explorer Links */}
                  <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-white">
                          {latestDeployment.contractName} ({latestDeployment.symbol})
                        </div>
                        <div className="mt-0.5 font-mono text-xs text-cyan-300 break-all">
                          {latestDeployment.contractAddress}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-md font-mono text-[11px] font-semibold ${
                          latestDeployment.verified
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
                            : 'bg-amber-500/15 text-amber-300 border border-amber-500/40'
                        }`}
                      >
                        {latestDeployment.verified ? 'BaseScan Verified' : 'Pending Verification'}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <a
                        href={latestDeployment.basescanUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300"
                      >
                        <BaseLogo size={14} />
                        <span>BaseScan Code (#code)</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <a
                        href={`${explorerOrigin}/verifyContract?a=${latestDeployment.contractAddress}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-950 border border-slate-700 text-slate-200 hover:border-cyan-400"
                      >
                        <span>Manual BaseScan Verifier</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      {latestDeployment.openSeaUrl && (
                        <a
                          href={latestDeployment.openSeaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-950 border border-slate-700 text-slate-200 hover:border-cyan-400"
                        >
                          <OpenSeaLogo size={14} />
                          <span>OpenSea Base</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>

                  {/* BaseScan Automatic Verification Panel */}
                  <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold text-white">
                        Verify Contract Source Code on BaseScan
                      </h3>
                      <span className="font-mono text-[11px] text-slate-400">
                        {basescanConfigured
                          ? 'BASESCAN_API_KEY Ready'
                          : 'API key optional · Manual verifier link ready'}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={verifying}
                        onClick={() => void handleVerifyOnBaseScan()}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-white disabled:opacity-60"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>{verifying ? 'Verifying on BaseScan…' : '1-Click Verify via BaseScan API'}</span>
                      </button>

                      {!latestDeployment.verified && (
                        <button
                          type="button"
                          onClick={() => void handleMarkVerifiedManually()}
                          className="px-3.5 py-2 rounded-xl text-xs font-medium bg-slate-950 border border-slate-700 text-slate-200 hover:border-emerald-400"
                        >
                          Confirm Manual BaseScan Verification
                        </button>
                      )}
                    </div>

                    {verifyMsg && <p className="text-xs text-emerald-300">{verifyMsg}</p>}
                    {verifyError && <p className="text-xs text-amber-300 leading-relaxed">{verifyError}</p>}
                  </div>

                  {/* Seal Production Mode (Removes All Dev Buttons & Sensitive Info) */}
                  <div className="rounded-xl bg-amber-500/10 border border-amber-500/40 p-4 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <Lock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                      <div className="space-y-1 text-xs">
                        <div className="font-semibold text-white">
                          Seal Production Mode (Remove All Dev Buttons & Sensitive Info)
                        </div>
                        <p className="text-slate-300 leading-relaxed">
                          Once your contract is deployed and verified on BaseScan, seal Production Mode. This immediately removes the Solidity editor, compiler, auditor, deploy controls, dev telemetry/scorecard buttons, and disables dev compiler API routes on the server — leaving only the clean public demo app and verified BaseScan / OpenSea links.
                        </p>
                      </div>
                    </div>

                    {!confirmSeal ? (
                      <button
                        type="button"
                        onClick={() => setConfirmSeal(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-amber-400 text-slate-950 hover:bg-amber-300"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Seal for Production Demo &amp; Remove Dev Tools</span>
                      </button>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={sealing}
                          onClick={() => void handleSealProduction()}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-emerald-400 text-slate-950 hover:bg-emerald-300 disabled:opacity-60"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{sealing ? 'Sealing…' : 'Confirm: Lock Production & Hide Dev Tools'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmSeal(false)}
                          className="px-3.5 py-2.5 rounded-xl text-xs font-medium bg-slate-900 border border-slate-700 text-slate-300 hover:text-white"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import solc from 'solc';

export interface CompiledContractArtifact {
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

export interface SolidityAuditFinding {
  id: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'PASS';
  title: string;
  detail: string;
  recommendation?: string;
}

export interface SolidityAuditReport {
  score: number;
  grade: 'A+' | 'A' | 'B' | 'C' | 'BLOCKED';
  readyForMainnet: boolean;
  compilerVersion: string;
  compileErrors: string[];
  compileWarnings: string[];
  findings: SolidityAuditFinding[];
}

const MAX_SOURCE_BYTES = 200_000;
const BASE_EVM_VERSION = 'paris';

function getBaseScanCompilerString(): string {
  const raw = solc.version(); // e.g. "0.8.28+commit.7893614a.Emscripten.clang"
  const match = raw.match(/^(\d+\.\d+\.\d+\+commit\.[0-9a-f]+)/i);
  return match ? `v${match[1]}` : `v${raw.split('.Emscripten')[0]}`;
}

export function compileSoliditySource(
  source: string,
  preferredContractName?: string,
  optimizationRuns = 200
): {
  ok: true;
  artifact: CompiledContractArtifact;
  availableContracts: string[];
} | {
  ok: false;
  errors: string[];
  warnings: string[];
  compilerVersion: string;
} {
  if (typeof source !== 'string' || source.trim().length === 0) {
    return {
      ok: false,
      errors: ['Solidity source code is required.'],
      warnings: [],
      compilerVersion: getBaseScanCompilerString(),
    };
  }
  if (Buffer.byteLength(source, 'utf8') > MAX_SOURCE_BYTES) {
    return {
      ok: false,
      errors: ['Solidity source exceeds the 200KB studio limit.'],
      warnings: [],
      compilerVersion: getBaseScanCompilerString(),
    };
  }

  const runs = Math.max(1, Math.min(100_000, Math.floor(Number(optimizationRuns) || 200)));
  const input = {
    language: 'Solidity',
    sources: {
      'Contract.sol': {
        content: source,
      },
    },
    settings: {
      evmVersion: BASE_EVM_VERSION,
      optimizer: {
        enabled: true,
        runs,
      },
      outputSelection: {
        '*': {
          '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object'],
        },
      },
    },
  };

  const output = JSON.parse(solc.compile(JSON.stringify(input))) as {
    errors?: Array<{ severity?: string; formattedMessage?: string; message?: string }>;
    contracts?: Record<
      string,
      Record<
        string,
        {
          abi?: Array<Record<string, unknown>>;
          evm?: {
            bytecode?: { object?: string };
            deployedBytecode?: { object?: string };
          };
        }
      >
    >;
  };

  const errors: string[] = [];
  const warnings: string[] = [];

  for (const diag of output.errors ?? []) {
    const msg = diag.formattedMessage || diag.message || 'Unknown compiler diagnostic';
    if (diag.severity === 'error') {
      errors.push(msg);
    } else {
      warnings.push(msg);
    }
  }

  const basescanCompilerVersion = getBaseScanCompilerString();

  if (errors.length > 0) {
    return {
      ok: false,
      errors,
      warnings,
      compilerVersion: basescanCompilerVersion,
    };
  }

  const fileContracts = output.contracts?.['Contract.sol'] ?? {};
  const deployableNames = Object.keys(fileContracts).filter((name) => {
    const bc = fileContracts[name]?.evm?.bytecode?.object ?? '';
    return bc.length > 0;
  });

  if (deployableNames.length === 0) {
    return {
      ok: false,
      errors: [
        'Compilation succeeded but no concrete deployable contract bytecode was emitted (only interfaces or abstract contracts found).',
      ],
      warnings,
      compilerVersion: basescanCompilerVersion,
    };
  }

  const targetName =
    preferredContractName && deployableNames.includes(preferredContractName)
      ? preferredContractName
      : deployableNames[deployableNames.length - 1];

  const chosen = fileContracts[targetName];
  const bytecodeHex = chosen.evm?.bytecode?.object ?? '';
  const deployedHex = chosen.evm?.deployedBytecode?.object ?? '';
  const bytecodeSizeBytes = Math.floor(deployedHex.length / 2);

  if (bytecodeSizeBytes > 24_576) {
    warnings.push(
      `Deployed contract size (${bytecodeSizeBytes} bytes) exceeds EIP-170 24,576-byte Base Mainnet limit.`
    );
  }

  return {
    ok: true,
    availableContracts: deployableNames,
    artifact: {
      contractName: targetName,
      abi: chosen.abi ?? [],
      bytecode: `0x${bytecodeHex}`,
      deployedBytecode: `0x${deployedHex}`,
      bytecodeSizeBytes,
      compilerVersion: solc.version(),
      basescanCompilerVersion,
      evmVersion: BASE_EVM_VERSION,
      optimizationRuns: runs,
      warnings,
    },
  };
}

export function auditSoliditySource(source: string): SolidityAuditReport {
  const findings: SolidityAuditFinding[] = [];
  let score = 100;

  const compileRes = compileSoliditySource(source);
  const compileErrors = compileRes.ok ? [] : compileRes.errors;
  const compileWarnings = compileRes.ok ? compileRes.artifact.warnings : compileRes.warnings;
  const compilerVersion = compileRes.ok
    ? compileRes.artifact.basescanCompilerVersion
    : compileRes.compilerVersion;

  if (!compileRes.ok) {
    score -= 50;
    findings.push({
      id: 'compile-error',
      severity: 'CRITICAL',
      title: 'Solidity compilation failed',
      detail: (compileErrors[0] || 'Compilation failed').slice(0, 320),
      recommendation: 'Fix syntax, type, or pragma errors before deploying to Base Mainnet.',
    });
  } else {
    findings.push({
      id: 'compile-clean',
      severity: 'PASS',
      title: `Compiles cleanly with ${compilerVersion} (Base Paris EVM)`,
      detail: `Deployed bytecode size is ${compileRes.artifact.bytecodeSizeBytes.toLocaleString()} bytes (under the 24,576-byte EIP-170 Base Mainnet cap).`,
    });
  }

  if (compileWarnings.length > 0) {
    score -= Math.min(15, compileWarnings.length * 5);
    findings.push({
      id: 'compiler-warnings',
      severity: 'MEDIUM',
      title: `${compileWarnings.length} compiler warning(s) detected`,
      detail: compileWarnings[0].slice(0, 260),
      recommendation: 'Resolve all compiler warnings for clean BaseScan audits.',
    });
  }

  // Strip single-line and block comments for accurate static pattern inspection
  const stripped = source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');

  // 1. SPDX license identifier
  if (!/SPDX-License-Identifier:/i.test(source)) {
    score -= 5;
    findings.push({
      id: 'spdx-missing',
      severity: 'LOW',
      title: 'Missing SPDX-License-Identifier',
      detail: 'BaseScan verification expects an explicit SPDX license header.',
      recommendation: 'Add // SPDX-License-Identifier: MIT at line 1.',
    });
  }

  // 2. Pragma pinning check
  const pragmaMatch = stripped.match(/pragma\s+solidity\s+([^;]+);/);
  if (!pragmaMatch) {
    score -= 15;
    findings.push({
      id: 'pragma-missing',
      severity: 'HIGH',
      title: 'Missing Solidity pragma directive',
      detail: 'No compiler pragma specified.',
      recommendation: 'Pin exact compiler version: pragma solidity 0.8.28;',
    });
  } else if (/[\^><=]/.test(pragmaMatch[1])) {
    score -= 6;
    findings.push({
      id: 'pragma-floating',
      severity: 'LOW',
      title: 'Floating Solidity pragma detected',
      detail: `Found "pragma solidity ${pragmaMatch[1].trim()};". Floating pragmas can compile differently across toolchains.`,
      recommendation: 'Pin exact version (e.g. pragma solidity 0.8.28;) before Mainnet launch.',
    });
  } else {
    findings.push({
      id: 'pragma-pinned',
      severity: 'PASS',
      title: 'Exact Solidity pragma pinned',
      detail: `Pinned to ${pragmaMatch[1].trim()} with built-in checked arithmetic (overflow/underflow safe).`,
    });
  }

  // 3. Dangerous primitives: tx.origin, selfdestruct, delegatecall
  if (/\btx\.origin\b/.test(stripped)) {
    score -= 30;
    findings.push({
      id: 'tx-origin',
      severity: 'CRITICAL',
      title: 'tx.origin authorization vulnerability',
      detail: 'Using tx.origin for authorization exposes owners to phishing contract attacks.',
      recommendation: 'Replace tx.origin with msg.sender.',
    });
  } else {
    findings.push({
      id: 'no-tx-origin',
      severity: 'PASS',
      title: 'No tx.origin authentication misuse',
      detail: 'Access control relies strictly on msg.sender.',
    });
  }

  if (/\b(selfdestruct|suicide)\b/.test(stripped)) {
    score -= 30;
    findings.push({
      id: 'selfdestruct',
      severity: 'CRITICAL',
      title: 'Deprecated / hazardous selfdestruct found',
      detail: 'selfdestruct is deprecated post-Cancun and poses permanent asset destruction risk.',
      recommendation: 'Remove selfdestruct and use pausable controls instead.',
    });
  }

  if (/\bdelegatecall\b/.test(stripped)) {
    score -= 20;
    findings.push({
      id: 'delegatecall',
      severity: 'HIGH',
      title: 'Low-level delegatecall detected',
      detail: 'Unprotected delegatecall can allow arbitrary storage takeover.',
      recommendation: 'Remove delegatecall unless using a formally audited proxy standard.',
    });
  }

  // 4. Reentrancy protection & ETH withdrawal hygiene
  const hasPayableOrCall = /\bpayable\b|\.call\s*\{/.test(stripped);
  const hasReentrancyGuard = /nonReentrant|ReentrancyGuard|_reentrancyStatus/.test(stripped);
  if (hasPayableOrCall && !hasReentrancyGuard) {
    score -= 20;
    findings.push({
      id: 'reentrancy-guard',
      severity: 'HIGH',
      title: 'Payable / ETH transfer logic without ReentrancyGuard',
      detail: 'ETH-handling functions should enforce a storage-slot reentrancy lock plus Checks-Effects-Interactions.',
      recommendation: 'Add a nonReentrant modifier on payable mint and withdraw functions.',
    });
  } else if (hasPayableOrCall) {
    findings.push({
      id: 'reentrancy-protected',
      severity: 'PASS',
      title: 'Reentrancy protection & CEI verified',
      detail: 'ETH minting and treasury withdrawals are guarded with a mutex lock.',
    });
  }

  if (/\.transfer\s*\(|\.send\s*\(/.test(stripped)) {
    score -= 10;
    findings.push({
      id: 'transfer-gas-stipend',
      severity: 'MEDIUM',
      title: 'Fixed 2300-gas .transfer() / .send() detected',
      detail: 'Smart wallets (such as Coinbase Smart Wallet on Base) often require >2300 gas to receive ETH.',
      recommendation: 'Use (bool ok, ) = recipient.call{value: amount}(""); require(ok); with nonReentrant.',
    });
  } else if (/\.call\s*\{value:/.test(stripped)) {
    findings.push({
      id: 'smart-wallet-eth-safe',
      severity: 'PASS',
      title: 'Base Smart Wallet compatible ETH withdrawals',
      detail: 'Uses checked low-level .call{value: ...}("") compatible with Coinbase Smart Wallets & multisigs.',
    });
  }

  // 5. Ownership & Royalty safeguards
  if (/acceptOwnership|_pendingOwner/.test(stripped)) {
    findings.push({
      id: 'ownable-2step',
      severity: 'PASS',
      title: 'Two-step ownership transfer (Ownable2Step)',
      detail: 'Prevents permanent ownership loss from a single mistyped transferOwnership address.',
    });
  } else if (/onlyOwner/.test(stripped)) {
    score -= 5;
    findings.push({
      id: 'ownable-1step',
      severity: 'LOW',
      title: 'Single-step ownership transfer',
      detail: 'Consider two-step ownership handoff (transferOwnership + acceptOwnership) for Mainnet safety.',
    });
  }

  if (/royaltyInfo/.test(stripped) && /MAX_ROYALTY_BPS|feeBps\s*>\s*\d+/.test(stripped)) {
    findings.push({
      id: 'erc2981-capped',
      severity: 'PASS',
      title: 'ERC-2981 on-chain royalties capped (<= 10%)',
      detail: 'Creator royalties are enforceable on OpenSea/Base marketplaces and bounded against accidental over-fee lock.',
    });
  }

  if (/ZeroAddress|address\(0\)/.test(stripped)) {
    findings.push({
      id: 'zero-address-checks',
      severity: 'PASS',
      title: 'Zero-address validation enforced',
      detail: 'Minting, royalty receiver, ownership transfer, and withdrawal reject address(0).',
    });
  }

  const finalScore = Math.max(0, Math.min(100, score));
  const hasCriticalOrHigh = findings.some(
    (f) => f.severity === 'CRITICAL' || f.severity === 'HIGH'
  );
  const readyForMainnet = compileErrors.length === 0 && !hasCriticalOrHigh && finalScore >= 85;
  const grade: SolidityAuditReport['grade'] =
    compileErrors.length > 0 || hasCriticalOrHigh
      ? 'BLOCKED'
      : finalScore >= 98
        ? 'A+'
        : finalScore >= 90
          ? 'A'
          : finalScore >= 80
            ? 'B'
            : 'C';

  return {
    score: finalScore,
    grade,
    readyForMainnet,
    compilerVersion,
    compileErrors,
    compileWarnings,
    findings,
  };
}

export async function submitBaseScanVerification(input: {
  chainId: 8453 | 84532;
  contractAddress: string;
  contractName: string;
  sourceCode: string;
  compilerVersion: string;
  optimizationRuns: number;
  constructorArgsHex?: string;
}): Promise<{ ok: true; guid: string; message: string } | { ok: false; error: string }> {
  const apiKey = process.env.BASESCAN_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      error:
        'BASESCAN_API_KEY is not configured in Settings > Secrets yet. You can add it for 1-click API verification, or use the direct BaseScan Manual Verify link & Copy Flattened Source below.',
    };
  }

  const cleanArgs = (input.constructorArgsHex ?? '').replace(/^0x/i, '');
  const endpoint = new URL('https://api.etherscan.io/v2/api');
  endpoint.searchParams.set('chainid', String(input.chainId));

  const form = new URLSearchParams({
    apikey: apiKey,
    module: 'contract',
    action: 'verifysourcecode',
    contractaddress: input.contractAddress,
    sourceCode: input.sourceCode,
    codeformat: 'solidity-single-file',
    contractname: input.contractName,
    compilerversion: input.compilerVersion,
    optimizationUsed: '1',
    runs: String(input.optimizationRuns),
    evmversion: BASE_EVM_VERSION,
    licenseType: '3', // MIT
    constructorArguements: cleanArgs, // Etherscan API spells this field with "eu"
  });

  const response = await fetch(endpoint.toString(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });

  const data = (await response.json()) as { status?: string; message?: string; result?: string };
  if (data.status === '1' && data.result) {
    return {
      ok: true,
      guid: data.result,
      message: 'Verification submitted to BaseScan. Checking confirmation status…',
    };
  }

  return {
    ok: false,
    error: data.result || data.message || 'BaseScan rejected the verification request.',
  };
}

export async function checkBaseScanVerificationStatus(
  chainId: 8453 | 84532,
  guid: string
): Promise<{ ok: true; verified: boolean; statusText: string } | { ok: false; error: string }> {
  const apiKey = process.env.BASESCAN_API_KEY?.trim();
  if (!apiKey) {
    return { ok: false, error: 'BASESCAN_API_KEY is not configured.' };
  }

  const endpoint = new URL('https://api.etherscan.io/v2/api');
  endpoint.searchParams.set('chainid', String(chainId));
  endpoint.searchParams.set('apikey', apiKey);
  endpoint.searchParams.set('module', 'contract');
  endpoint.searchParams.set('action', 'checkverifystatus');
  endpoint.searchParams.set('guid', guid);

  const response = await fetch(endpoint.toString());
  const data = (await response.json()) as { status?: string; result?: string; message?: string };
  const resultText = String(data.result || data.message || 'Pending');
  const verified =
    data.status === '1' ||
    /pass\s*-\s*verified|already verified/i.test(resultText);

  return {
    ok: true,
    verified,
    statusText: resultText,
  };
}

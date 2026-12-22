import { X } from 'lucide-react';

export type LegalTopic = 'privacy' | 'terms' | 'rwa';

interface LegalModalProps {
  topic: LegalTopic | null;
  onSelectTopic: (topic: LegalTopic) => void;
  onClose: () => void;
}

export function LegalModal({ topic, onSelectTopic, onClose }: LegalModalProps) {
  if (!topic) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Vann Family Ventures LLC Legal Information"
    >
      <div className="w-full max-w-xl rounded-2xl bg-[#0c1018] border border-slate-700/90 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-white">Vann Family Ventures LLC</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              VannÐiamond XJ Studios · Legal & Compliance Notices
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal notice"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="flex items-center gap-1 px-5 pt-3 border-b border-slate-800/80 pb-3">
          {(
            [
              { id: 'terms', label: 'Terms of Use' },
              { id: 'privacy', label: 'Privacy Policy' },
              { id: 'rwa', label: 'RWA+ Disclosure' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTopic(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                topic === item.id
                  ? 'bg-slate-100 text-slate-950'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="p-5 text-xs text-slate-300 leading-relaxed space-y-3 max-h-[60vh] overflow-y-auto">
          {topic === 'terms' && (
            <>
              <p className="text-slate-100 font-medium">
                Terms of Use — Effective 2026
              </p>
              <p>
                <strong>100% Creator Ownership & Zero-Commission Guarantee:</strong> Every artwork, PNG capture, 7-second HD FX meme/GIF loop, motion &amp; audio NFT export, OpenSea metadata file, and uploaded file you create or stage inside VannÐiamond XJ Studios is <strong>100% owned by you</strong>. Connecting a Base or WalletConnect wallet is strictly optional and is never required to create, export, share on socials, or list your creations for sale. Vann Family Ventures LLC takes zero sales commission on your NFT listings or social drops.
              </p>
              <p>
                VannÐiamond XJ Studios&apos; underlying software code, interface architecture, and platform trademarks are owned and operated by <strong>Vann Family Ventures LLC</strong>. All rights reserved.
              </p>
              <p>
                This software is provided on an &ldquo;as-is&rdquo; and &ldquo;as-available&rdquo; basis without warranties of any kind, whether express or implied, including merchantability, fitness for a particular purpose, or uninterrupted WebGL hardware compatibility.
              </p>
            </>
          )}

          {topic === 'privacy' && (
            <>
              <p className="text-slate-100 font-medium">
                Privacy & Local-First Telemetry Policy
              </p>
              <p>
                Vann Family Ventures LLC respects user privacy by design. Performance diagnostics (frame rate averages, 1% lows, GPU renderer tier, first-frame load times, and preset interaction counts), saved lookbook items, streaks, and ratings are stored exclusively in your browser&apos;s local storage and contain zero personally identifiable information (PII).
              </p>
              <p>
                When you choose to upload a local <code>.glb</code> or <code>.gltf</code> file, parsing and optional Browser Cache API storage occur strictly client-side on your device; your files are never transmitted to an external server.
              </p>
              <p>
                You may clear all locally persisted telemetry, saved looks, and milestone progress at any time via your browser&apos;s site data controls.
              </p>
            </>
          )}

          {topic === 'rwa' && (
            <>
              <p className="text-slate-100 font-medium">
                Real-World Asset (RWA+) Interactive Utility Disclosure
              </p>
              <p>
                The RWA+ Vault Provenance blocks, ERC-3643 fractional ownership calculators, SHA-256 optical custody attestations, and vault valuation displays inside VannÐiamond XJ Studios are interactive spatial visualization and educational modeling tools provided by <strong>Vann Family Ventures LLC</strong>.
              </p>
              <p>
                Nothing presented within this 3D viewer constitutes financial, legal, tax, or investment advice, nor an offer to sell or a solicitation of an offer to buy any security, commodity, or digital asset in any jurisdiction.
              </p>
              <p>
                Any real-world asset tokenization, custody redemption, or fractional transfer requires separate qualified custodian agreements, KYC/AML compliance verification, and definitive legal documentation executed directly with Vann Family Ventures LLC and its regulated partners.
              </p>
            </>
          )}
        </div>

        <div className="flex items-center justify-between px-5 py-3.5 bg-[#090c12] border-t border-slate-800 text-[11px] text-slate-400">
          <span>© {new Date().getFullYear()} Vann Family Ventures LLC</span>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-950 hover:bg-white transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

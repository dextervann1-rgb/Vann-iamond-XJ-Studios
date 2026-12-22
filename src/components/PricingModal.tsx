import { useState } from 'react';
import { Check, Crown, ShieldCheck, Sparkles, X } from 'lucide-react';

export type StudioPlanId = 'free' | 'pro' | 'sovereign';

interface PricingModalProps {
  open: boolean;
  activePlan: StudioPlanId;
  onSelectPlan: (plan: StudioPlanId) => void;
  onClose: () => void;
}

export function PricingModal({
  open,
  activePlan,
  onSelectPlan,
  onClose,
}: PricingModalProps) {
  const [billing, setBilling] = useState<'monthly' | 'annual'>('annual');

  if (!open) return null;

  const proPrice = billing === 'annual' ? '$7' : '$9';
  const proSub =
    billing === 'annual' ? 'billed $84/year · Save 22%' : 'billed monthly · cancel anytime';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="VannÐiamond XJ Studios Fair Value Plans"
    >
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#0c1018] border border-slate-700/90 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-[#0c1018] border-b border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-white">
              Fair Creator Plans · 100% Creator-Owned
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Vann Family Ventures LLC · Zero commission on your NFT sales · No wallet required to create or list
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close pricing plans"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Ownership Promise & Billing Switch */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-900/80 border border-slate-800 px-4 py-3">
            <div className="flex items-center gap-2.5 text-xs text-slate-200">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                You own 100% of every 3D capture, 7s HD FX loop, audio track, and NFT you create here.
              </span>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-950 border border-slate-800">
              <button
                type="button"
                onClick={() => setBilling('monthly')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  billing === 'monthly'
                    ? 'bg-slate-100 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBilling('annual')}
                className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                  billing === 'annual'
                    ? 'bg-slate-100 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Annual (Save 22%)
              </button>
            </div>
          </div>

          {/* 3 Fair-Price Value Tiers */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
            {/* Tier 1: Creator Free */}
            <div
              className={`rounded-2xl border p-5 flex flex-col justify-between ${
                activePlan === 'free'
                  ? 'bg-slate-900/95 border-cyan-400/70'
                  : 'bg-slate-900/60 border-slate-800'
              }`}
            >
              <div>
                <div className="text-xs text-slate-400">Start Creating Free</div>
                <h3 className="mt-1 text-base font-semibold text-white">Creator Free</h3>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-3xl font-bold font-mono tabular-nums text-white">$0</span>
                  <span className="text-xs text-slate-400">/ forever</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  No credit card · No wallet required
                </p>

                <ul className="mt-5 space-y-2.5 text-xs text-slate-300">
                  {[
                    'Full 3D Relic viewer & 4 XR Spatial Blocks',
                    '5 lighting stories + 7s HD FX Meme-GIF loops',
                    'Upload & list NFTs with OpenSea/Base JSON',
                    '0% studio sales commission · 100% yours',
                    'Personal Creative Screensaver (Motion + Sound)',
                    'Earn Sovereign & Relic 004/005 via milestones',
                  ].map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-cyan-400 mt-0.5 shrink-0" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => onSelectPlan('free')}
                className={`mt-6 w-full py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                  activePlan === 'free'
                    ? 'bg-slate-800 text-cyan-300 border border-cyan-400/40'
                    : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
                }`}
              >
                {activePlan === 'free' ? 'Current Plan' : 'Switch to Creator Free'}
              </button>
            </div>

            {/* Tier 2: Studio Pro (Best Value) */}
            <div
              className={`rounded-2xl border p-5 flex flex-col justify-between ${
                activePlan === 'pro'
                  ? 'bg-slate-900/95 border-cyan-400'
                  : 'bg-[#101624] border-cyan-500/50'
              }`}
            >
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-cyan-300 font-medium">Most Popular</span>
                  <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
                </div>
                <h3 className="mt-1 text-base font-semibold text-white">Studio Pro</h3>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-3xl font-bold font-mono tabular-nums text-white">
                    {proPrice}
                  </span>
                  <span className="text-xs text-slate-400">/ month</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">{proSub}</p>

                <ul className="mt-5 space-y-2.5 text-xs text-slate-200">
                  {[
                    'Everything in Creator Free',
                    'Watermark-free 4K PNG & 7s HD FX exports',
                    'Full Meme-GIF Typography & Emoji FX packs',
                    'Lossless .WAV generative audio mastering',
                    'Unlimited Lookbook & NFT Listing slots',
                    'Base Smart Wallet & WalletConnect royalty sync',
                  ].map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-cyan-400 mt-0.5 shrink-0" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => onSelectPlan('pro')}
                className={`mt-6 w-full py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                  activePlan === 'pro'
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/50'
                    : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                }`}
              >
                {activePlan === 'pro' ? 'Studio Pro Active' : 'Activate Studio Pro Preview'}
              </button>
            </div>

            {/* Tier 3: Vault Sovereign Pass (One-Time Lifetime Fair Value) */}
            <div
              className={`rounded-2xl border p-5 flex flex-col justify-between ${
                activePlan === 'sovereign'
                  ? 'bg-slate-900/95 border-amber-400'
                  : 'bg-slate-900/75 border-amber-500/35'
              }`}
            >
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-amber-300 font-medium">One-Time Founder Pass</span>
                  <Crown className="w-3.5 h-3.5 text-amber-300" />
                </div>
                <h3 className="mt-1 text-base font-semibold text-white">Vault Sovereign</h3>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="text-3xl font-bold font-mono tabular-nums text-white">$29</span>
                  <span className="text-xs text-slate-400">once · lifetime</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Pay once, own Pro tools forever · Zero subscription
                </p>

                <ul className="mt-5 space-y-2.5 text-xs text-slate-200">
                  {[
                    'Every Studio Pro feature forever (no renewal)',
                    'Instant unlock of Sovereign lighting & Relic 004–005',
                    'Commercial rights certificate (Vann Family Ventures LLC)',
                    'Priority local .GLB vault caching & presets',
                    'Direct Base & OpenSea batch metadata export',
                    'Founding Collector badge on your studio profile',
                  ].map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-amber-300 mt-0.5 shrink-0" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => onSelectPlan('sovereign')}
                className={`mt-6 w-full py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                  activePlan === 'sovereign'
                    ? 'bg-amber-400/20 text-amber-200 border border-amber-400/50'
                    : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                }`}
              >
                {activePlan === 'sovereign'
                  ? 'Vault Sovereign Active'
                  : 'Unlock Vault Sovereign Preview'}
              </button>
            </div>
          </div>

          <p className="text-[11px] text-slate-400 text-center">
            Transparent creator monetization by Vann Family Ventures LLC. Pay via card or Base USDC when billing goes live — preview any tier right now with full ownership of your exports.
          </p>
        </div>
      </div>
    </div>
  );
}

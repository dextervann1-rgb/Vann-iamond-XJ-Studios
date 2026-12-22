import { useState } from 'react';
import {
  Award,
  BookmarkPlus,
  Check,
  Flame,
  Link2,
  Play,
  Trash2,
  X,
} from 'lucide-react';
import { PRESETS } from '../data/presets';
import {
  computeCollectorRank,
  DailyChallenge,
  MilestoneItem,
  RetentionState,
  SavedLookEntry,
} from '../lib/retention';

interface MilestonesModalProps {
  open: boolean;
  retention: RetentionState;
  milestones: MilestoneItem[];
  dailyChallenge: DailyChallenge;
  lookbook: SavedLookEntry[];
  onClose: () => void;
  onSaveLookToLookbook: (name: string) => void;
  onApplyLookbookEntry: (entry: SavedLookEntry) => void;
  onShareLookbookEntry: (entry: SavedLookEntry) => void;
  onDeleteLookbookEntry: (id: string) => void;
}

export function MilestonesModal({
  open,
  retention,
  milestones,
  dailyChallenge,
  lookbook,
  onClose,
  onSaveLookToLookbook,
  onApplyLookbookEntry,
  onShareLookbookEntry,
  onDeleteLookbookEntry,
}: MilestonesModalProps) {
  const [lookName, setLookName] = useState('');

  if (!open) return null;

  const rank = computeCollectorRank(
    milestones,
    retention.completedChallengeDates.length
  );
  const unlockedCount = milestones.filter((m) => m.unlocked).length;
  const rankProgress = rank.nextRankXp
    ? Math.min(100, Math.round((rank.xp / rank.nextRankXp) * 100))
    : 100;

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveLookToLookbook(lookName);
    setLookName('');
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Collector Milestones and Studio Lookbook"
    >
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#0c1018] border border-slate-700/90 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-[#0c1018] border-b border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-white">
              Collector Milestones & Saved Lookbook
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              VannÐiamond XJ Studios · Unlock vault specimens, collector presets, and personal lighting looks
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close milestones"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-6">
          {/* Top Progression Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Collector Rank</span>
                <span className="font-mono tabular-nums text-cyan-300">{rank.xp} XP</span>
              </div>
              <div className="mt-1 text-lg font-semibold text-white">{rank.title}</div>
              <div className="mt-2.5 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-cyan-400 transition-all duration-300"
                  style={{ width: `${rankProgress}%` }}
                />
              </div>
              <div className="mt-1.5 text-[11px] text-slate-400">
                {rank.nextRankTitle && rank.nextRankXp
                  ? `${rank.nextRankXp - rank.xp} XP to ${rank.nextRankTitle}`
                  : 'Highest vault tier achieved'}
              </div>
            </div>

            <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Vault Return Streak</span>
                <Flame className="w-4 h-4 text-amber-400" />
              </div>
              <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-white">
                {retention.currentStreak}{' '}
                <span className="text-xs font-sans font-normal text-slate-400">
                  {retention.currentStreak === 1 ? 'day active' : 'days running'}
                </span>
              </div>
              <div className="mt-2 text-[11px] text-slate-400">
                Best streak: <span className="font-mono text-slate-200">{retention.longestStreak}d</span> · Milestones:{' '}
                <span className="font-mono text-slate-200">
                  {unlockedCount}/{milestones.length}
                </span>
              </div>
            </div>

            <div
              className={`rounded-xl border p-4 ${
                dailyChallenge.completed
                  ? 'bg-emerald-500/10 border-emerald-500/40'
                  : 'bg-slate-900/90 border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className={dailyChallenge.completed ? 'text-emerald-300 font-medium' : 'text-slate-400'}>
                  {dailyChallenge.completed ? 'Daily Challenge Complete' : 'Daily Studio Challenge'}
                </span>
                <span className="font-mono tabular-nums text-slate-300">+{dailyChallenge.xp} XP</span>
              </div>
              <div className="mt-1 text-sm font-semibold text-white">{dailyChallenge.title}</div>
              <div className="mt-1 text-[11px] text-slate-300 leading-relaxed">
                {dailyChallenge.detail}
              </div>
            </div>
          </div>

          {/* 6 Concrete Milestones Grid */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-white">Studio & Vault Milestones</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {milestones.map((m) => {
                const pct = Math.round((m.current / m.target) * 100);
                return (
                  <div
                    key={m.id}
                    className={`rounded-xl border p-3.5 ${
                      m.unlocked
                        ? 'bg-cyan-500/8 border-cyan-400/40'
                        : 'bg-slate-900/75 border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-white">{m.title}</span>
                          {m.unlocked && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                              <Check className="w-3 h-3" />
                              Unlocked
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] text-slate-400 leading-relaxed">
                          {m.description}
                        </p>
                      </div>
                      <Award
                        className={`w-4 h-4 shrink-0 ${
                          m.unlocked ? 'text-amber-300' : 'text-slate-600'
                        }`}
                      />
                    </div>

                    <div className="mt-3 flex items-center justify-between text-[11px]">
                      <span className="text-slate-300">{m.rewardLabel}</span>
                      <span className="font-mono tabular-nums text-slate-400">
                        {m.current} / {m.target}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          m.unlocked ? 'bg-emerald-400' : 'bg-cyan-400'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Personal Multi-Slot Saved Lookbook (Return-Visit Retention) */}
          <div className="space-y-3 pt-2 border-t border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Personal Studio Lookbook ({lookbook.length} / 8)
                </h3>
                <p className="text-xs text-slate-400">
                  Bookmark your favorite lighting, exposure, exploded states, and camera angles to return anytime.
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveSubmit} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={lookName}
                onChange={(e) => setLookName(e.target.value)}
                maxLength={40}
                placeholder="Name current look (e.g. Geneva Ember Hero)…"
                className="flex-1 min-w-[200px] rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="submit"
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 transition-colors whitespace-nowrap"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>Save Current Look</span>
              </button>
            </form>

            {lookbook.length === 0 ? (
              <div className="rounded-xl bg-slate-900/60 border border-slate-800 p-4 text-xs text-slate-400">
                No bookmarked looks yet. Frame a favorite facet angle and save it above to build your personal studio lookbook.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {lookbook.map((entry) => {
                  const p = PRESETS[entry.settings.preset];
                  return (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-3 rounded-xl bg-slate-900/90 border border-slate-800 p-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: p.swatch }}
                          />
                          <span className="text-xs font-semibold text-white truncate">
                            {entry.name}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-slate-400 font-mono tabular-nums">
                          {p.storyName} · Relic #{entry.settings.specimenId} · {entry.settings.exposure.toFixed(2)} EV
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onApplyLookbookEntry(entry);
                            onClose();
                          }}
                          title="Restore this look and camera angle"
                          className="p-2 rounded-lg bg-slate-800 text-slate-100 hover:bg-cyan-400 hover:text-slate-950 transition-colors"
                          aria-label={`Apply ${entry.name}`}
                        >
                          <Play className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onShareLookbookEntry(entry)}
                          title="Copy shareable URL for this look"
                          className="p-2 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 transition-colors"
                          aria-label={`Share ${entry.name}`}
                        >
                          <Link2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteLookbookEntry(entry.id)}
                          title="Remove from Lookbook"
                          className="p-2 rounded-lg bg-slate-800 text-slate-400 hover:text-rose-300 hover:bg-slate-700 transition-colors"
                          aria-label={`Delete ${entry.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Camera, X } from 'lucide-react';
import { AiHubTab, AiStudioHubModal } from './components/AiStudioHubModal';
import {
  BaseContractStudioModal,
  PublicDeployedContract,
} from './components/BaseContractStudioModal';
import { VannDiamondLogo } from './components/BrandLogos';
import { CaptureShareModal } from './components/CaptureShareModal';
import { ControlDock } from './components/ControlDock';
import { FxClipModal } from './components/FxClipModal';
import { LegalModal, LegalTopic } from './components/LegalModal';
import { MarketplaceModal } from './components/MarketplaceModal';
import { MilestonesModal } from './components/MilestonesModal';
import { NftStudioModal } from './components/NftStudioModal';
import { OnboardingOverlay } from './components/OnboardingOverlay';
import { PricingModal, StudioPlanId } from './components/PricingModal';
import { RatingPromptModal } from './components/RatingPromptModal';
import { RelicViewport, RelicViewportHandle } from './components/RelicViewport';
import { ScreensaverOverlay } from './components/ScreensaverOverlay';
import { SpatialBlockDrawer } from './components/SpatialBlockDrawer';
import { TelemetryScorecardModal } from './components/TelemetryScorecardModal';
import {
  PublishedTrilogyDraft,
  TrilogySequencerModal,
} from './components/TrilogySequencerModal';
import { VaultMapModal } from './components/VaultMapModal';
import { WalletConnectModal } from './components/WalletConnectModal';
import {
  authFetch,
  signInWithGoogle,
  signOutGoogle,
  subscribeAuthState,
} from './lib/firebase';
import {
  FALLBACK_RENDER_URL,
  PRESETS,
  PRESET_ORDER,
  RELIC_SPECIMENS,
} from './data/presets';
import { RelicAudioEngine } from './lib/audioEngine';
import {
  deleteNftListing,
  loadNftListings,
  NftListingRecord,
  saveNftListing,
} from './lib/nftStudio';
import {
  ConnectedWalletState,
  formatShortAddress,
  loadSavedWallet,
} from './lib/walletConnect';
import {
  buildShareableLookUrl,
  loadLookFromStorage,
  parseInitialStateFromUrl,
  saveLookToStorage,
} from './lib/persistence';
import {
  computeMilestones,
  deleteLookbookEntry,
  getDailyChallenge,
  getLocalDateKey,
  loadLookbook,
  loadRetentionState,
  RetentionState,
  SavedLookEntry,
  saveLookbookEntry,
  saveRetentionState,
} from './lib/retention';
import {
  appendTelemetryError,
  canShowRatingPrompt,
  dismissOnboardingForever,
  isOnboardingDismissed,
  loadPrivateFeedback,
  loadRatingsScorecard,
  loadTelemetry,
  markRatingPromptShown,
  savePrivateFeedback,
  saveRatingsScorecard,
  saveTelemetry,
} from './lib/telemetry';
import {
  CameraAction,
  CaptureArtifact,
  DockTab,
  PresetId,
  PrivateFeedbackEntry,
  QualityTier,
  RatingsScorecard,
  RelicSpecimenId,
  SpatialBlockId,
  TelemetryData,
  ViewerSettings,
} from './types/viewer';

export default function App() {
  const initialUrlState = useMemo(() => parseInitialStateFromUrl(), []);
  const [settings, setSettings] = useState<ViewerSettings>(initialUrlState.settings);
  const [qualityTier, setQualityTier] = useState<QualityTier>('high');
  const [manualTierOverride, setManualTierOverride] = useState(false);
  const [autoDegraded, setAutoDegraded] = useState(false);
  const [activeTab, setActiveTab] = useState<DockTab>('presets');
  const [dockCollapsed, setDockCollapsed] = useState(false);

  // Staged loading state (Phase 1: zero black screen)
  const [loadStage, setLoadStage] = useState({
    percent: 18,
    label: 'Preparing Relic…',
    done: false,
  });

  // Telemetry, Scorecard, Feedback, Retention, Lookbook & NFT Listings
  const [telemetry, setTelemetry] = useState<TelemetryData>(() => loadTelemetry());
  const [fpsHistory, setFpsHistory] = useState<number[]>([]);
  const [scorecard, setScorecard] = useState<RatingsScorecard>(() => loadRatingsScorecard());
  const [privateFeedback, setPrivateFeedback] = useState<PrivateFeedbackEntry[]>(() =>
    loadPrivateFeedback()
  );
  const [retention, setRetention] = useState<RetentionState>(() => loadRetentionState());
  const [lookbook, setLookbook] = useState<SavedLookEntry[]>(() => loadLookbook());
  const [nftListings, setNftListings] = useState<NftListingRecord[]>(() => loadNftListings());

  // Saved look state (Phase 4)
  const [hasSavedLook, setHasSavedLook] = useState(() => loadLookFromStorage() !== null);

  // Interactive overlays & modals
  const [selectedBlock, setSelectedBlock] = useState<SpatialBlockId | null>(null);
  const [scorecardOpen, setScorecardOpen] = useState(false);
  const [milestonesOpen, setMilestonesOpen] = useState(false);
  const [nftStudioOpen, setNftStudioOpen] = useState(false);
  const [fxStudioOpen, setFxStudioOpen] = useState(false);
  const [trilogyOpen, setTrilogyOpen] = useState(false);
  const [marketplaceOpen, setMarketplaceOpen] = useState(false);
  const [marketplaceTab, setMarketplaceTab] = useState<'showcase' | 'publish' | 'bids'>('showcase');
  const [pendingTrilogyDraft, setPendingTrilogyDraft] = useState<PublishedTrilogyDraft | null>(null);
  const [contractStudioOpen, setContractStudioOpen] = useState(false);
  const [productionSealed, setProductionSealed] = useState(false);
  const [activeContract, setActiveContract] = useState<PublicDeployedContract | null>(null);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [aiStudioOpen, setAiStudioOpen] = useState(false);
  const [aiStudioTab, setAiStudioTab] = useState<AiHubTab>('chat');
  const [vaultMapOpen, setVaultMapOpen] = useState(false);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [legalTopic, setLegalTopic] = useState<LegalTopic | null>(null);
  const [captureArtifact, setCaptureArtifact] = useState<CaptureArtifact | null>(null);
  const [ratingPromptOpen, setRatingPromptOpen] = useState(false);
  const [pendingRatingCheck, setPendingRatingCheck] = useState(false);
  const [shutterFlashKey, setShutterFlashKey] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  // Fair Creator Plan & Optional Base/WalletConnect State (not required to create or list)
  const [activePlan, setActivePlan] = useState<StudioPlanId>(() => {
    try {
      const saved = localStorage.getItem('vxj_studio_plan_v1');
      if (saved === 'free' || saved === 'pro' || saved === 'sovereign') return saved;
    } catch {
      // ignore
    }
    return 'free';
  });
  const [wallet, setWallet] = useState<ConnectedWalletState | null>(() => loadSavedWallet());

  // Creative Personal Screensaver state
  const [screensaverActive, setScreensaverActive] = useState(false);
  const [screensaverMotion, setScreensaverMotion] = useState(true);
  const [screensaverAmbientCycle, setScreensaverAmbientCycle] = useState(true);

  // Tour & Custom GLB / Fallback preview states
  const [tourState, setTourState] = useState({ active: false, progress: 0 });
  const [hasCustomGlb, setHasCustomGlb] = useState(false);
  const [forceFallbackPreview, setForceFallbackPreview] = useState(false);

  // Phase 2 Guided First-Run Onboarding (10-second overlay)
  const [showOnboarding, setShowOnboarding] = useState(() => !isOnboardingDismissed());
  const [onboardingSteps, setOnboardingSteps] = useState({
    orbited: false,
    preset: false,
    captured: false,
  });

  const viewportRef = useRef<RelicViewportHandle | null>(null);
  const audioEngine = useMemo(() => new RelicAudioEngine(), []);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  const updateRetention = useCallback((updater: (prev: RetentionState) => RetentionState) => {
    setRetention((prev) => {
      const next = updater(prev);
      saveRetentionState(next);
      return next;
    });
  }, []);

  // Compute live milestones & daily studio challenge
  const milestones = useMemo(
    () => computeMilestones(retention, telemetry.actions.captures),
    [retention, telemetry.actions.captures]
  );
  const dailyChallenge = useMemo(
    () => getDailyChallenge(retention, telemetry.actions.captures),
    [retention, telemetry.actions.captures]
  );

  // Automatically announce newly unlocked milestones & persist daily challenge check-ins
  useEffect(() => {
    const newlyUnlocked = milestones.filter(
      (m) => m.unlocked && !retention.announcedMilestones.includes(m.id)
    );
    const today = getLocalDateKey();
    const newlyCompletedDaily =
      dailyChallenge.completed && !retention.completedChallengeDates.includes(today);

    if (newlyUnlocked.length === 0 && !newlyCompletedDaily) return;

    updateRetention((prev) => ({
      ...prev,
      announcedMilestones: [
        ...prev.announcedMilestones,
        ...newlyUnlocked.map((m) => m.id),
      ],
      completedChallengeDates: newlyCompletedDaily
        ? [...prev.completedChallengeDates, today]
        : prev.completedChallengeDates,
    }));

    if (newlyUnlocked.length > 0) {
      const top = newlyUnlocked[newlyUnlocked.length - 1];
      showToast(`Milestone Unlocked · ${top.title} (${top.rewardLabel})`);
    } else if (newlyCompletedDaily) {
      showToast(`Daily Studio Challenge Complete · +${dailyChallenge.xp} XP`);
    }
  }, [
    milestones,
    dailyChallenge,
    retention.announcedMilestones,
    retention.completedChallengeDates,
    updateRetention,
    showToast,
  ]);

  // Show share link toast if opened via a Share My Look URL
  useEffect(() => {
    if (initialUrlState.fromShareLink) {
      const presetName = PRESETS[initialUrlState.settings.preset].storyName;
      showToast(`Loaded shared look · ${presetName}`);
    }
  }, [initialUrlState, showToast]);

  // Clean up audio engine on unmount
  useEffect(() => {
    return () => {
      audioEngine.dispose();
    };
  }, [audioEngine]);

  // Subscribe to Firebase Google Sign-In state
  useEffect(() => {
    return subscribeAuthState((u) => setFirebaseUser(u));
  }, []);

  // Load persisted Base smart contract & production-seal state
  const refreshContractState = useCallback(() => {
    void fetch('/api/contracts/state')
      .then((r) => r.json())
      .then((d) => {
        setProductionSealed(Boolean(d.productionSealed));
        setActiveContract(d.activeContract ?? null);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshContractState();
  }, [refreshContractState]);

  // Listen for Google Maps Platform quota-exceeded events
  useEffect(() => {
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Sync audio preset timbre when preset changes while sound is active
  useEffect(() => {
    audioEngine.setPreset(settings.preset);
  }, [audioEngine, settings.preset]);

  // Phase 5: 2nd+ visit subtle rating eligibility after 60s of active engagement (never on first load)
  useEffect(() => {
    if (telemetry.visitCount < 2) return;
    const timer = window.setTimeout(() => {
      if (canShowRatingPrompt(telemetry.actions.captures, telemetry.visitCount)) {
        markRatingPromptShown();
        setRatingPromptOpen(true);
      }
    }, 60000);
    return () => window.clearTimeout(timer);
  }, [telemetry.visitCount, telemetry.actions.captures]);

  const handleUpdateSettings = useCallback(
    (
      patch: Partial<ViewerSettings>,
      toggleKey?: keyof TelemetryData['toggleUsage']
    ) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        if (typeof patch.soundEnabled === 'boolean' && patch.soundEnabled !== prev.soundEnabled) {
          audioEngine.setEnabled(patch.soundEnabled, next.preset);
          if (patch.soundEnabled) {
            updateRetention((r) => (r.hasUsedSoundField ? r : { ...r, hasUsedSoundField: true }));
          }
          showToast(
            patch.soundEnabled
              ? `Sound-Field active · ${PRESETS[next.preset].storyName}`
              : 'Sound-Field muted'
          );
        }
        return next;
      });
      if (toggleKey) {
        setTelemetry((prev) => {
          const updated: TelemetryData = {
            ...prev,
            toggleUsage: {
              ...prev.toggleUsage,
              [toggleKey]: prev.toggleUsage[toggleKey] + 1,
            },
          };
          saveTelemetry(updated);
          return updated;
        });
      }
    },
    [audioEngine, showToast, updateRetention]
  );

  const handleSelectPreset = useCallback(
    (id: PresetId) => {
      const preset = PRESETS[id];
      if (
        preset.unlockRequirement &&
        telemetry.actions.captures < preset.unlockRequirement &&
        activePlan !== 'sovereign'
      ) {
        showToast(`Capture ${preset.unlockRequirement} shots to unlock ${preset.storyName}`);
        return;
      }
      setSettings((prev) => ({
        ...prev,
        preset: id,
        exposure: preset.defaultExposure,
      }));
      setOnboardingSteps((s) => ({ ...s, preset: true }));
      updateRetention((r) =>
        r.uniquePresetsTried.includes(id)
          ? r
          : { ...r, uniquePresetsTried: [...r.uniquePresetsTried, id] }
      );
      setTelemetry((prev) => {
        const updated: TelemetryData = {
          ...prev,
          presetUsage: {
            ...prev.presetUsage,
            [id]: (prev.presetUsage[id] ?? 0) + 1,
          },
        };
        saveTelemetry(updated);
        return updated;
      });
    },
    [activePlan, telemetry.actions.captures, showToast, updateRetention]
  );

  const handleSelectBlock = useCallback(
    (id: SpatialBlockId | null) => {
      setSelectedBlock((prev) => {
        const next = prev === id ? null : id;
        if (next) {
          updateRetention((r) =>
            r.uniqueBlocksInspected.includes(next)
              ? r
              : { ...r, uniqueBlocksInspected: [...r.uniqueBlocksInspected, next] }
          );
        }
        return next;
      });
    },
    [updateRetention]
  );

  const handleSelectSpecimen = useCallback(
    (id: RelicSpecimenId) => {
      const spec = RELIC_SPECIMENS.find((s) => s.id === id);
      if (!spec) return;
      if (
        !spec.unlockedByDefault &&
        telemetry.actions.captures < spec.capturesToUnlock &&
        activePlan !== 'sovereign'
      ) {
        showToast(`Capture ${spec.capturesToUnlock} shots to unlock ${spec.name}`);
        return;
      }
      setSettings((prev) => ({ ...prev, specimenId: id }));
      showToast(`${spec.indexLabel} · ${spec.name}`);
    },
    [activePlan, telemetry.actions.captures, showToast]
  );

  const handleTriggerCamera = useCallback(
    (action: CameraAction) => {
      viewportRef.current?.triggerCamera(action);
      if (action === 'reset') {
        setTelemetry((prev) => {
          const updated = {
            ...prev,
            actions: { ...prev.actions, resets: prev.actions.resets + 1 },
          };
          saveTelemetry(updated);
          return updated;
        });
        showToast('View reset');
      } else if (action === 'hero') {
        showToast('Framed Hero Angle');
      } else if (action === 'tour') {
        updateRetention((r) => (r.hasCompletedTour ? r : { ...r, hasCompletedTour: true }));
        showToast('Starting 15s Orbit Showcase');
      }
    },
    [showToast, updateRetention]
  );

  const handleEnterScreensaver = useCallback(() => {
    setSelectedBlock(null);
    setScorecardOpen(false);
    setMilestonesOpen(false);
    setNftStudioOpen(false);
    setFxStudioOpen(false);
    setTrilogyOpen(false);
    setMarketplaceOpen(false);
    setContractStudioOpen(false);
    setPricingOpen(false);
    setWalletModalOpen(false);
    setAiStudioOpen(false);
    setVaultMapOpen(false);
    setShortcutsOpen(false);
    setLegalTopic(null);
    setScreensaverActive(true);
    viewportRef.current?.triggerCamera('hero');
  }, []);

  const handleExitScreensaver = useCallback(() => {
    setScreensaverActive(false);
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
  }, []);

  const handleCapture = useCallback(() => {
    const dataUrl = viewportRef.current?.capturePng();
    if (!dataUrl) {
      showToast('Switch to Live 3D to capture a studio PNG');
      return;
    }

    setShutterFlashKey((k) => k + 1);
    audioEngine.playShutterClick();

    const pose = viewportRef.current?.getCameraPose() ?? {
      position: [2.22, 2.74, 4.92],
      target: [0, 2.18, 0],
    };
    const shareUrl = buildShareableLookUrl(settings, pose);
    const nextCaptureNum = telemetry.actions.captures + 1;
    const justUnlockedSovereign = nextCaptureNum === 5;

    setTelemetry((prev) => {
      const updated = {
        ...prev,
        actions: { ...prev.actions, captures: prev.actions.captures + 1 },
      };
      saveTelemetry(updated);
      return updated;
    });

    setOnboardingSteps((s) => ({ ...s, captured: true }));

    if (nextCaptureNum >= 3 && canShowRatingPrompt(nextCaptureNum, telemetry.visitCount)) {
      setPendingRatingCheck(true);
    }

    setCaptureArtifact({
      dataUrl,
      preset: settings.preset,
      specimenId: settings.specimenId,
      shareUrl,
      timestamp: new Date().toISOString(),
      captureNumber: nextCaptureNum,
      justUnlockedSovereign,
    });
  }, [audioEngine, settings, showToast, telemetry.actions.captures, telemetry.visitCount]);

  const handleCloseCaptureModal = useCallback(() => {
    setCaptureArtifact(null);
    if (pendingRatingCheck) {
      setPendingRatingCheck(false);
      if (canShowRatingPrompt(telemetry.actions.captures, telemetry.visitCount)) {
        markRatingPromptShown();
        setRatingPromptOpen(true);
      }
    }
  }, [pendingRatingCheck, telemetry.actions.captures, telemetry.visitCount]);

  const handleSaveLook = useCallback(() => {
    const pose = viewportRef.current?.getCameraPose();
    if (!pose) return;
    saveLookToStorage(settings, pose);
    setHasSavedLook(true);
    const nextBook = saveLookbookEntry(
      `${PRESETS[settings.preset].storyName} · Relic #${settings.specimenId}`,
      settings,
      pose
    );
    setLookbook(nextBook);
    updateRetention((r) => (r.hasSharedLook ? r : { ...r, hasSharedLook: true }));
    setTelemetry((prev) => {
      const updated = {
        ...prev,
        actions: { ...prev.actions, saves: prev.actions.saves + 1 },
      };
      saveTelemetry(updated);
      return updated;
    });
    showToast('Look & camera angle saved to Lookbook');
    if (firebaseUser) {
      void authFetch('/api/vault-items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'look',
          title: `${PRESETS[settings.preset].storyName} · Relic #${settings.specimenId}`,
          summary: `Exposure ${settings.exposure.toFixed(2)} EV`,
          payload: { settings, pose },
        }),
      }).catch(() => {});
    }
  }, [firebaseUser, settings, showToast, updateRetention]);

  const handleRestoreLook = useCallback(() => {
    const saved = loadLookFromStorage();
    if (!saved) return;
    setSettings((prev) => ({
      ...saved.settings,
      soundEnabled: prev.soundEnabled,
    }));
    viewportRef.current?.setCameraPose(saved.camera);
    setTelemetry((prev) => {
      const updated = {
        ...prev,
        actions: { ...prev.actions, restores: prev.actions.restores + 1 },
      };
      saveTelemetry(updated);
      return updated;
    });
    showToast('Restored saved look & camera');
  }, [showToast]);

  const handleShareLook = useCallback(async () => {
    const pose = viewportRef.current?.getCameraPose() ?? {
      position: [2.22, 2.74, 4.92],
      target: [0, 2.18, 0],
    };
    const url = buildShareableLookUrl(settings, pose);
    try {
      await navigator.clipboard.writeText(url);
      showToast('Shareable Look URL copied');
    } catch {
      showToast('Share URL ready in address bar');
      window.history.replaceState({}, '', url);
    }
    updateRetention((r) => (r.hasSharedLook ? r : { ...r, hasSharedLook: true }));
    setTelemetry((prev) => {
      const updated = {
        ...prev,
        actions: { ...prev.actions, shares: prev.actions.shares + 1 },
      };
      saveTelemetry(updated);
      return updated;
    });
  }, [settings, showToast, updateRetention]);

  const handleSetQualityTier = useCallback(
    (tier: QualityTier) => {
      setQualityTier(tier);
      setManualTierOverride(true);
      setAutoDegraded(false);
      showToast(`Quality tier set to ${tier.charAt(0).toUpperCase() + tier.slice(1)}`);
    },
    [showToast]
  );

  // Auto-dismiss onboarding shortly after completing all 3 steps
  useEffect(() => {
    if (
      showOnboarding &&
      onboardingSteps.orbited &&
      onboardingSteps.preset &&
      onboardingSteps.captured
    ) {
      const id = window.setTimeout(() => {
        dismissOnboardingForever();
        setShowOnboarding(false);
      }, 2200);
      return () => window.clearTimeout(id);
    }
  }, [showOnboarding, onboardingSteps]);

  // Phase 2 + Screensaver Full Keyboard Navigation & Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        handleUpdateSettings({ soundEnabled: !settings.soundEnabled }, 'soundField');
        return;
      }

      if (inInput) return;

      if (e.key === 'Escape') {
        if (screensaverActive) {
          handleExitScreensaver();
          return;
        }
        setSelectedBlock(null);
        setScorecardOpen(false);
        setMilestonesOpen(false);
        setNftStudioOpen(false);
        setFxStudioOpen(false);
        setTrilogyOpen(false);
        setMarketplaceOpen(false);
        setContractStudioOpen(false);
        setPricingOpen(false);
        setWalletModalOpen(false);
        setAiStudioOpen(false);
        setVaultMapOpen(false);
        setShortcutsOpen(false);
        setLegalTopic(null);
        if (captureArtifact) handleCloseCaptureModal();
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 's') {
        if (screensaverActive) handleExitScreensaver();
        else handleEnterScreensaver();
      } else if (key === 'r') {
        handleTriggerCamera('reset');
      } else if (key === 'f') {
        handleTriggerCamera('focus');
      } else if (key === 'g') {
        handleUpdateSettings({ showGrid: !settings.showGrid }, 'grid');
      } else if (key === 'h') {
        setDockCollapsed((c) => !c);
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (screensaverActive) {
          setScreensaverMotion((m) => !m);
        } else {
          handleUpdateSettings({ autoRotate: !settings.autoRotate }, 'autoRotate');
        }
      } else if (key >= '1' && key <= '6') {
        const idx = Number(key) - 1;
        const presetId = PRESET_ORDER[idx];
        if (presetId) handleSelectPreset(presetId);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    captureArtifact,
    handleCloseCaptureModal,
    handleEnterScreensaver,
    handleExitScreensaver,
    handleSelectPreset,
    handleTriggerCamera,
    handleUpdateSettings,
    screensaverActive,
    settings.autoRotate,
    settings.showGrid,
    settings.soundEnabled,
  ]);

  const activeSpecimen =
    RELIC_SPECIMENS.find((s) => s.id === settings.specimenId) ?? RELIC_SPECIMENS[2];
  const activePreset = PRESETS[settings.preset];
  const unlockedMilestonesCount = milestones.filter((m) => m.unlocked).length;
  const currentShareUrl = buildShareableLookUrl(
    settings,
    viewportRef.current?.getCameraPose() ?? {
      position: [2.22, 2.74, 4.92],
      target: [0, 2.18, 0],
    }
  );

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#090b10] select-none">
      {/* Full-Viewport 3D WebGL Canvas */}
      <RelicViewport
        ref={viewportRef}
        settings={settings}
        qualityTier={qualityTier}
        manualTierOverride={manualTierOverride}
        selectedBlock={selectedBlock}
        initialCameraPose={initialUrlState.cameraPose}
        forceFallbackPreview={forceFallbackPreview}
        screensaverActive={screensaverActive}
        screensaverMotion={screensaverMotion}
        audioEngine={audioEngine}
        onSelectBlock={handleSelectBlock}
        onUserOrbit={() => setOnboardingSteps((s) => (s.orbited ? s : { ...s, orbited: true }))}
        onStageProgress={(stage) => setLoadStage(stage)}
        onFirstFrame={(loadTimeMs, gpuInfo) => {
          if (!manualTierOverride) {
            setQualityTier(gpuInfo.recommendedTier);
          }
          setTelemetry((prev) => {
            const updated: TelemetryData = {
              ...prev,
              loadTimeMs,
              gpuRenderer: gpuInfo.renderer,
              isSoftwareGl: gpuInfo.isSoftwareGl,
            };
            saveTelemetry(updated);
            return updated;
          });
        }}
        onFpsSample={(avg, low1) => {
          setFpsHistory((prev) => [...prev.slice(-23), avg]);
          setTelemetry((prev) => {
            const updated = { ...prev, fpsAverage: avg, fpsOnePercentLow: low1 };
            saveTelemetry(updated);
            return updated;
          });
        }}
        onAutoDegrade={(nextTier) => {
          setQualityTier(nextTier);
          setAutoDegraded(true);
          setTelemetry((prev) =>
            appendTelemetryError(
              prev,
              'LOW_FPS_DEGRADE',
              `FPS stayed below 45 for 3s. Auto-switched quality tier to ${nextTier}.`
            )
          );
          showToast(`Performance Mode active (${nextTier}) — click badge to override`);
        }}
        onTourProgress={(active, progress) => setTourState({ active, progress })}
        onErrorEvent={(code, message) => {
          setTelemetry((prev) => appendTelemetryError(prev, code, message));
        }}
        onGlbTelemetry={(result) => {
          setTelemetry((prev) => {
            const updated: TelemetryData = {
              ...prev,
              glbAttempts: prev.glbAttempts + (result === 'attempt' ? 1 : 0),
              glbSuccesses: prev.glbSuccesses + (result === 'success' ? 1 : 0),
              glbFallbacks: prev.glbFallbacks + (result === 'fallback' ? 1 : 0),
            };
            saveTelemetry(updated);
            return updated;
          });
        }}
        onExitFallbackPreview={() => setForceFallbackPreview(false)}
      />

      {/* Personal Creative Screensaver Mode */}
      <ScreensaverOverlay
        active={screensaverActive}
        motionEnabled={screensaverMotion}
        soundEnabled={settings.soundEnabled}
        ambientCycle={screensaverAmbientCycle}
        activePreset={settings.preset}
        sovereignUnlocked={telemetry.actions.captures >= 5 || activePlan === 'sovereign'}
        specimenName={activeSpecimen.name}
        onToggleMotion={() => setScreensaverMotion((m) => !m)}
        onToggleSound={() =>
          handleUpdateSettings({ soundEnabled: !settings.soundEnabled }, 'soundField')
        }
        onToggleAmbientCycle={() => setScreensaverAmbientCycle((c) => !c)}
        onSelectPreset={handleSelectPreset}
        onExit={handleExitScreensaver}
      />

      {/* Standard Studio Chrome (completely hidden in Creative Screensaver Mode) */}
      {!screensaverActive && (
        <>
          {/* Top Bar (Strict 3-Zone Contract: 1-line Brand — 5 Concise Nav Links — 1 Primary Action) */}
          <header className="fixed top-0 inset-x-0 z-20 flex items-center justify-between gap-8 px-4 sm:px-6 h-14 bg-[#090c13]/92 border-b border-slate-800/80">
            {/* Zone 1: Single brand wordmark element */}
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                handleTriggerCamera('hero');
              }}
              className="inline-flex items-center gap-2 text-sm sm:text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0"
            >
              <VannDiamondLogo size={18} className="text-cyan-400 shrink-0" />
              <span>VannÐiamond XJ Studios</span>
            </a>

            {/* Zone 2: 5 concise single-line navigation links */}
            <nav
              className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-300"
              aria-label="Viewer workspace navigation"
            >
              <button
                type="button"
                onClick={() => {
                  setMarketplaceTab('showcase');
                  setMarketplaceOpen(true);
                }}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Marketplace
              </button>
              <button
                type="button"
                onClick={() => setTrilogyOpen(true)}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                3×7s Trilogy
              </button>
              <button
                type="button"
                onClick={() => setNftStudioOpen(true)}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                NFT Studio
              </button>
              <button
                type="button"
                onClick={() => setFxStudioOpen(true)}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                HD FX GIF
              </button>
              <button
                type="button"
                onClick={() => {
                  setAiStudioTab('chat');
                  setAiStudioOpen(true);
                }}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                AI Studio
              </button>
            </nav>

            {/* Zone 3: 1 Primary Action */}
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setMarketplaceTab('showcase');
                  setMarketplaceOpen(true);
                }}
                className="md:hidden text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap shrink-0"
              >
                Market
              </button>
              <button
                type="button"
                onClick={() => setTrilogyOpen(true)}
                className="md:hidden text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap shrink-0"
              >
                3×7s
              </button>
              <button
                type="button"
                onClick={handleCapture}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-cyan-400 text-slate-950 hover:bg-cyan-300 transition-colors whitespace-nowrap shrink-0"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Capture</span>
              </button>
            </div>
          </header>

          {/* Google Maps Platform Demo-Key Quota Exceeded Banner */}
          {mapsQuotaExceeded && (
            <div className="fixed top-14 inset-x-0 z-30 flex items-center justify-between gap-3 px-4 py-2 bg-amber-950/95 border-b border-amber-500/50 text-xs text-amber-100">
              <span>
                Google Maps daily demo quota reached. Switch to your own Google Cloud Maps key to continue uninterrupted.{' '}
                <a
                  href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-semibold text-amber-300"
                >
                  Learn how to upgrade
                </a>
              </span>
              <button
                type="button"
                onClick={() => setMapsQuotaExceeded(false)}
                className="p-1 rounded hover:bg-amber-900"
                aria-label="Dismiss quota banner"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Quiet Unboxed Top-Left Specimen & Retention Metadata Line (Zero-Pill Discipline) */}
          {!dockCollapsed && (
            <div className="fixed top-16 left-4 sm:left-6 z-10 pointer-events-none flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
              <span className="font-mono tabular-nums text-slate-200">{activeSpecimen.indexLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="text-slate-200 font-medium">{activeSpecimen.name}</span>
              <span aria-hidden="true">·</span>
              <span>{activePreset.storyName}</span>
              <span className="hidden sm:inline" aria-hidden="true">·</span>
              <span className="hidden sm:inline font-mono tabular-nums">
                {retention.currentStreak}d streak · {unlockedMilestonesCount}/{milestones.length} milestones
              </span>
            </div>
          )}

          {/* Phase 2: 10-Second Guided First-Run Onboarding Overlay */}
          <OnboardingOverlay
            visible={showOnboarding && loadStage.done && !selectedBlock}
            hasOrbited={onboardingSteps.orbited}
            hasTriedPreset={onboardingSteps.preset}
            hasCaptured={onboardingSteps.captured}
            onQuickPreset={handleSelectPreset}
            onQuickCapture={handleCapture}
            onDismiss={() => {
              dismissOnboardingForever();
              setShowOnboarding(false);
            }}
          />

          {/* Interactive XR Spatial Block Inspector Drawer */}
          <SpatialBlockDrawer
            blockId={selectedBlock}
            settings={settings}
            audioEngine={audioEngine}
            onClose={() => setSelectedBlock(null)}
            onToggleSound={() =>
              handleUpdateSettings({ soundEnabled: !settings.soundEnabled }, 'soundField')
            }
            onCustodyVerified={() => {
              updateRetention((r) => (r.hasVerifiedCustody ? r : { ...r, hasVerifiedCustody: true }));
            }}
          />

          {/* Unified Collapsible Bottom Control Dock + Mobile One-Thumb Bar + Legal Footer */}
          <ControlDock
            settings={settings}
            activeTab={activeTab}
            collapsed={dockCollapsed}
            qualityTier={qualityTier}
            autoDegraded={autoDegraded}
            captureCount={telemetry.actions.captures}
            activePlan={activePlan}
            walletLabel={wallet ? formatShortAddress(wallet.address) : null}
            hasSavedLook={hasSavedLook}
            tourActive={tourState.active}
            tourProgress={tourState.progress}
            selectedBlock={selectedBlock}
            onSetTab={setActiveTab}
            onToggleCollapsed={() => setDockCollapsed((c) => !c)}
            onSelectPreset={handleSelectPreset}
            onUpdateSettings={handleUpdateSettings}
            onTriggerCamera={handleTriggerCamera}
            onCapture={handleCapture}
            onSaveLook={handleSaveLook}
            onRestoreLook={handleRestoreLook}
            onShareLook={handleShareLook}
            onSetQualityTier={handleSetQualityTier}
            onSelectBlock={handleSelectBlock}
            onSelectSpecimen={handleSelectSpecimen}
            onOpenLegal={(topic) => setLegalTopic(topic)}
            onOpenNftStudio={() => setNftStudioOpen(true)}
            onOpenFxStudio={() => setFxStudioOpen(true)}
            onOpenTrilogy={() => setTrilogyOpen(true)}
            onOpenMarketplace={() => {
              setMarketplaceTab('showcase');
              setMarketplaceOpen(true);
            }}
            onOpenMaps={() => setVaultMapOpen(true)}
            onOpenPricing={() => setPricingOpen(true)}
            onOpenWalletConnect={() => setWalletModalOpen(true)}
            onOpenScorecard={() => setScorecardOpen(true)}
            onEnterScreensaver={handleEnterScreensaver}
            onOpenShortcuts={() => setShortcutsOpen(true)}
            onOpenMilestones={() => setMilestonesOpen(true)}
            onOpenAiTab={(tab) => {
              setAiStudioTab(tab);
              setAiStudioOpen(true);
            }}
            onOpenContractStudio={() => setContractStudioOpen(true)}
            productionSealed={productionSealed}
            activeContract={activeContract}
            cloudUserLabel={
              firebaseUser?.displayName?.split(' ')[0] ??
              firebaseUser?.email?.split('@')[0] ??
              null
            }
          />
        </>
      )}

      {/* Phase 1 Staged Loading Overlay ("Preparing Relic…" — zero black-screen load) */}
      {!loadStage.done && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#090b10] transition-opacity duration-300"
          role="status"
          aria-live="polite"
        >
          <img
            src={FALLBACK_RENDER_URL}
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-25"
          />
          <div className="relative z-10 w-[min(88vw,380px)] rounded-2xl bg-[#0c1018]/95 border border-slate-800 p-6 text-center shadow-2xl">
            <div className="text-sm font-semibold text-white">VannÐiamond XJ Studios</div>
            <div className="mt-1 text-xs text-slate-400">{loadStage.label}</div>
            <div className="mt-4 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-cyan-400 transition-all duration-200"
                style={{ width: `${loadStage.percent}%` }}
              />
            </div>
            <div className="mt-2 font-mono text-[11px] tabular-nums text-slate-400">
              {loadStage.percent}% · Staged PBR & Studio Reflections
            </div>
          </div>
        </div>
      )}

      {/* Phase 3 Micro-Interaction: Camera Shutter Flash */}
      {shutterFlashKey > 0 && (
        <div
          key={shutterFlashKey}
          className="fixed inset-0 z-50 bg-white pointer-events-none animate-shutter-flash"
          aria-hidden="true"
        />
      )}

      {/* Transient Subtle Toast Feedback */}
      {toast && !screensaverActive && (
        <div
          className="fixed top-20 right-4 sm:right-6 z-40 rounded-lg bg-[#0d121c]/95 border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-100 shadow-xl"
          role="status"
          aria-live="polite"
        >
          {toast}
        </div>
      )}

      {/* Trending 7s Max HD FX Meme & Emoji GIF Studio Modal */}
      <FxClipModal
        open={fxStudioOpen}
        settings={settings}
        activePlan={activePlan}
        audioEngine={audioEngine}
        shareUrl={currentShareUrl}
        getCanvas={() => viewportRef.current?.getCanvasElement() ?? null}
        onClose={() => setFxStudioOpen(false)}
        onSelectPreset={handleSelectPreset}
        onStartMotionOrbit={() => viewportRef.current?.triggerCamera('tour')}
        onEnableSound={() => {
          if (!settings.soundEnabled) {
            handleUpdateSettings({ soundEnabled: true }, 'soundField');
          }
        }}
        onOpenNftStudio={() => setNftStudioOpen(true)}
      />

      {/* Fair Creator Monetization Plans Modal */}
      <PricingModal
        open={pricingOpen}
        activePlan={activePlan}
        onSelectPlan={(plan) => {
          setActivePlan(plan);
          try {
            localStorage.setItem('vxj_studio_plan_v1', plan);
          } catch {
            // ignore
          }
          const label =
            plan === 'free'
              ? 'Creator Free ($0)'
              : plan === 'pro'
                ? 'Studio Pro (Watermark-Free)'
                : 'Vault Sovereign (Lifetime Unlocks)';
          showToast(`Active studio tier: ${label}`);
        }}
        onClose={() => setPricingOpen(false)}
      />

      {/* Optional Base / WalletConnect (.org) Modal */}
      <WalletConnectModal
        open={walletModalOpen}
        wallet={wallet}
        onWalletChange={(next) => {
          setWallet(next);
          showToast(
            next
              ? `Connected ${formatShortAddress(next.address)} (${next.chainName})`
              : 'Wallet disconnected · Creating & listing stay unlocked'
          );
        }}
        onClose={() => setWalletModalOpen(false)}
      />

      {/* NFT Motion, Audio & OpenSea Listing Studio Modal */}
      <NftStudioModal
        open={nftStudioOpen}
        settings={settings}
        audioEngine={audioEngine}
        listings={nftListings}
        wallet={wallet}
        shareUrl={currentShareUrl}
        getCanvas={() => viewportRef.current?.getCanvasElement() ?? null}
        captureSnapshot={() => viewportRef.current?.capturePng() ?? null}
        getCameraPose={() =>
          viewportRef.current?.getCameraPose() ?? {
            position: [2.22, 2.74, 4.92],
            target: [0, 2.18, 0],
          }
        }
        onClose={() => setNftStudioOpen(false)}
        onStartOrbitForRecording={() => viewportRef.current?.triggerCamera('tour')}
        onEnableSoundForRecording={() => {
          if (!settings.soundEnabled) {
            handleUpdateSettings({ soundEnabled: true }, 'soundField');
          }
        }}
        onSaveListing={(record) => {
          setNftListings(saveNftListing(record));
          updateRetention((r) => (r.hasSharedLook ? r : { ...r, hasSharedLook: true }));
          showToast(`Saved "${record.title}" to My Listings`);
          if (firebaseUser) {
            void authFetch('/api/vault-items', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                kind: 'nft_listing',
                title: record.title,
                summary: `${record.chain} · ${record.priceEth} ETH`,
                externalUrl: record.openSeaUrl,
                payload: {
                  chain: record.chain,
                  priceEth: record.priceEth,
                  royaltyPct: record.royaltyPct,
                  hasMotion: record.hasMotion,
                  hasAudio: record.hasAudio,
                },
              }),
            }).catch(() => {});
          }
        }}
        onDeleteListing={(id) => {
          setNftListings(deleteNftListing(id));
          showToast('Removed NFT listing');
        }}
        onUploadGlbToStage={async (file) => {
          const res = (await viewportRef.current?.loadCustomGlb(file)) ?? {
            ok: false,
            message: 'Viewport unavailable',
          };
          if (res.ok) setHasCustomGlb(true);
          return res;
        }}
        onOpenWalletConnect={() => setWalletModalOpen(true)}
        onOpenFxStudio={() => setFxStudioOpen(true)}
        onOpenTrilogy={() => setTrilogyOpen(true)}
        onOpenMarketplace={() => {
          setMarketplaceTab('publish');
          setMarketplaceOpen(true);
        }}
      />

      {/* Collector Milestones, Daily Challenge & Personal Lookbook Modal */}
      <MilestonesModal
        open={milestonesOpen}
        retention={retention}
        milestones={milestones}
        dailyChallenge={dailyChallenge}
        lookbook={lookbook}
        onClose={() => setMilestonesOpen(false)}
        onSaveLookToLookbook={(name) => {
          const pose = viewportRef.current?.getCameraPose();
          if (!pose) return;
          saveLookToStorage(settings, pose);
          setHasSavedLook(true);
          const nextBook = saveLookbookEntry(name, settings, pose);
          setLookbook(nextBook);
          updateRetention((r) => (r.hasSharedLook ? r : { ...r, hasSharedLook: true }));
          showToast('Saved look to your Studio Lookbook');
        }}
        onApplyLookbookEntry={(entry) => {
          setSettings((prev) => ({
            ...entry.settings,
            soundEnabled: prev.soundEnabled,
          }));
          viewportRef.current?.setCameraPose(entry.camera);
          showToast(`Restored "${entry.name}"`);
        }}
        onShareLookbookEntry={async (entry) => {
          const url = buildShareableLookUrl(entry.settings, entry.camera);
          try {
            await navigator.clipboard.writeText(url);
            showToast(`Copied share URL for "${entry.name}"`);
          } catch {
            showToast('Share URL ready');
          }
          updateRetention((r) => (r.hasSharedLook ? r : { ...r, hasSharedLook: true }));
        }}
        onDeleteLookbookEntry={(id) => {
          setLookbook(deleteLookbookEntry(id));
          showToast('Removed look from Lookbook');
        }}
      />

      {/* Phase 3 & 5 Capture Preview + Share Loop Modal */}
      <CaptureShareModal
        artifact={captureArtifact}
        onClose={handleCloseCaptureModal}
        onShareTracked={() => {
          updateRetention((r) => (r.hasSharedLook ? r : { ...r, hasSharedLook: true }));
          setTelemetry((prev) => {
            const updated = {
              ...prev,
              actions: { ...prev.actions, shares: prev.actions.shares + 1 },
            };
            saveTelemetry(updated);
            return updated;
          });
        }}
        onSelectSovereign={() => handleSelectPreset('sovereign')}
        onOpenNftStudio={() => setNftStudioOpen(true)}
      />

      {/* Phase 0 & 4 Ratings Scorecard + Anonymous Telemetry Modal (Dev Only — hidden when production sealed) */}
      <TelemetryScorecardModal
        open={scorecardOpen && !productionSealed}
        telemetry={telemetry}
        fpsHistory={fpsHistory}
        scorecard={scorecard}
        qualityTier={qualityTier}
        manualTierOverride={manualTierOverride}
        privateFeedback={privateFeedback}
        hasCustomGlb={hasCustomGlb}
        onClose={() => setScorecardOpen(false)}
        onUpdateScorecard={(next) => {
          setScorecard(next);
          saveRatingsScorecard(next);
        }}
        onSetQualityTier={handleSetQualityTier}
        onUploadGlb={async (file) => {
          const res = (await viewportRef.current?.loadCustomGlb(file)) ?? {
            ok: false,
            message: 'Viewport unavailable',
          };
          if (res.ok) setHasCustomGlb(true);
          return res;
        }}
        onClearCustomGlb={() => {
          viewportRef.current?.clearCustomGlb();
          setHasCustomGlb(false);
        }}
        onTriggerFallbackPreview={() => setForceFallbackPreview(true)}
        onOpenRatingPrompt={() => {
          setScorecardOpen(false);
          setRatingPromptOpen(true);
        }}
      />

      {/* Phase 5 Smart 30-Day Gated Rating Prompt */}
      <RatingPromptModal
        open={ratingPromptOpen}
        onClose={() => setRatingPromptOpen(false)}
        onSubmitPrivateFeedback={(dimension, note) => {
          const updated = savePrivateFeedback(dimension, note);
          setPrivateFeedback(updated);
          showToast('Private feedback saved');
        }}
        onPositiveReviewCompleted={(stars) => {
          const nextScore: RatingsScorecard = {
            ...scorecard,
            delight: Math.max(scorecard.delight, stars),
            updatedAt: new Date().toISOString(),
          };
          setScorecard(nextScore);
          saveRatingsScorecard(nextScore);
          showToast(`Thanks for your ${stars}-star rating`);
        }}
      />

      {/* Vann Family Ventures LLC Legal Modal */}
      <LegalModal
        topic={legalTopic}
        onSelectTopic={(t) => setLegalTopic(t)}
        onClose={() => setLegalTopic(null)}
      />

      {/* AI Studio Hub (Gemini AI Suite, ElevenLabs, Pinata IPFS, Genie 4, Cloud SQL Vault) */}
      <AiStudioHubModal
        open={aiStudioOpen}
        initialTab={aiStudioTab}
        firebaseUser={firebaseUser}
        nftListings={nftListings}
        captureRelicPng={() => viewportRef.current?.capturePng() ?? null}
        onSignInGoogle={async () => {
          try {
            const u = await signInWithGoogle();
            showToast(`Signed in as ${u.displayName || u.email}`);
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'Google Sign-In cancelled');
          }
        }}
        onSignOutGoogle={async () => {
          await signOutGoogle();
          showToast('Signed out of Cloud Vault');
        }}
        onClose={() => setAiStudioOpen(false)}
        onToast={showToast}
      />

      {/* Google Maps Platform Global Vault & Gallery Explorer */}
      <VaultMapModal
        open={vaultMapOpen}
        onClose={() => setVaultMapOpen(false)}
      />

      {/* Phase 2: 3 × 7s NFT Trilogy Sequencer (21s Master Reel) */}
      <TrilogySequencerModal
        open={trilogyOpen}
        audioEngine={audioEngine}
        sovereignUnlocked={telemetry.actions.captures >= 5 || activePlan === 'sovereign'}
        getCanvas={() => viewportRef.current?.getCanvasElement() ?? null}
        captureSnapshot={() => viewportRef.current?.capturePng() ?? null}
        onApplyStageStep={(step) => {
          setSettings((prev) => ({
            ...prev,
            preset: step.preset,
            exposure: PRESETS[step.preset].defaultExposure,
            specimenId: step.specimenId,
            soundEnabled: step.enableAudio ? true : prev.soundEnabled,
          }));
          if (step.enableAudio) {
            audioEngine.setEnabled(true, step.preset);
          }
          viewportRef.current?.triggerCamera(step.cameraAction);
        }}
        onPublishToMarketplace={(draft) => {
          setPendingTrilogyDraft(draft);
          setTrilogyOpen(false);
          setMarketplaceTab('publish');
          setMarketplaceOpen(true);
        }}
        onClose={() => setTrilogyOpen(false)}
        onToast={showToast}
      />

      {/* In-App Collection Marketplace, Base RWA+ Mint Intake & Live Floor */}
      <MarketplaceModal
        open={marketplaceOpen}
        initialTab={marketplaceTab}
        pendingTrilogyDraft={pendingTrilogyDraft}
        settings={settings}
        wallet={wallet}
        localNftListings={nftListings}
        captureSnapshot={() => viewportRef.current?.capturePng() ?? null}
        onClearPendingDraft={() => setPendingTrilogyDraft(null)}
        onOpenWalletConnect={() => setWalletModalOpen(true)}
        onOpenTrilogy={() => {
          setMarketplaceOpen(false);
          setTrilogyOpen(true);
        }}
        onOpenNftStudio={() => {
          setMarketplaceOpen(false);
          setNftStudioOpen(true);
        }}
        onOpenAiTab={(tab) => {
          setMarketplaceOpen(false);
          setAiStudioTab(tab);
          setAiStudioOpen(true);
        }}
        onOpenMaps={() => {
          setMarketplaceOpen(false);
          setVaultMapOpen(true);
        }}
        onClose={() => setMarketplaceOpen(false)}
        onToast={showToast}
      />

      {/* Base Mainnet Smart Contract Studio (Dev Audit/Compile/Deploy -> Production Seal) */}
      <BaseContractStudioModal
        open={contractStudioOpen}
        productionSealed={productionSealed}
        activeContract={activeContract}
        wallet={wallet}
        onOpenWalletConnect={() => setWalletModalOpen(true)}
        onContractStateChanged={refreshContractState}
        onClose={() => setContractStudioOpen(false)}
        onToast={showToast}
      />

      {/* Phase 2 Keyboard Shortcuts Reference Modal */}
      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard shortcuts"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#0c1018] border border-slate-700/90 p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Keyboard Shortcuts</h2>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                aria-label="Close shortcuts"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 divide-y divide-slate-800/80 text-xs">
              {[
                ['Cmd / Ctrl + K', 'Toggle Generative Sound-Field'],
                ['S', 'Enter / Exit Creative Screensaver'],
                ['R', 'Reset Camera View'],
                ['F', 'Focus Hero Relic'],
                ['G', 'Toggle Spatial Reference Grid'],
                ['Space', 'Pause / Resume Motion / Auto-Rotate'],
                ['H', 'Hide / Show Controls (Zen Mode)'],
                ['1 – 6', 'Switch Lighting Story Presets'],
                ['Esc', 'Exit Screensaver or Close Modal'],
              ].map(([keys, desc]) => (
                <div key={keys} className="flex items-center justify-between py-2.5">
                  <span className="text-slate-300">{desc}</span>
                  <kbd className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 font-mono text-[11px] text-slate-200">
                    {keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

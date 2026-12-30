'use client';

/**
 * Learner desk shell (Pedagogy V2 / P14). This module owns desk state, the AI mission request
 * boundary, local quest launching and the blessing hand-off to the game store. Its extracted
 * pieces live under `./input/`: pure helpers (`inputHelpers.ts`), the attachment-intake hook
 * (`useMaterialAttachments.ts`), and the presentational Kid Focus toggle, practice plan,
 * zero-AI shortcuts and studio tools card. Pedagogy V3 / Q03 adds the Memory Echo Ready card
 * (`./input/MemoryEchoCard.tsx`): the desk reads local learning evidence on every refresh and, when a
 * 24h / 7d retention probe is due, offers it as one calm, zero-AI `startGame(..., 'srs')` tap.
 *
 * True Montessori Quiet Kid Focus Desk: in Kid Focus Mode the desk is bookstore-quiet — the toggle, the
 * Continue card, the Memory Echo (only when due), the storybook shelf, Lumi's greeting, and the quiet status
 * row. The Daily Flame (streak / XP counter) is not shown there at all, and the practice plan folds to its
 * quiet invitation (`PracticePlanPanel quiet`). It also hosts "My Living Tome Anthology"
 * (`./story/MyTomeAnthologyModal.tsx`): once a page is lit or a Page 6 is written, one calm button opens the
 * learner's whole restored book and its printable keepsake.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useGameStore, Monster } from '@/store/gameStore';
import { useSettingsStore } from '@/store/settingsStore';
import { translations } from '@/lib/translations';
import { generateQuestionPack } from '@/lib/ai/questionPipeline';
import { AnimatePresence } from 'framer-motion';
import { SAMPLE_LEVELS, SampleLevel } from '@/lib/sampleLevels';
import { BlessingSelection, Blessing, BlessingEffect } from './BlessingSelection';
import { DailyChallenge } from './DailyChallenge';
import { SRSDashboard } from './SRSDashboard';
import { FSRSCard, db, getPlayerProfile, type LearningEvent, type ObjectiveMasteryRecord } from '@/db/db';
import { normalizeMissionMonsters } from '@/lib/data/missionSanitizer';
import { parseUnitPackJson, unitPackToMonsters, type ReviewedUnitPack } from '@/lib/data/unitPack';
import { selectAdaptiveSessionItems } from '@/lib/data/adaptiveSessionPlanner';
import { setActiveUnitPack } from '@/lib/data/learningRunAdapter';
import { GOLDEN_UNIT_PACK } from '@/lib/data/goldenUnitPack';
import { deriveStoryCodex, type StoryCodexSummary } from '@/lib/data/storyCodex';
import { StoryCodexModal } from './StoryCodexModal';
import { getGremlin, gremlinName, type GremlinId } from '@/lib/data/gremlins';
import { selectGremlinPracticeItems } from '@/lib/data/gremlinPractice';
import { PACK_SHARE_HASH_PREFIX, decodePackShareHash } from '@/lib/data/packShareBundle';
import { TomeCompanion } from './TomeCompanion';
import { getDailyPracticePlan, PracticePlan } from '@/lib/data/dailyPracticePlan';
import { buildDailyFlameStatus, DailyFlameStatus } from '@/lib/data/dailyFlame';
import type { LearningObjectiveId } from '@/lib/data/learningObjectives';
import { buildMemoryEchoLaunch, type MemoryEchoLaunch } from '@/lib/data/retentionProbeResolver';
import { buildTomeContinuation } from '@/lib/data/tomeContinuity';
import { buildTomeAnthology } from '@/lib/data/tomeAnthology';
import { listAllMyStoryPages, type MyStoryPageEntry } from '@/lib/data/tomeMyPages';
import { DailyFlameCard } from './DailyFlameCard';
import type { AIProvider } from '@/lib/ai/modelOptions';
import { analyzeLocalMaterial, planLocalQuest } from '@/lib/data/localMaterialPlanner';
import { buildLocalQuest } from '@/lib/data/localQuestionTemplates';
import { buildOfflineEvidencePlan, cardsToMonsters, readFileAsText } from './input/inputHelpers';
import { useMaterialAttachments } from './input/useMaterialAttachments';
import { LearnerFocusToggle } from './input/LearnerFocusToggle';
import { ContinueTomeCard } from './input/ContinueTomeCard';
import { TomeChapterReaderModal } from './story/TomeChapterReaderModal';
import { MyTomeAnthologyModal, TomeAnthologyTrigger } from './story/MyTomeAnthologyModal';
import { PracticePlanPanel } from './input/PracticePlanPanel';
import { PackShortcutsSection } from './input/PackShortcutsSection';
import { MaterialComposerPanel } from './input/MaterialComposerPanel';
import { MemoryEchoCard } from './input/MemoryEchoCard';
import { OfflineStatusBadge } from './offline/OfflineStatusBadge';
import { SeatSwitcher } from './offline/SeatSwitcher';
import {
    EvaluatorSandboxBanner,
    EvaluatorSandboxModal,
    EvaluatorSandboxTrigger
} from './sandbox/EvaluatorSandboxModal';

// Store blessing effect for the current run (passed to game state)
let currentBlessingEffect: BlessingEffect | null = null;
export function getCurrentBlessingEffect() { return currentBlessingEffect; }

export function InputSection() {
    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [fallbackLevel, setFallbackLevel] = useState<SampleLevel | null>(null);
    const [showBlessingSelection, setShowBlessingSelection] = useState(false);
    const [pendingQuestions, setPendingQuestions] = useState<{ monsters: Monster[]; context: string } | null>(null);
    const [showDailyChallenge, setShowDailyChallenge] = useState(false);
    const [showSRSDashboard, setShowSRSDashboard] = useState(false);
    const [showEvaluatorSandbox, setShowEvaluatorSandbox] = useState(false);
    const sandboxTriggerRef = useRef<HTMLButtonElement | null>(null);
    const [practicePlan, setPracticePlan] = useState<PracticePlan | null>(null);
    const [dailyFlameStatus, setDailyFlameStatus] = useState<DailyFlameStatus | null>(null);
    const [isPlanLoading, setIsPlanLoading] = useState(false);
    const [planError, setPlanError] = useState('');
    // Pedagogy V3 / Q03: the due 24h / 7d Memory Echo plan for this desk, or null when nothing is due
    // (or local evidence could not be read, which must never take the desk down with it).
    const [memoryEcho, setMemoryEcho] = useState<MemoryEchoLaunch | null>(null);
    const [deskEvents, setDeskEvents] = useState<LearningEvent[]>([]);
    const [myPages, setMyPages] = useState<Record<string, MyStoryPageEntry>>({});
    // Read My Tome (Living Tome V6 closure): the built-in chapter currently open in the reader dialog, or null,
    // plus the button that opened it so focus can go back to it on close (a mobile tap does not always focus a button).
    const [readingPackId, setReadingPackId] = useState<string | null>(null);
    const [readerTrigger, setReaderTrigger] = useState<HTMLElement | null>(null);
    // My Living Tome Anthology: the whole-book dialog and the button that opened it (focus returns there on close).
    const [showAnthology, setShowAnthology] = useState(false);
    const [anthologyTrigger, setAnthologyTrigger] = useState<HTMLElement | null>(null);
    const { startGame, startLearningRun } = useGameStore();
    const { apiKey, apiProvider, model, setSettingsOpen, language, learnerFocusMode, setLearnerFocusMode, ttsEnabled } = useSettingsStore();
    const t = translations[language];
    const {
        attachments,
        fileInputRef,
        handlePaste,
        handleDrop,
        handleDragOver,
        handleFilesSelected,
        handleOpenFilePicker,
        handleRemoveAttachment
    } = useMaterialAttachments({ t, setInput });

    // Memory Echo readiness (Q03) is derived purely from local learning events and reviewed story
    // packs: no AI provider, no network, and no write. A failing read (fresh profile, private mode,
    // a closed database) simply leaves the card hidden instead of crashing the desk.
    const refreshMemoryEcho = useCallback(async () => {
        setMyPages(listAllMyStoryPages());
        let events: LearningEvent[] = [];
        try {
            events = await db.learningEvents.toArray();
        } catch (error) {
            console.error(error);
            setDeskEvents([]);
            setMemoryEcho(null);
            return;
        }
        const safeEvents = Array.isArray(events) ? events : [];
        setDeskEvents(safeEvents);
        setMemoryEcho(buildMemoryEchoLaunch(safeEvents));
    }, []);

    const tomeContinuation = useMemo(
        () => buildTomeContinuation({ events: deskEvents, memoryEcho, myPages }),
        [deskEvents, memoryEcho, myPages]
    );

    // My Living Tome Anthology: the same whole-book illumination state the Continue card and the shelf read,
    // assembled into one book that holds only the pages the learner has restored or written. Pure and read-only.
    const tomeAnthology = useMemo(
        () => buildTomeAnthology({ libraryProgress: tomeContinuation.libraryProgress, myPages }),
        [tomeContinuation, myPages]
    );

    const refreshPracticePlan = useCallback(async () => {
        setIsPlanLoading(true);
        setPlanError('');
        // Rides along on every desk refresh: mount and `wordquest:learning-evidence-updated`.
        void refreshMemoryEcho();
        try {
            const [nextPlan, profile] = await Promise.all([
                getDailyPracticePlan(),
                getPlayerProfile()
            ]);
            setPracticePlan(nextPlan);
            setDailyFlameStatus(buildDailyFlameStatus({ profile }));
        } catch (err) {
            console.error(err);
            setPlanError(language === 'zh' ? '今日计划暂时无法读取。' : 'Practice plan is unavailable right now.');
        } finally {
            setIsPlanLoading(false);
        }
    }, [language, refreshMemoryEcho]);

    useEffect(() => {
        refreshPracticePlan();
    }, [refreshPracticePlan]);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const handleEvidenceUpdate = () => {
            refreshPracticePlan();
        };
        window.addEventListener('wordquest:learning-evidence-updated', handleEvidenceUpdate);
        return () => {
            window.removeEventListener('wordquest:learning-evidence-updated', handleEvidenceUpdate);
        };
    }, [refreshPracticePlan]);

    // Deep-link `/demo?sandbox=open` (Open Pedagogy V5 / S03): opens the 60-second Evaluator Sandbox
    // once and clears the query parameter without reloading, so refreshes stay calm.
    useEffect(() => {
        if (typeof window === 'undefined') return;
        const params = new URLSearchParams(window.location.search);
        if (params.get('sandbox') !== 'open') return;
        setShowEvaluatorSandbox(true);
        params.delete('sandbox');
        const nextQuery = params.toString();
        const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
        if (typeof window.history?.replaceState === 'function') {
            window.history.replaceState(null, '', nextUrl);
        }
    }, []);

    // Memory Echo (Pedagogy V3 / Q01 + Q03): the launch already holds reviewed, zero-support
    // `delayed-probe` monsters and a privacy-safe banner context, so it starts exactly like the
    // spaced-review path (`source: 'srs'`). No AI request, no pack switch, no blessing carried over.
    const handleLaunchMemoryEcho = useCallback((launch: MemoryEchoLaunch) => {
        if (!launch || launch.monsters.length === 0) return;
        currentBlessingEffect = null;
        startGame(launch.monsters, launch.context, 'srs');
    }, [startGame]);

    const handleStartLearningRun = useCallback(async () => {
        setIsPlanLoading(true);
        setPlanError('');
        try {
            let nextPlan: PracticePlan;
            try {
                nextPlan = await getDailyPracticePlan();
            } catch (error) {
                console.error(error);
                nextPlan = practicePlan || buildOfflineEvidencePlan();
                setPlanError(language === 'zh'
                    ? '本地学习记录暂时不可用，已载入安全的离线路线。'
                    : 'Local learning records were unavailable, so a safe offline route was loaded.');
            }
            setPracticePlan(nextPlan);
            currentBlessingEffect = null;
            startLearningRun(nextPlan);
        } catch (err) {
            console.error(err);
            setPlanError(language === 'zh' ? '无法启动证据远征。' : 'Could not launch the evidence expedition.');
        } finally {
            setIsPlanLoading(false);
        }
    }, [language, practicePlan, startLearningRun]);

    const handleGenerate = async () => {
        if (!input.trim()) return;
        if (!apiKey) {
            setSettingsOpen(true);
            return;
        }

        setIsLoading(true);
        setError('');
        setFallbackLevel(null);

        try {
            // Game level (globalLevel) is progression, not English proficiency.
            // Mission difficulty comes from the material profile; do not pass a
            // learner level derived from XP here.
            const data = await fetchMissionWithRetry(input, apiKey, model, apiProvider);
            if (!data.monsters || !Array.isArray(data.monsters)) {
                throw new Error('Invalid data format received from AI');
            }

            // Monsters are already normalized by the orchestrator (plan -> generate -> critique).
            setPendingQuestions({ monsters: data.monsters as Monster[], context: input });
            setShowBlessingSelection(true);
            setFallbackLevel(null);
            setError('');
        } catch (err) {
            const message = err instanceof Error ? err.message : '';
            console.error(err);
            const isRateLimit = /429|rate limit|Too Many Requests/i.test(message);
            setError(isRateLimit ? t.input.throttled : t.input.error);
            const sample = SAMPLE_LEVELS[Math.floor(Math.random() * SAMPLE_LEVELS.length)];
            setFallbackLevel(sample);
        } finally {
            setIsLoading(false);
        }
    };

    const handleUseSample = () => {
        if (!fallbackLevel) return;
        const normalizedMonsters = normalizeMissionMonsters(fallbackLevel.monsters, {
            sourceText: `${fallbackLevel.title}\n${fallbackLevel.context}`
        });
        // Store sample and show blessing selection
        setPendingQuestions({
            monsters: normalizedMonsters,
            context: `${fallbackLevel.title}\n${fallbackLevel.context}`
        });
        setShowBlessingSelection(true);
        setFallbackLevel(null);
        setError('');
    };

    const handleStartLocalQuest = () => {
        void handleStartLearningRun();
    };

    // Read My Tome (Living Tome V6 closure): opens a built-in chapter in the reader dialog on exactly the pages the
    // whole-book model shows lit. Reading is never scored; the only write inside is Page 6 (local, seat-isolated),
    // and the card itself broadcasts the desk refresh event so `authoredMyPagesCount` and the `Page 6` badges update at once.
    const handleReadPack = useCallback((pack: ReviewedUnitPack, trigger: HTMLElement) => {
        setReaderTrigger(trigger);
        setReadingPackId(pack.packId);
    }, []);
    const handleCloseReader = useCallback(() => setReadingPackId(null), []);
    const readingChapterState = readingPackId ? tomeContinuation.libraryProgress.byPackId[readingPackId] : undefined;

    // My Living Tome Anthology: opening it only opens a read-only dialog (no session, no settings, no AI).
    const handleOpenAnthology = useCallback((trigger: HTMLElement) => {
        setAnthologyTrigger(trigger);
        setShowAnthology(true);
    }, []);
    const handleCloseAnthology = useCallback(() => setShowAnthology(false), []);

    // Local material analysis is pure and deterministic; it re-runs as the
    // learner edits the composer and never contacts an AI provider.
    const materialAnalysis = useMemo(
        () => (input.trim() ? analyzeLocalMaterial(input) : null),
        [input]
    );
    const [showMaterialBrief, setShowMaterialBrief] = useState(false);
    const [localQuestError, setLocalQuestError] = useState('');

    // Unit pack import + Story Codex shortcuts (T11): both paths are fully local.
    const packFileInputRef = useRef<HTMLInputElement | null>(null);
    const [packNotice, setPackNotice] = useState('');
    const [packError, setPackError] = useState('');
    const [showCodex, setShowCodex] = useState(false);
    const [codex, setCodex] = useState<StoryCodexSummary | null>(null);

    const MAX_PACK_SESSION_ITEMS = 10;

    // A student session draws practice items only; probes and transfer items are
    // reserved for scheduled measurement and never surface in a free session.
    // First visit honors the author's narrative order; returning visits adapt to local
    // memory traces (unseen -> unresolved misses -> forgetting decay + ZPD interleaving).
    const startSessionFromPack = useCallback((pack: ReviewedUnitPack) => {
        const plan = selectAdaptiveSessionItems({
            items: pack.items,
            limit: MAX_PACK_SESSION_ITEMS,
            events: deskEvents
        });
        const practice = plan.items;
        if (practice.length === 0) {
            setPackError(t.input.packImportInvalid.replace('{reason}', 'practice'));
            return;
        }
        setActiveUnitPack(pack);
        currentBlessingEffect = null;
        startGame(
            unitPackToMonsters({ ...pack, items: practice }),
            `Unit Pack: ${pack.title}`,
            'battle'
        );
        setPackError('');
        setPackNotice(t.input.packImported.replace('{title}', pack.title).replace('{count}', String(practice.length)));
    }, [deskEvents, startGame, t]);

    const handleImportPackFile = useCallback(async (file: File) => {
        setPackError('');
        setPackNotice('');
        let text: string;
        try {
            text = await readFileAsText(file);
        } catch (error) {
            console.error(error);
            setPackError(t.input.packImportUnreadable);
            return;
        }
        const result = parseUnitPackJson(text);
        if (!result.valid || !result.pack) {
            const reason = result.errors[0] ?? 'unknown';
            setPackError(t.input.packImportInvalid.replace('{reason}', reason));
            return;
        }
        startSessionFromPack(result.pack);
    }, [startSessionFromPack, t]);

    const handleOpenCodex = useCallback(async () => {
        let events: LearningEvent[] = [];
        let mastery: ObjectiveMasteryRecord[] = [];
        try {
            [events, mastery] = await Promise.all([db.learningEvents.toArray(), db.objectiveMastery.toArray()]);
        } catch (error) {
            // Local records unavailable: show an honest, empty codex instead of crashing.
            console.error(error);
        }
        setCodex(deriveStoryCodex({ events, mastery, now: Date.now() }));
        setShowCodex(true);
    }, []);

    // Zero-server share-link import (V4 / R02): a `#wqpack=` fragment never leaves the browser, so the
    // pack arrives with no request at all. The hash is consumed on mount and on `hashchange`, then cleared
    // with replaceState so a reload does not import it again. A tampered or oversized link shows the same
    // calm bilingual error as a bad `.wqpack.json` and never touches the active pack.
    const [sharedPack, setSharedPack] = useState<ReviewedUnitPack | null>(null);
    useEffect(() => {
        if (typeof window === 'undefined' || typeof window.location === 'undefined') return;
        const consumeShareHash = () => {
            const hash = window.location.hash;
            if (typeof hash !== 'string' || !hash.startsWith(PACK_SHARE_HASH_PREFIX)) return;
            const result = decodePackShareHash(hash);
            if (result.valid) {
                setActiveUnitPack(result.pack);
                setSharedPack(result.pack);
                setPackError('');
                setPackNotice(
                    t.input.packShareLoaded
                        .replace('{title}', result.pack.title)
                        .replace('{count}', String(result.pack.items.length))
                );
            } else {
                setSharedPack(null);
                setPackNotice('');
                setPackError(t.input.packShareInvalid.replace('{reason}', result.error));
            }
            try {
                window.history.replaceState(null, '', window.location.pathname + window.location.search);
            } catch {
                // A browser that refuses the URL change leaves the hash; the pack is still registered.
            }
        };
        consumeShareHash();
        window.addEventListener('hashchange', consumeShareHash);
        return () => window.removeEventListener('hashchange', consumeShareHash);
    }, [t]);

    // Anti-Gremlin Playbook (P01 -> P08): "Counter-attack this Gremlin" launches a short,
    // targeted, zero-AI practice session for that Gremlin's objectives. Only reviewed
    // `practice` items are ever drawn, so no measurement context is ever spent here.
    const handlePracticeGremlin = useCallback((gremlinId: GremlinId, objectiveIds: LearningObjectiveId[]) => {
        // Close the playbook first: the session (or the calm notice) replaces it either way.
        setShowCodex(false);
        const selection = selectGremlinPracticeItems(objectiveIds);
        const gremlin = getGremlin(gremlinId);
        if (selection.monsters.length === 0 || !gremlin) {
            setPackNotice('');
            setPackError(t.input.gremlinPracticeUnavailable);
            return;
        }
        if (selection.goldenPackCount > 0) {
            // The session restores Golden Pack pages, so expedition nodes and repair siblings keep drawing from it.
            setActiveUnitPack(GOLDEN_UNIT_PACK);
        }
        currentBlessingEffect = null;
        const title = t.input.gremlinPracticeTitle.replace('{gremlin}', gremlinName(gremlin, language));
        // No revenge-queue merge: the counter-attack holds only its targeted items.
        startGame(selection.monsters, title, 'battle', null, { includeRevengeQueue: false });
        setPackError('');
        setPackNotice(t.input.packImported.replace('{title}', title).replace('{count}', String(selection.monsters.length)));
    }, [language, startGame, t]);

    const handleStartMaterialQuest = (selectedTargetIds: string[]) => {
        if (!materialAnalysis) return;
        const plan = planLocalQuest(materialAnalysis, selectedTargetIds);
        if (plan.status !== 'ready') {
            setLocalQuestError(t.input.localQuestBuildError);
            return;
        }
        const built = buildLocalQuest(materialAnalysis.material, plan.items);
        if (built.status !== 'ready' || built.sanitizedMonsters.length === 0) {
            setLocalQuestError(t.input.localQuestBuildError);
            return;
        }
        setLocalQuestError('');
        setShowMaterialBrief(false);
        currentBlessingEffect = null;
        startGame(
            built.sanitizedMonsters,
            `Local Material Quest\n${materialAnalysis.material.slice(0, 60)}`,
            'battle'
        );
    };

    const handleBlessingSelected = (blessing: Blessing) => {
        if (!pendingQuestions) return;

        // Store the blessing effect for game state to use
        currentBlessingEffect = blessing.effect;

        // Apply starting gold bonus if present
        const { startGame: start, addGold, heal } = useGameStore.getState();

        // Start the game
        start(pendingQuestions.monsters, pendingQuestions.context);

        // Apply blessing effects
        if (blessing.effect.startingGold) {
            addGold(blessing.effect.startingGold);
        }
        if (blessing.effect.maxHealthMod && blessing.effect.maxHealthMod > 0) {
            heal(blessing.effect.maxHealthMod);
        }

        // Clean up
        setShowBlessingSelection(false);
        setPendingQuestions(null);
    };

    const handleSkipBlessing = () => {
        if (!pendingQuestions) return;
        currentBlessingEffect = null;
        startGame(pendingQuestions.monsters, pendingQuestions.context);
        setShowBlessingSelection(false);
        setPendingQuestions(null);
    };

    return (
        <>
            {/* Blessing Selection Modal */}
            <AnimatePresence>
                {showBlessingSelection && (
                    <BlessingSelection
                        onSelect={handleBlessingSelected}
                        onSkip={handleSkipBlessing}
                    />
                )}
            </AnimatePresence>

            {/* Daily Challenge Modal */}
            <DailyChallenge
                isOpen={showDailyChallenge}
                onClose={() => setShowDailyChallenge(false)}
            />

            {/* SRS Dashboard Modal */}
            <SRSDashboard
                isOpen={showSRSDashboard}
                onClose={() => setShowSRSDashboard(false)}
                onStartReview={(cards: FSRSCard[]) => {
                    const monsters = cardsToMonsters(cards);
                    const normalized = normalizeMissionMonsters(monsters);
                    if (normalized.length > 0) {
                        startGame(normalized, 'SRS Review', 'srs');
                    }
                }}
                onStartMemoryEcho={handleLaunchMemoryEcho}
            />

            <div className="w-full max-w-2xl mx-auto p-6">
                {/*
                 * Kid Focus Mode (Pedagogy V2 / P08): one tap folds the researcher/educator studio
                 * (material composer, OCR/attachments, AI mission controls, sample missions) away
                 * and leaves a calm storybook desk. It is presentation only: nothing is deleted,
                 * no evidence or AI boundary changes, and the default stays OFF so every existing
                 * cold-start flow that expects the material composer keeps working.
                 *
                 * True Montessori quiet desk (Living Tome V6): the mode also keeps the streak / XP counter
                 * (Daily Flame) off the child's desk and asks the practice plan for its quiet invitation.
                 * The expedition itself stays, because the calm desk has always promised it — the toggle hint,
                 * Lumi's greeting, and the cold-start contracts ("a zero-key learner in Focus Mode still reaches
                 * the expedition", the Kid Focus browser flow) all name it — it just no longer arrives with
                 * the researcher's step list, support-level chips, and extra buttons.
                 */}
                <EvaluatorSandboxBanner
                    language={language}
                    onOpenSandbox={() => setShowEvaluatorSandbox(true)}
                />

                <LearnerFocusToggle
                    enabled={learnerFocusMode}
                    onToggle={() => setLearnerFocusMode(!learnerFocusMode)}
                    t={t}
                    language={language}
                />

                <ContinueTomeCard
                    suggestion={tomeContinuation}
                    language={language}
                    onLaunchChapter={startSessionFromPack}
                    onLaunchMemoryEcho={handleLaunchMemoryEcho}
                    onReadChapter={handleReadPack}
                />

                {/* My Living Tome Anthology: one calm button for the whole restored book, once there is a page to show.
                    It stays in Kid Focus Mode and Full Mode alike and only opens the read-only viewer. */}
                <TomeAnthologyTrigger
                    anthology={tomeAnthology}
                    language={language}
                    onOpen={handleOpenAnthology}
                />

                {/* The Daily Flame (streak days, XP goal, percentage) is educator-and-full-desk information: it never
                    appears on the quiet Kid Focus desk. */}
                {!learnerFocusMode && dailyFlameStatus && (
                    <DailyFlameCard status={dailyFlameStatus} language={language} />
                )}

                <PracticePlanPanel
                    plan={practicePlan}
                    isLoading={isPlanLoading}
                    error={planError}
                    language={language}
                    quiet={learnerFocusMode}
                    onStart={() => void handleStartLearningRun()}
                    onRefresh={refreshPracticePlan}
                    onOpenSrs={() => setShowSRSDashboard(true)}
                    onOpenDaily={() => setShowDailyChallenge(true)}
                />

                {/*
                 * Memory Echo Ready (Q03): sits above the pack shortcuts, so it stays on the desk in both Kid
                 * Focus Mode and Full Mode, and renders nothing at all while no echo is due.
                 */}
                <MemoryEchoCard launch={memoryEcho} language={language} onLaunch={handleLaunchMemoryEcho} />

                <PackShortcutsSection
                    t={t}
                    language={language}
                    packFileInputRef={packFileInputRef}
                    onImportPackFile={handleImportPackFile}
                    onLaunchPack={startSessionFromPack}
                    onOpenCodex={handleOpenCodex}
                    packNotice={packNotice}
                    packError={packError}
                    sharedPack={sharedPack}
                    libraryProgress={tomeContinuation.libraryProgress}
                    onReadPack={handleReadPack}
                />

                {/* Kid Focus Mode swaps the whole studio card for a calm Lumi greeting; both are presentation only. */}
                {learnerFocusMode && (
                    <section
                        className="rounded-3xl border border-primary/20 bg-card/70 p-5 shadow-xl backdrop-blur-sm"
                        aria-label={t.input.learnerFocusToggleOn}
                        data-testid="learner-focus-desk"
                    >
                        <TomeCompanion mood="curious" message={t.input.learnerFocusGreeting} t={t} language={language} />
                        <p className="mt-3 text-xs leading-relaxed text-muted-foreground" data-testid="learner-focus-caption">
                            {t.input.learnerFocusCaption}
                        </p>
                    </section>
                )}
                {!learnerFocusMode && (
                    <>
                        <div
                            className="my-6 flex items-center gap-3"
                            data-testid="studio-zone-divider"
                        >
                            <div className="h-px flex-1 bg-border" aria-hidden="true" />
                            <span className="text-[11px] font-black uppercase tracking-[0.14em] text-muted-foreground">
                                {language === 'zh' ? '进阶工坊 · 自定义材料与 AI 出题' : 'Educator & Custom Material Studio'}
                            </span>
                            <div className="h-px flex-1 bg-border" aria-hidden="true" />
                        </div>
                        <MaterialComposerPanel
                            t={t}
                            language={language}
                            input={input}
                            onInputChange={setInput}
                            attachments={attachments}
                            fileInputRef={fileInputRef}
                            onFilesSelected={handleFilesSelected}
                            onOpenFilePicker={handleOpenFilePicker}
                            onRemoveAttachment={handleRemoveAttachment}
                            onPaste={handlePaste}
                            onDrop={handleDrop}
                            onDragOver={handleDragOver}
                            materialAnalysis={materialAnalysis}
                            showMaterialBrief={showMaterialBrief}
                            onShowMaterialBrief={() => setShowMaterialBrief(true)}
                            onDismissMaterialBrief={() => setShowMaterialBrief(false)}
                            onStartMaterialQuest={handleStartMaterialQuest}
                            localQuestError={localQuestError}
                            error={error}
                            fallbackLevel={fallbackLevel}
                            onUseSample={handleUseSample}
                            apiKey={apiKey}
                            model={model}
                            isLoading={isLoading}
                            onGenerate={handleGenerate}
                            onStartLocalQuest={handleStartLocalQuest}
                            onConnectAi={() => setSettingsOpen(true)}
                            onOpenSrs={() => setShowSRSDashboard(true)}
                            onOpenDaily={() => setShowDailyChallenge(true)}
                        />
                    </>
                )}

                {/**
                 * Classroom resilience pill (V4 / R01): one quiet footer line in Kid Focus Mode and Full Mode
                 * alike. In Kid Focus Mode it is the last thing on the desk. It only reports device state (online, offline-first worker active) so a teacher can
                 * see at a glance that a tablet will keep working without Wi-Fi; it changes no studio
                 * control, no AI boundary, and no learning record. Beside it, the anonymous seat pill (V4 / R04)
                 * names the learner slot this device is showing and opens the seat picker, so a shared tablet
                 * can change hands without mixing Memory Echoes, FSRS cards, Codex seals or Casebooks.
                 */}
                <div className="mt-4 flex min-w-0 flex-wrap items-center justify-center gap-2" data-testid="offline-status-row">
                    <OfflineStatusBadge language={language} />
                    <SeatSwitcher language={language} />
                    <EvaluatorSandboxTrigger
                        language={language}
                        onOpen={() => setShowEvaluatorSandbox(true)}
                        buttonRef={sandboxTriggerRef}
                    />
                </div>
            </div>

            <EvaluatorSandboxModal
                open={showEvaluatorSandbox}
                language={language}
                onClose={() => setShowEvaluatorSandbox(false)}
                returnFocusTo={sandboxTriggerRef}
            />

            {/* Read My Tome (Living Tome V6 closure): the desk re-renders it from the live whole-book state, so a Page 6
                inscribed or cleared inside is reflected the moment the dialog closes. */}
            <TomeChapterReaderModal
                open={readingPackId !== null}
                packId={readingPackId}
                language={language}
                litPages={readingChapterState?.litPages ?? 0}
                ttsEnabled={Boolean(ttsEnabled)}
                onClose={handleCloseReader}
                returnFocusTo={readerTrigger}
            />

            {/* My Living Tome Anthology (Living Tome V6): the whole restored book, re-rendered from the live desk state, so a
                page lit or a Page 6 written elsewhere shows the moment the dialog is opened again. */}
            <MyTomeAnthologyModal
                open={showAnthology}
                anthology={tomeAnthology}
                language={language}
                onClose={handleCloseAnthology}
                returnFocusTo={anthologyTrigger}
            />

            {showCodex && codex && (
                <StoryCodexModal
                    open
                    onClose={() => setShowCodex(false)}
                    codex={codex}
                    t={t}
                    language={language}
                    onPracticeGremlin={handlePracticeGremlin}
                />
            )}
        </>
    );
}

const fetchMissionWithRetry = async (text: string, apiKey: string, model: string, apiProvider: AIProvider, learnerLevel?: number) => {
    // The plan -> generate -> critique orchestrator handles LLM calls, normalization,
    // lexical-grounding/1T/reading-skill gating, and graceful degradation. The
    // monsters it returns are already normalized, so the caller uses them directly.
    const result = await generateQuestionPack(text, {
        apiKey,
        model,
        apiProvider,
        learnerLevel,
        criticEnabled: true,
        material: text
    });
    if (result.monsters.length >= 5) {
        return { level_title: result.plan?.levelTitle ?? 'Mission', monsters: result.monsters };
    }
    throw new Error('MISSION_EMPTY');
};

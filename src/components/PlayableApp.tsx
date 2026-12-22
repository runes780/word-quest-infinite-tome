'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';
import { motion, MotionConfig } from 'framer-motion';
import { BattleInterface } from '@/components/BattleInterface';
import { InputSection } from '@/components/InputSection';
import { MistakeNotebook } from '@/components/MistakeNotebook';
import { ParentDashboard } from '@/components/ParentDashboard';
import { SettingsModal } from '@/components/SettingsModal';
import { useGameStore } from '@/store/gameStore';
import { useSettingsStore } from '@/store/settingsStore';
import { LearningRunMap } from '@/components/LearningRunMap';

const emptySubscribe = () => () => {};
const clientHydratedSnapshot = () => true;
const serverHydratedSnapshot = () => false;

export function PlayableApp() {
  const {
    questions,
    activeLearningRun,
    learningRunHydrated,
    hydrateLearningRun
  } = useGameStore();
  const { language } = useSettingsStore();
  // Match the statically prerendered English shell on the server and initial hydration pass
  // (React #418 guard), then switch immediately to the browser's saved/detected language once mounted.
  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    clientHydratedSnapshot,
    serverHydratedSnapshot
  );

  // Scroll to the top when the screen changes (home desk <-> a session, or a different session),
  // but NOT when the session queue merely grows: an immediate repair or a Twin Verification Check is
  // inserted right after an answer, and that parent effect used to run after the feedback drawer's
  // own scrollIntoView and yank the page back to the top, hiding the drawer the learner is reading
  // (surfaced by the P08 Gremlin counter-attack browser flow).
  const firstQuestionId = questions[0]?.id;
  const previousScreenRef = useRef<{ length: number; firstQuestionId: number | undefined } | null>(null);
  useEffect(() => {
    const previous = previousScreenRef.current;
    previousScreenRef.current = { length: questions.length, firstQuestionId };
    const screenChanged = previous === null
      || previous.length === 0
      || questions.length === 0
      || previous.firstQuestionId !== firstQuestionId;
    if (screenChanged) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  }, [questions.length, firstQuestionId]);

  useEffect(() => {
    hydrateLearningRun();
  }, [hydrateLearningRun]);

  useEffect(() => {
    document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en';
  }, [language]);

  const effectiveLanguage = isHydrated ? language : 'en';
  const inActiveSession = isHydrated && questions.length > 0;
  const isZh = effectiveLanguage === 'zh';
  const readyToRenderWorkspace = isHydrated && learningRunHydrated;

  return (
    <MotionConfig reducedMotion="user">
    <main className="min-h-screen bg-background text-foreground overflow-hidden relative">
      {/* Subtle Warm Ivory / Midnight Study atmosphere */}
      <div className="pointer-events-none absolute inset-0 bg-[url('/grid.svg')] bg-center opacity-50 [mask-image:linear-gradient(180deg,white,rgba(255,255,255,0))]" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-primary/5 via-transparent to-amber-500/5" />

      {isHydrated && (
        <>
          <SettingsModal />
          <MistakeNotebook />
          <ParentDashboard />
        </>
      )}

      <div className="relative z-10 container mx-auto px-4 py-6 sm:py-8 min-h-screen flex flex-col">
        <header
          className={inActiveSession ? 'text-center mb-4 pt-2' : 'text-center mb-8 pt-6 sm:mb-10 sm:pt-8'}
          data-testid="app-header"
          data-compact={inActiveSession ? 'true' : 'false'}
        >
          <motion.h1
            initial={{ y: -12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className={
              inActiveSession
                ? 'font-display text-2xl sm:text-3xl font-bold tracking-tight text-foreground'
                : 'font-display text-4xl md:text-5xl font-bold tracking-tight text-foreground mb-2'
            }
          >
            Word Quest
            <span className="text-primary"> · </span>
            <span className="text-primary">{isZh ? '无限典籍' : 'Infinite Tome'}</span>
          </motion.h1>
          {!inActiveSession && (
            <motion.p
              initial={{ y: -8, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.08 }}
              className="text-sm font-medium tracking-wide text-muted-foreground"
            >
              {isZh ? '故事书英语学习工坊 · 本地优先' : 'Storybook English Studio · Local-first'}
            </motion.p>
          )}
        </header>

        <div className="flex-1 flex flex-col justify-center">
          {!readyToRenderWorkspace ? (
            <div className="mx-auto rounded-2xl border border-border/60 bg-card/70 px-5 py-4 text-sm font-semibold text-muted-foreground">
              {isZh ? '正在读取本地学习状态…' : 'Loading local learning state…'}
            </div>
          ) : inActiveSession ? (
            <BattleInterface />
          ) : activeLearningRun ? (
            <LearningRunMap />
          ) : (
            <InputSection />
          )}
        </div>

        <footer className="text-center text-xs text-muted-foreground py-6" data-testid="app-footer">
          <p>
            {isZh
              ? '本地优先 · 学习记录仅存于本机 · 零云端追踪'
              : 'Local-first · Learning records stay on this device · Zero cloud tracking'}
          </p>
        </footer>
      </div>
    </main>
    </MotionConfig>
  );
}

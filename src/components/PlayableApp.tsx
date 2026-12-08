'use client';

import { useEffect, useRef } from 'react';
import { motion, MotionConfig } from 'framer-motion';
import { BattleInterface } from '@/components/BattleInterface';
import { InputSection } from '@/components/InputSection';
import { MistakeNotebook } from '@/components/MistakeNotebook';
import { ParentDashboard } from '@/components/ParentDashboard';
import { SettingsModal } from '@/components/SettingsModal';
import { useGameStore } from '@/store/gameStore';
import { useSettingsStore } from '@/store/settingsStore';
import { LearningRunMap } from '@/components/LearningRunMap';

export function PlayableApp() {
  const {
    questions,
    activeLearningRun,
    learningRunHydrated,
    hydrateLearningRun
  } = useGameStore();
  const { language } = useSettingsStore();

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

  return (
    <MotionConfig reducedMotion="user">
    <main className="min-h-screen bg-background text-foreground overflow-hidden relative">
      {/* Background Effects */}
      <div className="absolute inset-0 bg-[url('/grid.svg')] bg-center [mask-image:linear-gradient(180deg,white,rgba(255,255,255,0))]" />
      <div className="absolute inset-0 bg-gradient-to-tr from-primary/5 via-transparent to-purple-500/5" />

      <SettingsModal />
      <MistakeNotebook />
      <ParentDashboard />

      <div className="relative z-10 container mx-auto px-4 py-8 min-h-screen flex flex-col">
        <header className="text-center mb-12 pt-8">
          <motion.h1
            initial={{ y: -20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className="text-4xl md:text-6xl font-black tracking-tighter bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-400 mb-4"
          >
            WORD QUEST
          </motion.h1>
          <motion.p
            initial={{ y: -20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.1 }}
            className="text-muted-foreground font-medium"
          >
            INFINITE TOME PROTOCOL
          </motion.p>
        </header>

        <div className="flex-1 flex flex-col justify-center">
          {!learningRunHydrated ? (
            <div className="mx-auto rounded-2xl border border-border/60 bg-card/70 px-5 py-4 text-sm font-semibold text-muted-foreground">
              {language === 'zh' ? '正在读取本地学习状态…' : 'Loading local learning state…'}
            </div>
          ) : questions.length > 0 ? (
            <BattleInterface />
          ) : activeLearningRun ? (
            <LearningRunMap />
          ) : (
            <InputSection />
          )}
        </div>

        <footer className="text-center text-sm text-muted-foreground py-8">
          <p>{language === 'zh' ? '系统状态：在线 | 神经链接：已激活' : 'System Status: ONLINE | Neural Link: ACTIVE'}</p>
        </footer>
      </div>
    </main>
    </MotionConfig>
  );
}

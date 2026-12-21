'use client';

import { useSettingsStore } from '@/store/settingsStore';
import { ThemeScript, StickyNav } from './components';
import { LandingCopyProvider } from './landingI18n';
import {
  HeroSection,
  ProblemSection,
  SolutionSection,
  StrategyPouchSection,
  GremlinsSection,
  StorybookSection,
  LearningLoopSection,
  ProductPreviewSection,
  GuardianEvidenceSection,
  ResponsibleAISection,
  StatusSection,
  AudienceSection,
  DifferentiatorsSection,
  FeedbackSection,
  TechStackSection,
  MaintainerSection,
  FooterSection,
} from './sections';

export function LandingPage() {
  const language = useSettingsStore((state) => state.language);

  return (
    <LandingCopyProvider language={language}>
      <ThemeScript />
      <StickyNav />
      {/* An intentionally light editorial page with dark bands. The surface is
          pinned so the hardcoded slate palette stays WCAG AA in both themes; `data-light-surface`
          (R08) also keeps `dark:` utilities and the dark theme tokens out of it. */}
      <main data-light-surface="true" className="min-h-screen bg-white text-slate-900 pt-14">
        <HeroSection />
        <ProblemSection />
        <SolutionSection />
        <StrategyPouchSection />
        <GremlinsSection />
        <StorybookSection />
        <LearningLoopSection />
        <ProductPreviewSection />
        <GuardianEvidenceSection />
        <ResponsibleAISection />
        <StatusSection />
        <AudienceSection />
        <DifferentiatorsSection />
        <FeedbackSection />
        <TechStackSection />
        <MaintainerSection />
        <FooterSection />
      </main>
    </LandingCopyProvider>
  );
}

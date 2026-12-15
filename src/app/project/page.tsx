import type { Metadata } from 'next';
import { LandingPage } from './LandingPage';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://word-quest-infinite-tome.vercel.app').replace(/\/$/, '');

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'Word Quest: Infinite Tome — Project Overview',
  description:
    'An early-stage open-source AI+education project for primary English. Four authentic language mechanics, a bilingual strategy pouch, four illustrated zero-API-key storybook chapters, an educator pack studio, and honest local-first learning evidence — built by a teacher. No measured learning gains are claimed.',
  openGraph: {
    title: 'Word Quest: Infinite Tome',
    description:
      'An open-source, local-first English learning game: four authentic mechanics, a bilingual strategy pouch, four illustrated storybook chapters, and honest evidence for teachers and guardians.',
    type: 'website',
    url: `${SITE_URL}/project`,
    images: [
      {
        url: '/wordquest/hero.png',
        width: 1672,
        height: 941,
        alt: 'Concept illustration for Word Quest: Infinite Tome — a young learner with a wand before a glowing open tome in a library',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Word Quest: Infinite Tome',
    description: 'Open-source AI+education vocabulary learning project.',
    images: ['/wordquest/hero.png'],
  },
};

export default function ProjectPage() {
  return <LandingPage />;
}

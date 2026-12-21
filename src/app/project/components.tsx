'use client';

import { useEffect, useState } from 'react';
import { motion, useReducedMotion, type Transition } from 'framer-motion';
import { Languages, Menu, X } from 'lucide-react';
import { useSettingsStore } from '@/store/settingsStore';
import { useLandingCopy } from './landingI18n';

// ---------------------------------------------------------------------------
// ThemeScript — reads the main app's theme preference from localStorage
// ---------------------------------------------------------------------------
export function ThemeScript() {
  useEffect(() => {
    try {
      const raw = localStorage.getItem('word-quest-settings');
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed?.state?.theme === 'dark') {
        document.documentElement.classList.add('dark');
      } else if (parsed?.state?.theme === 'light') {
        document.documentElement.classList.remove('dark');
      }
    } catch {
      // ignore parse errors
    }
  }, []);
  return null;
}

// ---------------------------------------------------------------------------
// Spring presets
// ---------------------------------------------------------------------------
export const springSoft: Transition = {
  type: 'spring',
  stiffness: 80,
  damping: 20,
  mass: 1.2,
};

// ---------------------------------------------------------------------------
// Contrast tokens
// ----------------------------------------------------------------------------
// WCAG 2.1/2.2 AA (4.5:1 for body text). Measured on the Tailwind slate palette:
//   slate-600 on white = 7.58:1 · on slate-50 = 7.24:1 · on slate-100 = 6.92:1
//   slate-300 on slate-950 = 13.59:1 · slate-200 on slate-950 = 16.36:1
// slate-400 as a text colour (2.56:1 on white) and slate-500 on slate-950 (4.24:1)
// are deliberately not used anywhere on this page.
// ----------------------------------------------------------------------------
const TEXT_SECONDARY_LIGHT = 'text-slate-600';
const TEXT_SECONDARY_DARK = 'text-slate-300';
const FOCUS_RING_LIGHT =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2';
const FOCUS_RING_DARK =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950';

// ---------------------------------------------------------------------------
// Eyebrow — refined editorial label
// ---------------------------------------------------------------------------
interface EyebrowProps {
  children: React.ReactNode;
  className?: string;
  dark?: boolean;
}

export function Eyebrow({ children, className = '', dark = false }: EyebrowProps) {
  const reduceMotion = useReducedMotion();
  const classes = `inline-block text-[11px] md:text-xs font-medium uppercase tracking-[0.3em] mb-6 font-mono-label ${
    dark ? TEXT_SECONDARY_DARK : TEXT_SECONDARY_LIGHT
  } ${className}`;

  // Motion-sensitive visitors get the label instantly, with no entrance fade.
  if (reduceMotion) {
    return <span className={classes}>{children}</span>;
  }

  return (
    <motion.span
      initial={{ opacity: 0 }}
      whileInView={{ opacity: 1 }}
      viewport={{ once: true, margin: '-80px' }}
      transition={{ duration: 0.8, ease: 'easeOut' }}
      className={classes}
    >
      {children}
    </motion.span>
  );
}

// ---------------------------------------------------------------------------
// ScrollReveal — wraps children in a motion.div that fades in on scroll
// ---------------------------------------------------------------------------
interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  direction?: 'up' | 'down' | 'left' | 'right';
  distance?: number;
  spring?: boolean;
}

export function ScrollReveal({
  children,
  className,
  delay = 0,
  direction = 'up',
  distance = 24,
  spring = false,
}: ScrollRevealProps) {
  const reduceMotion = useReducedMotion();

  // `prefers-reduced-motion: reduce` → render a plain wrapper. No opacity:0
  // initial state, no transform, nothing for an IntersectionObserver to unlock.
  if (reduceMotion) {
    return <div className={className}>{children}</div>;
  }

  const directionMap = {
    up: { y: distance, x: 0 },
    down: { y: -distance, x: 0 },
    left: { x: distance, y: 0 },
    right: { x: -distance, y: 0 },
  };

  const offset = directionMap[direction];

  return (
    <motion.div
      initial={{ opacity: 0, ...offset }}
      whileInView={{ opacity: 1, x: 0, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={
        spring
          ? { ...springSoft, delay }
          : { duration: 0.6, delay, ease: 'easeOut' }
      }
      className={className}
    >
      {children}
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// SplitText — animates words in a headline with staggered entrance
// ---------------------------------------------------------------------------
interface SplitTextProps {
  text: string;
  className?: string;
  delay?: number;
  stagger?: number;
  as?: 'h1' | 'h2' | 'h3' | 'span';
}

export function SplitText({
  text,
  className = '',
  delay = 0,
  stagger = 0.06,
  as: Tag = 'h1',
}: SplitTextProps) {
  const reduceMotion = useReducedMotion();
  const words = text.split(' ');

  if (reduceMotion) {
    return (
      <Tag className={`font-display ${className}`}>
        {words.map((word, i) => (
          <span key={i} className="inline-block mr-[0.18em]">
            {word}
          </span>
        ))}
      </Tag>
    );
  }

  return (
    <Tag className={`font-display ${className}`}>
      {words.map((word, i) => (
        <motion.span
          key={i}
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{
            ...springSoft,
            delay: delay + i * stagger,
          }}
          className="inline-block mr-[0.18em]"
        >
          {word}
        </motion.span>
      ))}
    </Tag>
  );
}

// ---------------------------------------------------------------------------
// StaggerContainer — staggers children entrance animations
// ---------------------------------------------------------------------------
interface StaggerContainerProps {
  children: React.ReactNode;
  className?: string;
  staggerDelay?: number;
}

export function StaggerContainer({ children, className, staggerDelay = 0.08 }: StaggerContainerProps) {
  const reduceMotion = useReducedMotion();

  // The container and its items read the same preference, so a reduced-motion
  // container is always paired with reduced-motion items (never an item stuck
  // waiting for a `visible` variant that no plain parent will ever send).
  if (reduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: '-60px' }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: staggerDelay,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();
  // `min-w-0` lets grid/flex children shrink instead of forcing horizontal
  // overflow at 375px when a long token (a file name, an objective id) appears.
  const classes = `min-w-0 ${className ?? ''}`.trim();

  if (reduceMotion) {
    return <div className={classes}>{children}</div>;
  }

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 20 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { ...springSoft },
        },
      }}
      className={classes}
    >
      {children}
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// SectionHeader — unified editorial header
// ---------------------------------------------------------------------------
interface SectionHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: 'left' | 'center';
  dark?: boolean;
  className?: string;
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  align = 'center',
  dark = false,
  className = '',
}: SectionHeaderProps) {
  const alignClass = align === 'center' ? 'text-center' : 'text-left';
  const descColor = dark ? TEXT_SECONDARY_DARK : TEXT_SECONDARY_LIGHT;

  return (
    <div className={`${alignClass} mb-14 md:mb-20 min-w-0 ${className}`}>
      {eyebrow && <Eyebrow dark={dark}>{eyebrow}</Eyebrow>}
      <ScrollReveal delay={eyebrow ? 0.1 : 0}>
        <h2
          className={`font-display text-3xl md:text-4xl lg:text-5xl font-semibold tracking-tight break-words ${
            dark ? 'text-white' : 'text-slate-900'
          } mb-5 leading-[1.1]`}
        >
          {title}
        </h2>
      </ScrollReveal>
      {description && (
        <ScrollReveal delay={eyebrow ? 0.2 : 0.1}>
          <p
            className={`text-base md:text-lg ${descColor} max-w-2xl mx-auto leading-relaxed font-light break-words ${
              align === 'center' ? '' : 'mx-auto lg:mx-0'
            }`}
          >
            {description}
          </p>
        </ScrollReveal>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// StickyNav — refined, minimal
// ---------------------------------------------------------------------------
const NAV_ITEMS = [
  { key: 'home', href: '#hero' },
  { key: 'problem', href: '#problem' },
  { key: 'solution', href: '#solution' },
  { key: 'loop', href: '#learning-loop' },
  { key: 'preview', href: '#preview' },
  { key: 'evidence', href: '#evidence' },
  { key: 'responsibleAI', href: '#responsible-ai' },
  { key: 'status', href: '#status' },
  { key: 'feedback', href: '#feedback' },
] as const;

const DARK_SECTION_IDS = ['learning-loop', 'differentiators', 'tech-stack'];

// Every interactive control in the nav is ≥ 44px tall (WCAG 2.5.5 target size,
// the project-wide standard) and shows a visible focus ring on keyboard focus.
const NAV_LINK_BASE = 'inline-flex items-center min-h-[44px] transition-colors duration-300 rounded-full';
const NAV_FOCUS = (dark: boolean) => (dark ? FOCUS_RING_DARK : FOCUS_RING_LIGHT);

export function StickyNav() {
  const { language, copy } = useLandingCopy();
  const setLanguage = useSettingsStore((state) => state.setLanguage);
  // Pedagogy V3 (Q10 follow-up, found by the V3 browser spec): WCAG 2.5.3 Label in Name. Each toggle shows a
  // shorthand ("EN" / "中文"), so the accessible name must contain that visible text, or a voice-control user
  // who says "click 中文" cannot target it (serious axe `label-content-name-mismatch`). The shorthand leads.
  const enToggleName = `EN — ${copy.nav.toggleToEnglish}`;
  const zhToggleName = `中文 — ${copy.nav.toggleToChinese}`;
  const [active, setActive] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [overDark, setOverDark] = useState(false);
  const navLinks = NAV_ITEMS.map((item) => ({
    ...item,
    label: copy.nav[item.key],
  }));

  /* Single scroll handler: active + scrolled + dark overlap */
  useEffect(() => {
    const ids = NAV_ITEMS.map((l) => l.href.replace('#', ''));
    const NAV_HEIGHT = 56;

    const onScroll = () => {
      setScrolled(window.scrollY > 20);

      /* Active: section whose bounds cover viewport center, fallback closest */
      const center = window.innerHeight / 2;
      let coveringId = '';
      let closestId = '';
      let closestDist = Infinity;

      ids.forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        const rect = el.getBoundingClientRect();
        if (rect.top <= center && rect.bottom >= center) {
          coveringId = id;
        }
        const elCenter = rect.top + rect.height / 2;
        const dist = Math.abs(elCenter - center);
        if (dist < closestDist) {
          closestDist = dist;
          closestId = id;
        }
      });
      setActive(coveringId || closestId);

      /* Dark mode: does a dark section overlap the nav bar? */
      let isDark = false;
      for (const darkId of DARK_SECTION_IDS) {
        const el = document.getElementById(darkId);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top < NAV_HEIGHT && rect.bottom > 0) {
          isDark = true;
          break;
        }
      }
      setOverDark(isDark);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault();
    const target = document.querySelector(href);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
      setMobileOpen(false);
    }
  };

  // The landing page is an intentionally light editorial page with dark bands,
  // in both themes, so the nav always sits on a known surface. `data-light-surface` (R08)
  // keeps the app's dark theme utilities and tokens out of that surface as well.
  const navBg = overDark
    ? 'bg-slate-950/80 backdrop-blur-xl border-b border-slate-800'
    : scrolled
      ? 'bg-white/80 backdrop-blur-xl border-b border-slate-100'
      : 'bg-transparent';

  const brandColor = overDark ? 'text-white' : 'text-slate-900';
  const linkIdle = overDark ? 'text-slate-300 hover:text-white' : 'text-slate-600 hover:text-slate-900';
  const linkActive = overDark ? 'text-white' : 'text-slate-900';
  const mobileMenuBg = overDark ? 'bg-slate-950/95 border-slate-800' : 'bg-white/95 border-slate-100';
  const mobileLinkActive = overDark ? 'text-white bg-slate-800' : 'text-slate-900 bg-slate-50';
  const mobileLinkIdle = overDark ? 'text-slate-300 hover:text-white' : 'text-slate-600 hover:text-slate-900';
  const menuBtnHover = overDark ? 'hover:bg-slate-800' : 'hover:bg-slate-50';
  const menuIconColor = overDark ? 'text-white' : 'text-slate-900';
  const languageToggleBorder = overDark ? 'border-slate-800 bg-slate-900/70' : 'border-slate-200 bg-white/70';
  const languageToggleIdle = overDark ? 'text-slate-300 hover:text-white' : 'text-slate-600 hover:text-slate-900';
  const languageToggleActive = overDark ? 'bg-white text-slate-950' : 'bg-slate-900 text-white';
  const focusRing = NAV_FOCUS(overDark);

  return (
    <nav data-light-surface="true" className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${navBg}`}>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14">
          <a
            href="#hero"
            onClick={(e) => handleClick(e, '#hero')}
            className={`font-display text-base font-semibold tracking-tight transition-colors duration-500 px-2 -ml-2 rounded-full min-h-[44px] inline-flex items-center ${brandColor} ${focusRing}`}
          >
            Word Quest
          </a>

          {/* Desktop nav */}
          <div className="hidden lg:flex items-center gap-0.5">
            {navLinks.map((link) => {
              const id = link.href.replace('#', '');
              const isActive = active === id;
              return (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={(e) => handleClick(e, link.href)}
                  className={`${NAV_LINK_BASE} px-3 text-[13px] font-medium ${isActive ? linkActive : linkIdle} ${focusRing}`}
                >
                  {link.label}
                </a>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className={`hidden sm:inline-flex items-center gap-0.5 rounded-full border p-0.5 transition-colors ${languageToggleBorder}`}>
              <Languages aria-hidden="true" className={`ml-1.5 w-3.5 h-3.5 ${languageToggleIdle}`} />
              <button
                type="button"
                onClick={() => setLanguage('en')}
                aria-label={enToggleName}
                aria-pressed={language === 'en'}
                className={`inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-full px-2 text-xs font-semibold transition-colors ${focusRing} ${
                  language === 'en' ? languageToggleActive : languageToggleIdle
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('zh')}
                aria-label={zhToggleName}
                aria-pressed={language === 'zh'}
                className={`inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-full px-2 text-xs font-semibold transition-colors ${focusRing} ${
                  language === 'zh' ? languageToggleActive : languageToggleIdle
                }`}
              >
                中文
              </button>
            </div>

            {/* Mobile menu button */}
            <button
              onClick={() => setMobileOpen((p) => !p)}
              className={`lg:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg transition-colors ${menuBtnHover} ${focusRing}`}
              aria-label={copy.nav.menu}
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X className={`w-5 h-5 ${menuIconColor}`} /> : <Menu className={`w-5 h-5 ${menuIconColor}`} />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className={`lg:hidden border-t backdrop-blur-xl ${mobileMenuBg}`}>
          <div className="px-4 py-3 space-y-0.5">
            <div className={`mb-3 inline-flex w-full items-center justify-center gap-1 rounded-xl border p-1 ${languageToggleBorder}`}>
              <Languages aria-hidden="true" className={`w-3.5 h-3.5 ${languageToggleIdle}`} />
              <button
                type="button"
                onClick={() => setLanguage('en')}
                aria-label={enToggleName}
                aria-pressed={language === 'en'}
                className={`flex-1 inline-flex items-center justify-center min-h-[44px] rounded-lg px-3 text-xs font-semibold transition-colors ${focusRing} ${
                  language === 'en' ? languageToggleActive : languageToggleIdle
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('zh')}
                aria-label={zhToggleName}
                aria-pressed={language === 'zh'}
                className={`flex-1 inline-flex items-center justify-center min-h-[44px] rounded-lg px-3 text-xs font-semibold transition-colors ${focusRing} ${
                  language === 'zh' ? languageToggleActive : languageToggleIdle
                }`}
              >
                中文
              </button>
            </div>

            {navLinks.map((link) => {
              const id = link.href.replace('#', '');
              const isActive = active === id;
              return (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={(e) => handleClick(e, link.href)}
                  className={`flex items-center min-h-[44px] px-3 rounded-lg text-sm font-medium transition-colors ${focusRing} ${
                    isActive ? mobileLinkActive : mobileLinkIdle
                  }`}
                >
                  {link.label}
                </a>
              );
            })}
          </div>
        </div>
      )}
    </nav>
  );
}

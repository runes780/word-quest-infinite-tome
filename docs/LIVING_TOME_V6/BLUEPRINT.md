# Living Tome V6 — Philosophy, EdTech Benchmarks & Blueprint

> Status: Active implementation (`feat/open-pedagogy-v5` → Living Tome V6 evolution)  
> Ground rule: Zero new npm dependencies, zero Dexie schema bumps, zero AI requests in core play, strict 8-key classroom receipt allowlist unchanged, honest research boundaries unchanged.

---

## 1. First-Principles Philosophical Shift

Through V1–V5, Word Quest built a rare, research-grade learning-evidence engine (5-tier evidence contracts, FSRS + 24h/7d Memory Echoes, 124/124 bilingual distractor coaching, 28/28 Gold-Seal slots, 0 strict pack warnings, local-first PWA & anonymous seats).

Living Tome V6 answers the deeper question: **How do we hide that clinical precision underwater so what surfaces to a 9–14-year-old learner feels like a calm, magical, living illustrated book?**

Four philosophical commitments guide V6:

1. **Story-First, Not Post-Test Reward (Intrinsic Integration — Krashen, Bruner, Habgood & Ainsworth):**
   - A story should not wait locked at the end of 10 drills. Solving a page immediately lifts the mist on that page's illustration **and unveils its live English story paragraph** (with highlighted target words, Read-Aloud, and optional Chinese peek) — zero answer leakage before answering, immediate narrative payoff after answering.
2. **Learner Voice Above Researcher Jargon (Montessori + Dieter Rams):**
   - Like Montessori materials, pedagogical rigor lives in the craft of the object, never stamped as clinical labels across the child's view. On the desk, Lumi greets the learner with narrative continuity (*what happened last time, what single warm chapter or misty page invites them back*).
3. **From Proofreader to Co-Author (Papert Constructivism + Swain Output Hypothesis):**
   - Controlled accuracy mechanics (Spot & Fix, Evidence Highlight, Sentence Builder, Listen First) are necessary, not sufficient. Completing pages of a chapter unlocks a zero-pressure, ungraded, locally private **"My Page · Page 6"** co-authorship studio where the learner weaves 1–2 sentences of their own using the chapter's Word Sparks.
4. **Hardcover Bookstore Craft (Radical Calm Aesthetics):**
   - Replace generic text-button shelves with illustrated hardcover chapter covers powered by our existing 30 offline inline SVG vignettes.

---

## 2. World-Class EdTech Benchmarks: What to Steal vs. What to Refuse

| Reference | What We Adopt (Craft & Learning Science) | What We Explicitly Refuse (Dark Patterns) |
|---|---|---|
| **Duolingo & Duolingo Stories** | Single calm primary continuation CTA ("Continue Your Tome"); bite-sized narrative story beats interrupted by tiny in-context interactions; character continuity with Lumi. | Punitive hearts, streak-loss anxiety/paid freezes, competitive leaderboards, XP farming on easy items. |
| **Brilliant.org** | Interactive-first before explanation; quiet editorial paper aesthetic; generous whitespace with one cognitive focus per screen. | Paywall-gated practice loops. |
| **Pok Pok & Khan Academy Kids** | Illustrated tactile bookshelf where children choose books visually by cover; calm zero-timer exploration. | Unstructured entertainment with no retention or transfer evidence. |
| **LingQ / Readlang** | Target words highlighted inside living stories; English-first reading with on-demand bilingual peek so $i+1$ input stays comprehensible without learned helplessness. | Cloud accounts or external tracking. |

---

## 3. Living Tome V6 Implementation Plan

### Stage V6.1 — Illustrated Bookshelf & Lumi Narrative Continuity
- Add optional `testId` support to `StorySceneIllustration` (`src/components/story/StorySceneArt.tsx`).
- Upgrade `StorybookShelf.tsx` so every chapter card displays its own offline illustrated SVG book cover (`StorySceneIllustration`, zero network, zero new assets).
- Add pure continuity engine `src/lib/data/tomeContinuity.ts` + calm `ContinueTomeCard.tsx` on the learner desk: synthesizes local `learningEvents` and due Memory Echoes into **one calm, Lumi-narrated primary continuation card** (no jargon, works in both Kid Focus Mode and Full Mode).

### Stage V6.2 — Story-First Live Page Unveiling inside `StorybookStage`
- Upgrade `src/components/battle/StorybookStage.tsx`:
  - **Before answering** (`!showResult`): illustration stays mist-veiled and **never** shows the paragraph (zero answer leakage, 100% invariant-safe).
  - **The instant a page is solved** (`showResult && isCorrect`): the illustration lights up warm gold **and unveils the live English story paragraph** (`StoryParagraph` with highlighted target words), optional one-tap `Listen` narration (`ttsEnabled` respected, zero-penalty), and a calm 44px `查看中文 / Peek Chinese` toggle (resets per page).

### Stage V6.3 — Constructivist Co-Authorship ("My Page · Page 6")
- Add pure seat-isolated local storage module `src/lib/data/tomeMyPages.ts` (key `'word-quest-tome-my-pages'` registered in `LEARNER_SCOPED_STORAGE_KEYS`, cleared on "Clear This Seat", never exported, never scored, never sent to AI, bounded length + PII refusal guard).
- Add `MyStoryPageCard.tsx` inside `StoryChapterCard.tsx` (below the 5-page reader, preserving the 5-tab `role="tablist"` contract): offers clickable **Word Sparks** from the chapter's restored pages and lets the child inscribe 1–2 English sentences into their own personal Page 6 inside the tome (`data-export-private`).

### Stage V6.4 — Adaptive Living Session Planner & Whole-Book Cohesion (Philosophy + Algorithm)
- **Adaptive Living Session Planner (`src/lib/data/adaptiveSessionPlanner.ts`)**:
  - **First-Visit Narrative Fidelity**: Brand-new visits to a chapter preserve the author's curated `selectSessionItems` Page 1 → 5 story order.
  - **Returning-Learner Adaptive Prioritization** (ACT-R / FSRS / Birdbrain-inspired, pure local, zero AI): Scores each practice family transparently by **unseen status (+120)**, **unresolved miss (+95)**, **scaffolded/hinted-only recovery (+70)**, and an inspectable **forgetting half-life curve** (`12h -> 36h -> 7d` scaling with consecutive independent successes: `-40` recent cooldown to `+65` overdue), while preserving multi-modal mechanic balance (`Spot & Fix`, `Evidence Highlight`, `Sentence Builder`, `Listen First`).
  - **ZPD Emotional & Cognitive Arc (`orderSessionForZpdFlow`)**: Opens returning sessions with an approachable warm-up item for behavioral momentum (never cold-starting on a hard error) and greedily interleaves `learningObjectiveId`s (Rohrer & Taylor, 2007) to force discriminative retrieval rather than massed pattern-copying.
  - **Measurement-Hygiene Invariant**: Strictly consumes `assessmentRole === 'practice'` items only; `delayed-probe` and `transfer` pools remain untouched.
- **Whole-Book Library Illumination (`src/lib/data/tomeLibraryProgress.ts` + `tomeContinuity.ts` + `StorybookShelf.tsx` + `ContinueTomeCard.tsx`)**:
  - Unifies all 6 built-in chapters into a 30-page book model (`totalLitPages / 30` + `authoredMyPagesCount / 6`): unopened covers sit in gentle twilight mist (`restored={false}`), opened chapters glow warmly (`restored={true}`), each card displays shame-free illumination progress (`X/5 lit`) and a `Page 6` feather badge, and Lumi recommends adaptive revisits once all 6 chapters have been explored.
- **Constructivist Self-Voice Read-Aloud & Word Spark Reflection (`MyStoryPageCard.tsx` + `tomeMyPages.ts`)**:
  - Respecting `ttsEnabled`, learners can tap **"Listen to my page / 听我写的这一页"** to hear the storybook narrate their own Page 6 English ending aloud, paired with an ungraded celebratory badge counting chapter Word Sparks woven into their writing.

### Stage V6.5 — Human Reality Check (External Gate, Never Replaced by Automation)
- Freeze feature volume after V6.1–V6.4 and observe 3–5 teachers and 5–10 children (with guardian consent) on real tablets/phones for 10 minutes without coaching:
  1. Do they know where to tap within 10 seconds?
  2. Does unveiling a story page, hearing their own Page 6 read aloud, and watching covers illuminate spark genuine curiosity?
  3. Do they return 48 hours later without streak pressure?

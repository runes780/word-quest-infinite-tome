# Kid-Friendly Gamification & Joy Design Specification (Ethical Duolingo-Inspired)

> **Core philosophy:** Learn everything that makes **Duolingo, Prodigy, and Slay the Spire** genuinely delightful for 9–13 year old learners (**tactile feedback, warm companion voice, visual progress path, collectible discovery, playful villains, bite-sized pacing**), while **strictly rejecting dark patterns** (no heart-loss lockout, no streak-shame guilt, no random loot boxes, no fake mastery inflation).

---

## 1. The Thematic Hook: "Restore the Infinite Tome"

Instead of an abstract test queue, every 5–10 minute session is framed as **repairing pages of a magical storybook** invaded by mischievous **Book Gremlins** (each representing a real English misconception):

| Misconception (`causeTag` / Objective) | Gremlin Character (EN / ZH) | Visual Metaphor (SVG / Icon Badge) | How the Kid Beats It |
| :--- | :--- | :--- | :--- |
| `past_tense_basic` (forgetting past verb form) | **Clock-Thief Gremlin** / 时光偷词怪 | Tiny playful clock-imp holding `-ed` | Spot the time signal (`Yesterday`) and fix or supply the past verb |
| `present_simple` (missing `-s` / agreement) | **Echo-Skip Gremlin** / 漏音小淘气 | Bouncy twin-note sprite missing an `s` | Match singular subject with the right routine verb |
| `preposition_place_time` (`in/on/at` mix-up) | **Signpost Gremlin** / 迷路路标怪 | Playful imp spinning `in / on / at` signs | Put the right time/place signpost back |
| `pronoun_reference` (unclear pronoun link) | **Mirror-Trick Gremlin** / 影子指代怪 | Imp juggling `he / she / they / it` mirrors | Highlight who the pronoun points to in the story |
| `reading_detail` & `reading_inference` | **Fog-Clue Gremlin** / 迷雾线索怪 | Cute lantern imp hiding story clues in fog | Tap the exact proof clue in the passage (`Evidence Highlight`) |
| `vocab_context_meaning` | **Word-Swap Gremlin** / 换词恶作剧怪 | Imp swapping words on a glowing page | Read surrounding clues to restore meaning or rebuild the sentence |

**Why this works pedagogically & psychologically:**
- Mistakes stop feeling like *"I am bad at English"* and become *"Aha! The Clock-Thief Gremlin tricked me on `Yesterday`—let's catch it!"*
- Kids remember the concrete metaphor AND the exact linguistic strategy.

---

## 2. The Tome Sprite Companion ("Lumi" / 书灵小墨)

Inspired by Duolingo's expressive companion presence, **Lumi** appears as a lightweight, accessible, inline animated SVG mascot (`src/components/TomeCompanion.tsx`) with **4 calm states**:
1. `curious` (before answering): Short, concrete curiosity prompt (*"Check the time word first!" / "先看看句子里的时间线索！"*).
2. `celebrating` (correct answer): Specific strategy praise (*"Nice catch! `Yesterday` pointed straight to `visited`!" / "抓得真准！`Yesterday` 直接提醒了过去时！"*). Never generic *"You're a genius!"* (growth-mindset aligned).
3. `encouraging` (wrong answer): Zero shame, immediate invitation to inspect (*"That Clock-Thief is sneaky! Look at the highlighted clue and try a repair round." / "时光偷词怪真狡猾！看看线索，我们马上反击修复这一页！"*).
4. `proud` (encounter / run complete): Celebrates effort, repair, and story page restoration (*"Page restored! You checked 2 clues and fixed a tricky past-tense bug." / "书页修复完成！你找出了 2 个线索，还修好了一处过去时漏洞！"*).

**Accessibility & Motion Rule:**
- Pure crisp inline SVG (zero external image URLs, zero network latency, offline-safe).
- When `prefers-reduced-motion: reduce`, disable bounce/wiggle transforms while keeping full expression/color/text clarity.

---

## 3. Duolingo-Style Session Juice & Pacing

Borrow the **best tactile patterns** from Duolingo's lesson screen:

1. **Top Segmented Story-Page Progress Bar:**
   - Shows `Step 1 → N` as glowing storybook pages filling smoothly from left to right.
   - On a correct answer: smooth fill + gentle chime (respects sound toggle) + tiny sparkle burst (disabled under `reduced-motion`).
   - On a wrong answer: **bar does NOT shrink or turn harsh red**; instead, a friendly amber "Repair Spark" pill pulses to show a helpful repair step was added.
2. **Bottom Feedback Drawer (Duolingo's Signature Clarity):**
   - Full-width, high-contrast bottom feedback banner immediately after submitting:
     - **Success banner (emerald/teal):** Check icon + Lumi praise + concise **"Why it works"** + single primary **"Continue" (Enter)** button (`>= 48px` height).
     - **Repair banner (warm amber, NOT punitive crimson):** Compass/Wrench icon + Lumi encouragement + **Exact Clue + Correct Answer + Transferable Tip** + primary **"Got it, let's fix the next one"** button.
3. **Bite-Sized Interactive Variety (No 6x Identical Multiple-Choice Fatigue):**
   - Within a 3-stage expedition (or unit pack run), vary the cognitive actions cleanly:
     - Stage 1 (Warm-up): `Evidence Highlight` or `Listen-First`
     - Stage 2 (Action): `Spot & Fix the Bug` or `Sentence Builder`
     - Stage 3 (Story Finale): `Independent Check` or `Fresh-Context Story Transfer`
4. **Winding Visual Adventure Path (`LearningRunMap` Upgrade):**
   - Keep the exact deterministic 3-stage `learningRunEngine` state machine, but render the map as a **visual winding storybook trail** (connected SVG stepping-stone path, glowing current node, unlocked stamps on completed nodes, friendly node icons) instead of a flat admin grid!

---

## 4. Gentle Motivation & Collectible Codex (Zero Dark Patterns)

Kids love **collecting** and **seeing their calendar light up**. Give them both—ethically:

1. **Storybook Codex (`src/lib/data/storyCodex.ts` + `src/components/StoryCodexModal.tsx`):**
   - Purely cosmetic, non-numerical collectible gallery stored in a minimal localStorage/derived summary (NO Dexie schema change needed—can be derived deterministically from existing `learningEvents` + `objectiveMastery`!).
   - **Collectible Stamps (7 Objective Seals + 6 Gremlin Badges + Restored Story Pages):**
     - **Bronze Seal (Explorer):** Completed supported/independent practice on an objective.
     - **Silver Seal (Clue Finder):** Completed independent recall on **two distinct items** *or* independent recall + caught a Gremlin repair. (Pedagogy & Joy V2 / P01 widened this from the original "independent + repair" rule so a learner who never needs a repair can still reach Silver; two variants of one item family count once. Each Gremlin card now opens an interactive bilingual Anti-Gremlin Playbook with a "Practice beating this Gremlin" counter-attack.)
     - **Gold Seal (Story Keeper):** Earned genuine delayed-retention OR fresh-context transfer evidence!
   - **Why this beats XP/Gold:** It gives kids genuine pride and collection curiosity while staying **100% honest to the evidence model** (cannot be farmed by repeating the same easy question!).
2. **Warm Weekly Reading/Practice Calendar (Replacing Streak Anxiety):**
   - Show the last 7 days as 7 storybook lanterns (`Mon`–`Sun`). Active days glow warmly; missed days stay quiet paper lanterns (**never red X, never "Streak Lost!", never resets total stamps**).

---

## 5. Kid-Friendly Copy Dictionary (Human Language vs. Scientific Engine)

Keep all internal types (`supported`, `independent`, `delayed-independent`, `transfer-independent`) unchanged in code and adult analytics, but render **warm, age-appropriate language** on learner-facing screens:

| Internal Concept | Old Academic UI Copy | New Kid-Friendly Copy (EN) | New Kid-Friendly Copy (ZH) |
| :--- | :--- | :--- | :--- |
| `supported` | Supported practice | **Clue Warm-Up** | **线索热身** |
| `independent` | Independent retrieval | **Solo Challenge** | **独立通关** |
| `repair` | Supported recovery | **Bug Fixer** | **漏洞修复** |
| `delayed-independent` | Delayed retention probe | **Memory Echo** | **记忆回声** |
| `transfer-independent` | Fresh-context transfer | **New Story Quest** | **新故事挑战** |
| `reflection-kit` | Reflection Kit | **Clue Lantern** (keeps helpful clues ready) | **线索提灯**（后续保留贴心线索） |
| `recall-compass` | Recall Compass | **Solo Compass** (opens a no-clue solo challenge) | **独立罗盘**（开启无提示独立挑战） |
| `spacing-map` | Spacing Map | **Memory Map** (saves due memories for the finale) | **记忆地图**（把快忘的书页排进终局） |

> **Adult transparency rule:** On the Educator/Guardian Dashboard (`ParentDashboard` / `AdultThreeQuestionsCard`), keep the exact transparent clinical/pedagogical labels (`Independent`, `Delayed Retention`, `Fresh-Context Transfer`, `Supported / Repair`) so adults never mistake warm game phrasing for mastery claims.

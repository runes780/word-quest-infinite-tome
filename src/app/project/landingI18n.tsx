'use client';

import { createContext, useContext } from 'react';
import type { Language } from '@/store/settingsStore';

// ---------------------------------------------------------------------------
// Landing copy — English and Chinese.
//
// Rules this file follows:
//   1. Every claim is a shipped, verifiable fact (README.md,
//      docs/TEACHER_PILOT_HANDBOOK.md, docs/PEDAGOGY_V3/BLUEPRINT.md). No fake
//      metrics, no adoption numbers, no measured learning gains.
//   2. Both language objects have an identical key shape at every level, with
//      the same array lengths. LandingPage.test.tsx enforces this.
//   3. No countdown timers or timed challenges are claimed anywhere; the Daily
//      Warm-Up is untimed by design (Pedagogy & Mastery V3 / Q04).
//   4. Classroom receipts are exactly 8 allowlisted keys. Never 9.
// ---------------------------------------------------------------------------
export const landingCopy = {
  en: {
    nav: {
      home: 'Home',
      problem: 'Problem',
      solution: 'Solution',
      loop: 'Loop',
      preview: 'Preview',
      evidence: 'Evidence',
      responsibleAI: 'AI & Privacy',
      status: 'Status',
      feedback: 'Feedback',
      toggleToEnglish: 'Switch landing page to English',
      toggleToChinese: 'Switch landing page to Chinese',
      menu: 'Toggle menu',
    },
    hero: {
      eyebrow: 'Open Source · AI + Education · Local-First',
      title: 'Word Quest: Infinite Tome',
      descriptionStart:
        'A calm, evidence-honest English learning game for primary and lower-secondary classrooms. Four authentic language mechanics, a bilingual strategy pouch, six illustrated storybook chapters on two tracks, and an educator studio — all running offline with zero accounts and zero API keys',
      descriptionEmphasis: 'built by a teacher',
      descriptionEnd: '.',
      tryDemo: 'Try Demo',
      trySandbox: 'Try Evaluator Sandbox',
      github: 'View on GitHub',
      imageAlt:
        'Concept illustration: a young learner with a wand stands before a glowing open tome in a library, surrounded by floating word cards, a fox companion, and a small dragon',
      imageCaption: 'Concept illustration — not a screenshot.',
    },
    problem: {
      eyebrow: 'The Challenge',
      title: 'Why Vocabulary Practice Often Fails Learners',
      description:
        'Drills that reward guessing, mistakes that cost hearts or seconds, and evidence nobody can read. These problems are especially acute for young learners.',
      items: [
        {
          title: 'Repetitive',
          body: 'Copy-the-model prompts and flat multiple choice reward guessing instead of thinking. Motivation drops after the first few sessions, and learners never learn how to approach a sentence.',
        },
        {
          title: 'Punishing',
          body: 'Timers and lost hearts push learners to click fast rather than read carefully. A wrong answer ends the thinking instead of starting the repair.',
        },
        {
          title: 'Invisible',
          body: 'A score cannot tell a teacher whether a learner recalled independently, needed a clue, or still remembers a week later. Without separated evidence, support is a guess.',
        },
      ],
    },
    solution: {
      eyebrow: 'The Solution',
      title: 'Four Authentic Language Mechanics',
      description:
        'Every question type asks for a real language move, not a guess. All four flow through the same evidence pipeline, so a clue-assisted answer is honest learning — but never counted as independent recall.',
      features: [
        {
          title: 'Evidence Highlight',
          body: 'Tap the exact sentence that proves your answer before the choices unlock. Reading detail and inference are grounded in the text instead of luck.',
          imageAlt:
            'Concept illustration: a young learner with a wand facing a shadowy monster assembled from dark cards above an open tome',
          imageCaption: 'Concept illustration',
        },
        {
          title: 'Spot & Fix',
          body: 'Catch a Misconception Gremlin that stole the -ed, dropped the -s, or spun in / on / at the wrong way. With support faded, the learner types the fix from memory — and showing the choices honestly counts as a clue.',
          imageAlt:
            'Concept illustration: five illustrated word cards orbiting an open tome on a glowing arc, beside an hourglass and a compass',
          imageCaption: 'Concept illustration',
        },
        {
          title: 'Sentence Builder',
          body: 'Assemble the sentence from tap tiles. Coached trap tiles — a wrong option borrowed from a sibling Spot & Fix item — are shuffled in unmarked, so building a sentence takes real grammatical discrimination.',
          imageAlt:
            'Concept illustration: a constellation of glowing skill nodes and rising crystals above an open tome',
          imageCaption: 'Concept illustration',
        },
        {
          title: 'Listen First',
          body: 'Hear the target before it is shown, on a WebKit-resilient speech engine that prefers installed offline voices. If the device cannot play audio, the text appears by itself and is never counted as a hint.',
          imageAlt:
            'Concept illustration: a teacher seated at a desk reading holographic charts and progress panels projected from an open tome',
          imageCaption: 'Concept illustration',
        },
      ],
      note: 'Concept illustrations, not screenshots. Real screens from the core loop appear further below.',
    },
    strategyPouch: {
      eyebrow: 'M2 · Strategy Pouch',
      title: 'Tools That Teach How to Think',
      description:
        'Before answering, up to three transferable habits are offered. Opening a tool is a guided clue: the answer is recorded as supported evidence, never independent, so a tool can never inflate a seal.',
      tools: [
        {
          title: 'Time Lens',
          body: 'Circle the time words — yesterday, last week, ago — before choosing a verb form.',
        },
        {
          title: 'Subject Link',
          body: 'Find who controls the verb: one person, more than one, or the speaker or listener.',
        },
        {
          title: 'Eliminate One Trap',
          body: 'Cross out one provably wrong option and hear why it fails. Two options always remain.',
        },
        {
          title: 'Echo Read',
          body: 'Hear every option slotted into the sentence, read identically, so listening never gives the answer away.',
        },
      ],
      leakGuard: {
        title: 'Leak guard',
        body: 'No tool ever prints the answer. Authored coaching that names the answer is redacted sentence by sentence before it is reused.',
      },
      twin: {
        title: 'Twin Verification Check',
        body: 'After a miss and a successful repair, a quiet check on a new sentence — an unused sibling of the same construct — is scheduled two pages later. It is ordinary practice: it never claims delayed or transfer evidence.',
      },
    },
    gremlins: {
      eyebrow: 'Lumi & the Gremlins',
      title: 'A Calm Guide and Six Named Misconceptions',
      description:
        'Lumi the Tome Sprite praises the strategy, not the score. Mistakes are sorted into six Misconception Gremlins, each with a bilingual strategy tip — warm amber repair instead of punitive red, and zero heart loss, streak resets, or leaderboards.',
      companion: {
        title: 'Lumi the Tome Sprite',
        body: 'Praises the move — "You used the past-time word to lock the Clock-Thief out" — and shows a bilingual coaching tip only for the wrong option that actually tempted the learner. When tools were on offer and the learner solved the item with the pouch shut, Lumi says so.',
      },
      list: [
        {
          name: 'Clock-Thief Gremlin',
          glyph: '-ed',
          body: 'Steals the -ed from regular past verbs and disguises irregular ones (go → went, see → saw).',
        },
        {
          name: 'Echo-Skip Gremlin',
          glyph: '-s',
          body: 'Skips the -s on routine verbs when one person does the action.',
        },
        {
          name: 'Signpost Gremlin',
          glyph: 'in/on/at',
          body: 'Spins the in / on / at signposts the wrong way round.',
        },
        {
          name: 'Mirror-Trick Gremlin',
          glyph: 'he/she/it',
          body: 'Juggles he / she / they / it mirrors so you lose track of who is who.',
        },
        {
          name: 'Fog-Clue Gremlin',
          glyph: '?',
          body: 'Hides story clues in fog until you tap the proof sentence.',
        },
        {
          name: 'Word-Swap Gremlin',
          glyph: 'A↔B',
          body: 'Swaps words on a glowing page so meanings get muddled.',
        },
      ],
      casebook: {
        title: 'Gremlin Casebook',
        body: 'The mistake notebook groups misses by Gremlin with bilingual trap cues and strategy tips — no placeholder "Option 1" junk — and launches a targeted, zero-AI Counter-Attack Practice for each Gremlin group.',
      },
    },
    learningLoop: {
      eyebrow: 'How It Works',
      title: 'An Evidence-Honest Learning Loop',
      description:
        'Play, record, update, schedule, observe. Four kinds of evidence — supported, independent, delayed, and transfer — are kept apart at every step.',
      imageAlt:
        'Concept illustration: a closed tome at the centre of a dark ring, orbited by five glowing medallions — a sword and shield, a scroll and quill, a bar chart, an hourglass, and a group of people — joined by coloured light trails',
      steps: [
        {
          title: 'Play',
          body: 'A storybook chapter, an Evidence Expedition, an untimed Daily Warm-Up, or an FSRS review session.',
        },
        {
          title: 'Record',
          body: 'Every answer, hint, Strategy Pouch tool, and Twin Verification Check becomes a learning event with its evidence strength.',
        },
        {
          title: 'Update',
          body: 'The mastery engine keeps supported, independent, delayed, and transfer evidence separate. A clue-assisted answer is real learning, never proof of recall.',
        },
        {
          title: 'Schedule',
          body: 'FSRS schedules review cards, and due 24-hour / 7-day Memory Echoes become ready-to-launch reviewed probes from any built-in chapter.',
        },
        {
          title: 'Observe',
          body: 'The Guardian Dashboard answers three questions with counts, and anonymous receipts become a Class Heatmap — never a grade.',
        },
      ],
    },
    storybook: {
      eyebrow: 'Storybook Curriculum',
      title: 'Six Illustrated Chapters, Zero API Key',
      description:
        'Every chapter is built in, passes automated checks, and plays offline. Correct answers restore the chapter\u2019s illustrated story page by page; a wrong answer never costs anything — it opens a repair round with the clue showing.',
      stats: [
        { value: '124', label: 'built-in items, all passing automated checks' },
        { value: '30', label: 'illustrated story pages' },
        { value: '7', label: 'canonical learning objectives' },
        { value: '28 / 28', label: 'offline Gold-Seal measurement slots covered' },
      ],
      chapters: [
        {
          title: 'Lost Clockwork Library',
          meta: '23 items · 5 illustrated pages',
          focus: 'Past tense: regular -ed and irregular go → went, see → saw; story clues.',
        },
        {
          title: 'Moonlit Botanical Observatory',
          meta: '18 items · 5 illustrated pages',
          focus: 'Present simple -s; in / on / at / under; reading for detail; vocabulary in context.',
        },
        {
          title: 'Harbor of Whispering Maps',
          meta: '18 items · 5 illustrated pages',
          focus: 'Pronoun reference; reading inference; irregular past found / took / gave.',
        },
        {
          title: 'Lantern Market of Irregular Verbs',
          meta: '25 items · 5 illustrated pages',
          focus: 'Shape-shifting verbs make → made, write → wrote, buy → bought, come → came; routines; reading clues.',
        },
        {
          title: 'Cloudbridge Weather Station (Bridge)',
          meta: '20 items · 5 illustrated pages',
          focus: 'Bridge track: fly → flew, know → knew, keep → kept, tell → told; routines; pronouns across clauses; storm clues.',
        },
        {
          title: 'Archive of Forgotten Letters (Bridge)',
          meta: '20 items · 5 illustrated pages',
          focus: 'Bridge track: send → sent, bring → brought; pronouns across clauses and to things; postmark and timetable clues.',
        },
      ],
      readAlong: {
        title: 'Interactive Read-Along & Living Word Notes',
        body: 'Restored pages unveil live as you solve them, read aloud sentence by sentence (with 0.75× Slow Story pacing and a zero-penalty "I Read It Aloud" check), let you tap any highlighted word for an offline bilingual word note, and unlock a private, ungraded Page 6 where you write and hear your own ending.',
      },
      goldSeal: {
        title: '100% Offline Gold-Seal Earnability',
        body: 'Each of the seven canonical objectives holds a reviewed practice, 24-hour, 7-day, and transfer item across the four Foundations chapters — 28 of 28 measurement slots — so every Gold Seal can be earned with no pack active and no AI request; the two Bridge chapters add a second family per slot without any slot depending on them. Seals are a motivation signal, not a measure of learning.',
      },
      memoryEcho: {
        title: 'Memory Echo & the Untimed Daily Warm-Up',
        body: 'Due 24-hour and 7-day Memory Echoes surface as a calm one-tap card on the learner desk, and the Daily Warm-Up has no countdown: it prioritizes due echoes and reviewed items, with no timer and no panic auto-advance.',
      },
    },
    preview: {
      eyebrow: 'Preview',
      title: 'See the Core Loop in Action',
      description:
        'Real screens from the core loop, captured from an earlier build with synthetic data. The Strategy Pouch, Storybook Shelf, Gremlin Casebook, and Educator Studio described on this page ship in the app but are not pictured here yet.',
      items: [
        {
          alt: "App home desk screenshot from an earlier build: the daily flame card and Today's Learning Path listing two guided consolidation steps with a Start button",
          caption: "Learner home desk: Today's Learning Path, where recent mistakes return before support is removed",
        },
        {
          alt: 'Battle screenshot from an earlier build: a guided multiple-choice grammar objective beside the hero and Grammar characters',
          caption: 'A guided battle question: choose the correct sentence',
        },
        {
          alt: 'Guardian Dashboard screenshot from an earlier build with synthetic data: daily summary counts, a learning goal summary, and a data consistency audit',
          caption: 'Guardian Dashboard: daily summary counts and the data consistency audit',
        },
      ],
    },
    evidence: {
      eyebrow: 'For Educators',
      title: 'Pack Studio, Readiness Matrix, and Honest Receipts',
      imageAlt:
        'Concept preview of the Guardian Dashboard with illustrative sample figures: mastery score, missions completed, mastery progress bars, review queue, weekly trend, and recommendations',
      imageCaption: 'Concept preview — figures are illustrative sample data, not real learners.',
      features: [
        'Educator Pack Studio: live editing of stems, hints, explanations, and one bilingual coaching tip per wrong option, with answer-leak blocking',
        '.wqpack.json v1 Reviewed Unit Packs: students import a lesson with zero API key and zero account',
        '7-Objective Readiness Matrix: practice, 24-hour, 7-day, and transfer coverage per objective — 28 / 28 across the six-chapter library',
        'Printable Classroom Worksheet with blank Name / Date lines and a Teacher Answer Key that is off by default',
        'Adult Three Questions: counts only — what was done independently, where clues helped, and the next 10-minute step',
        'Anonymous Classroom Receipts and Class Heatmap: a strict 8-key allowlist, percentages hidden below three attempts',
        'Offline-first PWA, zero-server #wqpack= QR sharing, and six anonymous shared-tablet seats with isolated IndexedDB stores',
        'Step-by-step Educator Sign-Off Queue and zero-AI Passage-to-Pack Drafter with e-mail/phone privacy blocking',
        'Four-Week Learning Rhythm, one-page printable Family Learning Note, and IRB-ready anonymous cohort CSV/JSONL export (small-N suppressed below three receipts)',
        'Open .wqpack.json v1 JSON Schema, safe RFC-4180 CSV & Anki TSV Studio interop, CLI guards (validate:pack, audit:budgets), and the Interactive Synthetic Evaluator Sandbox',
      ],
      receiptLabel: 'A receipt is exactly these 8 keys — never 9:',
      receiptKeys: [
        'format',
        'version',
        'dateBucket',
        'packId',
        'totalAttempts',
        'hintUsedCount',
        'objectives',
        'causeTagCounts',
      ],
      privacy:
        'Zero accounts, zero servers, zero student PII. Any extra key invalidates the whole file; a sentinel test proves names, question text, study material, and keys never appear.',
    },
    responsibleAI: {
      eyebrow: 'Trust & Safety',
      title: 'Local-First Privacy and an Honest Research Boundary',
      principles: [
        {
          title: 'Local-First by Architecture',
          body: 'No accounts, no servers, no sync. Learning events, FSRS cards, mastery, and settings live in the browser via IndexedDB — the built-in curriculum runs fully offline.',
        },
        {
          title: 'AI Optional, Off by Default',
          body: 'Every chapter, the Strategy Pouch, the Gremlins, and the Educator Studio make zero AI requests. Optional generation uses a provider-neutral adapter with a locally entered key.',
        },
        {
          title: 'Prompt-Constrained and Sanitized',
          body: 'If AI is enabled, prompts are scoped to educational content and outputs pass validation, grounding, and answer-integrity gates with safe local fallbacks.',
        },
        {
          title: 'Eight-Key Anonymous Receipts',
          body: 'Classroom receipts are a strict allowlist of eight fields. A sentinel test proves names, question text, study material, and keys never appear.',
        },
        {
          title: 'Human Review Gates',
          body: 'Built-in items are machine-reviewed only until an educator approves them. Real students take part only after guardian consent and an ethics-reviewed (IRB) classroom pilot.',
        },
        {
          title: 'Honest Research Boundary',
          body: 'Automated tests, invariant suites, and 500-seed simulations verify engineering and pedagogical contracts on synthetic data. They do not measure real-student learning gains.',
        },
      ],
    },
    status: {
      eyebrow: 'Transparency',
      title: 'Current Status and Limitations',
      badge: 'Early-Stage Prototype',
      intro:
        'This is an early-stage open-source project. It is not a commercial product, and it does not claim production deployment, school-wide usage, or measured learning impact.',
      limitations: [
        'No account system, authentication, or cloud sync — all data is local to the browser',
        'No multiplayer, leaderboards, or social features — by design',
        'Built-in items pass automated checks but still await educator approval (system-reviewed, not yet educator-approved)',
        'A real iOS Safari hardware spot-check of Listen First is still pending',
        'An ethics-approved real-student pilot has not yet run',
        'The codebase is actively evolving; APIs and data formats may change',
      ],
      note: 'Automated tests, the cross-pack invariant suite, and 500-seed simulations verify engineering and pedagogical contracts on synthetic data. They do not claim measured real-student learning gains. Whether strategy tools fade into independent habits and whether Twin Verification Checks transfer are hypotheses the educator-led pilot asks — not results it announces.',
    },
    audience: {
      eyebrow: 'Audience',
      title: 'Who This Is For',
      items: [
        {
          title: 'Primary English Teachers',
          body: 'Run a two-week, zero-cloud classroom pilot with the six built-in chapters, printable worksheets, and an anonymous Class Heatmap.',
        },
        {
          title: 'Parents / Guardians',
          body: 'Read three count-based questions on the Guardian Dashboard and see where clues helped — never a grade.',
        },
        {
          title: 'Self-Directed Learners',
          body: 'Play storybook chapters at your own pace with calm repair, no timers, and a Read-Along reader.',
        },
        {
          title: 'EdTech Developers',
          body: 'Reusable, inspectable learning-game patterns: evidence-separated mastery, honest hint logging, FSRS scheduling, and a leak-guarded strategy toolkit.',
        },
        {
          title: 'AI+Education Researchers',
          body: 'A concrete, local-first system with preregistered pilot metrics and an explicit research boundary.',
        },
      ],
    },
    differentiators: {
      eyebrow: 'Differentiators',
      title: 'What Makes It Different',
      items: [
        {
          title: 'Teacher-Built',
          body: 'Designed by a practicing primary-school English teacher, not a product team. Every feature starts from a classroom need.',
        },
        {
          title: 'Evidence-Honest by Design',
          body: 'Supported, independent, delayed, and transfer evidence are kept apart. A tool, hint, or repair never inflates a seal.',
        },
        {
          title: 'Calm, Not Punishing',
          body: 'No countdown timers, heart loss, streak resets, or leaderboards. Wrong answers open repair; silent hardware never lowers evidence.',
        },
        {
          title: 'Bilingual Coaching',
          body: 'Lumi, six Gremlins, and a coaching tip for every wrong option — in English and in Chinese.',
        },
        {
          title: 'Local-First Architecture',
          body: 'Works offline after load. No signup. No data leaving the device — a receipt is eight anonymous fields, never a name.',
        },
        {
          title: 'Open Source',
          body: 'MIT licensed. Inspect, fork, and adapt for your own learning context.',
        },
      ],
    },
    feedback: {
      eyebrow: 'Collaborate',
      title: 'Feedback Wanted',
      description: 'This project improves with honest input. Here are four areas where your perspective would help.',
      categories: [
        {
          title: 'Learning Experience',
          question: 'Do the four mechanics and the Read-Along feel motivating? Is the support-fading curve right?',
        },
        {
          title: 'Strategy Pouch & Coaching',
          question: 'Do Time Lens, Subject Link, Eliminate One Trap, and Echo Read help, or do learners lean on them? Are the Gremlin tips useful?',
        },
        {
          title: 'Educator Studio & Dashboard',
          question: 'Is the Readiness Matrix readable? Do the worksheet and the anonymous receipt fit your classroom?',
        },
        {
          title: 'Technical Architecture & Privacy',
          question: 'Is the local-first model viable for your context? What sync, deployment, or iOS hardware gaps should we address?',
        },
      ],
      cta: 'Share Feedback',
    },
    techStack: {
      eyebrow: 'Technology',
      title: 'Built With',
      note: 'Frontend-only, local-first architecture. All learning state persists in the browser (IndexedDB). The built-in curriculum, Strategy Pouch, Gremlins, storybook chapters, and Educator Studio run with zero AI requests; optional AI generation uses a provider-neutral DeepSeek, OpenRouter, or OpenAI adapter with a locally entered key.',
    },
    maintainer: {
      eyebrow: 'Behind the Project',
      paragraphs: [
        'This project is maintained as an open AI+education learning-tooling experiment by a primary-school English teacher and independent developer.',
        'It started from a simple question: can we make vocabulary practice something students actually want to do, while giving teachers and parents real evidence of learning?',
        'The answer is still unfolding — and your input shapes where it goes next.',
      ],
      name: 'Runes',
      role: 'Maintainer',
    },
    footer: {
      links: {
        github: 'GitHub',
        issues: 'Issues',
        contributing: 'Contributing',
        security: 'Security',
        roadmap: 'Roadmap',
      },
      copyright: 'Word Quest: Infinite Tome. Released under the MIT License.',
      thoughts: 'Have thoughts?',
      feedbackLink: 'Open an issue or share feedback',
    },
  },
  zh: {
    nav: {
      home: '首页',
      problem: '问题',
      solution: '方案',
      loop: '学习闭环',
      preview: '产品预览',
      evidence: '学习证据',
      responsibleAI: 'AI 与隐私',
      status: '当前状态',
      feedback: '反馈',
      toggleToEnglish: 'Switch landing page to English',
      toggleToChinese: 'Switch landing page to Chinese',
      menu: '打开或关闭导航菜单',
    },
    hero: {
      eyebrow: '开源 · AI + 教育 · 本地优先',
      title: 'Word Quest: Infinite Tome',
      descriptionStart:
        '一款安静、证据诚实的英语学习游戏，面向小学与初中低年级课堂。四种真实的语言机制、一个双语策略工具包、两条轨道上的六章插图故事和一个教师工坊——全部离线运行，零账号、零 API 密钥',
      descriptionEmphasis: '由一线教师发起设计',
      descriptionEnd: '。',
      tryDemo: '体验 Demo',
      trySandbox: '体验合成评测沙箱',
      github: '查看 GitHub',
      imageAlt:
        '概念插画：一位手持魔杖的小学习者站在图书馆里一本发光的打开的魔法书前，周围漂浮着单词卡，旁边有一只小狐狸和一条小龙',
      imageCaption: '概念插画，并非软件截图。',
    },
    problem: {
      eyebrow: '学习难点',
      title: '为什么词汇练习常常没能帮到学生',
      description: '奖励瞎猜的刷题、扣血与计时的惩罚、谁也读不懂的证据。这些问题在低龄学习者身上尤其明显。',
      items: [
        {
          title: '重复枯燥',
          body: '照抄例句和扁平的单选题奖励的是猜测而不是思考。几次练习后动力下降，学生也始终没学会"怎样读一句话"。',
        },
        {
          title: '惩罚性',
          body: '计时器和扣血让学生急着点击，而不是认真阅读。答错结束了思考，而不是开启修复。',
        },
        {
          title: '不可见',
          body: '一个分数无法告诉老师：学生是独立回忆出来的，还是靠线索提示，或者一周后是否还记得。证据不分家，支持就只能靠猜。',
        },
      ],
    },
    solution: {
      eyebrow: '产品方案',
      title: '四种真实的语言机制',
      description:
        '每种题型都要求一次真实的语言操作，而不是一次猜测。四种机制走同一条证据管线：借助线索答对是真实的学习，但永远不会记为独立回忆。',
      features: [
        {
          title: '寻证高亮 Evidence Highlight',
          body: '先点出能证明答案的那个句子，选项才会解锁。阅读细节与推断牢牢扎根于原文，而不是靠运气。',
          imageAlt: '概念插画：一位手持魔杖的小学习者面对由黑色卡牌聚成的阴影怪物，下方是一本打开的魔法书',
          imageCaption: '概念插画',
        },
        {
          title: '排雷修复 Spot & Fix',
          body: '抓住偷走 -ed、漏掉 -s 或把 in / on / at 转反的捣蛋鬼。支架褪去后，学生凭记忆直接输入修正；选择"显示选项"会诚实地记为线索。',
          imageAlt: '概念插画：五张带插图的单词卡沿发光的弧线环绕一本打开的魔法书，旁边有沙漏和指南针',
          imageCaption: '概念插画',
        },
        {
          title: '语块组句 Sentence Builder',
          body: '用点选词块拼出句子。带有辅导的"陷阱词块"——来自同族排雷修复题的错误选项——无标记地混入其中，组句需要真正的语法辨别。',
          imageAlt: '概念插画：发光的技能节点星座与升起的水晶悬浮在一本打开的魔法书上方',
          imageCaption: '概念插画',
        },
        {
          title: '听音先行 Listen First',
          body: '在句子出现之前先听目标句。语音引擎针对 WebKit 做了加固，并优先使用已安装的离线语音；如果设备无法播放，文字会自动显示，且绝不计为提示。',
          imageAlt: '概念插画：一位老师坐在书桌前，阅读从一本打开的魔法书投射出的全息图表与进度面板',
          imageCaption: '概念插画',
        },
      ],
      note: '以上为概念插画，并非截图。核心流程的真实截图在下方展示。',
    },
    strategyPouch: {
      eyebrow: 'M2 · 策略工具包',
      title: '教会"怎么想"的工具',
      description:
        '作答前最多提供三个可迁移的学习习惯。打开工具就是一次有引导的线索：这次作答记为"支架作答"而非"独立"，工具永远无法抬高印章。',
      tools: [
        {
          title: '时间放大镜 Time Lens',
          body: '先圈出时间词——yesterday、last week、ago——再选动词形式。',
        },
        {
          title: '主语连线器 Subject Link',
          body: '找到支配动词的主语：一个人、不止一个人，还是说话人或听话人。',
        },
        {
          title: '排雷透镜 Eliminate One Trap',
          body: '划掉一个可以证明是错误的选项，并听听它为什么错。始终保留两个选项。',
        },
        {
          title: '语感朗读器 Echo Read',
          body: '把每个选项原样读进句子，读法完全一致，听绝不会泄露答案。',
        },
      ],
      leakGuard: {
        title: '泄露防护',
        body: '任何工具都不会打印答案。写明了答案的辅导文案会在复用前逐句遮蔽。',
      },
      twin: {
        title: '规则复核 Twin Verification Check',
        body: '答错并成功修复之后，两页之后会安排一次安静的新句子检测——同一语言点的未用过的同构句。它只是普通练习：从不声称延迟或迁移证据。',
      },
    },
    gremlins: {
      eyebrow: 'Lumi 与捣蛋鬼',
      title: '一位安静的向导，六只有名字的错误概念',
      description:
        '书灵 Lumi 表扬的是策略，不是分数。错误被归入六只捣蛋鬼，每只都有双语策略提示——修复是温暖的琥珀色而不是刺眼的红色，没有扣血、不清零连续记录、没有排行榜。',
      companion: {
        title: '书灵 Lumi',
        body: '表扬那个动作——"你用过去时间词把时光偷词怪锁在了外面"——并且只对学生真正选中的那个错误选项显示双语辅导。当工具摆在面前而学生合上工具包独立解出时，Lumi 会说出来。',
      },
      list: [
        {
          name: '时光偷词怪 Clock-Thief Gremlin',
          glyph: '-ed',
          body: '偷走规则动词过去式的 -ed，并给不规则动词变形（go → went、see → saw）。',
        },
        {
          name: '漏音小淘气 Echo-Skip Gremlin',
          glyph: '-s',
          body: '一个人做动作时，把日常动词的 -s 跳过去。',
        },
        {
          name: '迷路路标怪 Signpost Gremlin',
          glyph: 'in/on/at',
          body: '把 in / on / at 的路牌转反。',
        },
        {
          name: '影子指代怪 Mirror-Trick Gremlin',
          glyph: 'he/she/it',
          body: '抛接 he / she / they / it 的镜子，让你分不清谁是谁。',
        },
        {
          name: '迷雾线索怪 Fog-Clue Gremlin',
          glyph: '?',
          body: '把故事线索藏进浓雾，直到你点出证据句。',
        },
        {
          name: '换词恶作剧怪 Word-Swap Gremlin',
          glyph: 'A↔B',
          body: '在发光的书页上偷换单词，让词义混乱。',
        },
      ],
      casebook: {
        title: '捣蛋鬼档案 Gremlin Casebook',
        body: '错题本按捣蛋鬼分组，附双语陷阱线索与策略提示——不再有"选项 1"之类的占位垃圾——并为每组捣蛋鬼一键启动针对性的、零 AI 的反击练习。',
      },
    },
    learningLoop: {
      eyebrow: '运行机制',
      title: '一个证据诚实的闭环',
      description:
        '练习、记录、更新、调度、观察。四类证据——支架作答、独立通关、记忆回声、新故事挑战——在每一步都分开记录。',
      imageAlt:
        '概念插画：黑暗圆环中央是一本合上的魔法书，周围环绕五个发光的圆章——剑与盾、卷轴与羽毛笔、柱状图、沙漏和一群人——由彩色光轨相连',
      steps: [
        {
          title: '练习',
          body: '一章故事书、一次证据远征、一次不限时的每日热身，或一次 FSRS 复习。',
        },
        {
          title: '记录',
          body: '每一次作答、提示、策略工具和规则复核都会成为一条带有证据强度的学习事件。',
        },
        {
          title: '更新',
          body: '掌握度引擎把支架作答、独立通关、记忆回声和新故事挑战分开记录。靠线索答对是真实的学习，但不是回忆的证据。',
        },
        {
          title: '调度',
          body: 'FSRS 安排复习卡片；到期的 24 小时 / 7 天记忆回声会变成随时可启动的已审核检测题，来自任意内置章节。',
        },
        {
          title: '观察',
          body: '家长/教师面板用计数回答三个问题，匿名回执汇总成班级热力图——从来不是分数。',
        },
      ],
    },
    storybook: {
      eyebrow: '故事书课程',
      title: '六章插图故事，零 API 密钥',
      description:
        '每一章都内置、通过自动检查、可离线游玩。答对一题就修复一页插图故事；答错不会损失任何东西——它会开启一轮显示线索的修复。',
      stats: [
        { value: '124', label: '道内置题目，全部通过自动检查' },
        { value: '30', label: '页插图故事' },
        { value: '7', label: '个核心学习目标' },
        { value: '28 / 28', label: '个离线黄金印章测量槽位全部覆盖' },
      ],
      chapters: [
        {
          title: '失落的发条图书馆 Lost Clockwork Library',
          meta: '23 题 · 5 页插图',
          focus: '过去时：规则 -ed 与不规则 go → went、see → saw；故事线索。',
        },
        {
          title: '月光植物天文台 Moonlit Botanical Observatory',
          meta: '18 题 · 5 页插图',
          focus: '一般现在时 -s；in / on / at / under；阅读细节；语境词义。',
        },
        {
          title: '低语海港地图集 Harbor of Whispering Maps',
          meta: '18 题 · 5 页插图',
          focus: '代词指代；阅读推断；不规则过去式 found / took / gave。',
        },
        {
          title: '不规则动词灯笼集市 Lantern Market of Irregular Verbs',
          meta: '25 题 · 5 页插图',
          focus: '变形动词 make → made、write → wrote、buy → bought、come → came；日常习惯；阅读线索。',
        },
        {
          title: '云桥气象站 Cloudbridge Weather Station（初中衔接）',
          meta: '20 题 · 5 页插图',
          focus: '衔接轨道：fly → flew、know → knew、keep → kept、tell → told；日常习惯；跨从句代词指代；风暴线索。',
        },
        {
          title: '遗忘信件档案馆 Archive of Forgotten Letters（初中衔接）',
          meta: '20 题 · 5 页插图',
          focus: '衔接轨道：send → sent、bring → brought；跨从句与指物的代词指代；邮戳与时刻表线索。',
        },
      ],
      readAlong: {
        title: '逐句跟读与活绘本点查词卡',
        body: '答对瞬间即点亮并展开当页故事；支持 0.75× 慢速故事逐句跟读与零惩罚“我大声读过了”自检，轻点任意高亮词可打开离线双语词卡听发音，还可写下并朗读属于自己的私密不打分“第 6 页”。',
      },
      goldSeal: {
        title: '100% 离线可获得黄金印章',
        body: '七个核心学习目标中的每一个，在四章基础进阶里都拥有已审核的练习、24 小时、7 天和迁移题——28 个测量槽位全部覆盖——因此无需激活任何单元包、无需任何 AI 请求，每一枚黄金印章都能获得；两章初中衔接为每个槽位增加第二个语料家族，而任何槽位都不依赖它们。印章是动机信号，不是学习效果的度量。',
      },
      memoryEcho: {
        title: '记忆回声与不限时的每日热身',
        body: '到期的 24 小时和 7 天记忆回声会以安静的一键卡片出现在学习者桌面；每日热身没有倒计时：它优先安排到期的记忆回声和已审核题目，没有计时器，也没有慌乱的自动跳题。',
      },
    },
    preview: {
      eyebrow: '产品预览',
      title: '看看核心流程的实际运行效果',
      description:
        '以下为核心流程的真实截图，来自较早版本，使用合成数据。本页介绍的策略工具包、故事书架、捣蛋鬼档案和造包工坊已在应用中提供，但暂未配图。',
      items: [
        {
          alt: '较早版本的首页截图：每日火焰卡片，以及"今日学习路径"中两个引导式巩固步骤和开始按钮',
          caption: '学习者桌面：今日学习路径，近期错题会在撤去支架前再次出现',
        },
        {
          alt: '较早版本的战斗截图：英雄与语法角色旁边是一道引导式的单选语法题',
          caption: '一道引导式战斗题：选出正确的句子',
        },
        {
          alt: '较早版本的家长/教师面板截图（合成数据）：每日摘要计数、学习目标摘要和数据一致性审计',
          caption: '家长/教师面板：每日摘要计数与数据一致性审计',
        },
      ],
    },
    evidence: {
      eyebrow: '面向教育者',
      title: '造包工坊、就绪矩阵与诚实的回执',
      imageAlt:
        '家长/教师面板的概念预览图，数字为示意样本数据：掌握度得分、完成任务数、掌握进度条、复习队列、周趋势和建议',
      imageCaption: '概念预览——数字为示意样本数据，并非真实学生。',
      features: [
        '造包工坊：实时编辑题干、提示、解析，以及每个错误选项的一条双语辅导提示，并阻止答案泄露',
        '.wqpack.json v1 已审核单元包：学生零 API 密钥、零账号导入一节课',
        '7 目标测量就绪矩阵：每个目标的练习、24 小时、7 天与迁移覆盖——六章文库合计 28 / 28',
        '可打印课堂练习单：姓名、日期留空，教师答案页默认关闭',
        '成人三问：只有计数——独立完成了什么、哪里用到了线索、下一步 10 分钟做什么',
        '匿名班级回执与班级热力图：严格的 8 个字段白名单，作答少于三次时隐藏百分比',
        '离线优先 PWA、零服务端 #wqpack= 离线二维码分享，以及 6 个严格隔离本地数据库的匿名共用平板席位',
        '逐题教师签核队列与零 AI 文本转题草稿助手：内置邮箱/手机号隐私拦截，且从不自动跳过人工审核',
        '四周学习节奏轨迹、一页可打印家庭学习单，以及 IRB 合规匿名队列 CSV/JSONL 导出（少于三份回执自动抑制）',
        '开放 .wqpack.json v1 规范（JSON Schema）、安全 CSV / Anki TSV 互通、CLI 守卫（validate:pack、audit:budgets）与交互式合成评测沙箱',
      ],
      receiptLabel: '一份回执恰好只有这 8 个字段——绝不会有第 9 个：',
      receiptKeys: [
        'format',
        'version',
        'dateBucket',
        'packId',
        'totalAttempts',
        'hintUsedCount',
        'objectives',
        'causeTagCounts',
      ],
      privacy:
        '零账号、零服务器、零学生个人信息。多出任何一个字段，整份文件都会被判无效；哨兵测试证明姓名、题目文本、学习材料和密钥绝不会出现。',
    },
    responsibleAI: {
      eyebrow: '信任与安全',
      title: '本地优先的隐私与诚实的研究边界',
      principles: [
        {
          title: '架构级本地优先',
          body: '没有账号、没有服务器、没有同步。学习事件、FSRS 卡片、掌握度和设置都通过 IndexedDB 保存在浏览器里——内置课程完全离线运行。',
        },
        {
          title: 'AI 可选、默认关闭',
          body: '每一章、策略工具包、捣蛋鬼和造包工坊都不发出任何 AI 请求。可选的生成功能使用统一适配层，API 密钥由用户本地输入。',
        },
        {
          title: '提示词受限并清洗',
          body: '如果启用 AI，提示词只围绕教育内容，输出要经过验证、原文依据和答案完整性检查，并有安全的本地兜底。',
        },
        {
          title: '8 字段匿名回执',
          body: '班级回执是严格的 8 字段白名单。哨兵测试证明姓名、题目文本、学习材料和密钥绝不会出现。',
        },
        {
          title: '人工审核门槛',
          body: '内置题目在教师通过之前仅经过机器审核。真实学生只有在取得监护人同意并通过伦理审查的课堂试点之后才会参与。',
        },
        {
          title: '诚实的研究边界',
          body: '自动化测试、不变量套件和 500 次种子仿真验证的是合成数据上的工程与教学契约，并不测量真实学生的学习收益。',
        },
      ],
    },
    status: {
      eyebrow: '透明说明',
      title: '当前状态与限制',
      badge: '早期原型',
      intro: '这是一个早期开源项目，不是商业化成品，也不宣称已经完成生产级部署、校级规模使用或学习效果实证。',
      limitations: [
        '没有账号系统、身份验证或云同步——所有数据只保存在当前浏览器',
        '没有多人、排行榜或社交功能——这是有意为之',
        '内置题目通过了自动检查，但仍等待教师审核（系统已审，尚未教师通过）',
        '听音先行在真实 iOS Safari 硬件上的抽查仍待完成',
        '通过伦理审查的真实学生试点尚未开展',
        '代码仍在快速演进，API 和数据格式可能变化',
      ],
      note: '自动化测试、跨包不变量套件和 500 次种子仿真验证的是合成数据上的工程与教学契约，并不声称测得真实学生的学习收益。策略工具是否会沉淀为独立习惯、规则复核是否发生迁移，是教育者主导的试点要提出的假设，而不是它要宣布的结论。',
    },
    audience: {
      eyebrow: '适合谁',
      title: '这个项目面向哪些人',
      items: [
        {
          title: '小学英语教师',
          body: '用六章内置故事、可打印练习单和匿名班级热力图，开展两周零云端的课堂试点。',
        },
        {
          title: '家长 / 监护人',
          body: '在家长/教师面板上阅读三个基于计数的问题，看见哪里用到了线索——从来不是分数。',
        },
        {
          title: '自主学习者',
          body: '按自己的节奏游玩故事章节，修复零惩罚，没有计时器，还有逐句跟读。',
        },
        {
          title: '教育科技开发者',
          body: '可复用、可检查的学习游戏模式：证据分离的掌握度、诚实的提示记录、FSRS 调度，以及带泄露防护的策略工具箱。',
        },
        {
          title: 'AI+教育研究者',
          body: '一个具体的本地优先系统，附带预注册的试点指标和明确的研究边界。',
        },
      ],
    },
    differentiators: {
      eyebrow: '差异点',
      title: '它和普通背单词工具有什么不同',
      items: [
        {
          title: '教师发起',
          body: '由一名在职小学英语教师设计，而不是产品团队。每个功能都从课堂需要出发。',
        },
        {
          title: '证据诚实',
          body: '支架作答、独立通关、记忆回声与新故事挑战分开记录。工具、提示或修复永远无法抬高印章。',
        },
        {
          title: '安静而非惩罚',
          body: '没有倒计时、扣血、连续记录清零或排行榜。答错开启修复；哑掉的硬件绝不降低证据等级。',
        },
        {
          title: '双语辅导',
          body: 'Lumi、六只捣蛋鬼，以及每个错误选项的一条辅导提示——都有中文和英文。',
        },
        {
          title: '本地优先架构',
          body: '加载后可离线使用。无需注册。数据不离开设备——一份回执只是八个匿名字段，绝不会有姓名。',
        },
        {
          title: '开源可改造',
          body: 'MIT 许可。可以检查、fork，并改造成适合自己教学场景的版本。',
        },
      ],
    },
    feedback: {
      eyebrow: '一起完善',
      title: '欢迎反馈',
      description: '这个项目需要真实使用者的意见。下面四类反馈会最有帮助。',
      categories: [
        {
          title: '学习体验',
          question: '四种机制和逐句跟读有吸引力吗？支架褪出的节奏合适吗？',
        },
        {
          title: '策略工具包与辅导',
          question: '时间放大镜、主语连线器、排雷透镜和语感朗读器有帮助，还是学生会产生依赖？捣蛋鬼提示有用吗？',
        },
        {
          title: '造包工坊与面板',
          question: '就绪矩阵读得懂吗？练习单和匿名回执适合你的课堂吗？',
        },
        {
          title: '技术架构与隐私',
          question: '本地优先模式适合你的场景吗？同步、部署或 iOS 硬件方面还有哪些缺口需要补？',
        },
      ],
      cta: '分享反馈',
    },
    techStack: {
      eyebrow: '技术栈',
      title: 'Built With',
      note: '前端单体、本地优先架构。所有学习状态都保存在浏览器（IndexedDB）中。内置课程、策略工具包、捣蛋鬼、故事章节和造包工坊都不发出 AI 请求；可选的 AI 生成使用统一适配层，支持 DeepSeek、OpenRouter 或 OpenAI，API 密钥由用户本地输入。',
    },
    maintainer: {
      eyebrow: '项目背后',
      paragraphs: [
        '这个项目由一名小学英语教师和独立开发者维护，是一个开放的 AI+教育学习工具实验。',
        '它从一个简单问题开始：能不能让学生真的愿意做词汇练习，同时让老师和家长看到真实的学习证据？',
        '答案仍在展开中，而你的反馈会影响它走向哪里。',
      ],
      name: 'Runes',
      role: '维护者',
    },
    footer: {
      links: {
        github: 'GitHub',
        issues: 'Issues',
        contributing: '贡献指南',
        security: '安全说明',
        roadmap: '路线图',
      },
      copyright: 'Word Quest: Infinite Tome. MIT License 开源发布。',
      thoughts: '有想法？',
      feedbackLink: '提交 issue 或分享反馈',
    },
  },
} as const;

type LandingCopy = (typeof landingCopy)[Language];

const LandingCopyContext = createContext<{
  language: Language;
  copy: LandingCopy;
}>({
  language: 'en',
  copy: landingCopy.en,
});

export function LandingCopyProvider({
  language,
  children,
}: {
  language: Language;
  children: React.ReactNode;
}) {
  const normalizedLanguage = language === 'zh' ? 'zh' : 'en';

  return (
    <LandingCopyContext.Provider
      value={{
        language: normalizedLanguage,
        copy: landingCopy[normalizedLanguage],
      }}
    >
      {children}
    </LandingCopyContext.Provider>
  );
}

export function useLandingCopy() {
  return useContext(LandingCopyContext);
}

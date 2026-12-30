# Teacher Pilot Quickstart Handbook · 教师试点快速上手手册

**Word Quest: Infinite Tome — Living Tome V6 (built on Classroom Ecosystem V4 & Open Pedagogy Standards V5)** · a two-week, zero-cloud, zero-API-key classroom pilot · primary English, Grades 4–6 (Foundations, Chapters 1–4), with a Bridge Track for lower-secondary learners (Chapters 5–6) · 6 built-in chapters · 124 items · 30 illustrated story pages · about a 25-minute read
**Word Quest: Infinite Tome——“活典籍 V6”（基于“课堂生态 V4”与“开放教学标准 V5”）** · 两周、零云端、零 API 密钥的课堂试点 · 小学 4–6 年级英语（基础进阶，第 1–4 章），另设初中衔接轨道（第 5–6 章） · 6 个内置章节 · 124 题 · 30 页插图故事 · 阅读约 25 分钟

> **60-Second Evaluator Preview · 60 秒评测沙箱预览**
> - **EN** — Want to preview a 4-week Learning Rhythm digest, due Memory Echoes, Gold Seals, and a 12-receipt Class Heatmap before your pilot? Open `/demo?sandbox=open` (or click **60s Evaluator Sandbox** at the bottom of the desk). Every persona runs on the isolated **Turtle Seat** with 100% synthetic data stamped `SYNTHETIC DEMO DATA — ZERO REAL STUDENT RECORDS` and never touches `Default Desk`. **Turtle Seat guard:** if a real learner has already been practising on Turtle Seat, loading a persona first says *Turtle Seat already has N local practice record(s)* and waits for **Overwrite Turtle Seat & Load Persona** — nothing is wiped before you confirm, and the Default Desk and Seats B–E are never touched. External teachers can also exchange practice drafts via safe CSV / Anki TSV inside Pack Studio and validate custom `.wqpack.json` files with `npm run validate:pack`.
> - **中文** — 想在试点前快速预览四周学习轨迹、记忆回声、金章和 12 份回执的班级热图？访问 `/demo?sandbox=open`（或点击书桌底部的 **60 秒评测沙箱**）。所有演示角色仅运行在隔离的**海龟席位**上，使用 100% 合成数据并标有「模拟演示数据」，绝不改动默认书桌。**海龟席位防误删：**如果已经有真实学生在海龟席位上练习过，加载演示角色时会先提示“海龟席位当前已有 N 条本地练习记录”，并等待你点击**确认覆盖海龟席位并加载**——确认之前不会清除任何记录，默认书桌与 B–E 席位完全不受影响。教师还可在造包工坊安全导入/导出 CSV 与 Anki TSV，并用 `npm run validate:pack` 校验自定义 `.wqpack.json` 课程包。

> **Read this first · 先读这里**
>
> - **EN** — This handbook covers only what runs entirely on the device: the six built-in storybook chapters, the Memory Echo Ready card and the untimed Daily Warm-Up, the Gremlin Casebook, the Read-Along story pages, the Pack Studio with its Measurement Readiness Matrix, sign-off queue, zero-key passage drafter, printable worksheet and Learner Preview, the anonymous seats of a shared tablet, the four-week Learning Rhythm and the printable Family Learning Note, the anonymous class receipt with its cohort export, and the **Living Tome V6** learner desk: one calm **Continue** card narrated by Lumi, the illustrated shelf with **Read My Tome**, tap-to-inspect **Story Word Notes** on all 30 pages, the private and ungraded **Page 6** where a learner writes 1–2 sentences of their own, and the 2-Minute Home & Classroom Coaching Ideas on the dashboard and the Family Learning Note (Section 3 and Section 4). The app installs as an offline-first web app. No account, no API key and no AI request is needed at any step. None of it is a claim about learning gains. The pilot *collects evidence*; it does not *prove* anything yet, and real students take part only after guardian consent and learner assent (Section 6).
> - **中文** — 本手册只涉及完全在本机运行的内容：内置的六个故事章节、记忆回声卡片与不限时的每日热身、捣蛋鬼档案、逐句跟读的故事页、造包工坊（测量就绪矩阵、签字确认队列、零密钥的“从短文起草”、可打印练习单、学生端预览）、共用平板上的匿名席位、四周学习节奏与可打印的《家庭学习单》、匿名班级回执及其队列导出，以及**活典籍 V6** 学习桌面：书灵小墨叙述的一张安静的**继续**卡片、带**翻阅书页**的插图书架、全部 30 页可点击查看的**故事单词讲解**、学生自己写 1–2 句话的私密不计分的**第 6 页**，以及面板与《家庭学习单》上的“2 分钟家庭与课堂引导建议”（见第 3、4 节）。本应用可作为离线优先的网页应用安装。全程无需账号、无需 API 密钥，也不会发出任何 AI 请求。这里没有任何“学习效果”的声明。试点只是**收集证据**，目前**不证明**任何结论；只有在取得监护人同意和学习者认可之后，真实学生才能参加（见第 6 节）。

Button names are quoted exactly as they appear in the app. The app language follows the browser; change it under ⚙ → **Language / 语言**.
按钮名称均与界面原文一致。应用语言跟随浏览器，可在 ⚙ 设置 → **Language / 语言** 中切换。

**Contents · 目录**

1. What you need · 准备工作
2. Before Week 1: the 15-minute educator review · 第一周之前：15 分钟教师审核
3. The two-week rhythm (3 × 10 minutes a week) · 两周课堂节奏
4. Reading the evidence honestly · 诚实解读证据
5. iPad / Safari audio and accessibility · iPad / Safari 音频与无障碍
6. Ethics, privacy and research boundary · 伦理、隐私与研究边界

Every button name below is quoted exactly as it appears in the app. Two V6 additions run across several sections: the **Learner Preview** in the Pack Studio editor (Section 2, Step 3) and the Living Tome learner desk (Section 3).
下文中的按钮名称均与应用原文一致。V6 新增的两项内容贯穿多个小节：造包工坊编辑器里的**学生端预览**（第 2 节第 3 步）与活典籍学习桌面（第 3 节）。

---

## 1. What you need · 准备工作

| English | 中文 |
| --- | --- |
| **Devices:** one browser per learner or per pair (iPad, Chromebook, laptop or phone). Everything is stored in that browser on that device. There are no accounts and no sync, so **the same learner should keep the same device** for two weeks. On a **shared tablet**, up to six learners keep separate records through anonymous seats (Section 3), so each learner keeps the same *seat* instead. | **设备：** 每位学习者或每两人一台（iPad、Chromebook、笔记本或手机）。全部数据保存在该设备的这个浏览器里。没有账号，也没有同步，所以**两周内请让同一位学习者固定使用同一台设备**。在**共用平板**上，最多六位学习者可以通过匿名席位保留各自的记录（见第 3 节），这时每位学习者固定使用同一个*席位*即可。 |
| **Access:** open the app from your school network or a machine you control, or load the page before class. The app is an offline-first web app: once the home desk shows the **Offline Ready · Local-first** badge, the app itself is cached on the device and nothing in this pilot needs the internet (one exception: some desktop browsers read aloud with an online voice — see Section 5). With the network off the badge reads **Offline · All 6 chapters & reviews still work** and every step below still works. If the browser offers *Add to Home Screen* / *Install*, the app then opens from its own icon. (If the badge reads *Local-First · Zero cloud accounts* instead, the app shell is not cached — on a plain `http://` classroom address, for example — so keep the tab open or load the page from an address the browser treats as secure.) Nothing is ever sent to an AI provider. | **访问：** 通过校园网或你自己控制的电脑打开应用，或者课前先加载好页面。本应用是离线优先的网页应用：只要首页显示 **离线就绪 · 纯本地运行** 徽标，应用本身就已缓存在设备上，本试点不需要联网（唯一的例外：某些桌面浏览器会用在线语音朗读——见第 5 节）。断网时徽标显示 **离线模式 · 6 章故事与复习照常可用**，下面的每一步都照常可用。如果浏览器提供“添加到主屏幕 / 安装”，应用可以从自己的图标打开。（如果徽标显示的是 *纯本地优先 · 无需云端账号*，说明应用外壳尚未被缓存——例如在普通的 `http://` 班级网址下——请保持标签页打开，或从浏览器视为安全的地址加载页面。）任何内容都不会发送给 AI 服务商。 |
| **Content:** built in, so there are no files to prepare. *Foundations* (upper-primary): Chapter 1 *Lost Clockwork Library* (23 items), Chapter 2 *Moonlit Botanical Observatory* (18 items), Chapter 3 *Harbor of Whispering Maps* (18 items), Chapter 4 *Lantern Market of Irregular Verbs* (25 items). *Bridge Track* (lower-secondary, three-sentence passages): Chapter 5 *Cloudbridge Weather Station* (20 items), Chapter 6 *Archive of Forgotten Letters* (20 items). 124 items and 30 illustrated story pages in all. Every one of the 124 items carries bilingual (English + Chinese) repair coaching on **every** wrong option (372 of 372), and the built-in library passes the pack standard with **0 hard failures and 0 advisory warnings**. | **内容：** 全部内置，无需准备文件。*基础进阶*（小学高年级）：第 1 章《失落的发条图书馆》（23 题）、第 2 章《月光植物天文台》（18 题）、第 3 章《低语海港地图集》（18 题）、第 4 章《不规则动词灯笼集市》（25 题）。*初中衔接*（三句段落）：第 5 章《云桥气象站》（20 题）、第 6 章《遗忘信件档案馆》（20 题）。共 124 题、30 页插图故事。全部 124 题的**每一个**错误选项（372/372）都配有中英双语错因辅导；内置题库通过课时包标准校验：**0 个硬错误、0 条提醒**。 |
| **Teacher device:** the same app, plus one folder for the anonymous receipts (Section 4). | **教师设备：** 同一个应用，外加一个存放匿名回执的文件夹（见第 4 节）。 |

---

## 2. Before Week 1: the 15-minute educator review · 第一周之前：15 分钟教师审核

Every built-in item passes automated checks (no answer printed in a grammar stem, answer key consistent, no names or keys). **No human has read them yet.** These 15 minutes are your sign-off: you read the items your class will meet, adjust anything you would say differently, and print one paper sheet per chapter if you want one.

每道内置题目都通过了自动检查（语法题干不泄露答案、答案键一致、不含姓名或密钥），**但还没有人读过它们**。这 15 分钟就是你的签字确认：读一读学生将遇到的题目，把你想换个说法的地方改掉；如果需要，再为每一章打印一份纸质练习单。

### Step 1 · Open the Pack Studio · 打开造包工坊

- **EN** — On the home desk tap the round button **Open Guardian Dashboard** (bottom right), then the **Pack Studio** tab. The source **Golden Storybook Pack** is selected, and the **Built-in storybook chapters** pills show *Chapter 1 … Chapter 6* with their item counts (Chapters 5 and 6 carry a *Bridge* track pill). The **Measurement Readiness Matrix** above the items counts, for the chapter being edited, which of the 28 offline Gold-Seal slots (Practice, 24h Echo, 7d Echo and Transfer for each of the seven objectives) have a reviewed item; switch it to **Full 6-Chapter Library** to see `28 / 28 · All 7 Gold Seals Ready Offline`. It counts reviewed items, never student results, and unticking an item updates the count live.
- **中文** — 在首页点击右下角的圆形按钮 **打开家长/教师面板**，再切换到 **造包工坊** 标签页。来源默认是 **黄金故事包**，**内置故事章节** 胶囊按钮显示 *第 1 章 … 第 6 章* 及题数（第 5、6 章带 *初中衔接* 轨道标签）。题单上方的 **测量就绪矩阵** 会统计当前所编辑的一章覆盖了 28 个离线金印槽位（七大目标各自的练习、24 小时回声、7 天回声与迁移）中的哪几个；切换到 **完整 6 章库** 可看到 `28 / 28 · 7 枚黄金印章均可离线获得`。它统计的是已审核题目，绝不是学生成绩；取消勾选一题，计数会实时更新。

### Step 2 · Read each chapter's items · 逐章读题

- **EN** — Tap a chapter pill. Each row shows the learning objective, the mechanic (**Spot & Fix**, **Evidence Highlight**, **Sentence Builder**, **Listen First**), its role (`practice`, `delayed-probe` or `transfer`), its review status (shown as a code such as `system-reviewed`), and the question stem. Untick an item to leave it out of the export and the worksheet.
- **中文** — 点击某一章的胶囊按钮。每一行显示学习目标、题型（**排雷修复**、**寻证高亮**、**语块组句**、**听音先行**）、角色（`practice` 练习、`delayed-probe` 延迟探测、`transfer` 迁移）、审核状态（以代码显示，如 `system-reviewed`）和题干。取消勾选某题，即可把它排除在导出文件和练习单之外。

### Step 2b · Draft your own items from a passage (optional, zero AI) · （可选）从短文起草自己的题目

- **EN** — Choose the source **Draft from Passage**. The **Passage-to-Pack Draft Assistant** (*Zero AI · On this device*) turns an English passage you paste — original or public-domain — into practice drafts across the four mechanics with a fixed rule engine on this device: the same passage always drafts the same items, nothing is uploaded, and no AI is used. **Try a synthetic sample passage** loads one of two samples (*The Kite Festival*, *Grandpa Lin's Garden*) if you want to see it work first. Press **Generate Local Draft (Zero AI)**; the drafts join the item list below as `practice · educator-edited` and count toward the sign-off queue, so read and approve them exactly like the built-in items.
  - **Never paste student names, emails or phone numbers.** If the passage contains an e-mail address or a phone number, the assistant refuses to draft until you remove it, and nothing is kept.
- **中文** — 选择来源 **段落草稿生成**。**段落转课时包草稿助手**（*零 AI · 本机运行*）用本机的固定规则引擎，把你粘贴的一段英文短文（原创或公有领域）变成四种题型的练习草稿：同一段短文总是生成同样的题目，不上传任何内容，也不使用 AI。想先看看效果，可以点击 **试试合成的示例短文** 载入两条样例之一（*The Kite Festival*、*Grandpa Lin's Garden*）。点击 **本地生成草稿（零 AI）**；草稿会进入下方的题目列表，标记为 `practice · educator-edited`，并计入签字确认队列——请像内置题目一样逐题阅读、通过。
  - **绝不要粘贴学生姓名、电子邮箱或电话号码。** 如果短文包含邮箱地址或电话号码，助手会拒绝起草，直到你删除它们；这些内容不会被保留。

### Step 3 · Edit only what you would say differently · 只改你想换个说法的题

- **EN** — Tap **Edit** beside an item. You can change the question stem, the hint, the explanation, and one bilingual coaching tip per *wrong* option (the tip Lumi the Tome Sprite shows only when a learner picks that option). The correct answer, the options and the mechanic are locked on purpose.
  - A red **Fix before saving** banner means the item cannot be saved yet — for example a grammar stem that prints its own answer. Nothing is saved until you fix it.
  - An amber **Notes** banner is advice only; **Save Edit** stays available.
- **中文** — 点击题目旁的 **编辑**。你可以修改题干、提示、解析，以及每个**错误**选项的一条双语辅导提示（只有当学生选了那个选项，书灵小墨才会显示这条提示）。正确答案、选项和题型是有意锁定的。
  - 红色的 **保存前请修正** 提示表示暂时不能保存——例如语法题干直接印出了答案。修正之前什么都不会保存。
  - 琥珀色的 **备注** 只是提醒；**保存编辑** 仍可点击。
- **Learner Preview (Living Tome V6.5) · 学生端预览**
  - **EN** — Under the coaching fields, tap **Learner Preview / 学生端预览**. A calm, read-only card shows the item exactly as a learner meets it: the mechanic and objective badges, the stem, the options with **no answer marked**, the hint behind its **Hint** button, the explanation, and — tap **Preview Repair Coaching / 预览错因提示** — the amber coaching card for the first wrong option that will carry one, in the interface language (with the other language beneath). It follows your typing, adds no input and saves nothing until **Save Edit**. It is honest about the rules too: a Chinese-only tip is not saved, so it is not previewed. Use it to check clarity and tone before you approve an item in Step 4.
  - **中文** — 在错项辅导字段下方点击 **Learner Preview / 学生端预览**。一张安静的只读卡片会以学生看到的样式展示这道题：题型与目标徽标、题干、**不标出答案**的选项、藏在“提示”按钮后的提示、解析，以及——点击 **Preview Repair Coaching / 预览错因提示**——第一个将会保存辅导的错误选项所对应的琥珀色辅导卡片（按界面语言显示，下方附另一种语言）。它随你的输入实时更新，不新增任何输入框，点击**保存编辑**之前不会保存任何内容。它也忠实于规则：只填中文的提示不会被保存，因此也不会被预览。请在第 4 步通过题目之前，用它检查措辞是否清楚、语气是否合适。

### Step 4 · Approve each item in the sign-off queue · 在签字确认队列中逐题通过

- **EN** — Tap **Sign-Off: 0 / 23 approved** under the item list. The **Educator Sign-Off Queue** opens one item at a time: the full stem, every option with the **Answer key** marked, the hint, the explanation, the bilingual coaching for each wrong option, and five **Automatic quality checks** (the stem does not print the answer, the hint does not give it away, every wrong option has bilingual coaching, a Gremlin is attached, and a Memory Echo or Transfer item is a valid independent measurement). Read the item, then tap **Approve This Item**; the queue moves on to the next item still waiting. **Edit This Item** opens the inline editor on that item, and a saved edit clears its approval so the new text is reviewed again. A red **Blocks approval** row (a stem or hint that prints the answer, or a broken measurement item) disables Approve until the item is fixed; an amber **Advisory** never blocks. Each row's pill reads **Needs Review** or **Approved**. Approvals are anonymous local workflow stamps: no name, email, school, or device detail is stored or exported, and the checks support — never replace — your judgment.
  - **Honesty rule:** the exported pack is stamped `educator-approved` only when **every** selected item carries your approval (the button then reads **All 23 educator-approved ✓**). With even one item unapproved the pack stays `educator-edited`. There is no "approve all" button, and nothing is stamped for you.
  - Meanings: *System reviewed* = machine-checked only; *Educator edited* = you changed it; *Educator approved* = you read it and vouch for it. Reading a chapter and approving its items takes about 10 minutes.
  - You can still choose **Review status → Educator approved** inside the inline editor for a single item; that marks the *item*, while the queue is what signs off the *pack*.
- **中文** — 点击题目列表下方的 **签字确认：0 / 23 已通过**。**教师签字确认队列** 会一次展示一题：完整题干、标有 **答案** 的全部选项、提示、解析、每个错误选项的双语辅导，以及五项 **自动质量检查**（题干没有印出答案、提示没有泄露答案、每个错误选项都有双语辅导、已挂载捣蛋鬼、记忆回声 / 迁移题是有效的独立测量）。读完题目后点击 **通过此题**，队列会跳到下一道待审核的题。**编辑此题** 会在工坊里打开该题的编辑器；保存修改会清除它的通过状态，新文本需要重新审核。红色的 **阻止通过** 行（题干或提示印出了答案，或测量题无效）会让“通过”按钮保持不可用，直到修正；琥珀色的 **提醒** 永远不会阻止通过。每一行的标签显示 **待审核** 或 **已通过**。通过标记是匿名的本地工作流印章：不会保存或导出姓名、邮箱、学校或设备信息；自动检查只是辅助，绝不替代你的判断。
  - **诚实规则：** 只有当**每一道**已选题目都获得你的通过，导出的课时包才会标记为 `educator-approved`（此时按钮显示 **全部 23 题教师已通过 ✓**）。只要还有一题未通过，课时包就保持 `educator-edited`。没有“全部通过”按钮，也不会有任何题目被自动盖章。
  - 含义：*系统已审* = 仅通过机器检查；*教师已修改* = 你改过；*教师已通过* = 你读过并为其背书。读完一章并通过它的题目大约需要 10 分钟。
  - 你仍然可以在编辑器里把单题的 **审核状态** 选为 **教师已通过**；那标记的是*这道题*，而签字确认队列决定的是*整个课时包*。

### Step 5 · Export the `.wqpack.json` · 导出 `.wqpack.json`

- **EN** — Tap **Build & download .wqpack.json**. A file such as `lost-clockwork-library-past-tense-story-clues.wqpack.json` downloads; it contains lesson content only. Share it by AirDrop, USB or your class portal, and learners tap **Import Unit Pack (.wqpack.json)** on their home desk. Repeat for Chapters 2 to 6.
  - The file's top-level `reviewerStatus` is honest: `educator-approved` only if you approved every selected item in Step 4, otherwise `educator-edited`. The share link follows the same rule, so a fully approved chapter is shared as its own bundle instead of the built-in chapter reference.
  - If you changed nothing, you can skip the files: every device already has the six chapters.
  - Edits and approvals live in the studio until you download, and switching chapters clears them — download before you move on.
- **中文** — 点击 **生成并下载 .wqpack.json**。会下载一个如 `lost-clockwork-library-past-tense-story-clues.wqpack.json` 的文件，里面只有课时内容。通过 AirDrop、U 盘或班级平台分享，学生在首页点击 **导入单元包 (.wqpack.json)**。第 2–6 章重复同样的步骤。
  - 文件顶层的 `reviewerStatus` 是诚实的：只有当你在第 4 步中通过了每一道已选题目才是 `educator-approved`，否则是 `educator-edited`。分享链接遵循同样的规则，因此全部通过的章节会作为独立包分享，而不是内置章节引用。
  - 如果你什么都没改，可以跳过文件：每台设备都已内置这六章。
  - 修改和通过状态只保留在造包工坊里，直到你下载；切换章节会清空它们——请先下载再切换。

### Step 5b · Share by QR code or link (no server) · 用二维码或链接分享（无需服务器）

- **EN** — The **Zero-Server Share Link & QR** card sits under the item list and follows your selection live. An untouched chapter — or any subset of its items — shows a **QR code** and a **Copy Share Link** button: project the code, or print it on the worksheet, and a tablet on the **same network** opens `/demo#wqpack=…` and loads exactly that pack after the same checks as a file import. The `#wqpack=` part of the link is a URL fragment: browsers keep it in the address bar and never send it to a server, and it holds lesson content only.
  - If you edited the pack, the link is a compressed copy of it and is usually too long for a camera; the card then says so and asks you to **Copy Share Link** or download the `.wqpack.json` instead. Copying needs a secure page (HTTPS or `localhost`); on a plain classroom address the card selects the link for you instead.
  - The QR code opens the web address of the page you are on. A tablet can only use it if it can reach that address, so share on the same Wi-Fi or from the printed sheet.
- **中文** — 题目列表下方的 **零服务器分享链接与二维码** 卡片会随你的选择实时更新。未修改的章节（或其中任意几题）会显示 **二维码** 和 **复制分享链接** 按钮：投影二维码，或把它印在练习单上，**同一网络** 下的平板打开 `/demo#wqpack=…` 后，经过与文件导入相同的校验，载入的正是这份课时包。链接中 `#wqpack=` 之后的部分是 URL 片段：浏览器只把它留在地址栏里，绝不会发送给任何服务器，其中只有课时内容。
  - 如果你修改过课时包，链接是它的压缩副本，通常太长、相机难以扫描；卡片会如实说明，并请你改用 **复制分享链接** 或下载 `.wqpack.json`。复制需要安全页面（HTTPS 或 `localhost`）；在普通的班级网址下，卡片会为你选中链接。
  - 二维码打开的是你当前所在页面的网址。平板只有在能访问该网址时才能使用，所以请在同一 Wi-Fi 下分享，或使用打印的练习单。

### Step 6 · Print the paper worksheet (optional) · 打印纸质练习单（可选）

- **EN** — Tap **Print Worksheet**. The **Printable Classroom Worksheet** shows the student sheet with blank **Name** and **Date** lines, every enabled item, and **no answers**. The **Teacher Answer Key is off by default**; tick **Show Teacher Answer Key** only on your copy (it prints on its own page), or use **Print Worksheet** inside the dialog and press **Esc** to close. While the share link is short enough to print clearly, the sheet header carries a small **QR stamp** ("Scan to play this chapter") that opens the same pack; it holds no learner data.
- **中文** — 点击 **打印练习单**。**可打印课堂练习单** 显示学生页：**姓名**、**日期** 留空，包含所有勾选的题目，**不含答案**。**教师答案页默认关闭**；只在你的那一份上勾选 **显示教师答案页**（它单独成页）。在对话框内点击 **打印练习单** 即可打印，按 **Esc** 关闭。当分享链接短到可以清晰打印时，练习单页眉会带一个小小的 **二维码**（“扫码玩这一章”），用它可打开同一课时包；二维码不含任何学生数据。

---

## 3. The two-week rhythm (3 × 10 minutes a week) · 两周课堂节奏（每周 3 次，每次 10 分钟）

**Set-up for every session · 每次课的固定设置**

- **EN** — Learners tap **Kid Focus Mode** on the home desk. It folds away the material composer and every AI control and leaves a calm desk: the expedition, the storybook packs, the Storybook Shelf and the Story Codex. (Nothing is deleted; **Show All Studio Tools** brings it back.)
- **中文** — 学生在首页点击 **儿童专注模式**。它会收起材料输入器和所有 AI 控件，只留下安静的桌面：证据远征、故事包、故事书架和故事图鉴。（什么都没有删除；点 **展开全部工具** 即可恢复。）
- **EN** — **Shared tablet:** the pill beside the **Offline Ready** badge on the home desk names the seat this device is showing (**Default Desk** by default). Tap it and pick the learner's anonymous seat — **Owl, Fox, Otter, Robin or Turtle Seat** — in the **Who is at this desk?** picker; each seat keeps its own Memory Echoes, review cards, seals and Casebook, so learners never see each other's records. Seats are animal names only: there is no field for a real name. When a learner hands the tablet on for good, open the picker and use **Clear This Seat** (it asks you to confirm, and touches nothing else: not other seats, not the AI key, language or theme). **Turtle Seat doubles as the Evaluator Sandbox seat:** if a learner has been practising on **Turtle Seat**, loading a sandbox persona first says *Turtle Seat already has N local practice record(s)* and waits for **Overwrite Turtle Seat & Load Persona**; nothing is wiped before you confirm, and the Default Desk and Seats B–E are never touched. Prefer Seats B–E (Owl, Fox, Otter, Robin) for learners and keep Turtle Seat for demos — or clear it at hand-off like any other seat.
- **中文** — **共用平板：** 首页 **离线就绪** 徽标旁的小胶囊显示这台设备当前是哪个席位（默认是 **默认书桌**）。点击它，在“**现在是谁在使用这台设备？**”选择器里选出这位学习者的匿名席位——**猫头鹰、狐狸、水獭、知更鸟或海龟席位**；每个席位都有各自的记忆回声、复习卡、印章与错题档案，学生之间互相看不到记录。席位只有动物名称：没有任何可以填写真实姓名的输入框。当某位学习者彻底交接平板时，打开选择器并点击 **清空此席位**（它会要求你确认，且只清除该席位：不影响其它席位，也不影响 AI 密钥、语言或主题）。**海龟席位同时也是评测沙箱席位：**如果有学生在**海龟席位**上练习过，加载演示角色时会先提示“海龟席位当前已有 N 条本地练习记录”，并等待你点击**确认覆盖海龟席位并加载**；确认之前不会清除任何记录，默认书桌与 B–E 席位完全不受影响。建议学生使用 B–E 席位（猫头鹰、狐狸、水獭、知更鸟），把海龟席位留给演示——或在交接时像其它席位一样清空它。
- **EN** — **Optional comfort settings** (⚙ on the home desk): **Reading Comfort** widens letter, word and line spacing on the reading surfaces; it changes appearance only, never evidence, rewards or mastery. **Dark Theme** is available too; the Guardian Dashboard always stays a light surface. Learners who prefer a keyboard can use the shortcuts: the number keys `1`–`9` choose an option, a tile or a sentence, `Backspace` removes the last tile and `Enter` checks it in Sentence Builder, and `R` replays / `S` plays slower on a Listen First page. They never fire inside a text box.
- **中文** — **可选的舒适设置**（首页的 ⚙）：**舒适阅读模式** 会放宽阅读面的字距、词距与行距；它只改变显示，不影响证据、奖励或掌握度。也可以使用**深色主题**；家长/教师面板始终保持为浅色界面。喜欢用键盘的学生可以使用快捷键：数字键 `1`–`9` 选择选项、语块或句子，语块组句里 `Backspace` 撤回上一个语块、`Enter` 提交，听音先行页里 `R` 重播、`S` 慢速播放。这些快捷键在文本框内不会生效。

**What one session looks like · 一次课是什么样子**

- **EN** — One chapter run is a ten-page reading quest. A wrong answer never costs anything: it opens a repair round of the same sentence with its clue showing, and may schedule a quiet *Rule Check* on a new sentence two pages later. There are no timers, no leaderboards and no streak resets. The Mission Report ends with the chapter's five illustrated story pages — one page restored for every correct answer.
- **中文** — 玩一章就是一次十页的阅读任务。答错不会有任何损失：它会开启同一句子的修复轮（显示线索），并可能在两页之后安排一次安静的新句子“规则复查”。没有计时器，没有排行榜，也不会清零连续记录。任务报告的最后是本章 5 页插图故事——每答对一题修复一页。
- **EN** — When a 24-hour or 7-day Memory Echo falls due, a **Memory Echo Ready** card appears on the home desk: it names the stages and the skills, says that no AI request is made, and one tap on **Start Memory Echo** opens a short zero-hint check that restores story pages like any session. The **Daily Challenge** button opens the **Daily Warm-Up & Memory Quest**: six untimed questions that begin with any due Memory Echo, where the learner's own **Next Question** tap is the only way forward and a hint, when offered, honestly records the answer as *supported*.
- **中文** — 当 24 小时或 7 天的记忆回声到期时，首页会出现一张 **记忆回声已就绪** 卡片：它写明检测阶段与技能，并说明不会发出任何 AI 请求；点击 **开始记忆回声** 即可进入一次简短的无提示检测，并像其它练习一样修复故事页。首页的 **每日挑战** 按钮打开的是 **每日热身与记忆任务**：六道不限时的题目，从到期的记忆回声开始，只能由学生自己点击 **下一题** 继续；若学生选择看提示，这次作答会如实记为“支架作答”。

| Session · 课次 | What to play · 玩什么 | Language focus · 语言重点 | Teacher looks at · 教师看什么 |
| --- | --- | --- | --- |
| **Week 1 · S1** | Chapter 1 *Lost Clockwork Library* — home desk **Play the Golden Storybook Pack** · 第 1 章《失落的发条图书馆》——首页 **玩黄金故事包** | Past tense: regular `-ed` and irregular *go → went*, *see → saw*; story clues. Clock-Thief and Fog-Clue Gremlins. · 过去时：规则 `-ed` 与不规则 *go → went*、*see → saw*；故事线索。时光偷词怪、迷雾线索怪。 | Can they find the time word? Do they read *goed* as a trap? · 他们能找到时间词吗？会把 *goed* 当成陷阱吗？ |
| **Week 1 · S2** | Chapter 2 *Moonlit Botanical Observatory* — **Storybook Shelf → Play this chapter** · 第 2 章《月光植物天文台》——**故事书架 → 玩这一章** | Present simple `-s`; *in / on / at / under*; reading for detail; vocabulary in context. Echo-Skip, Signpost, Fog-Clue and Word-Swap Gremlins. · 一般现在时 `-s`；*in / on / at / under*；阅读细节；语境词义。漏音小淘气、迷路路标怪、迷雾线索怪、换词恶作剧怪。 | Who drops the `-s`? Who mixes *at* and *in*? · 谁漏掉了 `-s`？谁混淆 *at* 和 *in*？ |
| **Week 1 · S3** | **Memory Echo Ready → Start Memory Echo** when the card is on the desk, else **Today's Learning Path → Start Evidence Expedition** · 桌面出现 **记忆回声已就绪** 卡片时点 **开始记忆回声**，否则走 **今日学习路径 → 开始证据远征** | The card and the path list a 24-hour *Retention check* (Memory Echo) whenever one is due for anything answered independently yesterday, plus one or two practice steps. · 只要昨天有独立答对的内容，卡片和“今日学习路径”就会列出 24 小时 *延迟回忆*（记忆回声），另加一到两步练习。 | End with **Open Story Codex**: seals and lanterns are the motivation signal, not the learning signal. · 结束时打开 **故事图鉴**：印章和灯笼是动机信号，不是学习信号。 |
| **Week 2 · S4** | Chapter 3 *Harbor of Whispering Maps* — **Storybook Shelf → Play this chapter** · 第 3 章《低语海港地图集》——**故事书架 → 玩这一章** | Pronoun reference (*he / she / they / it*); reading inference; irregular past *found / took / gave*. Mirror-Trick, Fog-Clue and Clock-Thief Gremlins. · 代词指代（*he / she / they / it*）；阅读推断；不规则过去式 *found / took / gave*。影子指代怪、迷雾线索怪、时光偷词怪。 | Do they tap the proof sentence before guessing? · 他们会先点出证据句再作答吗？ |
| **Week 2 · S5** | **Start Evidence Expedition** · **开始证据远征** | Spaced delayed probes (24-hour and 7-day *Retention check*) and, once a skill has enough independent evidence, a **New Story Quest** (the same skill in a fresh context). · 间隔延迟探测（24 小时与 7 天 *延迟回忆*），以及在某个技能积累了足够的独立证据后出现的 **新故事挑战**（同一技能、全新语境）。 | Tell learners: answer first, no clues — that is what makes it a check. · 告诉学生：先独立作答、不用线索——这样才算一次“检测”。 |
| **Week 2 · S6** | Learner's choice: a chapter, **Practice beating this Gremlin** in the Story Codex, or the **Gremlin Casebook**'s **Counter-Attack Practice** · 学生自选：再玩一章、在故事图鉴里 **练一练：打败这只捣蛋鬼**，或在 **捣蛋鬼档案** 里点 **反击练习** | Re-reading the restored chapters closes the story loop. The Casebook (the floating notebook button) files each mistake under the Gremlin that caused it, with a bilingual strategy tip and, when the item is reviewed, the Trap cue for the very option the learner picked; **Counter-Attack Practice** is a short zero-AI session of that Gremlin's reviewed items. · 重读已修复的章节，为故事画上句号。档案（悬浮的笔记本按钮）把每道错题归到对应的捣蛋鬼名下，附中英双语策略提示；若题目已审核，还会给出学生所选那个选项的“陷阱提示”；**反击练习** 是一次只用已审核题目的简短零 AI 练习。 | Wrap-up: Adult Three Questions per device (5 minutes), receipts, and a class read-aloud of the chapters played (the four Foundations chapters, plus a Bridge chapter if the class tried one). · 收尾：逐台设备看“成人三问”（5 分钟）、导出回执、全班朗读玩过的章节故事（基础进阶四章；若班级尝试过衔接章，也一并朗读）。 |

**For lower-secondary or confident readers · 初中衔接或阅读能力较强的学生**

- **EN** — Chapters 5 and 6 form the **Bridge Track**: the same four mechanics and Gremlins, but three-sentence reading passages, pronouns across clauses and to a thing, and four more shape-shifting verbs (*fly → flew*, *know → knew*, *keep → kept*, *tell → told*; *send → sent*, *bring → brought*). On the Storybook Shelf, tap the **Bridge** filter to see only Chapters 5 and 6. The offline Gold-Seal matrix stays `28 / 28` with Chapters 1–4 alone, so a Bridge chapter is a second family per slot rather than a requirement.
- **中文** — 第 5、6 章组成**初中衔接轨道**：同样的四种题型与捣蛋鬼，但阅读段落为三句，代词跨从句或指物，并加入四个变形动词（*fly → flew*、*know → knew*、*keep → kept*、*tell → told*；*send → sent*、*bring → brought*）。在故事书架上点击 **初中衔接** 筛选，就只显示第 5、6 章。仅第 1–4 章就能让离线金印矩阵保持 `28 / 28`，所以衔接章是每个槽位的第二个题族，而不是必需项。

**Class rules that keep the evidence honest · 让证据保持诚实的课堂规则**

- **EN** — The **Strategy Pouch** offers up to three tools before answering (*Time Lens*: circle the time words; *Subject Link*: who controls the verb; *Eliminate One Trap*: cross out one wrong option; *Echo Read*: hear every option in the sentence). Teach: *try solo first; open a tool only when stuck.* A tool is a guided clue: the answer is recorded as *supported*, never as independent, and that is fine — it is practice, not a test.
- **中文** — 答题前会出现 **策略工具包**，最多三个工具（*时间放大镜*：圈出时间词；*主语连线器*：找到支配动词的主语；*排雷透镜*：划掉一个错误选项；*语感朗读器*：把每个选项读进句子）。教学生：*先独立尝试，卡住了再打开工具。* 工具是有引导的线索：这次作答记为“支架作答”，不会记为独立——这没有问题，它是练习，不是考试。
- **EN** — A replay meets the same ten practice pages again (possibly in a different order, plus repair pages). It is good for confidence and for the story, but the Story Codex counts each item once, so replays do not raise seals. Prefer the expedition for extra sessions.
- **中文** — 重玩一章会遇到同样的十页练习（顺序可能不同，另加修复页）。这对信心和故事都有好处，但故事图鉴每道题只计一次，重玩不会提升印章。想加课时，请优先选择证据远征。

### The Living Tome learner desk (V6) · 活典籍学习桌面

What a learner sees first, and what it does and does not do to the evidence. · 学生首先看到的界面，以及它对证据做了什么、没做什么。

- **EN** — **One calm next step.** At the top of the desk, the **Continue** card (*Continue your storybook*) shows Lumi's one-line greeting beside the chapter's illustrated cover and exactly one primary button: **Open Chapter 1 …** on a fresh desk, **Continue Chapter N …** for a chapter in progress, or **Lift Mist (N Pages)** (badge *Returning Mist*) when a 24-hour or 7-day Memory Echo is due. There is no streak, no countdown and no guilt: with nothing due it opens the next chapter on the six-chapter ladder, and once every chapter has been explored it gently suggests a revisit of the one with the most mist left. A small line reports the whole book without shame (*12/30 pages lit*, *1 personal page*).
- **Story-first pages.** Inside a chapter, a page's illustration stays veiled in mist until the page is solved. The moment it is solved the illustration warms up **and the page's English story paragraph appears** with the chapter's practised words underlined: **Listen to page** reads it aloud (honours the Narration setting, zero penalty) and **Peek Chinese** gives an optional Chinese peek that resets on every page. Nothing of the paragraph is shown before answering, so the story is a reward, never a leak.
- **Tap-to-inspect Story Word Notes.** Every underlined word on all 30 pages is a tappable word note (100 human-reviewed notes covering all 135 underlined words): one tap opens a warm one-line English meaning, a reusable grammar hook, **Hear word** and **Peek at the Chinese**. The notes are static, reviewed copy in one file (`src/lib/data/storyWordGlossary.ts`); nothing is scored, stored or sent.
- **Read My Tome.** On the shelf and on the Continue card, **Read My Tome / 翻阅书页** opens any chapter a learner has already lit — for *reading only*: the lit pages with Read-Along and the Chinese peek, and the learner's own Page 6 underneath. Reading there writes nothing to evidence, FSRS, mastery, rewards or receipts. The shelf shows every chapter without shame (*3/5 lit*), a **Page 6** feather badge once a learner has written one, and unopened covers resting in gentle twilight.
- **Page 6 — private, ungraded co-authorship.** Below a chapter's five pages, **Page 6 · Write Your Own Ending** invites 1–2 English sentences (up to 280 characters) woven from the chapter's **Word Sparks**. The page is stored only in this browser under this anonymous seat, is never scored, never appears in receipts, reports or the Family Learning Note, is never sent to any AI provider, and is wiped by **Clear This Seat**. An e-mail address or phone number is refused with a gentle note (*Please keep e-mail addresses and phone numbers out of your story page*). **Listen to my page** reads the learner's own sentences aloud when Narration is on.
- **Privacy boundary — say this to guardians:** Page 6 is the only place a learner types free text, and it stays on the device. Never ask a learner to read their Page 6 aloud as a test, never photograph it into a class chat, and never paste it into an issue, e-mail or AI tool. Treat it like a diary page the child may choose to share.
- **Adaptive order, honest evidence.** A first visit plays a chapter in the author's page order; a returning visit opens with an approachable warm-up and interleaves skills (the V6 session planner), so two learners — or the same learner twice — may meet the pages in a different order. The evidence rules do not change: every answer is still independent, clue-warm-up, delayed or transfer exactly as Section 4 describes, and only practice pages are reordered (Memory Echo and transfer items are never touched).
- **中文** — **一个安静的下一步。** 桌面顶部的**继续**卡片（*继续你的典籍故事*）在小墨的一句问候旁展示本章的插图封面，以及唯一的主按钮：全新书桌显示 **翻开第 1 章……**，进行中的章节显示**继续第 N 章……**，24 小时 / 7 天记忆回声到期时显示 **驱散薄雾（N 页）**（标签 *书页微光回响*）。没有连续记录、没有倒计时、也没有负罪感：没有到期内容时，它会打开六章阶梯上的下一章；六章都探索过之后，它会温和地建议重温雾气最多的那一章。一行小字不带评判地报告整本书的进度（*全书已点亮 12/30 页*、*已写 1 页续写*）。
- **故事优先的书页。** 在章节里，一页的插图在被解开之前一直蒙着薄雾。解开的一瞬间，插图亮起来，**这一页的英文故事段落随之出现**，本章练习过的词带着下划线：**听这一页故事**会朗读它（遵循语音朗读设置，零惩罚），**查看中文译文**提供可选的中文对照，每翻一页自动收起。作答之前不会显示段落中的任何内容——故事是奖励，绝不是泄题。
- **点击查看的故事单词讲解。** 全部 30 页上每个带下划线的词都可以点击查看讲解（100 条人工审核的词条，覆盖全部 135 个下划线词）：点一下会展开一句温暖的英文释义、一个可复用的语法小贴士、**听发音**和**看一眼中文**。这些讲解是一个文件里的静态审核文案（`src/lib/data/storyWordGlossary.ts`）；不计分、不存储、不发送。
- **翻阅书页。** 在书架和继续卡片上，**Read My Tome / 翻阅书页**可以打开学生已经点亮过的任何章节——只用于*阅读*：已点亮的书页（含逐句跟读与中文对照），以及下方学生自己的第 6 页。在这里阅读不会写入证据、FSRS、掌握度、奖励或回执。书架不带评判地展示每一章（*3/5 页已亮*），写过续写的章节带 **第 6 页** 羽毛徽标，未打开的封面安静地停在暮色里。
- **第 6 页——私密、不计分的共同创作。** 在一章的五页之下，**第 6 页 · 写下我的续写**邀请学生用本章的**灵感词块**写 1–2 句英文（最多 280 个字符）。这一页只保存在本机浏览器的当前匿名席位下，从不计分，从不出现在回执、报告或《家庭学习单》里，从不发送给任何 AI 服务商，并会在**清空此席位**时一并清除。邮箱地址或电话号码会被温和地拒绝（*请不要在故事里写邮箱或电话号码哦，只写故事本身就好。*）。开启语音朗读时，**听我写的这一页**会朗读学生自己写的句子。
- **隐私边界——请这样告诉监护人：** 第 6 页是学生唯一可以自由输入文字的地方，它只留在设备上。不要让学生把第 6 页当作测验朗读，不要把它拍进班级群，也绝不要粘贴到 Issue、邮件或 AI 工具里。请把它当作孩子可以选择分享的日记页。
- **自适应顺序，诚实的证据。** 首次游玩按作者的页序进行；再次游玩时会以一道容易热身的题开场并交错练习不同技能（V6 会话规划器），所以两位学生——或同一位学生的两次游玩——遇到的页序可能不同。证据规则不变：每次作答仍然按第 4 节的方式记为独立、线索热身、延迟或迁移，而且只有练习页会被重新排序（记忆回声与迁移题绝不触碰）。

**Session log (paper, seat numbers only) · 课堂记录表（纸质，只写座位号）**

| Date 日期 | Session 课次 | Chapter / Expedition 章节 / 远征 | Pages completed 完成页数 | What most learners struggled with 多数学生的困难 | Follow-up 下次跟进 |
| --- | --- | --- | --- | --- | --- |
| | | | | | |
| | | | | | |

---

## 4. Reading the evidence honestly · 诚实解读证据

### Two kinds of signals — keep them apart · 两类信号，分开来看

| | Motivation signals · 动机信号 | Learning signals · 学习信号 |
| --- | --- | --- |
| **Where · 在哪里看** | Story Codex seals (Bronze / Silver / Gold), the 7-day lanterns, restored chapter pages · 故事图鉴印章（铜 / 银 / 金）、7 天灯笼、已修复的故事页 | Adult Three Questions on the Guardian Dashboard, and the Class Heatmap · 家长/教师面板里的“成人三问”，以及班级热力图 |
| **What it can tell you · 能说明什么** | Whether the story loop is inviting and whether learners come back voluntarily · 故事循环是否有吸引力，学生是否愿意主动回来 | Where retrieval was independent, where clues helped, whether strategy tools faded into solo answers, whether knowledge held after 24 hours and 7 days and in a fresh context · 哪里是独立提取，哪里用到了线索，策略工具是否逐渐淡出为独立作答，24 小时 / 7 天后以及新语境中是否仍然记得 |
| **What it cannot tell you · 不能说明什么** | Whether anyone remembered or transferred anything · 是否有人记住或迁移了任何东西 | Grades, rankings or ability · 分数、排名或能力 |

### The four words the dashboard uses · 面板里的四个词

- **Clue Warm-Up** (*supported*) — correct after a hint, a Strategy Pouch tool or a repair round. Real learning, but not proof of independent recall. · **线索热身**：在提示、策略工具或修复轮之后答对。这是真实的学习，但不是独立回忆的证据。
- **Solo Challenge** (*independent*) — correct on a first attempt with no hint and no tool. · **独立通关**：首次作答即答对，没有提示，也没有工具。
- **Memory Echo** (*delayed*) — a reviewed no-hint check 24 hours or 7 days after an independent success. · **记忆回声**：独立答对之后 24 小时或 7 天的一次无提示检测。
- **New Story Quest** (*transfer*) — the same skill in a fresh context. · **新故事挑战**：同一技能放在全新的语境中。

An objective counts as *retained* only after several kinds of evidence (independent answers plus both delayed checks plus transfer checks), so a two-week pilot will produce few of them. That is by design: report the counts you have, not "mastery". · 一个目标只有在积累了多种证据（独立作答 + 两次延迟检测 + 迁移检测）之后才算“已保持”，所以两周试点不会产生很多。这是有意为之：报告你手上的计数，而不是“掌握”。

### The Adult Three Questions · 成人三问

- **EN** — **Open Guardian Dashboard → Overview** answers three questions with counts only: (1) what the learner did independently, (2) where clues or repair helped, and (3) the one useful next 10-minute step. In question 2, the **Strategy Independence** line — *"After practising with a strategy tool, N item(s) were later solved without it …"* — appears only when a tool was opened on a skill on an earlier answer and a later answer on that same skill was fully unassisted. Inside one session a tool makes the next item of that skill show its clue, so this line normally appears from the *next* session on; that is expected. The line about delayed rule re-checks shows a percentage only after three re-checks.
- **中文** — **打开家长/教师面板 → 总览** 用计数回答三个问题：(1) 学习者独立完成了什么，(2) 哪里用到了线索或修复，(3) 下一步最有用的 10 分钟是什么。在第 2 问里，**策略独立性** 一行——*“用策略工具练习之后，有 N 道题后来不用工具独立解出……”*——只有当某个技能先用过工具、之后又在完全无辅助的情况下答对时才会出现。在同一次课内，用过工具后，该技能的下一题会显示线索，所以这一行通常从**下一次**课开始才出现，这属于正常现象。延迟规则复查的百分比要满三次才显示。

### The four-week Learning Rhythm and the Family Learning Note · 四周学习节奏与《家庭学习单》

- **EN** — **Open Guardian Dashboard → Overview** also shows a **4-Week Learning Rhythm** card, built only from the answers recorded on this device: one row per week with the number of attempts, the **independent share** (answers given with no clue or tool), how the 24-hour and 7-day Memory Echoes held, and how many repairs were needed, followed by a small Gremlin timeline (slips per Gremlin, first half of the window → second half). A week with fewer than 3 attempts shows *hidden (fewer than 3 attempts)* instead of a percentage, and the trend badge (for example *Independence Rising*) appears only when at least two weeks have enough evidence. **Preview & Print Family Learning Note** opens a one-page summary of the same counts to hand to a guardian: it is week-level counts only, carries the anonymous **seat** label and never a name, and prints with the line *Support summary from local practice on this device — not a test score or formal assessment* and an explicit **Never includes** list (names or contact details, question text or study material, letter marks or rankings). Nothing is uploaded; the note is for the family, not for a file.
- **中文** — **打开家长/教师面板 → 总览** 还有一张 **四周学习节奏** 卡片，它只用本机记录的作答生成：每周一行，列出作答数、**独立占比**（不用线索或工具作答的比例）、24 小时与 7 天记忆回声的保持情况以及修复次数，下方是小小的捣蛋鬼时间线（每只捣蛋鬼的失误数，前半段 → 后半段）。某周作答少于 3 次时显示 *已隐藏（作答少于 3 次）* 而不是百分比；只有至少两周有足够证据时才显示趋势标签（例如 *独立性上升*）。点击 **预览并打印家庭学习单** 会打开同一组计数的单页摘要，可交给监护人：它只有周级计数，只带匿名的**席位**标签、绝不带姓名，并印有一行 *本机练习的支持性摘要——不是考试分数或正式评估* 以及明确的 **绝不包含** 清单（姓名或联系方式、题目文本或学习材料、等级或排名）。什么都不会上传；这张便签是给家庭的，不是给档案的。

### The 2-Minute Home & Classroom Coaching Ideas · 2 分钟家庭与课堂引导建议

- **EN** — **Open Guardian Dashboard → Overview** also shows a calm, collapsed card, **2-Minute Home & Classroom Coaching Ideas**; tap **Show the 2-minute ideas**. It offers one or two fixed, human-written scripts — chosen by transparent counts from what came up in this device's recent practice (tagged **Chosen from practice**, with a count-only reason such as *2 slips in the last 4 weeks (1 this week)*, or **Calm starter** when there is too little practice to choose) — each with the Misconception Gremlin that owns the skill, **You need** (paper, pencil or conversation — never a screen), a 2-minute activity with its steps, **Instead of correcting, ask** (one gentle Socratic question) and **You might notice** (the misconception clue, phrased as a clue, never a label on the child). The same top pick is printed as the one-line coaching takeaway on the **Family Learning Note**, so the dashboard and the paper never disagree. Everything is built-in local copy: no AI, nothing generated, no name, and nothing about the learner leaves the device. One clue is not a conclusion.
- **中文** — **打开家长/教师面板 → 总览** 还有一张默认收起的安静卡片**2 分钟家庭与课堂引导建议**，点击**展开 2 分钟建议**。它提供一到两条固定的、人工撰写的引导脚本——由本机近期练习中的透明计数挑选（标签为**根据近期练习挑选**，并附只含计数的理由，如*最近 4 周有 2 次失误（本周 1 次）*；练习太少无法挑选时则标为**平静入门**）——每条都配有负责该技能的捣蛋鬼、**你需要**（纸、笔或对话——绝不需要屏幕）、带步骤的 2 分钟小活动、**与其纠正，不如问问**（一个温和的苏格拉底式问题）和**你可能会注意到**（以线索形式描述的误区迹象，绝不给孩子贴标签）。同一个首选会作为一行 2 分钟引导要点印在**家庭学习单**上，面板与纸张永远不会说法不一。全部是内置的本地文案：没有 AI、没有生成内容、没有姓名，关于学习者的任何信息都不会离开设备。一条线索不是一个结论。

### Collecting anonymous receipts · 收集匿名回执

1. **EN** — **At the end of every session**, on each learner device: **Open Guardian Dashboard → Class Heatmap**, tick the confirmation, tap **Export receipt (.json)**. The file is `classroom-receipt-YYYY-MM-DD.json`. A receipt counts only the answers given **on that same day**, so do not wait until Friday.
   **中文** — **每次课结束时**，在每台学生设备上：**打开家长/教师面板 → 班级热力图**，勾选确认，点击 **导出回执 (.json)**。文件名为 `classroom-receipt-YYYY-MM-DD.json`。回执只统计**当天**的作答，所以不要等到周五再导出。
2. **EN** — Move the files to the teacher device (USB, AirDrop, class portal). They are anonymous by design: you need the *set*, not a name for each file. If you must label a device, use a seat number, never a name.
   **中文** — 把文件传到教师设备（U 盘、AirDrop、班级平台）。回执本身就是匿名的：你需要的是**整套**文件，而不是每份文件对应的名字。如果必须给设备做标记，用座位号，绝不用姓名。
3. **EN** — On the teacher device: **Class Heatmap →** drop the files or **choose files**. Every file is re-validated; an invalid one is skipped with a reason. Read the table (**Clue Warm-Up · Solo Challenge · Memory Echo · New Story Quest · Accuracy**), the **Top Gremlins**, and the **Next 5-minute lesson focus**; **Print teaching brief** if you want it on paper.
   **中文** — 在教师设备上：**班级热力图 →** 拖入文件或 **选择文件**。每份文件都会重新校验；无效的文件会被跳过并说明原因。阅读表格（**线索热身 · 独立通关 · 记忆回声 · 新故事挑战 · 正确率**）、**最常见的捣蛋鬼** 和 **下一步 5 分钟教学聚焦**；需要纸质版可点击 **打印教学简报**。

**Exactly eight fields leave the device · 离开设备的恰好只有 8 个字段**

- **EN** — `format`, `version`, `dateBucket`, `packId`, `totalAttempts`, `hintUsedCount`, `objectives` (counts per objective and evidence strength), `causeTagCounts`. Never names, question text, study material, answers, mistakes or keys. Any extra key makes the whole file invalid, and a sentinel test proves it.
- **中文** — `format`、`version`、`dateBucket`、`packId`、`totalAttempts`、`hintUsedCount`、`objectives`（按目标和证据强度计数）、`causeTagCounts`。绝不含姓名、题目文本、学习材料、答案、错题或密钥。多出任何一个字段，整份文件都会被判无效；哨兵测试对此做了验证。

**Why percentages stay hidden below 3 attempts · 为什么少于 3 次作答时不显示百分比**

- **EN** — One answer would read as 100% or 0%, which is noise, and in a small class a tiny cell could single out a child. The app shows *— Not enough evidence (fewer than 3 attempts)* and hides the hint rate the same way. Do not work around it; collect another session instead.
- **中文** — 只答一次就会显示 100% 或 0%，这只是噪音；而且在小班里，一个很小的单元格可能让某个孩子被认出来。应用会显示 *——证据不足（作答少于 3 次）*，提示使用率也同样隐藏。不要想办法绕开它，多上一次课即可。

**The research cohort export (for an ethics-approved pilot) · 面向伦理审批试点的研究队列导出**

- **EN** — Once the Class Heatmap on the teacher device holds **at least 3 anonymous receipts**, the **Research & Pilot Cohort Export (CSV / JSONL)** section unlocks **Download cohort CSV** and **Download cohort JSONL**: one table, one row per chapter and objective, with only aggregate counts (attempts, correct, clue-warm-up, solo, delayed, transfer, how many receipts back the row) and a day-bucket range — 17 fixed columns and nothing else. Two small-N rules hold: nothing is written below 3 receipts, and any row backed by fewer than 3 receipts is withheld and counted rather than written. The file says `notHighStakesAssessment` in every row. Use it only under your ethics approval; it still contains no names, device ids, question text or raw timestamps.
- **中文** — 当教师设备上的班级热力图积累了**至少 3 份匿名回执**后，**研究与试点队列导出（CSV / JSONL）** 区域会解锁 **下载队列 CSV** 与 **下载队列 JSONL** 按钮：一张表，每行对应一个章节与一个目标，只有汇总计数（作答、正确、线索热身、独立、延迟、迁移，以及支撑该行的回执数）与日期区间——固定 17 列，别无其它。两条小样本规则始终生效：回执少于 3 份时什么都不导出；某一行的回执少于 3 份时，该行会被扣下并只计数、不写出。每一行都写有 `notHighStakesAssessment`。请只在你的伦理审批范围内使用它；它同样不含姓名、设备标识、题目文本或原始时间戳。

---

## 5. iPad / Safari audio and accessibility · iPad / Safari 音频与无障碍

**How Listen First works · “听音先行”是怎么工作的**

- **EN** — On a **Listen First** page the learner taps **Listen** (or **Play slower**) and answers before the sentence is shown. Tapping **Show Text Clue** is the learner's own choice and counts as a clue (*supported*).
- **中文** — 在 **听音先行** 页面，学生点击 **播放**（或 **慢速播放**），在句子显示之前作答。点击 **显示文字线索** 是学生自己的选择，会计为线索（“支架作答”）。

**Zero-penalty fallback · 零惩罚回退**

- **EN** — If the device has no speech engine, or playback fails or never starts, the text appears by itself with the note *"Audio is not available on this device, so the text is shown instead. This does not count as a clue."* The answer is then recorded exactly as if the learner had listened: **independent** if correct with no other help. A silent iPad never lowers a learner's evidence. The engine is re-checked on every tap, and a playback that stays silent for 2.5 seconds is treated as a failure.
- **中文** — 如果设备没有语音引擎，或者播放失败、迟迟没有开始，文字会自动显示，并附提示 *“此设备暂不支持朗读，已直接显示文字。这不会计为使用线索。”* 这道题的记录与学生真正听过时完全一样：只要答对且没有其它帮助，就是**独立**。哑掉的 iPad 绝不会降低学生的证据等级。每次点击都会重新检测引擎；播放后 2.5 秒仍无声也会按失败处理。

**Read-Along on the restored story pages · 已修复故事页上的逐句跟读**

- **EN** — On a restored chapter, **Read Page Along** reads the page one sentence at a time with the current sentence highlighted; **1× Normal / 0.75× Slow Story** only changes the reading speed, and **Read Aloud ✓** is the learner's own per-page tick. None of this is scored, stored as evidence, or sent anywhere. On a device with no speech engine the button is disabled with the note *"Audio is not available on this device … Nothing is lost."* and the page stays fully readable.
- **中文** — 在已修复的章节里，**逐句跟读本页** 会一句一句朗读页面并高亮当前句；**1× 正常语速 / 0.75× 慢速故事** 只改变朗读速度，**我大声读过了** 是学生自己逐页打的勾。这些都不计分、不作为证据保存，也不会发送到任何地方。在没有语音引擎的设备上，按钮会置灰并提示 *“此设备暂不支持朗读，你可以自己朗读这一页，不会有任何损失。”*，页面仍可完整阅读。

**Before the pilot · 试点之前**

- **EN** — Test one device per model: open a chapter, reach a Listen First page, tap **Listen**. If you hear nothing, check the volume and the silent switch, then tap again. If it still stays silent, the fallback above takes over — no setting is required.
- **中文** — 每种型号测试一台：打开一章，进入听音先行页面，点击 **播放**。如果没有声音，检查音量和静音开关，再点一次。如果仍然无声，上面的回退机制会自动接管——不需要任何设置。

**Zero-cloud note · 零云端说明**

- **EN** — The app itself never contacts a cloud, but read-aloud is the one thing it does not control: iPads and iPhones use the speech voices installed on the device (download the English voice your class needs under *Settings → Accessibility → Spoken Content → Voices*), while some desktop browsers offer online voices for certain languages. The app always prefers an installed offline voice when one exists, but if a browser has only an online voice, that voice's provider may receive the sentence being read — authored pack text, never a learner record. For a strictly offline pilot, open each screen you will use once (the dashboard, a chapter), then switch the devices to airplane mode: every step in this handbook still works, and any voice the device cannot provide falls back to text with no penalty.
- **中文** — 应用本身绝不连接云端，但朗读是它唯一无法控制的一环：iPad 和 iPhone 使用设备上已安装的语音（请在 *设置 → 辅助功能 → 朗读内容 → 声音* 中下载你班级需要的英语语音），而某些桌面浏览器会为个别语言提供在线语音。只要存在已安装的离线语音，应用总是优先使用它；但如果浏览器只有在线语音，该语音的服务商可能会收到被朗读的句子——那是编写好的课时文本，绝不是学习记录。若要严格离线：先把要用的每个界面（面板、某一章）各打开一次，再把设备调成飞行模式：本手册的每一步仍然可用，设备无法提供的语音会自动回退为文字，且不计为线索。

- **EN** — The **Narration (TTS)** switch in Settings controls only the question narrator and the story read-aloud; the Listen First player is always available.
- **中文** — 设置里的 **语音朗读** 开关只控制题目朗读和故事朗读；“听音先行”的播放器始终可用。

**Voice answers are not part of this pilot · 语音回答不属于本试点**

- **EN** — **Or answer with voice** sits under choice questions. It is optional and uses the browser's speech recognition, which in some browsers sends microphone audio to the browser vendor's server. Ask learners to answer by tapping or typing instead; nothing in this pilot needs a microphone.
- **中文** — 选择题下方有 **或者用语音回答**。它是可选功能，使用浏览器的语音识别，在某些浏览器中会把麦克风音频发送到浏览器厂商的服务器。请让学生用点按或打字作答；本试点完全不需要麦克风。

**Accessibility quick facts · 无障碍要点**

- **EN** — Learning controls (buttons, tiles, tabs) are at least 44 px tall; every screen on the path in this handbook is scanned by an automated accessibility check before each release (serious and critical WCAG 2.1 / 2.2 issues fail it), and the scan covers the whole height of every page and panel, not only what is visible first; phone widths have no horizontal scroll; a dark theme and reduced motion are honoured, while the Guardian Dashboard always stays a light, AA-contrast surface; **Reading Comfort** widens spacing for calmer reading (appearance only); every button is named by the text it shows; and story pages offer an optional Chinese peek that resets on every page. The Pack Studio's **Learner Preview** is a real disclosure button (≥ 44px, `aria-expanded`, visible text = accessible name) whose card adds no input, uses only high-contrast light-surface colours, and wraps long text inside a 375px phone; **Read My Tome** is a focus-trapped dialog with Escape, a ≥ 44px Close button and focus returned to the button that opened it; every word note and Page 6 control is ≥ 44px.
- **中文** — 学习控件（按钮、词块、页签）高度不小于 44 像素；本手册涉及的每个界面在每次发布前都经过自动化无障碍检查（严重和关键级的 WCAG 2.1 / 2.2 问题会导致门禁失败），而且扫描覆盖每个页面与面板的完整高度，不只是首屏；手机宽度下没有横向滚动；支持深色主题和“减少动态效果”，而家长/教师面板始终保持为对比度达 AA 的浅色界面；**舒适阅读模式** 会放宽间距、让阅读更轻松（仅改变显示）；每个按钮的名称都以它显示的文字开头；故事页提供可选的中文对照，每翻一页会自动收起。造包工坊的**学生端预览**是一个真正的展开/收起按钮（≥ 44 像素，带 `aria-expanded`，可见文字即可访问名称），它的卡片不新增任何输入框，只使用高对比度的浅色界面配色，并能在 375 像素的手机内自动换行；**翻阅书页**是一个焦点受控的对话框，支持 Esc、≥ 44 像素的关闭按钮，关闭后焦点回到打开它的按钮；每个单词讲解与第 6 页的控件都不小于 44 像素。

**Troubleshooting · 常见问题**

| Symptom 现象 | What it means and what to do 原因与做法 |
| --- | --- |
| No sound on Listen First · 听音先行没有声音 | The text fallback has already done its job; no learner is penalised. Check volume or the silent switch before the next session. · 文字回退已经生效，没有学生受损。下次课前检查音量或静音开关。 |
| Safari asks before downloading a file · Safari 下载文件前会询问 | Tap **Download / 下载**; the `.wqpack.json` or receipt lands in the Files app. · 点击 **下载**；`.wqpack.json` 或回执会保存在“文件”App 中。 |
| *"Nothing to export yet"* · *“暂无可导出内容”* | No answers were recorded on this device today. · 这台设备今天还没有作答记录。 |
| A heatmap cell shows *—* · 热力图单元格显示 *——* | Fewer than 3 attempts for that objective: expected in week 1. · 该目标的作答少于 3 次：第一周属于正常现象。 |
| The desk shows another learner's Memory Echo card or seals · 桌面显示了别人的记忆回声卡片或印章 | The device is showing a different seat. Tap the seat pill beside the **Offline Ready** badge and pick the learner's own seat. · 这台设备当前显示的是另一个席位。点击 **离线就绪** 徽标旁的席位胶囊，选出这位学习者自己的席位。 |
| *Research & Pilot Cohort Export* stays **Locked** · *研究与试点队列导出* 一直显示 **已锁定** | Fewer than 3 anonymous receipts are loaded on the teacher device. Collect another session (or more devices) first; the lock protects small groups. · 教师设备上载入的匿名回执少于 3 份。请先再收一次课（或更多设备）的回执；这把锁是在保护小组。 |
| The badge says *Offline* in amber · 徽标显示琥珀色的 *离线* | The network is down, not the app: all six chapters and the reviews still work, and nothing is lost. · 是网络断了，不是应用坏了：全部 6 章与复习照常可用，什么都不会丢失。 |
| A learner tapped *Clear This Seat* by mistake · 学习者误点了 *清空此席位* | The confirmation step must be completed before anything is removed; once confirmed, that seat's records on this device are gone and cannot be undone — other seats and settings are untouched. · 必须完成确认步骤后才会删除任何内容；一旦确认，该席位在这台设备上的记录将无法找回——其它席位与设置不受影响。 |
| *Turtle Seat already has N local practice record(s)* · *海龟席位当前已有 N 条本地练习记录* | The Evaluator Sandbox refuses to wipe a Turtle Seat that holds a real learner's records until you confirm **Overwrite Turtle Seat & Load Persona**. If a learner is using Turtle Seat, cancel, move them to another seat, or clear the seat at hand-off first. Default Desk and Seats B–E are never touched. · 评测沙箱在得到你点击**确认覆盖海龟席位并加载**之前，不会清空存有真实学生记录的海龟席位。如果有学生正在使用海龟席位，请取消，把学生换到其它席位，或先在交接时清空该席位。默认书桌与 B–E 席位完全不受影响。 |
| *Please keep e-mail addresses and phone numbers out of your story page* · *请不要在故事里写邮箱或电话号码哦* | Page 6 refused an e-mail address or phone number by design and saved nothing. Ask the learner to write the story itself only. · 第 6 页按设计拒绝了邮箱或电话号码，什么都没有保存。请学生只写故事本身。 |
| Two devices show the same chapter's pages in a different order · 两台设备同一章的页序不同 | Expected on a returning visit: the V6 session planner opens with a warm-up and interleaves skills. First visits keep the author's order; Memory Echo and transfer items are never reordered. · 再次游玩时属于正常现象：V6 会话规划器会以热身题开场并交错技能。首次游玩保持作者顺序；记忆回声与迁移题绝不重排。 |
| The Continue card suggests a chapter we have not played yet · 继续卡片推荐了还没玩过的章节 | Expected: with nothing due it offers the next chapter on the six-chapter ladder; a due Memory Echo takes priority and reads *Returning Mist*. · 属于正常现象：没有到期内容时，它会提供六章阶梯上的下一章；到期的记忆回声优先，并显示 *书页微光回响*。 |

---

## 6. Ethics, privacy and research boundary · 伦理、隐私与研究边界

Check every line before the first session with real students. · 与真实学生上第一次课之前，请逐条确认。

### The exact pre-pilot checklist · 试点前的确切清单

Ten lines, in order. Tick each one on paper (date and initials of the teacher only — never a learner's name). · 共十项，按顺序。在纸上逐项打勾（只写日期和教师姓名首字母——绝不写学生姓名）。

1. **Guardian consent and learner assent are in place** for every child who will touch the app, following your school's procedure and an ethics review / IRB where one is required; each learner knows they may stop at any time without giving a reason. · **已取得每位学生的监护人同意和学习者认可**，按学校流程办理（如需伦理审查 / IRB 则一并完成）；每位学生都知道自己可以随时退出，无需说明理由。
2. **No real student names anywhere digital** — not in `.wqpack.json` files, receipts, device profiles, seat names, screenshots or photos of a dashboard, Page 6, issues or pull requests. Seats are animal names; the paper **Name** line is handwritten and stays on paper. · **任何数字载体里都没有真实学生姓名**——`.wqpack.json` 文件、回执、设备档案、席位名、面板截图或照片、第 6 页、Issue 与 Pull Request 里都没有。席位只用动物名；纸质**姓名**行手写、只留在纸上。
3. **The evidence frame is agreed by the adults:** dashboard metrics are *learning-support evidence, not assessment* — never a grade, a ranking or a judgement about a child; motivation signals (seals, lanterns, lit pages, Page 6) and learning signals (independent, delayed, transfer) are reported separately with sample sizes, and nothing is announced as a measured gain. · **成年人已就证据框架达成一致：**面板指标是*学习支持证据，不是评估*——绝不是分数、排名或对孩子的评判；动机信号（印章、灯笼、点亮的页、第 6 页）与学习信号（独立、延迟、迁移）分开报告并写明样本量；不宣布任何实测收益。
4. **One learner ↔ one device or seat for two weeks** (the same browser holds the whole record; nothing syncs). Seats B–E for learners; **Turtle Seat kept for demos** or cleared at hand-off. · **两周内一位学生 ↔ 同一台设备或席位**（全部记录都在同一个浏览器里，没有同步）。学生用 B–E 席位；**海龟席位留给演示**，或在交接时清空。
5. **Devices prepared the day before:** each model tested once (a chapter opens, a **Listen First** page plays, the **Offline Ready** badge shows); every screen you will use opened once, then airplane mode — all six chapters and reviews must still work with the badge reading **Offline**. · **前一天准备好设备：**每种型号测试一次（能打开一章、能播放一页**听音先行**、显示**离线就绪**徽标）；把要用的每个界面各打开一次，然后开飞行模式——徽标显示**离线**时，六章与复习必须仍可使用。
6. **Kid Focus Mode is on** for learners; **Or answer with voice** stays untouched (no microphones); Narration (TTS) is set the way the class needs it. · 学生开启**儿童专注模式**；**或者用语音回答**不点击（不使用麦克风）；按班级需要设置语音朗读。
7. **The 15-minute educator review is done** (Section 2): every item your class will meet has been read, edited where you would say it differently, checked in the **Learner Preview**, and approved one by one in the sign-off queue; if you edited anything, the `.wqpack.json` was downloaded and shared, and the paper worksheet printed with the **Teacher Answer Key off**. · **已完成 15 分钟教师审核**（第 2 节）：学生将遇到的每道题都读过、按你的说法改过、在**学生端预览**里检查过，并在签字确认队列中逐题通过；如果改过任何内容，已下载并分享 `.wqpack.json`，打印练习单时**教师答案页保持关闭**。
8. **Guardians have the Page 6 boundary in writing:** it is private, on-device, ungraded, never exported, never sent to AI, and not something to be photographed, pasted or tested. · **监护人已书面知晓第 6 页的边界：**它私密、留在设备上、不计分、绝不导出、绝不发送给 AI，也不会被拍照、粘贴或当作测验。
9. **The receipt routine is scheduled:** at the end of *every* session, **Export receipt (.json)** on each learner device, moved to the teacher device, labelled by seat number only; the cohort export is locked until 3 receipts and used only under your ethics approval. · **回执流程已排定：***每次*课结束时在每台学生设备上**导出回执 (.json)**，传到教师设备，只用席位号标记；队列导出在 3 份回执前保持锁定，且只在你的伦理审批范围内使用。
10. **If you are running the V6.5 observation,** the zero-PII protocol is printed and the observers know what they must not coach (`docs/LIVING_TOME_V6/FIELD_OBSERVATION_PROTOCOL.md`); observation logs use session codes (`S01`), never names. · **如果开展 V6.5 观察：**已打印零 PII 的观察协议，观察者清楚自己不能指导什么（`docs/LIVING_TOME_V6/FIELD_OBSERVATION_PROTOCOL.md`）；观察记录只用场次编号（`S01`），绝不写姓名。

### The same rules in full · 完整规则

- [ ] **Guardian consent and learner assent are in place** before any real-student pilot, following your school's procedure (and an ethics review where one is required). A learner may stop at any time without giving a reason. · 在开展任何真实学生试点之前，已按学校流程取得**监护人同意**和**学习者认可**（如需伦理审查则一并完成）。学习者可以随时退出，无需说明理由。
- [ ] **No real names anywhere digital:** not in `.wqpack.json` files, not in receipts, not in device profiles, not in photos or screenshots of a dashboard, and not in issues or pull requests. The paper worksheet's **Name** line is filled in by hand and stays on paper. · **任何数字载体里都没有真实姓名：**`.wqpack.json` 文件里没有，回执里没有，设备档案里没有，面板的照片或截图里没有，Issue 和 Pull Request 里也没有。纸质练习单的 **姓名** 行由手写填写，只留在纸上。
- [ ] **Seats stay animal names.** A shared tablet's seats are anonymous slots; never rename a device, a seat or a receipt file after a child. When a learner hands a device on, **Clear This Seat** (Section 3) so the next learner starts clean, and hand the **Family Learning Note** to the family only — it carries the seat label, never a name, and is never photographed into a class chat. · **席位只用动物名称。** 共用平板上的席位是匿名槽位；绝不要用某个孩子的名字给设备、席位或回执文件命名。学习者交接设备时，请 **清空此席位**（见第 3 节），让下一位学习者从零开始；《家庭学习单》只交给家庭——它只带席位标签、绝不带姓名，也不要拍进班级群。
- [ ] **The cohort export is used only under your ethics approval.** It is aggregate counts with small-N suppression, but a small cohort can still be identifying in context; store and share it like any other pupil record. · **队列导出只在你的伦理审批范围内使用。** 它是带小样本抑制的汇总计数，但在具体情境下，很小的队列仍可能被认出来；请像保管其他学生档案一样保管和分享它。
- [ ] **Dashboard metrics are learning-support evidence, not assessment.** They inform the next ten minutes; they are never a grade, a ranking or a judgement about a child. · **面板指标是学习支持证据，不是评估。** 它们用来决定接下来的十分钟，绝不是分数、排名或对孩子的评判。
- [ ] **No claim of measured learning gains before the pilot.** Report motivation signals (seals, lanterns, restored pages) and learning signals (independent, delayed, transfer) separately, with the small sample sizes stated. · **在试点之前不宣称任何实测学习收益。** 动机信号（印章、灯笼、修复页）和学习信号（独立、延迟、迁移）分开报告，并写明样本量很小。
- [ ] **Treat the pilot as a research question.** Whether strategy tools fade into independent habits and whether twin re-checks transfer are hypotheses this pilot *asks*, not results it *announces*. · **把试点当作研究问题。** 策略工具是否会沉淀为独立习惯、双题复查是否发生迁移，是本试点要*提出*的假设，而不是它要*宣布*的结论。
- [ ] **No microphones.** Learners leave **Or answer with voice** untouched: it is optional, and in some browsers the browser vendor's speech service receives the microphone audio. · **不使用麦克风。** 学生不要点击 **或者用语音回答**：它是可选功能，而且在某些浏览器中，浏览器厂商的语音服务会接收麦克风音频。
- [ ] **Keep learner data on the device.** A full backup (Settings) contains the whole learning history; if you make one, store it like any other pupil record and never attach it to a public issue, chat or email. · **学习数据留在设备上。** 完整备份（设置）包含全部学习历史；如果做了备份，请像保管其他学生档案一样保管它，绝不要附在公开的 Issue、聊天或邮件里。
- [ ] **Share what you learn as counts, not as children.** · **分享的是计数，而不是孩子。**

---

*Scope of this handbook: the device-only pilot kit. AI-assisted question generation is optional, off by default, and outside a zero-cloud pilot; if you ever enable it, generated questions still need human review before classroom use (see `docs/PRIVACY_AND_AI_SAFETY.md`). The research design behind the pilot — preregistered metrics, the teacher walkthrough protocol, and the consent / opt-out / stopping rules — is `docs/M4_EVIDENCE_CALIBRATED_PILOT.md`. For Living Tome V6.5 — the 10-minute unguided reality check with 3–5 teachers and 5–10 learners, its zero-PII observation log and its Go / Hold criteria — use `docs/LIVING_TOME_V6/FIELD_OBSERVATION_PROTOCOL.md`.*
*本手册范围：仅限本机运行的试点工具包。AI 辅助出题是可选功能，默认关闭，不属于零云端试点；即使启用，生成的题目在进课堂之前仍需人工审核（见 `docs/PRIVACY_AND_AI_SAFETY.md`）。试点背后的研究设计——预注册指标、教师走查协议、同意 / 退出 / 停止规则——见 `docs/M4_EVIDENCE_CALIBRATED_PILOT.md`。活典籍 V6.5——面向 3–5 位教师与 5–10 位学生的 10 分钟无指导真实检验、零 PII 观察记录表与 Go / Hold 判定标准——见 `docs/LIVING_TOME_V6/FIELD_OBSERVATION_PROTOCOL.md`。*

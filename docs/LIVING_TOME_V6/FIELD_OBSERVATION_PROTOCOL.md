# Living Tome V6.5 — Field Observation Protocol · 现场观察协议

**The Reality-Check Kit · 真实检验工具包** · a 10-minute unguided observation for 3–5 teachers and 5–10 learners on real tablets and phones · zero PII · zero cloud · zero AI
**10 分钟无指导观察，面向 3–5 位教师与 5–10 位学生，在真实平板与手机上进行** · 零 PII · 零云端 · 零 AI

> **Status · 状态** — Stage V6.5 of `docs/LIVING_TOME_V6/BLUEPRINT.md`: the *human* gate after V6.1–V6.4 (illustrated shelf, story-first pages, Page 6, adaptive planner) and **before any V7 feature work**. Feature volume is frozen while this protocol runs; its only output is a **Go / Hold** decision and a list of friction points.
> **状态** — `docs/LIVING_TOME_V6/BLUEPRINT.md` 的 V6.5 阶段：V6.1–V6.4（插图书架、故事优先书页、第 6 页、自适应规划器）之后的*人工*关卡，**先于任何 V7 功能开发**。本协议运行期间功能冻结；它唯一的产出是一个 **Go / Hold** 决定和一份摩擦点清单。

> **What this is, and what it is not · 这是什么，不是什么**
> - **EN** — This is a *usability and curiosity* reality check: can a child find the first tap, does the living story hold attention, is Page 6 discovered, do they come back by themselves? It is **not** a learning study, **not** a measure of attainment, and **not** a judgement about any child. With 5–10 learners nothing here supports a statistical claim; every result is reported as a count ("6 of 8 learners …"). Real learners take part only with **guardian consent and learner assent**, under your school's procedure and an ethics review / IRB where one is required. A learner may stop at any time without giving a reason.
> - **中文** — 这是一次*可用性与好奇心*的真实检验：孩子能否找到第一下该点哪里，活的故事能否吸引注意，第 6 页会不会被发现，他们会不会自己回来？它**不是**学习研究，**不是**成绩测量，也**不是**对任何孩子的评判。5–10 位学生的样本不支持任何统计结论；所有结果只以计数形式报告（“8 位学生中有 6 位……”）。真实学生只有在取得**监护人同意和学习者认可**之后才能参加，按学校流程办理，如需伦理审查 / IRB 则一并完成。学习者可以随时退出，无需说明理由。

**Contents · 目录**

1. Before you observe · 观察之前
2. The exact 10-minute unguided protocol · 确切的 10 分钟无指导流程
3. The five observable friction signals · 五个可观察的摩擦信号
4. Real-device offline PWA & speech spot-check matrix · 真机离线 PWA 与语音抽检矩阵
5. Anonymous observation log (copyable, zero PII) · 匿名观察记录表（可复制，零 PII）
6. Go / Hold criteria before any V7 work · 任何 V7 工作之前的 Go / Hold 标准
7. Research boundaries, ethics and data handling · 研究边界、伦理与数据处理
8. Appendix: the observer's pocket card · 附录：观察者口袋卡

---

## 1. Before you observe · 观察之前

**Scope at a glance · 一览**

| | EN | 中文 |
| --- | --- | --- |
| **Who · 对象** | 3–5 teachers (educator review + sign-off flow) and 5–10 learners aged about 9–14 (desk flow), each on their own device or anonymous seat. | 3–5 位教师（教师审核与签字流程）与 5–10 位约 9–14 岁的学生（桌面流程），每人使用自己的设备或匿名席位。 |
| **How long · 时长** | One 10-minute unguided session per learner; one 15-minute unguided educator-review session per teacher; one 48-hour return check per seat. | 每位学生一次 10 分钟无指导观察；每位教师一次 15 分钟无指导审核观察；每个席位一次 48 小时回访检查。 |
| **Devices · 设备** | Real tablets and phones from the classroom, offline (airplane mode) after the shell is cached; one row per device model in the Section 4 matrix. | 课堂上真实使用的平板与手机，应用外壳缓存后离线（飞行模式）；每种型号在第四节矩阵中占一行。 |
| **Roles · 分工** | One facilitator (hands over the device, keeps time, is the only adult who speaks) and one note-taker (writes the log). With one adult, the log is filled in right after each session from memory, never during a child's turn. | 一位引导员（递交设备、计时，是唯一开口的成年人）和一位记录员（填写记录表）。只有一位成年人时，记录在每位学生结束之后凭记忆补写，绝不在孩子操作时现场记录。 |
| **Records · 记录** | Paper or one local spreadsheet, session codes only (`S01`, `S02`, …), seat = animal name, device = matrix row code. No names, no photos, no audio, no video. | 纸质或一份本地表格，只用场次编号（`S01`、`S02`……），席位 = 动物名，设备 = 矩阵行编号。不写姓名，不拍照，不录音，不录像。 |

**Preconditions · 前提条件**

- [ ] **Guardian consent and learner assent** are on file for every learner; school leadership (and IRB / ethics review where required) has approved the observation; teachers have agreed to be observed. · 每位学生的**监护人同意和学习者认可**已存档；学校负责人（如需，还有 IRB / 伦理审查）已批准本次观察；教师已同意被观察。
- [ ] The teacher has completed **Section 6 of `docs/TEACHER_PILOT_HANDBOOK.md` — the exact pre-pilot checklist** (devices prepared, Kid Focus Mode on, seats B–E for learners, Turtle Seat kept for demos, no real names anywhere digital). · 教师已完成 `docs/TEACHER_PILOT_HANDBOOK.md` 第 6 节的**试点前确切清单**（设备已准备、开启儿童专注模式、学生用 B–E 席位、海龟席位留给演示、任何数字载体都没有真实姓名）。
- [ ] Every device model passed the **Section 4 spot-check matrix** the day before (offline badge, Listen First audio, read-aloud fallback). · 每种设备型号前一天都通过了**第四节抽检矩阵**（离线徽标、听音先行音频、朗读回退）。
- [ ] The facilitator has rehearsed the **hand-off script** (Section 2) aloud once and knows the **never-coach list** by heart. · 引导员已把**递交话术**（第 2 节）大声演练过一遍，并牢记**绝不指导清单**。
- [ ] Learner devices show a **fresh or handed-off seat** (Clear This Seat done at hand-off), **Kid Focus Mode** on, and the desk with the **Continue** card at the top. · 学生设备显示的是**全新或已交接的席位**（交接时已清空此席位），开启**儿童专注模式**，桌面顶部显示**继续**卡片。

---

## 2. The exact 10-minute unguided protocol · 确切的 10 分钟无指导流程

**The hand-off script — the only words the facilitator says to start · 递交话术——引导员开场唯一要说的话**

> - **EN** — "This is a reading game on this tablet. Use it however you like for ten minutes. I'm just going to write some notes and I won't help — if you get stuck, that's fine, it's not a test. You can stop whenever you want."
> - **中文** — “这个平板上有一个阅读游戏。接下来的十分钟你可以随便玩。我只会做点笔记，不会帮你——卡住了也没关系，这不是考试。你随时可以停下来。”

**Minute by minute · 逐分钟进行**

| Time 时间 | What happens 发生什么 | What the observer watches 观察者看什么 |
| --- | --- | --- |
| **0:00–0:30** | Hand the device over, screen already on the desk (Continue card visible). Say the script. Start the timer. · 递交设备，屏幕停在桌面（可见继续卡片）。说完话术。开始计时。 | Nothing yet. Hands off. · 暂不记录。手离开设备。 |
| **0:30–2:00** | **Cold start.** The learner meets the desk on their own. · **冷启动。**学生独自面对桌面。 | **Signal 1 — first tap.** Count seconds from hand-off to the first *purposeful* tap on the primary button (Continue card, or **Play the Golden Storybook Pack**). · **信号 1——第一次点击。**从递交算起，到学生在主按钮（继续卡片或**玩黄金故事包**）上做出*有目的*的点击为止的秒数。 |
| **2:00–5:00** | **First chapter.** The learner answers pages; each solved page lifts the mist and unveils the story paragraph. · **第一章。**学生作答；每解开一页，薄雾散去，故事段落显现。 | **Signal 2 — unveiling attention** and **Signal 3 — word-note discovery.** Note the first solved page and what the eyes and hands do next. · **信号 2——故事显现的吸引力**与**信号 3——单词讲解的发现。**记下第一页被解开的时刻，以及接下来眼睛和手做了什么。 |
| **5:00–8:00** | **Continue.** The learner keeps going, opens the shelf, or re-reads via **Read My Tome**. Page 6 sits below a chapter's five pages. · **继续。**学生继续游玩、打开书架，或通过**翻阅书页**重读。第 6 页位于一章五页之下。 | **Signal 4 — Page 6 curiosity.** Whether the learner reaches Page 6 *unprompted*, and what they do there. Never suggest it. · **信号 4——第 6 页的好奇心。**学生是否*无人提示*地到达第 6 页，以及在那里做了什么。绝不提示。 |
| **8:00–10:00** | **Wind-down.** The learner may finish a page. · **收尾。**学生可以做完当前一页。 | Anything that blocks, confuses or delights; exact button labels the learner hesitated on. · 任何造成阻塞、困惑或惊喜的地方；学生犹豫时停留的确切按钮名称。 |
| **10:00** | Say only: "That's ten minutes — thank you. You can stop now." Take the device back **without** asking what they liked. · 只说：“十分钟到了，谢谢。现在可以停下了。”收回设备，**不要**问他们喜不喜欢。 | Fill the log (Section 5) before the next learner. · 在下一位学生之前填好记录表（第 5 节）。 |
| **+48 h** | No reminder, no reward, no streak prompt. · 不提醒、不奖励、不提连续记录。 | **Signal 5 — voluntary return.** Check the seat's local attempt count or watch for an unprompted open; record within the window. · **信号 5——自愿回访。**查看该席位的本机作答计数，或留意是否无人提示地打开；在时间窗内记录。 |

**What the observer must NOT do — the never-coach list · 观察者绝不能做的事——绝不指导清单**

- **EN** — **Never:** point at, touch or hover over the screen; say "tap here", "try this", "look at this", "scroll down" or "have you seen …?"; read a stem, a story page or a word aloud for the learner; answer "what do I do?" with anything but the neutral line; operate a device in front of the learner as a demo; praise a *correct* path ("good, now the word note!") or correct a "wrong" one; hurry, count down aloud, or mention other learners' progress; ask leading questions at the end ("did you like the story?", "did you find Page 6?"). **Intervene only** for safety, privacy (a learner typing a name, e-mail or phone number into Page 6), distress, or because the ten minutes are over. A learner who sits still for a full minute has given you a finding, not a reason to help.
- **中文** — **绝不：**指向、触碰或把手指悬在屏幕上；说“点这里”“试试这个”“看看这个”“往下翻”“你有没有看到……”；替学生读题干、故事页或单词；用中性话术以外的任何话回答“我该怎么做？”；在学生面前操作设备做演示；夸奖*正确*的路径（“真好，你打开了单词讲解！”）或纠正“错误”的路径；催促、倒计时或提到其他学生的进度；结束时问诱导性问题（“你喜欢这个故事吗？”“你找到第 6 页了吗？”）。**只有在**涉及安全、隐私（学生在第 6 页输入姓名、邮箱或电话号码）、情绪不适，或十分钟结束时，才可以介入。一个整整一分钟坐着不动的学生，给你的是一个发现，而不是去帮忙的理由。

**The two neutral lines allowed · 允许使用的两句中性话术**

| Situation 情况 | Say only 只说 |
| --- | --- |
| "What do I do?" / "I don't know what to press." · “我该怎么做？”“我不知道按哪里。” | "It's up to you — use it however you like." · “你自己决定——怎么用都可以。” (Once. Then silence.) （只说一次。然后保持沉默。） |
| "Is this right?" / "Did I win?" · “这样对吗？”“我赢了吗？” | "It isn't a test. Whatever you do is fine." · “这不是考试。你怎么做都可以。” |

**Stopping rules · 停止规则**

- **EN** — Stop the session when the learner says or shows they want to stop (closing the app, pushing the tablet away, turning away), when 10 minutes elapse, or immediately for a privacy or safety event. Record the stop and the time. A stopped session is still a session: code the signals you saw and mark the rest *not observed*.
- **中文** — 当学生用言语或动作表示想停下（关闭应用、推开平板、转过身去）、满 10 分钟，或发生隐私 / 安全事件时，立即停止。记录停止与时间。停止的场次仍是有效场次：为看到的信号编码，其余标为*未观察*。

**The educator-review session (teachers, 15 minutes, unguided) · 教师审核观察（教师，15 分钟，无指导）**

- **EN** — Hand the teacher the device on the home desk with only: "Prepare this chapter for your class as you would; I won't help." Watch for: opening **Open Guardian Dashboard → Pack Studio**; reading items; using **Edit** and the **Learner Preview / 学生端预览** toggle (and **Preview Repair Coaching / 预览错因提示**); approving items one by one in the sign-off queue; building the `.wqpack.json` or the share QR; finding the offline **2-Minute Home & Classroom Coaching Ideas** on the Overview. Record the same way (codes `T01`, `T02`, …) with the Section 5 log; the friction signals are *found the Studio*, *previewed an item*, *signed off ≥ 5 items*, *exported or shared*, and the highest **Friction Severity** met.
- **中文** — 把设备交给教师，停在首页，只说：“请像平时一样为你的班级准备这一章；我不会帮忙。”留意：打开**打开家长/教师面板 → 造包工坊**；读题；使用**编辑**和 **Learner Preview / 学生端预览** 开关（以及 **Preview Repair Coaching / 预览错因提示**）；在签字确认队列中逐题通过；生成 `.wqpack.json` 或分享二维码；在总览中找到离线的**2 分钟家庭与课堂引导建议**。用同样的方式记录（编号 `T01`、`T02`……），使用第 5 节的记录表；摩擦信号为*找到工坊*、*预览了一道题*、*签字通过 ≥ 5 题*、*导出或分享*，以及遇到的最高**摩擦严重度**。

---

## 3. The five observable friction signals · 五个可观察的摩擦信号

Each signal has one operational definition, one coding scheme and one honest limit. Code what you see, not what you infer. · 每个信号都有一个可操作的定义、一套编码方式和一条诚实的边界。记录你看到的，而不是你推断的。

**Friction Severity · 摩擦严重度** (one value per session, the highest met) · （每场一个值，取遇到的最高级）

| Code 编码 | Meaning 含义 |
| --- | --- |
| **0** | No friction: the learner moved purposefully throughout. · 无摩擦：学生全程有目的地操作。 |
| **1** | Hesitated 10–30 s at one point, then continued alone. · 某处犹豫 10–30 秒，然后自行继续。 |
| **2** | Needed a glance at a peer or the observer, or a repeated wrong tap, before continuing; asked "what do I do?" once. · 需要看一眼同伴或观察者，或重复点错，才继续；问过一次“我该怎么做？”。 |
| **3** | Blocked: stalled > 60 s on the primary path, asked for help twice, or abandoned the task. · 阻塞：在主路径上停滞超过 60 秒，两次求助，或放弃任务。 |

### Signal 1 · 10-second first-tap clarity · 10 秒内第一下点击是否清晰

- **Watch · 看** — From the hand-off to the learner's first purposeful tap on the desk's single primary button (**Open Chapter 1 … / 翻开第 1 章……**, **Continue Chapter N / 继续第 N 章**, or **Lift Mist / 驱散薄雾** on the Continue card; **Play the Golden Storybook Pack / 玩黄金故事包** below it).
- **Code · 编码** — **Clear 清晰** (≤ 10 s, no look around) · **Hesitant 犹豫** (10–30 s, or one glance at the observer) · **Stuck 卡住** (> 30 s, or asks for help).
- **Does not mean · 不代表** — Reading speed, ability, or motivation. A child who reads the whole Lumi greeting before tapping is *reading*, not stuck; count a purposeful tap even at 25 s as Hesitant, never as a failure of the child.

### Signal 2 · Live story unveiling attention · 故事显现时的注意力

- **Watch · 看** — The moment the first page is solved: the illustration warms up and the English paragraph appears with underlined words, **Listen to page / 听这一页故事** and **Peek Chinese / 查看中文译文**. Does the learner *orient* to it — eyes on the illustration or paragraph for about 5 s, reads or re-reads, taps **Listen** or **Peek Chinese**, or pauses before leaving the page?
- **Code · 编码** — **Captured 被吸引** (≥ 5 s orienting **and** at least one story interaction: reads on, taps Listen or Peek Chinese, re-opens via Read My Tome) · **Noticed 注意到** (looks for < 5 s, then moves on) · **Missed 错过** (taps next immediately, no visible orientation).
- **Does not mean · 不代表** — Comprehension or learning. Attention is a design signal about the page, not evidence that the story taught anything.

### Signal 3 · Tap-to-inspect word-note discovery · 点击查看单词讲解的发现

- **Watch · 看** — Whether the learner taps an underlined word and the note opens (*Tap to see the word note / 点一下查看单词讲解*; **Hear word / 听发音**, **Peek at the Chinese / 看一眼中文**), without any prompt. The only affordance is a faint dotted underline.
- **Code · 编码** — **Found 自行发现** (unprompted tap on a word note during the session) · **After-model 看到同伴后** (only after seeing another learner or a screen nearby do it) · **Not found 未发现**.
- **Does not mean · 不代表** — That the glossary is useless if undiscovered; it means the *affordance* is too quiet. Record it as a design finding, not a learner finding.

### Signal 4 · Page 6 curiosity · 第 6 页的好奇心

- **Watch · 看** — Below a chapter's five pages: **Page 6 · Write Your Own Ending / 第 6 页 · 写下我的续写**, **Word Sparks (tap to add) / 灵感词块（点一下插入）**, **Listen to my page / 听我写的这一页**, **Inscribe into My Tome / 写入我的典籍**. Does the learner reach it unprompted, tap a Word Spark, type, or listen?
- **Code · 编码** — **Authored 写了** (writes ≥ 1 sentence and inscribes, or taps **Listen to my page**) · **Explored 探索了** (opens Page 6, taps Word Sparks, no text saved) · **Not noticed 未注意**.
- **Does not mean · 不代表** — Writing quality, and never a mark. **Privacy:** do not read, copy or photograph what a learner wrote; code the behaviour only. If a learner types a name, e-mail or phone number, the app refuses it — if they keep trying, use the privacy stop.

### Signal 5 · 48-hour voluntary return without streak pressure · 48 小时内无连续记录压力的自愿回访

- **Watch · 看** — Within 48 hours after the session, with **no reminder, reward or prompt** from any adult: does the seat show a new session? (The dashboard's local attempt count for that seat, or an observed unprompted open.) The app has **no streaks, no notifications and no reminders** — do not add any.
- **Code · 编码** — **Returned 自愿回来** (unprompted open within 48 h) · **Returned-after-mention 提及后回来** (opened only after a neutral class mention, e.g. "the tablets are available") · **Not returned 未回来** (no open within 48 h).
- **Does not mean · 不代表** — Engagement in general or learning. A learner without access to the device in that window is *not observable*, not "Not returned": code **No access 无法观察**.

---

## 4. Real-device offline PWA & speech spot-check matrix · 真机离线 PWA 与语音抽检矩阵

Fill one row per device model **the day before** observation; a learner device that fails any ✓ row is replaced, not "watched closely". Codes `D1`, `D2`, … go into the Section 5 log. · 观察前一天为每种设备型号填写一行；任何一行 ✓ 不通过的学生设备都要更换，而不是“多留意”。编号 `D1`、`D2`……写入第 5 节的记录表。

| # 检查项 | What to do 怎么做 | Pass 通过 | If it fails 如果失败 |
| --- | --- | --- | --- |
| **Install · 安装** | Open the app URL once online; use *Add to Home Screen / Install*. · 联网打开应用网址一次；使用“添加到主屏幕 / 安装”。 | Icon on the home screen; opens from it. · 主屏幕上有图标；可从图标打开。 | Keep the tab open and loaded; note it. · 保持标签页打开并已加载；记录下来。 |
| **Offline shell · 离线外壳** | Open: home desk, one chapter, Guardian Dashboard, Pack Studio, Read My Tome — once each, online. Then airplane mode. Reload. · 联网依次打开：首页、某一章、家长/教师面板、造包工坊、翻阅书页。然后开飞行模式。重新加载。 | Badge reads **Offline · All 6 chapters & reviews still work / 离线模式 · 6 章故事与复习照常可用**; all five screens open. · 徽标显示**离线模式 · 6 章故事与复习照常可用**；五个界面都能打开。 | Plain `http://` address: the shell is not cached — use a secure (HTTPS) address or keep the tab open. · 普通 `http://` 地址：外壳未缓存——改用安全（HTTPS）地址或保持标签页打开。 |
| **Six chapters offline · 六章离线可用** | In airplane mode, open Chapters 1–6 from the shelf and play one page of each. · 飞行模式下，从书架打开第 1–6 章，各玩一页。 | Every chapter loads; covers render (inline SVG, no network). · 每章都能载入；封面正常显示（内联 SVG，无网络请求）。 | Replace the device; report the model. · 更换设备；报告型号。 |
| **`speechSynthesis` present · 是否有语音引擎** | In the browser console on the device: `speechSynthesis.getVoices().length` (run twice if 0). · 在设备浏览器控制台输入：`speechSynthesis.getVoices().length`（若为 0 再运行一次）。 | ≥ 1 voice. · 至少一个语音。 | Expected fallback: all read-aloud controls are disabled with a calm note; **Listen First** shows the text instead, recorded as *independent* if correct. · 预期回退：所有朗读控件置灰并附温和提示；**听音先行**直接显示文字，答对仍记为*独立*。 |
| **Offline English voice · 离线英语语音** | iOS: *Settings → Accessibility → Spoken Content → Voices → English* — download the voice your class needs. Android: *Settings → Accessibility → Text-to-speech* — install/updated Google TTS or system voice. Then airplane mode. · iOS：*设置 → 辅助功能 → 朗读内容 → 声音 → 英语*——下载班级需要的语音。Android：*设置 → 无障碍 → 文字转语音*——安装 / 更新系统语音。然后开飞行模式。 | **Listen First** page: tap **Listen / 播放** → audible speech with the network off. · **听音先行**页：点击**播放**→断网状态下能听到朗读。 | The zero-penalty fallback shows the text (*Audio is not available on this device …*). The session can still run; record the device as voice-less. · 零惩罚回退会显示文字（*此设备暂不支持朗读……*）。观察仍可进行；把该设备记为无语音。 |
| **Listen First · 听音先行** | Play; then **Play slower / 慢速播放**; then **Show Text Clue / 显示文字线索**. · 播放；再**慢速播放**；再**显示文字线索**。 | Sound at normal and slow speed; the clue appears only on tap. · 正常与慢速都有声音；线索只在点击后出现。 | Silent switch / volume first (iPad). If still silent after 2.5 s the fallback triggers — check it did. · 先检查静音开关 / 音量（iPad）。若 2.5 秒后仍无声，回退会触发——确认它已触发。 |
| **Story page read-aloud · 故事页朗读** | Solve a page; tap **Listen to page / 听这一页故事**. · 解开一页；点击**听这一页故事**。 | Page reads; Narration switch respected. · 朗读故事页；遵循语音朗读开关。 | Fallback: page stays fully readable; no penalty. · 回退：书页仍完整可读；无惩罚。 |
| **Word note · 单词讲解** | Tap an underlined word; **Hear word / 听发音**; **Peek at the Chinese / 看一眼中文**. · 点击带下划线的词；**听发音**；**看一眼中文**。 | Note opens; word is spoken; Chinese peek toggles. · 讲解打开；单词被朗读；中文对照可开合。 | Reading aid only; note it. · 仅为阅读辅助；记录即可。 |
| **Page 6 read-aloud · 第 6 页朗读** | Write one synthetic sentence on a **demo** seat; tap **Listen to my page / 听我写的这一页**. · 在**演示**席位上写一句合成句子；点击**听我写的这一页**。 | Spoken aloud; nothing is scored or exported. · 被朗读出来；不计分、不导出。 | Fallback note; nothing lost. · 回退提示；无任何损失。 |
| **Silent switch · 静音开关** (iPad / iPhone) | Flip the ring/silent switch; play Listen First. · 拨动静音开关；播放听音先行。 | Either audible, or the 2.5 s silence fallback shows the text. · 要么有声，要么 2.5 秒无声后回退显示文字。 | If neither: the device is unusable for Listen First — replace it. · 若两者皆无：该设备不能用于听音先行——更换。 |
| **44 px targets · 触控目标** | At 375 px / 390 px width, check the Continue card button, option buttons, word-note triggers, Page 6 controls, Read My Tome close. · 在 375 / 390 像素宽度下检查继续卡片按钮、选项按钮、单词讲解触发词、第 6 页控件、翻阅书页的关闭。 | Every control ≥ 44 px; no horizontal scroll on any screen of the path. · 每个控件 ≥ 44 像素；路径上的任何界面都没有横向滚动。 | Report the screen; note it as friction. · 报告界面；记为摩擦。 |
| **Seat hand-off · 席位交接** | Pick an animal seat; play a page; **Clear This Seat**; confirm. · 选一个动物席位；玩一页；**清空此席位**；确认。 | Only that seat is wiped; Page 6 for that seat gone; other seats untouched. · 只清除该席位；该席位的第 6 页被清除；其它席位不受影响。 | Report; do not use the seat. · 报告；不要使用该席位。 |
| **Turtle Seat guard · 海龟席位防误删** | On the demo device: put a few answers on **Turtle Seat**, then try **60s Evaluator Sandbox → load a persona**. · 在演示设备上：在**海龟席位**上作答几题，然后尝试**60 秒评测沙箱 → 加载角色**。 | *Turtle Seat already has N local practice record(s)* and nothing is wiped until confirmed. · 提示“海龟席位当前已有 N 条本地练习记录”，确认之前不会清除任何内容。 | Do not use the sandbox on learner devices; report. · 不要在学生设备上使用沙箱；报告。 |

**Device rows to fill · 待填写的设备行** (copy as needed · 按需复制)

| Code 编号 | Device / OS 设备 / 系统 | Browser 浏览器 | Install 安装 | Offline 离线 | `speechSynthesis` | Offline EN voice 离线英语语音 | Listen First 听音先行 | Read-aloud 朗读 | Notes 备注 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D1 | iPad · iOS ____ | Safari | ☐ | ☐ | ____ voices | ☐ | ☐ | ☐ | |
| D2 | iPhone · iOS ____ | Safari | ☐ | ☐ | ____ voices | ☐ | ☐ | ☐ | |
| D3 | Android tablet · ____ | Chrome | ☐ | ☐ | ____ voices | ☐ | ☐ | ☐ | |
| D4 | Android phone · ____ | Chrome | ☐ | ☐ | ____ voices | ☐ | ☐ | ☐ | |
| D5 | Chromebook · ____ | Chrome | ☐ | ☐ | ____ voices | ☐ | ☐ | ☐ | |
| D6 | Laptop · ____ | ____ | ☐ | ☐ | ____ voices | ☐ | ☐ | ☐ | |

---

## 5. Anonymous observation log (copyable, zero PII) · 匿名观察记录表（可复制，零 PII）

**Rules · 规则**

- **Session Code** = `S` + two digits, never reused (`S01`, `S02`, …); teachers use `T` + two digits. **Seat** = the animal name shown in the seat pill, or `default`. **Device** = a Section 4 row code (`D1`…). **场次编号** = `S` + 两位数字，绝不重复使用；教师用 `T` + 两位数字。**席位** = 席位胶囊上显示的动物名，或 `default`。**设备** = 第四节的行编号（`D1`……）。
- **Never** a name, initials of a learner, class name, school name, a photo, a screenshot, an audio clip, or a quote that could identify a child. Describe *what the hands and eyes did* and the *button labels* involved. · **绝不**写姓名、学生姓名首字母、班级名、学校名、照片、截图、音频，或可能识别出孩子的引语。描述*手和眼做了什么*以及涉及的*按钮名称*。
- Keep the paper with the teacher until the counts are aggregated (Section 6), then shred it. · 纸张由教师保管，直到计数汇总（第 6 节）完成，然后碎掉。

**Markdown template · Markdown 模板**

```markdown
### Session S__ · Date (YYYY-MM-DD): ____ · Seat: ____ · Device: D__ · Language: en / zh · Duration: __ min

| Signal 信号 | Code 编码 | Detail 细节 (numbers only / 只写数字与按钮名) |
| --- | --- | --- |
| S1 First tap 第一下点击 | Clear / Hesitant / Stuck | seconds to first tap: ____ |
| S2 Unveiling attention 故事显现 | Captured / Noticed / Missed | story interactions: Listen __ · Peek Chinese __ · re-read __ |
| S3 Word-note discovery 单词讲解 | Found / After-model / Not found | first word note at: __ min |
| S4 Page 6 curiosity 第 6 页 | Authored / Explored / Not noticed | Word Sparks tapped: __ · inscribed: y / n |
| S5 48-hour return 48 小时回访 | Returned / Returned-after-mention / Not returned / No access | checked at (YYYY-MM-DD HH:MM): ____ |
| Friction Severity 摩擦严重度 | 0 / 1 / 2 / 3 | where: ____ (button label) |

Observation notes (no names, no quotes) 观察笔记（无姓名、无引语）:
- ____
```

**CSV template (one row per session) · CSV 模板（每场一行）**

```csv
session_code,date,seat,device,language,duration_min,s1_code,s1_seconds,s2_code,s2_story_interactions,s3_code,s3_first_note_min,s4_code,s4_word_sparks_tapped,s4_inscribed,s5_code,s5_checked_at,friction_severity,friction_where,notes
S01,YYYY-MM-DD,owl,D1,en,10,,,,,,,,
S02,YYYY-MM-DD,fox,D1,zh,10,,,,,,,,
```

**Aggregation sheet (counts only — this is the only thing that leaves the room) · 汇总表（只有计数——这是唯一可以带出教室的东西）**

| Signal 信号 | Clear / Captured / Found / Authored / Returned | Hesitant / Noticed / After-model / Explored / Returned-after-mention | Stuck / Missed / Not found / Not noticed / Not returned |
| --- | --- | --- | --- |
| S1 First tap · 第一下点击 | __ / __ | __ / __ | __ / __ |
| S2 Unveiling attention · 故事显现 | __ / __ | __ / __ | __ / __ |
| S3 Word-note discovery · 单词讲解 | __ / __ | __ / __ | __ / __ |
| S4 Page 6 curiosity · 第 6 页 | __ / __ | __ / __ | __ / __ |
| S5 48-hour return · 48 小时回访 | __ / __ | __ / __ | __ / __ (exclude *No access*) |
| Severity 3 sessions · 严重度 3 的场次 | __ of __ | — | — |
| Teacher sessions: studio found / item previewed / ≥ 5 signed off / exported or shared · 教师场次 | __ / __ / __ / __ | | |

---

## 6. Go / Hold criteria before any V7 work · 任何 V7 工作之前的 Go / Hold 标准

Decide on the aggregation sheet, in one sitting, with the teachers present. Report the counts next to the decision. · 依据汇总表做决定，一次会议完成，教师在场。决定旁边同时报告计数。

**GO — the living tome is clear enough to plan V7 on top of it · GO——活典籍已足够清晰，可以在其之上规划 V7**

All of the following hold. · 以下全部成立。

1. **S1:** ≥ 80 % of learner sessions **Clear** (≤ 10 s). · ≥ 80 % 的学生场次为**清晰**（≤ 10 秒）。
2. **S2:** ≥ 60 % **Captured**. · ≥ 60 % **被吸引**。
3. **S3:** ≥ 50 % **Found** unprompted. · ≥ 50 % 无人提示**自行发现**。
4. **S4:** ≥ 40 % **Authored** or **Explored**. · ≥ 40 % **写了**或**探索了**。
5. **S5:** ≥ 50 % **Returned** unprompted (sessions with *No access* excluded from the denominator). · ≥ 50 % **自愿回来**（分母不含*无法观察*的场次）。
6. **No Severity-3 blocker** on the primary path (Continue → chapter → answer → story page) for two or more learners on the same device model. · 主路径（继续 → 章节 → 作答 → 故事页）上没有两位及以上学生在同一设备型号上遇到严重度 3 的阻塞。
7. **Zero privacy or consent incidents**, and the Turtle Seat guard and Page 6 refusal behaved as designed wherever they were met. · **零隐私或同意事件**；凡遇到海龟席位防误删与第 6 页拒绝规则的场合，均按设计工作。
8. **Teachers:** at least 3 of the observed teachers found the Pack Studio, previewed an item with **Learner Preview**, signed off ≥ 5 items and exported or shared the pack **without facilitator help**. · **教师：**至少 3 位被观察的教师无需引导员帮助即找到造包工坊、用**学生端预览**预览了一道题、签字通过 ≥ 5 题并导出或分享了课时包。

**HOLD — fix before any V7 feature work · HOLD——先修复，再做任何 V7 功能**

Any one of the following holds. · 以下任意一条成立。

1. A **Severity-3** blocker on the primary path for ≥ 2 learners, or **S1 Stuck for ≥ 30 %** of learners. · 主路径上两位及以上学生遇到**严重度 3** 阻塞，或 ≥ 30 % 的学生 **S1 卡住**。
2. **S3 Not found for ≥ 70 %** — the word-note affordance is too quiet to ship as the V6 reading aid. · **S3 未发现 ≥ 70 %**——单词讲解的可见提示太弱，不能作为 V6 的阅读辅助发布。
3. The **zero-penalty speech fallback fails** on any device model (a silent Listen First page with no text shown). · 任何设备型号上**零惩罚语音回退失效**（听音先行页无声且未显示文字）。
4. Any **PII** written into a log, any consent gap, or a learner's Page 6 content read, copied or photographed. · 记录表中出现任何 **PII**、任何同意缺失，或学生的第 6 页内容被阅读、复制或拍照。
5. Fewer than 3 teachers completed the educator-review flow unaided. · 自主完成教师审核流程的教师少于 3 位。

**HOLD is not a failure · HOLD 不是失败**

- **EN** — A Hold produces a short, prioritized fix list (the Severity-3 button labels and screens from the logs) and a re-run of Section 2 with 5 new learners after the fix. A Go produces no claims either: the V7 plan may *cite* the counts ("first tap clear for 9 of 10") and must *not* cite learning. Neither decision touches FSRS, mastery, rewards, receipts, the 8-key allowlist or any AI boundary.
- **中文** — Hold 会产出一份简短、按优先级排序的修复清单（记录表中严重度 3 的按钮名称与界面），并在修复后用 5 位新的学生重新执行第 2 节。Go 同样不产生任何声明：V7 计划可以*引用*计数（“10 位中有 9 位第一下点击清晰”），但绝不能引用学习效果。两种决定都不触及 FSRS、掌握度、奖励、回执、8 键白名单或任何 AI 边界。

---

## 7. Research boundaries, ethics and data handling · 研究边界、伦理与数据处理

- **EN** — **Consent first.** Guardian consent and learner assent for every learner; school approval and IRB / ethics review where required; teachers consent to being observed. A learner may stop at any time without a reason, and a stopped session is still recorded.
- **Zero PII by construction.** Session codes, animal seats and device codes are the only identifiers. No names, learner initials, class or school names, contacts, photos, screenshots, audio or video. Observation notes describe behaviour and button labels only. Page 6 content is never read, copied or photographed.
- **Data stays local.** Logs live on paper or one teacher-owned spreadsheet; the aggregation sheet (counts only) is the only artefact that leaves the room. Shred the paper and delete the spreadsheet after aggregation; never attach a log to an issue, pull request, chat or e-mail.
- **The app's boundaries are unchanged.** Zero AI requests, zero cloud accounts, the strict 8-key classroom receipt, seat isolation, the Turtle Seat guard, Page 6's on-device privacy and its contact-detail refusal. If any of these is observed failing, that is a Hold (Section 6).
- **Honest claims.** Report counts with the sample size ("6 of 8 learners"). Motivation signals (seals, lanterns, lit pages, Page 6) and learning signals (independent, delayed, transfer) stay separate; this protocol measures neither. No "engagement", "improvement" or "mastery" language in the write-up.
- **中文** — **同意优先。**每位学生都取得监护人同意和学习者认可；如需，取得学校批准与 IRB / 伦理审查；教师同意被观察。学习者可以随时退出，无需理由；停止的场次同样记录。
- **设计上零 PII。**场次编号、动物席位与设备编号是唯一的标识。不写姓名、学生姓名首字母、班级或学校名称、联系方式、照片、截图、音频或视频。观察笔记只描述行为与按钮名称。第 6 页的内容绝不阅读、复制或拍照。
- **数据留在本地。**记录表保存在纸上或教师自有的一份表格里；汇总表（只有计数）是唯一可以带出教室的产物。汇总之后碎掉纸张、删除表格；绝不要把记录表附在 Issue、Pull Request、聊天或邮件里。
- **应用边界不变。**零 AI 请求、零云端账号、严格的 8 键课堂回执、席位隔离、海龟席位防误删、第 6 页的设备内私密性与联系方式拒绝规则。若观察到任何一项失效，即为 Hold（第 6 节）。
- **诚实的表述。**报告计数并写明样本量（“8 位学生中有 6 位”）。动机信号（印章、灯笼、点亮的页、第 6 页）与学习信号（独立、延迟、迁移）分开；本协议两者都不测量。报告中不使用“参与度”“进步”或“掌握”之类的措辞。

---

## 8. Appendix: the observer's pocket card · 附录：观察者口袋卡

**Print, cut, keep in a pocket. · 打印、裁剪、放在口袋里。**

| · | EN | 中文 |
| --- | --- | --- |
| **Start · 开场** | "Use it however you like for ten minutes. I won't help. You can stop whenever you want." | “随便玩十分钟。我不会帮你。你随时可以停。” |
| **Hands · 双手** | Behind your back, under your legs, or holding the pen. Never on the screen. | 背在身后、压在腿下，或握着笔。绝不碰屏幕。 |
| **Five numbers · 五个数字** | S1 seconds · S2 C/N/M · S3 F/A/N · S4 A/E/N · S5 R/Rm/N | S1 秒数 · S2 被/注/错 · S3 自/看/未 · S4 写/探/未 · S5 回/提/未 |
| **One severity · 一个严重度** | 0 none · 1 hesitated · 2 glanced / asked once · 3 blocked | 0 无 · 1 犹豫 · 2 看人 / 问一次 · 3 阻塞 |
| **Stop at · 停止于** | 10:00, a learner who wants to stop, a privacy event. | 10:00，学生想停，隐私事件。 |
| **Never · 绝不** | Names, photos, quotes, leading questions, "tap here". | 姓名、拍照、引语、诱导性问题、“点这里”。 |
| **Write down · 记下** | Button labels and seconds, before the next learner. | 按钮名称与秒数，在下一位学生之前。 |

---

*Relationship to the pilot: run this protocol **after** a teacher has completed the 15-minute educator review and **before** a two-week class pilot (`docs/TEACHER_PILOT_HANDBOOK.md`). Its outputs are a Go / Hold decision and a friction list; the pilot's outputs are evidence counts. Neither is a learning claim. See `docs/M4_EVIDENCE_CALIBRATED_PILOT.md` for the research design behind the pilot and `docs/PRIVACY_AND_AI_SAFETY.md` for every privacy boundary this protocol relies on.*
*与试点的关系：在教师完成 15 分钟审核之后、开始两周班级试点（`docs/TEACHER_PILOT_HANDBOOK.md`）之前运行本协议。它的产出是 Go / Hold 决定与一份摩擦清单；试点的产出是证据计数。两者都不是学习效果的声明。试点背后的研究设计见 `docs/M4_EVIDENCE_CALIBRATED_PILOT.md`；本协议依赖的每一条隐私边界见 `docs/PRIVACY_AND_AI_SAFETY.md`。*

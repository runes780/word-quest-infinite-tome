# Word Quest TODO（执行清单）

## 2026-12-30 Living Tome V6 & 红队安全加固收官（分支 `feat/open-pedagogy-v5`）

> 蓝图见 [`docs/LIVING_TOME_V6/BLUEPRINT.md`](docs/LIVING_TOME_V6/BLUEPRINT.md)；以下只记录已落地的工程与合成数据验证结果，不宣称任何真实学生成效。

- [x] V6.0 Infinite Tome 暗黑/浅色视觉统一、`StorybookStage` 故事修复舞台、124/124 全量双语诊断错因覆盖（`--strict` 0 告警，`MAX_ADVISORY_SIGN_OFF_CEILING === 0`）、Bridge 轨英文优先错因偷看与 `/demo` `#418` SSR 水合修复
- [x] V6.1 绘本封面书架（`StorybookShelf` 离线 SVG 封面 + 动态迷雾/暖灯点亮）与 Lumi 一键续读主卡（`tomeContinuity.ts` + `ContinueTomeCard.tsx`）
- [x] V6.2 故事优先：答对瞬间展开当页英文故事段落与 44px 中文偷看（`StorybookStage.tsx`，作答前严格零透题）+ 全 30 页 137 个高亮词离线零惩罚点查双语词卡与单词朗读（`storyWordGlossary.ts` + `StoryParagraph.tsx`）
- [x] V6.3 建构主义第 6 页共创与自我朗读（`tomeMyPages.ts` + `MyStoryPageCard.tsx`，座位隔离、PII 拦截、`data-export-private`）+ 桌面随手翻阅器（`TomeChapterReaderModal.tsx`）
- [x] V6.4 自适应故事会话规划（`adaptiveSessionPlanner.ts`：首读作者序保真 + 复访遗忘曲线/ZPD 温和首题/目标交错 + 测量池零污染）、统一 30 页点亮口径（`tomeLibraryProgress.ts`）与 14 天多日合成对照仿真（`adaptiveCohortSimulation.ts` 接入 `npm run simulate:cohort`）
- [x] 家长与教师离线 2 分钟引导脚本（`educatorCoachingScripts.ts` + `CoachingIdeasCard.tsx` 接入 `ParentDashboard` 与 `FamilyLearningNoteModal`，零 AI、零 PII、固定浅色 AA 合规）
- [x] 红队深度审计与全项加固：P0-1（372 条人工错因 `causeTag` 全链路入 `learningEvents` 与课堂回执）、P0-2（评估沙盒真实海龟席位防误清二次确认）、P1-3/4/6/7/8（Mentor 防注入边界、输出/报错遥测脱敏限长、OpenRouter 流式空闲超时、隐私文档更新、测量事件零干扰）、P1-5/P2-1（小精灵 `distractor_trap` 与 `preposition_place_time` 分类统一 + 5 章课程语言精修）、P2-2/5/6（并发切席保护、`skillTag` 上限、导出 `style:url()` 剥离）
- [x] 全量文档与 `/project` V6 对齐 + Living Tome V6 端到端浏览器规范 `tests/browser/living-tome-v6.spec.ts` + 9 命令严格发布门禁全绿
- [x] 真正安静的儿童专注桌面 + 「我的典籍选集」全书阅读器与离线绘本纪念册：专注模式（仍默认关闭）下不再显示学习节奏（连续天数 / XP）卡，今日计划面板折叠为安静的远征邀请（保留「今日学习路径」名称与一个 ≥ 44px 按钮，零 Key 冷启动契约与浏览器流程不变）；页面点亮或写下第 6 页后出现 `open-tome-anthology` 按钮，打开只读、`data-export-private`、焦点陷阱、减少动效、AA 对比度的 `MyTomeAnthologyModal`，按章节展示全书（离线 SVG 场景 + 英文段落 + 第 6 页羽笔引文，绝不展示仍在薄雾中的书页）；「打印我的绘本纪念册」把仅含全书与本地隐私声明的专属干净打印容器交给 `openNodePrintView`（`tomeAnthology.ts` 纯函数：仅已点亮书页 + 第 6 页，零姓名、零分数，第 6 页二次 PII 复核）；浏览器规范 `tests/browser/living-tome-quiet-desk.spec.ts` 在 390px 明暗双主题锁定安静桌面顺序、选集对话框、真实打印弹窗内容、全页 axe（WCAG 2.1/2.2 AA）与零横向溢出（零 AI 请求）
- [x] V6.5 工具就绪（三道门禁本身仍由人工完成，不得用自动化替代）：造包工坊编辑器 `StudioItemEditor` 新增默认收起、只读的「Learner Preview / 学生端预览」（题型/目标徽标、不标答案的选项、提示/解析，以及可切换的琥珀色「Preview Repair Coaching / 预览错因提示」；固定浅色 AA 配色、零新增输入、零 `dark:` 工具类，`StudioItemEditor.test.tsx` 13 项含真调色板对比度扫描）；`docs/TEACHER_PILOT_HANDBOOK.md` 升级至 Living Tome V6（继续卡片、翻阅书页、点查词卡、第 6 页隐私边界、2 分钟引导脚本、海龟席位防误删、试点前确切清单）；新增 `docs/LIVING_TOME_V6/FIELD_OBSERVATION_PROTOCOL.md`（10 分钟无指导流程、5 个摩擦信号、真机离线 PWA + `speechSynthesis` 抽检矩阵、零 PII 记录表、Go / Hold 标准）
- [ ] **V6.5 人工门禁（不得用自动化替代）**：教师/教研逐题审核内置题目（`system-reviewed` → `educator-approved`）
- [ ] **V6.5 人工门禁**：iOS Safari 真机抽查（离线 PWA 安装、听音先行、逐句跟读、第 6 页自朗读）
- [ ] **V6.5 外部门禁**：经伦理审批（IRB）、监护人同意与学习者认可的真实学生 10 分钟无引导试点观察（按 `docs/LIVING_TOME_V6/FIELD_OBSERVATION_PROTOCOL.md` 执行，只记录场次编号）

## 2026-12-21 Open Pedagogy Standards V5 — S01–S06 收官（分支 `feat/open-pedagogy-v5`）

> 逐任务状态以 [`docs/OPEN_PEDAGOGY_V5/PROGRESS.json`](docs/OPEN_PEDAGOGY_V5/PROGRESS.json) 为准；以下只记录已落地的工程与合成数据验证结果，不宣称任何真实学生成效。

- [x] S01 开放 `.wqpack.json` v1 标准与 CLI 校验器：`schemas/wqpack.v1.schema.json`（Draft 2020-12）、`docs/WQPACK_SPEC.md`、`jsonSchemaSubset.ts`、`packValidatorReport.ts`（40 测试）、`scripts/validate-pack.mjs`（`npm run validate:pack -- --builtin --strict`：6/6 有效、0 硬错误、28/28 金印槽；最初的 33 条可选 `distractorFeedback` 建议项已于 V6 清零至 0/0）
- [x] S02 安全 CSV & Anki TSV 课程互通：`packInterop.ts`（RFC-4180 CSV + Anki 2.1.54+ TSV 导出/导入、OWASP 公式注入中和、零 PII 邮箱/手机号拦截、结构化防越权固定降级为 `practice · educator-edited`，42 测试）与 `PackInteropPanel.tsx`（接入 `EducatorPackStudio.tsx`）+ `WQPACK_SPEC.md` §15
- [x] S03 交互式合成评测沙箱：`evaluatorSandbox.ts` + `EvaluatorSandboxModal.tsx`（3 个零 PII 确定性合成角色严格隔离在 `seat-turtle`，绝不触碰 `seat-default`，全程 `SYNTHETIC DEMO DATA` 水印，班级热图合成回执强制 `dataOrigin: 'synthetic-simulation'`，支持 `/demo?sandbox=open` 一键直达）
- [x] S04 自动化隐私、标准与打包体积 CI 守卫：`budgetAudit.ts` + `scripts/audit-budgets.mjs`（`npm run audit:budgets`，5/5 审计项：零未批准外链/追踪器、严格 8 键回执白名单、`public/sw.js` 策略一致、内置 6 章 `.wqpack.json` v1 标准 + 28/28 槽位 + 建议项不退化上限、Next.js 静态 JS 体积预算）
- [x] S05 `/project` 公开页 V5 全面同步（中英双语 + `/demo?sandbox=open` CTA + 固定浅色 AA 合规，18/18 测试）与 `CONTRIBUTING.md` 社区 `.wqpack.json` 出题指南
- [x] S06 V5 真实浏览器规范 `tests/browser/open-pedagogy-v5.spec.ts`（390px、零 AI、Light + Dark 全页 axe）、全量文档同步与 9 命令终极发布门禁全绿
- [ ] **人工门禁（不得用自动化替代）**：教师/教研逐题审核内置题目（`system-reviewed` → `educator-approved`）
- [ ] **人工门禁**：iOS Safari 真机抽查（听音先行、逐句跟读、离线 PWA 安装运行）
- [ ] **外部门禁**：经伦理审批（IRB）、监护人同意与学习者认可的真实学生试点

## 2026-12-21 Classroom Ecosystem V4 — R01–R10 收官（分支 `feat/classroom-ecosystem-v4`）

> 逐任务状态以 [`docs/CLASSROOM_V4/PROGRESS.json`](docs/CLASSROOM_V4/PROGRESS.json) 为准；以下只记录已落地的工程结果，不宣称任何真实学生成效。

- [x] R01 离线优先 PWA：`src/app/manifest.ts`、手绘 SVG 图标、`public/sw.js`（只缓存同源 GET，绝不缓存 `/api/*`、带凭证或含敏感查询串的 URL）、`pwaPolicy.ts`（99 条测试执行真实 worker）、`useOfflineReadiness.ts`、学习桌 `OfflineStatusBadge`
- [x] R02 零服务器分享链接与离线二维码：`packShareBundle.ts`（`b:` 引用与 `u:` / `z:` raw-DEFLATE 压缩包，经 `parseUnitPackJson` 校验）、纯 TS 的 ISO/IEC 18004 V1–V40 `qrSvg.ts`、`PackSharePanel`、练习单二维码印章、`/demo#wqpack=` 接收端
- [x] R03 教师签字确认：`educatorSignOff.ts`（内置题全部可签署：R03 时 84 道，R05 扩至 124 道；零 PII、3 阻断 + 2 建议、全题通过才算 `educator-approved`）与 `EducatorSignOffModal.tsx`
- [x] R04 六个匿名本地席位：`seatProfiles.ts`（零自由文本）、`schema.ts` 透明 Dexie 代理（零 schema 版本升级）、按席位隔离的 `localStorage` 键、`SeatSwitcher`（确认后只重置当前席位）
- [x] R05 衔接轨第 5、6 章与故事书架轨道筛选（6 章 / 124 题 / 30 页；28 / 28 金印槽位不变；见下节）
- [x] R06 零密钥“从短文起草”助手：`passagePackDrafter.ts`（4 种题型、防泄露与签字门控、邮箱 / 电话隐私检测、2 条合成样例）与 `PassageDraftPanel.tsx`
- [x] R07 四周纵向摘要与可打印《家庭学习单》：`longitudinalTrajectory.ts`（4 个滚动 7 天桶、3 次作答小样本下限、独立性趋势、24 小时 / 7 天保持、捣蛋鬼时间线、匿名席位标签允许列表）+ `LongitudinalDigestCard` + `FamilyLearningNoteModal`
- [x] R08 Tailwind v4 `.dark` 自定义变体修复（固定浅色孤岛）、舒适阅读模式、四种题型的受保护键盘快捷键
- [x] R09 IRB 就绪的匿名队列导出：`researchCohortExport.ts`（17 列允许列表、两级 `>= 3` 小样本抑制、CSV 公式注入中和、JSONL 来源标记）、`ClassroomSummaryPanel` 的 CSV / JSONL 按钮、`npm run simulate:cohort`（300 次运行 / 0 死锁 / 28 / 28）
- [x] R10 浏览器规范 `tests/browser/classroom-ecosystem-v4.spec.ts`（5 条流程，390px，零 AI 请求，每屏整页 axe：视口撑到页面 / 面板完整高度，且“已测量但记为 incomplete”的比值视为失败）
- [x] R10 审计修复（每处配聚焦单元测试）：设置对话框的控件命名（`select-name`）；Seat Switcher 的 `aria-label`（WCAG 2.5.3）；面板 KPI 卡片 / 侧栏 / 推荐行按钮的 `aria-label`（WCAG 2.5.3）；**固定浅色孤岛在深色主题下泄漏**（`[data-light-surface]` 重新声明 Tailwind `--color-*` 别名，`globals.structure.test.ts` 与 `@theme` 逐项对齐）；状态墨色 600 → 700 档（`dashboardToneContrast.test.ts` 用真实调色板重算）；“已通过”胶囊 → `emerald-800`；取消勾选的行不再 `opacity-70`
- [x] R10 文档同步：`README.md`、`ROADMAP.md`、`TODO.md`、`CHANGELOG.md`、`docs/TEACHER_PILOT_HANDBOOK.md`
- [x] R10 最终 7 命令门禁：lint 0 / 0；Jest 162 套件 / 2681 测试；`test:eval` 5；`test:sim` 74；`simulate:cohort` PASS；build 0 警告；E2E 25 通过
- [ ] **人工门禁（不得用自动化替代）**：教师/教研逐题审核内置题目（`system-reviewed` → `educator-approved`）
- [ ] **人工门禁**：iOS Safari 真机抽查（听音先行、逐句跟读、添加到主屏幕后离线运行）
- [ ] **外部门禁**：经伦理审批（IRB）、监护人同意与学习者认可的真实学生试点

## 2026-12-20 Classroom Ecosystem V4 — R05 课程阶梯扩展（分支 `feat/classroom-ecosystem-v4`）

> 逐任务状态以 [`docs/CLASSROOM_V4/PROGRESS.json`](docs/CLASSROOM_V4/PROGRESS.json) 为准；以下只记录已落地的工程结果，不宣称任何真实学生成效。

- [x] R05 第 5 章《云桥气象站》（`starter-cloudbridge-weather`，`gradeBand: 'bridge'`，20 题 = 14 练习 + 6 测量；`fly → flew`、`know → knew`、`keep → kept`、`tell → told` 与 `flied / knowed / keeped / telled` 陷阱；`clock-thief`、`IRREGULAR_PAST_HINT`、不规则 Spot & Fix 全部 `allowFreeInput`；每个错误选项双语辅导；介词 Spot & Fix 不带 `clueIndex`，Time-Lens 不出现；5 页插图故事 + 5 个离线 SVG 场景）
- [x] R05 第 6 章《遗忘信件档案馆》（`starter-forgotten-letters`，`gradeBand: 'bridge'`，20 题 = 14 练习 + 6 测量；`send → sent`、`bring → brought` 与 `sended / bringed` 陷阱；跨从句代词 `They` 与指物代词 `It`；三句阅读细节 / 推断段落；5 页插图故事 + 5 个离线 SVG 场景）
- [x] R05 注册与轨道元数据：`CurriculumTrack`、`StarterPackMeta.track`、`STARTER_UNIT_PACKS` 扩至 6 章 124 题；`STORY_CHAPTERS` 扩至 30 页 / 30 个场景
- [x] R05 故事书架轨道筛选（`All (5)` / `Foundations (Ch 2–4)` / `Bridge (Ch 5–6)`，44px、`aria-pressed`、`role="group"`）与双语轨道标签；`translations.ts` 文案 EN/ZH 键对齐（“Six built-in story chapters” / “内置六章故事课程包”）
- [x] R05 全仓测试与规范同步（6 章 / 124 题 / 30 页），新增 `StorybookShelf.test.tsx`；不变量套件 124 题 × 992 单元格 / 600 压力会话；`educatorSignOff` 124 题全部可签署；`test:sim` 6 包 × 500 种子

## 2026-12-16 Pedagogy & Mastery V3 — Wave 1–4（Q01–Q12，分支 `feat/pedagogy-mastery-v3`）

> 逐任务状态以 [`docs/PEDAGOGY_V3/PROGRESS.json`](docs/PEDAGOGY_V3/PROGRESS.json) 为准；以下只记录已落地的工程结果，不宣称任何真实学生成效。Q01–Q12 工程全部完成；仍开放的是人工/外部门禁（见本节末尾）。

- [x] Q01 跨包记忆回响（24h / 7d）解析器 `retentionProbeResolver.ts` + `learningRunAdapter` 多包测量节点支持；`summarizeOfflineMeasurementCoverage()` 审计出前三章缺失的 13 个离线测量槽位
- [x] Q02 第 4 章《不规则动词灯笼集市》（`starter-lantern-market`，25 题 = 12 练习 + 13 测量；`make / write / buy / come` 四个变形动词与 `maked / writed / buyed / comed` 陷阱；5 页插图故事 + 5 个离线 SVG 场景）：四章共 84 题 / 20 页，七大目标的 practice / day-1 / day-7 / transfer 离线金印矩阵补全（`complete: true`、`missingSlots: []`）；不变量套件扩至 84 题 × 672 个策略单元格 / 400 次压力会话，四包 500 种子模拟
- [x] Q03 学习桌“记忆回声已就绪”卡片 `MemoryEchoCard.tsx`（儿童专注与完整模式均可见，双语标明两个阶段与技能，写明不发 AI 请求，一键进入零支架 `delayed-probe`）+ `SRSDashboard.tsx` 改造为记忆回声 + FSRS 复习统一中心（WCAG AA、Escape 与焦点陷阱、减少动效）
- [x] Q04 取消 60 秒倒计时与自动跳题：`dailyWarmup.ts` 按日期种子确定性生成六题“每日热身与记忆任务”，到期的记忆回声优先；只能由学生自己点“下一题”前进；记忆回声不提供提示，答对记 `delayed-independent`；看过提示的练习题如实记 `supported`；每条记录带已审核题目的目标、题族与 `reviewerStatus`
- [x] Q05 双语捣蛋鬼档案 `gremlinCasebook.ts` + `MistakeNotebook.tsx`：按已审核题干精确匹配 → 记录自身信号 → `general` 兜底，把每道错题归到对应捣蛋鬼名下，按最新排序，每组附中英双语策略提示；“反击练习”只用已审核题目（先当前章、再全部内置章），零 AI；绝不输出 `Option 1` 占位；回放剥离测量字段（复习不是新证据）
- [x] Q06 故事页逐句跟读：20 个内联 SVG 场景抽到 `StorySceneArt.tsx`；“逐句跟读本页”逐句高亮朗读，“1× 正常语速 / 0.75× 慢速故事”，逐页“我大声读过了”自检；不计分、不存证据；无语音引擎时按钮置灰并提示“什么都不会失去”（零惩罚）
- [x] Q07 造包工坊“测量就绪矩阵” `StudioCoverageMatrix.tsx` + `studioCoverage.ts`：全部委托 `summarizeOfflineMeasurementCoverage()`，与解析器审计永不分歧；“本章 / 完整 4 章库”切换、7 × 4 语义表格（键盘可滚动区域）、如实徽章、分章明细与一键“查看该章”；只统计已审核题目，绝不是学生成绩
- [x] Q08 `gameStore.ts` 拆分（1421 → 410 行）为叶子 `types.ts` + `achievementBridge` / `answerPersistence` / `answerSubmission` / `sessionLifecycle`，严格无环自顶向下，微任务时序精确，导出 100% 对齐
- [x] Q09 `MissionReport.tsx` 拆分（926 → 275 行）为 `missionReportLogic.ts` + 5 个模块化报告卡，25 个场景下渲染 DOM 字节一致
- [x] Q10 公开 `/project` 展示页中英双语对齐 V3 事实（四种机制、策略工具包、六只捣蛋鬼、四章 / 84 题 / 28 个离线金印槽位、严格 8 键回执白名单、诚实“概念插画”标注、研究边界），WCAG AA 对比度、44px CTA、减少动效
- [x] Q11 `pedagogyInvariants.test.ts` 47 → 60 条（57 条 practice → day-1 → day-7 → 金印全程、730 次每日热身队列、六捣蛋鬼分类 + 500 条记录模糊测试、20 页跟读、8 键回执白名单）；`learningRunSimulation.test.ts` 28 → 52 条（四包跨包测量、每包 500 种子）；`gremlinCasebook.ts` 加固损坏的占位 `correctAnswer`
- [x] Q12 真实浏览器规范 `tests/browser/pedagogy-mastery-v3.spec.ts`（5 条流程，390px，零 AI 请求，每屏全页 axe + 零横向溢出）；规范发现并修复 9 处真实问题（每日热身与复习中心对话框在手机上被固定齿轮遮挡、金印墨色对比度、会话按上下文行而非章节命名、陷阱提示触达不到带选项的记录、捣蛋鬼字符对比度、`/project` 390px 横向滚动、`<ul>` 内非 `<li>` 子元素、语言切换按钮名称缺可见文本），每处均配聚焦单元测试；全量门禁还发现 V2 规范里一处过期断言（造包工坊章节胶囊仍按 3 个计数，Q02 已扩为 4 个；现断言 4 个并点名第 4 章）；文档同步；6 命令发布门禁全绿：lint 0/0 · 140 套件 / 1871 测试 · eval 5 · sim 52 · build 0 警告 · e2e 20（6 个文件，含 5 条 V3 流程）

仍开放的人工/外部门禁（不由自动化测试关闭）：

- [ ] 教师审核：把内置题目从 `system-reviewed` 升为 `educator-approved`
- [ ] iOS Safari 真机抽查：听音先行与逐句跟读
- [ ] 经伦理审批（IRB）与家长知情同意的真实学生试点——在此之前不宣称任何实测学习收益

## 2026-12-09 Pedagogy & Joy V2 — Wave 2 + Wave 3（P10–P18，分支 `feat/pedagogy-joy-v2`）

- [x] P10 句型搭建干扰块（trap tiles，取自同构造题的已辅导错项，L2 起隐藏）+ 排雷修复 L0 自由产出输入（`allowFreeInput`，“显示选项”如实记为线索）
- [x] P11 两本课程故事包（第 2 章《月光植物天文台》、第 3 章《低语海港地图集》）与故事书架：三章 59 题、15 页插图故事，零 Key 即玩
- [x] P12 成人三问卡片“策略独立性 / 双题迁移”分析（纯函数、仅计数；回执白名单未变）
- [x] P13 造包工坊实时题目/干扰项编辑器（题干泄露即时拦截、阻止保存）+ 可打印课堂练习单（答案页默认关闭、单独成页）
- [x] P14 拆分 `ParentDashboard`（2730 → 1147 行）与 `InputSection`（1260 → 495 行）为领域模块
- [x] P15 拆分 `src/db/db.ts`（2610 → 51 行）为 `schema.ts` + 4 个仓储模块（字节等价、无环）
- [x] P16 iOS/WebKit TTS 韧性与听音先行零惩罚回退（无引擎 / 出错 / 停滞时自动显示文字，不计为线索）
- [x] P17 跨包教学不变量套件（47 条测试：三章 59 题、472 个策略单元格、300 次双题压力会话、56 条变异规则）+ 三包 500 种子模拟
- [x] P18 双语教师试点手册 `docs/TEACHER_PILOT_HANDBOOK.md`、浏览器规范第 5 条流程（实时编辑 + 练习单 + 零惩罚音频回退 + 策略独立性）、文档同步与回执“9 字段 → 8 字段”勘误、6 命令门禁全绿（lint 0/0 · 122 套件 / 1316 测试 · eval 5 · sim 22 · build 0 警告 · e2e 15）
  - 规范顺带发现并修复：可打印练习单的滚动预览区在手机宽度下无法用键盘聚焦（axe `scrollable-region-focusable`，严重级）
- [ ] 人工/外部门禁（保持开放，不得用自动化测试替代）：
  - 教师/教研逐题审核内置三章题目，把 `system-reviewed` 升为 `educator-approved`（手册第 2 节，约 15 分钟）
  - iOS Safari 真机听音先行抽查（自动化已覆盖无引擎 / 出错 / 停滞的回退路径）
  - 经监护人同意、学习者认可与（如适用的）伦理审批的真实学生试点

> 对应设计：`docs/PEDAGOGY_JOY_V2/BLUEPRINT.md`；进度账本：`docs/PEDAGOGY_JOY_V2/PROGRESS.json`；试点手册：`docs/TEACHER_PILOT_HANDBOOK.md`
> 研究边界：以上为经合成数据与自动化验证的工程改动，**不宣称真实学生实测收益**

## 2026-12-08 Pedagogy & Joy V2 — Wave 1（P01–P09，分支 `feat/pedagogy-joy-v2`）

- [x] P01 银印章公平规则（两道**不同**题目的独立回忆，或独立 + 完成修复）+ 可交互双语反捣蛋鬼手册
- [x] P02 不规则过去式（`go -> went`、`see -> saw`）与 Clock-Thief 反过度概括文案；黄金包 20 → 23 题
- [x] P03 诊断性干扰项反馈契约（白名单净化 + 完整性守卫）与琥珀修复抽屉辅导
- [x] P04 双题延迟会话内修复引擎（Twin Verification Check：仅练习题、隔两页、固定锚定、每会话上限 2）
- [x] P05 M2 语言策略工具纯引擎（时间放大镜 / 主语连线器 / 排雷透镜 / 语感朗读器 + 防泄露守卫 + 最多 3 个）
- [x] P06 策略袋 UI 与诚实遥测（`strategyUsed` + `hintUsed` → 证据一律 `supported`；独立策略通关表扬）
- [x] P07 修复的故事书章节阅读器（5 页内联 SVG 插图、≥ 44px 页签、中文窥读、TTS、`data-export-private`）
- [x] P08 儿童专注模式、故事书修复 HUD、反捣蛋鬼反击练习、全页 WCAG AA 对比度（axe 门禁从分支界面扩展到全页）
- [x] P09 真实浏览器 E2E 规范 `tests/browser/pedagogy-joy-v2.spec.ts`（两条流程，390px，零 AI 请求，全页 axe，零横向溢出）、文档同步、6 命令门禁全绿（lint 0/0 · 115 套件 / 1051 测试 · eval 5 · sim 3 · build 0 警告 · e2e 12）
  - 规范顺带发现并修复：修复轮误报“独立策略通关”（抽屉刚打印过答案）；听音先行“显示原文”按钮悬空 `aria-controls`（关键级 axe 违规，旧门禁从未扫描过听音页）
  - 已固定的行为：策略工具与成功修复都会让现有支架把下一道同目标题诚实地提到支架级别 2（`supported`）
- [x] Wave 2（P10–P15）/ Wave 3（P16–P18）工程已完成：见上方“2026-12-09”一节；范围见 `docs/PEDAGOGY_JOY_V2/BLUEPRINT.md`，状态见 `docs/PEDAGOGY_JOY_V2/PROGRESS.json`
- [ ] 教师/教研人工审核内置三章题目与文案；“策略独立性 / 双题迁移”只作为试点研究假设，不得用自动化测试替代

> 对应设计：`docs/PEDAGOGY_JOY_V2/BLUEPRINT.md`；进度账本：`docs/PEDAGOGY_JOY_V2/PROGRESS.json`
> 研究边界：以上为经合成数据与自动化验证的工程改动，**不宣称真实学生实测收益**

## 2026-12-02 EdTech Joy Studio（T01–T14，分支 `feat/edtech-joy-studio`）

- [x] T01 受控题库语法题干去泄露（基式/线索替代答案）+ 反泄露回归测试
- [x] T02 四种结构化交互 payload 与严格校验/净化器
- [x] T03–T05 寻证高亮 / 排雷修复 / 组句 / 听音先行组件，全部走既有证据管线
- [x] T06 书灵 Lumi 与 6 个捣蛋鬼注册表
- [x] T07 故事书页进度条、Lumi/Gremlin 集成、翡翠/琥珀反馈抽屉
- [x] T08 蜿蜒远征小径、证据诚实的 Story Codex、灯笼日历
- [x] T09 `.wqpack.json` v1 校验器与转换器（任务契约锁定已审核目标）
- [x] T10 黄金小学高段单元包（20 题、4 种机制）与包感知远征适配器
- [x] T11 造包工坊与学生零 Key 导入
- [x] T12 隐私安全课堂回执与班级热力图
- [x] T13 成人三问卡片与家长面板标签页
- [x] T14 Playwright 全链路 E2E、文档同步、6 命令门禁
- [x] 后续 #38：答错→同机制修复、题干推断按题型域约束、会话内按内容家族去重、axe 可访问性门禁（375/390px）
- [x] 后续 #39：预渲染语言与构建机 locale 解耦（#418）、修复火花接线、捣蛋鬼徽章走注册表、契约表去重
- [ ] 教师/教研人工审核黄金包，把 `system-reviewed` 升为 `educator-approved` 后再进课堂
- [ ] Firefox / WebKit 至少跑核心流程；iOS Safari 真机验收听音先行
- [ ] 教师主导的小规模先导研究（印章/灯笼为动机指标，delayed/transfer 为学习指标分开报告）

> 对应设计：`docs/GLM_EXECUTION_PACK/00_MASTER_BLUEPRINT.md`、`01_GAMIFICATION_AND_JOY_DESIGN.md`；进度账本：`PROGRESS.json`
> 研究边界：以上为经合成数据与自动化验证的工程改动，**不宣称真实学生实测收益**

## 2026-07-27 Epic Evolution — Evidence Expedition M1

- [x] 完成仓库、分支、PR、代码路径与完整基线审计
- [x] 完成教育系统、学习科学与 roguelite 机制研究日志
- [x] 比较四种产品方向并选择“分支证据远征”
- [x] 建立纯 TypeScript、可播种、三阶段运行状态机
- [x] 接入本地计划、受审内容、学习事件与诚实证据摘要
- [x] 答错不扣生命/金币，并保留即时修复与下一阶段修复路线
- [x] 建立 24 小时、版本化、身份最小化的本地运行快照
- [x] 增加 500 种子无死锁/时长/修复/迁移门禁模拟
- [x] 增加 390px 完整浏览器流程与无横向溢出检查
- [x] 移除构建时 Google 字体网络依赖
- [x] 完成全部发布门禁并记录最终结果
- [ ] 成人可用性与辅助功能走查（不等同于真实学习效果研究）
- [ ] M2 前先验证策略选择是否真实影响学习行为，而非装饰性菜单

> 对应路线图：`ROADMAP.md`  
> 基线日期：2026-07-27
> 维护规则：完成即勾选，延期需写原因

## 2026-07-15 质量与隐私收尾

- [x] 审阅并加固 PR #12 的 plan/generate/critique 降级与确定性质量门
- [x] 新增 Playwright 浏览器 E2E 并接入 CI
- [x] 修复普通任务被无尽波次扩展、无法到达报告页的问题
- [x] 完成学习数据与报告导出隐私威胁模型
- [x] 导出报告仅保留聚合证据与受控目标分类
- [x] 建立公开安全的合成学习夹具
- [x] 建立 7 轴生成内容评测基线并保留人工复核
- [x] 拦截答案键冲突与明确不适龄内容
- [x] PR #12 合并后建立下一阶段独立 PR：`gameStore` 领域切片

---

## 本周优先（2026-02-09 ~ 2026-02-16）

- [x] 建立 mastery 状态机字段与迁移脚本（new/learning/consolidated/mastered）
- [x] 把题目排序逻辑从 `accuracy` 升级为 `mastery + FSRS + recent mistakes`
- [x] 导师触发策略加入“重复错因”与“高风险到期卡”判断
- [x] 为 mastery 升级事件增加奖励和可视化反馈
- [x] 为 battle/srs/daily 三入口补齐统一回归测试
- [x] 家长面板新增“连续高强度干预预警”（基于定向复习连续低正确率）

---

## Phase 0（已完成）

- [x] 统一题目协议与运行时兜底（`questionMode` / `correctAnswer` / `skillTag` / `difficulty`）
- [x] 修复 typing/fill-blank 的 `wrongAnswer undefined` 污染
- [x] 增加 `learningEvents` 表并接入 battle/srs/daily
- [x] `updatePlayerProfile` 支持原子增量与 mastery delta
- [x] OpenRouter 限速改为全局共享调度
- [x] 成就弹窗链路接线完成
- [x] OCR 文案改为演示模式说明

---

## Phase 1：学习效果强化（2026-02-09 ~ 2026-02-23）

### 数据与算法
- [x] 新增 mastery 聚合任务（按日或按会话）
- [x] 定义 mastery 迁移规则（升/降级阈值）
- [x] 引入低样本平滑，避免 mastery 抖动
- [x] 题目调度加入 mastery 权重

### 导师干预
- [x] 触发条件支持：高难技能错误
- [x] 触发条件支持：重复错因（近 N 次）
- [x] 触发条件支持：FSRS 高风险卡错误
- [x] 导师输出新增“错因标签 + 下一步行动”

### 验收
- [x] 题型分布抽样 100 题符合 50/30/20
- [ ] 重复错因率较基线下降 >= 20%（已接入 7/14/30 天基线对比 + 自动达标判定）
- [x] 新增测试：mastery 迁移与排序结果稳定
- [x] 新增测试：连续低正确率可触发高强度预警策略

---

## Phase 2：任务线与动机深化（2026-02-24 ~ 2026-03-20）

### 任务线系统
- [x] 设计任务实体（目标/进度/期限/奖励/证据）
- [x] 任务线 UI（主线 + 每日）
- [x] 任务进度自动消费 `learningEvents`

### 每日挑战与奖励重构
- [x] 每日挑战接入任务线
- [x] 降低随机奖励占比（保底策略）
- [x] 增加“弱点突破奖励”“复习完成奖励”
- [x] 验收指标看板接入（参与率/任务完成率/次日留存，含对比窗口）

### 验收
- [ ] 每日挑战参与率提升 >= 15%
- [ ] 任务完成率 >= 60%
- [ ] 次日留存提升 >= 5%

---

## Phase 3：家校协同与可解释性（2026-03-21 ~ 2026-04-10）

### 建议引擎
- [x] 生成“今晚复习计划”建议卡（技能、题量、时长）
- [x] 建议优先级策略（紧急/重要/可选）
- [x] 建议执行后回写执行结果

### 证据链与报告
- [x] 每条建议绑定错题证据
- [x] 每条建议绑定 FSRS 到期证据
- [x] 面板增加 7/14/30 天对比
- [x] 导出报告新增“计划 vs 完成”

### 验收
- [ ] 家长面板周活提升 >= 20%（已接入周活事件采集 + 自动达标判定）
- [ ] 建议执行率 >= 40%（已接入执行率目标卡 + 自动达标判定）

---

## Phase 4：规模化基础（2026-04-11 ~ 2026-05-15）

### 架构与质量
- [x] `gameStore` 第一阶段拆分：抽离 `questionFlow` 与 `revengeQueue` 模块
- [x] `BattleInterface` 第一阶段拆分：抽离 `BattleScene` 与 `BattleQuestionPanel`
- [x] `BattleInterface` 第二阶段拆分：抽离 `useEndlessWave`（无尽波次生成/缓存/回退）
- [x] `BattleInterface` 第三阶段拆分：抽离 `BattleHud`（血量/XP/金币/遗物/知识卡状态）
- [x] `gameStore` 第二阶段拆分：抽离 `economyRewards`（relic/奖励/成长计算）
- [x] `gameStore` 第三阶段拆分：抽离 `sessionRecovery`（存档保存/恢复/清理）
- [x] `gameStore` 第四阶段拆分：抽离 `combatResolution`（答题战斗结算纯逻辑）
- [x] `gameStore` 按领域拆分（learning/combat/economy 状态与领域内动作；跨域流程保留编排层）
- [x] 建立统一 AI Provider 适配接口，并增加 OpenAI Responses API 维护者实验选项（`store=false`、合成请求测试、本地回退）
- [x] 扩展生成内容离线评测矩阵（叙事/步骤/说明材料，easy/medium/hard，七轴正反例与趋势对比）
- [x] 增加 IndexedDB 全表版本化备份/原子恢复（隐私确认、v13→v14 兼容、未来/损坏文件写前拒绝）
- [x] 增加报告导出可见隐私契约与逐次确认（图片/打印统一，取消不导出且不记录事件）
- [x] 升级并收紧 GitHub Actions（Node 24 LTS、不可变 SHA、只读权限、并发取消、超时、显式评测门禁）
- [x] `BattleInterface` 完成答题编排、战斗反馈、库存/通知子模块拆分（524→277 行，定时器卸载清理与聚焦测试）
- [x] 缩小 `gameStore` 跨域编排层：统一 answer→learningEvent/FSRS/mastery/mistake 证据契约并增加 store 集成一致性测试（1146→1048 行）
- [x] 建立学习主流程浏览器 E2E（provider fallback -> mission -> battle -> report -> persistence -> srs）
- [x] 增加数据一致性巡检（events/profile/dashboard）

### 性能与稳定性
- [x] 离线缓存策略评估（容量与淘汰）
- [x] API 失败重试与限速监控指标落库
- [x] 会话恢复成功率监控

### 验收
- [x] 主流程 E2E 全绿
- [ ] 无 429 风暴
- [ ] 会话恢复成功率达标

---

## 研发治理（持续项）

### 学习科学与体验 M0（2026-07-15）

- [x] 移除无 API Key 首次进入的强制设置弹窗
- [x] 提供明确的本地合成练习主入口，并将 AI 连接标为可选增强
- [x] 解释今日路径使用本机学习证据且允许改选
- [x] 修复移动端任务切换与答题反馈可见位置
- [x] 为战斗反馈、语音输入、商店与设置补齐状态播报和可访问名称
- [x] 让 Framer Motion 与 CSS 动画尊重 reduced-motion
- [x] M1：元认知把握度字段、差异化反馈、聚合摘要、备份兼容和一致性测试（不参与分数/FSRS/mastery）
- [x] M2：基于到期复习、补救与迁移的学习进步奖励、解释性反馈、三层防刷与聚合证据
- [x] M3：支架淡出与迁移闭环（提示一致性、两次同级无提示成功门槛、受控迁移、补救限流、可解释反馈与聚合报告）
- [x] M4：Objective Registry v2、证据强度契约、24h/7d 保持、新语境迁移、受控等价题包与先修规划
- [x] M4：成人内容审核队列、v15 数据迁移/备份兼容、低样本隐藏、证据校准奖励与非惩罚性活跃学习日
- [x] M4：合成材料教师走查协议、预注册主要指标、隐私/同意/退出/停止规则与真实试点研究边界
- [ ] 经适用审查与真实知情同意后执行学习者可行性试点（外部依赖，禁止用合成数据替代）

- [ ] 所有新功能必须附带验收指标
- [ ] 所有数据字段变更必须补迁移与回归
- [ ] 每周固定更新 `ROADMAP.md` 与本 TODO
- [ ] 发布前执行：`npm run lint` + `npm test` + `npm run build` + `npm run test:e2e`

# Word Quest: Infinite Tome 路线图（2026）

> **2026-07-27 更新：** 本文件保留早期路线图与历史指标。当前依赖驱动的产品演进路线以 [`docs/EPIC_EVOLUTION/MILESTONE_ROADMAP.md`](docs/EPIC_EVOLUTION/MILESTONE_ROADMAP.md) 为准；产品方向、游戏系统、架构和决策依据见 [`docs/EPIC_EVOLUTION/`](docs/EPIC_EVOLUTION/)。
>
> **2026-12-09 更新：** Pedagogy & Joy V2（P01–P18，Wave 1–3）已在 `feat/pedagogy-joy-v2` 完成工程实现并通过 6 命令发布门禁（最终数字见下文“2026-12 Pedagogy & Joy V2”一节）。仍未关闭的是人工/外部门禁：教师把内置题目从 `system-reviewed` 升为 `educator-approved`、iOS Safari 真机听音抽查、以及经伦理审批的真实学生试点。范围与不变量以 [`docs/PEDAGOGY_JOY_V2/BLUEPRINT.md`](docs/PEDAGOGY_JOY_V2/BLUEPRINT.md) 为准，逐任务状态以 [`docs/PEDAGOGY_JOY_V2/PROGRESS.json`](docs/PEDAGOGY_JOY_V2/PROGRESS.json) 为准；教师两周零云试点手册见 [`docs/TEACHER_PILOT_HANDBOOK.md`](docs/TEACHER_PILOT_HANDBOOK.md)。
>
> **2026-12-16 更新：** Pedagogy & Mastery V3 的 Q01–Q12 已在 `feat/pedagogy-mastery-v3` 完成工程实现并通过 6 命令发布门禁（最终数字见下文“2026-12 Pedagogy & Mastery V3”一节；蓝图与逐任务台账：[`docs/PEDAGOGY_V3/BLUEPRINT.md`](docs/PEDAGOGY_V3/BLUEPRINT.md)、[`docs/PEDAGOGY_V3/PROGRESS.json`](docs/PEDAGOGY_V3/PROGRESS.json)；V3 → V5 总览见 [`docs/GRAND_ROADMAP_V3_V5.md`](docs/GRAND_ROADMAP_V3_V5.md)）。内置零 Key 题库为四章 84 题 / 20 页插图故事，七大目标各自的 practice / day-1 / day-7 / transfer 离线金印矩阵补全（`summarizeOfflineMeasurementCoverage().complete === true`）；学习桌面新增“记忆回声已就绪”卡片、不限时的每日热身、双语捣蛋鬼档案与故事页逐句跟读，造包工坊新增测量就绪矩阵，公开页面对齐 V3 事实。这些仍是工程与合成内容层面的验证：人工/外部门禁（教师审核、iOS 真机抽查、伦理审批试点）继续开放，不宣称任何真实学生成效。
>
> **2026-12-30 更新：** Living Tome V6（V6.1–V6.4 + 体验闭环 + 活绘本点查词卡 + 离线 2 分钟家长/教师引导脚本 + 安静专注桌面与可打印典籍选集 + 深度红队安全与课程精修）已在 `feat/open-pedagogy-v5` 完成工程实现（蓝图：[`docs/LIVING_TOME_V6/BLUEPRINT.md`](docs/LIVING_TOME_V6/BLUEPRINT.md)）。核心升级包括：6 章 124/124 题全量双语诊断错因覆盖（`validate:pack --builtin --strict` 0 失败 / 0 建议告警）、带动态迷雾/暖灯封面的全书 30 页点亮模型、答对按节拍逐句展开当页故事与 137 个高亮词离线双语点查词卡、私密不打分第 6 页共创与自朗读 + 学习桌随手翻阅器（`TomeChapterReaderModal`）+ 可打印绘本纪念册（`MyTomeAnthologyModal`）、首读保真/复访自适应会话规划与 14 天确定性多日队列对照仿真（`simulate:cohort`）、家长面板与家庭便条 2 分钟离线引导脚本，以及红队 P0/P1 安全加固（372 条错因 `causeTag` 全链路入事件与回执、评估沙盒海龟席位真实数据防误清、Mentor 提示词不可信边界与 OpenRouter 流式空闲超时保护）。以上仍为合成数据与自动化验证层面的工程结果，**不宣称真实学生学习成效**；V6.5 人工/外部门禁（教师逐题签核、iOS Safari 真机抽查、伦理审批真实试点）继续开放。V6.5 的观察工具已就绪：`docs/LIVING_TOME_V6/FIELD_OBSERVATION_PROTOCOL.md`（10 分钟无指导流程 + 5 个摩擦信号 + 真机离线 PWA / `speechSynthesis` 抽检矩阵 + 零 PII 记录表 + Go / Hold 标准）、升级至 V6 的 `docs/TEACHER_PILOT_HANDBOOK.md`，以及造包工坊编辑器里默认收起、只读的「Learner Preview / 学生端预览」；门禁本身仍待人工完成。
>
> **2026-12-21 更新：** Classroom Ecosystem V4（R01–R10，`feat/classroom-ecosystem-v4` @ `3a3ba2a`）与 Open Pedagogy Standards V5（S01–S06，`feat/open-pedagogy-v5`）全部完成工程实现并通过 9 命令终极发布门禁（蓝图与逐任务台账：[`docs/CLASSROOM_V4/`](docs/CLASSROOM_V4/)、[`docs/OPEN_PEDAGOGY_V5/`](docs/OPEN_PEDAGOGY_V5/)）。V5 交付开放 `.wqpack.json` v1 JSON Schema + 规范 + `npm run validate:pack` CLI、Educator Studio 安全 RFC-4180 CSV / Anki TSV 双向互通（防越权降级 + PII 拦截）、隔离在海龟席位的交互式合成评测沙箱（`/demo?sandbox=open`，3 个零 PII 合成角色）、`npm run audit:budgets` 自动化隐私/标准/打包体积 CI 守卫、`/project` V5 展示页与 `CONTRIBUTING.md` 社区出题指南，以及 V5 真实浏览器 E2E。人工/外部门禁（教师逐题签核 `system-reviewed` → `educator-approved`、iOS Safari 真机抽查、经 IRB 与监护人同意的真实学生试点）继续开放，不宣称任何实测学生学习收益。
>
> **2026-12-20 更新：** Classroom Ecosystem V4 的 R05（课程阶梯扩展）已在 `feat/classroom-ecosystem-v4` 完成工程实现：新增初中衔接轨道两章——第 5 章《云桥气象站》（`starter-cloudbridge-weather`）与第 6 章《遗忘信件档案馆》（`starter-forgotten-letters`），各 20 题（14 练习 + 6 测量）与 5 页插图故事 / 5 个离线 SVG 场景；内置题库扩至 **六章 124 题 / 30 页**，故事书架新增“全部 / 基础进阶 / 初中衔接”轨道筛选与双语轨道标签。离线金印矩阵仍为 28 / 28，且仅四章基础进阶即可补全；衔接章只为每个槽位增加第二个题族，任何槽位都不依赖它们。以上仍为合成内容与自动化验证层面的工程结果，不宣称任何真实学生成效；人工/外部门禁（教师审核、iOS 真机抽查、伦理审批试点）继续开放。
>
> 当前里程碑：M1 Evidence Expedition 垂直切片已在独立分支实现并通过技术门禁；进入 M2 前必须先完成成人可用性与辅助功能走查。真实学习效果、留存提升与学校可用性仍未被验证，不得用自动化测试替代这些结论。

> 基线日期：2026-07-15
> 适用对象：产品、研发、教学设计、数据分析  
> 当前版本：0.1.0 pre-release（学习闭环、题目质量与本地隐私基线）

---

## 1. 路线图目标

### 北极星目标
- 在不牺牲趣味性的前提下，提升学习效果与留存质量。
- 将“游戏行为”与“学习行为”统一进入可解释的数据闭环。

### 年度优先级（由高到低）
1. 学习效果（正确复习、正确评估、正确干预）
2. 稳定性与一致性（离线、容错、可恢复）
3. 留存与动机（任务线、节奏感、可达成）
4. 家校协同（报告可执行、建议可追踪）

---

## 2. 阶段规划

## Phase 0（已完成，截止 2026-02-08）
### 目标
- 修复主学习闭环中的关键一致性问题。

### 已交付
- 题目协议升级（`questionMode`/`correctAnswer`/`skillTag`/`difficulty` 统一兜底）
- `typing/fill-blank` 错误答案污染修复
- `learningEvents` 统一事件流水（battle/srs/daily）
- `updatePlayerProfile` 支持原子增量与 mastery delta
- OpenRouter 全局共享限速调度器（free/paid 分流）
- 成就弹窗链路接通
- OCR 文案与真实能力对齐（演示模式）

### 退出标准
- 单测通过
- 类型检查通过
- 关键链路（战斗/复习/每日挑战）均有学习事件落库

---

## Phase 1（2026-02-09 ~ 2026-02-23）
### 主题
学习效果强化（Mastery Engine v1）

### 目标
- 将“正确率”升级为“掌握度状态机”并驱动题目与奖励策略。

### 范围
- In:
  - 掌握度状态机（新学/学习中/巩固/精通）
  - 基于掌握度的题目调度
  - 导师触发从“连续错”升级为“高价值错因”
- Out:
  - 账号体系、云同步、社交功能

### 具体任务
1. 数据模型
- 在 `db.ts` 新增 `skill_mastery` 或等效聚合表
- 建立技能维度衰减与晋升规则（按 `learningEvents` 聚合）

2. 题目调度
- 将 `reorderBySkill` 扩展为“掌握度 + 最近错因 + 到期复习”三因子排序
- 对低掌握技能提升曝光但限制连续惩罚（避免挫败）

3. 导师策略
- 触发条件改为：
  - 高难技能错误
  - 重复错因（近 N 次同类误区）
  - FSRS 高风险到期卡错误
- 输出结构增加“错因标签 + 下一步行动”
- 家长面板增加“连续高强度干预预警”（基于定向复习连续低正确率轮次）

4. 奖励策略
- 奖励从“单题对错”部分迁移到“技能进步事件”
- 新增“技能晋级奖励”与“复习保留奖励”

### 验收标准
- 7 天复习命中率提升（目标 +8%）
- 同一错因重复率下降（目标 -20%）
- 题型分布符合 50/30/20（连续 100 题抽样）
- 高强度预警可识别连续低质量定向复习并提示减负策略

### 风险与依赖
- 风险：早期 mastery 震荡导致体验不稳定
- 缓解：设最小样本阈值与平滑窗口

---

## Phase 2（2026-02-24 ~ 2026-03-20）
### 主题
游戏化深化（Learning Questline v1）

### 目标
- 成就系统从“静态徽章”升级到“学习任务线”。

### 当前进展（2026-02-08）
- 已落地“周任务线 v0”：任务实体（目标/进度/期限/奖励/证据）、`learningEvents` 自动进度消费、家长面板任务线可视化、每日挑战自动计入任务。

### 范围
- In:
  - 学习任务线（时态周、词汇冲刺周、阅读推理周）
  - 每日挑战纳入统一成长主线
  - 目标型奖励替代部分随机奖励
- Out:
  - PvP 实时对战

### 具体任务
1. 任务线系统
- 新增任务实体：目标、进度、期限、奖励、完成证据
- 任务与 `learningEvents` 自动关联更新

2. 每日挑战整合
- 每日挑战完成度计入任务线
- 挑战结果写入家长面板的长期趋势

3. 奖励重构
- 降低纯随机掉落权重
- 增加“完成关键学习行为”奖励（复习完成、弱点突破）

### 当前进展（2026-02-08，续）
- 已落地奖励保底：Boss 结算采用“金币+碎片+功能奖励”保底组合，未收集遗物时保证遗物掉落，收集满后自动转为功能药水。
- 已落地目标奖励：任务结算新增“复习完成奖励（SRS）”与“弱点突破奖励（accuracy/attempt 阈值）”，并写入玩家成长数据。
- 已落地验收看板：家长面板新增参与率/任务完成率/次日留存三指标，对比上一窗口并给出达标状态。

### 验收标准
- 次日留存提升（目标 +5%）
- 每日挑战参与率提升（目标 +15%）
- 任务完成率 > 60%

### 风险与依赖
- 风险：任务过多造成认知负担
- 缓解：同屏最多展示 3 个活跃任务

---

## Phase 3（2026-03-21 ~ 2026-04-10）
### 主题
家校协同与可解释性（Guardian Intelligence v1）

### 目标
- 家长/教师面板从“展示数据”升级到“给出可执行建议”。

### 当前进展（2026-02-08）
- 已落地“今晚复习计划 v0”：建议卡（题量/时长/证据）+ 优先级（紧急/重要/可选）+ 执行回写（完成/跳过）+ 14 天执行率统计。
- 已补齐证据链：每条建议同时挂接错题样本与 FSRS 到期证据，保证建议可解释。
- 已新增 7/14/30 天对比面板：关键行为指标可横向比较窗口趋势。
- 已补齐报告结构：导出区域包含“计划 vs 完成”（动作数与时长完成度）。
- 已新增 Phase 3 验收指标卡：建议执行率目标（>=40%）与家长面板周活提升目标（+20%）支持自动判定。

### 范围
- In:
  - 建议卡（今晚复习什么、做几题、预计时长）
  - 证据链（错题样本、FSRS 到期原因、建议来源）
  - 周报导出结构优化

### 具体任务
1. 建议引擎
- 基于 `learningEvents + skill mastery + FSRS due` 生成建议
- 建议附带优先级、预估时长、达成条件

2. 证据链
- 每条建议绑定证据：
  - 最近错题
  - 到期卡
  - 技能趋势图

3. 报告产出
- 导出模板增加“行动计划 vs 实际完成”
- 增加“过去 7/14/30 天对比”

### 验收标准
- 家长面板周活提升（目标 +20%）
- 建议执行率（点击后完成）> 40%

### 风险与依赖
- 风险：建议过于泛化
- 缓解：建议必须绑定至少 1 条证据链

---

## Phase 4（2026-04-11 ~ 2026-05-15）
### 主题
平台化与扩展能力（Foundation for Scale）

### 当前进展（2026-02-08）
- 已落地一致性巡检 v0：对 `learningEvents / playerProfile / history` 建立自动对账检查，并在家长面板展示告警状态与偏差值。
- 已落地 AI 稳定性监控 v0：OpenRouter 请求重试/限速命中/延迟指标落库，并在家长面板提供成功率与非限速比例目标判定。
- 已落地会话恢复监控 v0：恢复尝试/成功/失败事件落库，面板展示 14 天恢复成功率与达标状态。
- 已落地主流程 E2E 回归：新增 `mission -> battle -> srs -> report` 自动化回归测试用例。
- 已落地离线题库缓存策略 v1：接入 TTL（7 天）+ 全局容量（600）+ 单上下文容量（120）+ 去重与命中标记（used）。
- 已启动架构拆分第一阶段：`gameStore` 抽离 `questionFlow`（题目调度/掌握度优先级）与 `revengeQueue`（错题队列持久化）模块，主 store 聚焦状态编排。
- 已启动界面拆分第一阶段：`BattleInterface` 抽离 `BattleScene` 与 `BattleQuestionPanel`，保留原交互行为并降低组件复杂度。
- 已启动界面拆分第二阶段：`BattleInterface` 抽离无尽波次生成与缓存编排为 `useEndlessWave` hook，组件聚焦交互呈现。
- 已启动界面拆分第三阶段：`BattleInterface` 抽离顶部 HUD 为 `BattleHud` 组件，进一步降低渲染层耦合。
- 已启动架构拆分第二阶段：`gameStore` 抽离 `economyRewards`（relic 配置、掉落保底、XP/Gold 增益、成长结算）模块。
- 已启动架构拆分第三阶段：`gameStore` 抽离会话恢复存取到 `sessionRecovery` 模块，主 store 不再内联 localStorage 细节。
- 已启动架构拆分第四阶段：`gameStore` 抽离答题战斗结算纯逻辑到 `combatResolution` 模块，并补齐模块级单测。
- 已完成领域 slice 基线：learning、combat、economy 分别拥有领域内状态和动作；跨域答题、结算、恢复流程保留在可审阅的编排层。

### 目标
- 为后续账号体系、班级协作、多端同步打好基础。

### 范围
- In:
  - 领域模型整理（store slice 拆分、数据访问层抽象）
  - E2E 自动化（学习主流程）
  - 性能与可观测性基线
- Out:
  - 完整 B2B 管理后台（仅设计接口）

### 具体任务
1. 架构清理
- `BattleInterface`、`gameStore` 按领域拆分
- 学习域（Learning）、游戏域（Combat）、经济域（Economy）解耦

2. 测试体系
- 新增 E2E：生成任务 -> 战斗 -> 复习 -> 报告导出
- 数据一致性回归测试（事件、画像、面板）

3. 性能与稳定性
- 离线缓存策略评估
- 关键路径监控（响应时间、失败率、重试率）

### 验收标准
- 主流程 E2E 全绿
- 高并发下限速稳定，无 429 风暴
- 关键页面交互延迟下降

---

## 3. 版本里程碑（建议）

- v1.2（2026-02-23）：Mastery Engine v1
- v1.3（2026-03-20）：Learning Questline v1
- v1.4（2026-04-10）：Guardian Intelligence v1
- v1.5（2026-05-15）：Scale Foundation

---

## 4. 关键验收矩阵（跨阶段）

1. 学习效果
- 7 天复测正确率
- 弱点技能改善率
- 重复错因下降率

2. 行为质量
- 每日挑战参与率
- 任务完成率
- 复习到期完成率

3. 系统可靠性
- API 调用失败率
- 数据一致性（事件-画像-报表）
- 会话恢复成功率

---

## 5. 协作机制

- 周节奏：每周一冻结目标、周三中检、周五验收
- 文档约定：路线图更新在 `ROADMAP.md`，执行项在 `TODO.md`
- 变更原则：任何功能上线前必须有验收指标与回归测试

---

## 6. 2026-07-15 工程基线与后续方向

### 已完成基线

- 题目生成升级为 `plan -> generate -> critique`，并在任何模型失败或不合格输出时回退到安全本地题包。
- 题目计划、答案键、词汇难度、1T 语篇接地、阅读技能和不适龄内容均有确定性校验。
- Playwright 覆盖“服务商失败 -> 本地回退 -> 6 题战斗 -> 学习证据落库 -> SRS 面板”，并纳入 CI。
- 普通任务恢复为有限 6 题流程；无尽波次保留为未来显式开关能力。
- 报告导出收紧为聚合指标和受控学习目标分类，排除原题、原文、任务标题、错题文本和任意表单值。
- 建立 7 轴生成内容评测基线：结构、答案完整性、语篇接地、干扰项、支架、难度、安全；始终要求人工复核。
- 建立可公开使用的合成学习夹具，禁止从浏览器配置或本机存储读取测试凭据。
- 建立统一 AI Provider 适配层；DeepSeek/OpenRouter 保持兼容，OpenAI 维护者实验走 Responses API、`store=false` 与相同的本地安全回退。
- 将生成内容离线评测扩展为 10 个合成正反例，覆盖叙事/步骤/说明材料与 easy/medium/hard，并按七个质量轴记录基准差值。
- 增加 IndexedDB 全表版本化 JSON 备份/恢复：设置页隐私确认、v13→v14 补空兼容、未来/损坏格式拒绝、单事务全量替换与重载提示。
- 为报告图片与打印/PDF 导出增加常驻隐私说明、包含/排除字段对照和逐次勾选确认；取消时不生成文件也不记录导出事件。
- CI 升级到 Node 24 LTS，并对 GitHub Actions 采用完整 SHA 固定、只读令牌、并发取消、超时和显式生成内容评测门禁。
- 将 `BattleInterface` 从 524 行缩减到 277 行：答题编排、导师触发规则、动画/音效、库存与通知均进入独立可测试模块，并清理卸载后的反馈定时器。
- 将 `gameStore` 的答案学习证据编排统一为纯契约模块，确保 userAnswers、learningEvents、FSRS、objective/skill mastery 与 mistakes 共用同一题目元数据和结果，并以纯函数与 store 集成测试双层保护。

### 下一阶段（需新里程碑）

当前质量、隐私与可靠性收尾路线图已完成。云端同步、生产 AI 凭据代理、真实学习场景试点或高影响教学逻辑调整均需要单独的产品/隐私评审和新里程碑，不在本阶段静默开启。

学习科学、游戏化与体验方向已完成专项审计，详见 [`docs/LEARNING_SCIENCE_UX_ROADMAP.md`](docs/LEARNING_SCIENCE_UX_ROADMAP.md)。M0–M3 已完成；M4 仓库内的证据校准与试点准备实现见 [`docs/M4_EVIDENCE_CALIBRATED_PILOT.md`](docs/M4_EVIDENCE_CALIBRATED_PILOT.md)。

### M4：证据校准与真实试点准备（仓库内实现完成）

- Objective Registry v2 固定目标版本、别名、知识成分、先修与最低证据要求；未知目标隔离，不更新掌握度。
- 题目族、等价组、测量角色、迁移距离、审核状态和证据强度贯穿题目缓存、FSRS、学习事件与掌握记录。
- 普通练习、独立提取、24h/7d 保持与新语境迁移分开计量；即时修复和未审核题不能伪装成强证据。
- 受控本地内容包、保持探测、失败修复/冷却重测、成人审核队列与 v14→v15 保守迁移均已实现并测试。
- 家长面板改为“保持目标 + 合格样本”，低样本隐藏分数；导出不再把技能练习正确率称为掌握度。
- 游戏化改为证据校准奖励和非惩罚性活跃学习日；反馈增加答案、原因与可迁移策略，并尊重 reduced-motion。

真实学习者试点仍未执行。启动前必须单独获得适用的隐私/伦理审查、监护人知情同意与学习者同意/认可，并冻结指标和退出规则；不得把自动化测试、教师走查或合成数据描述为学习成效。

### 2026-12 EdTech Joy Studio（工程完成，待教师审核与试点）

- 四种真语言任务（寻证高亮 / 排雷修复 / 组句 / 听音先行）取代“照抄式”选择题，全部复用既有证据管线；答错走同一机制的修复轮。
- 书灵 Lumi 与 6 个捣蛋鬼把错因变成可迁移策略；故事书页进度条、修复火花、翡翠/琥珀反馈抽屉；无扣血、无断签惩罚、无排行榜。
- Story Codex 铜/银/金印章与灯笼日历纯由本地证据派生，刷简单题无法升级。
- `.wqpack.json` 单元包协议（PII/密钥拒绝名单、测量完整性、逐题隔离）与黄金小学高段包；教师造包工坊、学生零 Key 导入。
- 课堂回执严格 8 字段白名单（`format`、`version`、`dateBucket`、`packId`、`totalAttempts`、`hintUsedCount`、`objectives`、`causeTagCounts`；早期文档误写为 9，格式本身从未改变）；班级热力图与成人三问卡片；家长面板标签页工作区。
- Playwright 覆盖 375/390px 零 Key 导入与四种机制、答错修复轮、图鉴/三问/回执导入、儿童专注模式、捣蛋鬼反击练习与故事书修复 HUD，并对每个界面做全页 axe 扫描（P08 已清偿既有对比度债务）。
- 儿童专注模式（Kid Focus Mode，默认关闭、仅影响首页呈现）；单元包会话使用故事书修复 HUD，不显示生命/金币/商店，答错不扣生命或金币、不断连击；图鉴反制手册的“练一练”直接启动零 AI 的定向练习（黄金包优先，已审核受控内容补足）。专注模式本身是真正的安静书桌：不显示学习节奏（连续天数 / XP）卡，今日计划面板折叠为只保留名称与一个 ≥ 44px「开始证据远征」按钮的安静邀请（零 Key 冷启动契约不变）。
- 研究边界不变：以上为工程与设计改动，真实学生收益仍需教师审核黄金包与先导研究验证。

### 2026-12 Pedagogy & Joy V2 — Wave 1–3（P01–P18，工程完成；待人工/外部门禁）

- 三个波次（P01–P18）均已在分支 `feat/pedagogy-joy-v2`（叠在 #39 之上）完成工程实现，并在 P18 的最终树上通过全部 6 条发布门禁：`npm run lint`（0 错误、0 警告）、`npm test -- --runInBand`（122 套件 / 1316 测试）、`npm run test:eval`（5 通过）、`npm run test:sim`（22 通过）、`npm run build`（0 警告）、`npm run test:e2e`（15 通过，含 5 条 Pedagogy V2 流程）。
- Wave 1（P01–P09）交付内容：
  - 银印章公平规则（两道**不同**题目的独立回忆，或独立回忆 + 完成一次捣蛋鬼修复）与可交互双语反捣蛋鬼手册（P01）。
  - 不规则过去式（`go -> went`、`see -> saw`）与 Clock-Thief 反过度概括文案；黄金包 20 → 23 题（P02）。
  - 诊断性干扰项辅导：按错因定制的双语提示，仅在 learner 选了那个选项时出现在琥珀修复抽屉（P03）。
  - 双题延迟会话内修复 Twin Verification Check：修复成功后隔两页以严格不同的句子复核同一规则，仅取已审练习题、每会话上限 2（P04）。
  - M2 语言策略袋：时间放大镜 / 主语连线器 / 排雷透镜 / 语感朗读器纯引擎与防泄露守卫（P05），UI 与诚实遥测——使用任一工具即记为 `hintUsed` 且证据一律 `supported`（P06）。
  - 修复的故事书章节阅读器：5 页内联 SVG 插图、≥ 44px 页签、可选中文窥读、TTS、`data-export-private`（P07）。
  - 儿童专注模式、故事书修复 HUD、反捣蛋鬼反击练习、全页 WCAG AA 对比度（P08）。
  - 真实浏览器 E2E 规范 `tests/browser/pedagogy-joy-v2.spec.ts`（两条流程）、文档同步与 6 命令门禁（P09）；规范顺带发现并修复两处问题——修复轮上的“独立策略通关”误表扬，以及听音先行“显示原文”按钮悬空的 `aria-controls`（关键级 axe 违规）。
- Wave 2（P10–P15）交付内容：
  - 句型搭建干扰块（trap tiles，取自同构造排雷修复题的已辅导错项，确定性交错、DOM 中无标记、支架级别 2 起隐藏）与排雷修复 L0 自由产出输入（`allowFreeInput`，“显示选项”如实记为线索）（P10）。
  - 两本课程故事包——第 2 章《月光植物天文台》（18 题）与第 3 章《低语海港地图集》（18 题，`found / took / gave` 不规则过去式，`finded / taked / gaved` 为陷阱）——加上首页故事书架，形成 59 题 / 15 页插图故事 / 三章的零 Key 课程库（P11）。
  - 成人三问卡片第 2 问的“策略独立性 / 双题迁移”分析（纯函数 `strategyAnalytics.ts`，仅计数；回执白名单未变）（P12）。
  - 造包工坊 v2：实时题目/干扰项编辑（题干泄露即时拦截、保存被阻止）与可打印课堂练习单（答案页默认关闭、单独成页）（P13）。
  - 拆分 `ParentDashboard`（2730 → 1147 行）与 `InputSection`（1260 → 495 行）为 `dashboard/`、`input/` 领域模块，既有测试与 `data-testid` 全部保留（P14）。
  - 把 `src/db/db.ts`（2610 → 51 行）字节等价拆分为 `src/db/schema.ts` 与 4 个仓储模块，`db.ts` 仅保留 re-export，导入图无环（P15）。
- Wave 3（P16–P18）交付内容：
  - iOS/WebKit TTS 韧性：每次调用重新检测引擎、优先已安装的离线语音、恢复暂停的引擎、跟踪活动话语、2.5 秒停滞看门狗；英文目标在中文界面也用英文朗读；听音先行在设备无法朗读、出错或停滞时自动显示文字且**不计为线索**（P16）。
  - 跨包教学不变量“宪法”：`pedagogyInvariants.test.ts` 47 条测试覆盖三章全部 59 题（零答案泄露、干扰项辅导完整性、472 个“题目 × 工具 × 语言”策略防泄露单元格、300 次双题压力会话、银印公平、15 页故事恢复、练习单答案隔离、8 字段回执哨兵），并用 56 条人为破坏规则做变异验证；500 种子模拟扩展到三个内置包（P17）。
  - 双语教师试点手册 `docs/TEACHER_PILOT_HANDBOOK.md`（15 分钟教师审核、每周 3 × 10 分钟节奏、动机/学习信号分开解读、匿名回执收集、iPad/Safari 音频说明、伦理清单）；浏览器规范新增第 5 条流程（造包工坊实时编辑与练习单、无语音引擎下的零惩罚回退、策略独立性）；文档同步与“9 字段”→“8 字段”回执勘误（P18）。
  - P18 规范顺带发现并修复：可打印练习单在手机宽度下是可滚动区域却无法用键盘聚焦（axe `scrollable-region-focusable`，严重级）；现在是带名称、可聚焦的滚动区域，Tab 可进入、键盘可滚动。
- 已确认的行为（非回归）：策略工具与成功修复都会触发现有自适应支架的 `hint-dependence` / `repair-confirmation`，把下一道同目标题目诚实地提升到支架级别 2（显示时间线索，记为 `supported`）；因此“策略独立性”只会在**之后**的会话中出现，浏览器规范已把这一点固定下来。
- 仍未关闭的人工/外部门禁（不得用自动化测试替代）：
  - 教师/教研逐题审核内置题目，把 `system-reviewed` 升为 `educator-approved` 后再进课堂（手册第 2 节，约 15 分钟）。
  - iOS Safari 真机抽查听音先行：自动化已覆盖“无语音引擎 / 出错 / 停滞”回退路径，但真实硬件仍需人工确认。
  - 经监护人同意、学习者认可与（如适用的）伦理审批的真实学生试点；试点前不宣称任何实测学习收益。
- 设计与不变量：[`docs/PEDAGOGY_JOY_V2/BLUEPRINT.md`](docs/PEDAGOGY_JOY_V2/BLUEPRINT.md)；逐任务进度账本（含提交哈希）：[`docs/PEDAGOGY_JOY_V2/PROGRESS.json`](docs/PEDAGOGY_JOY_V2/PROGRESS.json)。
- 研究边界不变：以上为经合成数据与自动化验证的工程改动。策略工具是否会沉淀为独立习惯（M2 假设）、双题复核是否发生迁移，均为待教师主导试点验证的研究假设，**不得用自动化测试替代这些结论**。

### 2026-12-21 Classroom Ecosystem V4 — R01–R10 收官（工程完成；待人工/外部门禁）

- 蓝图与逐任务台账：[`docs/CLASSROOM_V4/BLUEPRINT.md`](docs/CLASSROOM_V4/BLUEPRINT.md)、[`docs/CLASSROOM_V4/PROGRESS.json`](docs/CLASSROOM_V4/PROGRESS.json)（含提交哈希）。四个波次共十项（W1：R01–R03；W2：R04–R06；W3：R07–R08；W4：R09–R10），全部在本机、确定性、零 AI 请求下运行。
- W1：
  - R01 真正的离线优先 PWA：`src/app/manifest.ts`（*Word Quest: Infinite Tome*，`start_url: /demo`，`display: standalone`）+ 两个手绘 SVG 图标 + `public/sw.js`（预缓存 `/demo`、`/project`、清单、图标与带哈希的应用外壳；只缓存同源 GET 请求，绝不缓存 `/api/*`、带 `Authorization` 的请求、查询串含 key/token/secret 等的 URL，也绝不联系 AI 主机；`pwaPolicy.ts` 99 条测试直接执行真实 worker）。学习桌的 **Classroom Resilience** 徽标（`OfflineStatusBadge`）只报告设备状态：worker 激活后显示 *Offline Ready · Local-first*，断网时显示 *Offline · All 6 chapters & reviews still work*。
  - R02 零服务器分享链接与离线二维码：`/demo#wqpack=` 携带内置章节引用（`b:<id>`）或压缩包（`u:` / `z:`，零依赖 raw-DEFLATE 编码），均经与文件导入相同的 `parseUnitPackJson` 校验；片段只消费一次且不重载页面；被篡改的链接触发诚实的 `role="alert"`，且不影响后续有效链接。二维码由纯 TypeScript 的 ISO/IEC 18004 编码器（V1–V40，`qrSvg.ts`）直接绘制成 SVG，不依赖任何二维码服务；`PackSharePanel` 与练习单页眉的二维码印章共用。
  - R03 逐步的教师签字确认队列：`educatorSignOff.ts` 的 3 项阻断检查（`no-stem-leak`、`no-hint-leak`、`measurement-context`）+ 2 项建议检查；**Educator Sign-Off Queue** 一次展示一题；逐题通过 / 撤回，保存编辑即撤销通过；只有每一道已选题目都获得通过，课时包才标记为 `educator-approved`。没有“全部通过”；通过标记是匿名的本地工作流印章，不保存或导出姓名、邮箱、学校或设备信息。
- W2：
  - R04 六个匿名本地席位：`seatProfiles.ts` 固定目录（**Default Desk、Owl、Fox、Otter、Robin、Turtle Seat**），没有任何自由文本字段；除默认席位外每个席位拥有自己的 IndexedDB 数据库（`WordQuestDB__<seatId>`）与 `localStorage` 命名空间（`schema.ts` 中的透明 Dexie 代理，**零 schema 版本升级**，默认席位沿用旧库，现有安装、备份与测试零变化）。**Seat Switcher** 一键交接；**Clear This Seat** 经明确确认后只清除当前席位的记录，绝不触碰其它席位与共用的 AI 密钥、语言、主题。
  - R05 六章两级课程阶梯：第 1–4 章（Foundations，小学高年级）+ 第 5–6 章（Bridge Track，初中衔接）——**124 道已审核题、30 页插图故事、28 / 28 离线金印槽位**（详见下一节）。
  - R06 确定性的零密钥“从短文起草”助手：Pack Studio 的第三个来源 **Draft from Passage**——粘贴英文短文（或选择两条合成样例之一），点击 **Generate Local Draft (Zero AI)**，规则引擎在本机跨四种题型起草练习题；短文中出现邮箱或电话号码会触发隐私提醒并拒绝起草；每道草稿都是 `practice · educator-edited`，需走同样的签字确认。
- W3：
  - R07 四周学习节奏与可打印的《家庭学习单》：`longitudinalTrajectory.ts` 把最近四个滚动周的本地作答读成语义表格（作答数、独立占比、24 小时回声、7 天回声、修复次数），某周作答少于 3 次时隐藏占比，只有在两周可读时才给出诚实的趋势（`rising` / `steady` / `more-support` / `insufficient`），并把失误归入对应的捣蛋鬼时间线。《家庭学习单》把摘要印成一页：只有周级计数，只写匿名席位标签、绝不写姓名，带有明确的“支持性摘要——不是考试分数或正式评估”声明与“绝不包含”清单；打印视图只带走纸张，不带走对话框。
  - R08 深色主题修复、舒适阅读与键盘快捷键：Tailwind v4 默认没有 `dark` 变体，`@custom-variant dark` 现在跟随 settingsStore 切换的 `.dark` 类而不是操作系统，并在固定浅色孤岛（`[data-light-surface="true"]`：家长/教师面板、`/project` 展示页）内退出。**舒适阅读模式**（设置）只放宽阅读面的字距、词距与行距——仅改变显示，不影响证据、奖励或掌握度。四种题型都支持受保护的键盘快捷键（数字 `1`–`9` 选项 / 语块 / 句子；语块组句 `Backspace` / `Enter`；听音先行 `R` 重播 / `S` 慢速），在文本框内不生效，也绝不覆盖 Ctrl / Cmd / Alt。
- W4：
  - R09 IRB 就绪的匿名队列导出与校准 CLI（见上文 R09 与 README 的 R09 小节）。
  - R10 真实浏览器规范 `tests/browser/classroom-ecosystem-v4.spec.ts`（5 条流程，390px，零 AI 请求）、无障碍审计、文档同步与 7 命令发布门禁。
- 最终门禁（R10 完成时的树上）：`npm run lint`（0 错误、0 警告）、`npm test -- --runInBand`（162 套件 / 2681 测试）、`npm run test:eval`（5 通过）、`npm run test:sim`（74 通过）、`npm run simulate:cohort`（PASS：6 章 × 50 种子 = 300 次运行全部完成，0 死锁，0 测量门违规，156/156 测量节点解决，28/28 金印槽位）、`npm run build`（0 警告）、`npm run test:e2e`（25 通过，7 个文件，含 5 条 V4 流程）。
- R10 审计发现并修复的真实问题（每处均配聚焦单元测试）：
  - 设置对话框：AI 模型 `<select>` 没有可访问名称（关键级 axe `select-name`）、API 密钥输入框只靠占位符命名、五个 `<label>` 什么也没标注。
  - Seat Switcher：席位按钮用 `aria-label` 遮住了可见文本（WCAG 2.5.3）。
  - 家长/教师面板：每个 KPI 卡片、侧栏项与推荐行的 Start / Launch / Done / Skip 按钮都只靠 `aria-label` 命名，可见文本被遮住——现在可见文本领先、动作追加为读屏文本。
  - **固定浅色孤岛在深色主题下泄漏**：Tailwind 只在 `:root` 上输出 `--color-*` 别名，而自定义属性以“已算完的颜色”向下继承，于是 Pack Studio 与 Class Heatmap 里所有基于 token 的工具类都在浅色面板上画出了深色主题的颜色——128 个文本节点低于 AA，两个标签页标题 1:1（不可见）。孤岛现在重新声明这些别名（`globals.structure.test.ts` 将其与 `@theme` 逐项对齐）。
  - 状态墨色（`emerald-600`、`amber-600` 等）在浅色表面只有 3.0–3.7:1，改为 700 档（`dashboardToneContrast.test.ts` 用真实调色板重新计算每一对文字 / 图标）。“已通过”胶囊实测 4.37:1，改为 `emerald-800`。Pack Studio 取消勾选的行通过 `opacity-70` 把状态芯片压到 2.9–3.4:1，不再变暗。
  - 门禁本身也被纠正：axe 只对屏上节点判定对比度与 label-in-name，因此规范现在先把视口撑到页面 / 面板的完整高度再扫描，并把“已测量但只记为 incomplete”的比值视为失败。
- 仍未关闭的人工/外部门禁（不得用自动化测试替代）：
  - 教师/教研逐题审核内置题目，把 `system-reviewed` 升为 `educator-approved` 后再进课堂。
  - iOS Safari 真机抽查：听音先行与逐句跟读，以及把应用添加到主屏幕后离线运行（浏览器流程跑在桌面 Chromium 上）。
  - 经伦理审批（IRB）、监护人同意与学习者认可的真实学生试点；试点前不宣称任何实测学习收益。
- 研究边界不变：以上为经合成数据与自动化验证的工程改动；家庭便签、队列导出与四周摘要都是支持性证据，不是对学生的最终评判。

### 2026-12 Classroom Ecosystem V4 — R05 课程阶梯扩展（工程完成；待人工/外部门禁）

- 蓝图与逐任务台账：[`docs/CLASSROOM_V4/BLUEPRINT.md`](docs/CLASSROOM_V4/BLUEPRINT.md)、[`docs/CLASSROOM_V4/PROGRESS.json`](docs/CLASSROOM_V4/PROGRESS.json)。
- 第 5 章《云桥气象站》（`cloudbridgeWeatherPack.ts`，20 题 = 14 练习 + 6 测量；`fly / know / keep / tell` 四个变形动词与 `flied / knowed / keeped / telled` 陷阱；三句阅读段落、跨从句代词；5 页插图故事 + 5 个离线 SVG 场景）。
- 第 6 章《遗忘信件档案馆》（`forgottenLettersPack.ts`，20 题 = 14 练习 + 6 测量；`send / bring` 与 `sended / bringed` 陷阱；跨从句与指物的代词指代；5 页插图故事 + 5 个离线 SVG 场景）。
- 注册与元数据：`CurriculumTrack = 'foundations' | 'bridge'`，`StarterPackMeta.track`（第 1–4 章 foundations，第 5–6 章 bridge），`STARTER_UNIT_PACKS` 共 6 章 124 题；`STORY_CHAPTERS` 共 30 页、30 个场景。
- 故事书架：`role="group"` 轨道筛选（`All (5)` 默认 / `Foundations (Ch 2–4)` / `Bridge (Ch 5–6)`，三个 44px `aria-pressed` 切换按钮）+ 每张卡片的双语轨道标签（基础进阶 / 初中衔接）；文案 EN/ZH 键完全对齐。
- 测量矩阵：28 / 28 不变；仅基础进阶四章即 28 / 28，任一基础章被移除仍留空槽；衔接章 12 道测量题全部落在基础章已覆盖的槽位（每槽第二个题族）。
- 不变量套件扩至 124 题 × 992 个策略单元格 / 600 次压力会话 / 30 页跟读；6 包 × 500 种子模拟；教育者签署 124 题全部通过阻断与建议检查。

### 2026-12 Pedagogy & Mastery V3 — Wave 1–4（Q01–Q12，工程完成；待人工/外部门禁）

- 四个波次（Q01–Q12）均已在分支 `feat/pedagogy-mastery-v3`（叠在 `feat/pedagogy-joy-v2` 之上）完成工程实现，并在 Q12 的最终树上通过全部 6 条发布门禁：`npm run lint`（0 错误、0 警告）、`npm test -- --runInBand`（140 套件 / 1871 测试）、`npm run test:eval`（5 通过）、`npm run test:sim`（52 通过）、`npm run build`（0 警告）、`npm run test:e2e`（20 通过，6 个文件，含 5 条 Pedagogy V3 流程）。
- Wave 1（Q01–Q03）交付内容：
  - 跨包记忆回响解析器 `retentionProbeResolver.ts`：每个到期的 24 小时 / 7 天记忆回声都变成一道可一键开始、已审核、零支架的 `delayed-probe`（同题族优先，角色 + 阶段 + 目标精确匹配，绝不复用原学习语境，绝不提升练习题）；`summarizeOfflineMeasurementCoverage()` 审计出前三章缺失的 13 个槽位（Q01）。
  - 第 4 章《不规则动词灯笼集市》（25 题 = 12 练习 + 13 测量，5 页插图故事）：四章 84 题 / 20 页，七大目标的 practice / day-1 / day-7 / transfer 离线金印矩阵补全（Q02）。
  - 学习桌“记忆回声已就绪”卡片与记忆回声 + FSRS 复习统一中心（Q03）。
- Wave 2（Q04–Q06）交付内容：
  - 不限时的“每日热身与记忆任务”取代 60 秒倒计时每日挑战：按日期种子确定性排题，到期记忆回声优先，只能由学生自己点“下一题”前进，证据如实（`delayed-independent` / `supported`）（Q04）。
  - 双语捣蛋鬼档案 `gremlinCasebook.ts` + `MistakeNotebook.tsx`：按捣蛋鬼归类、双语策略提示、零 AI 反击练习，绝不输出 `Option 1` 占位，回放剥离测量字段（Q05）。
  - 故事页逐句跟读（逐句高亮、0.75× 慢速故事、“我大声读过了”自检、无语音引擎零惩罚回退）；20 个 SVG 场景抽到 `StorySceneArt.tsx`（Q06）。
- Wave 3（Q07–Q09）交付内容：
  - 造包工坊“测量就绪矩阵”：全部委托 `summarizeOfflineMeasurementCoverage()`，“本章 / 完整 4 章库”切换、7 × 4 语义表格、如实徽章、分章明细与一键查看；只统计已审核题目，绝不是学生成绩（Q07）。
  - `gameStore.ts`（1421 → 410 行）拆为叶子模块，严格无环、微任务时序精确、导出 100% 对齐（Q08）。
  - `MissionReport.tsx`（926 → 275 行）拆为逻辑 + 5 个报告卡，25 个场景下渲染 DOM 字节一致（Q09）。
- Wave 4（Q10–Q12）交付内容：
  - 公开 `/project` 展示页中英双语对齐 V3 事实，诚实标注概念插画与研究边界，WCAG AA 对比度、44px CTA、减少动效（Q10）。
  - 不变量“宪法”`pedagogyInvariants.test.ts` 扩至 60 条（57 条 practice → day-1 → day-7 → 金印全程、730 次每日热身队列、六捣蛋鬼分类 + 500 条记录模糊测试、20 页跟读、8 键回执白名单）；`learningRunSimulation.test.ts` 扩至 52 条（四包跨包测量、每包 500 种子）（Q11）。
  - 真实浏览器规范 `tests/browser/pedagogy-mastery-v3.spec.ts`（5 条流程，390px，零 AI 请求，每屏全页 axe + 零横向溢出）、文档同步与 6 命令门禁（Q12）。规范发现并修复 9 处真实问题，每处均配聚焦单元测试：每日热身与复习中心对话框在手机上被固定齿轮遮挡（axe `target-size`，WCAG 2.2）、金印墨色对比度、会话按上下文行而非章节命名、陷阱提示触达不到带选项的记录（战斗实际写入的记录形状）、捣蛋鬼字符对比度、`/project` 390px 横向滚动、`<ul>` 内非 `<li>` 子元素（axe `list` / `listitem`）、语言切换按钮名称缺可见文本（WCAG 2.5.3）。全量门禁还发现 V2 规范 `pedagogy-joy-v2.spec.ts` 第 4 条流程一处过期断言（造包工坊章节胶囊仍按 3 个计数，Q02 已扩为 4 个；Q02–Q11 的逐任务门禁只跑了 lint / Jest / build，全量 E2E 直到本次门禁才重新覆盖第 4 章），现断言 4 个并点名第 4 章。
- 仍未关闭的人工/外部门禁（不得用自动化测试替代）：
  - 教师/教研逐题审核内置题目，把 `system-reviewed` 升为 `educator-approved` 后再进课堂。
  - iOS Safari 真机抽查听音先行与逐句跟读：自动化已覆盖“无语音引擎”回退路径，但真实硬件仍需人工确认。
  - 经伦理审批（IRB）、监护人同意与学习者认可的真实学生试点；试点前不宣称任何实测学习收益。
- 设计与不变量：[`docs/PEDAGOGY_V3/BLUEPRINT.md`](docs/PEDAGOGY_V3/BLUEPRINT.md)；逐任务进度账本（含提交哈希）：[`docs/PEDAGOGY_V3/PROGRESS.json`](docs/PEDAGOGY_V3/PROGRESS.json)。
- 研究边界不变：以上为经合成数据与自动化验证的工程改动。记忆回声是否带来真实保持、捣蛋鬼档案是否改善错因意识、不限时热身是否降低焦虑，均为待教师主导试点验证的研究假设，**不得用自动化测试替代这些结论**；就绪矩阵是支持性证据，不是对学生的最终评判。

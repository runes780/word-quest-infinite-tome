# 给 Pi 上的 GLM-5.4 使用的提示词与整晚防 5h 限流运行指南

本目录（`docs/GLM_EXECUTION_PACK/`）已经把所有架构决策、游戏化设计与 14 个原子任务（`T01` → `T14`）全部锁死。你只需按下面两种方式之一喂给 `pi` 上的 GLM-5.4 即可。

---

## 方式一（强烈推荐，省 70% Token、自动跨 5h Limit 整晚跑）：外部循环 + 一任务一新会话

**为什么强烈推荐这种方式？**
- GLM-5.4 撞 5h limit 的最大元凶不是写代码本身，而是**长对话每轮重复携带 100k+ 旧历史**。
- 用脚本 `docs/GLM_EXECUTION_PACK/run-pi-overnight.ps1` 每次只拉起一个**全新空会话**做 **1 个微任务**（`T01` → 绿灯提交推送 → 退出 → 开新会话做 `T02`），同一个 5h 额度能干出 **3–4 倍工作量**！
- 如果真的撞到 5h limit（429 / rate limit / quota），脚本会自动回滚未完成的半成品、按 `15m → 30m → 60m` 冷静退避等待窗口重置，重置后自动继续下一个 `pending` 任务，**零人工干预、零丢代码**。

### 运行命令示例（PowerShell）

先确认你本机 `pi` 非交互执行一条 prompt 的参数（通常为 `pi -p "<prompt>"`；如果不确定，先跑 `pi --help` 看一下参数名），然后执行：

```powershell
# 示例：使用默认 pi -p 运行整晚循环（可按你本机参数调整 -PiArgs）
powershell -ExecutionPolicy Bypass -File .\docs\GLM_EXECUTION_PACK\run-pi-overnight.ps1
```

---

## 方式二（直接贴进 `pi` 交互窗口）：直接复制下面这段提示词给 GLM-5.4

如果你就是想打开 `pi` 直接贴一条总提示词让它连续干活，并在撞 5h limit 后睡醒/重置时再贴一次无缝续跑，直接复制下面的完整 Prompt（**不要删改任何约束行**）：

```text
你是本仓库的高精度全栈执行工程师，请严格按图施工，不要自行改变架构方向或削弱任何教学证据/隐私契约。

【第一步：读取唯一真相源】
请先按顺序完整阅读以下 4 个文件：
1. AGENTS.md
2. docs/GLM_EXECUTION_PACK/00_MASTER_BLUEPRINT.md
3. docs/GLM_EXECUTION_PACK/01_GAMIFICATION_AND_JOY_DESIGN.md
4. docs/GLM_EXECUTION_PACK/02_TASK_QUEUE.md
5. docs/GLM_EXECUTION_PACK/PROGRESS.json

【第二步：准备分支】
- 检查当前 git 状态与分支：如果不在 `feat/edtech-joy-studio` 分支，基于当前 `main` 创建或切换到 `feat/edtech-joy-studio`。
- 确保工作区干净后再开始任何任务。

【第三步：严格按任务队列循环执行（每完成 1 个任务立刻提交并推送）】
从 `docs/GLM_EXECUTION_PACK/PROGRESS.json` 中找到第一个 `status === "pending"` 且所有 `dependsOn` 均为 `"done"` 的任务 `Txx`：

1. **严守文件白名单**：只允许创建/修改 `02_TASK_QUEUE.md` 中该任务 `ALLOWED_FILES` 列出的文件（加上更新 `docs/GLM_EXECUTION_PACK/PROGRESS.json`）。绝对禁止触碰 `FORBIDDEN_FILES`，禁止修改 `src/db/db.ts`（保持 Dexie v16）与 `src/db/backup.ts`。
2. **严守代码与教育红线**：
   - 不得删改或放松任何已有测试断言；
   - 不得引入任何暗黑游戏化（远征无扣血/无断签惩罚/无排行榜/无刷分）；
   - 所有新增 UI 必须满足：触控目标 >= 44px、完整键盘操作、`prefers-reduced-motion` 安全、375px 移动端无横向溢出、中英双语（`en` + `zh`）；
   - 严格遵守隐私红线：绝不写入真实学生姓名/学校/密钥，课堂回执绝不含原题干/学习文本/错答原文。
3. **先测后验，门禁全绿才允许提交**：
   - 为本次任务补齐 `02_TASK_QUEUE.md` 要求的全部单元测试/回归测试；
   - 按任务要求运行完整门禁（至少 `npm run lint`、`npm test -- --runInBand`、`npm run build`；若任务列出 `test:eval` / `test:sim` / `test:e2e` 也必须全部跑绿）。
4. **三振熔断（防死循环烧光 5h 额度）**：
   - 同一个任务内，如果实现与修错超过 3 轮仍无法全绿：
     - 立刻运行 `git reset --hard HEAD` 清理未通过代码；
     - 在 `docs/GLM_EXECUTION_PACK/PROGRESS.json` 中将该任务标记为 `"status": "blocked"` 并简明写入 `"notes"`（精准报错信息，不超过 300 字）；
     - 提交并推送 `PROGRESS.json` 的状态更新，然后跳到下一个无阻塞依赖的 `"pending"` 任务（若全部被依赖阻塞则停止汇报）。
5. **原子提交与立即推送**：
   - 门禁全绿后，更新 `docs/GLM_EXECUTION_PACK/PROGRESS.json`（将该任务标记为 `"done"`、写入 `updatedAt` 和简短摘要）；
   - 使用任务书指定的 commit message 提交本次改动（包含 `PROGRESS.json`）；
   - 立刻执行 `git push -u origin feat/edtech-joy-studio`；
   - 简短输出 5 行战报（任务 ID、改动文件、测试通过数、Commit SHA），然后**不要停顿、不要征求确认**，立刻自动读取 `PROGRESS.json` 继续执行下一个可执行任务，直到全部 `T01`–`T14` 完成或遇到外部限流停止！

【重要省 Token 纪律】
- 做每个任务时，只读取与当前任务 `ALLOWED_FILES` 直接相关的文件，严禁全仓乱读大文件（尤其是不要通读 2500 行的 `db.ts` 或 `ParentDashboard.tsx`，需要时只按行号局部读取）。
- 跑测试时开发阶段先跑针对性单测文件（例如 `npx jest src/lib/data/unitPack.test.ts`），确认通过后再跑一次全量 `npm test -- --runInBand`，避免反复跑全量浪费时间与上下文。
```

---

## 撞到 5h Limit 后如何秒级无缝续跑？

如果你的 `pi` 交互会话中途提示 5h limit / 429 停掉了，等额度恢复后，**新开一个干净的 `pi` 会话**，只需发这一句极短的续跑指令（无需重新解释背景）：

```text
请先执行 `git status -sb`；如果有上次中断残留的未提交脏改动，请先 `git reset --hard HEAD` 恢复到最近一次绿灯提交。然后阅读 `docs/GLM_EXECUTION_PACK/00_MASTER_BLUEPRINT.md`、`docs/GLM_EXECUTION_PACK/02_TASK_QUEUE.md` 和 `docs/GLM_EXECUTION_PACK/PROGRESS.json`，从第一个未阻塞的 `pending` 任务继续按规范循环执行、全门禁验证并逐个 commit + push，直到 T14 完成。
```

---

## 晨间验收清单（你早上醒来只需要做这 3 件事）

1. 打开 `docs/GLM_EXECUTION_PACK/PROGRESS.json` 一眼看清 `T01`–`T14` 哪些是 `done`、是否有 `blocked`。
2. 运行 `git log --oneline main..feat/edtech-joy-studio` 逐条检视原子提交。
3. 运行 `npm run dev`，亲自打开 [http://localhost:3000/app](http://localhost:3000/app) 体验：
   - 点开 **Golden Storybook Pack** 玩一遍文本寻证 / 语法排雷 / 语块组句 / 听音先行 + Lumi 书灵反馈；
   - 打开 **Story Codex** 看徽章和 7 日温柔灯笼日历；
   - 打开 **Educator Dashboard** 检查「成人三问卡片」「造包工坊（导出 `.wqpack.json`）」与「课堂回执热力图」。

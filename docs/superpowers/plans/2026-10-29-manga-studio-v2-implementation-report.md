# 漫剧工场 V2 实施记录（2026-10-29 晚）

## 2026-11-01 浏览器回归与导出修复

- 关键帧恢复：注入 `generating` 首帧（保留图片）→ 出现“镜头 1 · 首帧”待核查 → 解除后 `failed`、图片保留、刷新不再提示。
- 画布：拖动中 `pointercancel` 回退预览且不写布局；正常拖放位置落库，刷新/重开恢复；拖动后立即返回列表的自动化同 tick 提示已记录为测试方法偏差。
- A/B 项目切换：各自改标题、快速返回后互不串写，`rawScript` 保留；1 秒内返回也会在退出前落库。
- 缺音频轨导出：保留原声时报错“可能是个别片段没有音频轨”，无下载；取消勾选后重试成功。
- **修复**：仅 BGM、不保留原声时 `-stream_loop -1` 在 ffmpeg.wasm 下无法靠 `-shortest` 终止，卡在 82%。改为按成片实际时长追加 `-t`，并让导出页把已探测时长的镜头传入合并；字幕路径 22,317 字节、重编码路径 20,998 字节，`ffprobe` 均 2.000s H.264+AAC。
- 自动化：前端 320 项、后端 184 项通过；`pnpm build`、`tsc --noEmit` 通过。

## 2026-10-31 晚审查与修复

- 补齐 SEC-05 剩余 CSRF 缺口：`admin`、`credits`、`migration`、`notifications` 路由统一挂 `csrfProtection`；`Dashboard` 签到/兑换、`NotificationBell` 列表/已读改用 `apiFetch`，自动携带并刷新 CSRF。
- 修复因 CSRF 中间件导致的后端回归：兑换码、通知已读测试补充令牌，并新增“缺少 CSRF → 403”断言；`apiFetch` 保留服务端错误码，前端新增对应单测。
- 验证：前端 320 项通过、0 跳过；后端 184 项通过、3 项跳过；构建与类型检查通过。
- 浏览器实测：签到 200 → 202、重复签到提示；通知全部已读；制片导出真实按钮下载 23,095 字节 MP4，`ffprobe` 识别 H.264/AAC、2.043s，抽帧确认字幕烧录；计划拒绝后状态 `rejected`，项目镜头/台词/视频未变。

## BGM 混音浏览器闭环（2026-10-31 下午）

- 页内 DataTransfer 构造 File 注入文件选择框（自动化环境不支持系统文件对话框，事件路径与真实选择等价），React 正常接收 BGM；勾选「保留视频原声」→「合并导出 MP4」→ 进度 100% → 下载事件触发、无错误。
- 实测 wasm 核心混音滤镜链（amix normalize=0 + alimiter 限幅）真实可用。
- 测试方法偏差：本轮 Playwright 原生点击管道异常（fill/快照正常、click 恒超时），改用页面内 JS 事件级点击；不影响被测应用行为，已记录。
- 测试库被后端套件重置属预期（身份表 TRUNCATE），E2E 用户/项目按流程重建。
- 至此混音验证三层闭环：单测 → 真实 FFmpeg 集成 → 浏览器 wasm 实测。剩余：AI 配音 TTS 链路（需凭据）。

## 浏览器 E2E（2026-10-31）

环境：隔离测试库 `manga_studio_test`（本地 postgres:5432）、后端 3001（`DB_NAME=manga_studio_test SERVER_PORT=3001`，CAPTCHA 默认关）、前端 3000（vite dev + /api 代理）。全程未调用真实模型、未使用生产数据。测试账号 `e2e-1031@manga.test`（注册后由 EMAIL_VERIFICATION_DISABLED 自动激活）。

### 通过项

1. 注册 → 登录 → 新建项目先保存再打开 → 内容自动保存。
2. 项目改名持久化：**发现 bug**——标题原先仅在「生成分镜脚本」时随任务提交，纯改名不落库、刷新即丢。修复 `StageScript/index.tsx` onTitleChange 即时 `updateProject({ title })`（与自定义风格输入同策略，App 层防抖落库），复验：输入即落库、侧栏即时同步。
3. StatusPanel 标题兜底：**发现 bug**——`StatusPanel.tsx` 只读 `scriptData?.title`，无剧本数据的项目改名后仍显示「未命名项目」。补 `project.title` 兜底并复验。
4. 注入 1 个完成镜头（ffmpeg 生成 320×180 MP4，200Hz 音轨，`videoUrl=/test-shot.mp4` 放 public/；注入须在项目关闭状态下进行，否则打开中的客户端切页自动保存会以旧快照覆盖——此为本轮踩坑，非产品 bug）后：导出页 Shots 1 / READY 100% / 台词识别正确。
5. 混音开关 UI：无配音/BGM 隐藏；勾 AI 配音出现 + 琥珀「不包含原声」提示；勾开关切绿色「原声+配音/BGM 混合（自动限幅防爆音）」；取消配音隐藏、重现。
6. **合并导出 MP4 完整 UI 流程首次从真实页面按钮打通**：烧录字幕（1 条台词）→ ffmpeg.wasm 编码 → 进度 100%「完成！」→ 浏览器下载事件触发；合并后项目数据完好。
7. 签到（时区修复后 UI 验证）：签到 +2 成功；重复签到 409「今天已经签到过了」；余额不重复加分；DB 幂等键 `ck:<uid>:2026-10-31` 与 CURRENT_DATE 同源。
8. 窄屏 375/768px：产品层有意拦截（`window.innerWidth < 1024` 或移动 UA → PC 引导页，App.tsx:47），非布局缺陷；候选清单「窄屏布局验证」按产品设计关闭。

### 本轮未验证

- BGM 文件上传的混音路径：浏览器自动化环境（IAB）不支持文件选择，需人工桌面浏览器验证。
- AI 配音 TTS 链路：无 TTS 模型凭据。
- 下载文件落盘内容完整性：下载事件已触发，未校验落盘文件。
- 计划编辑/拒绝/增量候选的浏览器复验：10-29 晚已验一轮，本轮未重复。

### E2E 环境复现

```bash
# 生成样片并注入（项目须处于关闭状态）
ffmpeg -y -f lavfi -i "color=size=320x180:rate=12:duration=2" -f lavfi -i "sine=frequency=440:duration=2" -c:v libx264 -c:a aac -shortest public/test-shot.mp4
# psql 注入 shots（interval.status=completed、videoUrl=/test-shot.mp4）后重开项目
```

## 2026-10-31 增补

1. **修复签到时区错位生产 bug**（`server/activities.js`）：签到幂等键原用 JS 的 UTC 日期（`toISOString()`），而 `checkin_date` 与连签窗口用数据库 `CURRENT_DATE`。数据库时区非 UTC 时（本地测试库 Asia/Shanghai 实测复现），每日 0–8 点窗口内两者错位一天：同一日历日可重复签到、重复发放积分。修复为事务内用 `SELECT to_char(CURRENT_DATE, 'YYYY-MM-DD')` 生成键，与签到记录、连签窗口永远同源。
2. **实现原声混音**（工作包 4 遗留功能缺口）：
   - `services/videoMerger.ts`：`buildAudioMixPlan` 新增 `originalAudio`/`originalAudioVolume`；用哨兵标签 `[orig:a]` 引用 concat 视频自身音轨（数字标签移位不影响它），执行层移位后经 `resolveOriginalAudioLabel` 解析为绝对输入 `[0:a]`。混音输出 `amix=inputs=N:duration=first:normalize=0,alimiter=limit=0.98:level=0`，以原声长度为时长基准并限幅防爆音。
   - 无字幕重编码路径参数提取为纯函数 `buildReencodeMergeArgs`（与字幕路径同构，可单测）；两条 exec 失败信息在开启保留原声时提示「可能是个别片段缺音频轨，可关闭该选项重试」，不静默降级。
   - `components/StageExport/index.tsx`：新增「保留视频原声」开关（仅在配音/BGM 存在时显示），默认关闭保持原行为；提示文案随开关切换。
   - 测试：`tests/audioMix.test.ts` 新增 8 项（哨兵不移位、解析、两路径参数形状、无旁白/BGM 时为 null）；`tests/audio-mix.integration.test.ts` 新增 1 项真实 FFmpeg 端到端（200Hz 原声 + 1000Hz 旁白 + 6000Hz BGM 频带分离验证：原声低频带存活、旁白中频带清晰、全曲峰值 ≤ 限幅上限、时长锚定原声、不保留原声时低频带近静音对照）。
3. **验证**：前端 43 文件 319 项通过（原 310 + 新增 9）、`npx tsc --noEmit` 通过；后端 184 通过/0 失败（修复签到测试后回到基线）。浏览器端勾选「保留视频原声」的完整 UI 流程未验证，已记入候选清单。

## 本轮完成

工作包 2 剩余缺口：智能体计划可编辑/拒绝，以及已有项目的增量修改候选。

- 计划新增可选 `prerequisites`、`writeScope` 和 `blockers`，界面展示前置条件、预期写入范围、阻塞项、模型与时间，并明确“执行状态：未执行”。
- 计划支持编辑、确认、拒绝；拒绝只改变计划状态，不修改剧本、素材或镜头；项目文本变化后计划过期，不能确认或继续生成候选。
- 空项目继续使用角色/场景/分镜拆解候选。
- 已有剧本或镜头的项目新增增量修改候选：模型只返回新增/修改对象，按稳定 id 合并；写入前展示差异，未提及的对象、关键帧、视频和版本保持不变。
- 增量候选在应用前再次校验计划、项目快照和引用；过期或引用无效时拒绝写入。

## 改动文件

- `types.ts`：`AgentPlanStep`、计划 `blockers`、拒绝状态、`AgentRevisionProposal` 及项目字段。
- `services/agentPlan.ts`：可选字段解析、`updateAgentPlan`、`rejectAgentPlan`、提示词补充。
- `services/agentBreakdown.ts`：应用拆解时清理增量候选。
- `services/agentRevision.ts`（新增）：增量候选解析、校验、差异合并、网关请求。
- `components/CanvasAgent.tsx`：计划编辑/拒绝、阻塞项展示、增量候选差异确认。
- `tests/agentPlan.test.ts`、`tests/agentRevision.test.ts`（新增）、`tests/agentRevisionGateway.test.ts`（新增）。

## 验证

- `pnpm test`：42 个测试文件通过、1 个跳过；307 项通过、3 项跳过、0 项失败。
- `pnpm test:all`：后端 184 项通过、3 项跳过、0 项失败。
- `pnpm build`：通过。
- `npx tsc --noEmit`：通过。

## 浏览器实测（2026-10-29 晚）

隔离数据库 `manga_studio_test`、临时测试用户、合成项目数据，未调用真实模型：

- 新建项目 → 画布 → 键盘移动节点（40px → 70px）→ 等待已保存 → 刷新 → 重新打开，坐标恢复为 70px。
- 注入待确认计划：摘要、步骤、前置条件、预期写入范围、阻塞项正确显示；编辑摘要并保存后仍为待确认，确认后显示“已确认 / 执行状态：未执行”。
- 注入已确认计划的增量候选：差异列表显示 4 项变化；确认写入后旧镜头关键帧、视频区间和版本保留，候选清除，新场景和新镜头写入正确项目。

## 浏览器 FFmpeg WASM 补充验证（2026-10-30）

使用两个有效 MP4 样片（4s/6s，1935×1080，H.264+AAC）直接调用 `mergeShotsToSingleMp4`，未调用真实模型：

- 快速合并路径：进度到 100%，输出 blob 1,070,268 字节，下载文件名 `ffmpeg-browser-test.mp4`。
- 字幕烧录路径：进度到 100%，输出 blob 942,906 字节，可读取元数据为 10.016s / 1935×1080；截图确认中文字幕“浏览器导出测试”正确叠加。
- 此前样片 `shot1_db.mp4` 缺少 moov atom，属于损坏文件；此前“卡在 82%”实为编码进行中，不是卡死。
- 本次通过拦截 `anchor.click` 验证下载触发，未确认浏览器实际落盘；未点击“制片导出”页面的真实导出按钮，未验证配音 TTS/BGM 混音。

## 未完成 / 待人工验证

- 未验证真实文字模型生成的计划/候选质量；本轮浏览器测试使用注入数据。
- 未执行真实图片/视频生成或付费调用。
- 自动调度生成、可中断的步骤执行不在本批实现范围。
- 计划拒绝已验证（状态 rejected、项目内容未变）；切项目并发编辑、生成任务中断/刷新恢复、大项目画布性能仍需浏览器验证。
- 浏览器端成片导出 UI 与下载落盘已验证（合成样片）；AI 配音 TTS 路径、部分片段缺音频轨的失败路径仍未验证。

## 浏览器验证步骤（待执行）

1. 在隔离测试库登录测试用户，新建项目并输入故事。
2. 打开项目画布，生成计划；编辑步骤后确认，刷新确认计划仍在且标记为未执行。
3. 拒绝计划，确认剧本、角色、场景、镜头未变化。
4. 空项目确认计划后生成拆解候选，确认写入。
5. 已有内容的项目确认计划后生成增量候选，核对差异列表；确认写入后检查未提及的镜头关键帧、视频和版本仍在。
6. 刷新、切项目、重新打开，确认计划与候选按项目隔离且不会自动执行生成。

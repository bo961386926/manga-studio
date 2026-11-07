# 项目持续创作工作台实现计划

> 面向执行者：按 executing-plans 在当前会话逐任务实现，优先复用既有业务对象与网关。

**目标：** 落实用户 2026-11-01 已确认的 Flova 对标目标，交付首批“选中对象—带引用修改—审核差异—媒体选版—进入制作和导出”的真实工作区，并加入跨镜头连续性记录。

**架构：** 保留当前分支与项目保存机制。画布和列表展示同一对象；独立预览面板复用镜头版本服务。局部修改使用受限 scope，模型返回和应用时双重检查越界；项目级计划机制继续兼容。历史随项目保存；连续性文本在实际生成前注入。

**技术栈：** React 19、TypeScript、Tailwind、Vitest、现有模型网关。

## 已确认与实施裁量

- Locked：持续创作、局部修改、成果保留、整集交付；沿用 V2 基础与旧项目。
- Discretion：本批采用列表/画布切换、中间预览、右侧助手；深色 slate 背景、cyan 强调、现有字体；14px 正文/12px 辅助/18px 标题，4/8px 间距，按钮至少 44px。
- 设计检索两次偏向落地页，未采纳其 hero/pink 建议；按现有编辑器样式与通用可访问性规则适配。Variance 3、Motion 2、Density 7；无装饰性动画。
- 本批边界：本地实现与模拟接口验收，不自动调用付费模型、不部署；自由连线、技能市场和完整多轨编辑按既定后续路线推进。

## 文件职责

- `services/workspaceContext.ts`：对象引用、局部修改边界、活动记录、连续性文本、制作检查。
- `services/agentRevision.ts`：接入局部范围请求、校验、具体字段差异。
- `types.ts`：向后兼容增加修改范围、活动、连续性字段。
- `components/ProjectCanvas.tsx`：选择、视图切换与布局联动。
- `components/WorkspaceInspector.tsx`：素材预览、角色/场景引用、版本比较选用、连续性编辑与制作入口。
- `components/CanvasAgent.tsx`：选中范围、持续历史、局部修改候选与审核。
- `components/StageDirector/index.tsx`：将连续性约束注入真实关键帧和视频生成。
- `components/StageExport/index.tsx`：导出前可见的缺失/待复核提示。

## 任务

- [x] 1. 先写行为测试：局部范围拒绝越界、只改指定对象、旧媒体/版本保留、过期候选不能应用、来源图不被混入文字模型请求；运行看到失败，再实现。
- [x] 2. 增加制作上下文服务与可选字段，测试删除对象、缺参考、连续性衔接、项目隔离和历史重载。
- [x] 3. 打通助手范围与差异审核，保存本次用户要求和成功/失败结果，刷新后不自动重发文字任务；保留原计划路径。
- [x] 4. 实现列表、画布、独立预览，支持首尾帧与视频候选对照、采用版本及进入现有镜头制作/导出。
- [x] 5. 连续性记录在生成入口生效；导出前展示缺失镜头与输入变化提示，不把“有文件”当人工验收。
- [x] 6. 跑相关测试、完整前端测试、构建和类型检查；本地浏览器用模拟项目与网关验证选中—修改—审核—选版—刷新—导出入口；记录未验证项。

## 关键行为断言

```ts
expect(previewRevision(project, scopedProposalForAnotherShot)).toBeNull();
expect(applyRevision(project, scopedProposal)?.shots[1]).toBe(project.shots[1]);
expect(applyRevision(changedProject, scopedProposal)).toBeNull();
expect(selectShotVersion(shot, oldVideo.id).interval?.videoUrl).toBe(oldVideo.url);
```

验证命令：`rtk proxy npm test -- --run`、`rtk proxy npm run build`、`rtk proxy npx tsc --noEmit`。测试只使用本地/模拟调用；真实付费样片与生产环境验证单独记录。

## 执行记录

首批任务已完成，具体验证与后续边界见 `docs/创作工作台首批实施与验收-2026-11-01.md`。真实付费模型与 PostgreSQL 环境未纳入本次模拟验收；UI 检测器缺失，采用实际浏览器人工检查。未提交或部署。

# XGENT Skills

XGENT 的 [Agent Skills](https://skills.sh) 集合,可安装到 Claude Code、Cursor、Codex 等支持 skill 的 Agent 中。

版本变更与历史记录见 [CHANGELOG.md](CHANGELOG.md)。

## 安装

列出并选择安装公开的 skills:

```bash
npx skills add XGENT-ai/skills
```

`phoenix-ui` 不在此命令的默认列表中,由下方 npm 安装器统一安装和更新。

只安装指定 skill:

```bash
npx skills add XGENT-ai/skills --skill dev-plan
```

## 项目辅助工具（Claude Code / Codex）

本仓库同时以 [`@xgent-ai/skills`](https://www.npmjs.com/package/@xgent-ai/skills) 发布到 npm,自带 `xgent-skills` 命令,可为任意项目安装 XGENT 的 Claude Code hooks(当前包含 statusline)与 [agents](#agents)、在项目 `.claude/settings.json` 中启用对应配置,装上随包的 [Phoenix UI](#phoenix-ui) 设计工具,并可选安装 Codex 或 Claude Code 的 goal 上下文收尾提醒。npm 发布包与仓库的 `xgent-skills install` 统一默认安装 [Phoenix Diagram](docs/phoenix-diagram.md):

```bash
# 在目标项目根目录执行(也可显式传目录:npx @xgent-ai/skills install <dir>)
npx @xgent-ai/skills install
```

选项:

| 选项 | 说明 |
| --- | --- |
| `--no-phoenix-ui` | 跳过 Phoenix UI,仍安装 XGENT 的 hooks、agents 与 settings;保留已装版本及旧 Phoenix UI hooks,也不处理 impeccable |
| `--keep-impeccable` | 保留旧 impeccable,与 Phoenix UI 共存;默认(交互时回车、无交互环境)删除所选工具目录中项目级及个人级 impeccable 入口、hooks 与 skills 锁记录,不备份 |
| `--no-phoenix-diagram` | 跳过独立 Phoenix Diagram,不删除已装版本,也不处理 archify |
| `--keep-archify` | 保留旧 archify,与 Phoenix Diagram 共存;默认(交互时回车、无交互环境)删除所选工具目录中项目级及个人级 archify skill 与 skills 锁记录,不备份 |
| `--release-dir=DIR` | 离线安装 Phoenix UI engine:使用已核验的 release 目录,不联网 |
| `--diagram-release-dir=DIR` | 为 Phoenix Diagram 使用匹配的完整离线目录 |
| `--providers=a,b` | 指定本次安装的 harness 目录(如 `--providers=.claude,.cursor`);`codex` 识别 `.agents/.codex`,Diagram skill 只写 `.agents`;默认按已有目录选择,空项目用 `.claude`;未选中 `.claude` 时不写 XGENT 的 hooks 和 settings |

Phoenix UI 和 Phoenix Diagram skill 均由 npm 安装器随匹配引擎安装与更新，已通过 `metadata.internal: true` 从 `npx skills add XGENT-ai/skills` 的默认发现列表排除，避免独立更新 skill 后与引擎版本不一致。

安装是幂等的:hook 和 agent 文件按内容比对,只在有变化时覆盖;`settings.json` 按顶层 key 合并。`install` 在写入前统一选一次 provider,XGENT 部分和两个 Phoenix 工具都用这个结果:选中 `.claude` 时写入 hooks、settings 和 `.claude/agents/`(Claude Code 和 Cursor 都读取),选中 Codex 时写入 `.agents/agents/`。全部只读预检通过后才按 XGENT、Phoenix UI 顺序写项目;再安装 Phoenix Diagram。两个 Phoenix 工具由各自的 Rust 执行器直接覆盖写入。后段失败保留前段结果,重跑同一命令即可。Diagram 的离线安装与使用见 [docs/phoenix-diagram.md](docs/phoenix-diagram.md)。

`install` 不创建或修改 `AGENTS.md`,也不询问是否安装模板。安装完成后会提示:可在 agent 对话中使用 [optimize-agents-md](skills/optimize-agents-md/SKILL.md),以 opinionated DSL(Odyssey/ODC)改良已有的 `AGENTS.md`;不喜欢这套风格可以忽略。Claude Code 用 `/optimize-agents-md`,Codex 用 `$optimize-agents-md`,由用户自行选择是否使用。

### Agents

`install` 会装入以下 agents。除 `phoenix-ui` 外,它们用到的 skill 需用 `npx skills add XGENT-ai/skills` 另装。缺少必加载 skill 时,`agi-agent` 会停下说明,其余 agent 继续工作并在汇报中写明。

| Agent | 用途 | 必加载 skill | 按需 skill |
| --- | --- | --- | --- |
| `agi-agent` | `agi-mode` 运行中的委派 | `agi-mode`(由 agent 自行读取) | — |
| `backend-rust` | Rust 后端实现 | `rust` | `sql-optimization`、`debugging` |
| `backend-typescript` | 服务端 TypeScript 实现 | — | `sql-optimization`、`debugging` |
| `backend-go` | Go 后端实现 | — | `sql-optimization`、`debugging` |
| `backend-python` | Python 后端实现 | — | `sql-optimization`、`debugging` |
| `frontend-react` | React 网页前端实现 | `react`、`modern-web-guidance` | `phoenix-ui`、`debugging` |

`dev-plan` 生成的计划会让主 agent 把编码任务交给技术栈匹配的 agent。重装会覆盖同名文件,项目要自定义时请另取文件名和 `name`。

## Phoenix UI

只有 `phoenix-ui` skill 随 Phoenix UI 工具附带，`phoenix-diagram` skill 随 Phoenix Diagram 工具附带；其余所有 skill 均独立于这两个工具。

Phoenix UI 是 XGENT 自主维护的设计工具,版本、规则与发布由本仓控制,三方许可见 `dist/phoenix-ui/NOTICE.md`。它只随 npm 安装器分发:`install` 安装 `phoenix-ui` skill 与匹配的 engine,不注册 Phoenix UI hooks。重装时清理所选项目工具中旧版自动注册的 Phoenix UI hook；明确用 `phoenix-ui hooks on` 启用的配置、其他 hooks 和 XGENT statusline 保留。UI 验收仍走 SDLC 的 `review-ui`。design-md、design-reference、ui-pattern-research、review-ui、apply-ui-review 由 `npx skills add XGENT-ai/skills` 独立安装和更新,Phoenix 不覆盖或比对它们的版本。对话里用 `/phoenix-ui`(Codex 用 `$phoenix-ui`);终端命令为 `npm exec --package=@xgent-ai/skills -- phoenix-ui --help`。

Phoenix UI 适用于独立网站、应用和嵌入式界面等 UI 项目。`phoenix-ui init` 可独立完成产品上下文初始化,不依赖其他初始化 skill。subagent 与并行策略由 coding agent 自主安排,Phoenix 不额外要求询问或等待授权。

- **engine**:按包内 `dist/phoenix-ui/VERSION.json` 的摘要校验后放进 `~/.phoenix-ui/bin/<版本>/<平台>/<engineSha256>/`(`PHOENIX_UI_HOME` 可改),新旧项目的引擎可共存,Phoenix UI 和 Phoenix Diagram 均只支持 macOS Apple Silicon (`darwin-arm64`)、Linux x64 和 Linux ARM64，不提供 macOS Intel 或 Windows 引擎。引擎不可用时，安装在写项目前停止。支持的平台可用 `--release-dir=DIR` 离线安装 UI；不受支持的平台可同时传入 `--no-phoenix-ui --no-phoenix-diagram` 跳过两个工具。hook 与 context 运行时不联网补下载。
- **素材与图片**:`phoenix-ui media` 检索并取用开放授权素材（只进 `.phoenix-ui/media/`，仅用于设计稿与方案预览），`phoenix-ui prep-image` 批量导出交付图片；参数与来源保留说明见 [使用文档](docs/phoenix-ui.md#素材命令media)。
- **取证与走查**:`phoenix-ui capture` 按步骤取多视口、多状态的截图并自检有效性,是 Web 完工轮的默认证据;界面有主要操作流程时,同一轮以全新上下文派出 `phoenix-ui-ux-walker` 做盲测走查。自检最多两轮,`review/inspect/` 与 `review/confirm/` 分别保留首轮和确认的证据,修后确认只记录结果,剩余问题交评审;送审后保持页面与证据不变,等待评审结论后继续。见 [取证命令](docs/phoenix-ui.md#取证命令capture)。
- **中文排版**:`phoenix-ui detect <url>` 的页面扫描含五条 `xgent/cjk-*` 规则（行高、行长、末行孤字、数字与单位分行、字体回退）,`typeset` 对以汉字为主的正文按 25–40 字行长与 1.6–1.75 行高评估。见 [XGENT 自有检测规则](docs/phoenix-ui.md#xgent-自有检测规则)。
- **方案对比与设计指引**:`phoenix-ui compare` 把已做出来的整页方案（本地 HTML、本机地址、截图,可含现状基线）放进一张本机对比页并排比较,用户在页上选定后选择直接回到对话。skill 另有四组指引:模糊评价先翻译成可观察的变量清单,用户回复后再动手、动效的编排与手感、演示数据与图标及三类结构的补验、交付后最多三条带代价的下一步。见 [方案对比页](docs/phoenix-ui.md#方案对比页compare) 与 [设计指引增补](docs/phoenix-ui.md#设计指引增补)。
- **已有工具**:Phoenix UI 和 Diagram 都是可重新安装的工具：安装直接覆盖工具文件，不备份旧版、不创建安装事务目录，不提供普通安装回滚。中断后重跑安装即可；成功安装会清理旧安装记录和备份。业务源码、工具生成的业务数据及其他 hooks 保留。发现旧 impeccable 时默认删除，可用 `--keep-impeccable` 保留。

安装、支持矩阵与渠道说明见 [docs/phoenix-ui.md](docs/phoenix-ui.md)。

## Skills 列表

以下按用途分组列出 `skills/` 中的 skill。点击名称查看使用条件与完整流程。

`review-*`、`apply-*`，以及 `ui-prototype`、`agi-mode`、`arena`、`reflect` 等入口设了 `disable-model-invocation`，只能由你显式调用：Claude Code 用 `/名称`，Codex 用 `$名称`；模型不会自行发起。其余 skill 仍按 `description` 自动匹配。

### 需求、计划与评审

| Skill | 说明 |
| --- | --- |
| [prd](skills/prd/SKILL.md) | 撰写或优化 PRD，明确产品目标、FR/NFR、UAT、分期与终验，可按授权录入 SPMS |
| [crd](skills/crd/SKILL.md) | 固定由提出方使用：起草或修订需求、整合接收方回复；已定的整改/迁移要求一次写全要求与验收、只收实际阻塞并由本方裁定；待协商条目基于目标和长期成本明确本方立场，收敛契约及 Q&A，不将未发送等同草案 |
| [crd-respond](skills/crd-respond/SKILL.md) | 固定由接收方使用：已定要求直接承接、只报实际阻塞、完成后一次回告；待协商条目独立评估长期方案、明确本方结论并收敛 CRD 答复，或回告实现结果；需改码时生成带来源 CR 与完成回写约定的计划，不实施。仅原样追加/收录不重评或生成计划 |
| [ui-prototype](skills/ui-prototype/SKILL.md) | 显式设计、修订或确认可交互 UI 原型。按期用模拟数据走关键任务，交付可运行预览、实拍与分范围的确认记录；不改产品代码，不代替正式验收 |
| [dev-plan](skills/dev-plan/SKILL.md) | 基于需求、仓库规则与代码事实撰写或评审可执行计划，明确开发对象、排除与外部前置；CR 来源可追溯，对应请求完成后回写答复，支持跨对话续做 |
| [discuss-dev-plan](skills/discuss-dev-plan/SKILL.md) | 找出开发计划中影响实现的关键技术决策（架构、技术路线、选型），查证后给方案与推荐，用 Ask User 类工具逐项讨论，结论回改计划并存 decisions；外部依赖缺口转 resolve-blocked |
| [spec-human-decision](skills/spec-human-decision/SKILL.md) | 用本地 HTML 表单确认 PRD 功能、发送前的 CRD 请求或接收方答复、开发计划的架构与功能取舍；表单内可写全局共识，生效后以它为前提改写受影响内容；修订稿下一轮再确认，按结果修订文档，完成后保存一份 HTML 决策终稿，可经用户确认提交为 SPMS 报告 |
| [test-plan](skills/test-plan/SKILL.md) | 从验收标准设计连续用户任务和传统用例，覆盖正常、边界、权限、并发；按授权写 SPMS 草稿，交接执行入口但不运行 |
| [story-points](skills/story-points/SKILL.md) | 按客观因子估算故事点，回写 SPMS 规划点数并复核 Sprint 容量 |
| [review-prd](skills/review-prd/SKILL.md) | 核实代码现状，评审产品价值、体验、AI、SMAR、UAT 与分期终验，默认将完整报告落盘并回读核验 |
| [review-dev-plan](skills/review-dev-plan/SKILL.md) | 评审开发计划是否与代码事实吻合、架构与技术路线是否先进可持续而非补丁凑合，输出评审报告 |
| [review-code](skills/review-code/SKILL.md) | 评审未提交变更、commit 或分支差异，可对照开发计划并重走最关键的验收路径，输出有证据的报告；整份计划复审用 `review-code <计划>`，局部通过不改执行状态；只剩 P2 时由用户决定是否继续 |
| [review-prd-dev-gaps](skills/review-prd-dev-gaps/SKILL.md) | 核对 PRD 与开发交付，将遗漏、合理变更和待拍板差异分流，交互 Triage 后按需调用 dev-plan 生成 gaps plan |
| [apply-code-review](skills/apply-code-review/SKILL.md) | 核实并按整类情况修复代码评审问题、补证和回写，交回前由新 agent 检查一次修复 diff；满足复审条件才按原范围交接，整份计划不附修复区间，否则给解阻与续做动作 |
| [review-ui](skills/review-ui/SKILL.md) | 代码评审后可选的 UI/UX 验收：按容器结构增量取证并实测空间关系，同状态共图，复用有效历史与 apply 材料；默认一位独立评审先看当前画面再读旧结论，检查变化和未关闭项，继承未受影响的已通过结论，默认每个单元 ≥ 8/10 且没有未关闭的 P0/P1 才通过；需补证时交 apply-ui-review 执行补证后独立复审；检测到 Phoenix UI 时可用 `phoenix-ui capture` 采集，并为有主要操作流程的单元加盲测走查（差距来源「盲测走查」） |
| [apply-ui-review](skills/apply-ui-review/SKILL.md) | 按 UI 验收报告与有效勘误执行修复、补证与解阻，对照目标核实；布局变化复查容器、相邻区域及整页；停滞预警先诊断，有结构性根因才重构，提交登记后交回复审；来源为「盲测走查」的差距先在真实页面复走确认，修后复走同一路径并记录 |
| [apply-doc-review](skills/apply-doc-review/SKILL.md) | 可只传评审报告，沿报告的原文档引用定位并修订 PRD 或开发计划，复核并记录逐条处置结果 |
| [resolve-blocked](skills/resolve-blocked/SKILL.md) | 查证解阻；需用户拍板、补证或协调外部依赖时用工具阻断式问答，外部请求用 CRD 交接，存 decisions 并回改计划，最终列全剩余阻塞和用户动作 |

把上述 skill 串成完整交付流水线（想法 → PRD → 分期 → 每期开发与验收路径走查 → 交付）的方法见 [AI Native SDLC](docs/ai-native-sdlc.md)，含各环节产物路径约定与按需使用的测试工具。

**手动闭环**：各 SDLC skill 结束时先给明确判定，再给可直接复制的下一条命令（Codex 写作 `$<skill>`，Claude Code 写作 `/<skill>`），由你决定是否执行。`P1`、`P2` 表示期次（Phase）。

需要逐项确定功能或技术决策取舍时，可在 PRD、CRD 或开发计划成稿后使用 `spec-human-decision <文档>`：生成本地 HTML 确认表，每项简述功能与价值，开发计划另列架构决策及备选、功能做法；CRD 在发送前确认提出方的请求与期望配合方式，或接收方 `crd-respond` 拟好的答复。一次提交确认、驳回或附说明修改（改选列出的备选方案可免说明），修订稿与受影响条目下一轮再确认，并同步文档与决定记录。表单顶部可写全文必须遵守的全局共识，生效后写入文档的「全局共识」节并据此改写受影响内容；`prd`、`dev-plan`、`crd` 生成的文档都带这一节，下游逐条继承对本方已生效的条目（对方 CRD 中未获本方接受的共识仍是提议），`review-prd`、`review-dev-plan` 按它审查。完成后合并保存一份只读 HTML 终稿；SPMS 可用时询问是否提报，项目未明确则一并询问目标。这是可选的用户决策环节，技术评审与开工条件仍按下述回路核对。

计划成稿后想就影响实现的关键技术决策（架构、技术路线、选型）先讨论拍板时，使用 `discuss-dev-plan <计划>`：agent 自行查证，每个决策给 2–3 个可行方案并把有证据的推荐放首位，用 Ask User 类工具逐项提问并等待明确答复；结论写入计划的决策表/ADR/U-* 及受影响章节，讨论经过存入 decisions 记录，按真实条件重判状态。外部依赖缺口仍交 `resolve-blocked`。

1. （可选）`prd` → `review-prd <PRD>`：需要修改时 `apply-doc-review <报告>`；可交接后 `dev-plan <PRD> P1`。临时或小任务可直接从 `dev-plan` 开始。
   - 新页面、重设计或复杂交互可先用 `ui-prototype <PRD> P1`，未分期省略期次。默认生成可交互原型，支持同机直连时给出浏览器标注地址。点选、框选或画箭头后批量提交，Agent 改稿、复验并给出新版地址，直到你确认或暂停。不便直连时用 `review.html` 离线导出批注，也可回复文字或发圈选截图。换会话用 `ui-prototype <原型记录>` 续接。默认记录在 `docs/design/<代号>-P1/prototype.md`。已有适用确认稿直接随需求交给 `dev-plan`。也可在 PRD 前用需求描述探索；探索不自动定案，确认设计不授权实施。
2. `dev-plan`（成稿时列出验收路径请你确认）→ `review-dev-plan <计划>`：新计划为 `Proposed`（撰写时已确认阻塞则 `Blocked`），不直接 `Ready`。需要修改时 `apply-doc-review <报告>`，由它改判 `Blocked` 或 `Ready`，评审只发现状态待改判也走这一步；之后 `Blocked` 用 `resolve-blocked <计划>`，自行查证，需用户处理的决定、前置和跨项目协调必须用 Ask User 类工具提出并等待明确答复，不能仅输出聊天消息；收到答复后继续处理，外部缺口实际用 `crd` 创建/续写本地请求，不自动发送；最终开头列全剩余阻塞、各方需提供什么、用户具体动作和解除条件，不只给重跑命令。先推进具体 CR 或本方验证，解除条件满足后再运行以重判就绪，`Ready` 用 `/goal 按 <计划> 开发`。从 PRD 派生的计划在顶部「需求来源」记录 PRD 与期次，开发范围区分本方改动与外部前置，不因端到端目标代建依赖系统。
3. `/goal` 开发：开始时把计划顶部执行状态从 `New` 改为 `In Progress`；最后由没有参与开发的新 agent 在真实后端走通计划里的验收路径（从 PRD 的 UAT 选 3–5 条真实任务，成稿时请你确认一次），卡点修复或经你接受才算完成；按计划的提交点分阶段提交，全部里程碑完成后最终提交，SHA 记入完成记录并把执行状态改为 `Code Complete`，结束时提示 `review-code <计划>`。来自 CR 的计划按顶部合同，在对应请求或明确子范围实现且约定检查通过后追加实现结果答复，保留历史、余项及回告链接；不等同发布或对方验收，未能回写时保留恢复动作。
4. `review-code <计划>` 从完成记录登记的提交与未提交改动确定范围，并核对全部里程碑、退出条件与最终提交。需要修复或需由 agent 补证时用 `apply-code-review <报告>`（按计划约定提交并登记 SHA）；所审范围的必要整改、验证和回写都完成才给复审命令，整份计划复审还须满足计划完成条件。仍受阻就先解阻，再按原报告续做；不属整改范围的计划余项回里程碑续做。独立复审循环至通过或你明确本期放过；复审只剩 P2 时由你选择：修复后再复审、修复后自验，或本期放过。修复按整类情况处理，小问题要新增数据表、迁移或改接口约定，或修过两次仍未关闭时，先问你接受、收窄功能还是继续修；交回前由新 agent 检查一次修复 diff。初审一次查清记录里未经你确认的已知不足。整份计划复审仍用 `review-code <计划>`，自动推导修复增量，只补核未关闭、未覆盖或受影响的部分。指定提交区间只验收该范围，不改执行状态；若计划仍在 `In Review`，用前述计划命令完成整体验收。评审整份计划时，review-code 开始即把执行状态写为 `In Review`，通过验收或你放过时写 `Review Passed`；apply-code-review 不改。评审能自行取得的证据在本轮补齐，仅无法自行取得的权限、资料或决定请求你提供。
5. （可选）计划涉及界面时，`review-ui <计划>` 做 UI/UX 验收：按影响范围实测相邻区域、对照同类布局，按实际容器结构采集无遮挡代表帧，同页同状态共用截图；复用有效历史证据及已通过结论，默认一位全新上下文的独立评审，先看当前界面再核对旧结论，满分也须有具体依据，不按接近门槛自动增加评审；装有 Phoenix UI 时可加盲测走查，走查材料不进评审。续接时核对原轮勘误，区分剩余差距与建议；已通过的仅按用户要求打磨。需要修改时 `apply-ui-review <报告>`（按计划约定提交并登记 `UI修复` SHA），再回到 `review-ui <计划>` 复审，直到通过（默认每个单元 ≥ 8/10 且没有未关闭的 P0/P1）、停滞后交你裁定，或你明确放过。UI 修复动到逻辑时，再用 `review-code <计划>` 复审这些改动；只改样式、文案或布局的不退回代码评审。 需补证时同样交给 `apply-ui-review <报告>`，由执行 agent 补齐环境、数据与实测材料、处理差距后交回 `review-ui <计划或原范围>` 独立复审；只缺独立评审时续接 review-ui。仅无法自行取得的权限、资料或产品决定请求用户提供。没有代码、证据或阻塞条件变化时不新增轮次。

   UI 验收是独立的 agent 工作流，依据目标、真实证据和 Markdown 历史继续，不绑定工具、规则版本或文档指纹。可选用 Phoenix CLI 管理记录；不可用时保留其状态文件，继续记录评审与修复结果。CLI 操作成功不代表 UI 通过。
6. 通过后，计划来自 PRD 时可选 `review-prd-dev-gaps <计划>`：执行状态不是 `Review Passed` 时先问你是否继续；它不改执行状态，只在计划顶部记一行核查日期、报告与去向，供 what-next 识别。测试设计与执行、UI 验收同样不改执行状态。生成 gaps plan 时从第 2 步的 `review-dev-plan <gaps 计划>` 继续。

**跨项目入口按角色固定**：提出方始终用 `crd` 起草/修订需求、整合接收方返回稿、答复反问；接收方始终用 `crd-respond <CRD>` 评估/答复需求、续接提出方澄清或回告实现结果。双方收到文件或追加消息都不切换角色，归属不明先核实。条目分已定要求与待协商：已定的整改、规范升级、迁移或接口废弃由提出方一次写全要求与验收，接收方不逐项答复接受、不等再确认，只追加实际阻塞并在完成后一次回告，阻塞由提出方裁定；其余条目照下述协商。接收方对待协商条目默认在原文末追加有证据的评估答复，需改本方代码时实际调用 `dev-plan`（未决契约按就绪门标 `Blocked`），计划记录来源 CR、承接请求/子范围、回写文件与顶部完成回写约定，生成计划从第 2 步继续；完成回告核对适用证据后追加 RESP，不重开规划或改写历史。仅原样追加/收录不重新评估或生成计划，仅评估不落盘，仅答复不生成计划，不自动发送或实施。

在任意阶段通过 `$agi-mode sdlc <问题>` 或自然语言获取 [SDLC 指引](skills/agi-mode/playbooks/sdlc.md)：解释 PRD、CRD、计划与测试的分工，判断交接条件，选择下一步。手册随 agi-mode 分发；咨询默认只读，涉及项目现状时复用 what-next 核对证据，实际能力以当前项目和已安装技能为准。

这 17 个 SDLC skill 及 `agi-mode` 均在 `SKILL.md` 的 `argument-hint` 中提供参数提示。`<…>` 表示任务所需输入，可沿已有上下文或文档引用定位；`[…]` 是可选补充，`/` 分隔同一位置的备选，不是要求照抄的参数或新增命令解析器。例如：

```text
$crd-respond <接收方收到的 CRD 路径/链接/内容> [本方项目/仓库] [需求ID/范围] [仅评估/仅答复] [计划输出路径]
$review-prd <PRD路径/链接/内容> [上轮报告] [复审/完整评审] [问题ID/范围] [报告路径] [仅聊天]
$review-code [开发计划] [未提交/commit/A..B/基准分支] [上轮报告] [复审/完整评审] [问题ID/文件范围] [报告路径] [仅聊天]
$apply-doc-review <文档评审报告> [原文路径] [上轮报告/处置记录] [修复/仅复核] [问题ID/范围]
$spec-human-decision <PRD/CRD/Dev-plan路径/链接/内容> [功能ID/期次/范围] [输出路径] [仅讨论]
$ui-prototype <PRD/需求描述/原型记录> [期次] [旅程/范围] [探索/修订/确认] [输出目录]
$review-ui [开发计划] [页面URL/路由] [设计稿/目标图] [上轮报告] [复审/重建基线] [单元/范围] [门槛分] [报告路径]
$agi-mode <任务描述> 或 sdlc [流程/阶段/问题] 或 init-sdlc [PRD/计划/范围] 或 what-next [查询/更新] [PRD/计划/范围]
```

参数提示的展示取决于客户端对 `argument-hint` 的支持。未展示时可直接参考上述用法或各技能的 frontmatter。

5 个 `review-*` 支持“对照上轮报告复审修复效果”：逐项保留来源 ID，区分已解决、仍存在、部分解决、回归、待核实、不再适用和本轮未复核；新增问题单列，默认另存报告。代码旧问题的复核不受本次修复 diff 限制。`review-prd-dev-gaps` 会先核对已有 gaps plan，支持“仅报告”，避免重复规划。

`apply-doc-review` 与 `apply-code-review` 支持“继续修复”与“仅复核”：前者处理剩余问题，后者保留目标产物并保存必要处置记录；完全只读则仅聊天交付。重复执行先核对已有证据，无实质变化不改文件或时间；apply 的复核不自动成为新一轮独立 review。

项目状态与下一步查询使用 `agi-mode` 的 [what-next 流程](skills/agi-mode/playbooks/what-next.md)。查询默认只读；初始化/更新才保存，既有执行授权继续有效。

```text
使用 $agi-mode sdlc，解释从需求、CRD 往返到开发、验收和发布的交接。
使用 $agi-mode init-sdlc 初始化项目状态跟进。
使用 $agi-mode what-next 看当前项目状态和下一步。
使用 $agi-mode what-next 更新状态，核对并行计划和最近几轮评审。
```

`init-sdlc` 按需创建状态目录和索引，核实并登记现有材料；可重复运行，沿用已有台账并补齐缺项，不重置历史。兼容原有 `what-next 初始化` 写法。新台账使用协议 v4，日常只更新对象页中本次触及的 `facet + scope` 分段，不为每次进展或来源版本变化新增事件文件。初始化和状态查询的聊天交付按“业务主题 / 文档类型 / 原文文件路径”列出工作项，用通俗语言说明进展、具体阻塞及下一步的完成条件，并保留状态与证据码；写入的索引只留身份与入口，状态和下一步保存在对象分段。其他 SDLC skill 在台账启用后按仓内协议维护相关状态。

[状态目录约定](skills/agi-mode/references/workspace-layout.md)使用仓根 `.xgent-ai/sdlc/` **只保存开发状态**。PRD、开发计划、评审报告、实施/验收记录和证据继续按用户习惯存放，台账通过链接引用，不改变其路径或复制正文。

```text
.xgent-ai/
  index.md                          工作状态总入口
  sdlc/
    index.md                        本层导航与工作项快捷链接
    protocol.md                     状态回写和索引维护协议
    state-model.md                  固定状态、证据门槛和自愈规则
    status/
      index.md                      类型入口
      <prd|plan|review>/
        index.md                    对象目录
        <对象UUID>.md               各 PRD、计划、评审的状态
```

只有项目明确要求不可变审计，或并发/纠错事实无法由原产物及可取回版本保留时，才按协议新增 `events/<类型>/<对象UUID>/<事件UUID>.md`；事件模板和目录索引在首次需要时创建。旧事件保留原路径，状态页只链接历史入口和已核对末端，不抄全量 ID；未解冲突、待决和授权依据必须保留。

开发过程直接复用原计划的恢复快照/完成记录、里程碑实现与验收记录、评审及处置章节；台账保存当前判断和来源链接。里程碑推进、最终提交和整份计划完成均不另生成 event 总结。新建事件前先核对原记录，写明审计要求出处或无法由来源及当前页保留的具体事实，已有过程只引用。

每个实际创建的状态目录都有 `index.md`，非开发任务的 `tasks/` 及任务子目录也一样；不预建空目录。索引只列本层身份与入口，数量增多后可按领域/年份分片。已有对象只改正文时无需改索引，工作项快捷链接仅随对象选择或入口变化维护，不复制进度、证据、阻塞、下一步或事件计数。写入者按[索引维护规范](skills/agi-mode/assets/sdlc/protocol.md#目录索引维护)同步受影响入口，多机合并保留双方事实并核对来源，不能按机器时间覆盖；查询只报告缺项。

状态按对象拆分、页内按维度分段、历史按需读取。各段独立保存核查时间、来源版本、基线与适用范围，只更新本次触及的段落；页头只留共同身份，不写跨维度摘要。PRD 与计划保持多对多关系，每轮评审有独立状态 ID，原报告文件名不必改变；同轮评审结论与处置在同页分段，不再分别建事件。计划的里程碑完成数只在实施维度按原计划保留，事件总数与历史覆盖条数不手工维护。

[固定状态模型](skills/agi-mode/assets/sdlc/state-model.md) v3 保留既有状态与证据门槛：`dev-plan-ready` 表示可开工，`dev-plan-completed` 表示实施范围和规定验证已完成，保存粒度由仓内协议决定。what-next 会从 `.review.md`、`.codereview.md`、`.code-review.md` 等候选补查漏记评审，并从报告处置节、`.applied.md` 或实施记录核实整改。状态取原文记录支持的最强状态，证据质量单独标注：只有自述为 `provisional`，之后相关文件又有改动为 `stale`，依据矛盾为 `conflict`；只有没有可读依据才用 `unknown`。原计划状态滞后时按记录纠正并保留原文自述。查询只读重算，更新才保存修复；独立验收线枚举暂为 TBD。

相关撰写、评审、修复技能和计划实施模板遵循仓内回写协议，原产物落盘方式保持原有约定。已有台账不自动迁移或双写；明确要求精简/升级时可切换 v4，保留项目原则、授权、审计要求和旧证据，不批量删除历史。状态协议随仓同步，另一台机器无需安装所有技能也能回写；状态已同步不代表原文和证据已同步。安装 `agi-mode`：`npx skills add XGENT-ai/skills --skill agi-mode`。

### 开发、调试与质量

| Skill | 说明 |
| --- | --- |
| [architect](skills/architect/SKILL.md) | 实现前先设计类型、签名与模块结构，并在开发过程中持续校准 |
| [debugging](skills/debugging/SKILL.md) | 按四阶段流程调查根因、定位问题并验证修复 |
| [agent-browser](skills/agent-browser/SKILL.md) | 检查与安装 CLI，默认以 stealth 模式启动浏览器访问站点（无头优先，被拦回退 headed 正式版 Chrome），连接已有浏览器，用快照定位控件，处理文件与剪贴板，诊断 React、Web Vitals 和浏览器耗时 |
| [tdd](skills/tdd/SKILL.md) | 先用失败测试复现缺陷再改实现，适用于有明确廉价测试路径的 TDD 与回归测试 |
| [create-e2e-verification-skill](skills/create-e2e-verification-skill/SKILL.md) | 为用户选定的旅程（未指定时提名代价高、测试碰不到的候选）创建、维护 ODC 写成的 e2e-*：先按提交核查已有覆盖，可用 phoenix-diagram 的 statechart 建模推出场景，从真实入口运行并证明能发现故障；可供 agi-mode 复用 |
| [feature-demo](skills/feature-demo/SKILL.md) | 从开发计划或 git 范围找出新增的 Web 功能，在运行中的系统上回放固定脚本录成带字幕的视频，可配流程图或状态图，按统一模板生成以视频、用法与限制为主的报告，执行证据与重录方法留在本地维护记录，用户要求时发布为 SPMS 模板报告；检测到 Phoenix UI 时录制前用 `phoenix-ui capture` 开写拦截核对每个待录功能 |
| [mcp-release-qa](skills/mcp-release-qa/SKILL.md) | 发布前验证 MCP server：用真实协议会话对照源码与文档核能力，测失败路径并留下可复现证据 |
| [clean-artifacts](skills/clean-artifacts/SKILL.md) | 清理评审、测试日志和截图等过程文件，处理误入 Git 的文件并补齐忽略规则；保留必要记录，按单独授权执行历史瘦身 |
| [react](skills/react/SKILL.md) | 编写和评审 React 组件，处理 Hooks、Effects、渲染性能、数据请求与 React 19 迁移 |
| [rust](skills/rust/SKILL.md) | 编写、评审、重构、测试和调试 Rust 代码，按所有权、API、错误、性能、Tokio、unsafe/FFI、Cargo、宏、行为模式及 Bevy 等场景提供指引 |
| [sql-optimization](skills/sql-optimization/SKILL.md) | 分析 SQL 执行计划，优化查询、索引、分页与批量操作 |
| [use-decision-model](skills/use-decision-model/SKILL.md) | 接入 [System One（TypeSafe 原厂与第三方兼容实现）](skills/use-decision-model/references/system-one.md)、OpenAI Decisions 或 Gemini Decisions；查阅离线 [Patterns](skills/use-decision-model/references/patterns.md) 与 [Cookbooks](skills/use-decision-model/references/cookbooks.md)，换模时重新校准阈值 |
| [security-audit](skills/security-audit/SKILL.md) | 沿数据流与组件交互审查注入、认证授权、密钥泄露、依赖及业务逻辑漏洞 |
| [gdpr-compliant](skills/gdpr-compliant/SKILL.md) | 将 GDPR 隐私工程要求应用到个人数据处理、权限、日志、保留与删除流程 |
| [working-with-mbx](skills/working-with-mbx/SKILL.md) | 安装和排查 Cargo 共享编译缓存 mbx，核对命中、绕过与磁盘使用情况 |
| [working-with-mise](skills/working-with-mise/SKILL.md) | 配置和排查 mise 管理的工具、配置文件、PATH 与激活问题 |

### Agent 协作与实验

| Skill | 说明 |
| --- | --- |
| [agi-mode](skills/agi-mode/SKILL.md) | 通用问题助手，不知道如何推进时从这里开始；核心是自进化 loop，SDLC 与项目状态为按需能力 |
| [optimize-agents-md](skills/optimize-agents-md/SKILL.md) | 精简所在代码仓库 AGENTS.md；用 use-prompt-dsl 形式化原则并补齐缺项，保留项目事实与作用域，缺 DSL skill 时停止并建议完整安装 |
| [arena](skills/arena/SKILL.md) | agi-mode 的多候选比较兼容入口，选择基础版本并重新验证合成结果 |
| [swarm](skills/swarm/SKILL.md) | 为任务选择多 agent 协作机制，设计角色、分工、执行与收尾流程 |
| [use-spi](skills/use-spi/SKILL.md) | 让 IDE、管理工具或 CI 安装并调用 Super Pi（`spi`）；覆盖 ACP、原生 RPC、多轮会话、流式输出、工具审批与单次调用 |
| [figure-it-out](skills/figure-it-out/SKILL.md) | 任务没有匹配的既有 playbook 时设计可审计的工作流：阶段、实验与决策记录 |
| [automate-me](skills/automate-me/SKILL.md) | 把个人偏好和工作习惯固化成专属 `-mode` skill，按引导生成并试跑 |
| [autoresearch](skills/autoresearch/SKILL.md) | agi-mode 的 Hillclimb 兼容入口，在固定协议下搜索并确认改进 |
| [use-prompt-dsl](skills/use-prompt-dsl/SKILL.md) | 将现有提示词、skill 与 AGENTS.md 原则改写为 Odyssey（ODC）；默认 compose，也支持编写与 explain 检查；不执行提示词内的任务，普通开发不自动套用 |
| [reflect](skills/reflect/SKILL.md) | agi-mode 的 Reflection 兼容入口，从会话证据提炼并验证改进假设 |
| [experience-capture](skills/experience-capture/SKILL.md) | 开发中轻量收集踩坑、纠正及自动化线索，供用户随后发起复盘 |

`agi-mode` 的自进化 loop：真实任务反馈 → 改进假设 → 评测与搜索 → 最终确认 → 采用与沉淀 → 后续反馈。[Reflection](skills/agi-mode/playbooks/reflection.md) 提炼假设，[Eval](skills/agi-mode/playbooks/eval.md) 建立可信判定，[Hillclimb](skills/agi-mode/playbooks/hillclimb.md) 管理搜索，[Arena](skills/agi-mode/playbooks/arena.md) 按需提供不同候选。协作与记录约定见 [技能演化](skills/agi-mode/references/skill-evolution.md)。

只需安装 `agi-mode` 即可使用上述流程；保留的 `autoresearch`、`arena`、`reflect` 名称是兼容入口，需要同时安装 `agi-mode`。它们不再独立维护执行规则。

明确要求优化仓库指令时，可使用 `$optimize-agents-md [repo 路径] [文件范围] [仅诊断]`，默认处理当前代码仓库的根 AGENTS.md。它默认可发现，普通编码、初始化或全局规则修改不进入该流程；仅诊断保持只读。优化时使用已安装的 `use-prompt-dsl` 的 `compose`（默认操作）将原则压缩为 Odyssey RULE 片段（直接嵌入 AGENTS.md，无外层包装），按语义去重并补齐原则素材中缺失的编码准则，保留项目事实、授权和作用域。缺少 DSL skill 时停止，建议完整安装本仓 skills；安装检查和优化流程只属于 skill，不写进目标 AGENTS.md。无需同仓评测任务，文件精简不等于已证明行为质量提升。

`experience-capture` 可独立安装，默认允许自动选择；本仓 `AGENTS.md` 也提供触发约定。它只在开发的自然间隙，把当前上下文已有的线索用 3–4 行保存到 `.xgent-ai/experience/`，不打断主任务，不额外检索取证或回读完整记录；没有合适间隙则跳过，纯咨询和只读任务不落盘。自动选择不等于可靠的后台事件监听；其他项目可在自己的 `AGENTS.md` 中约定出现这些信号时读取已安装的 skill。任务结束后用 `$agi-mode 复盘` 或 `$agi-mode reflect` 深入挖掘、查找和核对证据；默认给出建议并回写已审条目的处置，明确授权沉淀时落实到 know-how、playbook、principle 或自动化工具。

整体方法见 [agi-mode 自进化方法论](docs/agi-mode-evolution-methodology.md)，说明样本沉淀、重放、进化实践和能力评估，以及通用方法与业务实践案例的边界。

### 文档、表达与图示

| Skill | 说明 |
| --- | --- |
| [documentation-writer](skills/documentation-writer/SKILL.md) | 基于代码事实编写和更新 README、API、架构、代码库说明与用户手册 |
| [patent-disclosure-cn](skills/patent-disclosure-cn/SKILL.md) | 根据研发材料编写或修订中国专利交底书（发明、实用新型、外观设计），以公开查新供撰写参考；不做独立检索、正式申请文件或专利布局 |
| [phoenix-diagram](skills/phoenix-diagram/SKILL.md)（仅 npm 安装） | 十三类 Rust 图解（含状态机模型检查、数值图表与逐词标注），四类结构图可标记变更、Mermaid 语义转换、仓库来源、五语言离线阅读与可内联静态图；明确请求时提供品牌资源、本地预览、架构比较；实际图像审核与[安装说明](docs/phoenix-diagram.md) |
| [elintp](skills/elintp/SKILL.md) | 将技术主题或文档改写成面向非研发读者、带图示的通俗 HTML 说明 |
| [summarize](skills/summarize/SKILL.md) | 将需求、计划、Issue、文档或主题整理为 HTML 报告，并提交到指定 SPMS 项目的报告区 |
| [humanize-writing](skills/humanize-writing/SKILL.md) | 改写机械、夸大或模板化的文字，使表达自然、直接 |
| [meeting-minutes](skills/meeting-minutes/SKILL.md) | 整理会议议题、决定、负责人、截止日期与后续行动，生成会议纪要 |
| [pardon](skills/pardon/SKILL.md) | 补充必要上下文，用当前会话语言把上一条回答重新讲清楚 |
| [how](skills/how/SKILL.md) | 用代码证据讲清模块如何工作、分层与归属；设计理由用 `why` |
| [why](skills/why/SKILL.md) | 追查设计取舍、回归或事故背后的原因；运行时行为用 `how` |
| [teach](skills/teach/SKILL.md) | 由一个具体改动或子系统切入，讲清是什么、怎么运转、为什么这样设计 |

### 设计与转化

| Skill | 说明 |
| --- | --- |
| [ui-loop](skills/ui-loop/SKILL.md) | 按获奖级视觉标准设计或打磨页面，逐项自检、对标、修补并循环复验，直到所有检查维度无可见改进 |
| [design-reference](skills/design-reference/SKILL.md) | 寻找视觉参考并形成有来源的 brief；可读 Phoenix context，已接受方向按授权保存原文和路径/hash 映射供恢复 |
| [design-md](skills/design-md/SKILL.md) | 提炼和维护 DESIGN.md，保留规范并报告偏差；可读 Phoenix 原文/解析覆盖，写入仍按用户决定与证据 |
| [ui-pattern-research](skills/ui-pattern-research/SKILL.md) | 比较交互方案并交付状态与验收条件；可读 Phoenix 产品/已接受方向，业务能力仍核实实际接口 |
| [kpi-dashboard-design](skills/kpi-dashboard-design/SKILL.md) | 设计 KPI 仪表盘的指标选择、信息层级与数据可视化 |
| [landing-page-conversion-audit](skills/landing-page-conversion-audit/SKILL.md) | 审查落地页、销售页或结账流程的转化障碍，按预期收入影响排序修复建议 |

### XGENT Portal 接入与发布

| Skill | 说明 |
| --- | --- |
| [portal-app-init](skills/portal-app-init/SKILL.md) | 用 ODC 为 Portal App 创建或合并 `AGENTS.md` 门户约定，不维护 `PRODUCT.md` / `DESIGN.md` |
| [portal-dev-setup](skills/portal-dev-setup/SKILL.md) | 在 App 仓库中启动、体检和排查 Docker 一盒门户，完成本地联调 |
| [portal-external-app](skills/portal-external-app/SKILL.md) | 接入以 Docker 镜像交付的外部服务，核对 manifest、注册、路由、权限与交付契约 |
| [portal-micro-app](skills/portal-micro-app/SKILL.md) | 开发嵌入门户的微应用前端，处理 SDK 握手、导航、授权与 iframe 交互 |
| [portal-app-exchange](skills/portal-app-exchange/SKILL.md) | 配置和排查跨应用 OAuth Token Exchange、交换白名单、授权与 scope |
| [portal-logging](skills/portal-logging/SKILL.md) | 将应用日志与遥测接入门户，配置采集器、写入身份、日志流和字段口径 |
| [xgent-image-push](skills/xgent-image-push/SKILL.md) | 构建并推送 App 镜像到私有 Harbor，预检链路、镜像架构、tag 与保留策略 |
| [xgent-app-release](skills/xgent-app-release/SKILL.md) | 使用发布令牌提交前端产物、镜像和 manifest 变更，处理发布提案与发布故障 |
| [use-llm-gateway](skills/use-llm-gateway/SKILL.md) | 为 App 接入 LLM Gateway 统一 `/v1` 调用面，迁移旧调用并排查凭证、幂等与媒体任务 |
| [use-task-gateway](skills/use-task-gateway/SKILL.md) | App 接入 Task Gateway 跑异步任务，处理鉴权、幂等、进度与结果回收 |
| [use-workflow-service](skills/use-workflow-service/SKILL.md) | 判断 workflow 与 Agent + Skill 的分工，并按 Portal 接入与编排 |

## 目录结构

每个 skill 位于 `skills/<name>/` 目录下,包含一个带 `name` 与 `description` frontmatter 的 `SKILL.md`:

`description` 用于加载前的技能选择,按「触发条件与关键排除条件 → 核心产出」组织。整条建议不超过 250 字符,中文不超过 200 字符并尽量在 100 字符左右;前 100 字符应能独立表达适用边界。这是本仓库的编辑目标,不是所有 coding agent 的统一截断上限。

`when_to_use` 补充 `description` 没覆盖的同义说法、触发短语或示例请求,不重复正文条件;客户端把它拼在描述后参与选择,不读取该字段的客户端仍按 `description` 触发。

容易混淆的限制要紧跟触发条件,例如「仅写/评审计划,不用于按计划实施」,不能放在长段落末尾或只留在正文。操作步骤、完整错误码清单、工具细节和重复的双语说明放入正文或 references;精简后检查前缀是否仍表达原意,不要直接机械截字。

```
skills/
└── dev-plan/
    ├── SKILL.md          # skill 主体(必需)
    ├── references/       # 补充参考文档
    ├── scripts/          # 辅助脚本
    └── evals/            # 评测用例
```

## License

除另有声明外，本仓库采用 [MIT](LICENSE) 许可证。

`skills/software-copyright-docs/` 是基于第三方项目维护的修改版，包含本仓库对该 skill 的修改，按 [GNU AGPLv3（AGPL-3.0-only）](skills/software-copyright-docs/LICENSE) 分发；上游来源、版权及修改声明见 [NOTICE.md](skills/software-copyright-docs/NOTICE.md)。本仓库默认的 MIT 许可证不替代该目录的许可证。

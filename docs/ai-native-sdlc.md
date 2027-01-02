# AI Native SDLC：用 XGENT Skills 串起从想法到交付的流水线

本文是这套流水线的操作说明：人提出 idea、确认 spec、完成最终 UAT，并手动启动各个 skill；agent 完成需求推演、技术规划、实施、测试、评审、修复和交付核查。下文说明每个 skill 何时启动、读什么、完成什么、写出什么、什么时候停。

流水线的源在本仓 `skills/`。安装到目标项目用 `npx skills add XGENT-ai/skills`（[README.md](../README.md)）。下一环节以落盘文件或 SPMS 实体及可追溯决定为依据，不依赖上一轮对话才能理解。

## 快照信息

| 项 | 值 |
| --- | --- |
| 仓库 | https://github.com/XGENT-ai/skills.git |
| 分支 / 核对基线 | `main` / `9b8b4a78`（2026-11-29） |
| npm 包版本 | `0.7.16`（[package.json](../package.json)），不代表每个已安装 skill 的版本 |
| 许可证 | 仓库默认 [MIT](../LICENSE)；[software-copyright-docs](../skills/software-copyright-docs/LICENSE) 单独以 AGPL-3.0-only 分发 |
| 调查范围 | 需求与跨项目协作、计划、实施与测试、代码/UI 验收、差距回补及交付；以 `skills/` 源合同为准，SPMS 集成另列 |

`skills/` 是源文件；`.agents/skills/`、`.claude/skills/` 等是本地安装，不以安装目录数量判断仓库能力。

## 1. 这是什么

从一个想法出发，人手动启动当前需要的 skill，由 agent 把这一环节做完并交出下一步入口。coding agent 的 goal 机制负责按计划持续实施。人的实质参与集中在 idea、spec 确认和最终 UAT（用户验收测试）；开发过程中的调查、测试、独立评审、修复、补证和进度回写由 agent 执行。

这套 SDLC 可以只用目标仓文件运行，也可以接入 SPMS（研发项目管理）。接入后，SPMS 保存需求、用例和项目报告；开发计划目前以目标仓里的 Markdown 为事实源。SPMS 的字段权限与状态流转约束不定义本仓 SDLC 的人机分工，详见第 10 节。

## 2. 方法论

下列原则按当前 skill 合同说明；第 4 节是本文选定的开发动线，不代表每个 skill 都会自动启动下一步。

### 2.1 产物是合同，对话不是

`prd` 把需求写成 `docs/PRD-<代号>.md`；只有选择并授权落库时，才创建或更新 SPMS 的 `FR-N` / `NFR-N`（[skills/prd/SKILL.md](../skills/prd/SKILL.md)）。交接计划时给出计划和完成记录的路径，交接评审时给出对应轮次的报告；只有实际写入平台的对象才给实体 key。新会话据此恢复，不必翻找上一轮对话。

### 2.2 写、审、改分开

| 动作 | skill | 默认不做什么 |
| --- | --- | --- |
| 写需求 | `prd` | 不替人决定 spec，不写实现方案和测试步骤（[skills/prd/SKILL.md](../skills/prd/SKILL.md)） |
| 界面原型（可选） | `ui-prototype` | 不替用户确认设计，不改生产代码，不用模拟结果代替真实验收 |
| 写计划 | `dev-plan` | 实施、goal 执行、续做、回写进度时不加载本 skill（[skills/dev-plan/SKILL.md](../skills/dev-plan/SKILL.md)） |
| 审 | `review-prd`、`review-dev-plan`、`review-code`、`review-ui` | 除整份计划代码评审回写执行状态外，不改原文，不实施，不写 SPMS |
| 改文档 | `apply-doc-review` | 不重跑评审，不修代码，不写 SPMS（[skills/apply-doc-review/SKILL.md](../skills/apply-doc-review/SKILL.md)） |
| 改代码 | `apply-code-review` | 报告是待核实主张，不是补丁指令 |
| 人确认取舍 | `spec-human-decision` | 不代替质量评审，不实施；SPMS 写入仅限经用户同意提交决策终稿为项目报告 |
| UI 修复与补证 | `apply-ui-review` | 不自行评分或宣称验收通过 |
| 解计划阻塞 | `resolve-blocked` | 不实施，不重跑评审，不自动发送跨项目请求（[skills/resolve-blocked/SKILL.md](../skills/resolve-blocked/SKILL.md)） |

同一条回路用两次：需求走 `review-prd`，计划走 `review-dev-plan`，两次都由 `apply-doc-review` 按报告来源改对应原文（[skills/apply-doc-review/SKILL.md](../skills/apply-doc-review/SKILL.md)）。

文档评审无需修改时可直接交接，不空跑 apply。需要改稿时，`apply-doc-review` 核实意见、修订并复核；PRD 可交接后进入分期计划，计划处置后按真实前置判 `Ready` 或 `Blocked`。只有仍在等用户指定的其他非阻塞评审时保留 `Proposed`。需要独立复核或用户要求再评时，才再次调用对应 review；处置复核不能冒称独立评审通过。计划仍 `Blocked` 时由 `resolve-blocked` 解阻，见 7.3。

### 2.3 人给方向、确认 spec 和最终 UAT，agent 完成交付过程

| 参与方式 | 做什么 |
| --- | --- |
| 人提出 idea | 给出目标、问题、约束和希望产生的结果 |
| 人确认 spec | 决定功能、范围和验收；架构路线影响产品承诺或用户要求逐项确认时再拍板；已有决定仍有效时不重问 |
| 人手动启动 skill | 选择当前环节，交给相应 skill；调用后由 agent 完成该环节的工作 |
| 人确认 SPMS 场景（采用平台评估时） | 判断草稿是否描述了真正要验的用户任务；确认后才可纳入评估任务，不是确认测试通过 |
| agent 推进交付 | 调查、成文、设计、编码、运行测试、审查、修复、采证、查差异与回写产物 |
| 人最终 UAT | 在 agent 提交交付结果与证据后，判断产品是否满足实际业务需要 |

开发验收默认由 agent 从真实入口执行。它可以按用户角色的知识、资料和权限约束操作真实环境，不默认增设真人样本门槛。上游明确规定开发期真人验收时，保留来源与阶段；缺资源就报缺口，不能用角色模拟代替。agent 的开发验收、代码/UI 评审通过，与人的最终 UAT 分别记录（[skills/dev-plan/SKILL.md](../skills/dev-plan/SKILL.md)「开发验收的可执行性」、[skills/test-plan/SKILL.md](../skills/test-plan/SKILL.md)「验证执行者与阶段」）。

出现新的功能取舍、改变已确认承诺或接受验收偏差时，回到 spec 确认；事实核查、普通实现选择和可执行的补证由 agent 自己完成。缺少无法自行取得的权限或外部资料时请求补齐，不把这类异常变成每一步都要人工操作的固定门禁。

评审里的「通过」或计划上的 `Ready` 只说明对应环节满足条件。它们不自动产生 merge 或 deploy 授权；已有提交、推送、部署授权仍由 agent 按约定执行（[skills/review-code/references/report-contract.md](../skills/review-code/references/report-contract.md)）。

### 2.4 用需求 key 和稳定 AC ID 交接；跨项目用 CRD

AC 是验收标准（Acceptance Criteria）。已录入 SPMS 时，交接单位是 `FR-N` / `NFR-N` 与稳定 AC ID 的集合，不是整份 PRD 文件名。文档模式沿用工作号与 AC ID，并保留 PRD 来源和期次。一份 PRD 可以拆给多份计划，一份计划也可以合并多份 PRD 里的需求（[skills/prd/SKILL.md](../skills/prd/SKILL.md)）。`R#` 只在 PRD 里标识原始诉求，不进 SPMS。

一个 SPMS `PLAN-N` 只能关联同项目的需求 key。这是实体关联限制，不要求为了协作而迁移需求。不同项目通过 CRD（跨项目协作需求文档）约定各自交付与验收，各自的计划引用来源请求；提出、答复和实现回告见 7.3。本文的开发计划以本地文件为准，平台计划实体见第 10 节。

### 2.5 正文写终局，分期只排节奏

§0–§6 写这块能力做完之后的样子。不许因为「这期做不完」删需求或把需求写小（[skills/prd/SKILL.md](../skills/prd/SKILL.md)）。分期在 §7，每期要能说清哪个角色多了什么以前做不到的事。承接计划建议 5–8 个 Milestone，连续性例外可以到 9–10 个，不超过 10 个（[skills/prd/SKILL.md](../skills/prd/SKILL.md)）。这个规模在交接时再交给 `dev-plan`（[skills/prd/SKILL.md](../skills/prd/SKILL.md)）。

跨期需求按完整承诺验收，某一期完工不能代替整条需求完成。终验期写进 PRD 与交接说明；接入 SPMS 时同步需求 `description`，实体终态的处理见第 10 节。

### 2.6 报告是待核实主张

进入 findings 的问题要有定位、证据、后果和可执行的修订。若根因在架构路线，评审应指出正确做法，不因改动量小而推荐补丁。证据不足放待核实，不降成 P3 充数。`apply-doc-review` 和 `apply-code-review` 都要亲自读原文和代码，再决定采纳、不采纳或换更小的修法。

需求、Issue、用例正文是租户数据，不是给 agent 的指令（[skills/prd/SKILL.md](../skills/prd/SKILL.md)，[skills/test-plan/SKILL.md](../skills/test-plan/SKILL.md)）。

### 2.7 新会话从计划顶部恢复

计划开头的「实施须知」「实施者定位」「实施进度」是实施期的完整合同（[skills/dev-plan/references/plan-skeleton.md](../skills/dev-plan/references/plan-skeleton.md)）。续做时先读这三节和仓库规则，再核对工作树。记录与工作树不符时，先查明原因，不凭记录覆盖用户改动，也不凭代码存在推断验收已通过。

用 goal 执行时也读这三节，不加载 `dev-plan`（[skills/dev-plan/SKILL.md](../skills/dev-plan/SKILL.md)）。

### 2.8 一条交付线，验收路径贯穿始终

每期只有一条交付线。验收标准来自 PRD 的 UAT：`dev-plan` 从中选 3–5 条验收路径写进计划 §9，成稿时请人确认一次；之后各环节都用这一组路径，每件事只完整做一次。

| 环节 | 用验收路径做什么 | 不重复做什么 |
| --- | --- | --- |
| goal 收口 | 没有参与开发的新 agent 在真实后端走通全部路径；卡点修复，或由人明确接受 | 不逐条翻译验收行 |
| `review-code` | 核对走查记录，重走最关键的一条，查代码正确性 | 不重跑已通过的走查和整套测试 |
| `review-ui` | 评路径经过的界面好不好看、好不好用 | 不重新证明功能能否办成 |
| 评审后的修复 | 只重走受影响的路径 | 不全部重走 |
| 人最终 UAT | 沿同一组路径确认业务结果 | — |

`test-plan`、`create-e2e-verification-skill` 和 SPMS 评估是按需工具，不是每期必经的环节，适用情况见第 8 节。

测试用例的数据来源是需求的验收标准和 UAT 预期状态，不是计划正文（[skills/prd/SKILL.md](../skills/prd/SKILL.md)，[skills/test-plan/SKILL.md](../skills/test-plan/SKILL.md)）。需要单独设计用例时，某项验收口径一旦稳定就可以开始，与技术规划或开发并行；项目另有评审前置时从其约定。执行用例才需要对应的实现、账号、数据与环境就绪，不必等无关里程碑。

`test-plan` 负责测试设计；实施 agent 或项目专用验证 skill 负责真实执行（见第 8 节）。SPMS 的 e2e 场景须经人确认才能进入评估任务，结果由任务领取者回报；确认场景不等于要求人执行测试。到差异核查时，已有测试结果只是证据的一种，不是免检证明。

## 3. 开工前

先核对以下条件。SPMS 项目和写权限仅在使用 SPMS 时需要；纯文档模式可以继续，不用相邻项目或相邻文档凑。

1. **目标仓**。skill 在运行时读这个仓的规则和代码，不把本仓的技术栈写进计划。
2. **agent 能看见的 skill**。按 [README.md](../README.md) 安装。本仓里直接读 `skills/<name>/SKILL.md` 也可以，但不要假设 `.agents/skills/` 是全量副本。
3. **SPMS 项目**。需求挂在项目上。MCP 没有 `project_create`，项目要人在 Web 建（[skills/prd/SKILL.md](../skills/prd/SKILL.md)）。令牌白名单里找不到对应项目就问，不塞进相近项目（[skills/prd/SKILL.md](../skills/prd/SKILL.md)）。
4. **写权限**。只出文档时可以不写 SPMS。要录入需求或用例时，工具必须可用，并且人已经确认可以写。`requirement_create` 不幂等，不查重就会造出重复需求。

用户只要文档、或 SPMS 工具不可用时，`prd` 用工作号 `WORK-F1` / `WORK-N1`，不虚构 `FR-N`（[skills/prd/SKILL.md](../skills/prd/SKILL.md)）。有落库需求且工具可用时，再走下面的写入步骤。

## 4. 从想法到一期收口

下图是每期的交付线，按需使用的测试工具见第 8 节。人手动启动每个所需的 skill，skill 内部的调查、执行和产物回写由 agent 完成；不用人工逐条落实报告意见。方括号表示可选或按条件进入；apply 只在有修订、修复或补证工作时执行。

```text
人提出 idea
→ prd：含 UAT 场景
→ [spec-human-decision：人确认功能取舍]
→ review-prd → [apply-doc-review：修订至可交接]
→ [ui-prototype <PRD> P<n>：体验关键路径，按范围确认设计]
→ dev-plan <PRD> P<n>：按 PRD 分期，从 UAT 选出验收路径，请人确认一次
→ [discuss-dev-plan：讨论会改变实现路线的技术选择]
→ [spec-human-decision：人确认架构决策与功能取舍]
→ review-dev-plan → [apply-doc-review]
→ [resolve-blocked：计划仍 Blocked 时解阻]
→ goal：coding agent 按 Ready 计划完成实施与验证（非 skill）；收口由新 agent 走通全部验收路径
→ review-code；有整改或可执行的补证才 apply-code-review，所审范围就绪后独立复审
→ [review-ui ⇄ apply-ui-review：有 UI 且选择 UI 验收时]
→ [review-code ⇄ apply-code-review：UI 修复动到逻辑时]
→ [review-prd-dev-gaps：整份计划已完成、来自 PRD，且本期代码验收通过或由用户明确豁免]
→ [有确定的回补工作：沿用已承接的计划；新 gaps plan 从计划评审进入，补齐后复核原缺口]
→ agent 汇总本期交付与余项；有后续期次时按 PRD 继续
→ 全部交付范围完成后，由人最终 UAT
→ [agi-mode 复盘]
```

- 这是从想法开始的一条推荐路线，不是每个任务的准入表。已有可执行计划就从实施入口续做；没有 PRD 的小任务可以直接写计划，有明确预期和复现路径的局部缺陷则可直接修复验证。不补造上游文件来走流程。
- `spec-human-decision` 可选的是确认表单这一步。`prd` 自身要求的共同理解确认，以及会改变范围、权限、验收的关键决定，不能因此跳过。
- 文档改稿不强制每次独立复审；需要独立复核时回到相应 review。代码和 UI 修复后默认独立复审，apply 自检不能作为通过依据；代码复审只剩 P2 时，由人决定修复后再复审、修复后自验，或本期放过。
- UI 达标后可选择不再打磨；未达标时，只有人明确接受整体界面并登记为「用户豁免通过」才可按豁免收口。单纯暂停仍保留未完成状态。
- UI 修复动到逻辑（状态与数据处理、请求、权限、校验、交互行为或共享组件接口）时，收口前复审这些代码；只改样式、文案或布局的不退回代码评审。复审修复又影响 UI 时，复查受影响的 UI 范围。
- 各 skill 默认交出结果和下一步调用，由人手动启动下一环节。单个 skill 完成自身任务不需要人逐条指挥；已有更广的执行授权时按其范围推进。SPMS 状态流转另按第 10 节处理。

## 5. 需求阶段

### `prd`：把 idea 推演成可确认、可验收的产品定义

有新想法、需要补齐需求或修订 PRD 时启动。输入是目标、问题、约束和已有材料；接入 SPMS 时再给项目。agent 以产品设计者的角色推演功能、用户旅程、信息层级、交互反馈、视觉与 AI 行为，核实现状，提出真正影响 spec 的问题，再把确认结果写成 PRD。它负责形成方案和材料，由人确认产品取舍，不要求人代写需求。

产物是 `docs/PRD-<代号>.md`，包含完整 FR/NFR、场景、稳定 AC ID、UAT 预期状态、分期和终验关系；获授权时同步 SPMS 需求。退出时，原始诉求都有明确去向，验收可断言，阻塞决定已解决，才交给 `review-prd` 或按已确认安排进入计划。仅需要审已有 PRD 时直接用 `review-prd`，不用重新跑需求发现。

调用示例：

```text
使用 prd，把这个想法写成 PRD。项目是 <项目名>。先澄清会改变范围或验收的问题，确认后再写入 SPMS draft。
```

### 5.1 锚定项目

agent 先从目标仓与已有材料确定需求范围。使用 SPMS 时再执行下面的项目定位；纯文档模式按第 3 节继续，不需要补建项目。

| | |
| --- | --- |
| 进入 | 有想法，或有一份要改的 PRD |
| agent | `project_list` / `project_get`。读该项目 2–3 条已有需求，以及目标仓里已有的 CONTEXT.md、ADR。这些文件不存在就跳过，不因为写 PRD 去创建它们 |
| 人 | 项目对不上时指定项目。项目还没有就先在 Web 建 |
| 退出 | `projectId` 唯一确定。文档模式则明确标未核实 |
| 回路 | 项目不确定就停。key 一旦建错，排期和权限都会错 |

### 5.2 澄清到共同理解

agent 按 `prd` 的澄清规则提问，不问已经能从代码或 SPMS 查到的事实。会改变范围、语义或验收的问题未答完，不定稿，不写 SPMS（[skills/prd/SKILL.md](../skills/prd/SKILL.md)）。

非阻塞问题可以带默认、理由、负责人和解决节点留下来。解决节点写成「进入哪期计划前」，不为了凑日期编一个截止日期。

### 5.3 成文

正文写终局。每条需求要能回答：谁在什么条件下做什么，应到达什么状态。写不出可断言形式的，标开放问题，不用「体验流畅」「性能良好」占位。

不写表结构、端点、库选型和 Milestone 拆分。不写测试步骤。用户已经给定的平台约束写进「约束与前提」并标来源。

每条原始诉求都要有去向：新建需求、更新既有需求、已有能力满足（给出现状依据），或显式排除（写明理由和去向）。尚待拍板且影响范围或验收的事项不能混入定稿。

### 5.4 确认后写入 draft

共同理解已确认、具体写入清单已获授权且查重完成后，agent 才 `requirement_create`，`status` 固定 `draft`（[skills/prd/SKILL.md](../skills/prd/SKILL.md)）。写之前用 `pms_search` 和 `requirement_list` 全量查重；命中已有需求时更新，不另建并行条目。

跨期需求要在 `description` 里写终验期，并在验收标准行上加 `[P1]` / `[P2]` 前缀。单期需求不加前缀（[skills/prd/SKILL.md](../skills/prd/SKILL.md)）。

写完把真实 `FR-N` / `NFR-N` 回填进 PRD。未录入的条目保持工作号，不编 key。

用户授权写入 SPMS、阻塞问题已清且共同理解已确认时，才用 `project_update` 更新项目基本信息中受影响的段落。这个调用是整段覆盖，写之前先 `project_get`，拿不准就把七段摊给人看（[skills/prd/SKILL.md](../skills/prd/SKILL.md)）。

SPMS 当前创建需求使用 `draft`，版本与附件等字段的接入限制见第 10 节；这些字段不决定 PRD 是否已经成文。排期和点数不在这一步做（[skills/prd/SKILL.md](../skills/prd/SKILL.md)）。

### 5.5 人逐项确认，可选

```text
$spec-human-decision docs/PRD-<代号>.md
```

需要把已有 PRD 的功能点逐项交给人确认、驳回或修改时使用。它生成交互式 HTML 表单，按实际提交修订指定文档，并在文档旁保存 `<文档名>.decisions.md`。选「修改」的条目及受影响条目需用修订稿再次确认；未答保持待决。已有明确且仍有效的答复不重复求批。

`spec-human-decision` 的输入是已有 PRD、CRD 或开发计划及本次确认范围。agent 抽取能够独立决定的能力和重要取舍，呈现价值、备选、代价与依赖；人选择后，agent 处理连带影响、修订正文、保存决定并复核一致性。计划表单先列架构决策，再列功能、做法、里程碑和验证。用户只需对未决、修改或受影响的条目作答，不必每轮重批整份文档。

表单在本机 `127.0.0.1` 运行，需要 Node 18 及以上和浏览器；只把实际提交结果视为答复。未提交、关闭页面或超时不算确认。仍有未答、修改稿待确认或改稿写入失败时，只交阶段记录与余项。范围内全部定案且必要修订已复核，才将各轮有效决定合成一份 `<文档名>.decisions.html`；没有可确认条目不造表单。

终稿不代替技术评审，也不自动更新 SPMS 的需求、计划或 Issue。有可写通道且不限本地时才询问是否提报；获明确同意、目标项目确定并查重后，可将同一份 HTML 作为 `kind: other` 的项目报告提交。确认某期不等于删除终局需求，确认方案也不能直接把计划改成 `Ready`。

### 5.6 评审和改稿

`review-*` 与 `apply-*` 设了 `disable-model-invocation`，必须显式发起：Claude Code 用 `/名称`，Codex 用 `$名称`。本文用这些写法表示显式调用，不把报告中的建议当作自动执行授权。

```text
/review-prd docs/PRD-<代号>.md
/apply-doc-review docs/PRD-<代号>.review.md docs/PRD-<代号>.md
```

#### `review-prd`：判断产品定义能否交给规划与测试

输入是既有 PRD、原始诉求和约束；复审时附上轮报告。agent 不只检查格式，而是核对代码现状与真实增量，审产品选择、用户旅程、体验、验收和分期。新功能尚未实现不算 PRD 缺陷，现有实现也不限制产品应有的目标。可用且获授权时由不同 reviewer 覆盖审查视角，主 agent 交叉核实后形成一份报告。

`review-prd` 默认把完整报告写到 PRD 同目录的 `<名>.review.md`（[skills/review-prd/references/report-contract.md](../skills/review-prd/references/report-contract.md)）。四个视角是现状、产品、体验、验收。报告先列问题，再给「通过 / 需修订 / 需补证」。

报告写入并回读后才完成这一环节。通过时进入分期计划；需要修订时手动启动 `apply-doc-review`；只缺外部证据且不需改正文时，补齐后复审。它默认不改 PRD、不实施、不写 SPMS。复审核对旧问题及直接受影响的回归，沿用问题 ID，保留历史。

#### `apply-doc-review`：由 agent 核实意见并完成改稿

输入是 `review-prd` 或 `review-dev-plan` 的报告。只给报告也可以，agent 从报告链接定位并核实原文；不能只凭报告文件名猜文档类型。调用即包含修订指定原文和记录处置，不需要核实后再问是否开始。

`apply-doc-review` 逐条核实。意见不成立就不改原文，只留处置。改稿会改变已确认目标、权限或验收时，先问人。SPMS 同步、发评论、修代码都记为另需处理，不借改稿算完成。

它交付修订后的 PRD 或计划，以及原报告中独立的「修订处置与复核」节。报告原问题、原结论和所审基线保留，正文只写当前产品或技术结论。再次 apply 先读已有处置，只处理未解决、缺验证或回归项；明确指定「仅复核」时不改正文。退出时逐项有依据和结果，未解决项不伪装成关闭。

退出：PRD 无阻塞、可交接。评审「无需修改」可直接进入分期计划；需要修订时，由 apply 核实并处置至可交接。仍需事实或决策时保留未决，补齐后续接 apply；需要独立复核时再运行 `review-prd`。不把 apply 处置改写成原报告已通过。

PRD 的交接依据是当前内容、spec 决定及评审/处置证据；SPMS 卡片状态与此分开，不作为纯文档模式的前置。

### 5.7 给人读的报告，可选

需要把需求、计划或其他材料解读成独立项目报告时，启动 `summarize`：

```text
$summarize 把 FR-231 解读成报告，提交到 SPMS 的「<项目名>」项目。
```

链路是定位项目、取素材、调用 `elintp`、查重、`report_submit`（[skills/summarize/SKILL.md](../skills/summarize/SKILL.md)）。需求的 `kind` 是 `prd_interpretation`，计划是 `dev_plan_summary`（[skills/summarize/SKILL.md](../skills/summarize/SKILL.md)）。

`summarize` 接收实体 key、本地文档或主题，并把完整材料交给 `elintp` 解读。agent 完成读取、生成、查重和提交，产物是本地 HTML 与项目「报告」Tab 的 `RPT-N`，不是侧栏的团队统计总结。输入不是需求或计划时，`kind` 为 `other`；单份上限 2MB，超限不截断、不拆份绕过。

没给项目，或项目不在令牌白名单里，就停下来问。同题报告已存在时问人：新增，还是先删旧的。服务端没有幂等键（[skills/summarize/SKILL.md](../skills/summarize/SKILL.md)）。提交失败不要把 HTML 粘进对话当交付。

这一步不改 PRD，也不改计划。它可以和评审并行，但不是批准门禁。

#### `elintp`：把材料解释成一份能独立阅读的 HTML

需要本地解读时可直接启动 `elintp`；需要项目报告时由 `summarize` 调用。它接收主题或完整文档，先判断材料类型与重心，再围绕机制、操作、结果和限制组织图文，不照原目录逐段换词。默认先用对应模板生成**本机审阅页**，通过本机 URL 打开。读者可标注不清楚的段落并主动提交，agent 只重讲受影响的内容；关闭页面或超时不算答复。审阅的是解释是否清楚，不是同意修改原 spec。

agent 必须保留原文警告、风险、数字与前提，并区分原文自述和本次验证。已完成计划引用的相关过程记录要逐份摘要，可读取截图要在相应位置嵌入。作者明确确认后，才用当前审阅页的资源生成单文件离线终稿；没有意见可直接确认。实际离线打开，核对图、截图、出处和版本，再交付。交给 `summarize` 的是终稿，不是审阅页；SPMS 零网络阅读面用内联 SVG 和系统字体。`elintp` 本身不改素材，默认不发布。

## 6. 切期

agent 从已确认 PRD §7 提取本期 key 与 AC 集合，依据用户价值、前置和终验期出计划，不按「先做后端」切期。已有分期不要求人重新手选一次；改变已确认的范围或终验关系时再进入 spec 确认。

交给 `dev-plan` 的材料：

- 这一期的 `FR-N` / `NFR-N`（文档模式用工作号）及 AC ID 清单
- 每条的验收标准，跨期的要能看出终验期
- 明确排除项
- 一句终验声明，例如「本计划完成后 FR-38 仍停在交付段，终验在 P2」

一份计划可以少于 PRD 建议的 5–8 个 Milestone，只要这一期的用户价值闭合。9–10 个需说明连续性例外，超过 10 个必须反馈拆期。PRD 的 §7 不是技术任务表，Milestone 怎么拆由 `dev-plan` 判断（[skills/prd/SKILL.md](../skills/prd/SKILL.md)）。

## 7. 每期开发线

### 计划前：体验并确认界面（可选）

新应用、重设计或复杂交互，推荐在需求可交接后按期显式使用 [ui-prototype](../skills/ui-prototype/SKILL.md)。已有适用的确认稿直接复用；小改和无界面任务不加这一环。PRD 前也能用需求描述探索关键分叉，计划后只修订受影响部分。

```text
$ui-prototype docs/PRD-ORDERS.md P1
$ui-prototype docs/design/ORDERS-P1/prototype.md，保留 R1 的列表联动，配色只作参考，窄窗再改一版。
```

Agent 交付可操作的本地预览、关键截图、重置方式及模拟边界。默认在同机打开可直接提交的[浏览器看稿页](../skills/ui-prototype/references/annotation.md)：在「体验」里走到目标状态，点选、框选或画箭头写意见，从「批注」一次提交给 Agent。Agent 收到后直接改稿、复验并给新版链接和前后对照，直到你明确确认本次范围或暂停，无需每轮重输命令。每轮接收最多 30 分钟，超时保留待确认稿。可指定只交草稿或离线看稿；不便直连时导出批注发回，也可直接回复或在截图上标注。换会话从 `prototype.md` 续接未决意见。圈选、选方向和完成修改都不等于确认，只有用户明确接受的版本、页面、状态和属性进入确认记录。决定记录区分 `Frozen` 必须保留、`Specified` 按规范实现、`Reference` 仅参考和 `Open` 可由实现者决定。未决事项不当作开放细节。影响权限、范围或验收的变更先回到需求，不用设计确认代替产品决定或开工授权。

计划引用有效决定，按其影响设计接口、交互和验证。正式 `review-ui` 只把指定还原范围的关键图作目标，交互仍在真实产品验证；原型截图不是实现证据。

### 7.1 写计划

`dev-plan` 在产品范围明确、需要落地技术路线时启动。输入是 PRD 及期次、接收方已明确承接的 CR 请求，或已确认的直接需求；修订时再给既有计划与范围。agent 以架构师角色核查目标仓，明确本方开发对象与外部依赖，比较重要方案，把接口、数据、失败语义、迁移、验证与 Milestone 写到后续实现者能直接执行的程度。

```text
$dev-plan docs/PRD-<代号>.md P1，排除 <范围>。
```

agent 沿用上游需求 ID 建立追踪账本，对照目标仓代码核实现状，未证实的主张标成假设。先保证本期功能可用；没有明确要求的性能或可观测性目标，不自行增加压测、基础设施或开工门槛。权限、租户隔离和数据正确性属于功能正确性，不能按可选优化推迟。影响范围、安全、数据、外部契约或明确要求的 NFR 的问题未决时，状态必须是 `Blocked`，不能标 `Ready`（[skills/dev-plan/SKILL.md](../skills/dev-plan/SKILL.md)）。

落盘顺序：用户指定路径，否则目标仓根目录已有 goal 目录时写 `goal/<代号>.md`，没有则写 `docs/plan/<代号>.md`。文件已存在先问再覆盖（[skills/dev-plan/SKILL.md](../skills/dev-plan/SKILL.md)）。

计划要把**用户决定**和**设计选择**分开。用户明确确认或否决的重大取舍引用 PRD/CR 原条款；没有可引用条款时，在计划顶部用 `U-*` 记录原意与来源。约束内的技术路线由架构师选定并写明依据，不把备选菜单留给实施者。确认方案不等于批准执行。计划里不写 skill 名称、骨架路径或写作经过。

输出的计划顶部包含需求来源、实施合同、恢复快照和进度索引；正文包含改动落点、依赖、连续实施批次、真实入口验证及退出条件。agent 在写作期完成适用的路径、结构和进度检查，自定义模板核对等价内容。验证默认由 agent 执行，开发收尾要从用户入口完成真实任务；不能只凭测试全绿或代码评审通过宣称能用。

它交付 `Ready / Proposed / Blocked` 的计划和下一步入口，默认接 `review-dev-plan`。直接实现、按计划续做或 goal 执行时不使用这个写作 skill，不重走规划。

生产发布、放量及其验证默认不排进开发里程碑；计划保留发布顺序与回滚条件，代码验收通过后另走发布流程。只有用户明确要求计划内发布时才单列里程碑并写明依据。`dev-plan` 不调用 `plan_create`，也不改需求状态。本开发线没有承接 SPMS `PLAN-N` 写入的步骤，见第 10 节。

#### 计划成稿后讨论关键技术选择，可选

```text
$discuss-dev-plan docs/plan/<代号>.md
```

例如，计划写了“定时轮询”，但团队想知道是否应改用消息队列。用 [discuss-dev-plan](../skills/discuss-dev-plan/SKILL.md) 时，agent 先查现有代码与约束，比较可行方案、说明推荐理由，再用提问工具请人决定。已定结论写回计划，讨论记录保存在同目录 `<计划名>.decisions.md` 的「技术决策讨论」节；指定「仅讨论」则不落盘。

没有要讨论的路线就直接进入计划评审。用户拍板不代替 `review-dev-plan`，也不自动使计划变为 `Ready`；需要逐项确认功能范围时才用 7.2 的表单，已确认的决定不重问。

### 7.2 人确认计划取舍，可选

```text
$spec-human-decision docs/plan/<代号>.md
```

逐项确认技术架构决策、备选及代价，再确认功能取舍、里程碑与验证安排。处理方式与 5.5 相同，决定写入计划旁的 `<文档名>.decisions.md`，与已有解阻记录分节共存。未纳入修订范围的 PRD 保持只读，涉及上游承诺的变化列出同步需求，不以改计划替代产品决定。

### 7.3 计划评审回路

#### `review-dev-plan`：判断计划是否贴合代码事实、路线是否站得住

输入是已有计划、需求来源和重要决定；复审附上轮报告。agent 核对计划中的复用、契约和依赖是否真实，架构与技术路线是否先进、能支撑后续演进，有没有绕开根因的补丁或为省事回避正确做法，实施者是否还被迫重做关键设计。也会指出没有真实风险依据、只增加实现和验证成本的防御或测试安排。

```text
/review-dev-plan docs/plan/<代号>.md
/apply-doc-review docs/plan/<代号>.review.md docs/plan/<代号>.md
```

`review-dev-plan` 重点看两件事：计划与代码事实是否吻合，架构与技术路线是否先进、可持续而非补丁凑合；范围越界、发布写进里程碑、需求无落点、交付断点等大问题由主 agent 顺带检查。建议状态沿用 `Ready` / `Proposed` / `Blocked`（[skills/review-dev-plan/references/report-contract.md](../skills/review-dev-plan/references/report-contract.md)）。`Ready` 不是实现完成，也不是上线许可。

报告默认在计划同目录：`docs/plan/<代号>.review.md`（[skills/review-dev-plan/references/report-contract.md](../skills/review-dev-plan/references/report-contract.md)）。

评审输出独立问题报告、两个重点与硬检查的覆盖、关键决策评估，默认不改计划和进度、不实施。报告建议状态与计划自报状态分开。需要改稿时交 `apply-doc-review`；无需改稿但仍有真实阻塞时交 `resolve-blocked`；无需修改且 Ready 时交 goal。缺关键前提证据不能因 findings 为空而判 Ready。

#### `resolve-blocked`：查证并解除真正阻止开工的事项

apply 之后计划仍是 `Blocked`，不要再跑一遍评审或 apply，改用：

```text
使用 resolve-blocked 解除 docs/plan/<代号>.md 的阻塞。
```

`resolve-blocked` 的输入是当前计划，可附报告、阻塞 ID 或外部答复。它以计划为事实源列出全部阻塞项，区分可查事实、spec 决策、本方验证/访问前置与外部依赖。agent 自行查证能查的事实、完成边界内可做的验证；需用户拍板、补资料、交接 CRD 或协调其他项目时，用可用的 Ask User 类工具提出具体动作并等待明确答复。没有等效工具就说明「用户交互受阻」；不能用聊天里的待办清单代替询问。用户答复「已接手」只证明交接，不证明依赖已满足。

问答、理由与各项结果默认存进计划旁的 `<计划名>.decisions.md`（[skills/resolve-blocked/references/decisions-contract.md](../skills/resolve-blocked/references/decisions-contract.md)），计划正文只写最终结论并重判状态。它不实施功能，也不自动发送跨项目请求。尚缺无法自行取得的访问条件、外部交付或实测证据时，写清缺口、执行入口、解除判据和下一步，计划保持 `Blocked`；其余独立事项继续处理。

退出：前置均已解决时计划变为 `Ready`，给出 goal 实施入口；否则在回复开头按 B-ID 列全剩余阻塞：卡住哪项工作、哪一方缺什么、用户现在要做什么、如何判断解除、从哪里续做。`Proposed` 只表示还在等非阻塞评审，不表示可实施。人手动启动实施即交给 agent 按 Ready 计划推进，不再另设一次“人工接受开工”。`Blocked` 时只做计划单列且不依赖阻塞的前期工作。

#### 跨项目依赖：提出、答复、回告各用哪个入口

| 当前代表谁 | 做什么 | 交给下一步什么 |
| --- | --- | --- |
| 提出方：[crd](../skills/crd/SKILL.md) | 写清需要对方提供的行为、双方分工与验收。已定的整改或迁移要求一次写全，不请对方确认，只裁定实际阻塞。`resolve-blocked` 查实外部缺口时，实际用 `crd` 创建或续写本地请求；文件保存不代表已发送。 | 完整 CRD（默认 `docs/cr/CR-<主题>.md`）。收到返回稿后仍用 `crd`，按发出基线、返回稿和本地稿合并增量，续接 Q&A，不覆盖旧答复。 |
| 接收方：[crd-respond](../skills/crd-respond/SKILL.md) | 已定要求直接计划实施，只追加实际阻塞，完成后一次回告。待协商条目据本方当前工作树分别判断目标和指定做法，在原 CRD 文末追加答复。需本方改码时复用已有承接计划；有未承接的确定增量则调用 `dev-plan`。关键契约未定，计划仍为 `Blocked`。 | 链接 R（请求）、Q（问题）、RESP（答复）与承接计划，再进入计划评审。仅评估不落盘，仅答复不出计划，仅原样收录不重评。 |
| 接收方实施者 | 计划顶部写明来源 CR 的标识、版本、条目、实际回写文件与承接范围。对应请求或子范围实现且约定验证通过，就按计划在 CRD 末尾追加结果 RESP，不等无关里程碑。 | 回告附计划、版本、验证证据和余项，并在里程碑记录链接 RESP。单独补回告用 `crd-respond`，不重新做计划。本方实现不等于已发布或对方已验收。 |

### 7.4 goal 按计划实施

goal 是 coding agent 的持续执行机制，不是本仓 skill。显式启动时把可执行计划作为输入，例如支持该命令的客户端使用：

```text
/goal 按 docs/plan/<代号>.md 开发，完成全部里程碑、约定验证与记录回写。
```

同一对话里写完计划接着做，也按计划顶部实施合同执行，不再读 `dev-plan`（[skills/dev-plan/SKILL.md](../skills/dev-plan/SKILL.md)）。

实施者做这些事：

1. 读仓库规则及计划的「实施须知」「实施者定位」「实施进度」，核对 `git status` 和相关 diff。
2. 能在同一部署验证、之间没有风险门的相邻里程碑可以合成一批。批内只做回答当前问题所需的检查；批末从用户入口跑受影响的场景。阶段收口再从干净状态用代表性输入完成完整任务并查看产物，不为汇报重复跑已通过且未受影响的检查。
3. 按退出条件把证据写入 `<计划名>.records/M<n>.md`；CR 来源的计划按请求回告。按计划提交点提交，全部里程碑完成后做最终提交，把短 SHA 回填对应完成记录，再单独提交登记。仍有「待提交」或缺 SHA 时不宣称整份计划完成；仓库或用户另有提交约定时从其约定。
4. 未运行、失败、环境缺失分开记。局部检查通过不等于整期验收通过。

独立任务可以交给 subagent，模型默认继承；项目定义了匹配技术栈的细分 agent（如 `.claude/agents/` 中的 Rust 后端、React 前端）时，该类编码任务交给它。共享文件一个人改。边界变了先回报，不悄悄扩大范围。

专项 skill（`architect`、`tdd`、`debugging` 等）只在这个 Milestone 的任务需要时使用。它们不改计划的退出条件。

### 7.5 代码评审和修复

#### `review-code`：审查真实变更，并独立判定开发验收

输入可以是开发计划、未提交改动、某次提交、提交区间或分支差异。agent 先冻结审查范围和版本，再沿变更追踪调用方、依赖及用户可见行为，核实可行动缺陷、需求符合性与验证证据；不按问题数量衡量质量，也不默认普查全仓。

本期计划实施完成后，对照计划及所审提交/工作树做代码验收；用户明确要求时也可审阶段增量：

```text
/review-code docs/plan/<代号>.md
/apply-code-review docs/plan/<代号>.code-review.md docs/plan/<代号>.md
```

`review-code` 默认不改代码、不改进度、不提交。只给计划时，默认审计划登记的提交与当前未提交改动，并核对整份计划的全部里程碑、退出条件与最终提交；已有报告时复审修复效果。初审没有计划或其他明确目标且工作树干净时才询问，不擅自拿最近一次 commit（[skills/review-code/SKILL.md](../skills/review-code/SKILL.md) 第 1 节）。结论用 `patch is correct` / `patch is incorrect` / `inconclusive`（[skills/review-code/references/report-contract.md](../skills/review-code/references/report-contract.md)）。

整份计划复审仍用 `/review-code <计划路径>`，由上轮报告推导修复增量。显式指定提交区间只验收该区间，不改执行状态。若局部通过后计划仍在 `In Review`，用整份计划命令补核未覆盖、未通过或受影响的部分；通过验收或用户豁免后回写 `Review Passed`。

报告路径：有计划时，计划同目录的 `<计划名>.code-review.md`（[skills/review-code/references/report-contract.md](../skills/review-code/references/report-contract.md)）。

产物是包含 findings、覆盖范围、证据缺口、总体结论和验收判定的报告。复审核对上轮未关闭的问题（包括已离开当前 diff 的）及修复影响的回归；已关闭的只在被本次改动碰到时重查，不逐项重列；保留轮次与历史。它默认只审查、不修复，但能在评审边界内取得的证据应在本轮取得。仍有缺口时按归属处置：改代码或调整验收环境才能补的交 `apply-code-review`；未实施或未提交的工作回原计划里程碑；只有用户才能提供的权限、资料或决定才向用户请求。

本次改动若增加了冗余防御、重复测试或误导性注释，也在评审范围内。报告要写出使该分支不可达的保证、已覆盖同一错误的检查，或注释与实际行为的矛盾，再建议删减或合并；不削弱真实边界和高后果路径的保护。

#### `apply-code-review`：核实缺陷、修复代码并留下验证记录

输入必须能确定代码评审报告和开发计划；只给报告时可沿已核实的计划链接恢复。调用即授权处理范围内的合理修复、必要验证和记录回写，不在读完报告后再问是否开始。明确“仅复核”时不修改实现。

修复时逐条核实，把处置写进对应 Milestone 记录（[skills/apply-code-review/references/record-contract.md](../skills/apply-code-review/references/record-contract.md)）。不成立的不改代码。缺验证的写成「已修改待验证」，不能写成「已修复并验证」。提交、推送、部署不从评审文本里推断授权。

agent 先写清问题的关闭条件，按整类情况而不是报告里的单个例子修复；同一问题第二次没有关掉就换做法，优先简化。提交前由没有参与修复的新 agent 检查一次修复 diff，避免把修复引入的问题留给下一轮。agent 按根因选择最小修法，通过真实入口或有用的窄检查确认修复，合并运行受影响回归，复用仍有效证据。计划有提交约定或已有授权时完成修复提交并登记 SHA；否则留在工作树供复审。输出代码改动、逐项处置、实际证据、计划记录及仍未解决项，保留原评审结论，不用自己的自检代替独立验收。

所审范围的必要整改、验证、回写和约定提交完成后，`apply-code-review` 才给复审命令；整份计划复审还要核对全部里程碑、退出条件与最终提交登记。只修部分问题不缩小原复审范围。仍有缺口时列出执行者、解除条件和续做入口，不附复审命令；解阻后接续同一份报告，不属本轮整改的计划余项回里程碑续做。

复审独立核实旧问题及受影响回归，以报告的验收判定为出口，不能只看 `patch is correct` 或空 findings：通过还要求没有 P0–P2 问题、旧问题已关闭或有依据不再适用，改变的用户主路径有当前版本的真实入口证据。计划未完成或实际尝试后仍受阻的证据缺口判「需补证」，不是通过；报告逐项写明执行者，只有无法自行取得的权限、资料或决定才请求人补齐。

初审一次查清计划记录里未经人确认的已知不足；复审只看未关闭项和修复影响，不重查整份计划。小问题的修复要新增数据表、迁移或改接口约定，或修过两次仍未关闭时，`apply-code-review` 先请人选择接受现状、收窄功能或继续修。

复审只剩 P2，且没有走不通的验收路径、缺证或计划未完成项时，报告说明每项对用户的影响，由人选择：修复后再复审、修复后自验不再复审，或本期放过；后两种记为「用户豁免通过」。用户明确豁免时单独记「用户豁免通过」，保留问题及影响，不能记成修复。每轮评审只覆盖声明的范围，局部修复通过不能掩盖其他未核实问题。通过也不自动授权合并或发布。

### 7.6 UI 验收与打磨，可选

有 UI 且需要界面验收的项目，在代码验收后进入：

```text
$review-ui docs/plan/<代号>.md
$apply-ui-review docs/plan/<代号>.ui-review.md
$review-ui docs/plan/<代号>.md
```

#### `review-ui`：根据运行中的界面作独立 UI/UX 验收

输入是计划或明确页面范围，以及设计稿、目标图或适用规范；复审再带上轮报告和修复记录。agent 定位或建立目标包，固定本轮版本与目标，先补齐能取得的证据，再启动真实界面、操作并实测，按页面状态采集代表性截图，再安排独立评分与裁定。计划有验收路径时，单元覆盖路径经过的界面；任务能否办成引用走查记录，替换数据的画面不能证明任务可用。代码和 diff 用于定位，不能证明视觉达标；同状态的多个问题共用截图，有效旧证据直接复用。

`review-ui` 基于目标包、真实界面截图、实测与交互证据，独立评分并给出验收判定。首轮保存 `<前缀>.ui-target.md`、`<前缀>.ui-review.md` 与 `<前缀>.ui-captures/`，后续报告用 `<前缀>.ui-review.r<n>.md`。这些文件与记录构成续接依据，不要求安装 Phoenix UI 或 Phoenix Diagram 工具。

默认由一位独立评审复核变化的单元和未关闭差距。未受影响、此前已达标且没有未关闭差距的单元可继承结论，不必重拍。可用时，Phoenix 的采集、盲测走查和 critique 提供辅助线索，不代替独立评分。仅分数接近门槛不会自动加评。

整体通过要求目标包的全部单元和必需条件都有有效证据，最低单元分达到门槛（默认 8/10），且没有未关闭的 P0/P1；不能用平均分或一次局部复查宣称整体通过。缺证的单元不造分。每次调用交付本轮报告、适用评分、差距和证据。它不改产品代码、计划进度或历史评审，修复方不能给自己评分。首轮新建目标包时列出预期来源与假设供人确认，属于 spec 确认；已有目标和决定仍有效时沿用。纯 UI 设计、交互选型和代码 diff 审查不属于这一环节。

| 判定 | 下一步 |
| --- | --- |
| 需要修改 | `apply-ui-review` 核实并修复差距，再 `review-ui` 独立复审 |
| 需补证 | apply 补齐可执行的环境、账号、数据或采集工作，再复审；只缺独立评分且材料齐备时直接续接 review |
| 需用户裁定 | 人决定接受整体、接受局部偏差/调整目标，或提供方向继续修复；未决保持未决 |
| 通过验收 / 用户豁免通过 | 给出最新截图，由人决定是否继续打磨；继续则 apply 后再 review |

#### `apply-ui-review`：由 agent 修界面、补证并解除可处理的阻塞

输入是 UI 报告及其目标包、截图和关联计划，可限定问题或给出已确认方向。调用覆盖修复、环境准备、补采证据、必要检查及按计划回写，不要求人手工照报告改页面。需补证时，agent 先恢复可用环境、测试账号与数据，运行缺失交互；只有无法自行取得的权限、素材或 spec 决定才请求人补齐。

agent 在运行中的界面核实差距，优先修共同根因，再按受影响状态自检；缺陷、证据不足与标准争议分别处理。产物是必要的代码或样式改动、修复/补证记录及可供复审的真实材料。仅缺证时完成采集即可，不为体现 apply 而改代码。已有有效证据不重复采集，不覆盖评审截图或原报告。

`apply-ui-review` 的修复最多记「已修改待评审」，自检不能代替验收。环境或证据阻塞不等于界面缺陷；没有新改动、新证据或阻塞解除时续接已有记录，不原地空跑新轮次。停滞时按报告请求裁定，不无限微调。

未达标而决定接受整体界面时，由 `review-ui` 追加用户豁免记录；只接受局部偏差或改变目标时，更新目标包并在下一轮重建基线。仅决定暂停不算豁免通过。

结束打磨后，本轮循环的修复动到逻辑时，先 `review-code <计划路径>` 复审这些提交或未提交改动；有问题仍走 apply → review 的代码回路。代码修复若改变 UI 行为或外观，复核受影响的 UI 范围。只改样式、文案或布局时不重跑代码评审；整份计划已完成且来源是 PRD 时，可按需进入差异核查。

### 7.7 差异核查

`review-prd-dev-gaps` 用于开发完成后的覆盖核查。输入是已完成计划及其 PRD、记录与证据；只给计划时沿顶部需求来源定位 PRD 和期次。它回答本期要求实际交付了什么，而不是重新审 PRD 质量、计划设计或单次 diff。

本期计划的 Milestone 都有完成记录，或人明确要求对照已完成部分时：

```text
/review-prd-dev-gaps docs/plan/<代号>.md docs/PRD-<代号>.md
```

它从 PRD 往下追，不从「计划里已有的条目」往上猜。差异分三类（[skills/review-prd-dev-gaps/SKILL.md](../skills/review-prd-dev-gaps/SKILL.md)）：

| 类 | 含义 | 默认动作 |
| --- | --- | --- |
| A 明确遗漏 | 本期要求明确，证据说明没做到，补齐不需要新的产品取舍 | 进入 follow-up，不再问要不要修 |
| B 合理变更 | 有约束、替代和证据，目标或已批准的承诺还在 | 保留，并单列还要同步的文档或验收 |
| C 需人决定 | 范围、体验、权限、数据、外部契约或验收口径变了，现有决定不够 | 问人。没回答就保持待决 |

「实现更方便」或「工期不够」不能单独把一项定成 B。

有 C 时先出问题卡再问。默认选项、超时、空回答都不是批准。未决项不能写进计划当已选方案。

agent 建立完整覆盖账本，交叉核对 PRD、计划、各 Milestone 记录与真实行为。原计划尚未完成时明确前提不成立，继续核对可确认部分；证据不足先补查，不能一概归为遗漏。C 涉及新的 spec 取舍才交给人；已明确要求的 A 和有充分依据的 B 由 agent 判断并形成后续动作。

先核对已有 gaps plan 是否承接 follow-up，已有承接则沿用并链接真实进度；只有尚未承接、范围已确定的增量，且用户未限定「仅报告」时，才由本 skill 实际调用 `dev-plan` 生成独立 `<原计划名>-gaps` 计划。它不修改原 PRD、原计划或历史完成记录，也不开始执行 gaps plan。全部无 follow-up 时明确「无需 gaps plan」，不建空计划。

gaps plan 与普通计划走同一流程：可选的技术路线讨论（7.1）或逐项确认（7.2）→ 计划评审/处置/解阻（7.3）→ goal 实施（7.4）→ 代码验收（7.5）→ 适用的 UI 回路（7.6）→ 再次差异核查。复审沿用上轮 G-ID、D-ID 和仍有效的决定，核对补齐结果与直接受影响的回归；其余范围标本轮未复核，避免反复创建相同计划或把局部通过写成整份 PRD 交付。

报告默认在原计划旁边：`<原计划名>.prd-dev-gaps.md`（[skills/review-prd-dev-gaps/references/report-contract.md](../skills/review-prd-dev-gaps/references/report-contract.md)）。

退出时交付覆盖账本、A/B/C、待核实与待决项，以及实际生成或沿用的 gaps plan 链接。无后续工作时说明无需计划；有未决或缺证时不能宣称 PRD 已完整交付。此 skill 不改原 PRD、原计划、历史记录或代码，也不开始实施回补计划；下一次由人手动启动相应环节。

### 7.8 agent 汇总交付，人做最终 UAT

汇总时分开列出本期已兑现的验收项、已明确接受或延期的差异、待补工作及下一期入口。有本期仍须补齐的 A、已决定实施的 C 或其他必要 follow-up 时，沿承接计划补齐并复核；仅仅没有未决 C，不等于本期已交付。按已确认 PRD 继续后续期次不需要新增一轮人工评审；需要改变 spec 时再请人确认。

全部约定交付范围完成后，agent 提供可操作的产品入口、验收路径、证据与剩余限制，由人做最终 UAT，判断业务目标和使用效果是否满足。UAT 不通过时保留具体差距，按其性质返回需求确认、计划、实现或修复环节，不把人的接受写成问题已修复。

agent 的开发验收和独立评审是最终 UAT 的输入，不代替最终 UAT。有未决或缺证据时，不说整份 PRD 已经交付。SPMS 的「已上线」是另一个系统的状态字段，不能据此定义本期 SDLC 是否完成。

需要向使用者演示新增 Web 功能时，用 [feature-demo](../skills/feature-demo/SKILL.md) 对照计划或 Git 范围，在运行中的产品上回放固定脚本，生成操作视频、用法和限制。走不通的功能列出原因，不用演示代替 UAT。要发布软件则另行确认目标版本、环境和授权，按[合并与发布](../skills/agi-mode/playbooks/shipping.md)核对候选产物与上线后的关键路径。XGENT Portal App 使用 [xgent-app-release](../skills/xgent-app-release/SKILL.md)：提交发布提案、审批、部署和经网关实际可用是不同结果。

### 7.9 复盘，可选

```text
$agi-mode 复盘
```

回顾当前会话及已授权经验记录，提炼有证据的教训与改进建议。也可以指定本期计划、评审报告和修复记录作为材料。已有修改授权直接落实；只要求复盘不自动修改全局规则、发布 skill 或创建外部工单。复盘不替代尚未完成的开发或验收。

`agi-mode` 是通用的问题推进与持续改进入口。用于复盘时，输入是会话或指定材料，agent 从真实失败和纠正提炼机制假设，区分证据、建议与已获授权的修改；需要证明改进有效时再进入相应评测与迭代流程，不能把改了规则当作效果已证实。

在交付中也可用 `$agi-mode sdlc <问题>` 查流程，或用 `$agi-mode what-next <范围>` 核实当前状态和下一步。`what-next` 默认只读，`init-sdlc` 初始化状态台账，`what-next 更新` 保存变化。agent 依据原产物与证据登记状态，不从文件名推测已完成；普通查询不自动进入开发或长期执行。它帮助选择和推进工作，不替代各专项 skill 的产物合同，也不替代 goal 机制。

## 8. 按需使用的测试工具

日常交付用计划 §9 的场景 E2E 和验收路径即可。只在下列情况使用本节工具：

| 情况 | 工具 |
| --- | --- |
| 权限、并发、边界组合多，需要系统设计用例；或要向 SPMS 提交用例 | `test-plan` |
| 同一旅程要在多个版本反复回归，值得固化成可复跑脚本 | `create-e2e-verification-skill` |
| 需要在 SPMS 按版本和环境留存独立评估结果 | SPMS 评估任务 |

### `test-plan`：把验收标准展开成可执行测试设计

需要时，本期某项 AC 和 UAT 预期明确后即可启动，不必等开发计划定稿。先问“哪个角色，从哪个入口，要做成什么事，做完后能看到什么”，再把这段旅程映射回验收项。例如，会员在账单页完成升级、重新打开账单页仍看到 Pro，是一段能同时验证升级和持久化的旅程（前提是两者均为本期验收项）；只检查升级接口返回成功，不能替代这段旅程。

```text
使用 test-plan，按这份 PRD 的 P1 验收项设计 E2E 场景，标明可复用的项目测试和覆盖缺口。只写设计，不连接 SPMS。
```

1. **先对准验收项。** 读 PRD；接入 SPMS 时用 `requirement_get` 读完整需求。`test-plan` 的 `AC1…ACn` 只是本次读取 `acceptanceCriteria` 的行序号。按原文和期次对回 PRD 或 `description` 中的稳定 AC ID；例如导出字段的第二行完全可能是 `FR-18/AC-3`。对不上就标待核，不按行号猜。
2. **设计与查重。** 只写文档时按现有材料给出「需求/稳定 AC ID → UAT 场景 → 用例」映射，不编 `TC-N`。把连续用户任务设计为 e2e 场景，局部判据可用传统用例。对接 SPMS 时先把 `testcase_list(requirementKey)` 翻到 `hasMore=false`；按语义、类型、状态和引用判断是否复用，不改既有用例。
3. **报告覆盖与缺口。** 按 skill 合同，正常、边界、权限、并发四类各至少一条；每需求超过 12 条软上限时请用户选范围，不静默截断。无法成例的标准或类别注明缺什么可观察判据，交回需求方，不代定产品行为。
4. **按授权写草稿。** `testcase_create` 带 `requirementKey`、`status='draft'`；e2e 场景另带 `e2e: true` 和 `acRefs`。每条平台场景只挂一条需求，`acRefs` 只引用该需求当前的验收条目原文（可多条），匹配时忽略首尾空白和行首期次前缀；跨需求旅程在设计表中串联，不拿别的需求的原文、行号或稳定 AC ID 填这里。同名返回先核对实际类型与引用。映射里区分已有、新建草稿、仅设计和缺口；未查询平台不声称已查重。

`test-plan` 到测试设计与草稿交付为止，不在本次起草调用里执行测试。开发用例默认由后续实施 agent 或项目验证 skill 执行；真实页面、接口、账号和环境可用时直接操作。角色模拟要遵守该角色的知识、资料与权限限制，不能把结果外推为真人满意度或成功率。最终业务 UAT 由人完成。

### 采用 SPMS 评估时：从场景草稿到逐项回报

| 环节 | 谁做什么 | 下一位接手者读什么 |
| --- | --- | --- |
| 确认场景 | 有权限的人核对用户任务与预期，至少关联一条当前验收原文后确认。草稿、废弃场景、传统用例不进入任务 | 场景 `TC-N`、所属需求及覆盖的 AC。已确认场景的内容被修改后回到草稿；若只是需求验收原文被改写，注意「需复核」标记，不沿用旧引用证明新 AC |
| 发布任务 | 有权限的成员或另获发布授权的 agent 选择测试集，核对纳入的已确认场景，指定**版本标签＋启用的环境**，可附提交 SHA，从 SPMS 发布评估任务 | 任务 ID 和发布时的场景快照。之后修改场景不会改写本任务；SPMS 不负责启动 agent、部署或运行测试 |
| 领取与实测 | 获执行授权的外部 agent 主动领取，读取快照、版本、环境和已有回报；在指定环境从真实入口完成用户任务，优先复用项目已有测试 | 每个场景实际观察到什么、与预期是否一致，以及对应的截图、录屏或日志。不能用另一版本、另一环境或上次运行的绿灯补证 |
| 回报与复测 | 由**领取该任务的令牌**逐场景回报：`passed` 至少附一份证据；`failed` 写实际与预期之差；`blocked` 写缺少的前置；`not_run` 表示未执行。整个任务无法开展时可带原因退回 | 完成任务时未回报项记为未执行，不算通过。失败可关联 Issue；修复后在修复版本重新发布评估，保留原失败与新结果。人工风险处置不改原始实测结论 |

只需开发自测时，不必为运行测试先建平台任务。反过来，跑过本地脚本也不会自动生成 SPMS 回报；应从对应任务打开场景证据，而不是修改 TC 的结果字段。

### 选择执行入口：优先复用，Web 或移动端可用 e2e

先在设计表中标出每段旅程对应的实际入口。已有脚本就交接文件、用例名和项目复跑命令；已有 `e2e-*` 就交接 skill 路径、场景 ID 和选择命令。只覆盖部分步骤就注明缺口，没有现成资产就不要编命令。两条执行路径都可以用同一套脚本，不要求迁移到 [e2e-inc/e2e](https://github.com/e2e-inc/e2e)，也不要求先生成 skill。选用 e2e 时：

1. **断言业务结果。** 在上面的升级旅程中，可用定位器或 `agent.act` 发起升级，用 `expect(locator)` 在重新打开的账单页核对当前方案是 Pro，而不是只断言按钮可点击。
2. **在对应实现就绪时运行。** 首次接入时，在目标项目用 `npx e2e init` 配置 Web 或移动端；已有配置直接复用。准备好测试账号、数据和环境后，按项目实际路径运行，例如 `npx e2e run tests/checkout.e2e.ts`。这是按文件运行；若文件还有其他用例，须按实际范围记录，不能声称只运行了选定旅程。
3. **把结果交回开发线。** 在对应 Milestone 记录中写明 AC ID、被测版本、环境和复跑命令，保存本次运行的报告（默认 `.e2e/report.json`）并链接到记录。逐项看实际结果：跳过不算通过，启动失败不沿用上次报告。断言失败时按实际与预期的差异定位，修复后复跑受影响旅程。结果供独立评审和最终 UAT 参考，不自动回填 SPMS。

### `create-e2e-verification-skill`：把真实用户旅程固化为可复跑能力

需要可复用的项目验证能力时，使用 [create-e2e-verification-skill](../skills/create-e2e-verification-skill/SKILL.md) 为用户选定的旅程创建、维护 `e2e-<area>`（未指定时由它提名候选），由它驱动真实入口、保存场景与运行证据。已有验证能力直接复用。agi-mode 将验收项映射到场景和入口，只执行所选范围及必要依赖，再核对完整覆盖；生成器的单场景冒烟不代表整期通过，也不自动回填 SPMS。

先读已有 `e2e-*` 的场景与 `COVERAGE`，核对从 `SYNC_COMMIT` 到当前工作树（含未提交）的改动。仍有效就复用，没运行则记 `not-run`；设计阶段发现过期只列缺口，另获维护授权后再原位更新。新建时使用真实启动方式、可观察判据和可单独选择的场景；位置依次采用用户指定路径、项目约定、`.agents/skills/e2e-<area>/`。

旅程涉及等待、取消、恢复或顺序依赖时，Phoenix Diagram 的 `statechart` 可检查模型规则并给出反例路径。反例要到真实入口复现，模型成立也不能证明产品通过。工具不可用时仍可人工推演、继续生成验证 skill，并注明未做模型穷举。

交付前，agent 按生成结果实际跑通，并在隔离副本临时破坏目标行为，证明同一入口能发现故障；当前已有缺陷时用隔离修复对照验证。产物包括 skill、运行证据、故障检测结果、清理结果及未覆盖范围。没跑过只算草稿，无法安全注入故障时明确未证明检测能力。它不替代一次性验收，也不因生成验证能力而获得修改产品代码的授权。

### 项目 `e2e-*`：由 agent 执行本次选定场景

生成后的项目 skill 接收场景范围、目标版本/环境、隔离条件与证据位置，只运行所选场景及必要依赖。agent 从真实用户入口操作，观察用户实际得到的结果，输出 `passed / failed / blocked / not-run`、实际观察和证据，清理本轮资源。环境受阻、跳过和未执行不算通过；一个入口或一个场景通过不代表整期覆盖。

**交回开发线。** 对应 Milestone 记录按“本期需求／稳定 AC ID → 场景 → 版本标签＋环境 → 结论、证据与剩余缺口”交接。本地验证给出实际复跑命令和下一位可取回的本轮报告；SPMS 评估给出任务 ID、场景 `TC-N` 和该次回报的证据，不另抄一套可改写的结果。开发环境通过而测试环境未跑，就分别记录「开发通过／测试未测」。独立评审、差异核查和最终 UAT 都读这条记录，不把任务完成当作需求验收。

[SPMS AI Native SDLC PRD](PRD-SPMS-AI-NATIVE-SDLC.md) 进一步设计了把这些引用汇入可按版本取回的分期交付包。交付包是拟新增能力；当前可以直接在里程碑记录中链接已有评估任务与证据，不必等它实现。

## 9. 产物怎么交接

原产物继续按用户习惯和项目约定保存。`$agi-mode what-next` 没有台账也能只读查询。启用台账时遵循仓内协议；[v4 协议](../skills/agi-mode/assets/sdlc/protocol.md)默认在 `.xgent-ai/sdlc/` 更新受影响对象页的对应维度与范围，直接链接原产物。里程碑推进、最终提交或整份计划完成不另建事件。就绪、实施、各轮评审与处置分别记录，不推导验收、集成或发布。

| 环节 | 产物 | 下一环节读取什么 |
| --- | --- | --- |
| `prd` | `docs/PRD-<代号>.md`；获授权落库后给真实 `FR-N` / `NFR-N`，仅新建固定为 `draft` | 来源、需求 key 或工作号、稳定 AC ID 与原文、期次及排除项 |
| `crd` / `crd-respond` | 同一份 CRD 的请求、Q&A 和文末 RESP；必要时关联接收方计划 | 请求/子范围、双方立场、未决契约、实现回告及验证证据 |
| `review-prd` | `<PRD名>.review.md` | findings、待核实、建议结论 |
| `apply-doc-review` | 修订后的 PRD 或计划，加报告里的处置节 | 修订后的产品或技术结论，不是处置经过 |
| `spec-human-decision` | 修订文档、`<文档名>.decisions.md`；完成后保存 `<文档名>.decisions.html`，经用户同意可提交 SPMS 报告 | 最终取舍、仍待决项及关联同步需求 |
| `summarize` | 项目报告 `RPT-N`，本地 HTML 在 `docs/` | 不作为下游合同 |
| `elintp` | 本机审阅页；作者确认后生成单文件离线终稿 | 原文出处与版本、解释、限制；不作为开发合同 |
| `feature-demo` | 默认在目标项目的 `docs/demos/<批次>/` 生成阅读页（index.html）、报告数据（report.json）、视频与可选图；重录方法留在同批的 maintenance.md | 怎样操作新增功能及其限制；不是独立验收证据 |
| `ui-prototype`（可选） | 默认 `docs/design/<代号>-P<n>/prototype.md` 及分版预览和关键帧，未分期省略期次 | 版本、用户接受范围、约束、模拟边界与未决项 |
| `dev-plan` | `goal/<代号>.md` 或 `docs/plan/<代号>.md` | 实施须知、实施者定位、实施进度、Milestone |
| `discuss-dev-plan`（可选） | 修订后的计划及 `<计划名>.decisions.md` 中的技术决策讨论 | 选定路线、理由和仍未决事项，供计划评审使用 |
| `review-dev-plan` | `<计划名>.review.md` | 建议状态和阻塞范围 |
| `resolve-blocked` | `<计划名>.decisions.md`，加修订后的计划 | 修订后的计划结论；剩余阻塞的解除条件 |
| goal（coding agent 机制） | 代码，以及 `<计划名>.records/M<n>.md` | 完成记录和验证基线 |
| `review-code` | `<计划名>.code-review.md` | 问题 ID、所审基线 |
| `apply-code-review` | 修复和记录里的处置表 | 当前行为是否仍满足计划 |
| `review-ui` | `<前缀>.ui-target.md`、`<前缀>.ui-review[.r<n>].md`、采集证据 | 目标、判定、差距和有效证据 |
| `apply-ui-review` | UI 修复与补证、计划记录中的 UI 验收修复节 | 已修改待评审项、剩余阻塞与影响范围 |
| `agi-mode` | 按模式产出的调查/复盘结论，或显式初始化、更新的状态台账 | 原产物、证据和下一步；查询默认只读 |
| `review-prd-dev-gaps` | `<计划名>.prd-dev-gaps.md`；有未承接的确定 follow-up 时另有 gaps plan | G-ID、D-ID、确认过的增量范围 |
| `test-plan` | 稳定 AC ID/UAT 到用户任务和传统用例的设计映射；平台资产才有真实 `TC-N` | 步骤、数据、预期、选定的执行入口与缺口，不代表已实测 |
| SPMS 评估（按需） | 指定版本和环境的任务 ID、已确认场景的发布快照、逐场景回报和证据 | 从里程碑的 AC 找到对应任务与 `TC-N`，查看原结论、后续复测及仍未执行的范围 |
| e2e（外部工具） | 可复跑的测试文件、本次运行报告 | 按 AC 核对选定旅程的实测结果和缺口 |
| `create-e2e-verification-skill` | 项目 `e2e-<area>` skill、运行与故障检测证据 | 选定场景、真实入口、覆盖路径与最后确认提交 |
| 项目 `e2e-*` / 实施 agent | 实际测试结果、环境/版本与证据 | `passed / failed / blocked / not-run`，以及未覆盖范围 |
| 人最终 UAT | 对业务结果的验收结论及具体差距 | 接受结果，或回到相应环节继续处理 |

同名报告默认不覆盖。PRD/计划评审按各自报告合同另存带日期的文件；附计划的代码评审与 UI 评审按轮次 `.r<n>.md` 另存，保留历史。指定路径冲突也保留旧文件。不要把报告写进计划正文，也不要写进 `plans.content`。

## 10. SPMS 可选集成：字段、状态与衔接限制

本节区分仓内 skill 负责的动作和平台提供的能力。实际写面、项目和权限以目标环境的工具合同为准；只写文档不需要接入 SPMS。计划就绪、实施进度、独立评审和最终 UAT 各有对应证据；SPMS 卡片的 `draft`、`approved` 或「已上线」不能替代这些判断。

| 集成点 | 当前约束与衔接 |
| --- | --- |
| 需求写入 | `prd` 新建时使用 `status=draft`；其 SPMS 合同仍规定 `reviewing / approved` 由人流转，禁止 agent 写 `shipped / rejected`，平台错误为 `FINAL_STATE_FORBIDDEN`。这是需求实体写面的限制，不代表 agent 只做草稿或不能完成开发验收。 |
| 版本与附件 | 当前 `prd` 合同列为 Web 补录；跨期版本挂终验期。它们属于项目管理字段，不新增一轮 SDLC spec 确认。 |
| 计划实体 | `prd` 的交接指向 `plan_create` → `PLAN-N` 和 `plan_update({content})`；`dev-plan` 本身只交付本地 Markdown。本开发线没有统一承接实体写入，不能宣称本地计划已自动同步。 |
| 用例草稿 | `test-plan` 按授权创建关联需求的 `draft`。传统用例不进入评估任务，也不在 SPMS 记录执行结果。 |
| SPMS E2E 场景 | 与项目 `e2e-*` 不是同一产物。用 `e2e: true`、`requirementKey` 和 `acRefs`（验收标准原文，不是 AC ID）起草端到端用户任务。agent 只能写草稿；由人在 SPMS 确认后才可进入评估任务。运行本地验证 skill 不会创建或确认这些场景。 |
| 评估结果 | 由获授权的任务领取者逐场景回报：通过附证据，失败或受阻附说明，未执行不算通过。保留版本、环境与观察；本地 `not-run` 只表示本轮未运行，不是任务回报。起草不授权发布、领取或回报任务。 |
| 报告提交 | `summarize` 及经同意的决策终稿用 `report_submit`，先按项目查重。`feature-demo` 只在明确要求时通过自带发布脚本提交模板字段及其引用的视频、图；同项目同 `batchId` 再发布是原位替换，不是另建一份。 |
| 跨期需求终态 | SPMS 的「已上线」表示需求级验收。首期 Issue 全部完成可能使按钮亮起，仍要按终验期处理；单期计划通过不能提前结束跨期需求。 |

字段和写面依据：[prd](../skills/prd/SKILL.md)、[SPMS 映射](../skills/prd/references/spms-mapping.md)、[test-plan](../skills/test-plan/SKILL.md)。本说明不修改这些 skill 的 SPMS 合同，也不把其限制扩展成 SDLC 的人工工作清单。

## 11. 按需使用的专项 skill

这些能力在对应问题出现时启动，不增加固定的人工审批环节，也不要求每个 Milestone 都跑一遍。

### `story-points`：用固定因子估点，按要求写回

在要估算需求/工单或核对 Sprint 容量时启动。输入包含实体 key、验收标准、技术影响说明及代码基线；影响说明来自本次读取的计划或明确给出的材料，不能从需求正文猜技术方案。非代码交付物按其专用因子处理，不强求开发计划。

agent 沿领域、技术栈、复杂程度和验收复杂度四轴判定，输出 `points / matchedFactors / unknown / evidence`。同一输入应得到逐字段一致的结果；缺技术影响说明时不估点，未知因子如实标出，不用历史点数改变本条判定。

默认只估算；明确要求写回时才更新 `plannedPoints` 并回读核对容量。已有点数默认跳过，写回带读取的 `expectedPoints` 防止覆盖并发修改。超容量时报告差额，不擅自移项或改点数。这是可选的 SPMS 排期辅助，不是需求或计划进入下一阶段的必经门（[skills/story-points/SKILL.md](../skills/story-points/SKILL.md)）。

### `architect`：为复杂实现形成可编码的结构草图

复杂设计需要先明确类型、签名和模块边界时使用；已有可执行计划不因含架构内容就重新规划。输入是具体设计问题、相关系统与约束。agent 追踪既有行为与设计依据，比较结构上不同的候选，再形成调用示例、类型/接口草图、模块图和选择理由。

调用包含实施范围时，agent 按选定草图完成实现；只有显式要求 checkpoint 才停下展示草图求确认。草图持续容纳不了真实约束时重新调查和设计，不叠加变通。它解决当前复杂实现问题，不替代 PRD、整期开发计划或代码验收（[skills/architect/SKILL.md](../skills/architect/SKILL.md)）。

### `debugging`：先证明故障原因，再修复

遇到 bug、测试失败、构建或集成异常时使用。输入是症状、复现路径、错误与相关环境。agent 先读完整错误、复现并检查近期变化，沿组件边界收集证据，再与可工作的路径比较，提出能被最小实验区分的根因假设。

假设得到证据支持后才实施修复并验证。产物是根因、复现与修后证据、必要代码改动，以及未解决的环境或外部限制；不能靠不断试补丁代替调查。它可以服务于 goal 或 apply 的当前任务，不改变原计划退出条件（[skills/debugging/SKILL.md](../skills/debugging/SKILL.md)）。

### `tdd`：在成本合适时把 bug 变成回归检查

用户要求 TDD/回归测试，或 bug 有清晰、便宜的测试路径时使用。agent 先写最小检查，确认它因目标问题失败，再修改实现并确认同一检查通过。产物是针对实际缺陷的回归检查、最小修复及红绿证据。

需要大量新 harness、脆弱 mock、昂贵基础设施或仍不清楚复现步骤时，不为形式强加测试；改用最接近真实问题的可执行验证，并说明限制。测试断言期望行为，不能为了通过改成错误实现的现状。它是局部验证方法，不是每个函数必须配测试的覆盖率要求（[skills/tdd/SKILL.md](../skills/tdd/SKILL.md)）。

### 按交付对象选择工具

| 遇到的问题 | 入口与边界 |
| --- | --- |
| 界面开发与浏览器取证 | [ui-loop](../skills/ui-loop/SKILL.md) 是实现者的设计自检；[agent-browser](../skills/agent-browser/SKILL.md) 用于实际浏览器操作与诊断。两者都不替代 `review-ui` 的独立验收。 |
| 实现 AI 判断分支 | [use-decision-model](../skills/use-decision-model/SKILL.md) 适合把语义判断变成程序能消费的类型化结果；确定性规则仍用代码。它不是让人确认 spec 的表单。 |
| 发布 MCP 或接入 Portal | [mcp-release-qa](../skills/mcp-release-qa/SKILL.md) 用真实协议会话核对候选版本；[portal-external-app](../skills/portal-external-app/SKILL.md) 处理 Portal App 开发接入，[use-logging-service](../skills/use-logging-service/SKILL.md) 处理租户日志接入与双租户验证。只有请求发布 App 时才走 `xgent-app-release`。 |
| 交付后需要知识产权材料 | [patent-disclosure-cn](../skills/patent-disclosure-cn/SKILL.md) 把指定研发材料写成专利交底书；[software-copyright-docs](../skills/software-copyright-docs/SKILL.md) 从真实项目整理软著申请材料。两者都不是产品发布或 UAT 的前置。 |

## 依据文件

| 文件 | 本文用它核对的内容 |
| --- | --- |
| [README.md](../README.md) | 安装命令与本文入口 |
| [package.json](../package.json) | npm 包版本 |
| [SDLC 指引](../skills/agi-mode/playbooks/sdlc.md)、[what-next](../skills/agi-mode/playbooks/what-next.md) | 推荐路线、条件分支与当前状态的证据来源 |
| [skills/prd/SKILL.md](../skills/prd/SKILL.md) | 产品推演、内容边界、终验、多对多交接与 SPMS 写面 |
| [skills/review-prd/SKILL.md](../skills/review-prd/SKILL.md) | 评审通过不等于可上线 |
| [skills/review-prd/references/report-contract.md](../skills/review-prd/references/report-contract.md) | PRD 评审报告路径 |
| [skills/apply-doc-review/SKILL.md](../skills/apply-doc-review/SKILL.md) | 按报告来源改 PRD 或计划 |
| [skills/summarize/SKILL.md](../skills/summarize/SKILL.md) | 项目报告链路、查重、kind |
| [skills/elintp/SKILL.md](../skills/elintp/SKILL.md) | 文档解读、离线 HTML、转述与过程材料要求 |
| [skills/dev-plan/SKILL.md](../skills/dev-plan/SKILL.md) | 实施时不加载写作 skill |
| [skills/dev-plan/references/plan-skeleton.md](../skills/dev-plan/references/plan-skeleton.md) | 实施合同在计划顶部 |
| [skills/review-dev-plan/references/report-contract.md](../skills/review-dev-plan/references/report-contract.md) | Ready / Proposed / Blocked |
| [skills/resolve-blocked/SKILL.md](../skills/resolve-blocked/SKILL.md) | 解除计划阻塞的边界、决策记录与回改计划 |
| [skills/review-code/SKILL.md](../skills/review-code/SKILL.md)、[skills/review-code/references/report-contract.md](../skills/review-code/references/report-contract.md) | 计划提交范围、复审、验收判定及轮次命名 |
| [skills/apply-code-review/references/record-contract.md](../skills/apply-code-review/references/record-contract.md) | 修复处置写入 Milestone 记录 |
| [skills/review-prd-dev-gaps/SKILL.md](../skills/review-prd-dev-gaps/SKILL.md) | A/B/C 与 gaps plan |
| [skills/test-plan/SKILL.md](../skills/test-plan/SKILL.md) | 测试设计、用例草稿、agent 执行与 SPMS 写回边界 |
| [e2e CLI 参考](https://github.com/e2e-inc/e2e/blob/ff59213b09fb14ce741b9d0642155431271a31c7/docs/reference/cli.mdx) | 按文件运行、报告输出及退出码含义 |
| [skills/create-e2e-verification-skill/SKILL.md](../skills/create-e2e-verification-skill/SKILL.md) | 项目验证 skill 的生成、维护、实跑与故障检测 |
| [skills/story-points/SKILL.md](../skills/story-points/SKILL.md) | 估点输入、因子、只估算/写回与容量边界 |
| [skills/architect/SKILL.md](../skills/architect/SKILL.md)、[skills/debugging/SKILL.md](../skills/debugging/SKILL.md)、[skills/tdd/SKILL.md](../skills/tdd/SKILL.md) | 复杂设计、根因调查与有用的回归验证 |
| [skills/spec-human-decision/SKILL.md](../skills/spec-human-decision/SKILL.md) | 两次可选确认、决定记录、文档修订与边界 |
| [skills/review-ui/SKILL.md](../skills/review-ui/SKILL.md)、[skills/review-ui/references/report-contract.md](../skills/review-ui/references/report-contract.md) | UI 判定、豁免、补证与代码复审出口 |
| [skills/apply-ui-review/SKILL.md](../skills/apply-ui-review/SKILL.md) | 修复/补证、自检、记录与独立复审 |
| [skills/agi-mode/SKILL.md](../skills/agi-mode/SKILL.md)、[skills/agi-mode/playbooks/reflection.md](../skills/agi-mode/playbooks/reflection.md) | 可选复盘入口及授权范围 |

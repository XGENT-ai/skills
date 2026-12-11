# 评审修复记录 · 人工决策表单与全局共识（未提交变更）

- 评审：R1 [uncommitted.code-review.md](uncommitted.code-review.md)，`sha256:b8734b7287b9eb947f8947a617e0e0155e22a87a5691d65388e22cd362f0e8ff`；R2 复审 [uncommitted.code-review.2026-12-11.md](uncommitted.code-review.2026-12-11.md)，`sha256:1891e5e3f01300091f775f0a3d30a55c5d26b1cd41d73b343e8471cb8ecba523`。无开发计划，故本记录不对应里程碑。
- 更新：2026-12-11 16:01 +08:00
- 所审版本：R1 所审为 `dirty@14b7b7a7` 工作树 `sha256:d7231ac2a1154465f480f8e4ce820a6d1850782291584d7b626e0cc6f4afe280`；修复开始前按报告的指纹算法重算一致。
- 修后版本：R1 修复后为 `dirty@14b7b7a7` 工作树 `sha256:68a67fb6de849d2eee4a277e036780b46a3f95e3cf1948ad83e209f3429d19f0`，即 R2 所审版本；R2 修复后为 `sha256:e3ee02d5a57bcc09e71814643716c680bd62a0923a2725aa917a1f28829c160e`（同算法、同 23 个路径，不含 `docs/reviews/` 与 `.xgent-ai/`）。
- 提交：未提交。没有计划提交约定，用户也未授权提交；修复留在工作树，复审按未提交变更纳入。
- 环境：macOS，Node `v25.2.1`；Playwright `1.63.0` 驱动 headless Chromium；表单数据为合成数据，放在临时目录。

## 评审修复

来源：R1。

| 问题 | 核实结论与证据 | 处置与修改落点 | 验证 |
| --- | --- | --- | --- |
| F-01 | 成立。修前 V-2：旧标签页（第 1 轮）在同一地址重启为第 2 轮后提交，写出 `round: 2`、`FR-01: confirm` 的结果并停止服务；同一轮只改 `consensus` 后刷新，旧决定和共识草稿仍然载入 | 已修复并验证。服务端用整份 form.json 生成版本标识，写入页面 `data-version`（`scripts/decision-form.mjs`、三个模板）；版本不符的提交返回 409，不写文件、不停服务。页面用该版本作为草稿键，并在提交时带回；收到 409 时提示刷新（`assets/form-core.js` 的 `staleForm`）。SKILL.md 和 form-data.md 已同步草稿与提交合同 | V-1、V-2 |
| F-02 | 成立。修前 V-3：已生效 `GC-1` 与同号候选共识同时出现时，退出码 2，报 `consensus[0].id 重复：GC-1` | 已修复并验证。候选共识（`kind: consensus`）可以沿用已生效共识的编号，表示修订该条；普通条目撞号、共识区内重复仍被拒绝。form-data.md 已同步 | V-1、V-2 |
| F-03 | 成立。dev-plan 要求逐条继承来源 CRD 的全部共识，但对方未接受的单方共识仍只是提议（crd `@current_view`）；接收方关键确认未完成时，应生成 `Blocked` 计划（crd-respond） | 已修复并验证（合同一致性）。改为只继承对本方已生效的条目：本方文档、RESP「本方全局共识」、对方 CRD 中本方已接受的条款；未接受的条目按待决契约与阻塞记录。改动位置：`dev-plan/SKILL.md`、`plan-skeleton.md`（说明与自检清单）、`sdlc.md`、`README.md`。归因偏差：同一根因还在 `prd/SKILL.md`、`review-prd`、`review-dev-plan` 中（「适用共识」未区分接受状态），属于本次 diff 新增，一并修正 | V-4 |
| F-04 | 成立。修前 V-3：只含共识、`items: []` 的表单退出码 2，报 `items 须是非空数组` | 已修复并验证。按用户 2026-12-11 的决定，支持「只新增或修订共识」：`items` 可为空数组，页面只开共识区；SKILL.md 第 1 步第 5 条加例外，form-data.md 同步；进度条在 0 项时不再产生 NaN | V-1、V-2 |
| F-05 | 成立。修前 V-2：`reason: modify` 且带 `cause` 时，页面只显示「你上一轮要求修改，这是修订稿」，不显示 `GC-1 adds a customer partition.` | 已修复并验证。modify 的固定说明后接着显示 `cause`；用户原话照常显示（`revisionBlock`） | V-2 |
| F-06 | 成立。修前 V-2：核对区打开时，在共识框输入后点一次「确认提交」，没有生成 result.json | 已修复并验证。共识框改为输入时刷新核对区，不再在失焦时重绘，按钮不会在点击中途被替换 | V-2 |
| F-07 | 成立。修前 V-3：`template: "constructor"` 时退出码 1，报 `allowed.includes is not a function` | 已修复并验证。只用 `Object.hasOwn(KINDS, …)` 查一次条目类型，模板无效时跳过模板专属校验 | V-1 |
| F-08 | 成立。修前 V-3：`crd-reply` 的 `alternatives: [{ tradeoff }, null]` 时退出码 1，报 `Cannot read properties of null (reading 'name')` | 已修复并验证。只对通过字段校验的名称去重；缺字段和空项返回退出码 2，并定位到项。dev-plan 决策沿用同一函数，一并修正 | V-1 |
| F-09 | 成立。form-data.md 写明改选列出的备选可不附说明，但 `sdlc.md`、`what-next.md` 的入口说明仍写成无条件「修改须附说明」 | 已修复并验证（合同一致性）。两处都补上「改选列出的备选方案可免」，「修订稿下一轮再确认」保持不变 | V-4 |

## 验收

| 检查 / 覆盖 | 命令或步骤 | 结果 |
| --- | --- | --- |
| V-1 / F-01、F-02、F-04、F-07、F-08 服务与校验回归 | `node --test test/spec-human-decision/decision-form.test.js`，修后工作树 | 10/10 通过。新增或扩展的用例：同内容重启后，旧页仍能提交；换内容后，旧页提交得 409、不写文件，新版本可以提交；只含共识的表单能记录新共识；同号候选共识可以启动；`constructor` 模板与空备选返回退出码 2 及字段错误。原有用例改为随提交带回版本 |
| V-2 / F-01、F-02、F-04、F-05、F-06 真实页面 | Playwright 脚本经 CLI 启动服务，在 Chromium 中操作页面并核对 result.json（脚本在会话临时目录，不入库） | 修前复现 F-01、F-05、F-06（见上表）。修后：旧页提示「本地服务已换成新版本的表单……」，未写文件，服务仍在；新标签页和改了共识后刷新都不带入旧草稿；同内容重启仍保留草稿并能提交；修订稿显示 `cause`；一次点击即提交当时的共识；三种模板的仅共识表单都显示 `0 / 0` 并提交出 `items: []` 加共识；同号 `GC-1` 修订可以只读展示、确认和提交；后两组场景监听了页面错误，没有捕获到 |
| V-3 / 修前 CLI 复现 | 用同一份合成数据跑 `node skills/spec-human-decision/scripts/decision-form.mjs <form.json> <result.json> --no-open --port 0` | 修前：F-02、F-04 退出码 2；F-07、F-08 退出码 1 并抛异常；与报告一致。修后由 V-1 覆盖 |
| V-4 / F-03、F-09 文档合同 | 逐处对照 crd `@global_consensus` / `@current_view`、crd-respond 计划出口、dev-plan、plan-skeleton、prd、review-prd、review-dev-plan、sdlc、what-next、README；`git diff --check` | 各处表述一致，`diff --check` 通过。未用独立模型实际走一遍接收方计划与评审，这一行为演练未执行 |

未跑仓库全量 `npm test`：改动只涉及 spec-human-decision 的脚本、页面和测试，以及几份技能文档；没有改其他测试覆盖的共享代码或技能 frontmatter。

## 评审修复 · R2

来源：R2 复审，所审即上述 R1 修后版本。上轮 F-01、F-02、F-04～F-08 经复审判为已解决，未再改动，其证据见 R2 报告。

| 问题 | 核实结论与证据 | 处置与修改落点 | 验证 |
| --- | --- | --- | --- |
| R1 / F-03 | R1 记为已修复，R2 判部分解决，成立：`dev-plan/SKILL.md` 第 5 步「先查来源，再查覆盖」仍写「上游全局共识已全部继承」，与同文件「全局共识是前提」及骨架只继承对本方已生效条目的规则冲突。其余复述（prd、review-prd、review-dev-plan、骨架、sdlc、README）已用同一限定；`prd-skeleton.md`「下游开发计划逐条继承」指本方 PRD 的共识，不冲突 | 已修复并验证（合同一致性）。交付自检改为「对本方已生效的上游全局共识已全部继承，对方未获本方接受的共识未列为前提、仅作待决契约记录」 | V-6 |
| R1 / F-09 | R1 记为已修复，R2 判部分解决，成立：`README.md` 的入口说明和 `agi-mode/evals/scenarios.md` 的推荐场景仍用「附说明修改」概括所有修改。同一接口复述还出现在 `spec-human-decision/agents/openai.yaml` 的 `default_prompt`，R2 未列出，但本次 diff 也改了该文件；按 AGENTS.md 的接口复述同步规则一并修正 | 已修复并验证（合同一致性）。三处都补上「改选列出的备选方案可免说明」，下一轮再确认的规则不变 | V-6 |
| R2 / F-10 | 成立。`crd-reply` 默认条目只校验 `dependsOn`，而 `form-core.js` 对每个条目都读 `dependsOn` 和 `affects` 来建依赖图。修前 V-5：保留悬空 `affects: ["R-02"]` 的 CRD 答复用 CLI 启动后照常给出地址；新增断言的测试一直等待退出，直到被手动终止。基线的 requirements 默认条目和 feature 条目也有同样漏洞，同一根因 | 已修复并验证。`validateForm` 对所有条目类型都校验 `dependsOn`、`affects`，不再按类型分别校验（`scripts/decision-form.mjs`）；符合 form-data.md「`dependsOn`、`affects` 只能引用本表单里的 `id`」的既有合同，文档不需要改动 | V-5、V-7 |
| R2 / F-11 | 成立。修前 V-5：390px 视口下，长共识范围使 `scrollWidth` 为 503，范围标签右缘在 503px 处 | 已修复并验证。只对 `.gc-row .tag` 取消不换行并允许断词（`assets/form.css`），条目上的短分期/优先级标签不受影响 | V-5 |
| R2 / F-12 | 成立。`form-core.js` 文件头写「两个模板共用」，实际已有三个模板调用共享入口 | 已修复。改为「各模板共用」，模板只负责呈现的说明保留；不为注释另增测试 | 回读 |

## 验收 · R2

| 检查 / 覆盖 | 命令或步骤 | 结果 |
| --- | --- | --- |
| V-5 / F-10、F-11 真实入口与页面 | Playwright `1.63.0` 驱动 headless Chromium 的脚本（会话临时目录，不入库）。经 `node skills/spec-human-decision/scripts/decision-form.mjs <form.json> <result.json> --no-open --port 0` 启动：①悬空 `affects` 的 CRD 答复；②长范围和短范围（`Admins`）的共识，各在 390×844 视口打开，量页面与标签宽度，然后确认 R-01，点「提交决定」和「确认提交」 | 修前：①的复现见 F-10 一行；②长范围 `scrollWidth` 503。修后：①退出 2，报 `items[0].affects 引用了不存在的条目：R-02`，没有给出地址；②长范围 `scrollWidth` 390，标签位于 16–369px，截图显示范围分行完整可读；短范围标签位置与修前相同（291–348px）；两者都以退出码 0 写出 `[{"id":"R-01","decision":"confirm"}]`，没有页面错误 |
| V-6 / F-03、F-09 文档合同 | `grep` 全仓的共识继承复述和「附说明修改」复述，逐处对照；用 Ruby `YAML.safe_load` 解析 `dev-plan/SKILL.md` 的 frontmatter 和 `spec-human-decision/agents/openai.yaml`；`git diff --check --no-ext-diff --no-textconv 14b7b7a7 -- README.md skills test/spec-human-decision` | 表述一致；YAML 解析通过；`diff --check` 通过。与 V-4 相同，这些检查没有用独立模型走一遍接收方计划和评审 |
| V-7 / F-10 回归，原有服务行为 | `node --test test/spec-human-decision/decision-form.test.js`，Node `v25.2.1`，R2 修后工作树 | 10/10 通过。「invalid form data」用例新增悬空 `affects` 断言（修前该用例一直等待服务退出，见 F-10）；三种模板中带合法 `affects` 的现有表单仍能正常提供页面 |

R1 的 V-1 和 V-2 只覆盖 R1 修后的版本。本次修改了校验函数和共识范围样式，V-1 已由 V-7 在当前版本重跑；V-2 中与这两处无关的页面场景（版本隔离、草稿、复合修订原因、一次点击提交）沿用 R2 的 B1–B4 结论，没有重跑。未跑仓库全量 `npm test`：改动只涉及 spec-human-decision 的脚本、样式、注释和测试，以及几份技能文档里的复述，没有改其他测试覆盖的共享代码。

## 未完项与继续动作

无待修复项。修复未提交：没有计划提交约定，用户也没有授权提交。独立复审沿用 R2 报告的范围，以 R2 为上一轮。

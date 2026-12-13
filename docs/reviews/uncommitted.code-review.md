# 未提交变更代码评审 · 人工决策表单与全局共识

## 评审对象

| 开发计划 | 审查范围 | 上轮报告 |
| --- | --- | --- |
| 无 | `14b7b7a7b608fe49a07d7b50940d52b810551386` → 未提交工作树 `sha256:d7231ac2a1154465f480f8e4ce820a6d1850782291584d7b626e0cc6f4afe280`；22 个 tracked 文件和 1 个 untracked 文件；index 无变更 | 无 |

## 确认问题

### F-01 · [P1] 将提交和草稿绑定到具体表单版本

- 定位：target，[decision-form.mjs:209](../../skills/spec-human-decision/scripts/decision-form.mjs#L209)。
- 问题：改动前默认由系统分配端口；改动后同一 `result.json` 路径会复用端口，但页面提交仍只传条目 ID、选择和附言，服务端用自己当前加载的表单给结果加版本。在两个标签页打开第一轮、从其中一页提交「按月导出改为按季度」、再用同一路径启动第二轮后，另一页仍显示第一轮，点「确认」却会替第二轮提交并关闭服务。结果带有第二轮的版本，所以下游核对 `title` 和 `round` 仍会采信这条用户没有作出的确认。同一表单轮内改动全局共识等字段后的刷新也能继承旧草稿，因为缓存键没有覆盖这些内容。
- 证据：Chromium 中旧页显示 *Export a monthly CSV*，点击后显示 *Submitted*，而实际文件记录第二轮 `v2`、`FR-01: confirm`；同样步骤在基线默认端口上旧页提交失败，第一轮结果未被覆盖。另将同轮表单中的 `consensus` 替换后刷新，旧确认和共识草稿仍加载。对应 [请求体与提交](../../skills/spec-human-decision/assets/form-core.js#L132-L145)、[服务端版本写入](../../skills/spec-human-decision/scripts/decision-form.mjs#L240-L247)、[缓存键](../../skills/spec-human-decision/assets/form-core.js#L76-L94)、[结果处理](../../skills/spec-human-decision/SKILL.md#L64-L68)。
- 修复与验证：以完整表单内容生成稳定版本标识，用同一个标识隔离浏览器草稿并校验提交。原表单重启仍可恢复草稿及提交；同路径启动内容不同的表单后，旧标签页须收到版本不符提示，不写文件、不结束新服务，刷新也不带入旧决定。
- 置信度：高；当前与基线均通过真实浏览器对照，检查了落盘结果。

### F-02 · [P2] 允许按原编号确认一条已生效共识的修订

- 定位：target，[decision-form.mjs:97–99](../../skills/spec-human-decision/scripts/decision-form.mjs#L97-L99)。
- 问题：新增流程规定，用户要求改 `GC-1` 而原话歧义时，改稿在确认前不生效；下一轮应只读展示仍有效的旧 `GC-1`，并保留原编号让用户确认候选稿。校验却把候选条目与只读共识的同号一律判重：按合同构造表单不会启动；删掉旧规则或另给编号又违背展示与追踪约定。
- 证据：[共识来源及编号规则](../../skills/spec-human-decision/SKILL.md#L27-L29)、[只读展示](../../skills/spec-human-decision/SKILL.md#L48)。真实 CLI 输入第二轮 `consensus: [{ id: "GC-1", ... }]`，以及一个带修订前后内容、同 ID 的 `kind: "consensus"`，退出码 `2`，报 `consensus[0].id 重复：GC-1`。
- 修复与验证：区分「已生效条款」与「待确认修订」的身份，例如显式关联被修订的共识编号，或仅允许同一共识的跨区同号；同区重复及普通条目撞号仍拒绝。用同一 `GC-1` 验证旧内容可见、候选可确认，而且结果能唯一指向原共识。
- 置信度：高；流程合同与启动校验矛盾，CLI 已复现。

### F-03 · [P2] 不把提出方的单方共识当成接收方的实施前提

- 定位：target，[dev-plan/SKILL.md:128](../../skills/dev-plan/SKILL.md#L128)。
- 问题：提出方可以把自己用户决定的边界写入 CRD「全局共识」，这不等于接收方接受。比如提出方要求所有导出立即返回，接收方明确选择批处理方案且正在等提出方接受；按接收方流程仍应生成 `Blocked` 计划，写明批处理方案和解除条件。新增计划规则却要求把来源 CRD 的所有共识逐条继承为实施前提，并改掉与之冲突的派生正文。在两种方案都可行、未达成一致的场景，计划无法既忠实记录本方选择，又遵守这条继承规则；只标 `Blocked` 不能解决正文契约被替换的问题。
- 证据：[CRD 的本方确认来源](../../skills/crd/SKILL.md#L62-L65)与[单方契约仍是提议](../../skills/crd/SKILL.md#L100-L103)；[crd-respond 对未达成一致但需要改码的计划出口](../../skills/crd-respond/SKILL.md#L121-L123)；[骨架把继承的条款作为实施前提](../../skills/dev-plan/references/plan-skeleton.md#L59-L67)，[SDLC 说明](../../skills/agi-mode/playbooks/sdlc.md#L54)同样没有区分适用范围与接受状态。基线没有要求无条件提升为实施前提的规则。
- 修复与验证：保留适用且对本方已生效的共识；单方主张与未达成一致的外部契约仍按来源与阻塞记录，不提升为全局共识。用同一 CRD 在对方接受前后分别走接收方计划与评审：前者保留本方备选及待答条件，后者才把双方同意的约束纳入计划。
- 置信度：高；以上是在两个正式入口间逐条走查得出的合同冲突，不是对某次模型输出的推测。

### F-04 · [P2] 对齐「只改全局共识」的触发条件和表单入口

- 定位：target，[spec-human-decision/SKILL.md:5](../../skills/spec-human-decision/SKILL.md#L5)、[同文件:48](../../skills/spec-human-decision/SKILL.md#L48)。
- 问题：新增发现提示把「添加每个条目都必须遵守的原则」列为使用场景，正文又说共识区无需另设条目。但在 PRD 原条目均已确认、用户只请求在表单里新增或修订全局共识时，正文一方面禁止把有效答复重新放进表，另一方面要求没有可确认条目时结束。实际 CLI 也拒绝 `items: []`；填一个假条目或重开已确认条目才能显示共识输入区。独立的共识确认请求因此没有可执行的表单路径。
- 证据：[已有答复与空表单规则](../../skills/spec-human-decision/SKILL.md#L39-L40)、[共识输入区约定](../../skills/spec-human-decision/references/form-data.md#L16-L19)。用仅含已生效共识及 `items: []` 的数据启动真实 CLI，退出码 `2`，报 `items 须是非空数组`（[校验](../../skills/spec-human-decision/scripts/decision-form.mjs#L82-L83)）。
- 修复与验证：统一入口口径。若只在逐项确认过程中提供共识区，收窄独立触发描述；若支持只处理共识，提供不要求虚构业务项的路径。验收使用「原条目均已确认，仅添加一项共识」；不重开有效决定、不声称存在不能启动的入口。
- 置信度：高；已核对前置规则并实测启动限制。

### F-05 · [P2] 在修订稿显示同时生效的修改原因

- 定位：target，[form-core.js:230–231](../../skills/spec-human-decision/assets/form-core.js#L230-L231)。
- 问题：新合同允许同一条目同时因用户修改和共识而回到下一轮，规定按优先顺序选 `reason`、把其余起因放进 `cause`。当 `reason: "modify"` 时，页面却只显示通用提示和用户附言，完全忽略 `cause`。用户看得见修订后的范围变化，却看不到它由哪条全局共识引入，无法按该依据复核改稿。
- 证据：[多原因字段合同](../../skills/spec-human-decision/references/form-data.md#L75-L82)。在 Chromium 中验证同一修订把导出从按月改为按季、并因 `GC-1` 增加按客户拆分：页面显示 *Make it quarterly*，不显示已传入的 *GC-1 adds a customer partition.*。
- 修复与验证：显示主要原因、冲突或补充起因，并保留原附言；浏览器回归检查同一条目同时呈现用户请求与共识的影响。
- 置信度：高；真实页面已确认缺失字段。

### F-06 · [P3] 核对面板打开时不要吞掉确认提交的点击

- 定位：target，[form-core.js:448–450](../../skills/spec-human-decision/assets/form-core.js#L448-L450)。
- 问题：打开提交前核对后，页面仍允许编辑共识。用户编辑完、直接用鼠标点「确认提交」时，共识框失焦触发核对区重绘，替换了正在被点击的按钮；该次点击没有提交，也没有报错。第二次点击才能提交。
- 证据：在 Chromium 隔离页面实际操作，第一次点击后核对面板仍开且结果文件不存在，第二次点击才产生结果并显示已提交。[失焦后的刷新分支](../../skills/spec-human-decision/assets/form-core.js#L425-L429)会调用替换节点的 [renderReview](../../skills/spec-human-decision/assets/form-core.js#L386-L396)。
- 修复与验证：更新共识统计时保留提交按钮和焦点，或使核对区的编辑返回行为明确；重放编辑后直接点击的路径，首次点击应提交当时的共识内容。
- 置信度：高；已通过真实鼠标事件与结果文件复现。

### F-07 · [P3] 先验证模板名，再用它查条目类型

- 定位：target，[decision-form.mjs:106–108](../../skills/spec-human-decision/scripts/decision-form.mjs#L106-L108)。
- 问题：表单的 `template` 不合法时虽已登记错误，但仍把这个值拿去索引普通对象 `KINDS`。例如 `template: "constructor"` 会取得继承属性而不是类型数组，随后的 `includes` 抛异常；调用者得到退出码 `1` 和堆栈，而非约定的退出码 `2` 与模板错误。
- 证据：真实 CLI 对同一无效输入，基线返回 `2` 并列出模板问题，当前版返回 `1` 和 `TypeError: allowed.includes is not a function`；[CLI 失败合同](../../skills/spec-human-decision/SKILL.md#L57)。
- 修复与验证：无效模板不进入模板专属校验，使用一次有效模板查找贯穿后续逻辑。无效输入应收到字段级错误且不启动服务。
- 置信度：高；当前和基线已实测。

### F-08 · [P3] CRD 答复含空备选项时返回字段错误

- 定位：target，[decision-form.mjs:54–57](../../skills/spec-human-decision/scripts/decision-form.mjs#L54-L57)；新调用方 [同文件:124–128](../../skills/spec-human-decision/scripts/decision-form.mjs#L124-L128)。
- 问题：为 CRD 答复新增了备选项校验入口，把原开发计划路径已有的异常带给了新模板。若一个备选缺少 `name`，紧随的备选又是 `null`，前者把 `undefined` 写入去重集合，后者在生成重复名称消息时访问 `alt.name`，导致崩溃而不是返回可修正的字段错误。
- 证据：对真实 CLI 的 `crd-reply` 使用 `alternatives: [{ "tradeoff": "Needs a queue" }, null]`，实际退出 `1` 并报 `Cannot read properties of null (reading 'name')`。基线中相同的空值处理问题仅出现在 `dev-plan` 架构备选校验；本 finding 针对新增的 CRD 调用路径。
- 修复与验证：只对已通过字段校验的名称做去重；空条目和缺字段时返回退出码 `2` 及定位，保留真正的重名检查。
- 置信度：高；新模板的 CLI 路径已复现。

### F-09 · [P3] 在 SDLC 入口说明改选备选方案不必另写附言

- 定位：target，[sdlc.md:31](../../skills/agi-mode/playbooks/sdlc.md#L31)、[what-next.md:53](../../skills/agi-mode/playbooks/what-next.md#L53)。
- 问题：两处新说明把 CRD 答复纳入流程，但仍无条件要求「修改须附说明」。对含已比较过备选的 CRD 答复，改选一个备选本身已是有效选择；照推荐入口理解会以为还必须填写说明，或由 agent 多问一次。这一旧简写被带到了新增的工作流。
- 证据：[表单结果合同](../../skills/spec-human-decision/references/form-data.md#L99-L101)明确该例外；Chromium 和 Node 的 CRD 答复场景均已确认只改选、不留附言也能提交，并落盘 `alternative`。
- 修复与验证：同步两处入口说明，区分自由修改和改选已有备选。保留「修订稿下一轮仍需确认」，不把免填附言写成免于复核。
- 置信度：高；文档和实际行为均已核对。

## 待核实／待决策项

无影响本轮缺陷裁定的待核实项。没有执行真实项目的改稿、外发或 SPMS 提报，也未把当前技能文本的静态走查当作跨宿主的 agent 行为验收。

## 覆盖与验证

- 仓库：`/Users/rockie/Documents/gh-xgent/skills`，`main`，2026-12-11。用户只指定「未提交的代码」，没有附开发计划、文件限制或额外产品要求。**从 diff 推定的意图**：为 PRD、开发计划和发送前 CRD 增加全局共识和接收方答复确认，并允许同一表单服务重启后保留草稿。
- 版本：`git diff --no-ext-diff --no-textconv HEAD --` 加未跟踪文件；分别检查 index 和工作树，无暂存或冲突。tracked 二进制 diff 的 SHA-256 为 `30358e77b721fcdc5a6ded7665411b43f3719a90ca9a15271d377fe0b7a0e3ed`；空 index diff 为 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`。工作树指纹为按路径排序，依次散列 `路径字节 + NUL + 文件内容 SHA-256 的十六进制 + 换行`；上述两层及工作树指纹在写报告前复核一致。报告、台账写回和忽略文件不属于评审输入。
- 文件清单：
  - 入口与交接：`README.md`；`skills/agi-mode/{evals/scenarios.md,playbooks/sdlc.md,playbooks/what-next.md}`。
  - 文档链路：`skills/crd/{SKILL.md,assets/cr-template.md}`、`skills/dev-plan/{SKILL.md,references/plan-skeleton.md}`、`skills/prd/{SKILL.md,references/prd-skeleton.md}`、`skills/{review-dev-plan,review-prd}/SKILL.md`。
  - 表单：`skills/spec-human-decision/{SKILL.md,agents/openai.yaml,references/form-data.md,evals/scenarios.md,scripts/decision-form.mjs,assets/dev-plan-form.html,assets/form-core.js,assets/form.css,assets/requirements-form.html}`；额外纳入未跟踪的 `skills/spec-human-decision/assets/crd-reply-form.html`（`sha256:57bf318c26837399bca2b8dd9b1e8b0f9f203acb466a2090f3388f9297127e48`）。
  - 测试：`test/spec-human-decision/decision-form.test.js`。对照阅读上游 `crd-respond` 的入口及回复模板、仓库 `AGENTS.md` 与评审、技能编写约定、包配置与公开 SDLC 指南，未扩大为全仓审计。

| 检查 | 命令／方式与版本 | 实际结果 |
| --- | --- | --- |
| 静态差异及元数据 | `git diff --check --no-ext-diff --no-textconv HEAD --`；Ruby `YAML.safe_load` 按 `test/skills/test_skill_metadata.py` 的字段口径检查 6 份改动技能和 1 份 OpenAI 元数据 | 通过；同步核对 `spec-human-decision` 的发现提示、开头 100 字符、表单数据引用及角色边界。F-03、F-04、F-09 是行为合同不一致，不是 YAML 语法问题。 |
| 服务和协议测试 | `node --test test/spec-human-decision/decision-form.test.js`，Node `v25.2.1`，当前工作树 | 8/8 通过。覆盖嵌入 JSON、同路径重启地址、有效与无效提交、改选与共识结果；同地址用例只测端口和 GET，不证明草稿隔离或跨版本提交。 |
| 真实入口与结果 | `node skills/spec-human-decision/scripts/decision-form.mjs <临时 form.json> <临时 result.json> --no-open`，通过本机 Playwright `1.63.0` 驱动 Chromium `156.0.8078.4`；合成文档、临时目录和独立浏览器上下文 | 三种表单都完成实际提交，校验了 `result.json` 与退出；验证依赖标记、保留待决、只读共识、增删共识输入、改选、同一表单重启并刷新恢复草稿，另在 390px 深色视口确认 CRD 页面无横向滚动。复现 F-01、F-05、F-06；F-01 同步骤在隔离的基线文件上对照，不误记确认。 |
| CLI 校验边界 | 上述 CLI 对现有共识修订、仅共识、未知模板和空备选使用独立合成数据；未知模板另对照基线 | 复现 F-02、F-04、F-07、F-08；未接触业务数据。仅运行相关检查，未运行仓库全量或安装、发布流程。 |
| 文档写回契约 | 沿 `crd-respond` → `dev-plan` → `review-dev-plan`，与三类表单的上游、回扫、历史保留约定做有界走查 | 核实 F-03、F-04、F-09；未执行独立模型的实际文档写回。 |

## 总体结论与修复顺序

**需要修改**

`patch is incorrect`。正常提交可以走通，但旧表单能给新版本误记确认（F-01），共识修订、继承及重审还有确定缺陷（F-02 至 F-05）。先修表单版本绑定，再修共识编号、双方确认边界和修订稿呈现；随后处理 F-06 至 F-09。解除验收阻塞至少要在当前版本证明：原表单同内容重启可恢复，旧页面不能确认新版，合法共识修订可打开并追溯原编号，单方未获接受的条款不会进入接收方计划的实施前提。

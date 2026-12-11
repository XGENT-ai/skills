# 未提交变更代码复审 · 人工决策表单与全局共识

## 评审对象

| 轮次 | 开发计划 | 审查范围 | 上轮报告 |
| --- | --- | --- | --- |
| R2 | 无 | `14b7b7a7b608fe49a07d7b50940d52b810551386` → 当前未提交工作树 `sha256:68a67fb6de849d2eee4a277e036780b46a3f95e3cf1948ad83e209f3429d19f0`；22 个 tracked、1 个 untracked；index 无差异 | [R1：uncommitted.code-review.md](uncommitted.code-review.md) |

**修复效果复审**。R1 在同一基线审查了工作树 `sha256:d7231ac2a1154465f480f8e4ce820a6d1850782291584d7b626e0cc6f4afe280`，判「需要修改」（`patch is incorrect`，台账 ID `a4a30f33-67a3-4728-a169-29378456d9d9`）。[整改记录](uncommitted.records.md) 所记修后指纹与本轮快照一致。R1 的未提交快照只有指纹和报告证据，不能凭两枚指纹重建逐行修复差异；据整改落点复核全部旧项，并读取 `14b7b7a7` 到当前的完整净差异（含新增模板）检查直接回归。新增项归因于所审净差异，不断言首见于修复操作。

## 确认问题

旧项 F-03 [P2]、F-09 [P3] 部分解决，见下表。以下是本轮新确认的问题。

### F-10 · [P2] 在启动前拒绝 CRD 答复中的悬空影响引用

- 定位：target，[decision-form.mjs:128–133](../../skills/spec-human-decision/scripts/decision-form.mjs#L128-L133)。
- 问题：按确认范围裁剪 CRD 的 R/Q 后，若留下一个 `affects` 指向已不在本轮的条目，新增的 `crd-reply` 校验分支只检查 `dependsOn`，照常给出 `FORM URL:`。共享页面却不区分条目类型，会在建立依赖图时对不存在的目标调用 `.add()`，导致整份确认表无法显示，且调用方没有收到约定的字段错误和退出码 2。基线没有 CRD 答复模板；它复用了旧的共享入口，却没有维持入口依赖的引用保证。
- 证据：[表单数据的引用规则](../../skills/spec-human-decision/references/form-data.md#L21)、[表单启动约定](../../skills/spec-human-decision/SKILL.md#L57)、[依赖图初始化](../../skills/spec-human-decision/assets/form-core.js#L75-L79)。临时表单只含有效的 `R-01` 答复，并保留 `affects: ["R-02"]`。真实 CLI 提供 URL，Chromium 报 `Cannot read properties of undefined (reading 'add')`，页面没有表单标题或提交按钮。
- 修复与验证：在服务端校验所有前端会消费的依赖引用，或拒绝该模板不支持的引用字段；不要在客户端静默吞掉引用。相同输入应在提供地址前退出 2，并定位到 `items[0].affects`；正常的 CRD 答复仍能打开并提交。
- 置信度：高，真实 CLI 和浏览器复现。

### F-11 · [P2] 让全局共识的「适用范围」在窄屏换行

- 定位：target，[form.css:143–145](../../skills/spec-human-decision/assets/form.css#L143-L145)。
- 问题：新加的只读共识把一行可描述实际授权条件的 `scope` 放进沿用 `white-space: nowrap` 的短标签。当范围是普通英文短句，例如 “All accounts with permission to export orders across more than one organization”，390px 宽的表单横向滚动并把范围末尾推到屏外。用户无法在一屏宽度读全本轮取舍的前提；这违背手机宽度无横向滚动的场景要求。基线没有这条共识范围渲染路径。
- 证据：[`.tag` 的换行规则](../../skills/spec-human-decision/assets/form.css#L122)、[范围渲染](../../skills/spec-human-decision/assets/form-core.js#L475-L477)、[手机验收场景](../../skills/spec-human-decision/evals/scenarios.md#L70)。Chromium 中 `innerWidth` 为 390，`document.documentElement.scrollWidth` 为 503；同视口的普通短范围及答复提交正常。
- 修复与验证：仅让共识范围文本在内容列中自然换行，保留短分期/优先级标签的表现；用长范围和 390px 浏览器视口复验，范围可读全、页面不横向滚动、决定控件仍可用。
- 置信度：高，已从真实页面测量范围标签和页面宽度。

### F-12 · [P3] 去掉共用表单代码中已经过时的模板数量

- 定位：target，[decision-form.mjs:13–19](../../skills/spec-human-decision/scripts/decision-form.mjs#L13-L19)。
- 问题：本次注册第三种模板，且新增模板直接使用共享的状态、备选项和提交逻辑；[form-core.js 文件头](../../skills/spec-human-decision/assets/form-core.js#L1) 仍把共用范围写成「两个模板」，使维护者沿源文件定位入口时得到错误的适用范围。
- 证据：[CRD 答复模板调用共享入口](../../skills/spec-human-decision/assets/crd-reply-form.html#L14-L23)；[仓库维护行为变更后相关说明的规则](../../AGENTS.md#L78-L85)。
- 修复与验证：删掉注释中的具体数量，保留模板只负责呈现这条职责边界；回读三种模板的共享入口即可，不为注释另增测试。
- 置信度：高，模板接线和注释可直接对照。

## 上轮问题复审

| 来源报告 / F-ID | 上轮问题与结论 | 已有处置 / 修后版本 | 本轮结果 | 当前证据 / 验证 | 剩余动作 |
| --- | --- | --- | --- | --- | --- |
| [R1 / F-01](uncommitted.code-review.md#f-01--p1-将提交和草稿绑定到具体表单版本) | P1：旧标签页可向新版误提交；同轮内容变化继承旧草稿 | 整份表单内容派生版本，提交与草稿都绑定该标识 | **已解决** | B1：同内容同地址重启，旧页可提交，新标签页恢复决定与共识草稿；同轮只换共识后，旧页提示过期、不写结果且不关新服务，刷新没有旧草稿，新版可正常提交。[服务端](../../skills/spec-human-decision/scripts/decision-form.mjs#L225-L248) · [草稿](../../skills/spec-human-decision/assets/form-core.js#L81-L98) | 无 |
| [R1 / F-02](uncommitted.code-review.md#f-02--p2-允许按原编号确认一条已生效共识的修订) | P2：生效中的 GC-1 与同号候选一起展示会被拒绝 | 仅允许生效区和修订候选跨区同号，其他重复仍拒绝 | **已解决** | B2：旧 GC-1 与候选稿同屏可见，确认后 result.json 以 `GC-1` 唯一记录条目；N1 覆盖同号放行和非法撞号。[校验](../../skills/spec-human-decision/scripts/decision-form.mjs#L93-L104) | 无 |
| [R1 / F-03](uncommitted.code-review.md#f-03--p2-不把提出方的单方共识当成接收方的实施前提) | P2：对方未获接受的条款被提升为本方计划前提 | 撰写、骨架、PRD/计划评审与 SDLC 主规则改为只继承对本方已生效条目 | **部分解决** | D1：[撰写规则](../../skills/dev-plan/SKILL.md#L128)和[骨架](../../skills/dev-plan/references/plan-skeleton.md#L67)保留本方备选与阻塞，评审也禁止把对方提议当作前提；但[交付自检](../../skills/dev-plan/SKILL.md#L190) 仍要求「上游全局共识已全部继承」。例如对方 GC-1 要同步导出，本方选择批处理且未达成一致：按前者该计划应保持 `Blocked`、不把 GC-1 列入前提，按交付自检字面又漏继承，补上会被 `review-dev-plan` 判错。基线自检没有这条新增条件。 | 将交付自检也限定为「对本方已生效的适用共识」。用同一 CRD 走查接受前后：之前保留本方方案及阻塞，之后才继承已接受条款。 |
| [R1 / F-04](uncommitted.code-review.md#f-04--p2-对齐只改全局共识的触发条件和表单入口) | P2：只改共识时没有可运行的表单路径 | 按用户已记录的决定支持 `items: []`，保留原业务决定 | **已解决** | [入口允许仅共识](../../skills/spec-human-decision/SKILL.md#L40)；B3 在三种模板均显示 `0 / 0`，可只填写共识并得到 `items: []` 与用户填写的文本，不重开已确认条目。 | 无 |
| [R1 / F-05](uncommitted.code-review.md#f-05--p2-在修订稿显示同时生效的修改原因) | P2：`reason: modify` 时不显示诸如共识的补充起因 | 把 `cause` 和主原因一起显示，原话保留 | **已解决** | B2：界面同时显示上一轮修改提示、GC-1 导致的额外改动和用户原话。[显示逻辑](../../skills/spec-human-decision/assets/form-core.js#L230-L243) | 无 |
| [R1 / F-06](uncommitted.code-review.md#f-06--p3-核对面板打开时不要吞掉确认提交的点击) | P3：核对区打开时编辑共识，第一次点击被失焦重绘吞掉 | 在输入时更新核对区，不在失焦时替换按钮 | **已解决** | B2：核对区打开后更改共识，用一次真实鼠标点击提交，结果文件含最后输入的内容。[输入事件](../../skills/spec-human-decision/assets/form-core.js#L447-L457) | 无 |
| [R1 / F-07](uncommitted.code-review.md#f-07--p3-先验证模板名再用它查条目类型) | P3：`template: "constructor"` 触发类型查找异常 | 只从自身属性查模板类型，无效模板不进入专属校验 | **已解决** | N1：该输入退出 2 并报 `template` 错误，不崩溃。[校验](../../skills/spec-human-decision/scripts/decision-form.mjs#L107-L115) | 无 |
| [R1 / F-08](uncommitted.code-review.md#f-08--p3-crd-答复含空备选项时返回字段错误) | P3：缺名称备选后接 `null` 会抛异常 | 只对有效的备选名称去重 | **已解决** | N1：指定输入退出 2，分别报两个备选项缺 `name`；有效改选仍能落盘。[校验](../../skills/spec-human-decision/scripts/decision-form.mjs#L50-L59) | 无 |
| [R1 / F-09](uncommitted.code-review.md#f-09--p3-在-sdlc-入口说明改选备选方案不必另写附言) | P3：入口说明把修改附言写成一律必填 | R1 两处 [sdlc](../../skills/agi-mode/playbooks/sdlc.md#L31)、[what-next](../../skills/agi-mode/playbooks/what-next.md#L53) 已同步例外 | **部分解决** | B4：CRD 答复改选已有备选、留空附言可提交，result.json 有 `alternative`、无 `note`。D1：[README 的入口](../../README.md#L99) 和 [SDLC 推荐场景](../../skills/agi-mode/evals/scenarios.md#L431) 在引入 CRD 答复时仍用「附说明修改」概括所有修改，残留同一接口说明偏差，不另列新的 F-ID。 | 两处补齐「改选列出的备选可免附言」，保留下一轮再确认。 |

## 待核实／待决策项

无阻止本轮裁定的证据缺口。R1 没有待核实项。以下验证没有以真实项目数据走改稿、发送或 SPMS 提报，也没有把静态合同演练当作另一宿主中实际的 agent 路由或改稿验收。

## 覆盖与验证

- 仓库：`/Users/rockie/Documents/gh-xgent/skills`，`main`，2026-12-11。用户指定未提交变更、基线 `14b7b7a7` 和 R1，不附计划、不限文件。**从差异及整改记录推定的意图**：在 PRD、开发计划和发送前的 CRD 确认中支持全局共识及接收方答复，用版本隔离表单并保留同内容重启的草稿。
- 按 `git diff --no-ext-diff --no-textconv 14b7b7a7 --`、index 和 untracked 分层取证；无冲突。tracked 二进制 diff（不含台账）的 SHA-256 为 `70b867112c6142dc730e3d4dc6a59c2854507539d29e6389f03eb41667338016`；空 index diff 为 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`。工作树指纹依路径排序，逐项散列 `路径字节 + NUL + 文件内容 SHA-256 十六进制 + 换行`。相关内容、基线、index、已审文件清单和两份上轮证据写前复核未变；上轮报告 SHA-256 为 `b8734b7287b9eb947f8947a617e0e0155e22a87a5691d65388e22cd362f0e8ff`。旧报告、整改记录、台账和忽略文件不属于代码差异，本报告也不纳入本轮输入。
- 覆盖文件：`README.md`；`skills/agi-mode/{evals/scenarios.md,playbooks/sdlc.md,playbooks/what-next.md}`；`skills/crd/{SKILL.md,assets/cr-template.md}`、`skills/dev-plan/{SKILL.md,references/plan-skeleton.md}`、`skills/prd/{SKILL.md,references/prd-skeleton.md}`、`skills/{review-dev-plan,review-prd}/SKILL.md`；`skills/spec-human-decision/{SKILL.md,agents/openai.yaml,references/form-data.md,evals/scenarios.md,scripts/decision-form.mjs,assets/dev-plan-form.html,assets/form-core.js,assets/form.css,assets/requirements-form.html}`；新增未跟踪 `skills/spec-human-decision/assets/crd-reply-form.html`（`sha256:2236611647f6e1144194eaaf043a43bc1f606efa99af069798240640ba67150a`）；`test/spec-human-decision/decision-form.test.js`。相关上下游证据包括 `crd-respond` 的接收方入口和回复模板、文档骨架、评审规则与仓库约定。由本轮评审者直接复核，未把整改自述当作独立证据。

| 检查 | 命令／方式和版本 | 实际结果 |
| --- | --- | --- |
| N1 · CLI、HTTP 与结果 | `node --test test/spec-human-decision/decision-form.test.js`，Node `v25.2.1`，当前指纹的隔离快照 | **10/10 通过**。覆盖必填、类型、同号校验、旧版本 409、不写结果、正常提交及退出、CRD 改选、共识写入。不把 HTTP 测试当作用户页面证据。 |
| B1–B4 · 真实页面与落盘 | 当前隔离快照的 `node skills/spec-human-decision/scripts/decision-form.mjs <form.json> <result.json> --no-open`，需要临时端口的独立场景加 `--port 0`；本机 Playwright `1.63.0` / Chromium `153.0.8010.12`，独立上下文和合成数据 | B1：同地址重启、离线提示、旧页拒绝、草稿隔离及新版提交；B2：同号候选、复合修订原因、增删共识输入及一次点击落盘；B3：三种仅共识表单；B4：CRD 和计划在无附言时改选，依赖项打标，未决可保留。逐条核对页面与 result.json，服务成功退出。 |
| B5 · 新问题核实 | 同一真实入口，选择裁剪后有悬空 `affects` 的 CRD 答复；另用 390px 页面读长共识范围 | 复现 F-10 的启动后空白页、F-11 的 `503px` 横向页面宽度。用已通过的短范围、合法 `dependsOn` 和模板正常提交作对照。 |
| D1 · 上下游规则与接口 | 接收方「未接受 → 接受」对照 `crd`、`crd-respond`、`dev-plan` 正文、骨架和交付自检，再到 `review-dev-plan`；交叉核对 PRD/评审、README/SDLC 推荐入口与表单合同 | 接受前的计划必须保留本方选择及阻塞，接受后才继承对应条款。当前正文和评审明确这一点，交付自检仍冲突（F-03）。F-09 的两处旧说明已修，两处公开复述尚不完整。为文档合同走查，未用模型写入真实项目文档。 |
| M1 · 元数据与差异卫生 | `git diff --check --no-ext-diff --no-textconv 14b7b7a7 -- README.md skills test/spec-human-decision`；在快照中按 `test/skills/test_skill_metadata.py` 的允许字段用 Ruby `YAML.safe_load` 解析受影响的元数据 | 通过。核对 6 份技能 frontmatter、1 份 OpenAI 元数据及 `spec-human-decision` 描述前 100 字符与完整正文。未运行无关全量、安装、构建或发布流程。 |

## 总体结论与修复顺序

**需要修改**

`patch is incorrect`。修复结论：**未完全解决**。上轮 9 项中 7 项已解决（F-01、F-02、F-04～F-08），2 项部分解决（F-03、F-09）；本轮新增 F-10、F-11、F-12。表单版本绑定已验证有效；剩余阻塞是接收方计划交付还有互相冲突的继承规则、CRD 答复错误输入可启动成空白页，以及长共识范围造成移动端横向溢出。

先处理 F-03 和 F-10（对方提议只作待决契约、错误引用在启动前报告），再处理 F-11（390px 读全范围且可提交），最后同步 F-09 并清理 F-12。修复后继续对同一基线、以本报告为前轮复审。此结论仅适用所审工作树，不是合并或发布授权。

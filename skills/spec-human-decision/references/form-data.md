# 确认表单数据与结果格式

`scripts/decision-form.mjs` 读取表单数据（下称 form.json），校验后在 `127.0.0.1` 提供确认页。用户提交后，脚本把结果写入 result.json 并退出。字段值是给用户看的原文摘要，语言跟随文档；模板不解析 Markdown，换行按原样显示。

## form.json

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `schemaVersion` | 是 | 固定为 `1` |
| `template` | 是 | `requirements`（PRD、发出前的 CRD 请求）、`crd-reply`（接收方发送前的 CRD 答复）或 `dev-plan`（开发计划） |
| `locale` | 否 | `zh-CN`（默认）或 `en`，决定界面文字 |
| `round` | 是 | 从 `1` 开始；修订稿复核与受影响条目用 `2`、`3`… |
| `title` | 是 | 文档或本次确认的名称 |
| `documents` | 是 | `[{ type, path, version }]`；`type` 写 `PRD`、`CRD` 或 `Dev-plan`，`version` 写版本号、提交或读取时间；CRD 答复写到 RESP 编号 |
| `scope` | 否 | 用户限定的范围，如「P1 全部功能」 |
| `consensus` | 否 | 文档里已生效的全局共识，`[{ id, text, scope?, source? }]`，页面只读展示；`id` 不能与普通条目重复，修订某条共识的候选共识沿用其编号 |
| `items` | 是 | 条目列表，按文档中的阅读顺序排列，`id` 不可重复；用户只新增或修订全局共识时为空数组 `[]` |

页面顶部总有全局共识区：展示 `consensus`，并让用户写新增或修订（修订、撤销写明编号）。候选共识是 `kind: "consensus"` 的条目，任何模板都可用，页面把它们放在最前面单独一节。

所有条目都有 `id`、`title`、`source`（原文位置，如 `PRD §3.2`），可选 `impact`（会改变选择的关键限制）和 `revision`（见下）。`dependsOn`、`affects` 只能引用本表单里的 `id`；引用不在本轮的条目时去掉该引用，并把需要用户知道的关系写进 `impact`。

### requirements 条目（PRD 功能点 / 发出前的 CRD 请求）

CRD 请求一条 R 一项：`what` 写要对方提供的可观察结果，`why` 写本方场景与影响，`details` 放「期望对方配合的方式」「本方配合」「协作契约」「提出方立场」及本轮请对方回答的问题。

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `what` | 是 | 做什么，用用户能看到的行为写 |
| `why` | 是 | 价值或动机；文档没写就填「文档未说明」 |
| `acceptance` | 否 | 可观察的验收结果，文字列表 |
| `phase` / `priority` | 否 | 原文的分期与优先级 |
| `dependsOn` | 否 | 前置功能的 `id` 列表 |
| `details` | 否 | `[{ label, text }]`，放文档特有字段 |

### crd-reply 条目（接收方答复）

一条原 R/Q 一项，对象是 `crd-respond` 拟好、尚未发送的本方 RESP。

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `request` | 是 | 对方请求了什么（原 R/Q 摘要） |
| `stance` | 是 | 本方答复立场与条件，如「部分接受：只提供按月批量导出」 |
| `why` | 是 | 依据：目标与方案判断、能力证据、长期取舍 |
| `codeAction` | 否 | 本方代码动作：需要修改 / 无需修改 / 待定，及计划去向 |
| `alternatives` | 否 | 答复里比较过但未选用的方案，如对方原案，同 dev-plan 决策的 `alternatives`；用户可在修改时改选。答复没比较过就省略 |
| `details` | 否 | `[{ label, text }]`，如「本轮请对方答复」「对方配合与验收」 |
| `dependsOn` | 否 | 前置条目的 `id` 列表 |

### consensus 条目（候选共识）

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `statement` | 是 | 一句可判定的原则或知识，即生效后写进文档的版本 |
| `scope` | 否 | 适用范围，如「全文」「导出相关条目」 |
| `why` | 否 | 从哪来：用户哪条附言或哪句共识原话 |
| `affects` | 否 | 生效后要改写的条目 `id` |

### dev-plan 条目

每项用 `kind` 区分。`decision` 是技术架构决策，`feature` 是功能点。

| `kind` | 字段 | 说明 |
| --- | --- | --- |
| `decision` | `choice`、`why`（必填） | 计划选定的方案与理由 |
| | `alternatives` | `[{ name, tradeoff }]`，计划里写过的备选及弃选原因；名称不可重复 |
| | `cost` | 选定方案的代价与风险 |
| | `affects` | 受这项决策影响的功能 `id` |
| `feature` | `what`、`how`（必填） | 做什么；计划中的主要落点与路径，计划没写就填「计划未说明」 |
| | `why`、`milestone`、`verification` | 价值、所属里程碑、验证方式 |
| | `dependsOn` | 前置功能的 `id` 列表 |

### revision（第二轮及以后）

只用于 `round ≥ 2`，展示这一项为什么回来以及修订前后的内容。条目正文字段写修订后的完整版本。

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `reason` | 是 | `modify`：用户上一轮要求修改；`dependency`：受其他决定影响；`consensus`：按生效的全局共识改写。同时有多个原因时取靠前的一个，其余写进 `cause` |
| `before` / `after` | 是 | 修订前后变化的那段内容 |
| `note` | 否 | 用户上一轮的修改说明，原样引用；只改选方案没写说明时省略 |
| `cause` | 否 | `dependency` / `consensus` 时写明起因，如「AD-3 已驳回：文件不再保留 30 天」「GC-2：导出只含当前租户」 |

## result.json

```json
{
  "schemaVersion": 1,
  "form": { "template": "dev-plan", "round": 1, "title": "…", "documents": [] },
  "submittedAt": "2026-11-06T08:30:00.000Z",
  "items": [
    { "id": "AD-1", "decision": "modify", "alternative": "请求内同步流式下载" },
    { "id": "F-2", "decision": "confirm" },
    { "id": "F-4", "decision": "reject", "note": "本期不做差异比对" },
    { "id": "F-3", "decision": null }
  ],
  "consensus": [{ "text": "所有导出只含当前租户的数据" }]
}
```

- 每个条目恰好一条答复。`decision` 为 `confirm`、`reject`、`modify` 或 `null`（未决）。
- `note` 是用户的原话：`modify` 时必填，除非选了 `alternative`；`confirm` / `reject` 可附。
- `alternative` 只出现在选了修改、且列有 `alternatives` 的条目上，值是其中一个 `name`。
- `consensus` 只在用户写了内容时出现，是共识区的原话，按填写顺序排列。
- 服务端拒绝不合格的提交，以及同一地址已换成其他内容表单后旧页面的提交，页面原地显示原因；结果文件只在提交通过时写入。

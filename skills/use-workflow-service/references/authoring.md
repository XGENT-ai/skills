# 用户调用与流程编排

使用面向 workflow 的用户 TDT + `userinfo.read`；跨 App 换票见 [鉴权](authentication.md)。当前角色、PID、实例所有权和审批候选人仍由 workflow 判定，不由 scope 替代。

| 需求 | REST 路由（相对服务根地址） | 额外权限／说明 |
| --- | --- | --- |
| 发现流程、版本、表单 | `GET /v1/workflows`、`GET /v1/workflows/{id}`、`GET /v1/workflows/{id}/versions`、`GET /v1/workflows/{id}/versions/{no}` | 列表可用 `q` 搜名称、`creationSource=user\|app\|unknown` 筛创建来源；成员不见草稿。版本详情含 `formSchema,definition` |
| 创建草稿 | `POST /v1/workflows`，`{name,description?,templateKey?}`；模板见 `GET /v1/templates` | `workflow:page:designer` |
| 保存 YAML／JSON | `PUT /v1/workflows/{id}/draft/yaml`，`{yaml}`；或 `PUT .../draft`，`{definition}` | `workflow:page:designer` |
| 校验、预演 | `POST /v1/workflows/{id}/validate`、`/dry-runs` | `workflow:page:designer`；预演不执行真实动作 |
| 发布 | `POST /v1/workflows/{id}/publish` | `workflow:action:publish`；引用凭证集的流程只能由租户管理员发布 |
| 限定发起人 | `PUT /v1/workflows/{id}/start-scope`，`{users:[userId],roles:[roleKey]}`，`null` 恢复全体成员 | `workflow:action:publish`；即时生效，不随版本发布 |
| 预检已发布版本 | `POST /v1/workflows/{id}/check` 启动，`GET` 同路径读结果 | `workflow:page:designer`；检查动作目录、节点就绪、凭证并做只读探测，仅供参考 |
| 停用／恢复 | `POST /v1/workflows/{id}/disable`、`/enable`；停止自动化用 `/automation/pause`、`/automation/resume` | `workflow:action:disable`；停用只挡新实例，停止自动化会挡住在途实例尚未提交的动作。`/automation/resume` 传 `{resumeHeld:true}` 才放行已挡住的动作 |
| 发起、查实例 | `POST /v1/instances`，`{defId,input,idempotencyKey?}`；`GET /v1/instances`、`/{id}` | 成员的列表只含本人发起的；详情对发起人、审批人、被抄送人和管理者可见。发起受流程的发起范围限制，流程列表与详情的 `canStart` 表示当前用户能否发起 |
| 下载产物 | `GET /v1/instances/{id}/artifacts/{fileId}` | 可见性同实例详情；回短期 `url` 与 `expiresAt`，不要保存 |
| 取消实例 | `POST /v1/instances/{id}/cancel` | 发起人本人或 `workflow:action:cancel-any`；服务自己发起的走 [Open API](open-api.md#控制自己发起的实例) |
| 恢复节点 | `POST /v1/instances/{id}/nodes/{nid}/retry`、`/resolve` | 见[恢复失败或待确认的节点](#恢复失败或待确认的节点) |
| 动作目录 | `GET /v1/capabilities`；`GET /v1/actions/catalog?target=<key>` | 目录需 `workflow:page:designer`；先发现当前租户可用的 target／operation |
| 审批 | `/v1/todos` 及待办处理入口 | 在 workflow 中由真实候选人完成，不提供 Agent 自动审批捷径 |

## 从草稿到运行

先查动作目录／模板与目标版本表单，再创建或更新同一草稿，校验、预演、按用户意图发布，最后发起并保存 instanceId。发布是不可变新版本，存量实例继续使用原版本。保存草稿不改变正在运行的流程。

REST 外层 `ok:true` 只是接口成功，还需检查：

- YAML 保存 `data.saved` 和 `data.errors`：语法错误可能不保存；语义错误可能 `saved:true` 但仍不可发布。
- 校验 `data.ok` 和 `errors`：与外层同名，不要只读第一层。
- 发布 `data.published` 和 `errors`：`published:false` 时没有产生新版本。
- 预演 `data.ok`、报告中的假设／未验证部分：预演通过不证明业务已执行。

能力响应的 `data.actions[]` 带 `target,available,reason`；目录响应还包一层 `{available,catalog?,reason?}`。未登记／未安装可能以 `available:false` 返回，不是空目录成功；读取动作项用 `data.catalog.actions`。

画布保存 JSON 会清除草稿 YAML；两种入口维护同一草稿，不是各有一个独立版本。JSON 图的 schema 为 `xgent.flow/1`；不要上传 BPMN XML 或任意 JSON 当流程定义。复杂循环、经营事件 trigger 等用画布／JSON 定义，不能假设 Pipeline YAML 支持所有图节点。

`/v1/managed/*` 是给 agents-runtime 管理成员常驻任务的专用面，其他 App 的票会被拒，不要当成通用定时或 webhook 接口。

## 恢复失败或待确认的节点

`unconfirmed`（待确认）表示引擎拿不到执行结论，实例仍是 `running`，不会自愈，也不等于没有执行。

| 操作 | 请求体 | 适用与权限 |
| --- | --- | --- |
| 重新回查 | `/retry`，`{mode:"recheck"}` | 仅待确认节点；只查状态，不再提交。发起人或 `workflow:action:cancel-any` |
| 再执行一次 | `/retry`，`{mode:"attempt"}`（缺省值） | 失败、待确认或已抑制的节点，但已按 `onFailure: continue` 往下走的抑制节点除外；动作会换新 submissionKey、保留 businessKey。权限同上 |
| 人工判定 | `/resolve`，`{as,comment}`，`as` 取 `completed` 或 `failed` | 仅待确认节点，意见必填并留审计；需 `workflow:action:cancel-any`。只是人工结论，不证明效果已产生 |

优先回查，确认没有产生效果再重试。状态不符时回 409。`agentRun` 动作不支持另起尝试和人工判定。

## 循环与收集

循环只能用 `xgent.flow/1` JSON 或画布定义。

- `forEach`／`forEachEnd`：`items` 指向流程变量里的数组，块体内读 `loop.<入口id>.item|index|total`，块后读 `result.<入口id>.total|done`，后者只数遍历，不表示成功数。
- `repeat`／`repeatEnd`：`maxIterations` 必填，1–20；`condition` 为真则继续，不填则跑满。块内不能有结束节点或驳回后重提的审批，也不能从块外直接连入，发布时会拦下。
- `forEachEnd` 可配 `collect:[{key,value,when?,scope}]`，结果在 `vars.<key>.items|count`。`scope:"block"`（缺省）每次进入该块归零，`"instance"` 跨全部轮次累加。
- 每层最多 50 项，超过时实例失败（`items_too_many`），不会截断；`items` 为 `null` 或空数组时跳过。

forEach 可以嵌套：内层 `items` 指向 `loop.<外层id>.item.<字段>`，内层块体能同时读两层 `loop`。入口与出口按嵌套深度一一配对，出口缺失、同层多出口或跨层连线在发布时报 `LOOP_PAIR_MISMATCH`。forEach 不检查块外连入：块外节点直接连进内层块体也能发布，但运行时读不到循环绑定，不要这样连。`result.<内层id>` 只是最近一次内层运行的聚合。并行分支各自计 round，不要用 round 推算下标。

引擎串行推进嵌套循环，每项耗时和实例详情体积随节点数增长：千项规模的开发机实测约 68 秒、详情响应约 6 MB，不含动作自身耗时。更大的批量交给执行方一次处理。

## Task Gateway 选机

在画布选中自动任务，执行面选 `task-gateway`，设置「区域」或「最低性能」。用 API 或 MCP 时，把下列字段合并到 `xgent.flow/1` 对应动作节点的 `config`，保留原有 `operation`、输入映射和其他配置：

```json
{"target":"task-gateway","minPerformance":"m","region":"hk","mode":"prefer"}
```

- 只要求 M 档及以上，单独设置 `minPerformance: "m"` 即可。档位从低到高为 `s < m < l < xl`，用小写。M 允许 M、L、XL，不含未定档机器。选「不限」或省略字段才不按性能过滤，`s` 仍排除未定档机器。
- 同时指定区域时，先找区内达标的就绪机器。上例中，若区内只有 S、区外有 L，`prefer`（默认）会选区外 L；`require` 不跨区。两种模式都不降档。没有符合条件的就绪机器时，提交返回可重试的 `PLACEMENT_UNAVAILABLE`；是否重试由节点策略决定。
- 需要复用机器时再配 `affinityKey`、`leaseTtlS`（300–86400 秒）。租约不绕过选机条件，也不保证文件仍在。`leaseKey` 由引擎填写。

不要在节点里嵌套 `placement`，也不要把条件写入动作输入或发起表单。Pipeline YAML 不支持这些选机字段。保存后读回 `draftDefinition`，校验并按授权发布，再对新版本做 `/check`。非法档位报 `BAD_MIN_PERFORMANCE`，给其他执行面配档位报 `BAD_ACTION`。

## Pipeline YAML

YAML 使用 `name,inputs,steps`；每步唯一 `id`，且恰好有 `uses` 或 `approval` 之一。`needs` 为已有步骤 ID 数组，无依赖步骤可并行；引擎只接受可拆成合法串并联块的结构，不支持任意 DAG。步骤另可写 `name,with,timeout,retry,onFailure,credentials`，顶层可写 `completionNotification:{when?,body}`。解析器不拒绝未知字段，写错或 YAML 不支持的配置（如 `region`、`minPerformance`、`trigger`）会被静默丢掉，保存后要核对返回的 `definition`。动作键与输入必须来自真实目录。

以下为待替换目录键与业务字段的结构示例，不是已安装的动作：

```yaml
name: 对象审批与处理
inputs:
  - {key: objectRef, label: 对象引用, type: text, required: true}
steps:
  - id: approve
    approval:
      candidateSource: role
      candidateRole: admin
      mustHuman: true
      rejectAction: terminate
      bindsTo: [objectRef]
  - id: execute
    needs: [approve]
    uses: <target>/<operation>
    timeout: PT15M
    with:
      objectRef: "{{input.objectRef}}"
```

`with` 中 `{{input.<key>}}` 为发起变量，`{{steps.<stepId>.<output>}}` 为目录声明的动作输出；JSON 图中对应 `result.<nodeId>.<output>`。纯文本不是自动求值表达式。`timeout` 用 ISO 8601 duration；按业务设置且大于执行方允许的时限。Task Gateway 未认领任务可长期 pending，不能省略流程 timeout 并期待网关替你结束。

- `retry:{max,backoff}`：`max` 是重试次数，不含首次，缺省 0；只有执行方声明可重试的失败和步骤超时才会重试。
- `onFailure`：`fail`（缺省）令实例失败并撤回并行分支；`continue` 沿出口继续，后续步骤要自己判断结果；`manual` 只用于配了人工确认的 `ai.structured`。
- `credentials`：凭证集 key，只有 Task Gateway 目录声明 `capabilities.secrets` 的动作才会下发，见 [项目构建](project-build.md)。

审批绑定实际需要保护的金额、版本、对象等字段；执行方的权威对象变化检查见 [动作执行面](action-provider.md)。`mustHuman` 用于真实审批节点，不能把动作目录的同名标签当作自动添加审批的保证。

后台服务只发起预先发布的流程，不借服务票做设计与发布。Agent 编排使用 [MCP](mcp.md) 的工具能力与当前用户权限，发布仍须在用户任务授权范围内。

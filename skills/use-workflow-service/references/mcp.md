# Agent 的 MCP 接入

从工作流左栏「Agent 接入」复制 `https://<portal-host>/svc/workflow/mcp`。门户页面可能由 CDN 提供，地址栏的域名不一定是服务域名。密钥由用户本人在该页签发，明文仅回显一次；不要自动代签、写入仓库或日志。

只支持带 Bearer `xuak_` 的 POST JSON-RPC；无会话、不开 SSE，GET／DELETE 返回 405。普通 TDT／服务密钥不能访问 MCP，`xuak_` 也不能访问 REST。

密钥能力为 `read,run,author,publish`，只是工具能力上限；每次调用仍复核属主当下角色与 PID、本地绑定、到期和吊销。先 initialize，再发 `notifications/initialized`（通知回 202 空体），然后 tools/list，以真实返回的工具与 inputSchema 为准：

```json
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"<调用方>","version":"1"}}}
```

```json
{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}
```

按服务返回的协议版本工作，当前也接受 `2025-03-26`。不要求客户端保持长期连接。每把密钥每分钟最多 60 次调用，批量按条计；429 尊重 Retry-After。

| 能力 | 当前工具 |
| --- | --- |
| read | `workflow_list,workflow_get,instance_list,instance_get` |
| run | `instance_start,instance_cancel` |
| author | `template_list,action_catalog,workflow_create,workflow_update_draft,workflow_validate` |
| publish | `workflow_publish` |

工具表没有审批、代签密钥、运行任意 shell 或绕过用户权限的入口。

入参按 inputSchema 严格校验：未知字段、类型或取值不符，以及密钥缺少该工具的能力，都回 JSON-RPC `-32602`，按 message 修正，不要原样重试。

## 普通流程

先 workflow_list 看 `canStart`（`false` 表示不在该流程的发起范围内，强行发起得 `START_NOT_ALLOWED`），再 workflow_get 核对流程版本／发起表单；需要设计时先 action_catalog 查真实 target 和输入输出。workflow_create 的 templateKey 与 yaml 二选一；已返回 id 但 `saved:false` 时修改同一 id，不反复创建。workflow_update_draft 的 yaml 与 definition 二选一。语义错误可能保存成功仍有 errors，发布前读取 [编排参考](authoring.md) 的内层结果规则。

要为 Task Gateway 动作[设置区域或最低性能](authoring.md#task-gateway-选机)，先用 `workflow_get` 取完整 `draftDefinition`，修改对应节点的 `config`，再用 `workflow_update_draft` 传 `id` 和完整 `definition`。这会清除草稿 YAML；原流程用 YAML 维护时，先确认是否改用 JSON。`workflow_validate` 不代替已发布流程的预检，后者走工作流页面或用户 REST 接口。

发起示意，ID／输入必须替换成发现的值：

```json
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"instance_start","arguments":{"defId":"<流程 UUID>","input":{},"idempotencyKey":"<调用方>:<业务意图>:1"}}}
```

保存 instanceId，之后用 `instance_get` 的 `{id:"<instanceId>"}` 查询。重传保持同键原输入；同键重放不是重做。实例可能等待人工或外部事件，不能反复 instance_start 催进度。节点失败或待确认时没有重试工具，请有权限的人在实例详情里处理。取消实例不保证 runner 停止。

tools/call 需同时检查 HTTP、JSON-RPC error、result.isError；对象数据在 `structuredContent`，其他形状从 content 文本解析。工具结果已解掉 REST 外层信封，不能再统一取 `.data`。`isError:false` 仍可能有 `saved:false`、`ok:false` 或 `published:false`，须检查操作内层字段。500 等真服务故障可能是 JSON-RPC 错误，503 则可作为 `isError:true` 的工具错误返回。

## 项目构建

项目镜像与产物构建用的就是上面这些通用工具，没有 `ci_*` 专用工具。发起字段、幂等键、轮询间隔、产物核对和错误码见 [项目构建](project-build.md)。

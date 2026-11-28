---
name: use-logging-service
description: 用于其他 XGENT Portal App 把日志接入 observability「日志与监控」：选采集形态并配置 Fluent Bit（多行合并、级别判定）、取写入凭据、按租户分批发送、查询日志，排查写入失败、查不到或串租户，并做双租户验收。不用于审计、计费、通知或日志服务自身开发。
---

# 按租户接入 Portal 日志服务

**一批日志、一个租户、一张服务票。** Observability 对整个写入请求只选一次落点：令牌的 `tenant_id` 决定组织，`azp`（写入 App 的 key）决定该组织下的流前缀。两家租户都可以有 `app_orders_console`。把 B 的记录混进 A 的批次，即使记录写着 `tenant_id=B`，也可能返回写入成功，且 B 的日志已经对 A 可见。

| 任务 | 读 |
| --- | --- |
| 配采集器（容器 stdout / 文件 tail / 应用内直打），含多行合并与级别判定 | [references/collectors.md](references/collectors.md) |
| 先打通一条写入 | `scripts/smoke-ingest.sh`（路径相对本 `SKILL.md` 所在目录） |

## 0. 先判断要接的是不是日志

日志流是给人排障看的时间序列文本：有留存期、按写入字节计量、平台管理员也看得到。审计、用量计费和给用户看的通知各有门户能力（见 `portal-external-app`），塞进日志流会同时失去两边的能力。判据：这条记录丢了，会不会有人要赔钱或说不清责任。会，就不是日志。

## 1. 在日志产生时确定租户

| 日志来源 | 从哪里取租户 | 如何发送 |
| --- | --- | --- |
| 已认证的业务请求 | 后端验证过的 Portal 身份中的 `tenant_id`，不是客户端提交的字段 | 在请求上下文仍有效时，把租户与脱敏后的记录一起入队 |
| 后台任务、定时作业 | 入队时绑定、已获授权的任务所属租户；遍历多租户的作业逐租户处理 | worker 沿用任务租户；不读取进程全局的「当前租户」 |
| 单租户容器、文件采集器 | 部署时绑定的租户，且该来源只可能含该租户的数据 | 用访问密钥（`xsak_…`）作 Bearer，见 §2 |
| 多租户进程的混合 stdout | 一把固定密钥无法区分每行的可信归属 | 改在应用内按已验证上下文发送，或先拆成可信的单租户来源。不能按日志正文猜租户 |

**没有可信租户，就不发往任何租户流。** 启动、健康检查等进程日志可留在运维日志渠道；不要给它们或签票失败的记录补一个默认租户。

据此选采集形态，配置照抄 [references/collectors.md](references/collectors.md)：

| 形态 | 适合 | 租户约束 |
| --- | --- | --- |
| A 容器 stdout → 日志驱动 → 采集器 | 容器化交付、应用零改动 | 一个采集器 = 一把密钥 = 一个租户，只用于单租户来源 |
| B 采集器 tail 日志文件 | 进程管理器把 stdout 写成文件的部署 | 同 A |
| C 应用内直接批量 POST | 多租户进程；要结构化字段与精确级别 | 按租户取票、按租户和流分队列，见 §3 |

三种形态都要批量发、异步发、有限重试后丢弃、做多行合并（一个栈是一条记录）。多行合并按 tag 缓冲：**每个源（每个文件、每个容器 × stdout|stderr）一个 tag**，共用 tag 时 A 源的栈会把 B 源随后那行吸进同一条记录。

## 2. 凭据与写入

使用**调用方 App** 的 `<APP_PREFIX>_SA_CLIENT_ID` / `<APP_PREFIX>_SA_CLIENT_SECRET`（key 大写，`-` 换成 `_`），不是 Observability 的账号，也不是用户 TDT。平台部署时还注入 `API_BASE_URL`（门户 API 源，签票用）与 `PORTAL_BASE_URL`（门户公开源，`/svc/...` 用）；`/svc/observability/…` 在所有部署形态下都通，不要直连对方容器。服务账号须绑定本 App、能用 `client_credentials`，且租户策略允许目标租户；**调用方 App** 须已在该租户安装并启用。签票是 `POST {API_BASE_URL}/api/tokens/service`，HTTP Basic 为服务账号凭据，body 含 `grant_type=client_credentials`、`tenant_id`、`scope=observability.ingest`。

`observability.ingest` 由平台在签票时并入：平台管理员把「日志与监控」加入必带应用（`platform.mandatoryApps`）后，**平台建、绑定 App 的服务账号**签票时都会拿到它；租户管理员自助建的服务账号只持有所绑 App 自己命名空间的 scope，拿不到它。没配置时签票照样 `ok:true`，只是 `data.scope` 里没有 `observability.ingest`。无需为写日志修改调用方 manifest 的 `serviceScopes`、增加 `exchangeTargets` 或申请用户同意。必带授予已配置时，目标租户没安装 Observability 也能写；要在该租户的界面查回，才需要安装与查看权限。

**访问密钥（采集器用）**：由平台管理员在门户控制台 › 服务账号 › 访问密钥，为本 App 的服务账号签：选定该租户、只勾 `observability.ingest`。租户管理员自助建的账号选不到这个 scope；不要改绑到 Observability 的账号，那样日志会写进 `app_observability_*`。明文只显示一次；一个服务账号最多 10 把活跃密钥；撤销或轮换后旧密钥立刻 401。落盘权限收紧到只有采集器进程能读，不进仓库、镜像或日志。

### 写入与成功判据

`POST {PORTAL_BASE_URL}/svc/observability/v1/ingest/{stream}`，Bearer 为服务票或访问密钥，body 是 JSON 记录数组。先在获准的测试租户跑一次 `scripts/smoke-ingest.sh`：它取票、写一条带唯一标记的记录，并打印真实流名与标记。

签票返回 `200` 不等于有权限，要检查 `ok` 和 `data.scope`；写入返回 `200` 也不等于全部落库，要逐项看 `status[].failed`，并核对 `successful` 合计等于发送条数，被拒原因在 `status[].error`。`status[].name` 是查回时使用的真实流名：例如 `task-gateway` 发往 `console` 得到 `app_task__gateway_console`。建议只传用途短名（`console`、`access`、`job`），不要在 `{stream}` 里重复自己的 key；自己的完整流名也可用，其他 App 的命名空间会被拒绝。**流前缀限制谁能写，不是同租户内的读权限。** 如果两个业务客户共用一个门户租户，给他们分流或加 `customer_id` 都不能隔离读取；本方案隔离的是门户租户。

### 字段口径

| 字段 | 必要性 | 说明 |
| --- | --- | --- |
| `message` | 必备 | 正文，一条一行 |
| `level` | 强烈建议 | `info` / `warn` / `error`；产生方给的最准，采集器只能猜 |
| `service` | 强烈建议 | 进程或子服务名，一个 App 有多个进程时靠它分 |
| `host` | 建议 | 实例或主机名，多副本时靠它分 |
| `request_id` | 建议 | 排障与验收时搜索的定位标记 |
| `fd` | 采集器填 | `stdout` / `stderr` |

字段随写随建，发什么字段流里就有什么列；字段名定下后别改，改名后老数据就查不到了。

- **时间**：时间轴默认是到达时间，只有 `_timestamp` 字段会被当作事件时间（RFC 3339 字符串或 epoch 数字，单位自动换算）；其他时间字段只是普通列。`_timestamp` 早于 5 小时前或晚于 24 小时后的记录会被单条拒收，算进 `failed`。
- **级别**：文本行由采集器搬运时，采集器只能靠 `stderr` 和关键词猜，而 `console.warn` 一类在多数运行时也走 stderr。产生方把级别写进正文的 JSON（如 `{"lvl":"error"}`），采集器优先取它，判定次序见 collectors.md。
- **不写进日志**：令牌、密钥、密码，完整 URL 查询串（授权码与令牌常在里面），用户个人信息，业务正文，大 blob。排障要的是能定位的 ID。服务账号凭据只在后端或采集器使用，不能交给浏览器。

### OTLP

已有 OTLP 出口时可改发 `POST /svc/observability/v1/ingest/otlp/logs`，发送 OTLP 日志载荷而非 JSON 记录数组。仍须每批只含一个租户；`stream-name` 头只选流（默认 `default`，同样落在 `app_<key>_` 前缀下），`organization` 头不能覆盖令牌的租户。`code/status[]` 判据仅适用于 JSON 记录接口。`otlp/traces` 用同样的流名规则；`otlp/metrics` 的每个指标名会被加上 `app_<key>_` 前缀，带别的 App 前缀的批次整批拒收。

## 3. 将单次写入接到多租户业务

同一个 App 进程内，令牌按**租户**缓存，队列按**租户和流**分组。若一个发送器服务多个 App，还要按服务账号分开凭据与缓冲。可以直接对照这条数据流检查代码：

```text
业务请求 / 已授权任务 → enqueue(trustedTenant, stream, scrubbedRecord)
flush(tenant, stream) → 只取 queue[tenant, stream] 的一批
                      → 用 tokenFor(tenant) 写入 /v1/ingest/{stream}
重试该批              → 沿用原 tenant、stream，绝不换租户或借另一租户的票
```

按签票的 `expires_in` 在到期前续签；不要每条日志换一次票，也不要一条一个请求：写入按服务账号 × 租户限流（默认每分钟 600 次请求，租户可在设置里调整）。异步发送，给缓冲与重试设上限，不阻塞业务请求。临时失败只对原批次有限退避；部分成功不能把整批标成成功，也不要无条件整批重发。丢弃记录时记本地计数；发送器自己的失败告警走本地或运维日志，不写回同一条日志队列，否则发送故障会自我放大。

## 4. 查询与留存

正常路径是人打开「日志与监控」查：需要 `observability.read` 和日志页权限（`observability:page:logs`），选响应返回的真实流名，时间范围从最近 15 分钟起。

程序化查询只认签给「日志与监控」的**用户** TDT（别的 App 后端经令牌交换取得，见 `portal-app-exchange`）；服务票或访问密钥打查询面是 `401`，那是拿错了钥匙，不是数据没进去。

```text
POST {PORTAL_BASE_URL}/svc/observability/api/t<租户UUID去横线、小写>/_search?type=logs
{ "query": { "sql": "SELECT service, level, message FROM \"app_<key>_console\" ORDER BY _timestamp DESC",
             "from": 0, "size": 20, "start_time": <微秒>, "end_time": <微秒> } }
```

时间范围是微秒 epoch，范围写窄了结果就是空的。`GET …/api/t<租户>/streams` 列出真实流名；key 带 `-` 时流名里是 `__`。

留存期由租户在「日志与监控」里配置，日志不是归档，要长期留证的走审计面。写入按字节计量，生产不开 debug 级别。

## 5. 排错

| 症状 | 先查什么 |
| --- | --- |
| 签票失败或 `scope` 为空 | `APP_NOT_INSTALLED` / `APP_DISABLED` 查调用方安装状态；`TENANT_NOT_ALLOWED` 查账号租户策略；缺 scope 查必带应用是否已配置、账号是不是租户自助建的。不改租户重试 |
| 写入 `401 INVALID_TOKEN` | 凭据是否过期、撤销（轮换过的旧密钥立刻失效），服务账号是否绑定本 App（`azp` 非空）；只为原租户换票 |
| 写入 `403` | `INSUFFICIENT_SCOPE` 查实际签出的 scope；`FORBIDDEN` 查是否误用了用户身份 |
| `400 INVALID_STREAM_NAME` | 改用 `console` 等短名，不指定其他 App 的命名空间 |
| `429 RATE_LIMITED` / `503` | 该服务账号在原租户的限流窗口用尽，或依赖不可用；合并批次、有限退避，不切换凭据绕过 |
| 写入 200 但 `failed > 0` | 看 `status[].error`：`_timestamp` 超出时间窗或无法解析、记录不是对象 |
| 写入成功却查不到 | 查当前租户、响应中的真实流名、时间范围（默认是到达时间）、成功条数；再核对发送器的批次和票是否属于同一租户 |
| 查询 `stream not found` | 这个流从没写进过东西，或流名没用 `-` 归一成 `__` 之后的写法；用 `…/streams` 列一下 |
| 查询 `401`、写入正常 | 拿服务票或访问密钥查了，换用户身份 |
| 采集器日志一直 `HTTP status=200`，界面却没有 | 采集器看不到 `failed`，401/403 也只是重试后丢弃；用探针拿响应体，排障时临时打开 `Log_response_payload` |
| 一次报错被拆成几十条 | 采集器没配多行合并，见 collectors.md |
| 一条记录里混了两个进程的行 | 多个源共用一个 tag |
| 界面里只有别的 App 的流 | 令牌的 `azp` 不是你以为的那个 |

## 6. 验收

**单租户写入**（接完逐条走一遍）：

1. 签出的 `scope` 含 `observability.ingest`。
2. 带唯一标记写一条，HTTP 200、`code:200`、`failed:0`。
3. 在「日志与监控」里按标记搜到它，流名等于响应的 `status[].name`。
4. 用了采集器（形态 A/B）时：一段真实崩溃输出在界面里是**一条**记录；error 与 info 分得开；采集器停掉再起来，不重放历史也不丢新行。

**双租户隔离**（多租户发送器必做）：单租户写入只能证明接口可用，不能证明调用方的分批和缓存正确。选两个已授权的**测试租户** A、B，均安装调用方 App 和「日志与监控」。用同一个调用方实例、同一个流、同一时间窗，交错触发两边的真实请求或任务（让令牌缓存和批量发送都被用到），分别产生本次唯一的 `request_id` A1、B1。

用各租户有 `observability.read` 和 `observability:page:logs` 的**用户**进入门户「日志与监控」，在响应返回的流里同时查两个标记。不使用平台管理员跨租户查看会话，也不用写入服务票查询。

| 查看身份 | A1 | B1 |
| --- | --- | --- |
| A 租户用户 | 查到 | 查不到 |
| B 租户用户 | 查不到 | 查到 |

两个正例都要命中：空流、查询报错或没权限都不算隔离通过。若任一用户看到对方标记，停止该发送器，先核对入队时的租户来源、批次分组和令牌缓存键；不要靠界面的 `tenant_id` 筛选来掩盖错投。若只能验证一个租户，如实记录「写入已通，隔离未验」。

## 别做的事

- 别为日志自建网关、存储或密钥体系：这条链路已经存在。
- 别把别的 App 的日志代写进自己的流：`azp` 决定前缀，代写要么被拒，要么污染自己的命名空间。

# 服务账号、签票与撤销

四道闸、声明形状、主体类型及缓存只维护在 [集成契约](integration-contract.md)，本篇补充签票和撤销操作。

## 4. 服务账号（M2M）

平台服务账号由 manifest 审批或控制台创建（`/api/console/service-accounts`）；租户自助凭证边界见 [集成契约 §3.1](integration-contract.md#31-服务账号从哪来平台代建-vs-租户自助)。`clientId:secret` 走 HTTP Basic。能力：

| capability | 含义 |
| --- | --- |
| `token.introspect` | 可调自省/批量检查——独立后端必需 |
| `client_credentials` | 可自助签发服务态 TDT（受租户策略约束） |

租户访问策略（针对 client_credentials）：`tenantAccess="all"`（任意租户，高风险）或 `"allowlist"`（仅名单内，否则 `TENANT_NOT_ALLOWED`）。在控制台手工新增该能力必须显式选策略，否则 `VALIDATION_FAILED`。清单批准后平台代建的服务账号自带 `token.introspect` 与 `client_credentials`，默认 `all`，可为任一装有并启用本 App 的租户签票；要收窄由平台管理员在「服务账号」页改。

签发服务态 TDT（表单或 JSON）。指定租户时传 `tenant_id`，省略 `scope` 或传空白字符串均请求整个权限池：

```
POST /api/tokens/service
  Authorization: Basic base64(<clientId>:<secret>)
  body: { "grant_type": "client_credentials", "tenant_id": "...", "scope?": "a b c" }
→ 200 { ok: true, data: { access_token, token_type:"Bearer", expires_in, scope } }
```

平台业务可改传 `tenant_scope=platform`，无需知道平台租户 ID。仅限平台管理、绑定普通应用且访问名单只含启用平台租户的服务账号；`all`、多租户名单和租户自建账号均不适用。必须完全省略 `tenant_id`（不能传空值或 `null`），并显式传非空白 `scope`，多项以空格分隔：

```
POST /api/tokens/service
  Authorization: Basic base64(<clientId>:<secret>)
  Content-Type: application/x-www-form-urlencoded

  grant_type=client_credentials&tenant_scope=platform&scope=example.read
```

本入口认证失败、目标参数错误（`VALIDATION_FAILED`）、租户不允许（`TENANT_NOT_ALLOWED`）或安装不符合要求时，返回 HTTP 200、`ok=false` 和 `error.code`，无票。签发 scope = 请求 ∩ 上限，超出部分直接剔除，结果可能为空。上例仅在 `ok=true` 且 `data.scope` 恰为 `example.read` 时用票；失败或权限不符不要回退到其他租户或账号。

资源端用另一个具有 `token.introspect` 能力的服务账号按 §4.1 实时自省。要求 `ok=true`、`active=true`、`kind=service`、`credential_type=tdt`、`tenant_scope=platform`，核对 `principal_id`（签票账号 ID）、`aud`（其 clientId）、`azp`（归属应用）和 `scopes` 与预期一致。服务身份 `isPlatformAdmin=false`；请求选择器不证明平台身份。

权限上限按签发时刻现算，不缓存：

- 服务账号自身 scopes，绑定 App 的平台服务账号另加平台当前配置的默认授予；
- 去掉目标 App 未安装在该租户的外域 scope（平台必带应用的 scope 不受此限）；
- 对方声明为「供其他应用在后台使用」的 scope，以及没有依赖或交换关系而单独申请的 scope，只在该租户已启用它时保留（平台必带应用也一样），见 [§4.5](#45-让其他应用在后台调用你)；
- 租户自助建的服务账号，自域 scope 还要在该租户安装快照的 `scopes` 里，租户收窄后下一次签发即生效。

绑定 App 的服务账号要求该 App 在该租户已安装且启用，否则 `APP_NOT_INSTALLED` / `APP_DISABLED`。

### 4.1 用安装代次使旧链接失效

App 后端用绑定自身 listingKey 的服务账号，按上面的 `/api/tokens/service` 为链接所属租户签服务票，再用具有 `token.introspect` 能力的服务账号自省该票：

```
POST /api/tokens/introspect
  Authorization: Basic base64(<clientId>:<secret>)
  Content-Type: application/json
  body: { "token": "<access_token>" }
→ 200 { ok: true, data: { active: true, kind: "service", tenant_id, azp, installation_id, installation_revision, ... } }
```

自省返回该租户中服务账号所属 App 的**当前主安装**，不是原生等伴随客户端：`installation_id` 是安装 ID（UUID），`installation_revision` 是整数代次。重装时安装 ID 可保持不变、代次加 1；停用再启用不改变代次。这两个字段从自省读，不从签票响应、JWT 或 `acl/check` 取。

签发公开链接时，把链接绑定到租户与 `(installation_id, installation_revision)`。打开时，服务端按链接记录的租户重新签票并实时自省，确认 `ok: true`、`active: true`、`kind: "service"`、`tenant_id` 为该租户、`azp` 为本 App，再比较这对字段；两值都相同才通过安装检查。卸载期间签票回 `APP_NOT_INSTALLED`，停用期间回 `APP_DISABLED`，均不展示内容；重装后虽能签票，旧链接也因代次不同不再有效。自省失败或缺字段时不能放行。不要缓存安装校验结果来做这道实时检查。

签票和自省只给当前状态；历史转换另读 [App 安装事件流](native-clients.md#44-app-安装事件流)。

### 4.2 受限卸载证明：登记与批查

获批托管方可为一次真实托管登记「本代次正托管某来源应用」，在来源失权（撤销授权、停用或卸载）后按登记批查来源的连续卸载区间。两个入口都只认真实服务账号 Basic，要求 `token.introspect` 与 `client_credentials` 两项能力，且服务账号显式持有特权 scope `app.uninstall.prove`——经清单 `privilegedServiceScopes` 申请审批授予，不进清单默认授予，用户态 TDT 永远不会持有：

```
POST /api/v1/apps/installations/uninstall-proofs/bind
  Authorization: Basic base64(<托管方 clientId>:<secret>)
  body: { "tenant_id": "...", "source_token": "<来源当次服务 TDT>",
          "source_scope": "<本次托管业务 scope>", "retention_seconds": 2592000 }
→ 200 { ok: true, data: { tenantId, bindingId, listingKey, installationId, installationRevision, retentionSeconds } }

POST /api/v1/apps/installations/uninstall-proofs/query
  body: { "tenant_id": "...", "items": [{ "binding_id": "...", "listing_key": "..." }] }   // 1–100 项
→ 200 { ok: true, data: { tenantId, coveredThrough, items: [{ bindingId, listingKey, installationId, installationRevision, retentionSeconds, verdict, interval }] } }
```

登记要点：

- 业务 scope 属托管方自己的命名空间，且三项前提缺一即 403：① 来源 App 的服务账号显式获授该 scope（签票上限含它）；② 托管方平台 SA 持 `token.introspect`、`client_credentials` 与 `app.uninstall.prove`；③ 托管方自身安装的安装声明 scopes 含该 scope——新装随清单获得；已装租户在清单新增该 scope 获批时自动获得，租户管理员关闭过的须由其在应用配置里重新启用。
- `source_token` 用来源按上文 `/api/tokens/service` 签发的当次服务票（通常就是来源调用托管方时携带的那张）：门户当次自省核实 active service、租户匹配、azp 非空且非托管方自身、安装 ID 与代次齐备，不保存不记录该票。
- 登记幂等：同代同策略重复登记返回原 `bindingId`，锚点（登记时同租户同 key 已提交安装事件最大位置）不移动；重装加代次后的登记是新行，旧代登记不被覆盖。

批查要点：

- 只检查托管方当前身份与资格；来源已撤授权、停用或卸载不影响查已登记关系。无此绑定或登记元组与当前调用身份不符整批 403，不区分存在性。
- 登记期限为 1–2147483647 整数秒。批查不能重复 binding_id；按输入顺序核对完整响应与登记元组，不跨批拼接水位。只有完整批次的 `met` 可用于对应记录版本的条件清除，禁止按 key 批删。其余情况保留数据，实时取用资格另验。
- `verdict`：链完整且首个达到 `retention_seconds` 的闭段或按水位收口的未闭段为 `met`，未到为 `not_met`，事件链无法完整核证为 `unknown`（interval 为 null，不能当未卸载）。`interval` 形如 `{revision, uninstalledAt, reinstalledAt}`，未闭段 `reinstalledAt` 为 null，重装端点是开区间；登记绑定安装 ID 与代次，重装复用行加代次，满期后重装仍只证明过去那段。
- 门户主库回档时登记行可能在恢复隔离期被删除（见门户仓内的恢复手册 `docs/deploy/ckf2-recovery.md` §2），此时旧登记整批拒绝，重新登记从新锚点起算；服务不可达或超时（503）应复用原登记稍后重查，不要据此删除登记或断言未卸载。
- 两操作共用限流桶 `clientId:tenant_id:uninstall-proofs`（60 秒窗口每请求计 1）；请求/响应形状与错误码以门户 API 文档三语条目为准。

### 4.3 受限成员停用证明：登记与批查

获批托管方（如为成员保管个人数据的 App）可在成员正常使用时，凭该成员当次的用户票为每个托管对象登记该成员，之后按登记批查「登记以来该成员在本租户是否有单段连续停用满期」，据此决定是否清除。契约 `portal-member-disablement-proof-v1`。两个入口都只认真实服务账号 Basic，要求 `token.introspect` 与 `client_credentials` 两项能力，且服务账号显式持有特权 scope `member.disablement.prove`——经清单 `privilegedServiceScopes` 申请审批授予，不进清单默认授予，用户态 TDT 永远不会持有。它不含启停权，也不提供成员名单或事件流：

```
POST /api/v1/tenant/memberships/disablement-proofs/bind
  Authorization: Basic base64(<托管方 clientId>:<secret>)
  body: { "tenant_id": "...", "member_token": "<成员当次用户 TDT>",
          "binding_ref": "<托管方生成、不含个人信息>", "retention_seconds": 2592000 }
→ 200 { ok: true, data: { tenantId, bindingId, bindingRef, userId, retentionSeconds, boundAt } }

POST /api/v1/tenant/memberships/disablement-proofs/query
  body: { "tenant_id": "...", "items": [{ "binding_id": "...", "user_id": "..." }] }   // 1–100 项
→ 200 { ok: true, data: { tenantId, coveredThrough, items: [{ bindingId, bindingRef, userId, retentionSeconds, boundAt, verdict, interval }] } }
```

登记要点：

- `member_token` 是成员打开本 App 时宿主签给本 App 的用户 TDT（即前端经握手拿到、随请求带到后端的那张）。它的受众必须是本 App 在该租户的当前主安装；同租户其他安装签发的票（即使应用名相同）、过期或吊销的票、成员已停用或非本租户都回 403 `member_not_verified` / `member_not_active`。门户当次自省，不保存不记录该票。
- 登记对象是「租户 + 用户 ID」，只覆盖登记之后的历史；登记前已停用、此后一直没回来的成员没有证明，按无证明保留数据。存量托管对象在成员下次正常使用时补登记。
- `binding_ref` 匹配 `^[A-Za-z0-9._:-]{1,128}$`，区分大小写，每个托管对象一个。同一调用安装代次下同 ref 重登且用户、期限不变，返回原 `bindingId` 与原 `boundAt`（成员移除后重新加入再登记也一样）；用户或期限不同为 200 + `ok:false`、`error.code=CONFLICT`、`error.details.reason=binding_ref_conflict`。重建托管对象必须换新 ref。

批查要点：

- 逐项必须是本租户、本服务账号、本 App 当前安装代次的登记，且 `user_id` 与登记一致；任一不符或无此登记整批 403，不区分是哪一项。
- 计时单段、不累加：每次停用开启一段；恢复，或同一用户重新加入同一租户，结束该段。移除不结束段，只记 `removedAt`。首段满足「结束时刻（未结束取水位）− `disabledAt` ≥ `retention_seconds`」即 `met`（恰好等于也算），满期后恢复仍是 `met` 并带 `enabledAt`。链完整而无段满期为 `not_met`，有未结束的段时附该段（`enabledAt:null`）。事件缺号、时间越界或与当前成员状态不符为 `unknown`（`interval:null`）。
- `interval` 形如 `{disabledAt, enabledAt, removedAt}`，时间为 UTC 微秒。用户全局禁用、租户停用、失去席位、本 App 卸载、目录中查不到都不开启或结束一段；同名同邮箱但用户 ID 不同、或同一用户在别的租户加入都不算恢复。
- 时间是门户数据库持该租户成员事件锁时的取样，不是事务提交时刻：事件时间不晚于其提交，整批共用的 `coveredThrough` 晚于本批能看到的全部事件。
- 只认完整批次里的 `met`，且只用于该登记对应的托管对象；`not_met`、`unknown`、超时、503、旧门户 404、`ok:false` 都不是证明，保留数据，恢复后重新查询，不能用上次结果加本地时间推算满期。
- 本 App 重装（代次变化）、该服务账号被撤销 `member.disablement.prove`（门户同事务删除它的全部登记，重新获批也不找回）、租户删除或门户主库回档（见门户仓内恢复手册 `docs/deploy/ckf2-recovery.md` §2）后，旧登记查询 403，按无证明保留数据，成员下次使用时重新登记。服务账号临时停用或轮换密钥不删除登记。
- 两操作共用限流桶 `clientId:tenant_id:member-disablement-proofs`（60 秒窗口每请求计 1）；请求/响应形状与错误码以门户 API 文档三语条目为准。

### 4.4 按租户查询本 App 的自助服务账号

租户管理员可在门户「服务账号」页为已安装的 App 创建服务账号，供脚本、CI 或 Agent 使用。App 要在自己的界面里把资源授权给某个账号时，由后端查这份名单，不需要用户会话，也不必等账号先来调用一次。

**接入前**：

1. 清单保留 `serviceAccount`，并在 `privilegedServiceScopes` 申请 `{ "scope": "app.service_accounts.read", "reason": "<用途>" }`，由平台审批后授予。它只能读名单，不含账号管理权，也不读取密钥；声明不等于获授，未获授时查询回 403 `scope_not_granted`。
2. 业务用途另放清单 `scopes`（如 `<listingKey>.service`），并在该租户的安装中启用，管理员建账号时才选得到。只写在 `serviceScopes` 里不会出现在账号的可选用途中。

```
POST /api/v1/service-accounts/query
  Authorization: Basic base64(<本 App 平台服务账号 clientId>:<secret>)
  Content-Type: application/json
  body: { "tenant_id": "..." }                    // 只接受这一个字段
→ 200 { ok: true, data: { tenantId, observedAt, items: [{ id, clientId, name, status, scopes }] } }
```

使用要点：

- 只返回该租户自助创建、绑定本 App 的账号，一次给全，无分页，按创建时间升序。平台代建的账号不列入。`items: []` 只表示没有账号。
- 按 `tenantId + id` 保存授权对象。`id` 等于该账号凭证自省的 `principal_id`，改名、轮换密钥、停用再启用都不变；删除后同名重建是新 `id`，不得继承旧授权。`name` 可以重复，界面上同时显示 `clientId`，与管理员核对同一个账号。
- `status` 为 `active` / `disabled`，停用的账号仍在名单里，`scopes` 为空。`scopes` 是账号此刻新签一张不指定 scope 的服务票所含的权限，随本 App 在该租户启用的权限收窄；单把访问密钥或已签的窄票可能更少。
- 展示可以短缓存，不要在陈旧结果上续期；确认新增授权时跳过缓存重查，账号不在、停用或缺少业务用途就不授权。
- 名单不是准入凭据。实际取用时仍须自省当次凭证，确认 `kind: "service"`、租户、本 App 和业务 scope，再查自己的授权记录。
- 只有合格查询成功且某个 `id` 不在 `items` 里，才能判定该账号已删除。401、403、429、503、网络错误和旧门户 404 都只是「暂时无法确认」：不新增授权，已有授权保留并标明状态未知。429 按 `error.details.retryAfter` 秒退避；403 看 `error.details.reason`（如 `caller_not_installed`、`caller_disabled`、`tenant_not_allowed`）。
- 按调用账号 + 租户独立限流，60 秒窗口每次合格请求计 1；请求/响应形状与错误码以门户 API 文档三语条目为准。

### 4.5 让其他应用在后台调用你

你的 App 有些动作只给其他应用的后端用，不该出现在成员的授权屏上，也不该由租户自建的服务账号持有。把这类权限写进 `providedServiceScopes`：调用方按名申请，平台逐条审批，再由每个租户的管理员决定是否启用。

**提供方**的清单（示例 `listingKey` 为 `my-app`）：

```json
{
  "providedServiceScopes": {
    "my_app.run_action": {
      "zh-CN": "代表调用它的应用执行已发布的动作",
      "zh-TW": "代表呼叫它的應用執行已發布的動作",
      "en": "Run published actions on behalf of the calling app"
    }
  }
}
```

- 名称须是本 App 命名空间内的具体权限，不能用通配符。三种语言都必填，平台审批人和租户管理员看到的就是这段文字，写清对方能做什么。
- 省略该字段保留现状，提交对象整份替换，`{}` 撤回全部，`null` 会被拒。新增、撤回和改文案都要平台审批。
- 你的端点照常执行四道闸：接受 `kind: "service"`，按令牌里的 `scopes` 判断，用 `azp` 识别是哪个应用在调用，按 `tenant_id` 隔离数据。

**调用方**在自己的清单里申请，不需要因此声明 `dependencies` 或 `exchangeTargets`，也不会连带安装提供方：

```json
{ "serviceScopes": ["my_app.run_action"] }
```

**先后顺序**：提供方的声明先获批，调用方再提交。提供方还没登记，或没有声明这个名称时，调用方的提案在提交时就被拒（`VALIDATION_FAILED`）。例外：双方已有依赖或交换关系，且提供方从未用过这个字段，仍按原规则通过，提供方日后声明时再转为由租户启用。待审期间提供方改了文案，调用方的提案会转回待审，需要重新批准。

**什么时候能拿到**：

| 租户的情况 | 结果 |
| --- | --- |
| 声明获批后才新装提供方 | 默认启用。从应用市场安装时，确认页会列出来；`service` 型由平台管理员在租户的「可用应用」里勾选安装，没有这一页 |
| 声明获批前已装提供方 | 不自动启用。管理员在「应用管理 › 配置 › 权限」的「允许其他应用在后台使用」里逐项打开，列表和配置页会提示还有几项待决定；在市场里更新该应用则启用全部未被关闭过的项（`service` 型不在市场里，只用前一种） |
| 管理员关闭某一项、停用或卸载提供方，或提供方撤回声明 | 新票不再包含它；已签出的票仍然有效，但自省结果里不再有它（受资源端自省缓存影响，不是即时） |
| 提供方撤回后又重新声明 | 已装租户须重新启用 |

调用方每次按返回的 `scope` 判断能不能调用。只申请了这一项而租户没启用时，签票仍返回 `ok: true`，`scope` 是空字符串：应提示租户管理员去启用，不要重试或换账号。提供方没启用不影响调用方安装和其他功能。

**谁能持有**：只有平台代建、绑定了另一个应用的服务账号。提供方自己的账号、没有绑定应用的账号和租户自助账号都不行。成员的令牌也永远不会带它。

**第一次使用 `providedServiceScopes` 前先核对**：

1. **列全只给后台使用的权限。** 声明后，其他应用不能再新申请你没列出、也不在 `scopes` 里的权限；已持有的不受影响，仍能发版。
2. **列出的权限会立即收窄现有调用方。** 已经持有它的应用，改为在租户启用后才能使用；存量租户默认未启用，所以先和调用方约好时间，批准后请租户管理员尽快启用。
3. **同一名称只能有一种用途。** 已在 `scopes` 里的成员权限不能同时列在这里。要改用途须分两版发布：先发一版从 `scopes` 移除，获批生效后再发一版声明。反向同理，并且要等其他应用的服务账号不再持有它。成员和后台都要用的动作，用两个名称。

### 4.6 查询哪些租户启用了本 App

平台级管理页常要先选一个租户再写数据。后端用下面的接口选取和核验，不要自己维护安装副本，也不要凭「本库里有这个租户的数据」判断：刚安装、还没打开过的租户在你的库里没有记录，停用的租户却还有。

在 `privilegedServiceScopes` 申请 `{ "scope": "app.installed_tenants.read", "reason": "<用途>" }`，审批后授予。

```
POST /api/v1/apps/installations/tenants/query
  Authorization: Basic base64(<本 App 平台服务账号 clientId>:<secret>)
  Content-Type: application/json

  选取：{ "q": "示例", "limit": 20, "cursor": "<上一页的 nextCursor>" }   // 三项都可省略
  核验：{ "tenant_ids": ["<uuid>", …] }                                  // 1–200 个，不能与选取字段混用
→ 200 { ok: true, data: { observedAt, items: [{ tenantId, name, slug }], nextCursor } }
```

- 应用身份只取自调用账号，查不到其他应用的租户。只返回已启用、在该账号访问范围内、且本 App 主安装恰有一条启用的租户，也就是此刻能为它签服务票的租户。
- 选取按 `slug` 升序分页，`q` 匹配名称或标识，最长 100 字符；`nextCursor` 为 `null` 表示没有下一页。核验一次返回全部合格的租户。
- **写入前必须再核验一次。** 选完之后租户可能停用了你的 App；核验结果里没有这个 ID 就拒绝写入，接口不说明原因。核验结果不要缓存。
- 这个接口只回答「哪些租户可选」，不判断操作人。跨租户写入还要自省用户令牌并确认 `isPlatformAdmin === true`。用户令牌来自承载管理页的前端；你的 App 没有前端时，由承载页面的那个 App 以当前用户身份[交换](app-exchange.md)后调用你。
- 401、403、429、503、网络错误和旧门户 404 都表示「暂时无法确认」，不能当作没有租户，也不能放行写入。403 看 `error.details.reason`，429 按 `error.details.retryAfter` 秒退避。按调用账号限流，60 秒窗口每次合格请求计 1。

## 5. 宿主代理与管理控制面

`sdk.callService` 不替代后端四道闸。管理配置优先使用 [配置分层](config-placement.md) 中的 `adminPages` / `tenantConfig`；旧 files-token / llm-gateway-token 等按 App 签票端点只供既有配置页，不作为新 App 模板。

## 6. 用户 TDT 撤销（四把钥匙）

用户票校验比对四个版本维度，任一 bump 旧令牌立即失效。应用与授权两个计数器按租户分开，一个租户的操作不影响其他租户：

| 维度 | 触发 | 影响面 |
| --- | --- | --- |
| jti 黑名单 | `POST /oauth/revoke` | 单个 TDT |
| (租户, 应用) version | 该租户停用/卸载应用、轮换/吊销 Secret | 该租户内该应用的全部 TDT |
| user version | 管理员停用/移除用户、角色或授予变更、席位回收、密码或其他凭据变更 | 该用户全部应用 TDT |
| (租户, 用户, 应用) version | 用户撤销该应用授权 | 该用户在该租户对该应用的 TDT |

所以角色/授予变更后旧用户票会被资源端判 401：经 `sdk.callService` 的请求由宿主换新票重试一次；自己持票调后端的 App 收到 401 应重新取票，不要当成登录失效。

服务态按服务账号版本与租户策略处理，不能套用户版本表。自省缓存与端到端撤销预算以 [集成契约](integration-contract.md) 为准；敏感操作可用严格自省。

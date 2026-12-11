# 门户成员的原生客户端（iOS / Android / 桌面）接入

> 本文是可在 App 仓库独立使用的契约参考；能力以目标平台已发布版本和管理员配置为准。
> `<portal-origin>` 指门户公开源（与 `PORTAL_BASE_URL` 相同，客户端用）；`<API_BASE_URL>` 是后端拿到的
> 内部门户 API 地址（服务端调用用）；`<key>` 指你的 listingKey。

客户端登录部分只讲门户成员 `kind=user`。顾客、学生等 `kind=enduser` 使用独立的
[终端用户认证协议](end-user-auth.md)，不能套用下面的成员 OAuth、席位、角色或推送设备接口。§4 的查询、协同退出与安装事件流由 App 后端调用，不需要成员登录。

原生客户端是**你这个 App 的另一种前端**：它拿到的是和 iframe 前端同一种用户态 TDT，打你
后端的 `/svc/<key>/…`，后端照常走四道闸（[integration-contract.md](integration-contract.md) §3）。
区别只在**令牌怎么到手**：iframe 由宿主注入，原生客户端自己走 OAuth。有后端的独立 Web 站点
（持有 App Secret 的机密客户端）读 [Web OAuth](web-oauth.md)。

## 0. 速答

| 问题 | 结论 |
| --- | --- |
| 推荐哪种登录方式？ | **授权码 + PKCE（S256），在系统浏览器里完成**，`publicClient: true`，不带任何密钥。这是本文门户成员的原生登录路径 |
| 用户长期凭证能当设备凭证吗？ | **不能**。它是绑定「租户 + 用户 + 目标 App」的 bearer 密钥，没有设备绑定，换不出 TDT / 刷新令牌，资源端默认拒收。设备上的用户用授权码登录；无人值守设备用服务账号 |
| 用户被移出 / 停用后 60 秒内失效？ | **成立，前提是后端按契约逐请求自省**（SDK 正缓存上限 55 s）。刷新令牌在下一次刷新时被拒并作废，所以客户端以后端 401 为准（§3） |
| 有不依赖用户登录的成员查询 / 事件推送吗？ | **查询有，成员事件推送没有**。服务账号可逐租户列在职成员、实时查单个成员状态；门户不推送成员加入/移出/停用事件（§4） |

## 1. 登录：授权码 + PKCE

### 1.1 manifest 声明（治理档，首次与每次改动都进「发布审核」）

```jsonc
"publicClient": true,
"redirectUrls": ["https://app.example.com/oauth/callback", "com.example.app:/oauth/callback"]
```

- `publicClient: true` ⇒ 授权端**强制** PKCE，客户端不持有、也不需要 App Secret。**别把 App Secret 打进 IPA/APK/安装包**。
- `redirectUrls` 是**逐字精确匹配**：不允许通配符、fragment、URL 内用户名口令；`http:` 只允许
  `localhost` / `127.0.0.1` / `[::1]`。可用 https（Universal Link / App Link，**优先**，域名归属可证明）
  或自定义 scheme。桌面端回环回调要登记**固定端口**——不支持「任意端口」匹配。
- TDT 有效期、是否允许刷新、刷新令牌有效期**不是 manifest 字段**，由平台/租户管理员按 App 配置
  （缺省：TDT 3600 s、允许刷新、刷新令牌 30 天）。客户端一律读响应里的 `expires_in`，别写死。

### 1.2 流程

```
① 系统浏览器打开
GET <portal-origin>/oauth/authorize
    ?response_type=code&client_id=<key>&redirect_uri=<已登记回调>
    &code_challenge=<BASE64URL(SHA256(verifier))>&code_challenge_method=S256
    &state=<随机值>[&scope=<空格分隔，只能收窄>]
→ 302 <redirect_uri>?code=…&state=…          # 未登录先走门户登录（含 2FA / SSO），再回到这里

② 换令牌（表单编码）
POST <portal-origin>/oauth/token
    grant_type=authorization_code&code=…&redirect_uri=<同上>&client_id=<key>&code_verifier=…
→ { "access_token", "token_type": "Bearer", "expires_in", "scope", "refresh_token"? }   # 管理员关了刷新则无 refresh_token

③ 刷新
POST <portal-origin>/oauth/token
    grant_type=refresh_token&refresh_token=…&client_id=<key>
→ 同上，带一枚新的 refresh_token

④ 调自己的后端
Authorization: Bearer <access_token>  →  <portal-origin>/svc/<key>/…
```

硬规则：

- **必须用系统浏览器**（iOS `ASWebAuthenticationSession`、Android Custom Tabs、桌面默认浏览器），
  不用内嵌 WebView：登录依赖门户会话 Cookie 与 2FA/SSO 页面，WebView 里既拿不到已有会话，也违背
  公开客户端的安全前提。
- **租户 = 浏览器里门户会话当前所在的租户**，授权端没有租户参数。多租户用户要先在门户切换租户再
  授权；客户端「切换租户」= 重新走一次 ①②。当前租户以后端自省得到的 `tenant_id` 为准。
- `code` 一次性、60 s 内有效；**校验回来的 `state`** 与发起时一致。授权端没有额外同意屏，同意在
  ② 兑换时记录。
- 错误分两类：`client_id` 不存在或 `redirect_uri` 未登记 ⇒ **停在门户错误页、不会跳回 App**（防止
  把错误带到未登记地址）；其余可恢复错误跳回 `redirect_uri?error=<code>&state=…`。
  `/oauth/token` 失败返回 `{ "ok": false, "error": { "code" } }`，**按响应体判，不能只看 HTTP 状态**。
  常见码：`INVALID_GRANT`（code / verifier / redirect_uri / client_id 不符、令牌已用过、用户已撤销该 App
  的授权，或成员 / 用户 / 租户已停用）、
  `SEAT_REQUIRED`（席位制 App 未分配席位）、`APP_DISABLED`、`GRANT_NOT_ALLOWED`（管理员关了刷新）。

### 1.3 刷新令牌：轮换、单飞、本地保管

- **每次刷新都轮换**：旧 `refresh_token` 立即作废，**被拒的那次同样会消耗掉它**。
- **重复使用 = 整次登录作废**：一枚令牌被用掉 30 秒后又被出示，门户按泄露处理，连同它之后轮换出的
  最新令牌一起吊销（这样被盗的令牌会在真客户端下一次刷新时失效）。30 秒内的重复出示（自己的并发
  刷新、网络重试）只拒绝这一次，不连累已经换到新令牌的那个请求。所以：
  - 同一账号的刷新必须**单飞**（全进程一把锁，并发请求等同一次刷新结果）；没做到时，输掉的那次会
    拿到 `INVALID_GRANT`，此时应重读本地存储里的新令牌，而不是直接退出。
  - 先把新 `refresh_token` **原子落盘**，再使用新 `access_token`；响应丢失（断网、进程被杀）后旧令牌
    已不可用，只能重新登录——把这当成正常分支处理。
- 刷新窗口是**滑动**的：每次刷新都重置为完整有效期，长期活跃的设备不会被强制重登。
- `refresh_token` 放 Keychain / Android Keystore 支撑的加密存储；`access_token` 放内存即可。
- **退出登录**：先吊销刷新令牌，再删本地全部令牌并注销 §1.4 登记的推送设备：

  ```
  POST <portal-origin>/oauth/revoke
       Content-Type: application/x-www-form-urlencoded
       token=<refresh_token>&client_id=<key>
  → { "revoked": true }
  ```

  只需 `client_id`，不带密钥；作废的是这次登录的整条刷新链。令牌已失效或不存在同样返回
  `revoked: true`，可放心重试；`client_id` 与令牌不符返回 `INVALID_GRANT`。`access_token` 公开客户端
  撤不掉，丢弃即可，剩余有效期内仍能用。需要清掉浏览器里的门户会话时，再引导用户在门户退出。
- **丢失设备**：用户在门户「已授权应用」里撤销该 App，当前租户里该用户这个 App 的全部刷新链、未兑换的
  授权码和 TDT 立即作废（所有设备一起下线，重新登录即可）；管理员停用成员同样生效（§3）。

### 1.4 推送设备登记

APNs / FCM 推送令牌登记在门户，**不要自建设备表**（所有原生 App 共用一张，推送凭据集中在平台）：

```
POST   <portal-origin>/api/me/devices     Bearer <用户 TDT>
       { "platform": "ios"|"android", "provider": "apns"|"fcm", "token", "appKey": "<key>", "appVersion"?, "locale"? }
GET    <portal-origin>/api/me/devices
DELETE <portal-origin>/api/me/devices/:id   # 退出登录时调
```

响应不回显推送令牌。推送能否送达取决于本环境平台是否已配置对应的 APNs / FCM 渠道，接入前与平台确认。

## 2. 设备凭证：别拿用户长期凭证顶

门户的**用户长期凭证**（`xuak_` 前缀，用户在门户个人资料的「用户凭证」页或经 App 委托签发）是为 CLI、MCP、
个人自动化这类**机器入口**设计的。接入时使用 [CLI 与用户访问密钥契约](cli-user-keys.md) 的受审 `cliAccess` 声明和标准绑定协议：

- 绑定**租户 + 用户 + 目标 App**，是纯 bearer 密钥：没有设备字段、没有持有证明，谁拿到谁能用；
- **换不出** TDT 或刷新令牌，不能顶替登录；
- 资源端 SDK **默认只收** `tdt` / `service_access_key`，只有显式开放的机器入口才接收
  `user_access_key`，且必须逐请求按 `credentialId` 核对本 App 自己的绑定记录。

所以按「谁在用这台设备」二选一：

| 场景 | 用什么 | 说明 |
| --- | --- | --- |
| **人在设备上用 App**（手机、平板、桌面客户端） | §1 授权码 + PKCE | 每次安装各有一条独立的刷新链，天然按设备区分；身份、席位、ACL 与 Web 端完全一致 |
| **无人值守设备**（采集器、kiosk、网关、IoT） | **服务账号** | 租户管理员在门户 `/admin/service-accounts` 自助创建，`xsak_` 长期密钥直接 Bearer，或 clientId + secret 换服务态 TDT。令牌 `kind:"service"`、无 `user_id`，只按 scope 授权；可选 scope 只来自你 manifest 的 `scopes`（见 [integration-contract.md §3.1](integration-contract.md)） |

**不要**让用户长期凭证冒充设备身份，也不要让服务账号冒充某个用户——前者绕开设备边界，后者绕开
成员资格、席位与 ACL。

## 3. 停用 / 移出后多快失效

成员被停用、移出，或租户被停用后，门户**自省**对这位用户的 TDT 与用户长期凭证**立即**返回
`active:false`：每次自省都实时查成员、用户、租户状态与 App 安装状态，门户侧不缓存用户结果。成员
停用 / 移出还会同时作废该用户已签出 TDT 的版本号与门户会话。

剩下的延迟全在**你的后端缓存**里，这就是 60 秒预算的构成：

| 你的后端 | 最坏延迟 |
| --- | --- |
| 用 `@xgent/portal-server-sdk` 且传了 `cache` 适配器（默认配置） | 30 s（正缓存默认值） |
| 用 SDK 但不传 `cache` | 约 0（不做正缓存；同一令牌的并发请求仍共享一次在途自省，可能拿到停用前刚发出的那次结果） |
| 调大 `positiveCacheMs` | 上限 55 s（SDK 强制截断；加门户 5 s 配置缓存，总预算 60 s） |
| `strictIntrospection: true` | 0（每个请求独立自省，不缓存也不合并在途请求，敏感写操作用这个） |
| 其他语言自实现 | 按 [integration-contract.md](integration-contract.md) §3 「到期与缓存」实现即同上 |

**保证成立的前提**（任何一条不满足，60 s 都不成立）：

1. **每个请求都经自省**，正缓存 ≤ 55 s。本地验签、只看 `exp`、或用 TDT 换一个自建长会话 ⇒ 延迟变成
   TDT 剩余寿命（缺省 1 h，最长 24 h）。
2. 客户端以**后端返回 401（`active:false`）**为「已失去权限」的首要信号；刷新结果要等 TDT 到期才看得到。

**不在 60 秒保证里的**：

- **成员停用不会主动吊销刷新令牌**，只在下一次被使用时拦下：成员停用 / 移出、用户停用或租户停用期间，
  `/oauth/token` 的授权码兑换与刷新都返回 `INVALID_GRANT`，**所出示的那枚刷新令牌随之作废**，
  之后成员恢复也不会复活它。停用期间从没刷新过的链，在成员恢复后照常可用。
  客户端处理：刷新返回 `INVALID_GRANT`，或后端返回 401（`active:false`）⇒ 视为已退出，清本地令牌并
  回到登录页。两者都要处理：TDT 没到期之前客户端不会去刷新，最先看到的通常是后端的 401。
- 用户创建的**服务账号 / `xsak_`** 不随成员停用失效：它们属于租户，不属于个人，需要管理员单独处置。

## 4. 不依赖用户登录的服务端能力

### 4.1 成员查询 ✅

服务账号在 manifest 的 `serviceScopes` 里声明 `directory.read`（治理档，审批后授予；租户自助建的服务
账号勾不到这类平台基础 scope）：

```
POST <API_BASE_URL>/api/tokens/service              # 每个租户各换一枚，令牌钉死在该租户
     Authorization: Basic base64(<saClientId>:<saSecret>)
     grant_type=client_credentials&tenant_id=<租户 UUID>&scope=directory.read
GET  <API_BASE_URL>/api/v1/directory/users           Bearer <服务态 TDT>
→ { "users": [{ "id", "name", "role", "email"?, "seat"? }] }
```

- 只返回**在职**成员（成员与用户状态均 active），停用/移出的人直接不在列表里；`email` 需另加
  `directory.email.read`；席位制 App 附带 `seat`。加 `?appAccess=caller` 附带每人 `canUseApp`。
- 目前**没有**分页、增量（`updatedSince`）和按 id 查询。

查**单个用户此刻**的状态，用服务账号 Basic 认证（与自省同一把凭证）调：

```
POST <API_BASE_URL>/api/v1/acl/check
     Authorization: Basic base64(<saClientId>:<saSecret>)
     { "tenant_id", "user_id", "listing_key": "<key>", "pids"?: [...] }
→ { "membershipActive", "role", "bypass", "seatHeld", "appInstalled", "plan", "results" }
```

`membershipActive:false` 即不在职。**有副作用的动作之前现查、不缓存**。只能查本服务账号够得着的
租户：归属租户与租户白名单之内，且你的 App 在该租户**有安装记录**（停用、卸载过的也算，此时
`appInstalled:false`）；否则返回 `TENANT_NOT_ALLOWED`。

### 4.2 事件推送 ❌（成员事件）

门户**不推送**成员加入、移出、停用事件。租户管理员配置的 App webhook 事件仅 `app.enabled` / `app.disabled` / `app.uninstalled` / `consent.granted` / `consent.revoked`，没有 `app.installed` webhook。它**无签名、不重试、5 s 超时、payload 不含租户 id**，只能当提示，不能据此做授权或历史判定；安装变化读 [安装事件流](#44-app-安装事件流)。平台业务事件总线由 App 发布、App 订阅，门户不往里发成员事实。

#### 4.2.1 协同退出（拉取式卸载）

只有卸载前需要 App 冻结新增业务并结清责任时，才在 `app.manifest.json` 声明 `"lifecycle": { "protocolVersion": 1, "uninstall": "coordinated" }`，经发布审批生效。已纳入协同退出的安装不能因撤回声明解除保护；直接卸载会回 `APP_EXIT_REQUIRED`，停用仍可按普通路径执行。仅用安装代次或读事件流不需要这项声明。

App 后端经 `privilegedServiceScopes` 申请 `app.lifecycle.manage`，审批授予后按以下顺序处理；平台不为协同退出回调 App 的 URL：

1. **发现租户**：`POST /api/app-lifecycle/pending-tenants`，`Authorization: Basic base64(<clientId>:<secret>)`，JSON `{ cursor?, limit? }`（默认 500，最大 2000）。响应 `data: { listingKey, tenantIds, nextCursor }`，受服务账号租户策略约束。带 `nextCursor` 翻页直到为 `null`，下一轮从头扫。它能发现本地还没有业务记录的租户，不返回操作明细。
2. **列出并认领**：按租户[换服务态 TDT](service-tokens.md#4-服务账号m2m)，确认返回 scope 含 `app.lifecycle.manage`，以下三个 `/api/v1` 端点用 `Authorization: Bearer <服务态 TDT>`，租户与 App 由票决定。`GET /api/v1/app-lifecycle/operations?limit=…&cursor=…` 返回 `data: { items, nextCursor }`（每页 1–200，默认 50），含未终结和已终结但未 ack 的操作。对待处理操作调用 `POST /api/v1/app-lifecycle/operations/:id/claim`，JSON `{ expectedRevision, installationRevision? }`，`expectedRevision` 取操作的 `revision`。响应 `data: { operation, receiptToken, receiptExpiresAt }`；先持久保存回执凭据（有效 30 天）。回包丢失时，在 `committing` 前用最新 `revision` 重新认领，旧凭据随之作废；已终局也不能认领。
3. **冻结并回报**：App 在自己的库里持久化该操作的冻结编号，挡住新增承诺，然后 `POST /api/v1/app-lifecycle/operations/:id/report`，JSON `{ reportRevision, fenceRef, phase, responsibilities?, installationRevision? }`，返回更新后的操作。`reportRevision` 必须递增，`fenceRef` 不可换；`phase` 可报 `draining`、`blocked`、`ready`，或在管理员请求取消并解除原冻结后报 `cancelled`。责任摘要的字段和校验见门户在线 `/admin/api-docs` 的 `/report`；`ready` 要求未结责任归零且回执凭据仍有效，冻结不能靠超时解除。`app.lifecycle.manage` 不含卸载权，只有管理员能发起和最终提交。
4. **确认终局**：用已持久保存的凭据轮询 `GET /api/public/app-exit-receipts/:id`，`Authorization: XGent-Exit-Receipt <receiptToken>`，不需要服务票，卸载后也能读。`data` 含 `id`、`appKey`、`installationRevision`、`phase`、`finalizedAt`、`acknowledged`。处理 `completed` 或 `cancelled` 后，用同一凭据 `POST /api/public/app-exit-receipts/:id/ack`；成功返回 `acknowledged: true`。ack 只确认收到，不阻塞卸载完成，重装也不等 ack；有未终结的操作时重装返回 `APP_EXIT_CONFLICT`。

### 4.3 推荐组合

| 需求 | 做法 |
| --- | --- |
| 用户请求的实时授权 | 每请求自省（§3），这就是唯一权威 |
| 后台任务要对某人做事（推送、定时任务、代发通知） | 动作前 `acl/check` 现查该用户 |
| 清理离职者在本 App 的数据 | 逐租户定期拉 `directory/users` 与本地出现过的 user id 比对；**只用来清理，不把通讯录镜像进自己库**当选人数据源（选人用门户的选人组件） |

### 4.4 App 安装事件流

App 后端用绑定自己 listingKey 的服务账号直接请求门户 API，**不先换租户服务票**。服务账号须具备 `client_credentials` 能力并显式配置租户访问策略；`app.lifecycle.manage` 通过清单 `privilegedServiceScopes` 申请，经审批授予。接口只返回该账号所属 App、有效租户范围内的事件：`allowlist` 限名单内，账号若绑定到单一租户，还要与该租户取交集。不按当前是否启用或是否能签票过滤，已停用、卸载租户的事件仍可读。

```text
POST <API_BASE_URL>/api/app-lifecycle/installation-events
  Authorization: Basic base64(<clientId>:<secret>)
  Content-Type: application/json
  body: { cursor?: string, limit?: number }   # 首次传 {}；limit 为 1–500 的整数，默认 200
→ 200 { ok: true, data: {
    listingKey,
    events: [{ position, tenantId, installationId, installationRevision, event, effectiveAt }],
    nextCursor, hasMore, coveredThrough
  } }
```

缺 Basic 返回 HTTP 401 `UNAUTHENTICATED`；服务账号验证失败沿用既有业务错误（如 `SERVICE_ACCOUNT_NOT_FOUND`、`SECRET_INVALID`、账号停用时的 `CAPABILITY_NOT_GRANTED`）；凭证验证通过但账号无归属 App、无 `client_credentials` 能力或未授 `app.lifecycle.manage` 时返回 HTTP 403 `FORBIDDEN`。游标与当前调用范围不符返回 HTTP 200 + `VALIDATION_FAILED`。

- **事件**：`installed`（首次安装或重装）、`enabled`、`disabled`、`uninstalled`。只记录市场主安装；租户自建同名 App、非市场来源的历史安装和伴随客户端不在流中；租户强删不记事件。`installationId` 和 `installationRevision` 对应[服务票自省的安装标识](service-tokens.md#41-用安装代次使旧链接失效)。
- **位置与时间**：按提交后的事件位置升序返回；`position` 是文本，每条事件只占一个位置，之后可见的事件不会插入旧位置。`effectiveAt` 是状态写入数据库、取得事件锁后记录的 UTC 时刻，精确到微秒；不是事务起点，也不是调用方收到响应的时间。事件提交后才可读；时间随位置单调不减（以数据库时钟不回拨为前提）。
- **翻页与重试**：`nextCursor` 当作不透明字符串。非空页用本页末事件作续读点；空页原样返回请求的游标（没传则为 `null`），不推进。先按返回顺序处理事件并以 `position` 幂等去重，再用 `nextCursor` 继续拉到 `hasMore: false`，保存检查点供下次轮询。旧检查点重试会重放后续事件，不保证端到端恰好一次。游标绑定 App 与租户范围；白名单变化使旧游标返回 `VALIDATION_FAILED`，此时不带游标从头读，按 `position` 去重，并重新取得当前范围的覆盖时点。
- **覆盖时点**：非末页 `coveredThrough` 为 `null`；末页（含空页）返回门户 UTC 时刻，精确到微秒。从同一检查点一路读到末页，加上已处理到检查点的历史，调用范围内 `effectiveAt ≤ coveredThrough` 的所有事件均已返回，此后不会再补出这些时刻的事件。空轮询也能推进覆盖时点，不改变游标。流从平台迁移上线后记账，不回填；没有足够事件确定状态的历史区间仍是未知，不能用当前签票状态反推区间起止。

**判定定时动作是否到点于停用期间**：以门户提供的 `scheduledFor` 为时刻 `t`。先拉到末页并确认 `coveredThrough ≥ t`；不足就继续轮询，不能据此发出或判定取消。再找该租户 `effectiveAt ≤ t` 的最后一条事件（时间相同时按位置顺序）：`disabled` / `uninstalled` 表示当时不可运行，`installed` / `enabled` 表示当时启用。没有足够历史就保持未知；不要用 App 主机时钟或 webhook 到达时间替代门户时间。重新启用后的任务重建见 [Scheduler](open-api-and-extensions.md#5-计划任务scheduler)。

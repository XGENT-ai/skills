# 跨应用调用（令牌交换）布线与排错

App A 代表用户调 App B = 拿一个 `aud=B` 的 TDT，走 OAuth Token Exchange，**严格不可提权**。
本文可直接在 App 自己的仓库使用；声明写入 `app.manifest.json`，平台授权由管理员处理。`/apps/<key>/` 是线上 URL 路径。

> **本文件读法**：先读「模型一页纸」对齐五件事，再读末尾「红线」避免踩坑；中间章节是按需的——布线时读「布线新链路」，写发起方时读「交换请求 / 发起方实现」，调不通时直接看「排错决策树」。每节都不长，且彼此独立。

## 模型一页纸（动手前先对齐这五件事）

放行 = **同时**满足：

1. A→B 授权关系存在（`app_exchange_grants`）；
2. B `allowExchange = true`；
3. A ∈ B 的 `exchangeWhitelist`；
4. 用户已同意"A 代表我访问 B"（`exchange_consents`，服务端交换不带会话，consent 必须**事先**记录）；
5. 结果 scope = A 与 B 当前 scopes 的交集 ∩ 来源上界（见下表）∩ 本次请求上界（若提供），且须被第 4 条的同意完整覆盖。**发起方 A 的清单必须把 B 命名空间 scope 声明进自己的 `scopes`**（且 B ∈ A 的 `exchangeTargets`）。

来源上界取决于 A 的入站票从哪来、用户有没有直接授权过 A：

| A 的入站票 | 用户直接授权过 A | 没有直接授权过 A |
| --- | --- | --- |
| 上游 App 经交换换来，A 是 `service` 型 | 入站票当前有效的 scopes ∩ 直接授权 | 入站票当前有效的 scopes |
| 上游 App 经交换换来，A 有自己的页面 | 直接授权（可以比入站票宽） | 入站票当前有效的 scopes |
| 门户直接签给 A | 直接授权 | 不签发，`CONSENT_REQUIRED` |

- 「当前有效」按自省口径计算：上游 App 的某项权限被收回后，旧入站票的票面仍写着它，也换不出来。
- `service` 型 App 没有自己的入口，用户只需同意「上游 → A」和「A → B」。**上游 App 要把 B 命名空间 scope 也声明进自己的 `scopes`**，A 才换得到。
- A、B 都须是租户内的主安装；同一 App 有伴随客户端或重复安装时，非主安装行返回 `EXCHANGE_NOT_ALLOWED`。
- 换出的票按同一组条件自省：同意、grant、白名单、A 的状态或席位任一失去即失效。

被调方 B 看到的：`kind:"user"`、有 `user_id`、`azp` = A（出处归因）；B 照常四道闸鉴权、**无需改代码**。

## 交换请求

```
POST {PORTAL}/oauth/token
  grant_type    = urn:ietf:params:oauth:grant-type:token-exchange
  subject_token = <A 的当前入站 TDT>
  audience      = <B 的 appKey>
  client_id     = <A 的 appKey>        # 必须等于 subject_token.aud
  client_secret = <A 的 App Secret>
  scope         = <空白分隔的请求 scopes> # 可选，仅收窄
→ { access_token: <aud=B 的 TDT>, scope, expires_in }
```

产物是**用户态** TDT（有 `user_id`），且带 `azp = A`（发起方，B 侧自省可见，用于出处归因）。A 在该租户的令牌策略须允许 `token_exchange`（应用配置里的 `allowedGrants`，缺省全开，清单不能声明），否则 `GRANT_NOT_ALLOWED`。

宿主代理入口 `POST /api/tokens/exchange-service` 使用 `{ sourceAppKey, targetAppKey, scopes?: string[] }`，同样支持请求上界。两入口先归一去重、收窄，再检查交换同意；返回 scope、签名票和审计使用同一集合。宿主入口仍要求完整的来源授权、会话上下文、打开模式及来源席位。

- **省略** `scope` / `scopes` 取全量交集；交集为空时报错，不签空票，错误码按下表第 8、9 行区分。
- 显式空串、空白、空数组、非法类型或任何未知项，均返回 HTTP 200 + `VALIDATION_FAILED`；已知集合为平台 `SCOPES` ∪ 已注册清单声明，不能只按目标清单判未知。
- 已知但未获授权的项被交集剔除；显式非空请求若没有可用权限，同样按第 8、9 行报错，不签空请求票。
- 来源已获完整授权、A→B 交换同意只有 read/parse 时，应显式请求 read/parse；省略请求若还包含未同意的 govern/delete，返回 `EXCHANGE_CONSENT_REQUIRED`。

`POST /oauth/token` 按下面的顺序检查，返回第一道失败；都是 HTTP 200 + 错误结构：

| 顺序 | 错误码 | 情况 | 下一步 |
| --- | --- | --- | --- |
| 1 | `INVALID_TOKEN` | 入站票签名无效或已过期 | 重新取入站票 |
| 2 | `TOKEN_REVOKED` | 入站票已吊销；管理员停用 A、停用成员或收回席位后先到这里 | 重新取入站票，由那一步给出具体原因 |
| 3 | `INVALID_GRANT` / `SECRET_INVALID` | `client_id` 与 `aud` 不符 / 密钥错误 | App 方修正 |
| 4 | `GRANT_NOT_ALLOWED` | A 未启用 `token_exchange` | 联系租户管理员 |
| 5 | `APP_DISABLED` / `SEAT_REQUIRED` | A 已停用 / 用户没有 A 的席位 | 联系租户管理员 |
| 6 | `INVALID_TOKEN` | 入站票已不满足自省，例如用户撤销了「上游 → A」 | 让用户从上游 App 重新进入 |
| 7 | `EXCHANGE_NOT_ALLOWED` | 缺布线，或安装记录不唯一 | 联系管理员 |
| 8 | `VALIDATION_FAILED` | 请求 scope 为空、形状非法或含未知项；或请求范围（省略时为全部）与 A∩B 当前 scope 没有交集；或来源上界含入站票时，再与入站票当前有效的 scopes 相交后为空 | 按返回的 `message` 定位（见下） |
| 9 | `CONSENT_REQUIRED` | 直签给 A 的票没有 A 的直接授权；或第 8 行收窄后剩下的 scope 都不在 A 的直接授权（含空数组）里；`details` 带 A 的 `appKey` 与缺少的 `scopes`（仅限 `/oauth/token`） | 见下 |
| 10 | `EXCHANGE_CONSENT_REQUIRED` | 用户没有同意 A → B，或该同意没有完整覆盖第 8、9 行收窄后的全部 scope | 引导到 `/exchange-consent`，或只请求已同意的 scope |

**部分获批与各错误码的边界**：

- A∩B 当前 scope、入站票、直接授权这几步只收窄：剩下的 scope 非空就继续，请求只获批一部分时**不报错**，响应 `scope`、签名票与审计只含实际交集。发起方必须读返回的 `scope`，不能假设全量获批。
- A → B 的同意不参与收窄：它必须完整覆盖收窄后的 scope，只覆盖一部分时返回 `EXCHANGE_CONSENT_REQUIRED`，不会按已同意的部分签发。
- 直接授权不足不是 `VALIDATION_FAILED`。例如 A、B 和入站票都有 read、parse，A 是 `service` 型且直接授权只有 read，A → B 同意覆盖两项：省略 scope 签出 read；单独请求 parse 返回 `CONSENT_REQUIRED`。
- 「来路令牌当前不含所请求的权限」只在来源上界为入站票时（票经上游换来，且 A 是 `service` 型或用户没有直接授权）发生。A 有自己的页面且已有覆盖该 scope 的直接授权时，入站票只有 read/parse 也能换出 `files.read`（仍须在 A∩B 当前 scope 内）。
- 其他 `VALIDATION_FAILED` 与入站票无关：未知 scope、空或非法请求、或与 A∩B 当前 scope（去掉 service-only）无交集。入站票缺 scope 不会触发 `CONSENT_REQUIRED`。

**`CONSENT_REQUIRED` 怎么恢复**：`/exchange-consent` 只写 A → B 的同意，改不了对 A 的直接授权，不要反复引导到那里。

- A 有自己的入口：让用户打开 A 或从 A 登录，重新授权。
- A 是 `service` 型，且已有 A 的直接授权行（过窄或为空数组）：让用户在「个人资料 › 已授权应用」撤销 A，再从上游 App 重新进入并授权。引导前说明，这会同时清除 A 的全部跨应用授权。
- A 是 `service` 型，但没有直接授权可撤销（例如出示的是门户直签给 A 的令牌）：不要引导去撤销，直接从上游 App 进入并授权。

宿主代理入口始终以用户对来源 App 的直接授权为界，所请求的 scope 不在其中时返回 `VALIDATION_FAILED`。

## Consent 面

- 用户授权页（门户前端路由）：`/exchange-consent?source=<A>&target=<B>&return=<回跳>`。
- 配套接口：
  - `GET /api/me/exchange-consent/:source/:target`（谁在申请 / scope / 是否已授权 / 结构上是否允许）
  - `POST /api/me/exchange-consents`（记录）
  - `GET /api/me/exchange-consents`（列出）
  - `POST /api/me/exchange-consents/:source/:target/revoke`（撤销）
- **共授**：A 声明了 `exchangeTargets` 时，用户首次进入 A 的 consent 门会一并记录对这些目标的交换同意——正常新用户不需要单独走授权页。
- `needsConsent: false` 只表示这一对同意已覆盖两个 App 当前的 scope 交集，不保证能换出票：对 A 的直接授权过窄时仍会 `CONSENT_REQUIRED`。
- **撤销语义**：
  - 撤销 A → B，或整个撤销 A：不能再换新票，已换出的 `aud=B` 票在门户权威自省（每次现调 `/api/tokens/introspect`）上立即失效。资源服务多晚拒绝取决于它自己的正缓存：共享 SDK 在配置了 `cache` 且未开 `strictIntrospection` 时默认缓存 30 秒（`positiveCacheMs` 缺省 30,000 ms，Files 未改默认值），默认下撤销前已缓存的条目最迟在其 TTL 到期（不超过 30 秒）后拒绝；`positiveCacheMs` 上限为成员/服务票 55,000 ms、`enduser` 票 50,000 ms（还不超过令牌剩余有效期），配成 45,000 ms 时第 31 秒仍可能命中缓存。成员 TDT 的 `getVersions` 版本复查只核对目标受众（`aud`）的版本计数、jti 与 ACL epoch，撤销 `A → B` 只删该对 `exchange_consents` 行、不推进 `aud=B` 票的版本，所以版本复查不会提前识破这类缓存；`strictIntrospection: true` 或不配 `cache` 时不跨请求保留正缓存。验收资源端生效时限按实际缓存配置等待，验证「立即失效」本身直接查门户自省。
  - 只撤销「上游 → A」：A 不能再用原入站票换新票；撤销前已换出的 `aud=B` 票可用到过期。

## 布线新链路（A 读 B）

完整 4 步：

1. A 的清单：`exchangeTargets` += `B`，`scopes` += 所需 `B 命名空间.*`；
2. 随发布提案提交 A 的清单，批准后由平台完成交换授权布线；请平台管理员核对 A→B 授权关系、B 的 `allowExchange` 与白名单；租户管理员不要在 A 的应用配置里关掉 `token_exchange`。本地一盒通过 `register-app` 注册清单；不要在 App 仓库创建门户配置文件；
3. 用户 consent 靠共授覆盖；**布线晚于用户首次 consent** 的存量用户会缺 `exchange_consents` 行——见排错决策树；
4. B 侧无需改代码——照常四道闸（scope 交集 + azp 归因）。

## 发起方实现要点

发起方后端按上面的标准 token-exchange 请求换票，再用返回的 Bearer token 调目标 App。不要把 App Secret 放进前端。

- 换到的令牌按 **(目标 appKey, user, 归一后的请求 scope 集合)** 缓存、到期前复用；省略请求与显式子集分别缓存，不能拿宽票替代窄请求。缓存 key 必须含目标 appKey，否则不同目标会串用令牌，表现为「有时 403、有时又通」。
- 交换失败**优雅降级**为可区分状态（`not_installed` / `unreachable` / `needs_consent`）：别把「目标没装」渲染成传输错误、别把 consent 缺失静默吞成空列表。**交换结果本身就是可用性探测信号**。
- 想要更多 scope，改**声明**（A 的 scopes/exchangeTargets + 用户再同意），不是在交换请求里多要。

## 排错决策树

| 症状 | 病根 | 处置 |
| --- | --- | --- |
| `EXCHANGE_NOT_ALLOWED` | 缺 grant / B 未开 `allowExchange` / A 不在白名单 / A 或 B 的安装记录不唯一 | 查布线步 1–2 与租户内的重复安装；本地一盒重跑 `register-app`，生产交平台管理员核对授权 |
| `EXCHANGE_CONSENT_REQUIRED` | 该用户没有 A→B consent 行，或该行没有完整覆盖收窄后的 scope | 通过上述 consent 查询接口核对，再引导用户走 `/exchange-consent` 完成授权；不要代替用户补写同意 |
| `VALIDATION_FAILED` | 请求 scope 为空、形状不对、含未知项，或与 A∩B 当前 scope、（受入站票约束时的）来路有效 scope 没有交集（部分可用会收窄成功，不报错） | 按返回的 `message` 区分：请求含未知项就改用已注册 scope；交集为空时核对 A、B 当前 scope 与来路有效 scope，不用多要 scope 扩权 |
| 交换返回 `CONSENT_REQUIRED` | 用户对 A 的直接授权缺失或不含所请求的权限；A、B 与上游的声明不是病根 | 按上文「`CONSENT_REQUIRED` 怎么恢复」引导用户重新授权 A，`details.scopes` 是缺少的部分 |
| 跨应用下拉/列表静默为空 | 同上（发起方吞了 consent 错误） | 先查 consent 接口，再查 scope 交集 |
| `SECRET_INVALID` / 「跨应用授权缺失或未开启」但布线在 | **App Secret 漂移**：A 侧运行密钥与平台保管的当前密钥不一致 | 请平台管理员核对/轮换密钥并重新注入；核对 A 的运行环境是否漏配 `*_APP_SECRET`，不要输出密钥 |
| `GRANT_NOT_ALLOWED` | 租户管理员在 A 的应用配置里关掉了 `token_exchange` 授权方式 | 请该租户管理员在 A 的应用配置里重新启用；改清单无效 |
| 换到令牌但调 B 403 `INSUFFICIENT_SCOPE` | 实际签出的 scope 不含 B 要的那一项：交集只覆盖了部分请求，或该项不在来源上界内 | 先核对返回的 `scope`，再显式只请求缺的那一项，按错误码定位：`VALIDATION_FAILED` 查 A、B 与（受入站票约束时的）上游 App 清单 scopes；`CONSENT_REQUIRED` 让用户重新授权 A；`EXCHANGE_CONSENT_REQUIRED` 引导到 `/exchange-consent` |
| 交换返回 `VALIDATION_FAILED`，`message` 为「来路令牌当前不含所请求的权限」 | 来源上界为入站票（A 是 `service` 型或用户无直接授权），入站票当前有效 scope 与可用范围无交集 | 上游 App 清单声明该 scope 且用户授权包含它后，重新从上游进入换取新入站票；若只缺一部分，按可用子集请求会收窄成功 |
| A 有自己的页面且已有覆盖该 scope 的直接授权，仍返回 `VALIDATION_FAILED` | 不是入站票缺 scope（这种情形入站票不构成上界）：请求含未知项、为空，或与 A∩B 当前 scope 无交集 | 按 `message` 核对请求 scope、A 与 B 的清单 scopes 及安装当前 scope（service-only 不可走用户换票） |
| 请求了多项 scope，换出的票 `scope` 比请求的少 | 部分收窄成功，不是故障：可用上界只覆盖其中一部分 | 以响应 `scope` 判断实际权限；确需全量时按来源上界矩阵补齐上游或直接授权、A/B 声明后重新换取 |
| 更宽 scope mint 触发 `CONSENT_REQUIRED` | 同意被子集 mint **收窄**过（mint 把本次 scope 记为同意范围） | 先重新走 consent 再宽 mint；日常 mint 别传裁剪 scopes |

## 与服务态直调的边界

`client_credentials`（服务账号签服务态 TDT，无用户上下文）不走本链路——那是"服务调服务"的姿势，consent / 白名单 / 交集都不适用，靠服务账号的 scope 与租户策略收口。判别：请求是否代表**某个用户**？是 → 令牌交换；否 → 服务态直调（见 [服务令牌](service-tokens.md)）。

**写入时这条判别的实用形式是「这份数据归谁」**（两种姿态在目标 App 里落进不同的容器、有不同的可见性，选错了功能会当场消失）：

| 归属 | 姿态 | 后果 |
| --- | --- | --- |
| **归用户**：用户主动存的、他在目标 App 里看得见删得掉、算他的配额 | 令牌交换（用户态） | 落用户自己的容器；令牌带 `azp=A`，目标侧照样有来源归因 |
| **归 App**：系统产物、用户删不得、随 A 的生命周期消失 | 服务账号（服务态） | 落 A 的应用级容器，默认只有租户管理员可见；Files 可带 `onBehalfOf` 署名，让作者只读可见（见 [代成员保存](files-member-docs.md)） |

典型误判：把「用户点一下另存到我的空间」做成服务态——写进去的是 A 的应用容器，用户在目标 App 里根本看不见自己刚存的东西，功能等于没有。

## 红线

- 撤销 A → B 后，已换出的票在门户权威自省上立即失效；资源服务何时拒绝取决于其自省正缓存（共享 SDK 与 Files 默认 30 秒，`positiveCacheMs` 可调高，`getVersions` 版本复查不感知单对交换同意撤销），不要把 30 秒当通用上限；只撤销「上游 → A」时，已换出的票可用到过期。
- 交换永不扩权：要更多 scope，改**声明**（A 的 scopes/exchangeTargets + 用户再同意），不是在交换请求里多要。
- 服务态令牌（`client_credentials`）不走本链路——判别标准见上节。**写入时务必先回答「这份数据归谁」**，否则功能会"看上去上线了"但用户根本找不到。
- **别拿另一个 App 的清单当平台规则**：它只声明了读，往往是它自己的写面不代表用户，而不是平台禁止。规则只有模型一页纸那五条。

## 门户实现维护

已知 scope 的注册缓存只在清单写事务成功提交后失效。`createListing(..., { tx })` 的外层事务拥有者必须在提交后调用 `invalidateKnownScopesCache()`；当前 `approveApplication` 与登记 reconciler 均在这一边界处理。当前审批创建的是无 scope 占位清单，不能把使用非空 scope 的事务回归夹具当成生产丢权限的证据。

# 注册布线与一盒（one-box）本地联调

> 本文是可在 App 仓库独立使用的契约参考；能力以目标平台已发布版本和管理员配置为准。文中门户仓文件（如 `deploy/onebox/Dockerfile`）只标注实现来源，外部项目没有这些路径；联调操作使用 `portal-dev-setup` 生成的实际一盒目录。

## 1. `app.manifest.json`（单一事实源，放你自己的 repo）

既是交付契约也是注册脚本的输入。字段：

- 身份/展示：`listingKey`（= TDT aud = 服务账号/容器命名基名）、`name`、`version`、`cat`、`tagline`、`desc`、`icon`、`color`
- 形态：`type`（`micro` 有前端 / `service` 无前端）、`embedUrl`（micro：`/apps/<key>/`）、`embedCsp.connectSrc`、`helpEntry`（micro：版头帮助按钮入口，`"/help"` App 内路由 = 自动档 ／ `"https://…"` 外站文档 = 治理档；不声明就不出按钮）
- 权限：`scopes` + `scopeLabels`（同意屏逐 scope 的说明文案，支持多语——形状见下）、`aclManifest`（纯 scope 鉴权可 `null`）、`navItems`（micro）
  - ⚠️ `scopes` 还有第二个用途：它（按租户的安装期快照）就是**租户自助开服务账号**时的可选项池。
    租户要拿自己的采集器/脚本/CI 直调你，那条 scope 必须在这里；只写在 `serviceScopes` /
    `privilegedServiceScopes` 里的，租户面**一条也勾不到**（见 integration-contract.md §3.1）。
    `scopeLabels` 同时是那个勾选列表的正文——不写就只显示裸 scope 串。
- 必填只有 `listingKey`、`name` 与 `serviceAccount.clientId`（`link` 型改为必填 `landingUrl`）；其余省略即不声明。
- 关系：`dependencies`、`exchangeTargets`、`serviceBaseUrl`（`/svc/<listingKey>`）。后端不由门户部署时省略 `deployDescriptor`，此时没有 `/svc/<listingKey>` 路由，调用方直接访问你自己的公开地址，鉴权方式不变
- OAuth 标准发现：`oauthDiscovery`（`authorizationServer` 与 `protectedResources`），非空声明要求后端；新增、修改及撤销经治理审批。路径映射、省略/null 语义与真实 HTTP 验收见 [OAuth 发现](oauth-discovery.md)。
- 终端身份：`endUserRealms:{"mode":"fixed","siteKeys":["customers"]}` 或 `{"mode":"dynamic"}`，
  声明本 App 的身份空间范围；可加 `"commandOnly":true`，让建号、设凭据、归档与解封只能走同步命令
  （治理档，见[仅命令写入](end-user-lifecycle.md#仅命令写入)）。身份空间声明不创建托管 profile/client、不授额度，也不是成员的 publicClient。
  顾客/学生认证与生命周期按 [终端用户接入](end-users.md) 配置；endusers.* 等服务权限经特权审批申请。
- 服务态与计量：`usageReporter`（true ⇒ SA 得 `client_credentials` + `usage.report`）、`serviceScopes`（服务态 scope；SERVICE_ONLY **永拒**）、`privilegedServiceScopes`（SERVICE_ONLY 的**申请**：`[{scope, reason}]`，reason 必填，最高治理档、审批逐条确认后授予）、`usageMetrics`（用量指标声明：key 前缀必须=listingKey、金额单位不开放；治理档，批准后 ingest 才认这些 key）
  - `providedServiceScopes`（供其他应用在后台使用的权限，`{ "<本命名空间.名称>": { "zh-CN", "zh-TW", "en" } }`；治理档，由租户逐项启用，见[服务令牌 §4.5](service-tokens.md#45-让其他应用在后台调用你)）
  - 可选后台集成：`serviceScopes` 可以单独申请外部 listing 在 `providedServiceScopes` 或 `scopes` 里声明的具体权限，无需 `dependencies` 或 `exchangeTargets`。申请须审批；目标未在本租户启用、租户关闭了该项或提供方撤回声明时，重签不会得到相应权限。不自动安装目标、不建立用户同意。
- 部署/运维：`requiredEnvNotes`（`{ 键名: 说明 }`，给 `requiredEnv` 里需要解释的键写一句给审批人看的话，≤200 字；纯展示、自动档）、`requiredEnv`（部署所需 env 的**键名**清单，值永远由平台配；元素可写 `{ key, renamedFrom }` 表达改名，或加 `generate` 声明独立密钥规格，见 §3.1。键名、改名或生成规格一变提案转入「发布审核」，且**批准前门户会核对实际来源，缺键拒绝生效**（`REQUIRED_ENV_MISSING`，提案留 pending））、`deployDescriptor`（`image` 归自动档、`hostPort` 归平台不算变更，**其余一切属治理档**）、`deployRequirements`（后端要跑在**什么样的机器**上：`{region?, size?, gpu?, network?}`，只写**名字与档位**，网段/IP/URL 提交即拒；批准时按目标环境**当时**的资源池逐维匹配，不满足则拒绝生效、提案留待审，通过则把首次落点固定住；需要 `deployDescriptor`）、`requiredServices`（具名服务按 `(kind, name)` 核对本环境登记）。只需一个 PostgreSQL 库时，在 `requiredEnv` 声明 `<PREFIX>_DATABASE_URL`，不点名品牌实例；审批选档案和旧清单迁移见[交付与环境供给](external-delivery.md#postgresql实例由平台分配)。

⚠️ **`deployDescriptor.hostPort`（宿主机发布口）不归 App 定**：它是部署环境相关的事实——同一份 manifest 会发到一盒与好几套生产门户，各自端口地貌不同，而 App 团队看不见目标机器上谁占了什么。规则三句话：**首次注册**当建议值采纳（撞了自动退让到平台端口池 20000–20999，**不会因此拒掉注册**）；**listing 已存在则一律忽略**（那个口是在跑的容器发布出来的口，网关按部署记录路由到它）；发布响应的 `warnings` 会说明实际是哪个口。App 只管 `port`（容器内监听口，约定 8080）。
**例外**：`extraPorts[].host` **不参与退让**，撞了硬拒——那些是对外契约口（worker 节点连的就是那个数字），静默挪走等于把它们全断掉，且门户侧一条都测不到。`httpPorts[].hostPort` 与主口一样归平台，但清单值从不采纳，规则见[主容器的第二个 HTTP 口](integration-contract.md#13-主容器的第二个-http-口)；`grpc.hostPort` 同理，见[公开 gRPC 服务](integration-contract.md#14-公开-grpc-服务)。
- dev 专用明文：`serviceAccount{clientId,secret}`（`clientId` 约定 `<key>-server`，且**必须是自己的** —— 服务账号身份归平台，声明已归属另一 App 的 clientId 会进人工审、批准也会在生效时被写入闸拒绝）、`exchangeInitiatorSecret`（本应用作为交换发起方时的 App Secret）

**文案字段的形状**（写错的那一组**不会报错**，所以单列一张表）：

| 字段 | 形状 | 写错的后果 |
| --- | --- | --- |
| `tagline` / `desc` / `icon` / `color` / `cat` / `navItems[].label` / `dashboardWidgets[].title` | **纯字符串**（单语） | 给多语对象 ⇒ 门户把它拼成字面量 `"[object Object]"` 存进 text 列，显示在每个租户的应用卡片与详情上 |
| `name` | 纯字符串 | 给对象不报错，但会被**拍平成 zh-CN**，另外两种语言就此丢掉 |
| `scopeLabels[<scope>]` | 字符串 **或** `{ "zh-CN": …, "zh-TW": …, "en": … }` | 存 jsonb，同意屏按门户当前语言解析；回退链 当前语言 → `zh-CN` → `en` → 键名，所以 **`zh-CN` 是回退终点，必写** |
| `aclManifest` 内的 `label` / `name` / `desc` | 同上（字符串或多语对象） | 角色矩阵按请求 locale 解析 |
| `usageMetrics[].label` | **只能是对象** `{ "zh-CN": …, "en"?: …, "zh-TW"?: … }`（语言键同上一行；旧形状 `{ "zh", "en", "tw" }` 仍收，落库归一） | 给纯字符串或缺 `zh-CN` ⇒ 提交即拒 |

`scopeLabels` 还有两条静默失效：**键不在 `scopes` 里的在写入时被直接丢弃**（同意屏上那条回落成键名，改 scope 名忘了改文案键就中）；
**平台基础 scope（`userinfo.read` / `audit.write` / `notification.*` …）的文案不归 App 写** —— 那是平台统一维护的措辞，
各 App 各写一份，同一条权限在不同应用的同意屏上就会说得不一样，比缺文案更糟；发现平台漏了哪条，反馈给平台补。

**scope 三规则**（写时强校验）：一条清单只能声明——
1. 平台基础 scope（`userinfo.*`/`audit.write`/`notification.*`/`settings.*`/`scheduler.*`/`content.*` 等）；
2. **自己命名空间**：`<listingKey>.` 前缀及连字符→下划线变体（`omni-parser` → `omni_parser.*`）；
3. **已声明 `exchangeTargets` 的目标命名空间**（例：omni-parser 声明 `files.read` 但 exchangeTargets 不含 files → 拒；knowledge 声明 `files.read` 且 `exchangeTargets:["files"]` → 放行）。

越界 → `VALIDATION_FAILED`。App 命名空间 scope 随清单入库，**不用改门户代码**。

CLI / MCP / 个人自动化使用用户访问密钥时，还须声明独立的 `cliAccess`，不能把整份 `scopes` 当作用户密钥上限。新增、修改和撤回经过发布审批；绑定与发现按 [CLI 用户密钥契约](cli-user-keys.md)，无需在门户登记 App 专属权限分支。先确认目标门户已部署此能力。

MCP 客户端通过 App 自有 OAuth 授权服务器发现元数据时，使用独立的 `oauthDiscovery`；它只声明标准发现路由，不配置用户密钥、OAuth 身份或客户端回调。不能用 `cliAccess`、`publicEntrypoints` 或 `publicClient` 代替。

⚠️ 规则 3 **读写不分**：背书的是整个命名空间，`files.write` 与 `files.read` 同一条待遇，
没有「写要额外批一次」这回事。别人的 App 只声明了读，那是它自己的业务选择（它的写面不
代表用户），不是平台对你的限制 —— 照抄别人的清单当规矩用，会把一个本来合法的功能砍掉。

## 2. 注册（dev / 一盒）：`register-app`

**公开面另有接入契约**：普通匿名页面走 `/apps/<key>/…` 或 `/svc/<key>/…`；
独立域名用 `publicEntrypoints` + Sites。入口声明不会自动接管门户根路径。
完整步骤、服务特权申请与 key 迁移见 [public-entrypoints.md](public-entrypoints.md)。

```bash
bun run register-app <你的>.manifest.json    # 幂等；NODE_ENV=production 拒跑
```

四件事：① 按 listingKey upsert + 发布 listing（复用门户写时校验：scope 命名空间 / ACL 形状 / 依赖无环）；② DB 直写 `token.introspect` 服务账号（secret = manifest 明文；同 secret 不动、不同则轮换）；③ 把 `exchangeInitiatorSecret` 写进**已安装**实例的 App Secret——⚠️ 所以**先在门户安装 App、再重跑一次 register-app**，否则发起交换 401（判定方法见 §2.2，别看日志里那个数字）；④ 记录网关意图，网关发布器随后发布 `/svc/<key>`（免改 Caddyfile、免重启反代）。

### 2.1 第五件事：授予租户（dev 自动 / 生产不自动）

**发布一条 listing 并不会让它出现在任何租户的市场里。** 那道闸 fail-closed 在
`tenant_listing_grants` 上：列表按授予集过滤、安装前 `assertTenantMayUseListing` 无授予行直接
`LISTING_NOT_GRANTED`。授予行本来由 `installListing` 在**安装那一刻**写（「安装即授予」，依赖一并
授予）——这对被依赖方成立，但对**目标 App 自己**是先有鸡还是先有蛋：路由闸先于安装拒绝。

| 路径 | 行为 |
| --- | --- |
| **dev / 一盒**：`register-app <manifest>` | **自动授予当时已存在的所有租户**（非 service 型），输出里有一行 `租户可用应用: 新授予 N 个租户` |
| **生产**：发布提案批准 / 控制台导入 manifest（`mode:"prod"`） | **不自动授予** —— 语义是平台管理员显式勾选，自动授予会绕过治理面 |

⚠️ **判断你手上的一盒镜像有没有这个自动授予**：跑完 `register-app` 看输出里**有没有
`租户可用应用:` 这一行**。没有 ⇒ 镜像早于这次改动，按下面手动补。

⚠️ **自动授予只覆盖「注册那一刻已存在」的租户**：之后新建的租户不会被补授，要么再跑一次
`register-app`，要么手动勾。

**手动补授权（生产必走 / 老镜像上必走）**：**平台 › 租户管理 › 选中租户 › 「可用应用」tab**，
勾上你的 App 再保存（计数会从 `4/5` 变 `5/5`），之后租户市场才出现「安装」。

⚠️ 没授予时的症状极具迷惑性：**平台控制台「清单管理」显示已上架**（还能点「转为草稿 / 下架」，
看着一切正常），但**租户市场里根本不出现这个 App**——没有报错、没有灰掉的卡片，就是不在列表里。
别去查发布状态，那不是病根。

⚠️ `service` 型**永不写授予行**（自动与手动都不写）：它在那张表里的勾选语义是**安装 / 卸载**
（勾上即 `installListing`、取消即卸载），事实源是 `apps.status` 而不是授予表——一个勾选只许一个
事实源。

### 2.2 `wired into N installed instance(s)` 的 N 是「改了几个」，不是「对了几个」

`wireInitiatorSecret` 对 `secretHash === hash` 的实例直接 `continue` —— **不计数**。所以 **N=0 有两义**：
① 还没有任何安装实例；② 所有实例本来就已经是对的。register-app 在 N=0 时打印的
`(none installed yet — install then re-run…)` **只覆盖第 ① 种**，看到它别当成「没写成」。

**判据是比哈希，不是看数字**（三处必须相等）：

```
sha256(<manifest 的 exchangeInitiatorSecret>)
  == 门户 app_secrets 里 prefix='sk_<listingKey>' 且 status='active' 那行的 secret_hash
  == sha256(<你后端 env 的 <PREFIX>_APP_SECRET>)
```

「先装再重跑」那一步只对**第一个租户**是必要的：`installListing` 现在会把发起方密钥的哈希
随安装布进新实例（有平台保管值用保管值，dev 没有保管值就从既有实例的
active 行拷哈希）——但「谁都还没布过」的第一个实例仍然只有 `register-app`（与 seed 的
provisioning 路径）能写。所以装完第一个租户后的那次重跑仍要跑，**之后每次重跑都显示 0、
之后装的租户自动布上，那都是正常的**。

## 3. 注册（生产）

生产的清单事实源就是对方仓的 `app.manifest.json`：平台在控制台
「应用市场 › 接入新应用」按 key 签发 `xrel_` 令牌（无行先建 draft 占位），对方
`publish --manifest` 提交，平台在「发布审核」批准 = `registerFromManifest` 建全
（清单、服务账号与已装租户对齐，后端部署和网关交付随后独立核验）。App 团队无需修改门户源码；平台配置由管理员管理。**生产没有 manifest 明文密钥这条路**：
SA 密钥与交换发起方密钥（`<PREFIX>_APP_SECRET`）都由平台在批准时生成、enc:v1 保管、
换版时注入容器；明文只回显给审批人一次（供本地联调），轮换走
控制台（应用清单 ›「轮换交换密钥」/ 服务账号 ›「轮换密钥」），都顺带排换版。要交接一枚
**既有**的交换密钥（比如和一盒联调对齐），把值写进门户进程的 `<PREFIX>_APP_SECRET` env
再批准一次即可 —— apply 会把它接管为保管值，两侧从此同源，那行 env 之后可删。

⚠️ **secret 一致红线**：平台落库的服务账号 secret 与你镜像 env 里的必须一致。漂移时门户自省回 HTTP 200 + `{ok:false, code:"SECRET_INVALID"}`，资源服务按契约回 503（不是 401）；界面上也可能表现为「跨应用授权缺失/未开启」。排查：对你侧 secret 求 sha256 与门户 DB 存的哈希比对。

### 3.1 声明由平台生成的独立密钥

```jsonc
"requiredEnv": [
  {
    "key": "WORKER_DATA_KEY",
    "renamedFrom": "WORKER_LEGACY_DATA_KEY",
    "generate": { "bytes": 32, "encoding": "base64" }
  }
],
"requiredEnvNotes": { "WORKER_DATA_KEY": "保护应用持久化数据；应用兼容消费旧键名" }
```

`generate` 只收 `bytes`（16–64 整数）与 `encoding`（标准带填充 `base64` / 小写 `hex`），
不含密钥值。声明或规格变化进发布审核；首供在批准时完成，值加密保管且永不回显，后续
发布、重试与部署复用。已有 descriptor 主键或可读 envFile 主键保留，匹配的保管行也保留；
descriptor 旧名按同值改名。带 `generate` + `renamedFrom` 时，可读 envFile 只有旧名也可满足：
保持文件原样、原名注入，App 继续消费旧名，不复制到新键、不生成新主键。
不带 `generate` 的旧名条目仍走原缺键规则。

按 App、按 brand 各自生成。平台派生键、服务自动供给目标不得再声明 `generate`。套件共享后端里
同名共享键只由一个成员声明 `generate`，其余成员以字符串 `requiredEnv` 消费（先批生成者，两名生成者
拒绝；生成者退出前先解除消费者依赖），成员受管 envFile 必须显式 `KEY=value`。envFile 不可读、来源冲突或保管规格不一致
都硬拦；旧键已由平台保管时不能用 `renamedFrom` 改名，须保留原键。没有读取值或轮换入口；
保管行丢失须恢复备份，不能用重生成修复原密文。

## 4. 一盒联调流程

平台提供**两个门户镜像**，不代管本地 App。当前项目按 [portal-dev-setup](../../portal-dev-setup/SKILL.md) 自行维护共享一盒中的本项目 App，即使一盒目录在其他仓库也一样。

`onebox.sh init` 从镜像里取出 compose 资产（`app-devkit/`、`onebox/` 等落在一盒目录）。本项目提供
①manifest ②`compose.env`（本机接线：`APP_KEY`=listingKey、`APP_IMAGE`、micro 才需
`APP_FRONTEND_DIST` **绝对路径**）③你的后端镜像（+ micro 的前端 dist）。
**不 clone 门户、不改门户代码、不重建门户镜像。**

**本地调试的基础设施边界**：PostgreSQL、Redis、RustFS（S3）、Kafka 一律使用共享 `xgent-onebox`，
不要在 App repo 另起独立实例，也不要连接 portal 仓自己的独立开发环境（那套只服务门户仓自身开发）。
无论后端跑在容器还是宿主热重载进程都遵守：容器用一盒网络地址，宿主用 §4.2 的发布端口；Kafka 的
宿主地址与 App 用户见 §4.4。

```
<registry>/<项目>/one-box:latest   # portal runtime → XGENT_IMAGE
<registry>/<项目>/proxy:latest     # caddy proxy    → XGENT_PROXY_IMAGE
```

⚠️ 三条硬前提，缺一条第 0 步就过不去：① **仓库地址与拉取账号都要问平台团队** —— 仓库不开放
匿名拉取，得有一个 **puller 账号**（只读凭证，按团队发放），`docker login <registry>` 用的就是它；
凭证别转发给团队外的人、别写进会提交的文件（`portal-dev-setup` skill 把这两样收在一份
`.xgent-registry.env` 里，照它配即可）。② **这两个调试镜像有 `latest`**（跟着最新一版走，开新项目
不用先问 tag）；代价是本地已有同名 `latest` 时 compose **不回仓库查**，沿用 latest 先 `onebox.sh pull` 更新缓存，再 `upgrade` → `up` 同步资产。
要钉住某一版就写 `:v<版本>-<7位sha>`，那种 tag 不可变。③ **一盒只发 `arm64`**（它是给开发机用的调试底座，开发机全是
Apple Silicon），生产门户走另一条链。无 registry 访问时则要离线 `docker save` tar，`docker load` 即可
（那条路上镜像的本地 tag 可能叫 `ai-portal-one-box:local` / `xgent-ai-portal-proxy:local`）。

已有一盒在原目录操作；跨仓联调先将 `XGENT_ONEBOX_HOME` 指向现有一盒目录。若已配置可用的 LLM 渠道，升级前记下原租户、渠道和模型（不记录凭据）。涉及数据库或存储迁移时，先备份原 `compose.env`、门户库、网关库及受影响的持久数据。

镜像升级不会更新宿主脚本。先更新 `portal-dev-setup`，确认实际调用的 `onebox.sh up` **只在确认空库时播种**；无法确认就不要运行旧 `up`。再更新匹配镜像：

```bash
npx skills add XGENT-ai/skills
S="<portal-dev-setup 的 SKILL.md 所在目录>/scripts/onebox.sh"
shasum -a 256 "$S"
"$S" pull
"$S" upgrade --image <registry>/<项目>/one-box:v<版本>-<sha>
"$S" up
"$S" add <listingKey> --manifest app.manifest.json
```

`generate` 的最低组合目前**未发布**：首个支持的门户提交 / `APP_VERSION`、一盒 runtime / proxy
不可变 tag、`XGENT-ai/skills` 公开提交及 `onebox.sh` SHA-256 均待正式发布后填齐。
按发布说明逐项核对，不能从现有样例 tag 或 `latest` 推断支持。新脚本配旧镜像时，
`register-app` 拒收未知字段，`add` 按「注册失败」中止；只更新镜像不会补齐旧宿主脚本的生成能力。

首次初始化才用 `init` → `up`。更新默认保留原数据，不用 `dc down -v`、`init --force`、空卷或重种来排障；无法保留时先说明影响及备份/迁移方案，只有用户明确同意丢弃相应数据才按 `portal-dev-setup` §6 重置。
升级保留 `compose.env`、`generated/`、`backup/`、端口、密钥和卷，只追加变更的镜像/版本行，
不重生成配置。两个目标镜像都已缓存时支持离线升级；沿用 latest 先 `pull`，再 `upgrade` → `up`。
已有租户和安装不重种，UUID 保持不变。新版增加的预设不会靠重跑种子补齐；确有缺项时，只用对应的注册、安装或基线入口补缺，不覆盖已有值。
**验证渠道而非只看 `/health`**：升级后回原租户，用同一渠道和模型做一次最小调用，确认实际命中原渠道。渠道消失先核对租户 UUID 和原网关库 `xgent-llm-gateway` 的卷；渠道在但凭据不可用，核对是否沿用了原生效的 `LLM_GATEWAY_SECRET_ENC_KEY`（未显式设置时保留原回退配置）。不打印密钥、不重新录入来掩盖数据丢失。
数据库启动前按现有 PG_VERSION 保留大版本和挂载布局；未知/冲突布局拒绝启动，不能用删卷来解决。
门户升级不执行 PostgreSQL 大版本迁移，后者需要单独备份与维护窗口。

新版 `add` 在 SA / App Secret 后按 §3.1 生成独立密钥，非空主键保留，旧别名有值则沿用旧名，
缺键检查也显示兼容满足。它写入共享 `compose.env`，主调试 App 和其他 App 均可能读到；
同名键共享同一值，只适用于可信团队，不承诺生产的 App / brand 隔离。
`init` / `up` / `add` / `upgrade` 用 `<一盒目录>/.onebox-env.lock/` 保护写入，并发调用先退出再重试。
异常中断留下锁时核对 `owner` 记录的 PID 与进程启动时间，确认原进程已结束后才手工清理；
脚本只释放自己的锁，不自动抢锁或重生成。

对象存储是 RustFS，原 `MINIO_*` 与 `minio:9000` 地址继续使用。`up`/`add`/建桶都先通过迁移门，
旧 MinIO 卷复制到新卷并核对后才提交；原卷及 `backup/` 的镜像归档、清单、回退入口保留。
提交后新卷是权威；有新写入时回退入口会隔离 RustFS 并拒绝切回旧卷，需在副本上人工验证后恢复，
不能通过删新卷或 `down -v` 处理升级失败。完整恢复步骤见 `portal-dev-setup` §6。

### 4.1 一盒里有什么，以及刻意没有什么

一盒是**调试底座，不是门户**：它按 `deploy/onebox/Dockerfile` 单独构建，只带四个**基础服务 App** 的后端——
`files`（文件管理）· `llm-gateway`（大模型网关）· `git`（Git 服务）· `org`（组织架构）。
`git` **依赖 `files`**，两者要么一起在 `XGENT_BASE_APPS` 里、要么一起不在。
默认目录（`XGENT_APP_CATALOG`）另含 `observability`（日志与监控，外部镜像，`up` 按清单拉起）与
`user-center`（终端身份，由 portal-api 托管、无独立进程；种子给演示租户套餐配 `portal.end_users` 额度 100）。

下面三件「缺失」都是刻意的，**不是环境坏了**，收到这些报错别当配置问题查：

- 其余内置 App（spms/sms/qbank/lms/…）的 workspace **已从镜像里删掉** ⇒
  `bun --filter @xgent/spms-server …` 直接报 `no packages matched the filter`；
- 镜像烘死 `XGENT_ONEBOX=1` ⇒ `bootstrap:prod` 与 deploy-controller **启动即拒**并打印原因；
- 不装 `ffmpeg` ⇒ `PREVIEW_MEDIA_CONVERTER_URL` 必须**留空**
  （填 `auto` 会让每次转换去 exec 一个不存在的二进制），视频海报/网格缩略图退化成图标，
  图片/PDF/文本预览不受影响。

### 用 `add` 部署带组件的 App

沿用共享一盒，使用彼此匹配且具备组件能力的一盒 runtime、proxy 与宿主脚本。组件随以下入口部署，而不是用 devkit `app-backend` 重复启动主服务：同一个 `APP_KEY` 已配置 `APP_IMAGE` 时先取消该 devkit 配置，不要并起两个主服务。

1. 按[组件契约](integration-contract.md#11-随-app-部署的组件)写清单，组件镜像为可拉取的完整引用，或按一盒仓库配置使用相对引用。本地镜像可以先用 `docker tag` 打到该引用。
2. 在一盒目录的 `app-env/<key>.<name>.env` 填每个组件自己的值。可在首次 `add` 前建文件，或在自动生成的注释模板里填写后重跑。使用单行 `KEY=value`；按字面读取，`$` 和引号不用转义，裸 `KEY` 拒绝。没有 `env` 键的组件也会生成只含注释的值文件，无需填写。不把组件值写入共享 `compose.env`，不提交值文件。生产的组件环境文件由运维放在部署控制器主机 `/etc/xgent/` 下并在审批时指定，与一盒的 `app-env/` 无关。
3. 在已启动的一盒执行 `"$S" add <key> --manifest app.manifest.json`。主服务、组件、专属网络与具名卷进入 `generated/<key>.yml`，后续 `dc ps/logs/down` 可见；组件服务名为 `<key>.<name>`，如 `"$S" dc logs <key>.livekit`。带 `http` 的组件首次加入后直接从 `/svc/<key>.<name>/…` 验证，带 `grpc` 的按[一盒里的 gRPC](#一盒里的-grpc) 验证，无需再 `up` 全栈。一盒不匹配 `deployRequirements`。

重跑 `add` 时主镜像按 `--image` → 清单 `deployDescriptor.image` → 上次保存的 `<PREFIX>_IMAGE` 取值。只更新清单里的主镜像即可换主，不重建组件；改组件定义时先更新组件，成功后更新主服务。缺镜像等组件启动故障不会替换旧主容器；组件的 `/svc/<key>.<name>` 与主容器、组件的 gRPC 路由只在容器成功启动后才切到新端口或新增，失败时仍指向原来在跑的组件。撤组件不删卷，撤掉最后一个带 `http` 或 `grpc` 的组件后代理退出该 App 的网络。以上网络用于 App 内按名字互访：组件只接 `app-<key>` 网络，组件名在其中解析为本 App 的组件（如 `redis` 是你的 Redis 组件，不是一盒的平台 Redis）。**不承诺一盒中组件与平台服务隔离**：组件仍可经宿主发布口连到一盒的平台服务。媒体组件的 `rtc.node_ip` 等候选地址填测试客户端能到达的一盒宿主地址：Mac 上本机客户端用局域网 IP；客户端在另一个容器里时用 `host.docker.internal` 的 IPv4，容器内连不到宿主局域网 IP 上的发布口。

#### 一盒里的 gRPC

客户端地址是 `compose.env` 的 `PORTAL_BASE_URL`，明文 HTTP/2，端口就是一盒的 `HTTP_PORT`，例如 `http://localhost:8080`：

```bash
grpcurl -plaintext -import-path proto -proto sample.proto localhost:<HTTP_PORT> sample.v1.NodeService/<方法>
# 不带令牌应得到 App 自己的 Unauthenticated；Unimplemented 说明清单没有这个服务，或一盒镜像较旧
```

- 发布器转发到容器别名：主容器 `<key>-server:<grpc.port>`，组件 `<key>.<name>:<grpc.port>`。后端要以容器跑；`XGENT_ONEBOX_SVC_UPSTREAMS` 不作用于 gRPC，跑在宿主上的进程只能直连调试。
- 用 `add` 启动时，主容器从 `compose.env` 取得 `PORTAL_BASE_URL`，不需要再做别的。
- 走提案审批时，一盒只登记清单、不拉起容器。批准后路由就会出现，容器起来之前客户端得到 `Unavailable`。自己起容器，网络名是 `<COMPOSE_PROJECT_NAME>_default`，`PORTAL_BASE_URL` 与 `compose.env` 里的完全一致：

```bash
docker run -d --name <key>-server --network xgent-onebox_default --network-alias <key>-server \
  -e PORTAL_BASE_URL=http://localhost:<HTTP_PORT> <镜像>
# 组件同理，别名用 <key>.<name>
```

- 同一个 key 不要既走提案审批又用 `add`：`add` 会用开发登记覆盖审批结果。

### 4.2 起栈之前：躲开本机已占的端口与项目名

一盒发布 reverse-proxy 80/443 → `HTTP_PORT`/`HTTPS_PORT`、postgres 5432 →
`POSTGRES_PORT`、redis 6379 → `REDIS_PORT`、RustFS 9000/9001 → `MINIO_PORT`/`MINIO_CONSOLE_PORT`，
以及 Kafka HOST → `KAFKA_PORT`（自动避让 9092/19092/29092）、EXTERNAL → `KAFKA_EXTERNAL_PORT`（默认回环 9095，不自动避让）；
其余（portal-api 的 3000、各 `<key>-server` 的 8080、你的 app-backend 的 8080）只 `expose`，不占宿主。
撞了就在 `compose.env` 里改这几个；改的只是发布口，一盒内部一律走 compose 网络的
`postgres:5432` / `redis:6379` / `minio:9000`（RustFS 的兼容别名）。控制台路径为 `/rustfs/console/`。改了 `HTTP_PORT` 之后门户地址随之变化，下文冒烟里的
`http://localhost/…` 都要跟着改。

⚠️ 两个必改/必不做：

- **`COMPOSE_PROJECT_NAME=xgent-onebox`** —— `init` 已写在覆盖块里；基础模板里是 `xgent`，手工拼 env 时漏改，同机起两套栈时
  compose 会认为它们是同一个项目：容器名冲突、命名卷被共享，症状是「我起了一盒，结果把另一套的
  容器停了」。项目名固定 `xgent-onebox`、全机只跑一套一盒：已有在跑的一盒时别再起第二套，
  把你的 App 接进现有那套（见 portal-dev-setup 文首「一套就够」）。
- **不要**关掉 `local-infra` 让一盒去连你本地那套 PG —— 库名会撞（`xgent-portal` / `xgent-files` …），
  而 `db:seed:onebox` 是会往里写的，等于拿一盒的种子污染你的本地开发库。

### 4.3 端到端命令（`onebox.sh up` 按此顺序代跑；以下为手动等价步骤）

路径相对 `init` 生成的一盒目录；compose 的相对路径解析自第一个 `-f` 文件所在目录。

```bash
# 0) docker login <registry> && docker pull 上面两个 tag（或 docker load tar）+ 你的镜像
# 1) 仅首次初始化拼装三层 env；存量一盒复用原 compose.env 和密钥，不执行以下拼装：
#      cat compose.env.example onebox/compose.env.onebox.example \
#          app-devkit/compose.env.app.example > compose.env       # ★ 一盒增量必需
#      填 XGENT_IMAGE / XGENT_PROXY_IMAGE / APP_KEY / APP_IMAGE /(micro)APP_FRONTEND_DIST
#      + 你后端读的 SA 密钥与 DSN（与 manifest 的 serviceAccount.secret 等值）+ 强随机门户密钥
# 2) 仅全新环境起基础设施: --profile local-infra up -d postgres redis rustfs kafka
#    存量一盒先按下面的升级路径处理；不要直接起 rustfs。
# 3) 门户与基础 App 各库迁移 → 基线 seed（仅空库；迁移必须早于种子，
#    种子要替 deploy-controller 跑各 App 的逐租户基线）:
#      run --rm portal-api bun run db:migrate
#      run --rm portal-api bun run db:files:migrate   # 同理 db:llm-gateway / db:git / db:org
#      仅已确认的首次空库：run --rm portal-api bun run db:seed:onebox；存量跳过
# 4) 注册:        run --rm -v "<放 manifest 的目录的绝对路径>:/devkit:ro" \
#                   portal-api bun run register-app /devkit/<你的>.manifest.json
# 5) 起门户三件套 + 你的后端（网络别名 <key>-server:8080）:
#      -f docker-compose.yml \
#      -f onebox/docker-compose.onebox.yml            # ★ 一盒必须叠这一层
#      -f app-devkit/docker-compose.app-dev.yml [micro 加 app-frontend.yml]
#      --profile local-infra --profile app-external up -d reverse-proxy portal-api app-backend
# 5b) 按需起基础 App 后端（同一个镜像，compose command 选跑哪个）:
#      --profile app-files --profile app-llm-gateway --profile app-git --profile app-org up -d
# 6) 你自己的库迁移：跑你镜像的迁移 argv（生产由门户经 migrateArgs 自动跑，这里手动跑同一条）
#      run --rm --env-file <同一份> <你的镜像> --role migrate
#    每租户 bootstrap（若你的表 FK 自己的 tenants）：门户目前没有钩子，本地手动建行
```

第 3 步中，迁移适用于升级；播种只适用于确认的首次空库，使用 `db:seed:onebox` 而非全仓 `db:seed`。不能确认空库就停止，不用种子试探或补配置。

⚠️ **`/svc/<key>` 由一盒的 `gateway-publisher` 发布**：注册后数秒内生成新一代路由，指向 `<key>-server:<deployDescriptor.port>`；清单不带 `deployDescriptor` 就不会出路由。不需要也不能手工 reload 反代。

⚠️ **依赖 `files` 的 App 别忘了 5b**：`files` 已在镜像里、`/svc/files` 已放行、市场安装会连带补装它，
但**后端进程不起来**读文件就是 502。`FILES_SA_CLIENT_SECRET` 必须与 `db:seed:onebox` 种的 SA secret
等值，否则门户自省回 `SECRET_INVALID`，files 回 503。

叠加自己的 compose 层、后端跑在宿主上保留热重载（`XGENT_ONEBOX_SVC_UPSTREAMS`）见 `portal-dev-setup` §2.2 与 §5。

**主容器的第二个 HTTP 口。** 后端以容器跑时不用额外配置，注册或批准后发布器按 `<key>-server:<httpPorts[].port>` 出 `/svc/<key>.<name>`。后端跑在宿主上时，主口与每个具名口各声明一对地址，再重建发布器：

```bash
grep '^XGENT_ONEBOX_SVC_UPSTREAMS=' portal-onebox/compose.env | tail -1   # 已有其他 App 时，把它们抄进下面这一行
echo 'XGENT_ONEBOX_SVC_UPSTREAMS=<key>=http://host.docker.internal:<主服务宿主监听口>,<key>.<name>=http://host.docker.internal:<第二个面宿主监听口>' >> portal-onebox/compose.env
"$S" dc up -d gateway-publisher
curl -i <门户地址>/svc/<key>.<name>/<路径>   # 不带令牌应得到 App 自己的 401
```

这里填进程在宿主上实际监听的口，可以与清单里的容器口不同（例如 8080 已被门户占用时）。`XGENT_ONEBOX_SVC_UPSTREAMS` 只认最后一行。声明只对清单里已有的名字生效，没有声明的名字返回 404。

### 4.4 Kafka 接入

以 `listingKey: "order-worker"` 为例，清单包含：

```json
{
  "requiredServices": [{ "kind": "kafka", "name": "main" }],
  "requiredEnv": [
    "ORDER_WORKER_KAFKA_BROKERS", "ORDER_WORKER_KAFKA_USERNAME",
    "ORDER_WORKER_KAFKA_PASSWORD", "ORDER_WORKER_KAFKA_SASL_MECHANISM",
    "ORDER_WORKER_KAFKA_TOPIC_PREFIX"
  ]
}
```

用新版 `portal-dev-setup/scripts/onebox.sh add order-worker --manifest ./app.manifest.json --image <镜像>`。
`add` 会创建 `app_order_worker`，SCRAM-SHA-512 / 8192 次迭代，写入五键；重复执行沿用本地密码。
容器连接 `kafka:9092`，宿主客户端改用 `127.0.0.1:<KAFKA_PORT>`，机制为 SCRAM-SHA-512、协议为
SASL_PLAINTEXT。密码写入只显示 `***`；供给失败只告警，检查 Kafka 日志后重跑原命令。

主题、消费组、事务 ID 都以 `app.order-worker.` 开头，保留 listingKey 的连字符。平台已打开自动建主题，
前缀内首次发送会建出 1 分区、1 副本的主题；需要其他分区数时在首次部署显式创建。主题名拼错也会建出新主题，
不会报错。保留期由平台统一设为 168 小时；主题授权 CREATE / DELETE / DESCRIBE / DESCRIBE_CONFIGS / READ / WRITE，
消费组 READ / DESCRIBE / DELETE，事务 ID WRITE / DESCRIBE，全部 PREFIXED。没有 ALTER / ALTER_CONFIGS：
不能改保留期或增加分区，保留策略由平台决定。前缀外主题、消费组与事务 ID 不可访问。

Kafka 是单节点、at-least-once，重启会短暂不可用；App 做重连、去重及处理成功后提交 offset，不能把
Kafka 当权威业务记录系统。权限按 App 隔离，App 自行实现租户数据隔离。SASL_PLAINTEXT 不加密消息，
外部口保持回环，跨 VM 开放交给运维配置广告地址与限来源安全组。

不要把 `KAFKA_ADMIN_PASSWORD` 写入 App 的 `requiredEnv`。一盒仍将整份 `compose.env` 注入容器，
只适合可信团队本地联调，不承诺容器间秘密隔离。客户端配置与手工修复命令随 `portal-dev-setup` 的
`references/kafka.md` 交付，也见门户《平台 Kafka 接入指引》。

### 4.5 向量库接入

以 `listingKey: "doc-search"` 为例：

```json
{
  "requiredServices": [{ "kind": "vectorStore", "name": "main" }],
  "requiredEnv": ["DOC_SEARCH_VECTOR_DB_URI", "DOC_SEARCH_VECTOR_DB_TOKEN", "DOC_SEARCH_VECTOR_DB_NAME"]
}
```

`vectorStore` 每个 App 至多一条，不收 `envKey`；必须声明这条服务才供给，只写三个键名不会触发。生产批准时
平台建库 `app_doc_search`、只授该库的角色与用户，注入三键：URI `http://vectordb-proxy:19530`、TOKEN
`app_doc_search:<口令>`、NAME `app_doc_search`；换版与重批沿用原值，不静默轮换。这三个键不要写进
`descriptor.env` / envFile，那里的同名值会覆盖平台注入。

两条运维事实（平台侧，App 不用改清单）：① URI 里的 `vectordb-proxy:19530` 只在门户主机的容器网络里可解析；
   落到远端 Docker 主机的 App 要用向量库时，由平台再登记一条同类档案（容器视角地址换成远端主机连得上的地址），
   审批人批准前改选，清单仍写 `main`。② 平台更换或清空向量库实例后，老 App 的库 / 用户不在新实例里，而平台的
   供给记录仍在——重批会沿用旧值、不重建用户，向量调用会报鉴权失败。恢复走 资源池 › 服务 › 「向量库台账」：
   对缺用户的 App「按原口令重建」，平台用台账里保管的口令在当前实例重建库 / 角色 / 用户，口令不变、不用换版。

一盒里 `up` 不常驻向量库；`onebox.sh add doc-search --manifest ./app.manifest.json --image <镜像>` 按需建专用桶、
确认 Kafka 就绪并建 `vectordb` 账号与 `vectordb-` 前缀 ACL、启动 `vectordb` + `vectordb-proxy`，
通过经 WAL 建删临时集合的切换门后登记 `vectorStore:main` 档案、建库 / 角色 / 用户并写入三键。口令写入只显示
`***`，重复 `add` 沿用原值；失败只告警，告警给出重试命令。容器用 `http://vectordb-proxy:19530`，宿主进程改用
`http://127.0.0.1:<VECTOR_DB_PORT>`。arm64 / Apple Silicon 自动从当前资产的 `x-vectordb-arm64-image` 取
`xgent-dev` 镜像，使用 `VECTOR_DB_REGISTRY` 或 puller 的 `REGISTRY`；自动值不写入 `compose.env`，升级后跟随资产。
手工 `VECTOR_DB_IMAGE` 优先且保留，仅供故障恢复；手工覆盖不能证明自动拉取可用。`doctor` healthy 时显示「WAL 走 Kafka」。
本地已有 v0.1.0 实例换 v0.2.0 前，确认可丢弃测试向量后停实例、删向量库卷、清专用桶内 `vector-db/` 前缀，
再重跑 `add`；若 v0.2.0 实例丢卷，重启前还要用 Kafka 管理账号删除 16 个 `vectordb-rootcoord-dml_0..15` 主题。

每个请求都带 `dbName`（REST 体）或 `db_name`（SDK），成功以 `code == 0` 判断。App 在本库内可建删集合与读写，
别的库、建删库、改库属性、用户与角色管理均被拒（HTTP 403）。单实例、无平台备份：App 能从权威数据重建向量，
自行做租户隔离与重试。App 网络上只有代理的 19530，实例的管理口与内部端口不可达。一盒同样把整份
`compose.env` 注入容器，包含 `VECTOR_DB_KAFKA_PASSWORD`，不承诺容器间密钥隔离，仅限可信团队本地联调，
不放真实数据；生产 PM2 不向 App 注入该口令。向量库连续停机不要超过 6 天，否则未落盘写入可能丢失且不报错。
完整说明见门户《平台向量库接入指引》。

在 App 容器中用注入三键跑一遍 2 维测试向量，三个请求都应返回 `code: 0`，搜索结果包含 `id: 1`：

```ts
const uri = process.env.DOC_SEARCH_VECTOR_DB_URI;
const token = process.env.DOC_SEARCH_VECTOR_DB_TOKEN;
const dbName = process.env.DOC_SEARCH_VECTOR_DB_NAME;
if (!uri || !token || !dbName) throw new Error("缺少向量库三键，先重跑 add");
async function vector(path: string, body: Record<string, unknown>) {
  const response = await fetch(`${uri}/v2/vectordb/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ dbName, ...body }),
  });
  const result = await response.json();
  if (result.code !== 0) throw new Error(JSON.stringify(result));
  return result.data;
}
await vector("collections/create", { collectionName: "demo_chunks", dimension: 2 });
await vector("entities/insert", { collectionName: "demo_chunks", data: [{ id: 1, vector: [1, 0] }] });
console.log(await vector("entities/search", { collectionName: "demo_chunks", data: [[1, 0]], limit: 1 }));
```

## 5. 冒烟

打开 `http://localhost/` → 登录页的「本地开发账号」按钮（没有就直接开 `/auth/dev/start`）→ 选 `rockie`（租户 admin + 平台管理员）。

**第 0 步：确认租户已被授予**（否则下面第 1 步无从点起）。新版 `register-app` 在 dev 下会自动授予并
打印 `租户可用应用: …`；没看到那一行（老镜像）就去 平台 › 租户管理 › 选中租户 › 「可用应用」勾上保存（§2.1）。

⚠️ `db:seed:onebox` 只种两个 dev 账号：`rockie@xgent.ai`（admin）与 `liming@xgent.ai`（普通成员）——
**用普通成员再走一遍**。ACL member 基线没到位的问题（`defaultForMember` 没种进 member 角色）
只在非管理员身上才现形，管理员的 `bypass` 会把它整个盖住。

- **micro**：应用市场安装（连带补装依赖）→ 应用中心打开 → 首次出现同意屏时由 coding agent 用测试账号点击「授权并打开」→ iframe 加载 `/apps/<key>/`、`sdk.ready()` 握手 → `sdk.callService("<key>", ...)` 通 → 首次跨应用读数据时自行完成交换授权并验证返回结果 → 切租户看不到上一租户数据。
- **service**（无 UI 走 curl）：

```bash
curl http://localhost/svc/<key>/health           # 平铺 {"service":"<key>","db":"ok"} 或信封 {"ok":true,"data":{"db":true}}
curl -X POST http://localhost/svc/<key>/v1/...   # 缺/错 token → 401/403（四道闸生效）
# 拿一个 aud=<key> 的 TDT（经交换，或 dev 自助 /api/tokens/authorize → /oauth/token）→ 200 信封
```

**micro / service 的健康接口都按 [平台健康判据](health-contract.md) 验证**：运行 skill 自带 `scripts/verify-health.ts`，同时检查 HTTP 与信封的 db 判据；首次接入/修改健康接口还要在隔离环境验证必要依赖故障的 `not-ready`。

## 6. 排查速查

| 症状 | 病根 |
| --- | --- |
| **租户市场里看不到你的 App**（控制台却显示已上架） | **该租户没被授予**（§2.1）。三种成因：① 一盒镜像早于自动授予那次改动（输出里没有 `租户可用应用:` 行）；② 该租户是注册之后才建的；③ 走的是生产路径（本就不自动）。补法：平台 › 租户管理 › 租户 › 「可用应用」勾上保存。**不是发布状态问题** |
| 安装报 `LISTING_NOT_GRANTED` | 同上（这是同一道闸的显式报错形态） |
| `wired into 0 installed instance(s)` | **未必是没写成**：0 = 本次没有改动，含「本来就是对的」。按 §2.2 比哈希判定 |
| `/svc/<key>` 404 | 网关还没发布这个 key：清单缺 `deployDescriptor` / listing 未发布 / `gateway-publisher` 没在跑（`dc logs gateway-publisher`） |
| `/svc/<key>` 502 | 后端没起 / 没听 8080 / 网络别名 `<key>-server` 没命中 |
| `/health` 能访问，但健康检查失败 | HTTP 非 2xx 或信封未满足 `ok:true + data.db:true`；平铺与合法信封都支持，详见 [health-contract.md](health-contract.md)。部署超时还需看启动日志与迁移，不能仅凭包装格式定因 |
| 有效 TDT 被判 `INVALID_TOKEN` | 先检查自省 ok:true 和 data 对象，再校验 data；失败信封/缺 data 为 503，不能回退到顶层 |
| register-app 报 scope `VALIDATION_FAILED` | 声明了别人的 scope 但没列进 `exchangeTargets` |
| 发起交换 401 | `exchangeInitiatorSecret` 未写进已安装实例（先安装再重跑 register-app）或 secret 漂移 |
| 受门路由 503 | 门户三变量（自省地址/SA id/secret）配置不全 |
| `db:seed`/`bun --filter @xgent/<别的 App>` 报 `no packages matched the filter` | **刻意的**：一盒只带四个基础 App，其余 workspace 已删。仅首次空库用 `db:seed:onebox`，升级不播种（§4.3） |
| 读写文件 502 / 503 | 502：`files` 后端没起（`--profile app-files` + `db:files:migrate`）；503 多半是 `FILES_SA_CLIENT_SECRET` 与种子里的 SA secret 不等值（自省回 `SECRET_INVALID`） |
| 视频海报/网格缩略图不出 | 一盒没装 ffmpeg，`PREVIEW_MEDIA_CONVERTER_URL` 应留空（§4.1）；其余预览不受影响 |
| 起了一盒把另一套栈的容器停了 | `COMPOSE_PROJECT_NAME` 没改（§4.2） |

## 应用图标（iconFile）

在清单写图标文件的路径，随版本提交；版本生效时由门户上传到平台存储，并同步到已安装租户：

```json
{ "icon": "file-pen-line", "iconFile": "./brand/icon.svg" }
```

- 路径相对清单文件。SVG / PNG / WebP，≤512 KiB；建议方形、四周少留白，左侧导航里只有约 19px。
- `@xgent/release-cli` ≥0.8.0 的 `publish`、`stage` 与门户的 `register-app` 会读出图片放进清单；自己调接口时，把 `iconFile` 写成 `data:image/svg+xml;base64,…`。只交路径会被拒绝。
- 省略则沿用当前图标，`null` 清空。属展示字段，已上架应用只改图标时自动通过；首次接入与其他治理变更一起等人工审核，审核页可预览。
- 所有显示应用图标的位置都用它，原色、原比例；加载失败回退 `icon` 命名字形，所以 `icon` 仍要填。应用内导航项继续用各自的 `icon`。
- 图片随清单进入清单目录、联调包与跨部署同步，各门户上传到自己的存储，不用逐个部署回填。
- 平台没有配置自用对象存储时，版本照常生效，发布结果带一条提示，图标保持原样；存储写入失败时版本不生效，恢复后可重试。
- 需要支持该字段的门户版本；旧门户会把它当成未知字段转人工审核，图标不生效。

`logoUrl` 与 `iconFile` 不能同时写。`logoUrl` 只接受开发者应用概览「上传品牌图」得到的地址 `/api/assets/app-logo/<本 listingKey>/<64位小写sha256>.(svg|png|webp)`，只在那一套门户有效，清单目录会剔除它。上传接口 `POST /api/v1/developer/apps/:key/logo` 以开发者用户 TDT 和原始图片字节请求（≤2 MiB），要求显式 `developer:action:branding.manage` 与维护者资格；成功返回 `{ok:true,data:{url}}` 并同步已安装租户，平台存储未配置返回 `STORAGE_NOT_CONFIGURED`。租户 App 编辑者不能改图标图片。

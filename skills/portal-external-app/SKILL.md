---
name: portal-external-app
description: "Build, integrate or debug an XGENT Portal App, or convert an existing project into one; for onebox setup use portal-dev-setup, for releases xgent-app-release, for logging use-logging-service. Covers manifest, backend auth, iframe and app exchange."
when_to_use: "Also when a dev plan review or release preflight must decide config ownership (requiredEnv, platform or tenant settings) or where an admin entry belongs (Portal admin page or in-app management). Requests like 'turn this project into a Portal App'."
---

# portal-external-app · Portal App 开发与接入

覆盖外部镜像服务、iframe 微应用及门户仓内独立后端。先确定代码归属、配置层级和调用身份，再只读当前任务相关参考；不因接入任务扩展为发版或重建门户。

**独立 App 本地开发、调试、联调，或判断一盒问题是否阻塞开发计划时，先读 [portal-dev-setup](../portal-dev-setup/SKILL.md)。** 共享一盒中的 App 由所属项目自行维护，没有独立的环境维护者。编写或评审计划时，将本 App 所需的注册、换版、租户授权与安装、迁移等视为项目任务，而非外部依赖。执行计划时，当前项目的 coding agent 自行补齐缺项并复验，不等门户团队或管理员代办。

**目标仓已有可用产品时，先读完[改造已有项目](references/existing-app-conversion.md)。** 已有功能、操作路径和界面默认原样保留，只改门户要求改的部分；重写或删除某项须说明具体原因并经用户确认，替代版验收前不删旧实现。

**路径约定**：本 skill 可整目录拷到任何 repo。`references/`、`scripts/` 相对本 skill 根目录；`app.manifest.json` 属于目标 App 仓库。参考中的 `apps/`、`packages/`、`deploy/` 是门户仓内实现位置，外部项目没有这些路径，不需要克隆门户或创建同名文件。`/apps/<key>/` 与 `/svc/<key>/` 是运行时 URL。

## 配置归属必查

**配置的存储方式由所有权决定，不由历史实现决定。** 新增或修改配置、将已有环境变量纳入 `requiredEnv`、迁移存量配置时，必须先读完 [config-placement.md](references/config-placement.md)，对每个配置项逐一回答：

1. 这个值由谁决定？
2. 不同租户是否可能使用不同的值？
3. 修改它是否真的需要重新部署？
4. 它是基础设施依赖，还是业务运行策略？

即使 CR、PRD 或现有代码已指定环境变量，也不得跳过判断，不照抄其他 App 的参数或默认值。旧代码只在启动时读 env，不证明业务上必须重新部署。发现冲突必须提出异议，说明谁将无法修改、应放在哪一层；归属未厘清前不得照搬。

**租户有权修改或业务上可能因租户而异的值，不得放进 `requiredEnv`。** 即使目前只有一个租户、各租户默认值相同，或值是租户自带的第三方密钥，也要按租户隔离，提供有权限的修改入口。平台默认值与租户覆盖值分别判断。

- **开发计划评审**：按四问核对计划中的配置项、存储位置、修改入口和生效方式。错放的逐项指出并给出修订建议，不能因沿用旧方案而判通过。
- **发布预检**：对照待提交清单中每个 `requiredEnv` 键（含存量）和本次配置变更，按四问核查实际读写路径。错放或归属未明时列出具体项，解决前不提交提案。

| 配置归属 | 当前版本接入方式 |
| --- | --- |
| 数据库、网络地址、证书、部署密钥等启动环境依赖 | `requiredEnv` 声明键与可选生成规格，值由平台供给/注入或管理员维护；修改运行环境需要重启/重部署，不要求为改值重建镜像 |
| 全平台共享、需要随时调整的运行参数 | 平台管理员配置页 `adminPages.platform`；App 存全局值、后端校验 `isPlatformAdmin` |
| 租户可改或可能因租户而异的运行配置 | micro/service 用 `adminPages.tenant` 或 `tenantConfig` 声明 schema，也可由 micro 嵌入自定义页，App 按可信 `tenant_id` 存取 |
| 业务管理：模板、字典、流程、要增删的业务对象、审核发布、监控 | App 内导航的管理分组；租户级由 ACL 授权，平台级后端只认 `isPlatformAdmin` |
| 用户偏好 | 按用户保存，不写全平台环境变量 |

**PostgreSQL：App 声明连接串键，目标品牌的平台管理员选派实例。** 新清单在 `requiredEnv` 列出镜像读取的 `<PREFIX>_DATABASE_URL`，不添加 PostgreSQL 服务条目。预检时同时查 `requiredServices`：`kind: postgres` 的 `name` 是具体服务名，`main` 不代表默认档案。不要照搬其他服务或一盒的名字。已有点名时按[交付与环境供给](references/external-delivery.md#postgresql实例由平台分配)核对实际键名并显式撤回。

业务参数先给代码默认值；只有平台决定、全租户共用且确需在部署时固定的参数，才可列入 `requiredEnv` 并写 `requiredEnvNotes`。可从 SDK/门户基址推导的身份、语言、主题与服务地址不另设人工配置。配额/套餐走平台治理。

**管理员专属操作：配置走 `adminPages`，业务管理走应用内。** 门户的平台级 Tab（控制台 › 应用市场 › 编辑应用）和租户级 Tab（租户 › 应用管理 › 配置）只放每级一份的参数。要列表、增删条目、看业务数据、审核发布或日常运营的管理功能，做进 App 自己导航里的管理分组，按平台/租户管理员身份显示。判据、示例和权限实现见[配置分层](references/config-placement.md#管理员入口配置走管理页业务管理走应用内)。

**配置归属与呈现方式分开选择**：`adminPages.platform` / `.tenant` 均支持 `{ label, path, scopes, schema }`，micro/service 使用同一个门户表单；`tenantConfig.schema` 也支持两种类型。复杂页面可继续声明 `{ route, label }`，此模式才要求 micro + embed。平台值存全局并校验平台身份，租户值按租户隔离。声明示例、GET/PUT 合同和运行件升级要求见本节开头的配置分层文档。

## 先判归属与身份

- **外部 App**：清单事实源在 App 仓库，生产通过发布提案注册；不得给它新增门户 `LISTING_DEFS` / ACL 注册表副本。后端任意语言、独立镜像交付；有前端用 `micro`，无前端用 `service`。
- **门户仓内后端**：仅当前任务明确维护仓内 `apps/*-server` / `*-app` 时读 [仓内后端](references/backend-app.md)。仓内注册、dev:all、部署接线不能套用到已出仓 App。
- **代表门户成员**：自己前端用 SDK；代表用户调另一 App 用令牌交换。**后台代表 App** 用服务账号。写入前先判断数据归用户还是归 App，见 [跨应用交换](references/app-exchange.md)。
- **顾客/学生等终端用户**：走独立的 `kind=enduser` 契约，见 [终端身份](references/end-users.md)，不套成员 OAuth、角色或席位。

## 按任务读取

| 任务 | 参考 |
| --- | --- |
| 把已有项目改造成 Portal App：盘点已有功能、判断哪些必须改、分期与对照验收（写计划和动手前必读） | [改造已有项目](references/existing-app-conversion.md) |
| iframe 前端、导航/主题/路由、SDK 握手和真实浏览器验收 | [微应用开发](references/micro-app.md)，API 细节按其中链接读取 |
| 跨 App 调用、Token Exchange、consent / scope 排错 | [跨应用交换](references/app-exchange.md) |
| 门户 monorepo 内的独立后端开发、数据库与部署接线 | [仓内后端](references/backend-app.md) |
| 对接「日志与监控」：采集、写入、查询、排错与租户隔离验收 | [use-logging-service](../use-logging-service/SKILL.md)；仅在接入该服务时需要安装 |
| 外部镜像交付、迁移、requiredEnv / requiredServices、品牌图 | [交付与环境供给](references/external-delivery.md) |
| 判断已有平台能力：文件、通知、审计、用量、Widget、配额 | [平台能力](references/platform-capabilities.md) |
| 经文件服务上传、列出、下载、版本与存储文件（选接入路径、清单前置、presign/finalize、`sdk.files.*`、空间角色、应用存储、`/latest`、错误码与限流） | [references/files-api.md](references/files-api.md) |
| 上报用量指标（counter 与 gauge、`usageMetrics` 声明与 dims 白名单、整批拒绝的上报合同、两种 reporter 模式、排错） | [references/usage-reporting.md](references/usage-reporting.md) |
| 服务账号签票、租户策略、管理控制面与撤销 | [服务令牌](references/service-tokens.md) |
| 实现/评审资源服务器（四道闸、SDK 鉴权缓存、health、env、认证面划界、配置面） | [集成契约](references/integration-contract.md)；鉴权缓存选型与用法见 [§3.3](references/integration-contract.md#33-app-后端鉴权缓存) |
| 实现 `/health`、出仓迁移、发布镜像或健康检查失败（必读） | [references/health-contract.md](references/health-contract.md)：两种正确实现、实际判据、发布前检查命令 |
| 写 manifest、注册布线、一盒联调、排查 | [注册与接线契约](references/registration-and-onebox.md)；本地一盒操作按 [portal-dev-setup](../portal-dev-setup/SKILL.md) 执行 |
| 外部客户端用 gRPC 连 App（主容器或组件的公开 gRPC 服务、长流、从固定口迁移） | [集成契约 §1.4](references/integration-contract.md#14-公开-grpc-服务) |
| 匿名页、后端直出 HTML、公开站点/独立域名、旧链接或 listingKey 迁移 | [references/public-entrypoints.md](references/public-entrypoints.md)：现有 /apps、/svc、Sites 三种通路及各自责任 |
| 将本 App 的图片/视频/PDF 发布为不过期、可吊销的固定内容 URL | [references/files-stable-links.md](references/files-stable-links.md)：特权 scope 申请、服务态签发、轮询、公开读取与生命周期 |
| 服务账号写进应用空间的文件，要让作者本人在文件管理里看得到 | [references/files-member-docs.md](references/files-member-docs.md)：`onBehalfOf` 署名、成员只读可见、成员内容隐私开关 |
| 门户成员的独立 Web 站点（有后端、持 App Secret 的机密客户端）登录、换码、刷新与撤销 | [references/web-oauth.md](references/web-oauth.md) |
| 门户成员的原生客户端（iOS/Android/桌面）登录与刷新、设备凭证、停用后失效时效、服务端成员查询与事件 | [references/native-clients.md](references/native-clients.md) |
| 顾客/学生等终端用户的完整能力、租户用户中心、托管注册登录、账号与隐私治理 | [references/end-users.md](references/end-users.md)：先区分成员与终端身份，再按任务读认证协议或生命周期接口 |
| CLI、MCP、个人自动化使用门户用户访问密钥，或接入多服务用户密钥目录 | [references/cli-user-keys.md](references/cli-user-keys.md)：受审 `cliAccess` 声明、标准绑定与通用目录 |
| MCP/OAuth 客户端发现元数据，或标准 `/.well-known/…/svc/<key>` 返回 HTML/404 | [references/oauth-discovery.md](references/oauth-discovery.md)：`oauthDiscovery` 声明、匿名元数据、审批、固定提案交付与撤销 |
| 为外部服务写/审对接契约文档 | [references/contract-doc-template.md](references/contract-doc-template.md) |
| 有「每租户最多几个 X」的配额诉求（选模型、数值谁配、已用怎么来） | [references/quota-and-seats.md](references/quota-and-seats.md) |

## 共用约束与验收

- Bun/TypeScript 资源后端用 `@xgent/portal-server-sdk` 统一自省与鉴权缓存。App 只接存储适配器，不另缓存鉴权结果；按 [缓存规则](references/integration-contract.md#33-app-后端鉴权缓存) 选择默认短缓存、可信 Redis 版本校验或严格自省。每个请求仍执行四道闸；前端 ACL 只控制展示。
- **micro App 自带完整导航**：`navItems` 只是交给租户管理员挑选、提升到门户左侧导航的快捷方式候选，安装后默认全部关闭，很多租户不会开启。用户常从应用中心或启动器进入 App 首页，此时 `init.route` 为空。因此每个用户页面都要能从 App 自己的侧栏、顶栏或页内链接到达，不能用 navItems 代替菜单，否则页面会没有入口。详见 [微应用开发](references/micro-app.md#设计红线平台一致性)。
- **本地开发安装 `@xgent/*`**：缺少 `XGENT_NPM_REGISTRY` 或私有仓访问失败时，直接读 [平台私有 npm 安装](../xgent-app-release/references/private-npm.md)，不必等到发版。按文档获取开发者配置后，`npm-token.mjs` 用 App 发布令牌向门户换取只读 npm 令牌，并导出门户返回的 `XGENT_NPM_REGISTRY`，不要猜仓库地址。不 vendor、不以 file/link/tar 顶替，也不改写 SDK 来绕过安装。
- `/health` 按 [健康契约](references/health-contract.md) 验证平铺/信封与依赖故障。业务接口使用门户响应信封，数据不存在不返回路由 404。
- **独立 App 本地调试复用共享 Portal onebox**，宿主热重载也连接同一盒的基础服务。门户仓自身开发用 `bun run dev:all`，不要混连。
- **本地一盒是调试环境，没有真实用户。** coding agent 直接用开发模式登录测试账号，自行完成首次打开应用、跨 App 交换等测试所需的授权与同意操作，继续验证业务结果。不得在开发计划、测试步骤或验收结论中擅自添加“用户本人完成”“不代同意”等限制，也不得停下来等待真人确认。此规则仅适用于本地一盒的测试账号。
- **更新一盒不是重置**：原地升级，保留数据卷、租户身份、配置和密钥；已有 LLM 渠道要在原租户验证仍可调用。不能保留时先停下说明备份或迁移方案，未经明确同意不清数据。见[一盒升级](references/registration-and-onebox.md#4-一盒联调流程)。
- 改造已有项目时，对照原产品的同一任务验收；已有功能缺失或变差是缺陷，不因新版可用而放过。
- 验收跟随本次改动：后端验证真实授权、租户隔离与业务结果；UI 从门户宿主进入真实浏览器验证主路径和关键边界；配置保存后读回并核对实际执行，不能只证明表单能显示。
- 发布操作使用 `xgent-app-release`，按本次 proposal 的审批、部署及网关证据判断交付；源码具备能力不等于目标门户已发布或启用。说明未验证项，不把未运行的检查写成通过。

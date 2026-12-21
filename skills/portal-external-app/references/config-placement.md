# 配置放哪一层

一个配置项放错层，后果都不在开发时出现：业务参数进了 `requiredEnv`，每次发版审批人都要对着一个看不懂的键发愁；
本该随时改的配置做成了环境变量，改一次就得重启或重部署；每租户不同的值写成了全平台一份，第二个租户一来就互相覆盖。
**先确定谁有权决定，再用下表选存储和修改入口。现有代码从哪里读值，不决定它应该存在哪里。**

## 一张表

| 这个配置是… | 放哪 | 谁改 | 生效方式 |
| --- | --- | --- | --- |
| **环境依赖**：地址、连接串、证书、第三方密钥；全平台一份 | 清单 `requiredEnv`（键名，值归平台）。普通 PostgreSQL 库只列 `<PREFIX>_DATABASE_URL`，由审批人分配实例；其他服务按[供给契约](external-delivery.md)声明 | 平台管理员 | 修改运行环境后重启/重部署，无须为改值重建镜像 |
| **部署参数**：如按机器容量固定的 worker 数量；由平台决定、全租户共用 | **先在代码里给缺省值，不进清单**。确实要部署时可覆盖，才进 `requiredEnv`，并且**必须**在 `requiredEnvNotes` 里写清填什么 | 平台管理员（照你的说明填） | 修改运行环境后重启/重部署，无须为改值重建镜像 |
| **全平台一份的参数、要随时改**（平台默认值、平台级开关） | **平台级管理页**：清单 `adminPages.platform` 声明 schema 表单或 App 嵌入页，入口在 控制台 › 应用市场 › 编辑你的应用 | 平台管理员 | 保存后由 App 应用，无须重新部署 |
| **租户可改或可能因租户而异**（如业务超时、阈值、开关） | micro/service：`adminPages.tenant` 或 `tenantConfig` 声明 schema；micro 也可用 `adminPages.tenant.route` 嵌入 App 页面。入口在 租户 › 应用管理 › 配置 | 租户管理员 | 保存后由 App 应用，无须重新部署 |
| **业务管理**：模板、字典、流程规则，要增删的业务对象（渠道、目录条目…），审核发布、监控 | 应用内导航的管理分组（见[下一节](#管理员入口配置走管理页业务管理走应用内)）：租户级用 `aclManifest` 授权（不给 `defaultForMember` ⇒ 默认只有租户管理员能进），平台级由后端只认 `isPlatformAdmin` | 租户管理员及被授权的角色；平台级仅平台管理员 | 保存后由 App 应用，无须重新部署 |
| **每个用户的偏好** | 你自己的库，按 `userId` 存 | 用户本人 | 保存后由 App 应用，无须重新部署 |
| **每租户的密钥**（租户自己的第三方 API key） | 租户级管理页里录入，你的后端加密存库，**只写不回显** | 租户管理员 | 保存后由 App 应用，无须重新部署 |

另外几类**根本不是配置**，别给它们留任何入口：

- **能从平台推出来的值**：门户地址与别的 App 的服务地址（`${PORTAL_BASE_URL}/svc/<key>`）、租户 ID（令牌的
  `tenant_id`，前端 `init.tenant`）、界面语言（`init.locale`）、主题。
- **按套餐开关的功能**：走 `entitlements`（套餐与授予，见 [配额与席位 §9](quota-and-seats.md)），不是你应用里的一个开关。
- **通知偏好**：走平台通知（清单 `notificationEvents`），用户在平台统一管理，不自建。
- **前端构建产物里的环境值**：同一份 dist 会发到好几套门户，**不要用 `VITE_*` 在构建时写死任何环境相关的值**；
  运行时从 SDK 握手（`init`）或你自己的后端拿。

## 管理员入口：配置走管理页，业务管理走应用内

平台管理员和租户管理员的专属操作有三个入口：

| 入口 | 清单声明 | 只放 |
| --- | --- | --- |
| ① 控制台 › 应用市场 › 编辑应用，平台级 Tab | `adminPages.platform` | 平台级**配置** |
| ② 租户 › 应用管理 › 配置，租户级 Tab | `adminPages.tenant` / `tenantConfig` | 租户级**配置** |
| ③ 应用内导航的管理分组，按身份显示 | `aclManifest` + 后端权限判定 | 平台级或租户级的**业务管理** |

**只有配置进 ①②，业务管理一律进 ③。** 对每个管理员操作逐项问：

1. **一份参数，还是一组业务对象？** 配置是每级一份的固定字段（开关、阈值、默认值、策略、单个密钥），整份读、整份写。
   要列表、增删条目、看详情、审核/发布、批量处理的，是业务管理。
2. **要不要看业务数据、在应用里跳转？** 要看调用记录、用量、测试结果，或从列表点进详情，就是业务管理。
   ①② 嵌入页只渲染一页、收起应用导航、不同步内部路由，放不下多页面的管理流程。
3. **设一次，还是日常运营？** 装好后调一次的参数进 ①②；经常要处理的放 ③，管理员用应用时顺手就能做，不必回门户后台找。

拿不准时看它更像一张设置表单还是应用里的一个页面。两种都有的功能拆开：参数进 ①②，对象管理进 ③。同一件事只给一个入口。

| 管理员要做的事 | 入口 |
| --- | --- |
| 业务超时、并发、默认模式、功能开关 | ② schema 表单 |
| 全平台默认值、平台级开关 | ① schema 表单 |
| 租户自带的一个第三方 API key | ② 嵌入页（schema 不收密钥） |
| 维护多条渠道、服务商或路由，并测试连通 | ③ 租户管理员 |
| 字典、标签、模板、流程规则 | ③ 租户管理员，可授权给角色 |
| 监控、告警、本租户调用记录 | ③ 租户管理员 |
| 维护全平台共用的目录或知识条目，并审核发布 | ③ 仅平台管理员可见 |

例如大模型网关：渠道、模型、监控在应用内「管理」分组，租户管理员可见；同一分组里的模型知识、SPI 模型只对平台管理员显示。

### 应用内管理分组怎么做

- **导航**：在应用自己的导航里单列一组（如「管理」）。用户一项权限都没有时整组隐藏，普通成员不会看到空分组；
  无权用户经 `?r=` 或深链直接打开管理路由，显示无权限提示，不白屏。
- **显示依据**：平台级管理项由后端启动接口（如 `GET /api/v1/bootstrap`）按自省结果返回布尔权限，前端据此显示菜单和路由，因为平台管理员身份不在 TDT 和 `init` 里，前端推不出来。
  租户级可用 `sdk.acl.can(pid)`，也可由同一接口一并返回。前端显示只是 UX，每个管理接口仍由后端校验。
- **租户级管理项**：在 `aclManifest` 声明页面和动作，不给 `defaultForMember`。租户管理员（`bypass`）默认全有，也能在权限矩阵里授给自定义角色；
  代码里不写死 `role === "admin"`，否则没法委派。后端按 PID 校验，数据按 `tenant_id` 隔离。
  显式设 `landingPageKey` 指向成员可见的页面：它缺省取第一个页面，若那是管理页，普通成员就看不到整个应用。
- **平台级管理项**：后端只认自省 `isPlatformAdmin === true`，写操作按[集成契约](integration-contract.md#3-运行时鉴权四道闸)用严格自省，可再叠加管理 scope。
  不能靠 `aclManifest` 区分平台管理员：租户管理员 bypass 全部 PID。
  数据存全平台一份，不按当前 `tenant_id` 存。只有操作的是平台租户自己的资源时，才再要求 `tenant_scope === "platform"`。
  验收含负向对照：普通租户管理员看不到这些菜单，直接调接口也被拒。
- **从 ①② 挪进应用内**：把业务管理改成应用内页面后，在清单把对应层级写成 `null`（如 `"adminPages": { "platform": null, "tenant": … }`）。
  提案里省略 `adminPages` 等于不改，门户后台会留着旧 Tab。

## 一条大原则：审批人只懂环境

审批你发版的平台管理员负责的是**环境**：这台机器、这个网络、这些服务和密钥。你的业务参数他不懂，
也**不该被要求懂**。所以：

- 清单里 `requiredEnv` 的每一个键，批准前都**必须有值**（缺了就是 `REQUIRED_ENV_MISSING`，提案留待审）。
  业务参数进了这张表，就等于要求审批人替你做一个业务决定。
- 确需部署时指定的参数，在 `requiredEnvNotes` 里给它写一句「填什么、不确定时填什么」（≤200 字，只写给需要解释的键），
  审批屏会把它贴在键名旁：

  ```jsonc
  "requiredEnv": ["MY_APP_DATABASE_URL", "MY_APP_WORKER_CONCURRENCY"],
  "requiredEnvNotes": { "MY_APP_WORKER_CONCURRENCY": "部署时固定的 worker 数量；不确定时填 4。" }
  ```

- 说明会原样给审批人看：**别写任何值或密钥**。

## schema 组件和管理页分别在哪里

平台/租户决定权限与数据作用域；schema/嵌入页决定呈现方式。

| 场景 | 清单声明 | 谁渲染配置项 | 支持范围 |
| --- | --- | --- | --- |
| 平台管理员配置 | `adminPages.platform: { label, path, scopes, schema }` | 门户通用表单 | micro/service，不要求 embed |
| 租户管理员配置 | `adminPages.tenant: { label, path, scopes, schema }` | 门户通用表单 | micro/service，不要求 embed |
| 独立租户配置 Tab | `tenantConfig: { label, path, scopes, schema }` | 同一门户通用表单 | micro/service |
| 自定义配置页面 | `adminPages.platform/tenant: { route, label }` | App 前端，门户 iframe 嵌入 | micro + embed |

同一层管理页选择 schema 或 route，不能混写。平台与租户可以分别选不同模式。普通数字、枚举、开关配置优先 schema；需要文本、密钥或联动校验时用嵌入页。同一个租户设置不要在 `tenantConfig` 和 `adminPages.tenant` 重复声明，否则会出现两个 Tab。

实现定位（均为门户仓文件，外部项目按本文合同接入）：

- `packages/shared/src/tenant-config.ts`：`AppTenantConfig` 及字段类型；`dto.ts`：`AppAdminPageDecl = AppEmbeddedAdminPage | AppTenantConfig`。
- `apps/api/src/modules/market/{tenant-config,admin-pages}.ts`：字段归一、类型与权限准入。
- `apps/api/src/modules/apps/tenant-config-ticket.ts`：同源管理票及平台/租户授权。
- `apps/web/src/pages/admin/AppConfigSection.tsx`：两级复用的动态表单；`apps/web/src/lib/tenant-config-api.ts`：读写、单位换算与 policy 合并。
- `apps/web/src/components/apps/AppAdminPagePanel.tsx`：按 schema/route 分派；入口分别是 `MarketListingForm.tsx` / `AppForm.tsx`。

## 通用 schema 配置

micro 和 service 均可声明一个 Tab、同源 GET/PUT 路径、所需 scopes 和受限 schema，无须为 App 新增门户页面代码。以下字段结构既适用于 `tenantConfig`，也适用于 `adminPages.platform` / `adminPages.tenant`。

以下为虚构服务 `my-service` 的示例，仅演示分组、单位换算与字段类型；路径、权限、业务字段和默认值由各 App 自行定义：

```jsonc
"tenantConfig": {
  "label": { "zh-CN": "任务设置", "en": "Task settings" },
  "path": "/v1/policy",
  "scopes": ["my-service.read", "my-service.admin"],
  "schema": {
    "type": "object",
    "properties": {
      "execution": {
        "type": "object",
        "title": { "zh-CN": "执行设置", "en": "Execution settings" },
        "properties": {
          "timeout_ms": {
            "type": "integer", "title": { "zh-CN": "最多等待", "en": "Wait limit" },
            "default": 10, "unit": { "zh-CN": "秒", "en": "s" }, "scale": 1000
          },
          "mode": {
            "type": "select", "title": "模式", "default": "auto",
            "options": [{ "value": "auto", "label": "自动" }, { "value": "fast", "label": "快速" }]
          },
          "strict": { "type": "boolean", "title": "严格模式", "default": false }
        }
      }
    }
  }
}
```

- 支持 `integer` / `number`、`select` 静态 options、`boolean` 和 object 嵌套分组；标签、说明与单位支持多语。
  `scale` 表示「界面值 × scale = wire 值」，例如秒→1000 毫秒、MiB→1048576 字节；integer 缩放后必须是安全整数。`default` / `minimum` / `maximum` 使用界面单位；后端 policy/effective 使用 wire 单位。
- 配置 GET 返回 `{ "policy": {…}, "effective": {…} }`。Portal 展示 effective 与继承/覆盖状态；保存前重新 GET 最新
  policy，只合并本次编辑或清除的 schema 路径，再整份 PUT，保留未展示字段。PUT 接收合并后的完整 policy 并返回同一形状。
- 字段缺省时 effective 必须已有应用默认值；旧后端没有返回 schema 所需 effective 字段时，Portal 显示版本不支持并禁止写入。
  schema 的 `default` 不替后端生成 effective，也不自动保存默认值。App 必须在每次读写时重新校验对应层级的管理员和 scopes，不能只信 Portal 签票或浏览器校验。
- schema 声明支持 `type:"micro"` 和 `type:"service"`，scopes 必须已在 listing `scopes` 中。字段新增、修改和撤回都是治理档；
  批准后按 listing 现值对所有租户生效，不进安装快照。不支持自由文本/string、数组、动态选项、远程 `$ref`、脚本或密钥录入。字段最多 100 个；object 从根深度 0 起最多到 4，select 最多 100 个 options，scopes 为 1–20 项。

## 两级管理页（`adminPages`）

schema 示例（字段定义遵循上一节；外层 manifest 的 `scopes` 还须包含两级声明的权限）：

```jsonc
"adminPages": {
  "platform": {
    "label": "平台默认值", "path": "/v1/platform-settings", "scopes": ["my-app.admin"],
    "schema": { "type": "object", "properties": { "enabled": { "type": "boolean", "title": "默认启用", "default": true } } }
  },
  "tenant": {
    "label": "租户设置", "path": "/v1/settings", "scopes": ["my-app.read", "my-app.admin"],
    "schema": { "type": "object", "properties": { "enabled": { "type": "boolean", "title": "启用", "default": true } } }
  }
}
```

- 两级 schema 共用 GET/PUT `{ policy, effective }` 协议，浏览器请求 `/svc/<listingKey><path>`。门户不保存业务配置值；App 的平台端点保存全局值，租户端点按 `tenant_id` 隔离。平台租户只是运行身份，不能把平台默认值误存为仅该租户可见的配置。
- 门户向 `GET /api/admin/apps/:appKey/admin-page-token?level=platform|tenant` 请求管理票，同时携带 `expectedUserId` / `expectedTenantId`。平台级额外要求平台管理员及当前平台租户；两级均要求有效安装、listing 来源一致、声明仍有效、安装 scopes 覆盖声明 scopes。返回 `{ token, expiresIn: 600, serviceBase }`，浏览器只向规范同源服务发送 Bearer，不带 Cookie。
- `tenantConfig` 的 schema 继续走 `tenant-config-token`，权限与租户级 schema 一致。声明撤回立即停止新票，已签票遵循自省资格检查与最长 600 秒有效期。
- `@xgent/shared` 从 0.12.0 提供管理页联合类型。消费方用 `"schema" in page` 分派后再访问 `page.schema` 或 `page.route`；仅 iframe 的组件使用 `AppEmbeddedAdminPage`。需先升级 Portal API 和宿主前端，再提交并批准新声明；升级类型包本身不会升级门户运行件。

配置需要文本、密钥或联动校验等自定义页面时，用嵌入模式。嵌入页仍只放配置，业务管理按[上文](#管理员入口配置走管理页业务管理走应用内)放进应用内：

```jsonc
"adminPages": {
  "platform": { "route": "/admin/platform-settings", "label": { "zh-CN": "平台设置", "en": "Platform settings" } },
  "tenant":   { "route": "/settings", "label": "应用设置" }
}
```

| | 平台级 `platform` | 租户级 `tenant` |
| --- | --- | --- |
| 出现在 | 控制台 › 应用市场 › 编辑你的应用，多一个 Tab | 租户 › 应用管理 › 配置，多一个 Tab |
| 以谁的身份运行 | **平台租户**里的平台管理员（你那一份装在平台租户里的实例） | 当前租户的管理员 |
| 你的服务端怎么判权 | 自省结果 `isPlatformAdmin === true`（且 `tenant_scope === "platform"`）；数据存「不分租户」的那一份 | 令牌的 `tenant_id` + 管理员（`role` / `bypass`）；按租户存 |

- **嵌入模式形状**：`route` 是你应用内的路由（以 `/` 开头，不能 `//`、`..`、编码分隔符）；`label` 是 Tab 名，字符串或
  多语对象（`zh-CN` 必填，≤40 字）。两级都可选，`null` 清空。
- **route 模式只支持可嵌入前端**：`type` 是 `micro`，`openModes` 含 `embed`。service 可声明 schema，不能声明 route。
- **治理档**：新增或改动都会进「发布审核」，因为它决定什么页面以管理员身份跑在门户管理面里。
- **被嵌入时收起你自己的导航**：SDK 握手的 `init.adminPage` 为 `"platform"` / `"tenant"` 时，只渲染那一页，
  不要侧栏、不要顶栏。宿主固定把 `route` 交给你，不同步你的内部路由跳转。
- **平台级的前提**：你的应用要装在平台租户里（每次生产部署会把已上架的应用补装进平台租户，管理员在那里卸载过的除外；没装时 Tab 里会给安装按钮）。平台管理员的
  当前租户不是平台租户时，Tab 里会先让他切换过去，门户不会替他换签票身份。
- **门户读的是 listing 现值**：批准后立刻对所有租户生效，不用等安装快照同步。

### 嵌入页里的密钥字段

通用 schema 表单只有数字、选择和开关，不收文本或密钥。租户自己的第三方 API key 这类值放在你的嵌入管理页
（`route` 模式）里录入，按下面几条做：

- 后端加密存储；读接口只回状态（未配置 / 已配置 / 无效）和脱敏提示，**不回明文**，界面用带文字的状态徽标展示。
- 密钥输入框始终从空开始，**留空 = 保留已存的值**，绝不表示清除。否则脱敏提示或空值会被当成新密钥写回。
- 保存成功后用响应重新渲染并清空输入框，避免再次保存时重复提交密钥。
- 后端按类整份替换的配置（如几组互相独立的服务商设置）分开保存，一次提交全部会覆盖管理员没动过的那几类。
- 已有数据依赖、改了会让存量失效的选择（如已写入向量后的 embedding 模型）要冻结，并在界面说明原因。

## 已有的门户手写配置页

文件管理、大模型网关、知识库等早期应用的租户配置页是门户代码里按应用手写的（签票端点 + 配置 API +
配置区块）。那是过渡做法。当前已发布契约的接入按上表选择；新能力优先扩展通用声明与组件，不再向平台申请按应用写的门户代码。


## 配置接入验收

按本次涉及的配置层级检查：

- 环境依赖：清单键名与镜像实际读取一致，值不进入 manifest/dist；已获批运行件具备所用供给能力。
- 平台配置：租户管理员不能操作；保存全局值后在实际业务路径生效，不误存为平台租户的一份租户配置。
- 租户配置：A 租户修改后无需重部署，实际业务使用新值且不影响 B；非法值拒绝且原值不变；保存/刷新读回一致。schema 表单还要验证单位换算、清除覆盖恢复继承，以及保留未展示字段。
- UI：从门户相应管理入口进入；管理页只展示当前配置内容，权限由后端重新校验。

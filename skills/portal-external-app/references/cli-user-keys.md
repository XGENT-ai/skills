# CLI 与用户访问密钥接入

适用于用户以本人身份从 CLI、MCP 或个人自动化调用 App。人在手机、桌面客户端上登录仍走 [原生客户端授权码与 PKCE](native-clients.md)；无人值守的租户程序走服务账号。

## 清单声明

先确认目标门户已部署支持 `cliAccess` 的数据库迁移、API 和授权页。共享包中的类型存在，不表示某个门户环境已启用能力。旧门户批准一个未知字段，也不证明该字段已进入运行时目录。

在 App 自己的唯一 manifest 中声明并 bump version，通过原有发布提案审批到达；不申请修改门户代码里的服务登记、权限枚举或授权表单。

```json
{
  "listingKey": "my-tool",
  "scopes": ["my-tool.read", "my-tool.publish"],
  "scopeLabels": {
    "my-tool.read": { "zh-CN": "读取本人有权访问的文档", "en": "Read documents available to me" },
    "my-tool.publish": { "zh-CN": "发布本人有权发布的文档", "en": "Publish authorized documents" }
  },
  "cliAccess": {
    "version": 1,
    "scopeCeiling": ["my-tool.read", "my-tool.publish"],
    "requiredScopes": ["my-tool.read"],
    "defaultScopes": ["my-tool.read"],
    "maxTtlDays": 90,
    "bindPath": "/api/v1/user-keys/bind",
    "endpoints": [
      {
        "id": "client",
        "protocol": "my-tool-v1",
        "path": "/api/v1/client",
        "requiredScopes": ["my-tool.read"]
      }
    ]
  }
}
```

- `scopeCeiling` 是用户密钥的独立上限，只含本 App 已声明的自有命名空间权限。主 `scopes` 中的 Files 等依赖权限、平台权限不能照搬进来。管理权限也不会自动进入 CLI 上限。
- `requiredScopes` 为必选项，`defaultScopes` 为初始选择；两者都须是上限的子集，默认选择须包含必选项。实际签发还受安装范围、当前主体资格和用户明确同意限制。
- `maxTtlDays` 为 1–365 的整数；App 在绑定时仍须检查自己的期限和业务限制。
- `bindPath`、端点 `path` 是 App 后端内的绝对路径，由门户拼到受信任的 `/svc/<listingKey>` 下。不能填写 URL、双斜线、路径穿越、编码分隔符、查询或片段。
- `endpoints` 可为空。`id` 在同一 App 内唯一；`protocol` 是稳定的协议标识，可以由多个 App 实现，不是 App 身份。端点必需权限须在 CLI 上限内。

新增、修改、显式 `null` 撤回均属治理变更，pending 时不改变生效目录。省略 `cliAccess` 沿用原值；对象完整替换；`null` 停止新 CLI 授权和服务发现。声明只在 listing 保留一份，不要求逐租户复制。

## 标准绑定协议 v1

门户生成 pending 密钥后，使用仅限该目标及本次所选权限的用户 TDT 调用：

```http
POST /svc/<listingKey><bindPath>
Authorization: Bearer <目标绑定 TDT>
Content-Type: application/json

{"credentialId":"<pending 密钥 UUID>"}
```

App 不接收密钥明文，也不从 body 接收用户、租户、权限或业务授权。绑定端点只接纳直接用户 TDT，拒绝服务身份、交换身份和用户访问密钥；身份取自门户自省，并执行自己的 scope、PID、租户与业务资格校验。

Bun/TypeScript 使用已配置的 `createPortalUserKeyClient`；配置中的 `userKeysUrl` 为可信门户地址下的 `/api/tokens/user-keys`，不能来自请求。

```ts
await userKeys.bindExisting(tdt,
  { userId: actor.userId, tenantId: actor.tenantId, appKey: actor.aud },
  credentialId,
  async (key, confirm) => {
    const binding = await database.transaction(async tx => {
      // 检查期限、所选权限和业务资格；幂等写入本地绑定。
      return bindLocalPolicy(tx, actor, key);
    });
    await confirm();
    return binding;
  });
```

先提交本地事务，再在事务外确认门户目标。确认失败时保留尚不可用的本地记录，以同一 `credentialId` 重试；重复绑定不得扩大原策略。所有目标绑定结束后，门户只激活成功目标，并向用户一次性展示明文。没有成功目标时不得返回可用密钥。

App 的项目、文件或资源白名单由 App 自己维护；复杂设置放在 App 自己的管理面。清单不包含可执行插件、任意请求模板或业务表单 schema。

## 交互式绑定：由用户选择本次范围

需要选择项目、能力等业务范围时，在已审批 `cliAccess` 中增加 `"bindProtocol": "interactive-v1"`，随前端产物交付 **`/apps/<listingKey>/cli-bind.html`**。此选择器是独立静态产物，不依赖普通 App 的 openModes 或 embedUrl。这是双端合同：目标门户须已部署对应 API 和 `/cli/auth`，仅更新类型不够。未声明的 App 沿用上面的 v1；声明后门户不再为该目标签发普通绑定 TDT，也不接受普通 TDT 确认。选择交互式绑定不需要额外的 CLI 参数；登录回跳方式见下文「CLI 登录与退出」。

1. 门户在原 `/cli/auth` 建一条 pending，取得 `POST /api/me/access-keys/:id/targets/:appKey/setup-ticket` 的短票，以 `Authorization: Bearer clib_…` 向受审 `bindPath` POST `{credentialId}`。**仅这个绑定端点**接纳短票，不把它当用户登录或资源 token。App 后端以**自己的平台托管、具有 `token.introspect` 能力的 SA Basic** 向固定门户 `POST /api/tokens/cli-binding/inspect`，JSON `{ "ticket": "<short ticket>" }`。核对返回的 `credentialId` 等于请求 ID，使用门户给出的 `userId, tenantId, appKey, listingKey, appId, installationRevision, scopes, expiresAt, bound`；`expiresAt` 是密钥到期，不是短票到期。短票不晚于 5 分钟、pending 或密钥本身的到期时间。不能指定另一目标或 pending，不能换普通 TDT。
2. 若需选择，返回 HTTP 200 `{ "ok": true, "data": { "status": "configuration_required" } }`，**此时不确认、不创建可用策略**。无需另选且已经按本次范围提交本地绑定、确认同一目标时，可返回 `status: "bound"`。不要返回跳转 URL。门户保留同一 pending 和原 CLI 回调，让用户打开设置；可重新打开以取得新短票，不会创建新 key。首调失败或 App 返回 bound 但门户尚无相符确认时，只能重试同一目标、显式跳过或取消。协议或受审绑定路径发生变化，旧确认不能用于新交互绑定。
3. `cli-bind.html` 是 App 发布的**自包含 HTML**，选择器的 JS/CSS 内联。门户从同源固定产物读取（拒绝重定向），在禁止同源访问的沙箱内运行。不能访问父页、普通 SDK 握手或任意网络；不依赖外部脚本、样式、Cookie 或 localStorage。通过下列专用 `MessagePort` 与宿主交互。`init` 的短票只保存在内存，禁止放入 URL、日志或持久存储。宿主只把 `bind` 的 `body` 原样 POST 到同一个受审 `bindPath`，自动附该短票；调用者不能指定 URL、方法或 header。业务字段不进入门户 API、数据模型或审计。响应经 port 返回 `{id,ok:true,data}` 或 `{id,ok:false,error}`。

```js
addEventListener('xgent:cli-binding', ({ detail: port }) => {
  port.onmessage = ({ data }) => {
    if (data.type === 'init') {
      // 用本 App 的 bindPath 加载可选范围；按需用 id 对应多次调用。
      port.postMessage({ type: 'bind', id: 'options', body: { action: 'options' } });
    } else if (data.id === 'options' && data.ok) {
      renderChoices(data.data, choice => { // 仅在用户显式保存后提交
        port.postMessage({ type: 'bind', id: 'save', body: { action: 'save', choice } });
      });
    } else if (data.id === 'save' && data.ok) {
      port.postMessage({ type: 'return' });
    } else if (!data.ok) showError(data.error);
  };
});
```

4. App 后端对每次选择重新 inspect，按该用户在本租户的当前资格与 `scopes` 校验实际范围；只读选择不得要求写权限。先按本次 `credentialId` 和目标幂等提交本地策略，再用同一 SA Basic 与 `{ticket}` 调 `POST /api/tokens/cli-binding/confirm`。同一绑定的重试不扩大范围；不得采用最后一次选择、空选代表全部、或另外签一把钥匙。失败不报告保存成功。
5. App 的 `return` 仅提示原页读取 `GET /api/me/access-keys/:id/bindings`。未发现该目标已确认时仍停留设置；确认后由用户完成原申请。跳过会摘除该目标并让其未过期票据失效，整次取消撤销 pending。完成时重新检查安装、同意和 scope；零目标、过期或会话主体变化均不交付可用密钥。设置与重试沿用原请求的回调地址和 S256 挑战值。激活后授权页一次性展示密钥；S256 回跳只带一次性码和 `state`，CLI 另行兑换同一把密钥。绑定 App 和 `MessagePort` 不接收密钥或兑换码。

验收从真实 `/cli/auth` 选只读目标，用同一把 key 验所选资源可读、未选资源拒绝、写入拒绝；再验未确认返回、跳过单个目标、整次取消和过期。`apps/api/scripts/verify-cli-binding-browser.ts` 是门户仓内的隔离 App 夹具，外部 App 仓库不包含该脚本，仍须自行联验业务范围。

## App 直接委托签发

不经门户授权页、由 App 自己的设置页给当前用户签一把只进本 App 的密钥时，用同一个 client（门户拒绝服务身份、用户密钥和交换票发起签发）：

```ts
const { binding, secret } = await userKeys.createAndBind(
  tdt,
  { userId: actor.userId, tenantId: actor.tenantId, appKey: actor.aud },
  { name, scopes, expiresAt },
  async key => saveBinding({ credentialId: key.id, ...businessPolicy }), // 回调内提交本地事务
);
```

- 先检查自己的期限、能力和资源约束再调用；回调只拿到已核验的公开 metadata，明文 `secret` 只在返回值里出现一次，展示给用户后不落库、不进日志。
- 绑定回调抛错时 SDK 自动撤销刚签的密钥，并抛 `PortalUserKeyBindingError { credentialId, revocationPending }`；`revocationPending: true` 表示撤销也没送达，保存或展示该 ID 以便稍后重试撤销。签发本身不自动重试，响应丢失时让用户撤销后重建。
- `extend(tdt, id, expiresAt)` 原位续期，明文不变，只限密钥属主本人；跨多个 App 的密钥报 `MULTI_TARGET_KEY`，已吊销报 `TOKEN_REVOKED`。
- `revoke(tdt, id)` 可重复调用。先在本地禁用绑定再调门户；门户撤销失败时即使本地已禁用也要重试。
- `get(tdt, id)` / `getMany(tdt, ids)`（最多 100 个）读门户的可信 metadata，列表页用后者一次取齐。

## 使用与发现

机器入口须显式接纳 `user_access_key`。每次请求先验证门户自省的当前主体资格，再按 `credential_id` 检查本 App 已提交的绑定、资源范围与业务规则；普通 REST 不因登记 CLI 能力而自动接纳长期密钥。

客户端用密钥调用 `GET /api/access-keys/self`，读取 `endpoints`：

```ts
const candidates = self.endpoints?.filter(item => item.protocol === "my-tool-v1") ?? [];
const target = candidates.find(item => item.appKey === configuredAppKey);
// 多提供方时由用户或客户端配置明确选择。
```

每项包含安装代次相关的稳定 `id`、实际 `appKey`、`listingKey`、名称、协议、同源 `url` 与有效权限。没有匹配项或字段缺省时，客户端报告能力不可用；不能猜测服务地址。请求携带 bearer 时禁止跟随重定向。

一把密钥可以同时进多个 App。资源端用自己的 SA 自省时，门户按调用方 SA 所属 App 选出对应目标，返回的 `aud`、`listingKey`、scope 与 ACL 都是本 App 那一份，所以原有 listingKey 校验不用改。本 App 的目标已被摘除，或多目标密钥里没有本 App 时，自省为 `active:false`；只有一个目标的密钥照常返回那个目标，由 listingKey 校验拒绝。

`services.files/spms/llm/skills` 是旧客户端兼容视图；新增 App 不为它新增字段。`xgent-skills-v1` 表示既有 Skills 客户端协议，仅有一个有效提供方时可投影到 `services.skills`；多提供方使用通用目录。能力名与 listingKey 分别演进，不能把旧权限名无条件映射成新权限。

撤回声明不会替用户自动撤销已激活的密钥，也不改变 App 直接委托签发的凭证合同。要停用已有密钥，使用门户撤销或 App 移除目标的既有流程；卸载、主体失格和 consent 撤回继续按当前授权事实生效。

## CLI 登录与退出

新客户端使用 **S256 一次性码**。先确认目标门户的授权页和 API 均已支持该流程。下例中 `portalOrigin` 是门户页面源，`{API}` 是 CLI 预先配置的可信门户 API 源（生产用 HTTPS，本机回环可用 HTTP），不能从回调中取地址。此流程交付用户访问密钥，不使用原生客户端的 OAuth 令牌端点。

### 发起授权

CLI 先仅在本机回环地址监听，再用浏览器打开 `authUrl`。每次登录独立生成随机 `state` 和高熵 `code_verifier`，后者只保存在本机内存，仅在兑换请求体中发送。

```ts
import { createHash, randomBytes } from "node:crypto";

const redirectUri = `http://127.0.0.1:${port}/callback`;
const state = randomBytes(16).toString("base64url");
const verifier = randomBytes(32).toString("base64url");
const authUrl = new URL("/cli/auth", portalOrigin);
authUrl.search = new URLSearchParams({
  redirect_uri: redirectUri, state, client: "my-tool", name: "laptop",
  code_challenge: createHash("sha256").update(verifier, "ascii").digest("base64url"),
  code_challenge_method: "S256",
}).toString();
```

- `redirect_uri` 只接受字面形式 `http://127.0.0.1:<port>/callback` 或 `http://localhost:<port>/callback`，端口 1–65535、无前导零。`state` 为 16–128 位 `[A-Za-z0-9_-]`。`client` 可选，≤64 个可打印 ASCII；`name` 可选，≤100 字符、不含控制字符。默认密钥名为 `<client>@<name>`。
- RFC 7636 校验值为 43–128 个 ASCII 字母、数字或 `-._~`。`code_challenge` 是该值的 SHA-256 摘要经无填充 base64url 编码的 43 个字符，与 `code_challenge_method=S256` 各传一次。只传一项、空挑战值或方法、方法不符、重复或未知参数（包括 `code_verifier`）均拒绝。
- 只有两项新参数都未提供时，存量客户端才沿用 `?key=…&state=…`，密钥仍可能进入浏览器历史。新客户端遇到旧门户或混版不支持时应报告不可用，**不得重试旧模式**。

### 处理回跳

用户登录、完成所需的二次验证后，核对组织，选择服务与权限并确认，按需完成绑定设置。门户保留原请求，只激活绑定成功的目标。CLI **先核对 `state` 与本次原值一致**，只接受以下两组参数之一，各项恰好一次，不接受 `key`：

- 成功：用户在结果页点击返回终端，浏览器才打开 `<redirect_uri>?code=<一次性码>&state=<原值>`。码从激活成功出码起最多有效 **60 秒**，不晚于密钥到期；停留在结果页的时间也计入。收到后立即兑换。
- 拒绝或取消：`<redirect_uri>?error=access_denied&state=<原值>`。CLI 报告已取消，不兑换。设置中取消时门户先撤销 pending。

回环不可达（如远程 shell）时，用户可在结果页手动复制密钥。激活成功但未取得码或码已过期时，返回终端不可用，仍可复制或重新登录。**缺码不代表未签发**。新流程的任何 URL 都不得包含密钥或校验值；不要记录完整回环地址、票据、兑换请求体或含密钥的响应。

### 兑换与退出

CLI 直接向 `{API}` 发送一次请求，**不跟随重定向**，无需 Cookie、Bearer 或客户端密钥。JSON 只传以下三个字符串；`redirect_uri` 与申请时的值逐字相同，不可互换 `localhost` 和 `127.0.0.1` 或改端口。

```http
POST /api/access-keys/cli/token
Content-Type: application/json

{"code":"<回跳码>","code_verifier":"<本机校验值>","redirect_uri":"<原回调地址>"}
```

响应为 `Cache-Control: no-store`。同时检查 HTTP 状态和 `ok`：

- HTTP 200 `{"ok":true,"data":{"key":"<xuak_…>"}}`：返回本次已激活的同一把密钥，不重新签发或扩大权限。安全保存 `data.key`，以 `Authorization: Bearer <密钥>` 调 `GET {API}/api/access-keys/self`，按「使用与发现」核对可用目标。
- HTTP 200、`ok:false`、`error.code=INVALID_GRANT`：码无效、已用、过期、校验值或回调不符、密钥已撤销或已无有效目标，均不透露签发状态。门户先消费码再核验，校验失败也不能复用，并发最多一次成功。
- 请求格式或字段错误返回 400 `VALIDATION_FAILED`；每 IP 每 60 秒最多 60 次，超限返回 429 `RATE_LIMITED`（`error.details.retryAfter` 为需等待的秒数）；依赖不可用返回 503 `PORTAL_UNAVAILABLE`。

兑换失败或响应不明时不重放、不降级，重新发起授权。签发结果不明或遗留密钥不再需要时，到门户个人凭证中核对并撤销。

退出：`POST {API}/api/access-keys/self/targets/<appKey>/revoke`，`Authorization: Bearer <xuak_ 密钥>`，**不带 body**。摘除该 App 目标，最后一个目标摘除时整把密钥吊销；重复调用仍返回 200 `{ revoked: true }`。未知密钥 401，该 App 不是绑定目标报 `TARGET_NOT_ALLOWED`，每把密钥每分钟 60 次。

## 联调验收

1. 用未在门户代码登记过的 App key，经 manifest 注册和安装后，它出现在当前用户可授权的目录中；pending 提案不改变生效目录。
2. 必选和默认权限按声明显示，权限文案来自 `scopeLabels`；未同意、越界、缺必选权限、超过期限时不能签发。
3. 从未登录发起 S256 授权，经登录和所需的二次验证回到原请求，完成 pending → 目标绑定票据 → 本地提交与确认 → 激活 → 回跳兑换 → 自省与服务发现。验证部分绑定失败和全部失败，失败 App 不可使用密钥。
4. pending 期间撤回声明、撤回 consent 或卸载 App，后续绑定和激活不得继续授予该目标；既有 App 直接签发密钥不被 CLI 声明撤回误伤。
5. 实际访问机器入口，验证跨租户、无本地绑定、资源范围越界、撤销密钥及重复绑定。类型和 SDK 单测不代替这条端到端链路。
6. 检查浏览器历史和回环请求，确认成功回跳只有 `code`、`state`，取消只回 `error=access_denied` 和 `state`。分别用独立授权验证重放、错误校验值、换回调地址和过期均无法兑换；只记录参数名和脱敏结果。

# 公开页面、站点与应用身份迁移

本文说明当前接入方式；能力是否已部署到目标门户，要用实际接口和浏览器确认。发布审核通过与后端健康都不能代替公开页面验收。

## 1. 先选入口

| 需求 | 入口 | 前提 |
| --- | --- | --- |
| 匿名 SPA、分享页面 | `/apps/<listingKey>/…` | 匿名页不先强制 SDK 登录；读取的数据仍需业务授权 |
| 后端直接返回 HTML、公开回调 | `/svc/<listingKey>/…` | 平台去掉服务前缀；App 自己区分匿名与受保护路由，公开服务应常驻 |
| 随 App 部署的组件 API / WebSocket | `/svc/<key>.<component>/…` | 组件声明 `http.port`，主 App 与组件上游均可路由；组件自己验证令牌 |
| 主服务的第二个 HTTP 口 | `/svc/<key>.<name>/…` | 主容器声明 `httpPorts`；App 自己验证令牌，见[主容器的第二个 HTTP 口](integration-contract.md#13-主容器的第二个-http-口) |
| 外部客户端的 gRPC 服务 | 门户公开源，按服务名分流 | 主容器或组件声明 `grpc`；App 自己验证令牌，见[公开 gRPC 服务](integration-contract.md#14-公开-grpc-服务) |
| 租户站点、独立域名 | `publicEntrypoints` + Sites 服务 | 入口声明、服务特权、平台站点配置、租户权益及路由就绪 |
| MCP/OAuth 标准元数据发现 | `oauthDiscovery` → 门户 origin 的精确 `/.well-known/…/svc/<key>` | 已部署发现能力的门户、获批声明及匿名后端元数据；见 [OAuth 发现](oauth-discovery.md) |

前两条已经是正式接入方式，不需要为了每个新 App 请求门户增加根级路径。
`publicEntrypoints` 是**站点可以绑定的后端入口目录**，不是“在门户根路径新增一条代理”。
仅声明它，不会让门户根级 `/v`、`/share` 等路径指向你的服务；门户不提供任何 App 专属根路径。
OAuth 发现只开放声明生成的精确 GET/HEAD 路径，不提供任意根路径代理，也不要求打开 `PUBLIC_SITES_ENABLED`。

## 2. 后端直出页必须认识外部路径

例如外部 `/svc/demo/v/abc` 转到后端 `/v/abc`。后端路由可以继续用 `/v`，
但发给浏览器的 URL 必须包含外部 base：公开链接、表单 action、fetch、资源引用、
重定向 Location、口令 cookie 的 Path，以及受保护预览的票据交接。

将这些地址集中从可信的 public base 配置生成；不要只修改“复制链接”字段。
不要信任任意请求自报的 Host 或转发前缀生成外部地址。不同入口的 cookie 名/Path 应避免冲突。
仅换前缀会破坏既有 App 时，应先发布完整路径适配版本，再切换正式链接。

后端 HTML 自己设置 CSP；`embedCsp` 是前端 `/apps/<key>/` 托管策略，不会替代后端公开页的策略。
匿名可达不等于数据公开：token、口令、过期、撤销、租户边界、数据源与提交配额仍由 App 验证。

### 组件 HTTP、WebSocket 与媒体口

平台去掉 `/svc/<key>.<component>` 前缀，把剩余路径交给组件。该入口仅提供 API 和 WebSocket，不承载同源页面，不接入 Sites。门户 Cookie 不转发给组件，组件响应的 `Set-Cookie` 不发给客户端；组件须验证查询参数或 `Authorization` 中自己的令牌。网关为响应设置沙箱 CSP。同源 `wss://` 不需要增加 `embedCsp`；网关重载会以关闭码 `1001` 断开已有连接，客户端应自动重连。

媒体端口不走 `/svc`。组件 `ports` 声明固定端口与协议，宿主和容器口写同一个值；确需成员浏览器直连时显式写 `bindAddress: "0.0.0.0"` 并由运维在目标部署主机放行。`docker-host` 的组件 HTTP 口及固定口都发布在落点主机：前者放行门户主机，后者仅按交付契约给成员浏览器或指定调用方放行。TURN/TLS 443 不由门户提供。

以 LiveKit v1.8.4 为例：信令 HTTP `7880` 用 `/svc/<key>.livekit`；媒体 `7882/udp`、回落 `7881/tcp` 直连落点。清单的 `livekit` 组件声明 `"env": { "LIVEKIT_CONFIG": "" }`，值只放组件环境文件（一盒为 `app-env/<key>.livekit.env`，生产为运维在审批时指定的受管文件），审批抽屉不填。`LIVEKIT_CONFIG` 是一行（JSON 也可作为 YAML 读取）：`port` 为 7880，`rtc.udp_port` 为 7882，`rtc.tcp_port` 为 7881，`rtc.use_external_ip` 为 `false`，`rtc.node_ip` 为客户端**实际可达的落点地址**；`redis.address` 为 `redis:6379`（组件名为 `redis`），`keys` 填本环境自己的 API key/secret。不要把这个文件提交到 App 仓库。客户端与服务端 SDK 直接以 `<门户公开源>/svc/<key>.livekit` 为服务地址，SDK 追加的 `/rtc` 等子路径和令牌查询参数原样到达组件。验收要从部署网络外发布、订阅媒体，并确认实际选择 UDP 7882，而非仅看信令连接成功：LiveKit 服务端日志 `participant active` 一行的候选列表里，被选中的本端候选应为 `udp4 host <node_ip>:7882`。测试客户端不要与部署主机同机运行：同机时组件可经出站 NAT 直接回连客户端，未放行 `7882/udp` 也能通，证明不了放行。

## 3. 复用已有 Sites 能力

清单片段（合并到自己完整 manifest；特权 reason 写实际用途）：

```json
{
  "publicEntrypoints": [{ "key": "pages", "pathPrefix": "/public" }],
  "privilegedServiceScopes": [
    { "scope": "sites.read", "reason": "查询本应用在本租户的站点和域名就绪状态" },
    { "scope": "sites.write", "reason": "为本应用在本租户创建公开站点并管理域名" }
  ]
}
```

同时在既有 `deployDescriptor` 中设置 `alwaysOn: true`。入口最多 8 条；key 小写字母开头，
只含小写字母、数字、连字符，最长 40；pathPrefix 是后端站内绝对路径，不能是 URL，
不能有 query、fragment、点段、空段或控制字符。末尾斜杠会归一化。
省略 publicEntrypoints 保留既有登记；`[]` 弃用所有入口，会影响引用它们的站点。

申报走发布提案治理审核。`sites.read/write` 是服务专用权限，写进
`privilegedServiceScopes` 申请并由管理员批准，不能放入用户 `scopes` 或普通 `serviceScopes`。

平台须打开 `PUBLIC_SITES_ENABLED`，配置站点 baseDomain/入口 DNS，租户具有
`sites.enabled`、`portal.public_sites`，绑定自定义域时还需 `portal.custom_site_domains`。
没有这些前提，应向平台明确反馈缺哪一项，不能仅因声明批准就发链接。

后端以自己的服务账号，逐租户换取 `client_credentials` 服务票，调用：

1. `POST /api/v1/sites { siteKey, entrypointKey, name? }`，同租户、App、siteKey 幂等。
   响应 Envelope 的 `data.site` 含站点事实；平台地址由返回的 code 与平台配置派生，不硬编码域名。
2. 需要自定义域名时 `POST /api/v1/sites/:id/domains { domain, operationKey }`，
   按返回挑战配置 TXT 和入口 DNS，再 `POST /api/v1/sites/:id/domains/:domainId/check`。
3. 四项 ownership/dns/tls/routing 全过才把该域名视为 ready。
   `GET /api/v1/sites/:id` 回读站点修订，路由 appliedRevision 到达目标 revision 才算送达。
4. 暂停用 `POST /api/v1/sites/:id/suspend`；域名释放和归档按响应的修订做并发检查，
   不靠删 manifest 字段假装已经清理完。

租户与应用从服务票推导，不能用请求体指定其他租户。
站点请求按 pathPrefix 重写并保留 query；App 必须适配站点外部 URL。
边缘路由头用于选站而非登录凭证；站点路径会剥除门户 `xg_sess`，
受保护预览需自己的票据交接，不能依赖门户会话 cookie 跨到独立域名。

## 4. 改 listingKey 是身份迁移

改显示名不需要换 key。确需换 key 时，它是新的 aud、服务身份、安装身份和资源所有者，
不能只重发同一镜像或复制业务数据库。迁移必须覆盖旧公开链接、页面版本、口令/撤销/过期、
文件应用空间与授权、内容 schema、加密字段及新旧写入归属。

在双方确认迁移和回滚前保留旧数据库、服务和路由。不能用 HTTP 404、HTTP 200 或 HTML
标题猜 token 属于哪个服务；“不存在”可能返回 200 占位页。切回路由也不会自动搬回新产生的数据。

## 5. 验收与交接

至少检验：正式匿名页真实正文；有效/口令/过期/撤销；GET 与 POST 子请求；cookie/Location；
有权与错误/过期预览；跨租户拒绝；重部署后地址仍可用。HTTP 200 和 `/health` 通过都不够。

反馈平台时交提案号、镜像/版本、失败路径形状、时间、脱敏错误与浏览器 CSP 指令；
不贴链接 token、口令、服务密钥。区分缺少接入说明、平台能力不足与 App 路径适配问题。

## 6. 扩展 CSP 与交付能力门

开发版本已实现 embedCsp 六类精确来源（connectSrc/scriptSrc/styleSrc/fontSrc/imgSrc/mediaSrc），
以及 platformSources 在 script/style/font/connect 四类中的 jsCdn 别名。它只作用于 /apps 托管前端，
不能替代本后端 HTML 的 CSP。生产来源须 HTTPS（connect 另可 WSS），不可通配、带路径/凭据或
unsafe-inline/unsafe-eval 等关键字；增删均需治理审核。省略沿用、null 清空，对象完整替换。

这些能力尚待正式发布与目标门户受控启用，strict 缺省关闭，不能从已有包版本或 whoami 推断已开启。
支持 delivery 的门户按 proposalId 分别确认审批、清单/产物、实际后端及网关；纯前端也等网关。
unknown 不能报成功，superseded 查询后续提案；旧门户无 delivery 时 CLI 明示无法核验网关。
网关失败由平台管理员单独重试，不必重发镜像。Sites 权限与站点修订仍按本文独立核验。

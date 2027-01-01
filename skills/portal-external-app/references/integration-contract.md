# 外部镜像服务类应用 · 集成契约

> 本文是可在 App 仓库独立使用的契约参考；能力以目标平台已发布版本和管理员配置为准。

## 1. 形态与分界

外部镜像 App = 服务端在自己的 repo（任意语言/栈）、独立 Docker 镜像交付。鉴权、统一 :8080 与 `/svc/<key>` 路由遵循门户契约；**`/health` 支持平铺 JSON 与 Envelope，使用平台同一判据**。注册与部署方式如下：

| | 内建 App | 外部镜像 App |
| --- | --- | --- |
| 镜像 | 全部长在同一 runtime 镜像 | 独立镜像（`docker save` tar / 私有 registry，不发公共 dockerhub） |
| 部署 | deploy-controller 按需拉起/缩零 | 由平台按部署描述交付；PM2 进程驱动的单实例与换版语义见 §1.2 |
| 注册 | seed / bootstrap 内建 | `app.manifest.json` + register-app（本地一盒）/ 发布提案审批（生产） |

**App 类型**：有用户前端 → `micro`（前端 dist 由平台同源托管到 `/apps/<key>/`；门户主机与 CDN 入口各提供一份，CSP 相同，入口上的 `/svc` 跨源由网关应答，后端 CORS 名单不用加入口来源）；无前端 → **`service`**（headless：应用市场/应用中心不露卡、不可打开，仅作被调用方；平台控制台清单管理仍可治理，可作依赖被补装）。

### 1.1 随 App 部署的组件

组件随一个 App 的单 key 进程驱动部署，可落在控制器本机或登记的 `docker-host`；也可用开发一盒的 `onebox.sh add`。生产 compose 驱动与共享服务单元不支持组件、卷或挂载。非空 `components` 要求 `alwaysOn: true`。

把下面示例的 `deployDescriptor` 合入自己的 `app.manifest.json`；示例为 `<listingKey>=demo`。LiveKit 和 Redis 镜像均应在本 App 仓库段 `demo` 下使用独立 tag，交付 `amd64` 与 `arm64`；越界组件镜像会在治理提案中点名，由审批人决定。别把生产节点直接拉公共镜像作为交付前提。

```json
{
  "deployDescriptor": {
    "image": "registry.example.test/apps/demo:v1",
    "port": 8080,
    "alwaysOn": true,
    "resources": { "cpu": "1.00", "memMi": 256 },
    "volumes": [{ "name": "recordings" }],
    "mounts": [{ "volume": "recordings", "target": "/data" }],
    "components": [
      {
        "name": "livekit",
        "image": "registry.example.test/apps/demo:livekit-v1.8.4",
        "env": { "LIVEKIT_CONFIG": "" },
        "http": { "port": 7880 },
        "ports": [
          { "container": 7881, "host": 7881, "protocol": "tcp", "bindAddress": "0.0.0.0" },
          { "container": 7882, "host": 7882, "protocol": "udp", "bindAddress": "0.0.0.0" }
        ]
      },
      { "name": "redis", "image": "registry.example.test/apps/demo:redis-v7" }
    ]
  }
}
```

| 字段 | 写法与归属 |
| --- | --- |
| `components[].name`, `volumes[].name` | 各自唯一，小写字母开头，1–31 位小写字母、数字或连字符，不能叫 `server`。最多 6 个组件、4 个卷。 |
| `mounts` | 主容器和组件均可声明 `{ volume, target, readOnly? }`；引用本描述的卷，目标是容器内绝对路径，不含逗号和控制字符，同一容器内不重复。 |
| `args`, `resources` | `args` 追加到镜像入口，最多 32 项，每项最多 1024 字符，不含控制字符。`resources.cpu` 是大于 0 的核数字符串，整数和小数各最多两位；`memMi` 是 64–262144 整数 MiB。 |
| `grpc` | 组件的公开 gRPC 服务，规则与主容器相同，可以与 `http` 并存，也可以只声明它。见[公开 gRPC 服务](#14-公开-grpc-服务)。 |
| `ports`, `http` | `ports` 由 App 固定，宿主与容器口等值；与主 `extraPorts` 全体宿主口不重复，不用平台保留口或 80/443。缺省 `tcp`、绑定 `127.0.0.1`；主 `extraPorts` 与组件 `ports` 同形，也可写 `"protocol": "udp"`。`http.port` 只声明独立于同组件固定口的容器监听口，`http.hostPort` 归平台，清单值会被忽略。见[组件 HTTP、WebSocket 与媒体口](public-entrypoints.md#组件-httpwebsocket-与媒体口)。 |
| `env`, `envFile` | 清单的组件 `env` 列出组件需要的全部键，值一律 `""`。每个声明键在批准前须有来源：平台在审批抽屉按组件填的非密钥单行值，或该组件受管环境文件（部署控制器主机 `/etc/xgent/` 下，审批时按组件指定）里的同名键；缺任一键不能批准。含密钥的键只放环境文件，抽屉里留空。组件清单不能带 `envFile`。文件用单行 `KEY=value`，按字面读取，不支持裸 `KEY`；同一键不能既在抽屉填值又写在文件里，否则部署在准备阶段失败。 |

组件只接 App 专属网络，以组件名互访，例如 `redis:6379`。组件之间不保证启动顺序，也不等待就绪；容器带 `unless-stopped` 重启策略，依赖其他组件的进程须能重试或随重启恢复。主服务保留原来的网络，再接入专属网络，别名 `server` 和 `<key>-server`。组件不接门户共享网络，也不继承主服务的连接串、服务账号密钥或其他组件值。本机和 `docker-host` 不通过组件网络访问平台库；[开发一盒](registration-and-onebox.md#用-add-部署带组件的-app)不承诺与平台服务隔离。

**部署与移除。** 镜像、受管文件和命令参数先检查。远端的每项 `args` 与挂载目标须能用字母数字和 `. _ : / = @ + , -` 组成，不能含空格或引号；不满足在准备阶段失败，不动旧容器。之后先收敛组件，再换主服务。只换主镜像不重建组件；组件变更可能连带重建主服务。组件启动失败即部署失败，已完成的组件改动不自动回滚、未到换主步骤时旧主仍在。远端删旧成功而 SSH 中断时，新实例可能尚未起来；恢复网络后从「服务部署」重试，同名新旧容器不并跑。主 `/health` 指示部署 ready；没有独立组件探活闸。组件没重建不等于 WebSocket 不断，客户端按公开入口的重连约定处理。

**卷与落点。** 删除组件声明或在平台执行 stop 会拆除相应容器，租户卸载不触发拆容器。同一 listing 在同一落点换版和 stop 保留具名卷；卷不随落点迁移。即使首次主健康失败，原落点也可能留有组件；撤掉组件的新版本在部署成功前同样如此。此时先在原落点 stop 成功，再清落点或清空整个描述。换主机后会创建空卷，按业务另行备份和恢复。

### 1.2 PM2 进程驱动与 WebSocket

- **稳定态**：在 PM2 部署使用 Process 驱动时，非共享 App 的主后端是一个容器，容器名和宿主发布口固定；`/svc/<key>` 只有一个上游，没有多副本或粘滞路由。`alwaysOn: true` 使宿主打开 App 时跳过部署状态闸，也是声明公开入口的前提。当前没有按空闲缩到零实例的机制；`alwaysOn` 不消除换版停机。
- **原地换版**（已有 `/svc` 路由、同一落点、同名同宿主口、非共享单元）：如声明了 `migrateArgs`，先在旧实例仍服务时执行迁移；换容器时先 `docker rm -f`（SIGKILL、无宽限），再 `docker run`。新旧实例不重叠，路由不撤；无实例监听时可能返回 502，新实例开始监听就会收到 `/svc` 流量，**早于部署健康检查通过**。应用应完成接流所需的初始化再监听，且在向客户端确认写入前持久化，不依赖 SIGTERM 保存已确认的写入。
- **不承诺上述接流时点**：PM2 首次发布要等有运行证据才能发布路由；换容器名或改变上游地址另走部署路径；共享单元可让多个 key 共用一个容器，也可能直接复用容器而不重启；Compose 驱动不适用上述换版约定。
- **WebSocket**：`/svc/<key>` 透传 WebSocket Upgrade。每次实际网关 reload 都会以关闭码 `1001` 断开在途 WebSocket。网关按整体配置发布，产生新代次时会重载；其他 App 或站点变更也可能触发，不能按本 App 每次发版推断。客户端把 `1001` 和异常断开当作常规事件，退避重连并重新鉴权。

### 1.3 主容器的第二个 HTTP 口

主服务除 `port` 外还要公开另一个 HTTP 面（例如给自有节点、客户端用自己的令牌访问的 API）时，声明 `httpPorts`。平台把它发布为 `<门户公开源>/svc/<listingKey>.<name>`，不需要申请域名或证书。独立容器的 HTTP 面仍用[组件](#11-随-app-部署的组件)的 `http.port`。

```json
{
  "deployDescriptor": {
    "image": "sample-app:1.2.0",
    "port": 8080,
    "healthPath": "/health",
    "migrateArgs": ["migrate"],
    "alwaysOn": true,
    "httpPorts": [{ "name": "host", "port": 8090 }]
  }
}
```

`deployDescriptor` 是整份描述，不是局部更新：在原有描述上增加 `httpPorts`，`image`、`migrateArgs` 等字段照旧保留，缺 `image` 会在提交时被拒。

| 字段 | 规则 |
| --- | --- |
| `name` | 路径里的名字。小写字母开头，1–31 位小写字母、数字或连字符，不能叫 `server`，不与其他 `httpPorts` 或 `components` 重名 |
| `port` | 容器内监听口。不等于主口（缺省 8080），不等于任一 `extraPorts[].container`，彼此不重复；监听 `0.0.0.0` |
| `hostPort` | 归平台分配，清单不写；写了会被忽略并在发布响应的 `warnings` 说明 |

最多 4 条，非空时要求 `alwaysOn: true`。门户与一盒须是支持 `httpPorts` 的版本：较早的版本照收清单但不出这条路径，访问一直是 404，升级后重新发布一版才会分配端口。与其他应用共用一个后端容器的套件成员不能声明，提交后批准会被拒并点名成员。

- **认证归 App。** 门户不检查这条路径上的令牌，任何人都能连到它：App 必须对每个请求验证自己的令牌，未认证返回自己的 401。不要把主口上依赖门户令牌的接口搬过来而不加认证。
- **请求如何到达。** 前缀 `/svc/<listingKey>.<name>` 会被去掉，其余路径与查询参数原样到达，`Authorization` 保留。门户 Cookie 不转发，响应的 `Set-Cookie` 不返回；响应带沙箱 CSP，不能当同源页面入口。
- **长请求与大文件。** 普通 HTTP 长轮询和流式上传可以跨越网关重载；WebSocket 仍按 §1.2 以 `1001` 断开并重连。
- **空档怎么处理。** 换版没有新旧重叠，期间返回 502；应用停止、下架或名字未声明时返回 404。两者响应体都为空。客户端把它们当作暂时不可达退避重试，不要当成令牌失效。
- **审批。** 新增、改名、改容器口或移除都进「发布审核」，说明会列出公开路径；重复提交同一声明不会产生变更。
- **换名要分清先后。** 新名字会得到新的宿主口。被撤下的口不能在同一次变更里交给 `extraPorts` 或组件固定口，先发布撤下，确认旧路径已返回 404，再复用。

**从 `extraPorts` 迁移。** 原来用 `extraPorts` 把 HTTP 口直接开在主机上的，删掉那一条，改成同一容器口的 `httpPorts`，再把客户端基址换成 `https://<门户>/svc/<listingKey>.<name>`。原主机端口随该版本部署撤除，需要平滑切换时先让客户端能配置基址。gRPC 用[公开 gRPC 服务](#14-公开-grpc-服务)；其他非 HTTP 协议仍用 `extraPorts`。

### 1.4 公开 gRPC 服务

外部客户端要用 gRPC 连你的 App（例如自有节点、运行主机）时，在主容器或组件上声明 `grpc`：一个容器口，加上这个口公开的服务全名。客户端直接用门户公开源作地址，不需要申请域名、证书或主机端口。

```json
{
  "deployDescriptor": {
    "image": "sample-app:1.2.0",
    "port": 8080,
    "alwaysOn": true,
    "grpc": { "port": 50051, "services": ["sample.v1.NodeService"] },
    "components": [{
      "name": "relay",
      "image": "sample-app:1.2.0",
      "args": ["relay"],
      "grpc": { "port": 50061, "services": ["sample.v1.RelayService"] }
    }]
  }
}
```

`deployDescriptor` 是整份描述：在原有描述上增加 `grpc`，其他字段照旧保留。

| 字段 | 规则 |
| --- | --- |
| `port` | 容器内监听口，明文 HTTP/2（h2c），监听 `0.0.0.0`。不等于同容器的主口、`httpPorts[].port` 或组件 `http.port`。每个容器最多一个 gRPC 口，一个口可以承载多个服务 |
| `services` | 1–8 个服务全名（`包名.服务名`，与 `.proto` 一致），每个最长 200 字符，必须带包名，不能以 `grpc.` 开头（反射与健康服务不能公开） |
| `hostPort` | 归平台分配，清单不写；写了会被忽略并在发布响应的 `warnings` 说明 |

要求 `alwaysOn: true`。与其他应用共用一个后端容器的套件成员不能声明。门户与一盒须是支持 `grpc` 的版本：较早的版本不认识该字段，也不会出路由。

- **服务名全平台唯一。** 网关按服务名找到 App，所以包名要带上自己产品的名字，不要用 `api.v1` 这类通用包名。已被别的 App 占用时提交即拒，并点名占用者；两个待审提案声明同一个服务时，后批准的那个被拒，提案保持待审。
- **只有列出的服务可达。** 同一端口上没列出的服务返回 `Unimplemented`，内部服务与公开服务可以共用一个口。
- **认证归 App。** 门户不检查令牌，任何人都能连到这些服务。App 必须对每个调用验证自己的令牌，未认证返回 `Unauthenticated`。门户 Cookie 不转发，响应的 `Set-Cookie` 不返回；其他元数据（含 `authorization`）与 trailer 原样透传。
- **长流。** 支持一元、客户端流、服务端流与双向流，不缓冲，没有请求体大小上限，静默的流不会被网关切断。网关重载不影响进行中的流。中间网络仍可能回收空闲连接，客户端应开启 HTTP/2 keepalive。
- **换版。** 换版没有新旧重叠：进行中的流会断，期间新调用得到 `Unavailable`。客户端退避重连，并能续上未完成的工作。
- **`Unimplemented` 也可能是暂时的。** 应用停止、下架、换了容器口但新版还没部署成功时，都会得到 `Unimplemented`。已知该服务存在的客户端应降频重试，不要当成永久错误退出。由网关返回时，HTTP 状态是 404 且没有 `grpc-status`（`grpcurl` 显示 `unexpected HTTP status code … 404`）；由 App 返回时是 HTTP 200 加 `grpc-status: 12`，说明服务已连到但没有这个方法。
- **审批。** 新增、改口、增减服务都进「发布审核」，说明会列出每个服务和所在容器；调整书写顺序不产生变更。只改服务名不重启容器。
- **与租户安装无关。** 路由随清单获批和后端部署生效，不要求租户先安装；按租户限制访问由 App 用自己的令牌判断。
- **不支持 gRPC-Web。** 浏览器页面用 `/svc` 上的 HTTP 接口。

**地址从哪来。** 就是主容器里的 `PORTAL_BASE_URL`：`https://` 用 TLS，缺省端口 443；一盒是 `http://` 明文，带实际端口。在 `requiredEnv` 里声明这个键，平台没有配置公开源时会在批准前拦下。不要另设一个地址配置项；把它展示给用户或写进节点配置即可。客户端库只收 `host:port` 时这样解析：

```js
const url = new URL(process.env.PORTAL_BASE_URL);
const tls = url.protocol === "https:";
const target = `${url.hostname}:${url.port || (tls ? 443 : 80)}`;
```

- 平台注入时，门户公开源变化会自动换版并带上新值。`deployDescriptor.env` 或 `envFile` 里手填了同名键时以手填值为准，公开源变化不会更新它，由填写者自己改。
- 只有主容器会注入。组件要用这个地址，在组件 `env` 里声明键并由平台填值，同样由填写者更新。
- 只有门户公开源这一个主机名可用，租户自定义域、公开站点域名和 CDN 入口域名都不行。

**从固定口迁移。** 原来用 `extraPorts` 或组件 `ports` 把 gRPC 口开在主机上的：

1. 先看固定口怎么绑定。声明 `grpc` 后，指向同一容器口的 TCP 固定口只能绑 `127.0.0.1`（缺省值），否则提交被拒。
   - 原来绑 `0.0.0.0`、客户端直连主机端口：新版本一部署旧地址就断，新旧不能并行。先让客户端能改地址，再安排切换窗口。
   - 原来绑回环、由部署主机上的其他反向代理转发：旧入口继续可用，可以逐台切换。
2. 在原有描述上加 `grpc`，发布并确认新地址可用。第二种情况下保留固定口。
3. 客户端全部改用门户公开源后，再发一版删掉固定口。

## 2. 交付物（外部团队 → 平台）

1. **后端镜像**：容器内监听 **8080**（可由 env 覆盖，编排统一注 8080）；服务名/网络别名 **`<listingKey>-server`**（容器形态的网关声明地址 `<listingKey>-server:<deployDescriptor.port>` 按此 DNS 命中）；多架构 **amd64 + arm64**（生产集群 amd64）；**不烘焙 `.env`/密钥**。⚠️ 主服务只需要认这一个**容器口**（要公开第二个 HTTP 面或 gRPC 服务时另按 §1.3、§1.4 声明）；发布到宿主机的哪个口（`deployDescriptor.hostPort`）归平台按环境分配，别在镜像或 manifest 里把它当常量依赖（详见 registration-and-onebox.md）。
2. **`app.manifest.json`**（见 registration-and-onebox.md）。
3. **env 契约表**：逐个列镜像**实际读取**的变量名。⚠️ 镜像内部若用自有前缀（知识库读 `XGENT_PG_DSN`，门户契约别名 `KNOWLEDGE_DATABASE_URL`；且**不读裸 `PORT`**），必须写清映射，编排按镜像认的名字注入。
4. **运维口径**（没有默认答案，必须显式声明）：
   - **迁移 argv**：迁移文件**必须在镜像里**，二进制上给一个迁移入口（如 `--role migrate`），
     由 `deployDescriptor.migrateArgs` 在**换容器前**以一次性容器执行。
     要求：幂等 · `pg_advisory_lock` 包住 · 失败非零退出 · expand-contract 前向兼容。
     不用镜像外的迁移脚本（门户拿不到对方仓的脚本，对方 CI 也连不到门户的库），也不在启动时自迁
     （迁移失败会变成崩溃循环，并挤占健康检查窗口）；
   - 是否需**每租户 bootstrap**：业务表 FK 自己的 `tenants` 表就需要——首次写入前 `INSERT INTO tenants (id, slug) VALUES ('<门户租户UUID>','<slug>') ON CONFLICT DO NOTHING`，`id` **必须等于门户租户 UUID**（自铸 uuid 会在首写触发外键冲突）；`tenant_id` 只是普通列则无需；
   - `/health` 判活口径（§4）。
5. **对接契约文档**：按 contract-doc-template.md 的结构写（路由→scope→PID 表、env、运维命令、信任边界）。

## 3. 运行时鉴权（四道闸）

每个受保护请求：取 `Authorization: Bearer <TDT 或端点已接纳的长期凭证>` → 由 SDK 从缓存取有效声明，未命中或须实时复核时才调门户自省 → 执行四道闸。Bun/TypeScript 使用 `@xgent/portal-server-sdk` 的 `createPortalAuthenticator`（从平台私有包仓安装，不 vendor），缓存接线见 [§3.3](#33-app-后端鉴权缓存)；其他语言实现同一鉴权契约。

```
POST {PORTAL_INTROSPECT_URL}            # 如 http://portal-api:3000/api/tokens/introspect
  Authorization: Basic base64(<saClientId>:<saSecret>)
  body: { "token": "<Bearer 凭证>" }
→ 200 { "ok": true, "data": {
    "active", "kind": "user"|"service", "principal_id", "credential_type", "credential_id", "aud", "listingKey", "azp",
    "tenant_id", "user_id", "scopes": [], "role", "isPlatformAdmin", "bypass", "groups",
    "permissions": [{ "pid", "scope", "relations"? }]|null, "aclStamp", "exp"?,
    "name", "avatar_url", "plan", "tenant_scope" } }
```

1. **身份**：端点显式允许 user/service；用户态检查 `(claims.listingKey ?? claims.aud) === 你的 listingKey`，否则 401 `INVALID_TOKEN`。服务态 aud 是来源 SA clientId、azp 是来源 App，按端点用途校验，不能把来源当目标；
2. **scope** ∈ `claims.scopes`，否则 403 `INSUFFICIENT_SCOPE`；
3. 用户结构性管理操作看 `claims.role === "admin"`；服务身份不能携带用户角色进入此闸；
4. 用户细粒度操作校验 PID，并执行命中授予的 `scope`（own/team/all）与 `relations`。字段必须保留、校验并在业务查询中收口；不支持受限范围时拒绝该授予，不能升级成 all。纯服务端点按 scope、来源及业务绑定授权。

如端点是**平台级跨租户**读/写，在上述四道闸外另加 `claims.isPlatformAdmin === true`。该值由 Portal 在每次自省时按 `user_id` 检查其是否为平台租户 active admin，与当前 `tenant_id` / `role` / `bypass` 独立；它是自省派生信息，**不在 TDT JWT claims 里**。不能用当前租户 admin、平台租户 ID 比较或前端头推导全局身份。

展示与租户字段：`name` / `avatar_url` 仅当令牌 scopes 含 `userinfo.read` 时有值（昵称优先于姓名），否则及服务态恒为 `null`；`plan` 是租户套餐（`free` / `pro` / `ultra` / `unlimited`）；`tenant_scope` 在令牌所属租户是平台租户时为 `"platform"`，否则 `"tenant"`，平台级身份仍以 `isPlatformAdmin` 为准。

硬形状（外部实现最常炸的四处）：

- **信封与故障**：门户响应先检查 `ok === true` 且 `data` 为对象，再校验声明；`ok:false`、缺/null data、坏 JSON、非法声明、自省 HTTP 401/403/5xx 或超时均返回资源端 503。不能从失败信封回退到顶层；合法 `active:false` 或真实到期才是 401。若实现兼容裸声明，只能在根本不存在 ok 字段时走独立完整校验分支。
- **主体与凭证类型**：service 允许 tdt/service_access_key，user 允许 tdt/user_access_key；未知类型、互串类型返回 503。缺省 kind 仅兼容完整合法用户声明，不能推断服务身份。principal_id 是主体 UUID，user 时须与 user_id 一致；service 无 user_id/role/groups/permissions，bypass/isPlatformAdmin 为 false。用户长期 key 只在明确迁移的机器入口启用，并逐请求核验 credentialId 对应的本地业务绑定；普通 REST 默认只接纳 tdt/service_access_key。
- **到期**：TDT 的 exp 必须存在且非 null；无过期长期 key 可省略（兼容旧 null）。exp 是非负安全整数 Unix 秒；0 为已到期，负数/非数值为 503。命中缓存仍判真实到期，不滑动续期或伪造到期，见 [§3.3](#33-app-后端鉴权缓存)。
- **全局身份字段**：`active:true` 始终带布尔 `isPlatformAdmin`，服务态恒为 `false`。Portal 在自省时实时计算；短缓存会延迟身份更新。平台级跨租户及其他要求实时复核的操作用严格自省。
- **门户三变量 all-or-nothing**：自省地址 + SA clientId + SA secret **全缺** → 门户鉴权停用、受门路由 503；**缺一不全** → 启动 fail-fast 打印缺失变量。避免半配置静默放行。
- **租户隔离**按 `claims.tenant_id`（永不信任请求体）；限流自建 `(aud, tenant)` 每分钟窗口（参考默认 600/min）。
- **一致性夹具**：非 TS 实现用 `@xgent/shared` 发布物里的 `fixtures/auth-contract.json` 做解析测试：`bases` 是三类主体的合法声明，`cases` 逐项改字段并给出期望 `active` / `inactive` / `protocol_error`（后者即资源端 503），`cacheCases` 覆盖缓存键隔离。

**批量判 PID**：自省已带 `permissions`，一般在本地判即可。需要门户按当前授予现判时，用同一把 SA 凭证调：

```
POST {API_BASE_URL}/api/v1/acl/check
  Authorization: Basic base64(<saClientId>:<saSecret>)
  body: { "token": "<Bearer 凭证>", "pids": ["<listingKey>:action:x", ...] }
→ 200 { "ok": true, "data": { "active", "results": [{ "pid", "allowed", "scope", "relations"? }] } }
```

令牌无效时 `active:false`、`results` 为空；非成员主体（服务态等）每项一律 `allowed:false`。长期凭证没有 TDT 时改传 `{ tenant_id, user_id, listing_key, pids?, explicit_pids? }` 查该用户此刻的在职、角色、席位与授予（见 [原生客户端 §4.1](native-clients.md)）；其中 `explicit_pids` 返回 `explicitlyHeldPids`，只算显式授予、不认管理员 bypass，最多 1000 项。

**错误码**（完整目录以 `@xgent/shared` 导出的 `ERROR_CODES` 为准）：

- 调自省 / acl/check 时：缺 Basic 凭证 → HTTP 403 `FORBIDDEN`；SA 不存在、密钥错、SA 停用或缺 `token.introspect` 能力 → HTTP 200 + `SERVICE_ACCOUNT_NOT_FOUND` / `SECRET_INVALID` / `CAPABILITY_NOT_GRANTED`；门户鉴权依赖超时 → 503 `PORTAL_UNAVAILABLE`。这些都按上面的信封规则在资源端转成 503，不是 401。
- 资源端（`@xgent/portal-server-sdk` 的约定）：坏令牌或 listingKey 不符 → 401 `INVALID_TOKEN`；缺 scope → 403 `INSUFFICIENT_SCOPE`；主体类型不允许或无 PID 授予 → 403 `FORBIDDEN`；门户不可用或协议错误 → 503 `PORTAL_UNAVAILABLE`。
- 门户签用户票（`POST /api/tokens/mint`）时常见：`CONSENT_REQUIRED`（带 `appName`、`scopes`，引导用户授权）、`SEAT_REQUIRED`（席位制 App 未分配席位）、`APP_DISABLED`；令牌交换另见 [跨应用交换](app-exchange.md#排错决策树)，服务态签发见 [服务令牌](service-tokens.md)。

**三种令牌来路 × 授权姿势**：

以下表格描述成员/服务端点。若 App 还面向终端用户，按 §3.2 单独开放具名端点，不放宽这些后台闸。

| 来路 | kind | user_id | 授权依据 |
| --- | --- | --- | --- |
| 自己前端（宿主注入 / callService） | user | 有 | scope + PID/ACL |
| 其他 App 令牌交换（如 files→omni-parser） | user | 有 | 同上；scope 交集及 consent 见 [跨应用交换](app-exchange.md)；`azp`=发起方（出处归因） |
| 服务账号 client_credentials（服务直调） | service | **无** | **只按 scope**（permissions 空、bypass=false、isPlatformAdmin=false，勿走 PID 门；用户拥有的写操作应拒绝） |

### 3.1 服务账号从哪来：平台代建 vs 租户自助

有**两条**路会产出打给你的 `client_credentials` 凭证，两条铸出来的令牌形状一样（`kind:"service"`、
`user_id:null`、`azp` = 某个 listingKey、`tenant_id` 钉死），你的闸**一个字都不用改**。区别只在谁建、
建给谁：

| | 平台代建（平台预置 / manifest `serviceScopes`） | 租户自助（租户管理员，控制台路径 `/admin/service-accounts`） |
| --- | --- | --- |
| 建的人 | 平台管理员 / 你的 manifest 声明 | **租户自己的管理员**，不经平台 |
| 典型用途 | 你的服务端调门户（files/notification/audit/seats…） | 该租户的采集器、脚本、CI **调你** |
| 租户范围 | 由平台决定（可 `all`） | **恒 allowlist=[他自己那一个租户]**，请求体里出现别的租户 id 直接 `VALIDATION_FAILED` |
| `azp` | 平台服务账号的 `ownerAppKey`；manifest 注册默认绑定自己的 `listingKey`（`serviceScopes` 是 scope 字符串数组） | = 租户选的那个已装 App 的 listingKey（**用户填不了、也不用填**） |
| 可选 scope | `serviceScopes` / `privilegedServiceScopes`（可含 SERVICE_ONLY，走审批） | **只有 `scopes`（用户态那份清单）里、属于你自己命名空间的那些**；平台基础 scope 与 SERVICE_ONLY 一律不可选 |

**⚠️ 对你的唯一要求，就在最后一行**：租户自助的 scope 池取的是**该租户安装你时那份 `apps.scopes`
快照**（= manifest 的 `scopes`），不是 `serviceScopes`。所以——

> 一条只写在 `serviceScopes` / `privilegedServiceScopes` 里的 scope，**租户自助永远勾不到**。
> 想让租户自己开凭证来调你的某条路（典型：日志/指标摄取），那条 scope 必须出现在 manifest 的
> **`scopes`** 里。

只给其他应用的后端用、不该让租户自建账号或成员拿到的权限，写进 `providedServiceScopes`，见[服务令牌 §4.5](service-tokens.md#45-让其他应用在后台调用你)。

这不矛盾：`scopes` 是「这个 App 在这个租户能做的事」的清单，用户态与租户自助的服务态都从它派生；
`serviceScopes` 是「**你的服务端**代表自己去调**别人**」的那一份，不属于租户可自助的范围。

其余几条租户自助的行为，都是你已经在依赖的机制，列出来是为了让你知道不必另做：

- **卸载即失效**：`ownerAppKey` 的装机门跑在**签发时刻**，租户把你卸了之后新令牌立刻
  `APP_NOT_INSTALLED`；同时门户会连坐停用该租户自助建的、绑在你身上的那些服务账号，把**已签出**
  的令牌一并断掉（服务态令牌只认 SA 版本号，不停用会一直活到 TTL 到期）。**停用**是可逆动作，
  不连坐 —— 签发门以 `APP_DISABLED` 挡住新令牌，敞口只有已签出那批的剩余 TTL。
- **scope 收窄即时生效**：租户在应用配置里把你的某条 scope 去掉之后，那些自助钥匙**下一次
  签发**就不再带它（不需要租户去改凭证、也不需要你做任何事）。所以你侧永远以令牌里实际带的
  scope 为准，别缓存「这把 clientId 有哪些 scope」。
- **密钥只显示一次**，可轮换/吊销；轮换即刻作废在途令牌。
- **审计**落在该租户自己的审计日志里（创建/轮换/吊销/删除/每一次签发）。
- 每租户有个数上限（默认 10）。

### 3.2 终端用户端点：显式开放，使用本地业务授权

平台另有 `kind=enduser` 身份，完整能力与接入见 [终端用户参考](end-users.md)。
`@xgent/portal-server-sdk` 缺省只收 user/service；仅在顾客端点配置
`acceptedPrincipalKinds:["enduser"]`、`acceptedCredentialTypes:["tdt"]`，校验 tenant、
ownerAppKey、siteKey、目标 audience、endUserId 与本地业务权限。该主体没有成员
user_id/role/groups/permissions，bypass/isPlatformAdmin 恒 false；不要套用成员管理员/PID 闸，
也不要把整个后端都改成接收终端用户。

HTTP 自省须保留 `end_user_id/session_id/owner_app_key/site_key/euv`；
SDK 的 EndUserAuthContext 使用相应驼峰字段。终端用户正缓存上限 **50 秒**，
仍受 exp 截断，端到端撤销预算 60 秒；要求实时复核的操作用 `strictIntrospection`，见 §3.3。
终端用户登录使用 `/api/public/end-user-auth/*`，不是成员 `/oauth/*`；
业务资料留在 App，平台身份管理走专门的服务态权限。

### 3.3 App 后端鉴权缓存

在**模块级**按入口策略创建并复用 authenticator，别在处理每个请求时新建。SDK 负责自省协议、缓存键、TTL、并发合并、失效和故障处理；App 只提供存储，并在每次业务请求执行适用的身份、scope、ACL 数据范围及本地业务绑定检查。不要为入站鉴权另缓存原始 bearer、claims 或放行结果。

| 使用场景 | SDK 配置 | 请求表现 |
| --- | --- | --- |
| 普通业务 API（独立 App 的默认做法） | 传 App 自己的 `cache` 适配器 | 正缓存默认 30 秒；命中不调门户，相同凭证的并发冷请求合并。不传适配器则没有正缓存，但仍合并并发自省。 |
| **仅限与门户共用同一可信 Redis 数据库**的服务 | 在适配器上加 `getVersions`；需 SDK 0.6.13+ 和支持版本校验的门户 | 只针对成员 TDT，缓存命中批量核对撤销计数和租户 ACL 版本。凭证吊销后不再沿用旧结果；ACL 变更用原票读新权限。其他凭证类型不启用版本校验。独立 App 不连接门户 Redis。 |
| 平台级跨租户操作、受控机器凭证、敏感写入等必须实时复核的入口 | 独立实例设 `strictIntrospection: true` | 每次独立向门户确认，不读写缓存、不共享在途自省。仅设置 `positiveCacheMs: 0` 仍可能合并在途请求，不能当作严格模式。 |

Bun/TypeScript 接线示例：`portalConnection` 是启动时已校验的服务端配置（`introspectUrl`、`clientId`、`clientSecret`），`redis` 是 App 已有的 Redis 客户端。

```ts
import { createPortalAuthenticator, type AuthCache } from "@xgent/portal-server-sdk";

const cache: AuthCache = {
  get: key => redis.get(key),
  set: (key, value, ttlMs) => redis.set(key, value, "PX", ttlMs),
};
const ordinaryAuth = createPortalAuthenticator({ ...portalConnection, cache });
const strictAuth = createPortalAuthenticator({ ...portalConnection, strictIntrospection: true });
// 在各自路由里用 ordinaryAuth.authenticate(bearer) 或 strictAuth.authenticate(bearer)，再做四道闸。
```

若平台确认 App 和门户使用**同一可信 Redis 实例及逻辑库**，在上例 `cache` 对象中增加 `getVersions: keys => redis.mget(...keys)`。独立 App 使用自有 Redis 时保持上例不变；不能指望只升级 SDK 就获得跨服务即时失效。

SDK 从自省开始计时，正缓存受真实 `exp` 截断，上限 55 秒（终端用户 50 秒），端到端撤权预算 60 秒。缓存键隔离完整自省地址、调用者配置和 bearer 哈希，不在值中保存原始凭证；只缓存验证通过的有效声明。版本变化、版本证明缺失或缓存依赖故障时回门户自省，不继续用旧授权；门户也不可用时返回 503，不降级放行。已开始的请求不追溯中止。

**验收**：同票并发冷请求只发一次自省，预热后的普通重复请求不再自省；严格路由逐请求自省。共用 Redis 的服务用两个独立 SDK 实例预热后，验证吊销旧票被拒、改 ACL 后同票读新权限、另一租户不受影响。模拟缓存或版本读取失败，确认回门户且不沿用旧授权。独立 App 的短缓存模式按真实到期和撤权预算验证，不承诺即时失效。

## 4. 健康检查

- **实现、出仓或发布镜像前必读 [health-contract.md](health-contract.md)**：有完整正确实现、错误示例与可执行验收命令。
- `GET /health`（匿名就绪接口）支持平铺 `{"service":"my-app","db":"ok","redis":"disabled"}` 与信封 `{"ok":true,"data":{"db":true}}`。HTTP 非 2xx 不通过；2xx 顶层含 `ok` 时必须 `ok === true && data.db === true`；否则按 HTTP 状态判健康，不校验平铺字段。必要依赖故障建议返回 503，尤其平铺响应不能仅把 db 改为 `"down"` 仍返回 200。
- 可另设 `GET /healthz`（存活，`{"status":"ok"}`），不能用它代替就绪检查。发布前用 skill 的同源脚本验证；Envelope 的 `data.db` 必须是布尔 true，不能混用平铺示例的字符串。

## 5. 响应信封与审计

- **业务接口**响应统一 `{ ok, data | error }`，业务失败 HTTP 仍 200；4xx/5xx 只留传输/认证/路由层（401 缺/坏令牌、403 scope/权限、429 限流）。**`/health` 的形状与故障状态按 §4 实现；允许信封，也允许保留平铺响应，不应被中间件意外改成 `data.db:"ok"`。**
- 审计：不自建审计页，关键操作用当次用户 TDT `POST {API_BASE_URL}/api/v1/audit`（需声明 `audit.write` scope），best-effort。只给特定资源的管理者或成员看的记录可放应用内，条件见[受限读者的访问与活动记录](open-api-and-extensions.md#受限读者的访问与活动记录)。

## 6. 自有认证面与 Portal 认证面的划界

服务自带认证体系（API-Key、节点 Token、自有 admin 会话、gRPC 端口等）时：

- 凡经 `/svc/<key>` 暴露给门户侧的 HTTP 面，一律 TDT 四道闸——不得让门户侧调用方复用你的自有认证。
- 自有节点/外部客户端面保持原认证，不从主 App 的 `/svc/<key>` 暴露。声明了组件 `http.port` 的信令或 API 面用独立 `/svc/<key>.<component>`，由组件验证它自己的令牌；主服务自己的第二个 HTTP 口用 [`httpPorts`](#13-主容器的第二个-http-口)；gRPC 面用 [`grpc`](#14-公开-grpc-服务)，同样由 App 自己认证；固定媒体口等其他通路不经网关，需单独写进交付契约。
- 平台/其他 App 调你：有用户上下文走令牌交换、无用户上下文走服务账号 client_credentials（scope 落你的命名空间）——不是给平台发你体系内的 API-Key。吊销、审计、租户策略都收口在门户。
- 若有 MCP/stdio 之类**免鉴权信任面**：只限本地可信进程，发货镜像不得暴露（知识库的 `--role mcp` 规则）。

## 7. 配置入口

配置归属和唯一接入合同见 [配置分层](config-placement.md)。micro/service 的平台与租户页均可在 `adminPages` 声明 schema；独立租户设置也可用 `tenantConfig.schema`，使用已有 GET/PUT policy API 和门户通用签票/表单。新 App 不复制按 key 定制的 token 端点、config-api 或 AppForm Section。

# 执行服务与 VM 对齐

仅在需要新增执行能力或排查执行端时使用本参考。服务提供方发布目录及交付责任见 [publishing.md](publishing.md)；平台机器由 Task Gateway 统一管理，安装、换镜像与扩容按 [machines.md](machines.md) 提 CR，本页的安装步骤供机器管理者与租户自有机器使用。调用已有服务的 App 只需掌握其 payload/结果契约，不必安装 agent。

## 服务与机器的分工

App 调用 `service_name`，节点反向领取该服务队列；普通任务请求没有用于直接指定机器的 `host_id/node_id/cwd`，只能用 `placement.region` 选区域。确需某 VM 上的本地仓库/CLI 会话时，可将专门服务只部署到该 VM，并保存业务工作区到服务名的绑定。现有服务亲和配置可影响分配，但普通 metadata 不是任意节点派发接口。

租户管理员创建 `POST /v1/services`（`task_gateway.admin` + 用户 admin role），填写展示名、描述、可选 template_id 和超时；保存服务器返回的真实 name，创建体中的 name 不用于指定物理名。服务 `provisioned=false` 时用 `POST /v1/services/{name}/provision` 修复队列，无需重复创建。

手工接入由管理员用 `POST /v1/node-tokens` 为该机的完整服务集合签发 Node Token，凭据只展示一次。

先确认服务在线节点，再验证实际任务。缺 VM、依赖服务或容器时请求用户/运维提供环境，不擅自拉镜像或安装。

## agent 装在 VM 上，不装在容器里

agent 是那台 VM 的执行者，必须作为宿主机上的服务运行：SSH 自动部署建立的 `xgent-agent.service` 就是这种形态。不要用 docker run 把 agent 放进容器，容器里的 agent 没有意义：

- 它上报的是容器的网卡与路由，工作机器列表里的地址（Docker 默认网桥网段的容器地址）指向容器而不是 VM，机器无法凭此定位、回收或排障。
- 它看到的是容器可见的 CPU/内存/磁盘，宿主资源与任务实际占用对不上。
- 任务工作区、仓库与工具链都困在容器里，宿主机上的环境不参与执行。

已经把 agent 跑在容器里的机器，改为装到宿主机（SSH 部署或手工接入的 systemd 路径），并停掉旧容器，否则同一台 VM 会同时挂两个节点。

## 机器地址：首地址是能到网关的那一个

工作机器的自报 IP 由 agent 上报，首地址是它发往网关路由上的本机地址，其后是其余网卡地址；容器与 VM 虚拟网桥（`docker*`、`br-*`、`veth*`、`virbr*`、`cni*`、`flannel*`、`cali*`、`kube*`、`cilium*`）已被过滤。

版本低于 1.9.1 的 agent 仍按网卡名排序上报，Docker 宿主机上首地址常是宿主 docker0 的网关地址，非 Docker 机器也可能空数组（字段先于该版本引入）。看到这两种表现就是该机 agent 待升级，不要据此推断网络故障。

## SSH 自动部署的能力确认

需要新增机器且选择 SSH 自动部署时，先用具有 `task_gateway.read` 的 TDT 调用目标 Gateway 的 `GET /v1/onboarding`。HTTP 成功且信封 `ok:true` 后，读取 `data.auto_deploy`；鉴权或请求失败不能当成能力关闭。`auto_deploy=false` 时向网关维护方提供实际环境和版本，按用户选择使用手工接入或等待开通；不要把“接异步任务”默认扩展成机器部署。

1.9.3 的打包配置默认启用 SSH 部署，根密钥由**网关自己的 manifest** 声明生成，并由支持该能力的门户在同一部署复用。调用方 App 不声明或持有网关根密钥。正常开通和升级由网关维护方通过 manifest、新镜像与发布链完成，不要求管理员登录系统手改环境，也不能通过重新生成存量密钥绕过故障。目标门户和网关仍须完成对应升级与发布；新版 skill 或本地 onebox 验证通过不代表线上能力已开启。

能力确认后仍需准备目标服务/模板，并由机器所有者安装租户 SSH 公钥、核对目标主机指纹。自动部署会按保存快照生成完整 agent 配置并重启该机 agent，可能覆盖手工 YAML；当前服务 PATCH 只改展示名/描述，不是 executor 更新接口。五步向导可见只证明入口可用，实际部署成功还须确认 agent 上线并完成真实任务。

平台自有机器可以位于私网：登记时接受 RFC1918、CGNAT（tailnet 常用的 100.64/10 段）与 IPv6 unique-local 地址，由网关配置 `deploy.allow_private_hosts_for_platform` 控制，生产镜像默认开启。租户自有机器仍只接受公网地址，登记私网地址返回 `HOST_ADDRESS_FORBIDDEN`；回环、链路本地与未指定地址对任何一方都拒绝，平台的例外不包含把网关指向自己或云元数据端点。因此同一台 NAT 后的机器，只有走运维面以平台身份登记才能成为 SSH 托管主机。

支持 `linux-amd64`、`linux-arm64`（需 systemd）与 `darwin-amd64`、`darwin-arm64`（macOS 11 及以上），所选平台与目标机不符时拒绝安装。目标机还需公钥登录、`tar`，以及到 agent 下载地址和网关 gRPC 地址的出站连接。

接入用 `ubuntu`、`root` 还是普通用户取决于目标机，该用户须能免密 `sudo -n`（安装器以 root 写入系统服务与 `/etc/xgent-agent`）。安装后 Linux 上的 agent 以系统用户 `xgent-agent` 运行，执行器要用 Docker 或读写业务目录时须先给该用户授权；macOS 上以 root 的 LaunchDaemon 运行。

SSH 部署的机器一台只有一个 agent，全部服务合成一份配置。部署在每个服务都收到新 agent 的心跳后才算成功，失败会恢复上一个版本。从手工接入改为 SSH 部署时，确认新节点接单后停掉旧 agent、吊销旧 Node Token 并移除旧节点登记。

## 服务级滚动升级

`POST /v1/services/{name}/rollouts`（平台服务走 ops 面，租户管理员可升级自有服务）按主机逐台升级：先停止该机领取新任务、等完在飞任务（最多服务 `task_timeout_secs` + 60 秒，超过以 `DRAIN_TIMEOUT` 失败并释放持有），再按当前 agent 发布版本跑一次普通安装，校验心跳里的 `agent_version` 与各服务 `bundle_sha256` 后放行。安装或校验失败会按安装基线恢复上一个版本并停下（`rolled_back`）；恢复本身失败则保留封停等人工处理（`ROLLBACK_FAILED`）。声明集合与已部署集合不一致的主机会跳过并报 `HOST_NOT_ALIGNED`，先用一次普通部署对齐。取消请求在下一台开始前生效，已有主机跑完后停止；状态全在 PostgreSQL，网关重启后从原处续跑。

手工接入（不归网关 SSH 托管）的机器不在滚动升级范围内，需在该机重跑安装或改为 SSH 托管；两种升级都只是重启 agent，正在跑的任务会中断，要靠任务超时与调用方重试兑现。

## 任务密钥（仅 workflow 动作面）

动作面提交可带 `secretScope`（格式同密钥作用域）：agent 在启动 handler 前通过 `FetchTaskSecrets` 拉取该作用域的当前条目，只落在宿主机内存盘（Linux 为 `/run/xgent-agent`，macOS 为 `/private/var/run/xgent-agent`，其下 `tasks/<task_id>/secrets/`）并以 `XGENT_TASK_SECRETS_DIR` 告知执行器；不写盘、不入 payload、不入日志。需要该能力时动作要声明 `capabilities.secrets`，否则带作用域提交回 `CAPABILITY_DISABLED`。

节点侧三个前提缺一不可：`secrets_root` 是内存盘（agent 心跳的 `supports_task_secrets` 为 true 才算具备），gRPC 链路已加密，网关支持该接口。任一不满足时带作用域的任务在 handler 启动前以 `TASK_SECRETS_UNAVAILABLE` 失败；不带作用域的任务不受影响。取值/轮换由写接口完成，回读只返回元信息（版本、指纹），不回显值。

## 最小多服务格式配置

以下单服务配置使用当前 `services[].executor.kind` 格式；所有名称/路径均为需要替换的示例。Node Token 由 agent 进程环境注入，机器只需出站连接 gRPC，不走 Portal `/svc`。

```yaml
agent_id: "report-vm-01"
node_token: "${XGENT_NODE_TOKEN}"
service_key:
  path: "service"
gateway:
  address: "gateway.example.com:50051"
  tls: true
services:
  - name: "report-worker-a1b2c3-d4e5"
    max_concurrent_tasks: 1
    executor:
      kind: cli
      command: ["/usr/bin/python3", "/opt/task-handlers/report.py"]
      input_mode: stdin
      timeout_secs: 300
      cwd: "/srv/report-work"
    response:
      success:
        body: "<stdout>"
      failed:
        body: "<stderr>"
      max_bytes: 1048576
```

一台机器有多个服务、且各自 payload 写服务名的位置不同时，在服务条目内单独设置；没有设置的服务沿用顶层值。需要 agent 1.11.3 及以上：

```yaml
service_key:
  path: "service"
services:
  - name: "report-worker-a1b2c3-d4e5"
    # executor 等其余配置同上
  - name: "video-worker-f6a7b8-c9d0"
    service_key:
      path: "inputs.service"
    # executor 等其余配置同上
```

agent_id 应稳定，不在每次重启时随机生成，尤其使用 lease 时。Node Token 必须允许配置中的所有服务且租户归属相符。开发明文 gRPC 可按实际部署将 tls 设为 false；生产使用平台给定 TLS 地址和信任配置，不默认跳过验证。

服务 `task_timeout_secs` 应覆盖执行器 timeout 并留出回传余量。App 的 HTTP/观察超时不替代上述执行时限。

## payload 与执行模式

`service_key.path` 是从提交 payload 读取服务名的 dot-path，服务条目内的设置优先于顶层。本例要求 `payload.service` 等于服务真实 name；该校验发生在执行侧。stdin 只收到整个 payload，HTTP metadata 不自动并入 stdin。需要 operation/report_id/workspace_id 等参数时放入 payload，并在适配器中校验。

| executor kind | 适用能力 |
| --- | --- |
| `cli` | 一次非交互命令执行，退出码 0 成功；按 response 模板返回 stdout/stderr |
| `sync-api` | agent 调用已有同步 HTTP 服务 |
| `async-api` | agent 提交下游异步 API 并按配置轮询下游 |
| `streaming-cli` | 持续转发 CLI stdout，App 提交需 streaming=true |
| `streaming-sync-api` | 消费下游流式 HTTP 响应 |

这些是执行端模式；App 到 Gateway 的提交/回查始终可以是异步 HTTP。不要因 App 要异步，就要求下游必须用 async-api。采用 API executor 时，以实际下游提交/轮询/流格式补配置，不要把 CLI 示例直接改 kind 当作完整 API 配置。

CLI 适配器解析 JSON 后选择已配置能力，使用 argv 调用固定程序；网关不会自动执行 payload.command。用户传工作区逻辑 ID，再映射允许目录，避免直接采信任意绝对路径或 shell 文本。`cwd` 与 executor.env 是本机启动配置，不按任务 payload 动态求值；`<payload.prompt>` 当前会产生带引号的 JSON 字符串，不能当已解码 argv，复杂输入优先 stdin。

仓库、工具、模型登录/凭据、产物上传均由 VM/App 准备；systemd 运行环境不会自动继承交互终端 export。模型密钥不放任务 payload，执行输出控制在 response.max_bytes 内，大文件上传对象/文件服务后返回引用，本地路径不自动变下载链接。

需要流式 CLI 时，在 executor 内设置：

```yaml
kind: streaming-cli
# command/input_mode/timeout_secs 等 CLI 配置仍须提供
streaming:
  response_format: lines
```

真实进程需换行并 flush。当前 streaming-cli 按原始 stdout 行转发，不按 content_path 自动提取某个 CLI 的 JSON 事件；NDJSON 等要由适配器/App 解析。

`max_concurrent_tasks` 按单服务、单 agent 限制，多服务仍可并行；同仓库写入须调用方串行化、加锁或使用独立 worktree。Gateway 不创建/同步仓库、提供交互终端或管理 coding-agent 会话；task_id 不是 CLI session_id，多节点也不共享本地会话。App 等待超时、普通 cancel 拒绝、乃至任务已 failed，都不能单独证明远端所有进程和外部副作用已停止；严格生命周期由执行适配层管理并验证。

## 失败归因（平台托管服务计费）

平台托管服务上的租户任务按「机器计价档 × 占用秒数」计费。任务失败时默认算平台原因，**不计费**；只有 worker 明确说明失败是请求方造成的（输入有问题、引用的文件不存在等），网关才按实际执行秒数计费。说明方式对所有执行器相同：让失败结果成为一个 JSON 对象，顶层带

```json
{"failure_attribution": "customer", "failure_detail": "给请求方看的简短说明"}
```

- `failure_attribution` 只认字符串 `"customer"`；缺字段、其他取值、结果不是 JSON 对象，都按平台原因。成功任务不看这两个字段。
- `failure_detail` 可选，纯文本，网关截取前 500 个字符，原样显示在任务详情里，不要放内部路径、凭据或堆栈。
- 自己判断不了是谁的问题时不要写 `customer`：平台原因的失败不扣费，误标客户原因会让请求方为平台故障付费。

失败结果来自 `response.failed.body`；没有配置 `failed` 时失败结果为空，等于平台原因。各执行器的写法：

| executor kind | 失败结果来源 | 配置 |
| --- | --- | --- |
| `cli`、`streaming-cli` | 非零退出时的输出 | `failed: { body: "<stdout>" }`，失败时 stdout 只写上面的 JSON（诊断信息写 stderr） |
| `sync-api`、`streaming-sync-api` | 非 2xx 响应体 | `failed: { body: "<response.body>" }`；归因对象在响应体内层时用 JSON 路径，如 `"<response.error>"` |
| `async-api` | `failed_when` 命中时的轮询响应 | `failed: { body: "<poll_response.error>" }` 之类，指向含上述字段的对象 |

cli worker 的最小例子：

```yaml
response:
  success:
    body: '<stdout>'
  failed:
    body: '<stdout>'
```

```sh
echo '{"failure_attribution":"customer","failure_detail":"input file is not a PDF"}'
exit 2
```

执行秒数由 agent 测量（从调用执行器到拿到最终结果），随结果上报；旧版 agent 不上报时网关按「认领到上报」计时，运维机器页会把这类 agent 列为「不支持计时」。

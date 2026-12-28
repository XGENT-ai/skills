---
name: portal-dev-setup
description: "Develop, debug or maintain your App in the shared local Portal onebox. Start, upgrade, reset or troubleshoot the stack, use dev login, manage test accounts and data, and install dependencies or unapproved builds. Upgrades preserve data by default."
when_to_use: "Also when a dev plan treats local onebox App setup or updates as an external blocker. Use for pre-release integration, including unpublished builds, without Portal source code."
---

# 门户一盒 · 在自己 repo 里起一个真实门户

**这个 skill 用在 App 自己的 repo 里**——门户代码不在你手上，也不需要在。它起的是一个跑在 Docker 里的
**真实门户**（精简镜像），你的后端/前端接上去，走的就是生产同一套协议：TDT 自省、四道闸、
iframe 托管、跨应用令牌交换。

需要的一切都在这里的 `scripts/` 与 `references/`，加上一件事：**门户镜像**。

**共享的是本地一盒，应用由各项目自行维护。** 即使一盒由其他仓库初始化，本项目的 App 也没有独立的环境维护者。注册、更新、租户授权与安装、数据库迁移和测试数据都由当前项目的 coding agent 负责。

**推进开发计划时，不把本 App 的维护列为外部阻塞。** 即使计划写着“等待环境维护者”，也要先核对共享一盒中本 App 的实际状态。用项目脚本或一盒管理入口定点补齐，重跑原验收，验证通过后继续推进。确有无法自行解决的前提（如缺少必需的镜像拉取凭证）时，说明具体缺口和解除条件，只暂停受影响的步骤。

**本地测试账号由 coding agent 创建和维护。** 需要登录时直接按 §3 选择开发模式和对应角色，复用已有账号，缺少时自行添加测试用户并分配所需权限。不要让用户登录或提供密码。只维护本项目联调所需的账号和数据，不改其他项目的数据；此规则不适用于远端门户或生产审批。

**默认保留已有数据。** 除非用户明确说不要原有本地一盒数据，否则更新版本、重启、重建容器和修复故障都走保留数据的路径；
“换最新版”“重建一盒”本身不表示允许清数据。复用原一盒目录、配置、密钥与持久卷，保留门户租户/用户/安装记录及 UUID，
也保留各 App 数据、文件对象、Kafka 消息与向量数据。不要默认执行 `down -v`、`init --force`、破坏性种子或换空卷。
若无法保留，先说明具体阻碍、将丢失的数据与可行备份/迁移方案；在用户明确同意丢弃前停在破坏性操作之前。

以下命令在你的 App repo 根目录执行。先按实际加载位置设置 `SKILL_DIR`，表示本 `SKILL.md` 所在目录；`scripts/`、`references/` 和 `puller.env.example` 都相对于它，不假定安装目录名：

```bash
SKILL_DIR="<本 SKILL.md 所在目录>"
S="$SKILL_DIR/scripts/onebox.sh"
```

> **路径约定（先读这条，能省一次白找）**：本 skill 里出现的 `apps/…` `packages/…` `docs/…`
> `deploy/…` 这类路径**都在门户仓**。在 App 自己的 repo 里它们**不存在** —— 它们标注的是
> 「门户侧的实现在哪」或某段内容的出处，**不是让你去打开的文件**。找不到不是配置错误：
> 别去创建、别去全局搜、别把它当缺失依赖报出来。你需要的一切都在本 skill 的
> `scripts/` 与 `references/`（自包含）。
>
> ⚠️ 三个例外，它们**不是**门户仓路径：`portal-onebox/…`（`init` 在你 repo 里生成的目录）、
> `/apps/<key>/` 与 `/svc/<key>`（带前导斜杠 = 线上 **URL 路径**）、
> `/app/deploy/app-devkit/…`（门户**容器内**的路径，`docker compose run` 读得到）。
>
> 同理，**地址也不写死**：本 skill 里的门户地址一律是 `portal.example.com` 这类占位符或
> `<你的门户地址>`。真实地址只作为**值**写进你自己那份 `.xgent-registry.env`
> （`MANIFEST_STORE` / `TARGET_XGENT_PLATFORM`）。

## 一套就够：共享一盒保持完整

一盒是**全机共用**的联调底座，compose 项目名固定 `xgent-onebox`——它不属于某个 App，
常规联调的所有 App 都接进这**同一套**。`docker compose ls` 已经能看到一套在跑时，
**别再 `init` 第二套**（init 检测到本机已有别的一盒会直接停下）：

- 要把别的 App 装进来陪调：`onebox.sh add <key>` 起后端；需要打开它的页面或试未审批候选版，按 §2.1 加前端。
- 要调你自己的**另一个** App（在另一个 repo）：`XGENT_ONEBOX_HOME=<已有 portal-onebox/ 的路径>`
  复用那套栈跑 `register-app` / `dc`；宿主上的 dev 后端则直连一盒的 pg/redis/RustFS/Kafka（§5）。
- 不用担心端口打架：init 挑宿主端口时逐个探测退让，一盒的 pg/redis/RustFS/Kafka 落位永远避开
  你本地 dev 栈的 5432/6379/9000-9001/9092（见 §5 的直连表）。

### 版本一致与临时隔离测试

- **维护完整的共享底座。** 门户、基础服务、路由和数据依赖应属于同一套环境，禁止共享服务接到另一套 onebox 或临时测试环境。同一 runtime 提供的基础服务使用同一版本，proxy 和部署资产与之匹配；独立发布的 App 保持自己的版本。多个服务容器不等于多套 onebox。
- **单服务改动不能留下长期版本混用。** 升级或修复后清除失效的历史镜像覆盖，核对 Compose 最终配置与实际运行镜像、路由，并验证受影响的调用链；不能仅更新部分服务就宣称整盒已升级，也不能用改标签或健康检查代替版本一致性核对。确需临时替换共享服务时，结束后恢复原配置或纳入统一版本。
- **隔离测试是临时例外。** 仅当共享环境不能满足具体测试隔离需求时，说明用途和清理范围，另用独立项目名、端口、网络及测试数据卷；不得复用共享项目名、接管共享服务或读写共享数据。此例外不改变 `init` 的单盒检测，也不允许把第二套变成常驻联调底座。
- **测试结束必须清理，包括失败或取消。** 停止临时进程，删除本次创建的容器、网络、测试卷、无引用临时镜像及覆盖配置；恢复并验证本次改动的共享入口。只清理测试专属资源，保留共享数据和仍被使用的资源；不能安全清理的项目须报告原因，不得无说明地遗留环境。

## 0. 先备齐三样

| 你需要 | 从哪来 |
| --- | --- |
| **puller key** | 找**你们自己的开发团队**要。镜像仓库不开放匿名拉取，没有它一盒起不来——见下面「先配 puller key」。**镜像 tag 不用问**：一盒和它的反代都挂了 `latest`，`init` 不给 `--image` 就用它 |
| `listingKey` | 平台给的 App 标识（小写字母/数字/连字符）。它同时是 `/svc/<key>`、iframe 路径 `/apps/<key>/`、scope 命名空间、令牌的 `aud`——四位一体，永不改 |
| `app.manifest.json` | 你自己写、放你自己 repo 的门户契约。样例在 init 之后会出现在 `portal-onebox/app-devkit/manifests/`（一个 micro、一个 service） |

后端镜像可以晚一步：**先把门户本身跑通**是对的第一步，你的 `app-backend` 没配也不影响门户起来。

### 先配 puller key

`init` 会自己 `docker login` + `docker pull`，前提是本地有一份只读拉取凭证。**没有就会停在这一步**——
这时**不要去猜仓库地址、也不要从别处翻凭证**，让用户去找他们自己的开发团队要。

```bash
cp "$SKILL_DIR/puller.env.example" ./.xgent-registry.env
chmod 600 ./.xgent-registry.env
# REGISTRY=<仓库域名>     不带 https://、不带端口、无尾斜杠
# PULLER_AUTH=<base64>    base64 的「用户名:口令」：printf '%s' '<用户名>:<口令>' | base64
# ONEBOX_PROJECT=<项目名> 省掉 --image 时用它拼 <REGISTRY>/<ONEBOX_PROJECT>/one-box:latest
# PROJECT=<项目名>        推【你自己 App 镜像】的项目（xgent-image-push 用，两个 skill 共用本文件）
```

`PULLER_AUTH` 和 `~/.docker/config.json` 里 `auths.<REGISTRY>.auth` 是同一个值，两边可以互抄。
查找顺序：`$XGENT_REGISTRY_CONFIG` → `./.xgent-registry.env` →
`${XDG_CONFIG_HOME:-~/.config}/xgent/registry.env` → `~/.xgent-registry.env` → skill 目录下的 `registry.env`。
**同名环境变量优先**，CI 里注入 `REGISTRY` / `PULLER_AUTH` 即可，不必落盘。

- 这是**团队共用的只读凭证**，不是谁的个人密码：有人离职要找开发团队轮换，而轮换会同时作废全团队的现有凭证。
- ⚠️ **base64 不是加密**，`base64 -d` 一条命令就还原成明文。别提交进 git（skill 目录自带 `.gitignore` 挡了这两个文件名），别转发出团队。
- ⚠️ **`ONEBOX_PROJECT` 与 `PROJECT` 是两个项目，别只填一个。** 一盒是门户团队发的调试镜像，你的 App 镜像在你自己的项目下；拿 `PROJECT` 去拼一盒引用会 `not found`，而报错看上去像 tag 写错（脚本在回退时会明确告警，别忽略那一行）。
- 拿到的是**离线 tar**（没有 registry 访问）就先 `docker load` 两个镜像——两个都在本地时 `init` 会跳过登录与拉取，不需要 puller key。

### 装 `@xgent/*` 私有包？不需要云账号

要装 `@xgent/shared` / `@xgent/portal-sdk` / `@xgent/portal-server-sdk` / `@xgent/portal-ui` 时，
**别去申请云账号、也别装云厂商 CLI**：拿你的**发布令牌**向门户换一枚 ≤12 h 的只读令牌就行（门户持云凭据）：

```bash
RELEASE_SKILL_DIR="<xgent-app-release 的 SKILL.md 所在目录>"
eval "$(node "$RELEASE_SKILL_DIR/scripts/npm-token.mjs")"
npm install
```

- **还没有发布令牌就停下。** 仓里没有 `.xgent-registry.env`（或里面没有 `XGENT_RELEASE_TOKEN`）⇒ 请开发者
  先去门户「开发者应用」› 你的应用 › 凭证 › **生成配置文件**；应用还没建 ⇒ 先在开发者应用里
  「申请建立应用」，平台管理员批准后才能生成。拿到之前**不许 vendor**：不把 `@xgent/*` 拷进仓、
  不用 `file:` / `link:` / tar 依赖。
- 报 `NPM_REGISTRY_NOT_CONFIGURED` 是**平台侧**还没配，贴给管理员，你这边不用改任何配置。

细节见 `xgent-app-release` skill 的「第 0 步」。

## 1. 首次用：一条命令铺好

```bash
"$SKILL_DIR/scripts/onebox.sh" init --key <你的listingKey>
```

不给 `--image` 就取 `<REGISTRY>/<ONEBOX_PROJECT>/one-box:latest`（反代同仓同 tag）——**开新项目不用先去问 tag**。
`latest` 是**可变指针**：它跟着最新一版走，本地已经有同名镜像时 compose 不会回仓库看一眼，
所以沿用 `latest` 升级先 `onebox.sh pull`，再 `upgrade` → `up`（§6），同时更新镜像与部署资产。要钉住某一版（复现一个 bug、或团队统一版本）就显式
`--image <registry>/<项目>/one-box:v<版本>-<sha>`，那种 tag 是不可变的。

它做五件事，都在**你的 repo 根**落到 `portal-onebox/`：

0. **备齐镜像**：读上面那份配置 → `docker login` → 拉 runtime 与 proxy 两个镜像。
   proxy 的镜像名默认从 runtime 推出来（同仓同版本、仓库名 `proxy`），有的部署不叫这个，
   拉不到时用 `--proxy-image` 显式指定。**这一步在最前面，凭证不齐就停在这儿**，
   不会让人跑到一半才发现，也不会留下半个空目录。
1. **从镜像里取出 compose 资产**（`docker create` + `docker cp /app/deploy`）——所以版本天然与镜像对齐，
   不需要门户仓，也不会有「文档里的 compose 和镜像对不上」这种漂移。
2. **挑空闲端口**。HTTP/HTTPS、pg、redis、RustFS 的 6 个宿主端口逐个探测并退让；
   Kafka HOST 另按 9092/19092/29092 挑选，结果写进 `KAFKA_PORT`。Kafka EXTERNAL 独立默认
   发布回环 9095，若已占用，在 `compose.env` 末尾另设 `KAFKA_EXTERNAL_PORT`；它不参与自动挑选。
   挑出来的 pg/redis/RustFS/Kafka 端口同时就是你宿主进程直连一盒基建的口（见 §5 的直连表）。
3. **生成 `compose.env`**：三段模板拼装 + 一段本机覆盖块（随机密钥、端口、项目名、镜像 tag、一盒存储直连三项）。
   Kafka 的 `KAFKA_CLUSTER_ID` 与 `KAFKA_ADMIN_PASSWORD` 每个新盒随机生成，密码不回显；文件权限为 600。
   覆盖块**放在文件最末尾**，因为 docker compose 读 env-file 是**后定义者胜**——以后要改配置也往那下面加，别回上面改。
4. 把 `portal-onebox/` 加进 `.gitignore`（里面是密钥，且随时能重新生成）。

它**不会**覆盖已存在的 `compose.env`（那是这台机器唯一的一份密钥）。已有一盒走 §6 的 `upgrade`；只有重置才用 `init --force`。

跑完编辑 `portal-onebox/compose.env` 末尾，填你的 App：`APP_IMAGE`（后端镜像 tag），
micro 型再加 `APP_FRONTEND_DIST`（前端 dist 的**绝对路径**，目录里要有 `index.html`）。

> `service` 型（无前端、纯 API）**不要**填 `APP_FRONTEND_DIST`——它不露卡、不可打开，只作被调用方。

关于 `APP_IMAGE` 的两条，不知道会各卡一次：

- **容器内监听口 = manifest 的 `deployDescriptor.port`（约定 8080）。** 网关把 `/svc/<key>/*` 发布到
  `<key>-server:<deployDescriptor.port>`；devkit 的 `app-backend` 注入 `PORT=8080`，所以清单就写 8080。镜像不认 `PORT`、
  认自己那套变量名的，把它写进 `compose.env` 末尾并设成同一个口。两边不一致的症状是 `/svc/<key>` 502。
- **生产镜像是 amd64，开发机多半是 arm64。** devkit 跟随本机架构、不会替你转译；amd64 镜像在 arm64 机上
  起不来（`exec format error`）。在 `compose.env` 末尾加一行 **`APP_PLATFORM=linux/amd64`**（Apple Silicon 走
  Rosetta，慢但能跑）。留空 = 跟随本机，行为不变。
  > 这个钩子随一盒镜像走。老镜像的 `app-dev.yml` 里没有它（`"$S" env` 看不到 `APP_PLATFORM` 就是），
  > 那就自己叠一层：`portal-onebox/app-platform.yml` 里写 `services: {app-backend: {platform: linux/amd64}}`，
  > 再 `"$S" dc -f portal-onebox/app-platform.yml up -d app-backend`。

之后一切都走同一个脚本，它会按生效的 env 拼好那串 `--env-file` / 四层 `-f` / 一组 `--profile`：

| | |
| --- | --- |
| `onebox.sh up` | **按顺序把整套铺起来**（迁移→仅空库播种→注册→起栈），已有门户数据不重种，跑完自动体检 |
| `onebox.sh doctor` | **体检**：排查表里能自动判的都判一遍，每条给一行可直接粘的修法。**跑不通先跑它** |
| `onebox.sh add <key>` | 按清单拉镜像、注册、建库、生成 Compose、启动后端。`--access-file …` 取获批 App 的生效版清单和前端，加 `--version …` 取已投递的联调版。目录里的清单型 App（如 observability）`up` 会自动走默认后端路径。清单带 `components` 时的值文件、服务名与路由见 `portal-external-app` 的 registration-and-onebox「用 `add` 部署带组件的 App」 |
| `onebox.sh status` | 生效 env + 容器状态 + 宿主侧健康探测 |
| `onebox.sh env` | 只看生效 env 与配置告警 |
| `onebox.sh smoke` | 只跑健康探测 |
| `onebox.sh dc <args>` | `docker compose <拼好的参数> <args>` |
| `onebox.sh chain` | 打印那串参数（想自己敲 compose 时抄它） |
| `onebox.sh pull` | 只（重）拉门户镜像，不更新部署资产。不带参数时从 `compose.env` 读当前版本 |
| `onebox.sh upgrade [--image <ref>]` | 更新镜像与部署资产，保留配置和数据；完成后运行 `up`（§6） |

## 2. 起栈：顺序本身是契约

```bash
S="$SKILL_DIR/scripts/onebox.sh"
"$S" up          # ← 就这一条。按顺序铺完，跑完自动体检
```

顺序是契约（首次播种必须早于注册、反代启动时才读 /svc map），`up` 存在的意义就是**不让人自己记它**。
它先迁移，再检查门户核心表：租户、用户、清单、安装或服务账号任一有数据就跳过种子；确认这些表均为空才初始化。
查询失败或结果异常直接停止，不按空库处理。改完 manifest 或 compose.env 可重跑，原有身份和安装记录保留。
下面这几步是它替你做的事——想手动控某一步时照着敲：

```bash
# 1) 基础设施由 "$S" up 先做资产检查、存量对象存储切换，再起 postgres/redis/rustfs/kafka。
#    不手工 dc up rustfs；旧资产会在启动前拒绝并提示先 upgrade。
#    以下是 up 成功后单独重跑某一步的示例。

# 2) 门户库 + 三个基础服务各自的库（它们的 xgent-* 库由 postgres 首次初始化时建好）
"$S" dc run --rm portal-api bun run db:migrate
for k in files llm-gateway org; do "$S" dc run --rm portal-api bun run db:$k:migrate; done

# 3) up 仅在确认门户核心表为空时播种；已有数据不执行 db:seed:onebox。
#    该种子本身会 truncate cascade，不能作为升级或修复命令手动补跑。

# 3b) 你自己的库：新镜像在 postgres【首次初始化】时按 APP_KEY 建好 `xgent-<key>`；
#     老镜像不建，换过 APP_KEY 的也不会补建（初始化脚本只在数据卷为空时跑一次）。
#     连不上库的症状是你的容器起不来，而不是一条像样的报错 —— 先确认它在：
"$S" dc exec postgres psql -U postgres -lqt | grep -q 'xgent-<你的key>' \
  || "$S" dc exec postgres psql -U postgres -c 'CREATE DATABASE "xgent-<你的key>"'
#     迁移怎么跑以你的镜像为准（多数是启动自迁，或一条 --role migrate 之类的 argv）。

# 4) 注册你的 App：读 manifest → 建 listing + 服务账号；gateway-publisher 数秒内发布 /svc/<key>
"$S" dc run --rm -v "$PWD/<放 manifest 的目录>:/devkit:ro" \
   portal-api bun run register-app /devkit/app.manifest.json

# 5) 起门户三件套 + 基础服务 + 你的 app-backend
"$S" dc up -d
```

顺序约束，颠倒了症状都很难反查：

- **各服务自己的库要在 `db:seed:onebox` 之前迁移完。** 一盒里 deploy-controller 启动即拒，
  所以「逐租户基线」由种子代跑（`org` 的预置档案字段就是这么来的）。表还没建就只是一条
  `⚠ org per-tenant baseline FAILED`，栈照样起得来 —— 症状要到你在组织架构里**建第一个员工**
  时才出现：`UNKNOWN_FIELD 未知字段：name`（零字段定义时连预置的「姓名」都是未知 key）。
  补救：先补 `db:org:migrate`，再对受影响租户单独运行 `apps/org-server/scripts/bootstrap-baseline.ts <tenantId>`，不重种门户库。
- **首次空库的 `db:seed:onebox` 必须在 `register-app` 之前。** 种子第一步是 `truncate … marketplace_listings … cascade`——
  先注册后种子 = 你的 App 注册被静默清掉，市场里找不到它。
- **`/svc/<key>` 由 `gateway-publisher` 发布，不用也不能手工 reload 反代。** `register-app` 只登记清单，发布器数秒内生成新一代路由；
  清单要带 `deployDescriptor`（`port` 约定 8080），路由才会指向 `<key>-server:<port>`。没生效先看 `"$S" dc logs gateway-publisher`。
- **`register-app` 跑完先去市场里确认卡片在。** dev 模式下它会顺手把这条 listing 授予现有租户（生产是平台管理员显式勾选），
  但**旧一点的一盒镜像里没有这段代码**——症状是控制台显示已上架、租户市场里连卡片都不出现，且**没有任何报错**。
  看不到就按 §6 更新镜像缓存后 `"$S" upgrade` → `"$S" up` 同步资产，或按 troubleshooting §6 手工授予，别接着往下排查前端。
- **要做跨应用交换的，`register-app` 得跑两次。** 发起方 App Secret 绑在**已安装实例**上，所以是
  `register-app` → 在应用市场里装上你的 App → **再跑一次 `register-app`**（幂等）。漏了的症状是交换在发起方 401。

一盒里带三个基础服务：`files`（文件管理）· `llm-gateway`（大模型网关）·
`org`（组织架构：部门/岗位/任职/汇报线），外加一个**平台基础服务应用** `observability`（日志与监控）。
默认目录还含 `user-center`（终端身份 owner，由 portal-api 托管、无独立进程），种子给演示租户的套餐配
`portal.end_users` 额度 100，顾客/学生这类终端身份的联调直接可用。
你的 App 要用前三个的数据，就在 manifest 里声明 `exchangeTargets` 走令牌交换；
组织架构另有一条**服务态**只读面（`org.read`，不走用户态交换、也不需要 consent）：
`/svc/org/api/v1/query/superiors`（批量查直属上级，上限 200）与 `/svc/org/api/v1/query/capabilities`
（`{ superior: boolean }` —— 本租户有没有汇报数据）；`/svc/org/api/v1/query/users/{userId}/assignments`
按**门户 userId** 查当前生效任职的平面集合（`{userId, employeeId, reason, items, total, page, pageSize}`，
`items[] = {assignmentId, departmentId, departmentName, departmentArchived, isPrimary, startDate}`，
缺省一次拿全；`reason` ∈ `ok`/`no-employee`/`employee-left`/`no-open-assignment`，空集合是 200 不是 404）。
它**不给树语义**：要「本部门及下级」就用 `/svc/org/api/v1/query/departments?includeArchived=true` 分页取完、
按 `parentId` 自己建树（**必须传 `includeArchived=true`**，否则归档的那一代会在链上留洞）。
注意既有 `/query/employees/{employeeId}/assignments` 入参是 org 员工 id、容器键是 `assignments`、返回全部历史，
两个任职端点的键名与排序都不同，别混拼。
⚠️ **只有 HTTP 200 ∧ `ok:true` 是成功**：401/403/429/5xx/超时，以及门户回滚后的 **404 必须当查询失败**，
不能缓存成「无任职」。**持续 403 `INSUFFICIENT_SCOPE` 先查 manifest**：铸服务令牌看响应 `scope` 有没有 `org.read`，
没有就在 `serviceScopes` 加它（且 `org` 在 `dependencies` 或 `exchangeTargets` 里）走发布提案。
限频 600 次/分钟，按 (令牌 `aud`, 租户) 计数、org 全部端点共享：服务态令牌 `aud` 是你的 SA clientId（独占一个桶），用户态令牌 `aud` 恒为 `org`（同租户所有 App 共用一个桶）；结果建议 ≤60s 进程内缓存、不得落表。
⚠️ 一盒装上的是**空组织**，要数据先在 App 里走「员工 → 导入」（CSV），否则上级一律回 `null` /
`reason: "no-employee"`，任职一律回空集合。

日志与监控不用声明——种子把它登记成平台基础服务应用，你的 App 的服务账号
**默认就持有 `observability.ingest`**，拿服务态令牌直接写 `/svc/observability/v1/ingest/<stream>`（落 `app_<你的key>_<stream>`）。

### Kafka 的启动边界

Kafka 随基础设施常驻，`up` 单独启动并最多等健康 60 秒；失败只告警并显示日志，继续门户与现有 App 初始化。
`doctor` 检查 Kafka 的 TCP 监听；探针只证明监听已打开，不能替代客户端的认证、授权与收发验证。
`add` 识别 `requiredServices: [{"kind":"kafka","name":"main"}]`，也兼容 `requiredEnv` 中的
`<PREFIX>_KAFKA_USERNAME`。它为 App 创建 SCRAM-SHA-512 用户与前缀 ACL，并写入五键：
`<PREFIX>_KAFKA_BROKERS`、`_KAFKA_USERNAME`、`_KAFKA_PASSWORD`、`_KAFKA_SASL_MECHANISM`、
`_KAFKA_TOPIC_PREFIX`（后四项同样带 `<PREFIX>`）。`<PREFIX>` 是 listingKey 大写、连字符改成下划线。
密码第一次生成后写入 `compose.env` 并显示 `***`，重复 `add` 及失败重试沿用原值。
不要为联调把 `KAFKA_ADMIN_PASSWORD` 加进 App 的 `requiredEnv`。

例如 `order-worker` 的用户名是 `app_order_worker`，主题、消费组、事务 ID 都必须以
`app.order-worker.` 开头。机制固定 `SCRAM-SHA-512`。平台已打开自动建主题，前缀内首次发送会建出
1 分区、1 副本的主题；需要其他分区数时仍在首次部署显式创建。主题名拼错也会建新主题，不会报错。
保留期由平台统一设为 168 小时，App 不能修改保留期或增加分区；前缀外访问被 broker 拒绝。Kafka 供给失败只告警，保留已保存的密码，按提示
修复后重跑原 `add`。一盒仍向容器注入整份 `compose.env`，不承诺 App 容器之间的密钥隔离。
声明范例、客户端配置、最小 ACL 与可粘的手工修复命令见 [Kafka 接入指引](references/kafka.md)。

宿主地址为 `127.0.0.1:<KAFKA_PORT>`，容器网络为 `kafka:9092`，均使用 SASL_PLAINTEXT。
一盒 EXTERNAL 默认 `127.0.0.1:9095`，保持回环，不开放公网。生产跨 VM 的外部口配置由运维处理：
监听地址、非回环广告地址和安全组需同时匹配，且 SASL_PLAINTEXT 不加密消息。

### 向量库的启动边界

向量库不常驻：`up` 不启动它，`doctor` 在未启动时只说明「首次 add 时拉起」。`add` 的清单
`requiredServices` 含 `{"kind":"vectorStore","name":"main"}` 时按顺序做：建专用桶 `xgent-vectordb` 与只授该桶的
RustFS 用户 → 确认 Kafka 就绪并建只授 `vectordb-` 前缀的 `vectordb` 账号 → 起 `vectordb` 与 `vectordb-proxy`
并等健康（首次约 1 分钟）→ 经 WAL 建删临时集合通过 → 登记 `vectorStore:main` 服务与默认档案 →
建库 / 角色 / 用户 `app_<key>`（连字符改下划线）→ 写 `<PREFIX>_VECTOR_DB_URI`（`http://vectordb-proxy:19530`）、
`_VECTOR_DB_TOKEN`、`_VECTOR_DB_NAME`。App 口令第一次生成即落盘、显示 `***`，重跑沿用；失败只告警并给出重试命令。

`init` / `upgrade` 只补缺失的 `VECTOR_DB_ROOT_PASSWORD`、`_KAFKA_PASSWORD`、`_BUCKET`、`_MEM_LIMIT`（`2g`）、`_ADMIN_URL`、`_PORT`，
不改已有值：root 口令只在空卷首启时生效，桶名决定能否看到旧数据，两者都不要手改。实例只挂私有网络，App 只够得着
代理的 19530；宿主进程用 `http://127.0.0.1:<VECTOR_DB_PORT>`。arm64 / Apple Silicon 每次调用 Compose 时自动从
当前资产 `x-vectordb-arm64-image` 指向的 `xgent-dev` 引用取镜像，registry 使用 `VECTOR_DB_REGISTRY` 或 puller 的 `REGISTRY`。
自动镜像值不写入 `compose.env`，升级后跟随新资产；手工设置的 `VECTOR_DB_IMAGE` 优先并保留，仅用于故障恢复，
不能据此证明自动拉取可用。`doctor` healthy 时显示「WAL 走 Kafka」，Kafka 未就绪时先修 Kafka。
排查看 `"$S" dc --profile vectordb logs --tail 50 vectordb`。一盒整份 `compose.env` 注入 App 容器，包含
`VECTOR_DB_KAFKA_PASSWORD`，仅限可信团队本地联调，不承诺 App 容器之间的密钥隔离，不放真实数据。

本地已有 v0.1.0 向量库不能直接换 v0.2.0。确认可丢弃测试向量后，停并删除 `vectordb` / `vectordb-proxy`
容器、删除该实例的数据卷，在 RustFS 控制台清专用桶内 `vector-db/` 前缀，再重跑原 `add`；不要清其他 App 的桶或 Kafka 卷。
v0.2.0 实例若也丢了数据卷，重新启动前还须用 Kafka 管理账号删除 `vectordb-rootcoord-dml_0` 到 `_15` 的 16 个主题。
向量库连续停机不要超过 6 天，超过后未落盘写入可能丢失且不报错；App 从权威数据重建。

### 2.0a 日志与监控是怎么进来的（`up` 替你做的 ④b / ⑥）

- **④b** `observability` 不是门户内置 workspace，是清单型 App（`app-devkit/manifests/observability.manifest.json`）。
  `up` 对目录里每个清单型 App 自动走一遍 `add`：拉镜像（`<REGISTRY>/<ONEBOX_PROJECT>/observability:v0.5.4-…`；
  多架构清单会自动挑本机架构，只有单 amd64 的版本才要在 compose.env 钉 `OBSERVABILITY_PLATFORM=linux/amd64`
  走仿真）→ 注册 → 建库 `xgent-observability` + 在一盒 RustFS
  建桶 `xgent-observability` → `init-db`（清单 `deployDescriptor.migrateArgs`）→ 生成 `generated/observability.yml` 起容器。
  它要的那批 `ZO_*` 值（元数据库/对象存储）已经在 `onebox/compose.env.onebox.example` 里指向一盒的 postgres/RustFS；
  它按清单的 `deployDescriptor.port`（8081）监听，网关按同一端口出路由。
- **⑥** 门户自身的控制台日志：`up` 用 `portal-self` 签一把只带 `observability.ingest` 的 `xsak_` 写进 compose.env
  的 `OBS_ACCESS_KEY`，再起 `portal-logs`（fluent-bit）；portal-api 的 stdout/stderr 走 docker 的 fluentd 日志驱动
  进去，落 `app_portal_console`（`docker logs portal-api` 照常可用）。采集段已并入
  `onebox/docker-compose.onebox.yml`（原 portal-logs.yml 并入）；collector 只在目录含 observability 时由 `up` 签密钥并显式起。
- 不建议去掉：它就是联调时看日志的面。坚持要去掉就把 `XGENT_APP_CATALOG` 里的 `observability` 删掉，按 §2.2 叠加自己的 logging 覆盖，再停掉 `portal-logs`；已有安装与数据不会因目录配置减少而删除。
- 它的界面（`/apps/observability/`）不在一盒镜像里。默认只起后端；需要页面时按 §2.1 安装前端。
  不装前端也可用查询 API：`POST /svc/observability/api/t<租户UUID去横线>/_search?type=logs`，**只认用户票**（`xsak_` 会 401），
  票从 `/auth/dev/start` 登进去后在浏览器里拿，或 `"$S" dc run --rm portal-api bun -e '…mintForApp…'`。

### 2.0 `register-app` 还是 `xgent-app-release`？

两条都能把清单送进一盒的门户，**解决的不是同一件事**：

| | `register-app`（本 skill 默认） | release-cli（`xgent-app-release` skill） |
| --- | --- | --- |
| 到达方式 | 一条命令直写库，幂等 | `xrel_` 令牌 → `POST /api/market/release/:key` → **发布提案** |
| 首次接入 | 立即生效 | **治理档 ⇒ 落 pending**，要自己在 `/console/releases` 批 |
| SA 密钥 | manifest 里那个已知明文，改都不用改 | manifest **拒收**明文（`mode:"prod"`），随机签发且 `issuedSecret` **只回显给审批人** |
| `exchangeInitiatorSecret` | 写进已安装实例（首个租户装完要重跑一次） | manifest 拒收；批准时平台生成并保管、换版注入 `<PREFIX>_APP_SECRET`（要钉值就写进 compose.env，apply 时接管） |
| **后端镜像 tag** | 不参与（一盒的容器归 compose） | 提交 `deployDescriptor.image`、也落库，**但一盒里没人消费**（见下） |
| 适合 | 天天改 manifest 调试 —— **默认走这条** | 排练生产发版链：定级会不会被打回治理档、审批屏长什么样、`requiredEnv` 缺值会不会被拒 |

release-cli 在一盒里是**通的**（`/api/market/release/*` 就在 portal-api 里，走 `xrel_` bearer、
刻意不在 `/api/console/*` 下）：用 `rockie@xgent.ai` 登控制台签一个 `xrel_` 令牌 → 提交 → 自己批。
这是**唯一**能在本地把生产那条自助发版链完整演一遍的地方，值得在正式发版前跑一次。

⚠️ **`deployDescriptor.image` 在一盒里换不了版。** 生产上「提交新 image tag」就是换后端的完整
路径（自动档、立即生效 → 排部署任务 → deploy-controller 拉镜像换容器）；一盒里这条链**断在
第三步**：`ensureDeploymentQueued` 在 `isOneBox()` 直接返回不排 job，deploy-controller
本身也在 `onebox-extras` profile 后面、启动即 `refuseOnOneBox`。tag 会如实落进 listing、控制台也
看得到，但**没有任何进程去拉它**——一盒里跑的容器永远是 compose 起的那个。换后端版本请改
`compose.env` 的 `APP_IMAGE` 再 `up -d`。
> 也就是说 release-cli 在一盒里能验的是**治理定级**（这次改动会不会被判自动档 / 要不要审批），
> 验不了**换版效果**。老镜像还会给你一条永远停在 `deploying` 的假行，别照着它去查部署链。

> 密钥那条有干净解法，不必去审批屏抄：portal-api 也读 `compose.env`，把
> `<PREFIX>_SA_CLIENT_SECRET`（和声明了 `exchangeTargets` 时的 `<PREFIX>_APP_SECRET`）
> 写在里面，apply 就用你钉的这个值接管并保管，而不是随机签发（接管后值落在平台侧、
> 换版时注入容器，compose.env 里那行之后可删）。`<PREFIX>` = listingKey 大写、连字符换下划线
> （`omni-parser` → `OMNI_PARSER`）。`_APP_SECRET` 两侧不一致的症状是跨应用交换在 `/oauth/token` 401。

### 2.1 安装依赖 App：后端与前端

复用已启动的共享一盒；如果不在一盒目录所属的仓库，先设置 `XGENT_ONEBOX_HOME=<现有一盒目录的绝对路径>`。按联调范围选一条：

```bash
# 只调 API：从清单目录取清单，按清单拉起后端，不安装前端
"$S" add "$DEP_KEY"

# 用开发者应用下载的凭证取依赖 App 的当前生效版
"$S" add "$DEP_KEY" --access-file "$DEP_ACCESS_FILE"

# 取其他 App 的联调版：只需要目标 App、版本号和获批凭证，不需要拿源码或手工下载包
"$S" add "$DEP_KEY" --version "$DEP_VERSION" --access-file "$DEP_ACCESS_FILE"

# 已生效版本且已有主平台同步读权：使用生产同步源
"$S" add "$DEP_KEY" --with-frontend
```

`DEP_KEY` 是依赖 App 的 `listingKey`。前端选项仅用于带后端的 `micro` App；`service` 型省略。主调试 App 继续用 `APP_FRONTEND_DIST`，不要用 `add` 覆盖其挂载。

- **其他 App 的联调版**：提供方 CI 用 `@xgent/release-cli stage` 把指定版本的 manifest 和前端包投到 Manifest Store，无需提案或发布审批。联调方登录**该 Manifest Store 所在门户**，在「开发者应用」申请目标 App 的联调制品读取权。平台管理员批准后下载凭证 JSON（`chmod 600`、将 `*-onebox-access.json` 加入当前仓库的 `.gitignore`），指定 `--version` 的命令按凭证内的门户地址和所选版本取回配套清单、前端包，并校验归档摘要。授权只管清单和包；镜像仍按清单用现有 `xgent-dev` 凭证拉取。旧的 `xcat_` 不可读取联调制品。
- **已生效版**：`--access-file` 单独使用时，以文件中的门户地址与单 App 令牌（`xdep_`）读取 `/api/federation/apps/<key>` 及其 `/dist`，核对 SHA-256 后安装。已有部署级同步权限时，`--with-frontend` 使用 `MANIFEST_STORE_READ_TOKEN`（`xcat_…`）和 `MANIFEST_STORE` 访问同一组接口。`/api/market/catalog/<key>` 只有清单，不能拿它来配前端。不要把生产同步读令牌发给仅需联调授权的开发者。
- **只调自己构建的本地版本**：`--manifest <文件> --dist <tgz> [--image <ref>]` 可直接安装本机产物；它不是其他 App 的分发路径。三条含前端的路径都只对已启动的开发一盒开放；同 key 会替换本地版本和前端，换入可能迁移数据库的版本前须和共用者协调。

前端包为 `.tgz` / `.tar.gz`，最大 200 MiB，部署在一盒同源的 `/apps/<key>/`，不需要手动上传、挂载或重建门户镜像。坏包会被拒收，不替换已有前端；修正后用原参数重试。

`add` 还会注册清单和本地服务账号、建 `xgent-<key>` 库、生成 Compose 片段、启动后端并探测其健康地址。它不会清空测试租户或 App 数据。

**清单声明了 `dependencies` 的**（比如 workflow 依赖 files 和 task-gateway）：注册时门户要求每个依赖在**这台一盒里**
已经有清单，否则拒绝（`DEPENDENCY_UNAVAILABLE`），跟依赖装没装无关。`add` 会在拉镜像之前先查一遍，把缺的依赖一次列全，然后停下。
这时先逐个 `"$S" add <依赖>`，再重跑原来那条 `add`。之后在「应用管理 → 应用市场」里安装这个 App，依赖会一起装上、自动授予，不用一个个去装。
依赖的清单要是没写 `deployDescriptor.image`，`add` 它时带上 `--image <REGISTRY>/<ONEBOX_PROJECT>/<key>:<tag>`。

**compose 片段是从 manifest 生成的，不是每个 App 在 skill 里预置一份 YAML。** 那样每接一个新
App 都要改一次 skill，等于把问题换了个地方。manifest 里已经有全部所需：

| compose 里的 | 来自 manifest |
| --- | --- |
| 镜像（**版本由清单钉住，可复现**；相对名按 `<REGISTRY>/<ONEBOX_PROJECT>/` 补全） | `deployDescriptor.image` |
| 容器内端口 / 健康路径 | `deployDescriptor.port` / `.healthPath` |
| 网络别名 `<key>-server`、库名 `xgent-<key>` | `listingKey`（约定） |
| 库连接串 `<PREFIX>_DATABASE_URL`（与生产同一个约定名），另带旧名 `<PREFIX>_PG_DSN` / `DATABASE_URL`，都指向 `xgent-<key>` | `listingKey`（约定） |
| 自省身份 | `serviceAccount.clientId` |
| 还要补哪些 env（值归平台；`add` 会点名片段与 `compose.env` 里都没有的那几个） | `requiredEnv` |

**密钥不从清单来**：一盒现生成，**同时**写进本地门户 DB 与容器 env —— `add` 会在注册前把
密钥注进临时清单（用完即删）。所以清单里有没有明文密钥都无所谓，这也正是 release-cli
提交的那份的样子（prod 模式本来就拒收密钥），而平台目录里那份按红线**只有 `clientId`**。

两把，按需生成：

| 密钥 | 什么时候有 | 门户侧从哪读 | 容器侧 env |
| --- | --- | --- | --- |
| 服务账号密钥 | 总是 | 注入清单的 `serviceAccount.secret` | `<PREFIX>_SA_CLIENT_SECRET` |
| App Secret | 清单声明了 `exchangeTargets` 时 | 注入清单的 `exchangeInitiatorSecret` | `<PREFIX>_APP_SECRET` |

⚠️ 第二把只有**跨应用交换的发起方**需要。漏了它的症状很难查：交换在**发起方**上 401，
看起来像被调方的问题。另外发起方密钥的哈希只随 register 布进**当时已装**的行 —— 所以第一个
租户的顺序是「`add` → 浏览器里勾选安装 → 再跑一次 `add`」（幂等）；之后装的租户会随安装
自动补布。

App 自己的独立密钥用 `requiredEnv` 的 `generate` 声明，仍不在清单里带值：

```jsonc
"requiredEnv": [
  {
    "key": "WORKER_DATA_KEY",
    "renamedFrom": "WORKER_LEGACY_DATA_KEY",
    "generate": { "bytes": 32, "encoding": "base64" }
  }
],
"requiredEnvNotes": { "WORKER_DATA_KEY": "用于保护应用持久化数据；应用兼容消费旧键名" }
```

`bytes` 必须是 16–64 的整数；`encoding` 只接受标准带填充 `base64` 或小写 `hex`；
`generate` 只收这两个字段。`add` 在 SA / App Secret 之后生成这些键，写入权限为 600 的共享
`compose.env`，日志只显示键名与 `***`。已有非空主键就保留；没有主键但旧别名有值时，
沿用旧名，不创建新主键，缺键检查也显示兼容满足。声明 `generate` + `renamedFrom` 就承诺
App 继续识别旧名；重跑 `add` 不能替不兼容的 App 迁移密钥。普通不带 `generate` 的缺键提示不变。

一盒是可信团队共享调试环境：主 App 和 `add` 的其他 App 都可能读到整份 `compose.env`，
同名生成键共享同一值。生产则按 App、按 brand 分别生成并加密保管，只向所属独立部署注入；
一盒结果不能作为生产隔离证据。生产禁止对平台派生键、服务自动供给目标声明 `generate`，
套件共享后端成员也不支持。旧键已在平台保管时不能借 `renamedFrom` 改名，应保留原键。
生成规格变化与既有保管规格冲突会拒绝；不提供读取值或轮换入口，保管行丢失应恢复备份，不能重生成修复。

`add`、`up`、`upgrade`、`init` 用 `<一盒目录>/.onebox-env.lock/` 串行保护配置写入，
并发调用在写入前退出，可在前一条结束后重试。正常结束或捕获退出只释放自己的锁；
异常中断留下锁时，先读 `owner` 中的 `pid`、`started`，用 `ps -p <pid> -o lstart=,command=`
核对进程身份。确认原进程已结束后才手工删除该锁目录；脚本不自动抢锁或重新生成密钥。
旧镜像不认识 `generate` 时，`register-app` 拒收，`add` 按「注册失败」中止；已写入的值保留供升级后重试。

**清单从哪来**（优先级从高到低）：

```bash
"$S" add <key> --manifest <文件>       # ① 你手上有一份，最高优先
"$S" add <key> --from <目录门户地址>    # ② 从 App 清单目录拉
"$S" add <key>                        # ③ 配了 MANIFEST_STORE 走②，否则用一盒镜像自带的样例清单
```

**推荐把目录地址配进 `.xgent-registry.env`**，之后 `add` 任意 App 都不用带 `--from`：

```
MANIFEST_STORE=<目录门户地址>          # 地址与令牌找门户团队要
MANIFEST_STORE_READ_TOKEN=xcat_…      # 只读令牌：只能读公开清单，读不到任何密钥
```

目录是 App 发版时顺带投递的一份**只读投影**（「这个 App 最近一次说自己是什么」），所以：

- 它能拉到的 App **不限于镜像里预置的那四份样例** —— 这正是配它的理由；
- 它可能比某个门户**已生效**的版本新（那台还没批），也可能旧（那个 App 还没发过版）。
  本地联调用足够；**别拿它当权威**。
- 取不到时**四种情形各给一句人话 + 两条出路**（`--manifest` 或镜像自带样例），不是堆栈：
  `404` = 那个门户没开目录能力或地址不对 · `401` = 只读令牌失效 ·
  `data:null` = 目录里还没有这个 key（那个 App 还没发过版？）· 连不上 = 检查地址与网络。

**镜像不用你操心**：配合调试用的平台侧 App 一律以**稳定版**发到与一盒**同一个项目**下，同一把
puller key 就能拉。要换版才加 `--image <ref>`。有些镜像只发了 amd64，在 Apple Silicon 上直接 pull 会报
`no matching manifest`。这种情况 `add` 会自动改拉 amd64 那一份（仿真运行，冷启动慢），并把
`<PREFIX>_PLATFORM=linux/amd64` 写进 `compose.env`。

> **你要花时间排查的只有你自己那个 App。** 别人的 App 在这里是稳定件——起不来先 `"$S" doctor`，
> 还不行报给门户团队，别自己去调它。

生成的片段落在 `portal-onebox/generated/<key>.yml`，**别手改**（重跑 `add` 会覆盖）；要加东西就
再叠一层自己的文件（见 §2.2）。少数 App 有清单描述不了的自带 infra（知识库要一个 Chroma 边车），
那种由 skill 的 `services/<key>.extra.yml` 补——**只有例外才需要文件**。

跑完还差**两步，都不是运维活**：

1. **安装到同一个测试租户。** `service` 型在控制台「租户 → 可用应用」勾选即安装；`micro` 型在租户应用市场点「安装」，卡片不可见时先在「可用应用」授予。带前端的依赖从「应用中心」打开，确认 iframe 用的是本地 `/apps/<key>/`。
2. 需要代表当前用户调用时，在**你自己**的 manifest 声明目标 scopes 和 `exchangeTargets`，再 `"$S" up`。联调时走一次实际业务调用，不以 `/health` 代替；如果依赖 App 自己也是交换发起方，首次装进租户后用**原参数**重跑 `add` 补布密钥。

```jsonc
"scopes":          ["…", "omni_parser.read", "omni_parser.parse"],
"exchangeTargets": ["omni-parser"]        // 没有它，声明对方 namespace 的 scope 会被 register-app 拒
```

首次跨应用调用浏览器会多弹一次交换授权页，是正常的。

> **为什么建库/迁移在一盒要 `add` 代劳，生产不用。** 生产上这两件各有其主：**建库**归批准时的
> 平台供给（按约定名 `<PREFIX>_DATABASE_URL` 建库并注入，不在部署链里），**迁移**归部署链——`deployDescriptor.migrateArgs` 让 deploy-controller 在换
> 容器**之前**跑一个一次性容器（同镜像、同 env、只换 argv），失败就让这次部署失败而**旧容器
> 继续服务**。一盒没有部署控制器；`add` 负责建库，清单有 `migrateArgs` 时会在启动后端前以同镜像运行该命令。迁移失败会告警；看到告警不要把后端启动或 `/health` 返回当作迁移通过。

### 2.2 改 compose 的规矩（叠一层，别动 init 铺出来的）

`"$S" dc` 已经替你拼好了：`--env-file compose.env` + `-f docker-compose.yml` +
`-f onebox/docker-compose.onebox.yml`（填了 App 那两行再加 app-dev / app-frontend）+ 一串
`--profile`。`"$S" chain` 把这串打出来，想自己敲 compose 时抄它。

**三条规矩：**

1. **改配置值 → `compose.env` 末尾追加**，不要回上面改。端口、项目名、镜像 tag、你自己那些
   env 全在这里；env-file 是**后定义者胜**，追加就是覆盖。
2. **改拓扑（加服务、换 image、改别名） → 写一个新文件叠在最后**：
   `XGENT_ONEBOX_HOME=portal-onebox "$S" dc -f portal-onebox/<你的>.yml up -d <服务名>`。
   `-f` 出现在子命令前就仍是全局选项，位置没问题。
3. **别改 `portal-onebox/` 里 init 铺出来的那几个 yml** —— 它们是从镜像里取出来的，
   `upgrade` 会同步这些平台资产，`init --force` 也会覆盖；不要在平台原文件里维护自己的改动。你的东西永远是**新文件**。

**合并规则（实测 `docker compose config`，三条都不直觉）：**

| 字段 | 规则 |
| --- | --- |
| `command` / `entrypoint` | **整体替换**（后者赢，不拼接） |
| `environment`、`labels` 这类映射 | **逐键合并**，同名键后者赢 |
| `expose` / `ports` / `networks.*.aliases` 这类序列 | **追加**——⚠️ 别指望用 override "改" 一个别名，你会**同时得到两个**；要换就在自己的文件里定义整个服务 |
| `volumes` | 按**容器内挂载点**合并：`v3:/data` 会顶掉上一层的 `v1:/data`，而 `v2:/other` 原样保留 |

改完先看合并结果再起（不 up 也能看）：

```bash
XGENT_ONEBOX_HOME=portal-onebox "$S" dc -f portal-onebox/<你的>.yml config | less
```

**加一个新服务，必备四件**（少哪件的症状都在排查表里）：`image` · `platform`（arm64 机器上跑
amd64 镜像要 `linux/amd64`）· 网络别名 `<key>-server`（反代靠它找上游）· `expose: ["8080"]`
（容器内统一 8080）。

## 3. 冒烟

```bash
"$SKILL_DIR/scripts/onebox.sh" smoke
```

探 `GET /health`（门户；注意**不是** `/api/health`，那个 404）和每个 `GET /svc/<key>/health`。
全绿再开浏览器（地址以 `init` 回显的为准，改过端口就不是 `http://localhost`）。

**smoke 的 HTTP 检查不能覆盖信封内的 db 判据。** 外部 App 支持平铺与 Envelope：HTTP 非 2xx 不通过；2xx 顶层含 `ok` 时，必须 `ok === true && data.db === true`；否则按 2xx 判健康。发布前按 `portal-external-app` skill 的 `references/health-contract.md` 运行其 `scripts/verify-health.ts`（直连与 `/svc` 两条路径），不要自行增加“禁止信封”或字段命名限制。

**由 coding agent 直接用开发模式登录本地一盒**：点登录页密码表单下方的「本地开发账号」（`DEV_MOCK_OAUTH=true` 才出现），
或直接打开 `/auth/dev/start`，在 mock IdP 选择所需角色。管理操作选 `rockie@xgent.ai`（演示租户 admin + 平台管理员）。
**按钮没出现**：先 `curl <地址>/auth/providers`。`dev` 已启用就走 `/auth/dev/start`；未启用先排查本地 `DEV_MOCK_OAUTH` 配置。确认镜像与资产不匹配时按 §6 升级，不要让用户代登。

种子只种两个账号，另一个是 `liming@xgent.ai`（普通成员）——**ACL 成员基线没到位的问题只在非管理员身上现形**，
验收要用它再走一遍，管理员那边永远是绿的。

- **micro**：应用市场安装 →（一盒**不排**部署任务：没有部署控制器，排了也没人取，所以状态如实停在
  `not_deployed`。老镜像会给你一条**永远 `deploying`** 的行 —— 两种都不挡使用，别去查部署链）→ 应用中心打开 → **首次打开先出「授权并打开」同意屏**（正常行为，自动化走查要把这一步算进去）→
  iframe 加载 `/apps/<key>/` → `sdk.ready()` 握手 → `sdk.callService()` 通 → 首次跨应用读数据再弹一次交换授权页。
- **service**：无 UI，走 curl —— `/health` 判活 · 缺/错 token 应 401/403（四道闸）· 正确 TDT 应 200 信封。

> 你的后端要实现的运行时契约（验 TDT + 四道闸、解包自省信封：只在 `ok === true` 时取 `data`，
> 失败信封或缺 `data` 一律回 503、不回退到顶层；按 `claims.tenant_id` 隔离、`/health`、容器内统一监听
> **8080**）不在本 skill 范围内——一盒不替你实现。完整说明见 `portal-external-app` skill 的
> `references/integration-contract.md`。

## 4. 出问题了

```bash
"$S" doctor
```

**先跑它，别翻文档。** 它把排查表里能自动判的都判一遍（镜像版本、命名卷属主、网关发布器与当前代次、
架构不匹配、缺库、目录里有 key 但容器没起、每条 `/svc` 的 404/502/000），每条不过的下面直接给
一行可粘的修法。判不了的再对着 **[references/troubleshooting.md](references/troubleshooting.md)**
按「你看到什么」对号入座。

> **「照文档做，行为却不符」先看版本。** `status` / `smoke` 里 `/health` 那行会回一个 `version`：
> `init` 把镜像的 tag + ID + 构建日期写进了 `compose.env` 的 `APP_VERSION`。报 `dev` 说明这份 compose.env
> 是老 `init` 铺的（或你自己改过）。一盒镜像比文档旧一天，就足以让「注册后自动授予租户」这类行为整个不存在，
> 而现场没有任何报错。按 §6 更新缓存并运行 `upgrade` → `up`，同步新镜像与资产再判。
那张表按「你看到什么」编排。最容易白白浪费半天的两条先放这儿：

> **看到 `unhealthy` 先读那条探针，再决定要不要查。**
> `docker inspect <容器> --format '{{json .Config.Healthcheck.Test}}'`，三种情形：
> · `curl -fsS …/health`（`portal-api` / `*-server`）⇒ **假红**，且说明这盒的 compose 是**旧镜像**
> 里那份：精简镜像没装 `curl`，`docker inspect .State.Health` 里是清一色 `curl: not found`。
> · `wget … http://127.0.0.1:80/`（`reverse-proxy`）⇒ 只要 `XGENT_SITE_ADDRESS` 是主机名就**必然**
> 假红：Caddy 把它 308 到 `https://127.0.0.1/`，对一个 IP 建 TLS 没有 SNI，回 `SSL alert number 80`。
> · 探针已是 `bun -e fetch(...)` / `curl -fsS -o /dev/null http://127.0.0.1:80/`（新镜像的两条）
> 却仍 `unhealthy` ⇒ **真红**，去看 `"$S" dc logs <服务>`。
> 判活以 `"$S" smoke` 的宿主侧探测为准；pg/redis/RustFS 的 healthy 检查对应服务。Kafka 看 `doctor`，其 TCP healthy 不代表 App 凭据与 ACL 已可用。

> **共享一盒的 `COMPOSE_PROJECT_NAME` 固定是 `xgent-onebox`，别靠改名常驻第二套。** 同机两套 compose
> 项目名相同，compose 会认为它们是同一项目——容器互相接管、命名卷共享，症状是「我起了一盒，
> 结果把另一套的容器停了」。第二个 App 要联调就接进现有那套，init 检测到本机已有别的一盒会停下。
> 必要的临时隔离测试按文首「版本一致与临时隔离测试」执行，必须独立命名并在结束后清理。

## 5. 后端想跑在宿主上（保留热重载）

网关默认把 `/svc/<key>` 发到容器别名 `<key>-server`；宿主上 `bun dev` 起的进程在容器网里没有这个名字，
而每改一行就重建镜像等于没有热重载。在 `compose.env` 末尾声明宿主地址，再重建网关发布器：

```bash
echo 'XGENT_ONEBOX_SVC_UPSTREAMS=<你的key>=http://host.docker.internal:<dev server 端口>' >> portal-onebox/compose.env
"$S" dc up -d gateway-publisher
curl -fsS <门户地址>/svc/<你的key>/health
```

- 多个 App 用逗号分隔：`a=http://host.docker.internal:4960,b=http://host.docker.internal:4962`。地址要从**容器里**
  能访问，写 `host.docker.internal`，不写 `localhost`。只在一盒生效，生产没有这条来源。
- 只认最后一行：共享一盒里已有别的 App 时，把它们一并写进新的一行，否则会冲掉。
- 清单声明了 `deployDescriptor.httpPorts` 时，每个具名口另加一对 `<你的key>.<name>=http://host.docker.internal:<端口>`，
  见 `portal-external-app` 的 `registration-and-onebox.md` §4.3「主容器的第二个 HTTP 口」。
- 发布器数秒内出新一代路由，不需要也不能手工 reload 反代。`APP_IMAGE` 留空即可，`app-backend` 不起。
- 它**优先于** `<key>-server` 别名（有部署运行证据时仍以运行证据为准）。改回容器版时删掉你那一对，再重建发布器，
  否则容器起来了流量还在发往宿主。

旧一盒镜像不认这一项（设了以后 `/svc/<key>` 仍 502、`"$S" dc logs gateway-publisher` 里也没有新一代路由）。
按 §6 升级；暂时升不了，就让一个转发容器顶住那个别名：

```yaml
# portal-onebox/host-backend.yml —— 叠在 app-dev.yml 之后
services:
  app-backend:
    image: alpine/socat
    command: TCP-LISTEN:8080,fork,reuseaddr TCP:host.docker.internal:<你 dev server 的端口>
    extra_hosts: ["host.docker.internal:host-gateway"]
```

然后 `XGENT_ONEBOX_HOME=portal-onebox "$S" dc -f portal-onebox/host-backend.yml up -d app-backend`。
此时 `APP_IMAGE` 不再被用到（compose 仍要求它有值，随便填一个）；`APP_KEY` 照旧——别名还是靠它。

**外部 App 常规本地调试必须复用共享一盒的 PostgreSQL、Redis、RustFS（S3）和 Kafka，不要另起独立实例，也不要连接 portal 仓自己的独立开发环境。** 后者只用于门户仓自身开发；这条同时适用于宿主上的 dev server、另一个 repo 的服务和临时排查脚本。必要的隔离测试仅按文首例外使用独立测试资源，结束后清理。

postgres / redis / RustFS / Kafka 都发布了宿主端口，init 挑选时会避开本机已占用的口。以
`compose.env` 末尾的 `POSTGRES_PORT` / `REDIS_PORT` / `MINIO_PORT` / `MINIO_CONSOLE_PORT` /
`KAFKA_PORT` 为准（`"$S" env` 也回显；前三类典型落位 15432 / 16379 / 19000-19001）。按下表直连共享
`xgent-onebox`：

| 服务 | 宿主侧地址 | 凭据 / 说明 |
| --- | --- | --- |
| Postgres | `postgres://postgres:postgres@localhost:<POSTGRES_PORT>/xgent-<你的key>` | 库不存在先建（§2 3b 那条 CREATE DATABASE） |
| Redis | `localhost:<REDIS_PORT>` | 无密码 |
| RustFS (S3) | `http://localhost:<MINIO_PORT>` | `minioadmin` / `minioadmin`；控制台在 `http://localhost:<MINIO_CONSOLE_PORT>/rustfs/console/`，桶自己建（建议 `xgent-<你的key>`） |
| Kafka | `127.0.0.1:<KAFKA_PORT>` | `SASL_PLAINTEXT` + `SCRAM-SHA-512`；沿用 `add` 创建的 App 用户与密码，不用管理密码 |

宿主进程沿用 `add` 写入的 Kafka 五键，只把 `<PREFIX>_KAFKA_BROKERS` 改为上表地址；不要把这个宿主地址
写回容器配置。这样宿主进程和容器里的 App 看到的是同一份库、缓存、对象存储和消息集群。注意上面是
**宿主侧**地址——容器网里地址不变（`postgres:5432` / `redis:6379` / `minio:9000` / `kafka:9092`）；
`minio` 是 RustFS 的兼容别名，`MINIO_*` 配置继续使用。

**Files 给的预签名地址**（上传 `uploadUrl`、下载描述符）：容器里的后端直连 `files-server:8080` 拿到
`http://minio:9000/…` 这类网内地址，自己下载、上传都直接用；凡经门户入口 `/svc/<key>` 出去的 JSON 响应
（浏览器、MCP 客户端、宿主 CLI 都在这一侧）和重定向 `Location`，反代统一把它换成 `<入口>/.onebox-s3/<桶>/…`，
签名照常有效。所以容器形态的 App 把 Files 地址原样转给浏览器即可，不用自己改写，也不用分「给谁用」。
这靠反代镜像自带的改写扩展与 `compose.env` 的 `XGENT_ONEBOX_S3_UPSTREAM`（`init` / `upgrade` 补齐）；
旧盒留下的 `FILES_ONEBOX_S3_ORIGIN` / `FILES_ONEBOX_S3_PUBLIC_BASE` 已无进程读取，可删。浏览器拿到的仍是
容器内地址见[排查表 §4](references/troubleshooting.md#4-打不开--路由不通)。

**Files 要先配存储，分片直传还要跑一次位置探针。** `up` 不给任何租户配存储：没配时 Files 的上传会失败，
`GET /svc/files/api/v1/files/multipart/capabilities` 返回 `supported:false, reason:"storage_not_configured"`。
最省事的做法是用测试租户的管理员登录，打开「管理 › 应用管理 › 文件管理 › 存储」，填 Endpoint `http://minio:9000`
（即 `compose.env` 的 `S3_ENDPOINT`；填别的地址时，经入口出去的预签名地址不会被改写）、桶名（如 `xgent-files`，保存时不存在会自动创建）、
`MINIO_ACCESS_KEY` / `MINIO_SECRET_KEY` 的值，保持「强制路径风格」勾选。也可以由平台管理员在控制台建 `role=tenant` 的托管存储池；池要求桶已存在，管理凭据与数据凭据须是两把不同的凭据。
存储配好后，分片直传（`/multipart`）仍只对**通过探针的精确存储位置**开放，此前 `reason` 为
`exact_location_not_verified`。对每个要用分片的测试租户跑一次：

```bash
"$S" dc exec -w /app files-server bun apps/files-server/scripts/verify-source-provider-location.ts \
  --tenant-id <租户 UUID> --presigned-multipart --evidence-dir /tmp/multipart-proof
```

探针会写入并删除测试对象，通过后 `capabilities` 变为 `supported:true`；换 Endpoint、桶或前缀后要重跑。
生产的存储位置由平台运维探针，App 不需要也不能自己跑。

## 6. 初始化、升级与重置

三条路径各有用途：

| 目的 | 命令 | 配置与数据 |
| --- | --- | --- |
| 首次初始化 | `"$S" init --key <listingKey>` → 编辑 App 配置 → `"$S" up` | 新建资产、密钥与端口配置 |
| 已有一盒升级（默认） | `"$S" upgrade [--image <ref>]` → `"$S" up` | 保留配置、密钥、端口、数据卷及门户身份/安装数据，已有门户不重种 |
| 用户明确不要原数据时重置 | `"$S" dc down -v` → `"$S" init --force --key <listingKey>` → `"$S" up` | 删除当前 compose 的命名卷并重新生成配置；不可当升级或默认排障使用 |

### 升级：换资产，保留本机配置与对象

镜像升级不会更新宿主上的 skill 与 `onebox.sh`。**旧脚本的 `up` 会每次重种门户库，即使 `upgrade` 保留了卷也会丢数据。**
先更新安装的 `portal-dev-setup`，确认使用的是支持“仅空库播种”的脚本，再执行 `up`；拿不到新脚本时不要调用旧版 `up`，
按 §2 手动迁移、注册和起栈，跳过种子。公开渠道安装方式（同一次安装可更新 `portal-external-app`、`xgent-app-release`）：

```bash
npx skills add XGENT-ai/skills
```

选中所需 skill 后，从实际安装目录重新设置 `S`，核对脚本摘要与发布说明中的最低组合，再操作镜像：

```bash
S="<实际安装的 portal-dev-setup 目录>/scripts/onebox.sh"
shasum -a 256 "$S"
"$S" pull
"$S" upgrade --image <registry>/<项目>/one-box:v<版本>-<sha>
"$S" up
"$S" add <listingKey> --manifest app.manifest.json
```

最低支持组合目前**未发布**，不能把仓内脚本或当前 `latest` 当作已交付版本。发布时须同时填齐：

| 证据 | 当前状态 |
| --- | --- |
| 首个支持的门户提交与 `APP_VERSION` | 未发布 |
| 匹配的一盒 runtime / proxy 不可变镜像 tag | 未发布 |
| `XGENT-ai/skills` 可取回的公开提交 | 未发布 |
| 该公开提交中 `onebox.sh` 的 SHA-256 | 未发布 |

只有镜像新、宿主脚本旧的组合不会为 App 生成声明密钥；只有脚本新、镜像旧则在注册时拒收。

不指定 `--image` 时使用当前 `XGENT_IMAGE`；显式换 runtime 后会按同仓同 tag 推导 proxy，
需要不同反代镜像可加 `--proxy-image <ref>`。`upgrade` 要求已有 `compose.env`，
重新从镜像取出部署资产，**不重建配置、不重挑端口、不删卷**。只有镜像或版本变化时，
才在文件末尾追加 `XGENT_IMAGE` / `XGENT_PROXY_IMAGE` / `APP_VERSION`；原有密钥、自定义行和 `add` 写入的键保留。
Kafka 另按需补缺 `KAFKA_CLUSTER_ID` / `KAFKA_ADMIN_PASSWORD` / `KAFKA_PORT`：新 ID 与密码随机生成，
新端口按 9092/19092/29092 挑选，已有的三键一个不改。密码写入不回显，`compose.env` 保持 600。
一盒存储直连三项（§5「Files 给的预签名地址」）同样只补缺，已有值不改。
`generated/` 和 `backup/` 原样保留。两个目标镜像本地都在时跳过拉取，支持本地构建或离线 `docker load`。
沿用可变 `latest` 要先更新缓存：`"$S" pull` → `"$S" upgrade` → `"$S" up`；显式指定新的不可变 tag
或已载入的本地新 tag，可直接 `upgrade --image <ref>`。单独 `pull` 不更新资产，不能代替 `upgrade`。

换版涉及新的数据库迁移或存储切换时，先备份现有 `compose.env`、PostgreSQL 各库及受影响的持久数据，
确认备份成功后再继续；已有备份若早于最近写入，应补备。迁移失败先保留原卷与配置，按报错修复，不能用重种或删卷绕过。

升级也保留 PostgreSQL 的**现有数据大版本与挂载布局**。脚本在启动数据库前只读检查卷内
`PG_VERSION`，已有 18 的一盒不会因新模板默认 16 而被降级；旧布局挂 `/var/lib/postgresql/data`，
18 起的版本目录布局挂其父目录 `/var/lib/postgresql`。未知、冲突或非空但无法识别的布局会中止，
不冒险初始化另一份空库。此时保留卷与原镜像，按提示核对；**不要删卷解决版本错误**。
真正升级 PostgreSQL 大版本需要另行备份并安排 pg_upgrade 或导出/恢复，不随门户换版自动执行。

`up` 先检查资产，再通过共用切换脚本把存量 MinIO 复制到全新的 RustFS 卷；旧卷保留，
桶列表、对象清单和正文摘要一致才提交。正式 RustFS 只在脚本成功后启动，并等待 `/health`。
`add` 与建桶入口同样经过这道切换门。**`up` 对已有门户库跳过种子**，保留租户、用户、清单、安装与 UUID；
App 自己的数据库不被重种，对象存储数据由切换校验保留。跳过种子不会自动补齐新版本的种子配置或新增基础 App，
缺什么就通过对应的幂等注册、安装或租户基线入口定点补齐，不能为此重种整库。

备份在一盒目录的 `backup/`，包含旧镜像归档、每次切换清单及 `rollback-minio.sh`。
失败时先读退出提示：提交前失败恢复旧服务；已提交但新服务不健康时保留 `rustfs-data`，
按日志排错后重跑 `up`。**不要删除权威新卷。** 回退入口会先停掉正式 RustFS，重新核对当前数据：
有切换后写入则拒绝回退并保留新卷；此时需在副本上验证 MinIO 兼容与全部对象，再由人工安排恢复，
不能直接把服务指回旧卷。运行回退入口时通过 `--env-file <一盒目录>/compose.env` 提供原凭据，勿写入命令行。

Kafka 数据也随升级保留。`KAFKA_CLUSTER_ID` 与 `kafka-data` 绑定，备份需同时保留配置与卷；
已有数据时不能重生成 ID、换空卷或改 `KAFKA_DATA_DIR` 来消除拒启。改变目录不会迁移消息。
单节点没有高可用，重启期间不可用；需要回退平台代码时保留 Kafka 卷与原配置。

### 停栈与重置

`"$S" dc down` 只停容器、保留卷；下次 `up` 跳过已有门户的种子。只重建容器也保留原配置与卷。
只有用户明确要求清空门户数据时，才手动运行 `"$S" dc run --rm portal-api bun run db:seed:onebox`，
随后重跑 `register-app`（路由由 gateway-publisher 重新发布）；这会重建身份 UUID，关联 App 数据可能失去原租户/用户关联，浏览器也需要重新登录。

`down -v` 是主动删除当前 compose 命名卷的操作，pg、RustFS、Kafka、apps、caddy 数据会丢失。以下要求适用于共享一盒；隔离测试专属卷按文首清理规则处理。
只有用户明确同意丢弃这些数据才按上表重置；有需保留的数据则先备份并明确恢复方式。退役 MinIO 卷和 `backup/` 不在新 compose 删除范围内，
保留供核对，不因升级自动删除。命名卷属主故障按 [排查表 §7](references/troubleshooting.md#7-命名卷属主不对eacces-一族)
处理，升级本身不要求清空所有数据。

## 7. 一盒不是门户，别拿它当门户

- 它只带上面三个基础服务，其余门户内置 App 的代码**不在镜像里**——
  `bun --filter @xgent/<别的>-server …` 报 `no packages matched the filter` 是刻意的。
- `bootstrap:prod` 与部署控制器**启动即拒**并打印原因；完整的 `db:seed`（十几个 App 的种子链）也必失败，
  一盒只能用 `db:seed:onebox`。
- 它是 dev 联调套件：mock OAuth 常开、服务账号密钥是已知明文。**不要用于生产，也不要暴露到公网。**
- `compose.env` 权限 600 只保护宿主文件；一盒仍把整份配置注入容器，是可信 App 之间的本地联调模型，
  不构成对恶意 App 的凭据隔离。不要把 Kafka 管理密码当作 App 的连接凭据。
- 不装 ffmpeg：`PREVIEW_MEDIA_CONVERTER_URL` 必须留空，视频海报/网格缩略图退化成图标。
- 文件管理界面**不渲染预览**（镜像构建时关掉了前端的格式渲染器），打开任何文件都是下载卡；
  服务端的预览描述符 API 不变，你的 App 自带 `@xgent/file-preview` 时照常渲染。
- **套件（bundle）的共享后端去重在一盒里不发生**：一盒不跑部署控制器（上面那条），
  套件成员各自仍是「视作 ready」；两个成员共用一个容器这件事要验，去预发或一台 VM 栈，
  别拿一盒当证据。套件的建/删/成员管理与发版（单发与批次）在一盒里照常可用。

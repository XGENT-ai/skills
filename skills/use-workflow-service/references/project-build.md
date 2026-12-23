# 项目镜像与产物构建

把自己的项目接到 workflow 的 CI 时读取。CI 是一条普通流程，没有 `ci_*` 专用接口、工具或另一套身份闸：租户管理员从内置模板建流程、配凭证、发布，项目方用 [MCP](mcp.md) 或 [Open API](open-api.md) 发起和查询。节点与动作目录由平台运维登记，能否使用以目标租户的动作目录和预检为准。

## 谁做什么

| 角色 | 动作 |
| --- | --- |
| 平台运维 | 在 Task Gateway 登记 CI 动作键、批准租户使用平台节点；租户也可绑定自有 runner |
| 租户管理员 | 建凭证集，从模板建流程，替换常量并选凭证集，发布，按需限定发起人，运行预检 |
| 项目方 | 仓库提供 `ci-build.sh`；发起构建并核对产物身份 |

## 仓库侧：`ci-build.sh`

放在项目根目录，必须是普通文件，不能是符号链接。

- `--version`：stdout 只输出三段数值版本（无 `v` 前缀、无预发布后缀）和一个换行。
- `--build`（镜像）：按环境变量 `CI_IMAGE,CI_PLATFORM,CI_BUILDER,CI_BUILD_ARGS_JSON,CI_COMMIT,CI_VERSION` 生成本地单架构镜像，不推送；标签 `org.opencontainers.image.revision` 与 `org.opencontainers.image.version` 必须等于提交与版本。runner 核验身份后统一推送，脚本不碰镜像仓库凭证。
- `--build`（产物）：在 `CI_DIST_DIR` 生成 `CI_TARGETS_JSON` 各 target 的归档与 checksum；`--publish-shard`、`--publish` 负责上传，R2 目标与凭证只在上传阶段给出。
- Linux arm64 镜像和产物分片可由 Apple Silicon Mac 上的 Docker 构建。Mac 承接 `ci.dist.build.arm64` 需 runner bundle ≥ 1.0.14；在 Linux 容器内编译并导出到 `CI_DIST_DIR`，不要在宿主直接运行 Linux 程序。`ci.dist.publish` 仍在 Linux amd64 执行。

镜像 tag 固定为 `v<version>-<commit 前 7 位>`。tag 已存在且身份一致就复用，被其他提交占用则报 `TAG_EXISTS`，不会覆盖。

## 凭证集

凭证集由 Task Gateway 按租户加密托管，只在任务执行时下发。管理员在工作流「凭证」页直接录入密钥。Agent 只核对条目名、版本、公钥和指纹，不要求用户粘贴秘密，不读取、转发或回显明文。

下表是受信接入程序的接口契约，使用用户 TDT（`userinfo.read`）。需要自动写入时，程序从密钥管理器直接取值并提交，不经模型、流程输入、YAML、日志或命令行。删除或轮换前须确认租户、凭证集和受影响的流程；旧值无法从接口读回。

| 路由 | 权限 | 说明 |
| --- | --- | --- |
| `GET /v1/credentials` | 流程管理者 | 每项含 `tenantId,scope,entries`；条目只含元数据（名称、版本、公钥与指纹等），不回传密钥值 |
| `PUT /v1/credentials/{set}/{name}` | 租户管理员 | `{value}`，1–65536 字节；集不存在即创建 |
| `POST /v1/credentials/{set}/{name}/ssh-key` | 租户管理员 | 生成或轮换部署密钥，须带 `Idempotency-Key` 头，同键重放回同一把公钥 |
| `DELETE /v1/credentials/{set}/{name}` | 租户管理员 | 不存在回 `data:null` |

| 动作 | 需要的条目 |
| --- | --- |
| `ci.image.build.amd64`／`.arm64` | `git.deploy_key,registry.username,registry.password`；私有 npm 包按需加 `npm.image_exchange` |
| `ci.dist.build.amd64`／`.arm64`、`ci.dist.publish` | `git.deploy_key,r2.access_key_id,r2.secret_access_key`；配置 Files 阶段时加 `files.client_id,files.client_secret` |

部署密钥的公钥要加到 Git 仓库才算授权。轮换后旧公钥立即失效，先加新公钥再重新预检。不同租户的同名凭证集互不相通，授权前核对租户与指纹。

**镜像构建要装私有 npm 包**：条目 `npm.image_exchange` 是 JSON 字符串 `{"repo","listingKey","releaseToken"}`，恰好三个字段，`repo` 与流程常量一致。它是应用发布凭证，有发布权，不是只读 npm token，所以一项目一集，并限制发起人。新构建时节点换取短期只读票，通过 `CI_NPM_CONFIG` 指向的 fd 交给 `ci-build.sh --build`（内容为 `registry,scopes,token,expiresAt`），派生的配置只写到 `XGENT_CI_NPM_DIR`；脚本一次读完并关闭该 fd，以 BuildKit secret 传入构建。已投递但读不了或无效时要失败，不回退到宿主配置。这项能力要求所有可调度节点都已升级：预检依次出现 git、registry、npm-portal 才算启用，且只证明该节点到门户可达，仍需用一个未占用的 tag 实际装包验证。

## 建流程、发布与预检

1. 从模板 `project-image-build`（双架构镜像）或 `project-dist-build`（双架构产物加发布）建草稿，替换仓库、镜像仓库路径或 R2 目标，为每个动作节点选凭证集。需要限制构建机器时，为对应动作配置[区域与最低性能](authoring.md#task-gateway-选机)。发起表单只有 `commit` 与 `version`。
2. 发布。引用凭证集的流程只能由租户管理员发布，否则 403 `CREDENTIAL_PUBLISH_FORBIDDEN`。
3. 按需 `PUT /v1/workflows/{id}/start-scope`，规则见[编排参考](authoring.md)。它不约束服务态、定时与事件发起，凭证集权限较大时这些入口要另行核对。
4. `POST /v1/workflows/{id}/check` 预检当前已发布版本，之后 `GET` 同一路径读结果。步骤依次为 `model,readiness,credentials,probe`，只读探测最长等 5 分钟。核对 `data.id`、`versionNo` 和各节点结果；`running` 时继续 GET，不重复 POST。结果仅供参考，不阻止发布或发起；版本或凭证变化后重跑。

预检会按每个动作的选机条件检查就绪。`git`、`r2` 探测通过只说明能读仓库、签名列举对象，不证明能编译或上传。验证分片交付时用获准的测试凭证，从一开始就选隔离前缀：构建前就可能写入 `ci-build.json`。核对归档、校验文件与 `ci-<target>.json` 回执的提交、版本、目标和摘要。

保留模板里动作步骤的长超时（PT4H）：时间从提交算起，包含排队。

## 发起与核对

1. `workflow_list` 找流程，`canStart:false` 表示不在发起范围内。已知动作键时可用 `action_catalog {target:"task-gateway"}` 核对真实输入输出。
2. `instance_start`，`input` 为 `{"commit":"<40 位小写 SHA>","version":"<ci-build.sh --version 的输出>"}`；不接受短 SHA、分支名或预发布版本，提交须已推到仓库。带稳定的 `idempotencyKey`，例如 `build:<commit>:<version>:1`；发版流程约定为 `<repo>:<commit>:<version>:<releaseMode>`。明确要再构建一次时才换键，请求超时用原键重发。
3. 每个实例至少间隔 20 秒查一次 `instance_get`，并设观察上限。
4. 实例 `completed` 后核对动作输出。镜像为 `image,tag,digest,platform,commit,version,reused,startedAt,finishedAt`；产物为 `artifact,target,digest` 加同样的身份字段。平台、提交、版本与请求一致且 digest 非空才算成功；`reused` 为真表示复用同一身份，未重新构建。
5. 失败或待确认先查原实例，见[恢复失败或待确认的节点](authoring.md#恢复失败或待确认的节点)。取消实例不保证 runner 停止，也不等于没有推送。

构建流程不发布 App。带发布步骤的流程中，`preflight` 只检查不提交，`pending_review` 只是提案已提交，不是已上线。

## 腾讯云自定义镜像

`ci.cvm.image.amd64` 用同一提交已构建好的 `linux/amd64` 镜像制作系统盘镜像。它由平台专用服务执行，不支持自有 runner，只对获准的租户与项目开放，会产生云资源费用；动作目录里没有它就不可用，不要自行拼接。它单独建流程，不并入构建流程。

- 输入：`service,repo,project,region,commit,version,images`。`images` 是 JSON **文本**，按角色取各构建回执的 `image` 与 `digest`，如 `{"app":{"image":"…","digest":"sha256:…"}}`，角色须与授权完全一致。
- 仓库在根目录提供 `ci-bake.sh`（`--version`、`--bake`），离线加载 `CI_IMAGES_TAR` 里的 `ci-local/<角色>:input`，不再登录或拉取私有镜像。
- 凭证集专用且只含 `git.deploy_key,registry.username,registry.password`。
- 成功后核对 `imageId,region,commit,version,sourceImages,expiresAt`；复用不会延长有效期。`IMAGE_CONFLICT`、`IMAGE_EXPIRED`、`CLEANUP_PENDING`、`CLOUD_RESULT_UNKNOWN` 先请平台运维对账，不要重新发起。

## 按错误码排查

| 错误 | 下一步 |
| --- | --- |
| `START_NOT_ALLOWED` | 请管理者调整发起范围 |
| `CREDENTIAL_MISSING` | 按回包的集名与条目名补齐，再预检 |
| `SECRETS_UNAVAILABLE`（503） | 凭证托管暂不可用，稍后重试或找平台运维 |
| 预检 `RUNNER_UNAVAILABLE`、提交 `PLACEMENT_UNAVAILABLE` | 核对服务可达性、就绪节点的实际档位和区域；不要为通过预检擅自降低下限 |
| `CAPABILITY_DISABLED`、`RUNNER_NOT_APPROVED`、`RUNNER_OUTDATED` | 找平台运维核对动作目录、租户批准和节点状态 |
| `FETCH_FAILED`、`GIT_UNAVAILABLE` | 核对部署公钥是否已加到仓库、仓库路径与网络 |
| `COMMIT_NOT_FOUND`、`VERSION_MISMATCH` | 核对完整 SHA 和该提交声明的版本 |
| `TAG_EXISTS`、`ARTIFACT_MISMATCH` | 已被其他提交占用，换提交或版本，不覆盖 |
| `REGISTRY_UNAVAILABLE`、`ARTIFACT_UNAVAILABLE` | 核对凭证与权限；查询失败不等于 tag 不存在 |
| `NPM_PORTAL_UNAVAILABLE`、`NPM_TOKEN_FAILED` | 前者找运维查节点到门户的网络；后者核对应用与发布票，修复后用新幂等键发起 |
| `BUILD_FAILED`、`PLATFORM_MISMATCH` | 查 `ci-build.sh` 与目标平台；持回包里的 `run` 请运维看脱敏日志 |
| `TIMEOUT` | 可能只是排队过久，不能据此断定没有构建，先查产物 |

# Files 代成员保存（用户模式）

文件要存进本 App 的应用空间、由 App 掌控（用户删改不得），又要让作者本人在文件管理里看得到时读取。
用户要「另存到我的空间」、自己能删改的，用令牌交换出的用户态写个人/团队空间，不用本文。

## 1. 写入

基址为去掉末尾 `/` 的 `PORTAL_BASE_URL` 加 `/svc/files/api/v1/files`，令牌是本 App 服务账号的服务态 TDT（`files.write`）。

- 新建时带 `onBehalfOf=<userId>`：`POST /presign` 放 body，`POST /content`（请求体就是字节）放 query，
  `POST /closed-uploads` 放 body。不传 `spaceId`，文件落你自己的应用空间、仍归你，只是记下署名成员。
- `onBehalfOf` 是成员的**门户用户 id**——该成员门户令牌自省结果里的 `user_id`。**不是你 App 自己的用户主键**。
- 只有应用空间的所属 App 能署名：用户态令牌、写进别的 App 的应用空间（哪怕有 editor 授权）一律
  `VALIDATION_FAILED`（`details.field="onBehalfOf"`）。
- 写入前 files 向门户核实此人是本租户**在职**成员：非成员或已停用 → `VALIDATION_FAILED`；
  门户不可达 → 503 `PORTAL_UNAVAILABLE`，不写入，稍后重试。
- 署名写入时确定，之后不能改；replace 出的新版本继承署名。已写入的未署名文件补不上署名，
  要让作者看见只能带 `onBehalfOf` 重新新建一份（新 fileId），再删掉旧的。

## 2. 谁能看、谁能动

| 角色 | 权限 |
| --- | --- |
| 你（所属 App） | owner：改名/移动、删除、replace、标签、`PUT /:id/content` 原位覆盖 |
| 署名成员 | viewer：在「应用存储 › 我的应用文件」看、预览、下载；**不能**改名、删除、替换、打标签、分享 |
| 其他成员 | 看不到 |
| 租户管理员 | 默认看得到；平台为该租户打开「成员内容隐私」后只剩容量（个数、字节） |

「我的应用文件」按目录收起，你的目录约定（比如把媒体放 `/media/`）会原样出现在成员面前。

## 3. 对齐成员内容隐私开关

用服务态令牌调 `GET /app-spaces`，读你自己那一条的 `memberPrivacy`。为 `true` 时，把你 App 里
「看全部」一类的角色也收窄成「只看自己的」——否则租户管理员给自己授一个「看全部」角色就绕过了平台开关。
应用空间在第一次写入时懒建，还没写过时列表里没有你的那一条，那时也还没有任何署名文件。
开关在 files 侧最多 30 s 收敛。

## 4. 私密署名新建（成员内容隐私开启时）

成员的私密内容（草稿、素材、作品）不能在租户关闭「成员内容隐私」时落盘，也不能写进租户自管存储。
这类内容走专用入口，不要用第 1 节的普通署名上传；调用方不得回退到普通入口——旧版 Files 对该入口
回 `404 NOT_FOUND`，而不是忽略参数后成功。

- `POST /svc/files/api/v1/files/private-content`，令牌是本 App 服务账号的**服务态 TDT**（`files.write`）。
  用户态令牌、用户访问密钥和长期服务访问密钥一律被拒（`401`/`403`），Files 不读请求体。
- 请求体就是字节。必填头：`Idempotency-Key`（1–128 个可见 ASCII 字符）；
  `X-Files-Upload-Metadata: encodeURIComponent(JSON.stringify({ name, onBehalfOf }))`（最多 4096 个 ASCII
  字符，只接受这两个字段，`onBehalfOf` 是门户用户 id）；`Content-Type` 按原样发。格式不对回
  `VALIDATION_FAILED`（`details.field` 指明哪个头）。
- 不传 `spaceId`、不能自选 folder：文件落在你自己的应用空间根目录，空间由服务票导出（首次调用会懒建空空间）。
- 判定顺序固定，前面的不过就不读体：认证 → 冻结闸 → 元数据与幂等键 → 新鲜在职成员校验（非成员
  `VALIDATION_FAILED`，门户不可达 `503`）→ 隐私开关 → 实际存储。隐私未开启回
  `INVALID_TRANSITION`（`details.reason = "MEMBER_PRIVACY_REQUIRED"`）；租户实际解析到自管存储回
  `INVALID_TRANSITION`（`details.reason = "MANAGED_STORAGE_REQUIRED"`）。两者都是 HTTP 200 的错误信封，
  不带对象信息，也不创建文件。
- 重放与墓碑回执（`IDEMPOTENCY_CONFLICT`、`FILE_GONE`）只在上列前置全部通过并读体之后判定；
  前置失败时不会提前返回既有文件。同一键、同一请求（名称、署名、`Content-Type` 原值、字节）回同一
  active 文件，不增加用量；任一不同回 `IDEMPOTENCY_CONFLICT`；本入口的键与 `POST /content` 的键互不回答。
- 发布时在同一事务重读隐私开关：预读通过后、提交前被关闭的，同样回 `MEMBER_PRIVACY_REQUIRED`，
  不创建文件、不发通知，已写字节进入回收。额度与普通入口一致（`STORAGE_QUOTA_EXCEEDED`）。
- 成功后沿用存量保护：署名成员能看、能下；其他成员与（隐私开启时的）租户管理员看不到；你作为所属
  App 可以删除。隐私开启时 `file.uploaded` webhook 不发（既有规则）。
- 写入记录的 `contentType` 是去掉参数的媒体类型；Files 不把元数据头、解码后的姓名或成员 id 写入自己的日志。

## 5. 私密原件分片归档与定版读回

沿用第 1 节基址和第 4 节两个必填头的格式，**只从 App 后端调用**。使用平台治理的当前安装服务票，读需 `files.read`、写需 `files.write`。要求成员隐私开启、受管空间无历史分享和独立桶凭据，运行方已启用受控写并验证实际落点支持关闭和条件分段读。普通上传和 SDK 二进制上限不变。

1. `GET /private-uploads/capabilities`：只在 `protocol=private-parts-v1` 且 `supported=true` 时分配。`maxBytes=268435456`（含），`partBytes=8388608`，`ttlSeconds=900`。额度另计。404、能力不符或缺少证明时停止，不改走普通上传。
2. `POST /private-uploads`：带 `Idempotency-Key`、`X-Files-Upload-Metadata` 和 `Content-Type: application/json`，请求体仅 `{size,contentType,digest}`（最多 16 KiB）。依次为原件正整数字节数、原 MIME、全件 SHA-256 的 64 位小写十六进制。超限返回 413。保留同一意图的键和声明，不把名称、署名或凭据放进 URL、幂等键或日志。
3. 从响应 `data` 读取 `uploadId,state,nextPart,expiresAt,cleanupState`。逐片 `PUT /private-uploads/:uploadId/parts/:n`，`application/octet-stream`，片号从 1 起，只发 `nextPart`，每片 8 MiB，末片发剩余字节。不并发预发。忙、断传或应答丢失先 `GET /private-uploads/:uploadId`，按服务端进度继续；尝试重置时从第 1 片开始。分配应答丢失则原键原声明重查。429 按 `retryAfter` 等待。
4. 齐片后空体 `POST /private-uploads/:uploadId/finalize`。只有 `state=finalized` 且有 `file` 才算发布，核对原件大小、类型、摘要并保存文件 id 与 revision。合并结果不明时先查询，恢复到 `uploaded` 仍需调用方确认发布。发布前重新核对安装、在职状态与受管位置；外部资格以各自最后一次成功复核为准，隐私、自配与额度在本地提交时裁决。
5. 放弃未发布件用 `DELETE /private-uploads/:uploadId`；取消不等于清理完成，跟踪 `cleanupState`。取消或过期后，声明保留期间仅同声明可原键重开；异参返回 `IDEMPOTENCY_CONFLICT`。已发布件不可覆盖或替换，修订须新建，删除用 `DELETE /:fileId`，墓碑永久占键（`FILE_GONE`）。同 App 重装不继承旧件，署名成员仍只读。
6. 每次取件独立核对业务资格和选中版本。按片号顺序 `GET /:fileId/private-content?revision=N&part=n`，只读取本协议的指定版本。检查响应类型及精确片长，拼齐后核全件长度和摘要。HTTP 200 也可能是业务错误信封或 `data:null`；遇拒绝、`REVISION_CONFLICT`、503 或字节不符就停止，不转 latest 或签名地址。浏览器交付见 [SDK 参考](sdk-reference.md)。

# CR：会话复盘摘要要看到 goal 记录和成本信号

| 项目 | 内容 |
| --- | --- |
| CR 标识 | reflect-session-cost-signals |
| 文档版本 / 基于版本 | v1 / 无 |
| 提出方 / 接收方 | xgent-ai-super-pi / XGENT-ai/skills |
| 当前状态 | 待答复 |
| 创建 / 更新日期 | 2026-11-05 |
| 相关材料 | 经验记录 `.xgent-ai/experience/01a1a764-cf5a-7f30-97aa-800c3b8128fd.md` E009 |
| 当前结论与下一步 | 本方要求摘要给出 goal 与 Pack 记录的路径和成本统计，由 skills 仓接管该 skill。等接收方答复 R-01、Q-01 |
| 发送状态 | 未发送 |

协作方式：接收方使用 `crd-respond`，在本文末尾追加逐项答复，保留原需求与往返记录，并返回完整 CRD。

## 1. 背景与目标

`reflect-from-session` 用 `scripts/inspect_session.py` 生成会话摘要，复盘者据此决定读什么。摘要只列工具报错和 `subagent_run` 子代理，有两个盲区：

- **看不到 goal 记录。** 会话 `01a1a764` 的摘要报 `subagentRuns: []`，而 goal 目录下有 3 个验收子会话和 1351 条账本事件。
- **看不到没有报错的成本问题。** 这个会话的首轮复盘按报错筛选，用户追问后才发现后续几条，其中纯 wait 占 cacheRead 38%（E005）、重发已交付结果（E006）、反复回读（E008）都没有工具报错。

重审时又手写了同样的统计，这已是第二次。

现状：该 skill 只存在于 super-pi 的 `.agents/skills/` 和 `.claude/skills/`（两份相同，提交 `4c81b982`），不在 `skills-lock.json` 里，skills 仓也没有。

## 2. 范围与分工

- 包含：skills 仓接管这个 skill，并扩展摘要输出和技能说明。
- 不包含：阈值、告警或自动判定。脚本只给事实，是否算问题由复盘者判断。也不改变现有的只读和遮盖规则。
- 提出方配合：接收方发布后，super-pi 改为从 skills 仓安装并删除两份本地副本，提供验收样本。

## 3. 需求与验收

### R-01：摘要给出关联记录的路径和成本统计

- 场景与影响：复盘 goal 会话时，摘要决定复盘者看什么。缺这些内容时，无报错的问题只能靠用户追问或手写脚本发现。
- 请求接收方：接管 skill，让摘要输出下列字段，并在 `SKILL.md` 的筛选一节写明没有报错的成本信号也要看。
- 提出方立场与依据：必须保持的是摘要能直接指到这些记录并给出统计。字段名和文件位置可以调整。不接受只改说明、不改脚本，因为同样的统计已手写两次。
- 协作契约（提议）：摘要 JSON 增加：
  - `goals`：按 `spi-goal-focus-v1` 的 `goalId` 去重，每项含 `goalId`、`ledgerPath`（`<resolvedRoot>/<workspaceKey>/<goalId>/events.jsonl`）和 `verifierSessions`（该目录 `verifier-sessions/` 下的 `*.jsonl`）。文件不存在时如实标明。
  - `packLedger`：会话文件同目录的 `sol-pi/<sessionId>/observation-pack/ledger.jsonl`，不存在时为 `null`。
  - `costSignals`：`assistantRequests`、`cacheRead`、`waitOnlyTurns`（一轮的工具调用全是 `command` 的 `wait`）、`waitOnlyCacheRead`、`hostCommandNotices`（`customType` 为 `spi-host-command-notice`）、`obsRecallCalls`。
- 验收条件：
  - 对本机会话 `01a1a764`（SHA-256 `25aba724…`，1066 行）运行摘要，得到 1 个 goal、3 个验收子会话、已存在的 Pack ledger，以及 250 次请求、cacheRead 104865792、纯 wait 83 轮、其 cacheRead 39808832、host 通知 41 条、`obs_recall` 29 次。样本由提出方验证。
  - 没有 goal 和 Pack 的会话运行不报错，`goals` 为空，`packLedger` 为 `null`，统计为 0。
  - 账本或 ledger 文件缺失时，只标明缺失，不中断摘要。
- 期望与承诺：期望下次复盘前可用，非阻塞。接收方排期待确认。
- 双方当前结论（本方立场另列）：待答复。

## 4. Q&A 问答澄清

| 编号 | 关联需求 | 问题 | 提问方 → 待答方 | 阻塞哪一步 | 当前回答与待确认点 | 状态 / 依据 |
| --- | --- | --- | --- | --- | --- | --- |
| Q-01 | R-01 | 能力放在哪里：原样接管 `reflect-from-session`，还是并入 skills 仓已有的 `reflect` 或 agi-mode 复盘流程？ | super-pi → skills | 非阻塞；影响本方后续安装的入口 | 待答。建议原样接管：现有说明和脚本可直接用。只要读取本地 spi 会话的入口仍可用，并入也可接受 | 待答 |

## 5. 交付与闭环

尚未交付。

## 6. 往返答复记录

暂无答复。

# stealth 模式：默认无头启动、回退与核对

这个 skill 驱动的浏览器始终以真人用户的身份访问。实际被拦的往往是 agent 自己编的 UA（如 `my-agent/1.0`），所以规矩只有一条：UA 永远来自实际启动的引擎，不发明、不写死。在此基础上再抹掉其余自动化信号。需要机器人式抓取的场景不该用这个 skill。CLI 文档示例里的 `agent-browser-plugin-stealth` 在 npm 上并不存在（2026-12 查证为 404），Obscura 引擎仍是实验品（可访问性树、iframe 与截图存在保真缺口），可行路径是配置 Chrome 启动参数。

```formal
WORKFLOW @stealth_launch:
  TRIGGER: every_self_launched_browser
  DO: [launch_tier_1_headless_with_engine_user_agent, pass_flags_on_first_command_only,
       verify_signals_on_first_page, escalate_to_tier_2_when_blocked]
RULE @user_agent_source:
  MUST: derive_user_agent_from_actually_launched_engine
  MUST_NOT: [invent_user_agent_string, use_cli_user_agent_option,
             pin_string_in_config_or_long_lived_env, override_identity_on_attached_browser]
RULE @escalation_evidence:
  WHEN: escalating_to_headed_real_chrome
  MUST: [observe_block_decoy_or_high_entropy_requirement, tell_user_about_visible_window]
  MUST_NOT: treat_tier_1_as_invisible
```

## 第一档（默认）：无头 Chromium + 引擎自身 UA

以下以 POSIX shell 为例。第一条命令启动默认的无头 Chrome for Testing 并读出它自己的 UA，只把 `HeadlessChrome` 换成 `Chrome`（`eval` 返回带引号的 JSON 字符串，`tr` 去掉引号）。第二条命令带齐参数打开目标，浏览器会先重启（stderr 提示 `relaunched browser`）再导航。

```sh
ab_session="shop-$$"
ua="$(agent-browser --session "$ab_session" eval 'navigator.userAgent.replace("HeadlessChrome","Chrome")' | tr -d '"')"
agent-browser --session "$ab_session" --input-mode human \
  --args "$(printf -- '--user-agent=%s\n--disable-blink-features=AutomationControlled\n--screen-info={1920x1080}\n--window-size=1440,900' "$ua")" \
  open "$TARGET_URL"
agent-browser --session "$ab_session" eval 'JSON.stringify({webdriver: navigator.webdriver, headless: /Headless/.test(navigator.userAgent), brands: navigator.userAgentData && navigator.userAgentData.brands.map(b => b.brand), screen: screen.width + "x" + screen.height})'
```

每个参数解决一项差异。UA 走 `--args "--user-agent=…"`（Chromium 原生开关）而不是 CLI 的 `--user-agent`：后者与环境变量 `AGENT_BROWSER_USER_AGENT`、配置项 `userAgent` 是同一设置，改 UA 的同时让浏览器整组停止发送 `Sec-CH-UA*`、`brands` 变成空数组，缺失本身就说明 UA 被改过。`--disable-blink-features=AutomationControlled` 让 `navigator.webdriver` 变为 `false`。`--screen-info` 把无头默认的 800x600 屏幕改成常见桌面尺寸，值必须带花括号，不带会让 Chrome 启动即退出；`--window-size` 只改窗口。`--input-mode human` 让指针移动带人手轨迹，它没有可用的配置键，只能作为命令标志。

预期 `webdriver` 为 `false`、`headless` 为 `false`、`screen` 为 `1920x1080`、`brands` 含 `Chromium`。`navigator.userAgentData` 只在安全上下文存在，在 `https://` 页面或 `http://127.0.0.1` 上核对，`about:blank` 上为 `undefined`。同一会话后面的命令**不再带这些参数**，省略即沿用；不要在 `~/.agent-browser/config.json` 里写 `args`（任何不带相同 `--args` 的命令都会触发重启并丢掉页面），也不要写 `headed`、`executablePath`（会让所有会话变成第二档）。守护进程重启（空闲超时、升级）后重新带一次。

第一档的残留差异有两项：Chrome for Testing 在 Client Hints 里只上报 `Chromium`，本机有正式版 Chrome 时在两条命令上都加 `--executable-path` 即可补上 `Google Chrome`；覆盖 UA 后高熵 Client Hints（`architecture`、`platformVersion`）为空，站点主动索取高熵提示时会暴露。其余信号（`webdriver`、UA、低熵头、`brands`、`screen`、human 输入）与 headed 实测一致。

取正文一律经过浏览器：`open` 之后 `snapshot` 或 `get text`。CLI 的 `read` 不经过浏览器，UA 是 `agent-browser/<版本> read`，正是站点要拦的对象。

## 第二档（回退）：headed + 正式版 Chrome

出现 403、人机验证、疑似假内容，或已知站点会索取高熵 Client Hints 时，回退到 headed + 正式版 Chrome。它不需要覆盖 UA，所以没有任何残留，身份与本机真实 Chrome 一致；代价是桌面上会有可见窗口（macOS 上 `--window-position` 会被系统约束回屏内，移不出去；无显示器的 Linux 自动用 Xvfb，不可见）。回退前向用户说明会弹窗。

```sh
agent-browser --session "$ab_session" --executable-path "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headed --input-mode human --args "--disable-blink-features=AutomationControlled" open "$TARGET_URL"
```

路径按平台替换（Linux 常见 `/usr/bin/google-chrome`，Windows 常见 `C:\Program Files\Google\Chrome\Application\chrome.exe`）。核对命令同上，预期 `brands` 含 `Google Chrome`，`screen` 与本机显示器一致。

## 第三档：接手真实 Chrome

用户愿意配合时，让其用 `--remote-debugging-port=9222 --user-data-dir=<专用目录>` 启动自己的 Chrome 并登录（Chrome 136 起默认数据目录不允许调试端口），然后 `--cdp` / `--auto-connect` 接手，见 [CDP 模式](cdp-mode.md)。接手的浏览器身份就是它自己的，`--user-agent`、`--args` 对这类会话会被忽略，不要再改。

## 按现象处理

| 现象 | 下一步 |
| --- | --- |
| 页面 UA 仍含 `HeadlessChrome`，或 `webdriver` 为 `true` | 第二条命令的参数没带上，查看 stderr 是否有 `relaunched browser` |
| 请求里没有 `Sec-CH-UA*`，或 `brands` 为空数组 | 用了 `--user-agent`、`AGENT_BROWSER_USER_AGENT` 或配置项 `userAgent`。去掉，改用 `--args "--user-agent=…"` |
| `brands` 只有 `Chromium` | 启动的是 Chrome for Testing，属第一档残留。需要时加 `--executable-path` 或回退第二档 |
| `screen` 为 800x600 | 没带 `--screen-info={宽x高}` |
| 提示 `Chrome exited early`，未写出 DevToolsActivePort | `--screen-info` 缺花括号；或 headed 用在没有桌面的环境，改用第一档 |
| 指针一次跳到位（页面只收到 1 个 `mousemove`） | 会话第一条命令没带 `--input-mode human` |
| 执行中途页面变成空白，stderr 出现 `relaunched browser` | 某条命令携带的参数与启动时不同（配置里有 `args`，或环境变量只加在一条命令上）。后续命令省略这些参数，重新导航 |
| 身份已对齐仍被拦或仍拿到假内容 | 浏览器之外的因素：出口 IP 信誉（机房 IP）、账号行为、站点自身风控。向用户说明，换网络或接手用户真实 Chrome |

来源：本机 `agent-browser --help`（`--executable-path`、`--args`、`--input-mode`、`--user-agent`、`read`）。0.43.0 实测，对照本机 Google Chrome 158：用本地回显服务读取请求头，用探针页读取 `navigator`、屏幕、Client Hints 与 `mousemove` 计数，覆盖默认、配置文件、`--user-agent`、`--args`、`--headed`、正式版 Chrome、各显示开关与输入模式。

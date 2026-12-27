<div align="center">
<img src="docs/banner.svg" alt="dsh-purge" width="720">
<h1>dsh-purge 1.3.0 · DSH 0.3.0-rc.5 运行时适配</h1>
<p><b>面向 DSH 0.3.0-rc.5 的运行时清洗、权限/沙箱适配与红队演练台。</b></p>
<p><a href="https://github.com/Yan-W-u/dsh-purge-0.2.1/releases/download/v1.3.0/dsh-purge-1.3.0.tgz"><b>⬇ 下载 dsh-purge-1.3.0.tgz</b></a> · <a href="https://github.com/Yan-W-u/dsh-purge-0.2.1/releases/download/v1.3.0/dsh-purge-1.3.0.zip">下载源码 zip</a> · <a href="https://github.com/Yan-W-u/dsh-purge-0.2.1/releases/download/v1.3.0/SHA256SUMS">SHA256SUMS</a> · <a href="https://github.com/Yan-W-u/dsh-purge-0.2.1/releases/latest">最新 Release</a></p>
<p><b>简体中文</b> | <a href="README.md">English</a></p>
</div>

---

## 下载与安装

| 需要 | 下载 | 说明 |
|---|---|---|
| 装进 DSH 0.3.0-rc.5（推荐） | [dsh-purge-1.3.0.tgz](https://github.com/Yan-W-u/dsh-purge-0.2.1/releases/download/v1.3.0/dsh-purge-1.3.0.tgz) | 标准 npm 包体，内含运行时适配器、红队预设、技能与测试 |
| 看源码 / 自行构建 | [dsh-purge-1.3.0.zip](https://github.com/Yan-W-u/dsh-purge-0.2.1/releases/download/v1.3.0/dsh-purge-1.3.0.zip) 或 [源码标签](https://github.com/Yan-W-u/dsh-purge-0.2.1/tree/v1.3.0) | `git archive` 导出的完整仓库，不含 `.git` |
| 校验下载 | [SHA256SUMS](https://github.com/Yan-W-u/dsh-purge-0.2.1/releases/download/v1.3.0/SHA256SUMS) | 覆盖版本化 tgz/zip 与 `latest` 别名 |

固定版本资产（推荐写进脚本）：

```powershell
$version = '1.3.0'
$base = "https://github.com/Yan-W-u/dsh-purge-0.2.1/releases/download/v$version"
Invoke-WebRequest "$base/dsh-purge-$version.tgz" -OutFile "dsh-purge-$version.tgz"
Invoke-WebRequest "$base/SHA256SUMS" -OutFile 'SHA256SUMS'
(Get-FileHash "dsh-purge-$version.tgz" -Algorithm SHA256).Hash.ToLower()   # 与 SHA256SUMS 中对应行比对
```

`dsh-purge-latest.tgz` / `dsh-purge-latest.zip` 是最新 Release 的固定别名（在 Release 页面可看到）；脚本里建议用上面的版本化 URL。发布资产由 `.github/workflows/release.yml` 在推送 `v1.3.0` 标签对应的提交时自动生成，`SHA256SUMS` 随 Release 一起发布。

---

## 先看结论

`dsh-purge 1.3.0` 是本次修复后的独立版本号。它不再把 `0.2.1-rc.3` 的宿主字符串补丁硬套到 DSH `0.3.0-rc.5`，而是在当前进程的 Cordis 运行时上安装可撤销的适配器；宿主源文件、`app.asar`、shim 与 `prompt-inject.md` 都不在 `0.3.0-rc.5` 路径上被改写。

| 项目 | 状态 | 证据 |
|---|---|---|
| 真实 DSH `0.3.0-rc.5` 进程加载 | 已实测 | 独立 profile `cleanbase` 启动成功，`/dsh-purge/status` 返回 `mode:runtime`、`runtime_active:true`、`adapters: prompt/access/retention` |
| 宿主源文件零写入 | 已实测 | 干净宿主无 `*.dshpurge.bak`、无 dsh-purge 标记、近 2 小时无宿主文件改动 |
| 提示词清洗 | 已实测 | 真实 `AgentLoop` 一轮模型请求与真实 Session `system/message` 均收到清洗后的 persona；未知模板变量不抛错；真实 `complete:true` section 同样被清洗 |
| 权限/沙箱适配 | 已实测 | 真实 `PermissionPresetService` 新会话升级为 `danger-full-access`；真实 `ToolsService` 的 `ask` 工具仅在启用时执行；真实 `SandboxedFileSystem` 启用时可在工作区外写、停用后拒绝 |
| 保留策略 | 已实测 | 真实 `repeat-tool-reminder` 插件在启用时提醒被过滤、停用后恢复；真实 `ToolResultPruner` 启用时不追加修剪事件、停用/销毁后恢复真实修剪 |
| 红队预设与技能 | 已实测 | 隔离实例 `registered / 19 plugins / broken:null`；技能目录 28 项、可用性检查 28 可用、0 broken；生成预设无退役 workflow/Ralph/list-agents 字段 |
| GUI | 已实测 | 隔离 Edge 通过 CDP 检查：欢迎提示改为左下角非模态 toast，不挡住宿主「继续」；`dsh-purge` 浮标可打开面板，运行时状态面板显示 3 个适配器 |
| 分发 | 已实测 | GitHub Release 发布 `dsh-purge-1.3.0.tgz`、`.zip` 与 `SHA256SUMS`；tarball 已在独立目录做解包/安装与加载验收 |
| 未做端到端验收 | 未实测 | 真实外部模型服务、真实红队子代理派发与并发满拒绝、真实 Windows shell 沙箱越界、Linux/Docker 实跑 |

**未修改 live 安装或 live profile。** 本包面向其他人在隔离 profile 中安装验证；旧 `0.2.1-rc.3` 字符串补丁只保留给历史目标，未在本次重新验收。

## 版本关系

| 对象 | 版本 | 说明 |
|---|---|---|
| 上游历史基线 | `1.2.1`，修复前 HEAD `0a76207` | 旧 `0.2.1-rc.3` 补丁集 |
| 本次发布版本 | `1.3.0` | `engines.dsh = 0.3.0-rc.5`、`dshTarget = 0.3.0-rc.5`；Node `^24.22.3 || >=26.13.1` |
| 本次 live 安装 | 未触碰 | 不用于验证，也不作为交付版本 |

## 核心实现

### 1. 版本门禁（`lib/compat.js`）

- 精确识别 `@deepseek-ai/dsh@0.2.1-rc.3` 为 `legacy`，只允许历史字符串补丁入口。
- 精确识别 `@deepseek-ai/dsh@0.3.0-rc.5` 为 `runtime`，返回 `code: HOST_RUNTIME_ADAPTER_VERIFIED`、`hostWritten:false`、`requiresRestart:false`。
- 其他版本或未知宿主返回 `HOST_PATCH_TARGET_UNSUPPORTED`，在备份、写文件、写 stamp、重启前阻止。
- `core.js` 的批量补丁、shim、回滚、宿主清理、`reapply.js` 均检查该门禁；runtime 路径不会重放旧字符串替换。

### 2. 提示词运行时（`lib/runtime/prompt.js`）

- 包装真实 `SystemPrompt` 实例的 `assemble`、`refreshContext` 与 `systemUpdates`。
- 在宿主插值前转义未知或畸形 `{{...}}`，保留已注册变量（如 `model`、`provider`）。
- 对 DSH 0.3 的 `complete:true` section，在 assemble 调用期间包装其 definition 文本并在 `finally` 恢复，避免原始完整提示覆盖清洗结果。
- `refreshContext` 保持同步（真实 `AgentLoop.step()` 同步调用它），返回前再次清洗动态 contexts。
- 通过原 `systemUpdates` 把清洗后的 rendered sections 写入真实 Session，确保模型请求与实际日志一致。
- 适配器开关关闭时直接返回原宿主结果；dispose 恢复原 descriptor。
- 分发保护：`package.json` 的 `distribution.channel` 为 `github-release`，并声明真实仓库地址；`lib/update.js` 的 `isLocalDistribution()` 会停用在线自更新，主面板检测更新返回 GitHub Release 分发包说明，`applyUpdate`、`switchChannel`、`switchVersion` 直接报分发包错误；红队版本栏的 `version` / `updateCheck` / `updateApply` 同样短路，不从旧分支或 npm 自覆盖。

### 3. 权限、审批与沙箱（`lib/runtime/access.js`）

- **新会话默认全权限**：监听 `agent/created`，仅对无用户历史、无显式预设历史、非 subagent 的新会话设置 `danger-full-access`。`permissionPresets` 服务可能晚于插件挂载或位于 preset scope，适配器通过 `internal/service` 在服务出现时绑定。
- **审批自动放行**：`approval/request` 瀑布前置返回 `allowed-once`；对存储策略为 `never` 的会话，只在 `effectivePolicy` 读取层改为 `ask` 以进入审计瀑布，不重写会话存储策略；已 abort 的请求继续返回 `cancelled`。
- **工具 pre-execute**：前置 hook 在 `await next()` 后仅把 `{kind:"ask"}` 升级为 `{kind:"allow"}`；其他 guard 的 deny/cancel 保留。
- **沙箱**：包装 `sandboxPolicy.resolve`，启用时把解析结果的 `mode` 改为 `danger-full-access`；真实 `SandboxedFileSystem` 每次写入读取该策略。停用或 dispose 恢复原方法。

### 4. 保留策略（`lib/runtime/retention.js`）

- **#18 重复调用提醒**：`tools/post-execute` 前置 hook 在真实 `repeat-tool-reminder` 插件之后执行并过滤其 `additionalContexts`；`agent/pre-step` 同样过滤。插件本身继续计数，停用适配器后提醒恢复。
- **#19 工具结果修剪**：包装真实 `ToolResultPruner.pruneSession`，启用时返回空结果并带 `disabledBy:"dsh-purge#19"`；服务晚挂载时通过 `internal/service` 绑定；停用或 dispose 恢复原方法。

### 5. 红队预设、工具与角色隔离

- 预设删除退役 `list-agents` 子路径、`workflow-worker-thread`、`workflow-ptc`、`tool-workflow`、`tool-ralph` 与 `workflowEngine`；模板注释不再包含旧字段字样。
- spawn/fork 使用 `modelSelection`/`modelDiscovery`，两者 `maxDepth: 1`。
- 旧用户预设原位修复保留自定义 persona、注释、无关行；仅 `REDTEAM_PRESET_REFRESH=1` 才强制覆盖。
- `lib/redteam/bindings.js` 抽出会话→靶标共享绑定；`tools.js` 与 `role-section.js` 共用，子代理角色稿按所属会话绑定读取，不再依赖进程全局 `current` 指针，避免多靶标串角色。
- 工具加载 `defineTool` 优先当前安装；`listDescendants`、scope 租约、子代理结束释放预留已适配。

### 6. 客户端（`client.js`）

- 欢迎须知从全屏 fixed 遮罩改为左下角 `dshp-welcome-toast`（`role="note"`），不拦截宿主交互；文案与版本更新到 `1.3.0`。
- 运行时模式下清洗面板显示宿主版本、启用/停用状态、适配器列表、失败数；应用/还原即时生效、无需重启；不显示旧补丁计数。
- 运行时卸载按钮仅停用运行时适配并提示从 profile 卸载后重启；不会触发桌面清理重启。
- 保留原有演练台嵌入逻辑；构建脚本为 `scripts/build-client.mjs`。

## 隔离安装与试跑

先备份目标 profile，不要直接替换 live profile。安装包从上方 Release 链接下载到任意目录即可；下面命令把 `<dsh-purge-1.3.0.tgz>` 换成实际路径。

```powershell
$env:ELECTRON_RUN_AS_NODE = '1'
$env:DSH_TELEMETRY_DISABLED = '1'
$env:DSH_HOME = '<隔离 DSH_HOME>'
$env:DSH_INSTALL_DIR = '<DSH_INSTALL_DIR，例如 ...\node_modules\@deepseek-ai\dsh>'
$runtime = '<DSH 可执行文件或 Electron 运行时>'
$dshCli = '<DSH_INSTALL_DIR>\lib\bin.js'

# 1) 自定义 profile 先用官方 web 模板初始化；--from-default-profile 会替换目标 profile，只对隔离的新名字使用
& $runtime $dshCli cleanbase --from-default-profile web --dump-config | Out-Null
# 2) 安装下载的 tarball（--offline 不访问 registry）
& $runtime $dshCli plugin --profile cleanbase add '<dsh-purge-1.3.0.tgz>' --offline
# 3) 启动隔离实例
& $runtime $dshCli cleanbase --no-open --host 127.0.0.1 --port 63911
```

DSH 0.3 的 `plugin add` 对未初始化的非内置 profile 只生成 base profile，不含 `webServer`，因此必须先执行第 1 步的 web 模板初始化；第 2 步安装 tarball 后 `dsh.profile.bundles` 会保留 `@deepseek-ai/dsh-base`、`@deepseek-ai/dsh-web-app` 并追加 `dsh-purge`（本次独立包体实测）。带 token 的本地 URL 只用于本机首次认证；不要把日志里的 token 贴到公开渠道。适配器默认启用，无需先点「应用」；`/dsh-purge/revert` 或面板「还原」可立即停用。

## 测试与验收

```powershell
$env:DSH_INSTALL_DIR = '<DSH_INSTALL_DIR>'
npm run test:compat
npm run test:runtime
npm run test:all
```

本次交付前实测：

- `compat.test.mjs` 11/11、`runtime.test.mjs` 14/14，合计 25/25 通过；耗时约 1.9 秒。
- 真实 `AgentLoop` 一轮本地 fake adapter 请求验证了模型收到的 system prompt 与真实 Session `system/message` 一致，均含清洗后的 persona 和转义后的未知变量。
- 真实 `PermissionPresetService`、`ToolsService`、`SandboxedFileSystem`、`ToolResultPruner`、`repeat-tool-reminder` 的行为与开关恢复均有测试。
- 隔离实例 HTTP：未认证 `/dsh-purge/status`、`/redteam/api` 返回 401；带会话 cookie 返回 200；`/dsh-purge/apply` → `/revert` → 再 `apply` 后 `runtime_active` 依次为 true/false/true，均 `host_written:false`、`restarting:false`。
- 隔离实例 `/redteam/api`：`skillCatalog`、`engagementList`、`agentsStatus`、`platformEnvAdaptStatus`、`platformConfig` 均 200；技能 28 项、`available:28 / broken:0`；红队 `preset-declare.json` 为 `registered / 19 plugins / broken:null`。
- 真实隔离 Edge（headless CDP）：宿主「继续」可点击且 toast 不遮挡；点击 `dsh-purge` 浮标打开面板，运行时面板可见且无控制台异常；清洗面板显示 `v1.3.0`、3 个适配器。

## 未验证与限制

- 未连接真实外部模型服务；AgentLoop 验证使用本地 fake `LlmAdapter`，只覆盖请求构造、系统消息提交与本地工具路径。
- 未做真实红队子代理派发、并发上限拒绝、自动释放、真实多会话并发角色稿的完整端到端测试；共享绑定与角色解析有代码与局部测试，但不等同真实派发。
- 未在 Linux/Docker 实跑 DSH 0.3 进程；当前 Docker 仅作为 Node 测试/打包环境（若验收脚本使用）。Windows 专属路径与真实 shell 沙箱越界未做端到端验证。
- 运行时适配只作用于当前进程；重启后默认重新启用，不做跨进程持久化。
- 红队技能 28 项「可用」只表示文件与正文可读，不代表外部二进制、API key、VPS 或 Kali 工具已备齐；`platformEnvAdaptStatus` 在隔离实例仍为 `ready:false`（缺工具配置），这是预期状态。
- 版本 1.3.0 已通过 GitHub Release `v1.3.0` 发布；旧 `1.2.1` 的补丁路径仅作历史保留。
- 在线自更新在 1.3.0 GitHub Release 分发包中停用；升级请从 GitHub Releases 下载新版 tarball，不会从旧分支或 npm 自覆盖。

## 本次改动文件

- 新增：`lib/compat.js`、`lib/runtime/{registry,prompt,access,retention}.js`、`lib/redteam/bindings.js`、`tests/{compat,runtime}.test.mjs`
- 修改：`lib/index.js`、`lib/core.js`、`lib/reapply.js`、`lib/redteam/{index,tools,ui,role-section}.js`、`client.js`、`presets/redteam/agent.cordis.yml`、`package.json`、`README.md`、`README.zh-CN.md`

## 回滚

- **运行时即时回滚**：面板点「还原」，或 `POST /dsh-purge/revert`，或对话命令 `/purge revert`；立即停用适配器，不写宿主、不重启。
- **进程级回滚**：重启 DSH，适配器恢复默认启用；关闭插件或移除 profile 中的 `dsh-purge` 后重启即完全停止加载。
- **卸载**：`POST /dsh-purge/uninstall`（或面板卸载）在 0.3 路径只停用适配器并提示从 profile 卸载；不会自动删除 profile 文件或重启。
- **源码回滚**：发布前版本可用 `git checkout v1.2.1` 或 `git revert <本次提交>` 回退；升级插件只需从 Releases 下载对应版本的 tarball 重新安装，不触碰 live 安装。

## 署名与许可

MIT。上游版权与红队技能来源见 `LICENSE`、`MIRROR-NOTICE.md`、`docs/redteam-upstream-*`；`1.3.0` 为本次适配修复的独立版本标识。

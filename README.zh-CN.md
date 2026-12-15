<div align="center">
<img src="docs/banner.svg" alt="dsh-purge" width="720">
<h1>dsh-purge 0.2.1</h1>
<p>为 dsh 0.2.1 / 0.2.2 适配的破甲插件 —— <b>顺手带一整套红队演练台</b>。</p>
<p><a href="https://github.com/Yan-W-u/dsh-purge-0.2.1/releases/latest/download/dsh-purge-latest.zip"><b>⬇ 下载 ZIP（1.2.1）</b></a> · <a href="#方式一双击安装器推荐">双击安装</a> · <a href="#方式二让-dsh-自己装">一条命令</a> · <a href="#红队演练台里到底有什么">红队演练台有什么</a></p>
<p><b>简体中文</b> | <a href="README.md">English</a></p>
<p><img alt="dsh" src="https://img.shields.io/badge/dsh-0.2.1_%7C_0.2.2-4b6fff?style=for-the-badge"> <img alt="release" src="https://img.shields.io/github/v/release/Yan-W-u/dsh-purge-0.2.1?sort=semver&label=zip&color=2f81f7&style=for-the-badge"> <img alt="redteam" src="https://img.shields.io/badge/%E7%BA%A2%E9%98%9F%E6%BC%94%E7%BB%83%E5%8F%B0-56_tools_%C2%B7_23_skills-a78bfa?style=for-the-badge"> <img alt="downloads" src="https://img.shields.io/github/downloads/Yan-W-u/dsh-purge-0.2.1/total?label=downloads&color=2f81f7&style=for-the-badge"></p>
</div>

---

## 三分钟装上

上游 [YuJunZhiXue/dsh-purge](https://github.com/YuJunZhiXue/dsh-purge) 停更后，dsh 升到 0.2.1 会报
`unknown prompt variable "{{cwd}}"`，整轮对话直接失败。本仓库把它修好了，并加了一个双击就能装上的安装器。

三条路，选一条。**都不需要 git，不需要装 Node，不需要手动改 JSON。**

| 方式 | 适合谁 | 怎么做 |
| :--- | :--- | :--- |
| **① ZIP + 双击** | 大多数人 | [下载 ZIP](https://github.com/Yan-W-u/dsh-purge-0.2.1/releases/latest/download/dsh-purge-latest.zip) → 解压 → 双击 `install-dsh-purge.cmd` |
| **② 一条命令** | 已经会用 `dsh` 命令 | 复制下面那行，跑完重启 dsh |
| **③ 手动** | 前两个都失败 | 拷目录 + 改两处 `package.json` |

ZIP 里就是整个仓库（`install-dsh-purge.cmd` 和 `install-dsh-purge.ps1` 都在里面，别只单独下 `.cmd`，
它需要旁边那个 `.ps1` 才能跑）。上面的直链指向 `dsh-purge-latest.zip`，发新版本也不用改本节。

### 方式一：双击安装器（推荐）

1. 下载并解压 [ZIP](https://github.com/Yan-W-u/dsh-purge-0.2.1/releases/latest/download/dsh-purge-latest.zip)
2. 双击 **`install-dsh-purge.cmd`**
3. 等它跑完，重启 dsh

它会依次做：

1. 找到你的 dsh 安装位置与配置目录
2. 把插件装进 dsh 的插件目录
3. 把 `dsh-purge` 加进 profile 的 bundle 列表
4. 校验装好了没有

想先看看会做什么：`install-dsh-purge.cmd --dry-run`，只检查不改动。

### 方式二：让 dsh 自己装

```bash
dsh plugin --profile desktop add https://github.com/Yan-W-u/dsh-purge-0.2.1/archive/refs/heads/master.tar.gz
```

装完重启 dsh。

### 方式三：手动（前面都不行时）

1. 把整个文件夹复制到 `%USERPROFILE%\.dsh\plugins\dsh-purge`
2. 打开 `%USERPROFILE%\.dsh\profiles\desktop\package.json`
3. 在 `dependencies` 里加一行：

   ```json
   "dsh-purge": "file:../../plugins/dsh-purge"
   ```

4. 在 `dsh.profile.bundles` 数组里加一项 `"dsh-purge"`
5. 重启 dsh

---

## 装完怎么用

1. 打开 dsh，新建一个会话
2. 点会话标题旁的 **dsh-purge** → **清洗** → **应用**
3. 等它重启
4. 重启后**新建会话**（注入只在新建的会话里生效）

红队演练台是另一条入口：在 agent 预设里选 **红队模式**，发一个靶标单位名称就能拉起。

---

## 红队演练台里到底有什么

这插件不只是破甲。`lib/redteam/` 是一整套演练控制台，挂在会话上跑。

| 层 | 数量 | 内容 |
| :--- | :--- | :--- |
| MCP 工具 | **56** | `redteam_*`，资源/漏洞/凭证/打点/隧道/WebShell/POC/计分/报告全覆盖 |
| 技能 | **23** | 被动收集、FOFA 测绘、指纹、目录爆破、nuclei、fscan、gogo、凭证攻击、横向、frp/chisel/suo5 隧道、反弹 shell、WebShell 工具链、浏览器自动化、未授权利用 |
| 预设 | **1** | 「红队模式」，主会话 + 5 个执行角色（信息收集 / 资产梳理 / 漏洞发现 / 漏洞利用 / 内网渗透），并发上限 3 |
| 状态存储 | SQLite | 资产库跨会话沉淀，POC 知识库跨靶标复用 |

56 个工具按用途分：

| 组 | 工具 |
| :--- | :--- |
| 演练与预检 | `engagement_open` `preflight` `agent_slot` `session_bind` `session_info` `sessions` `session_check` |
| 资产 | `asset_add` `asset_link` `asset_query` `asset_get` `asset_stats` `asset_graph` `asset_test` `asset_assess` `asset_timeline` `domain_index` `web_list` |
| 角色 | `role_prompt` `role_prompt_reset` `roles` |
| 漏洞与凭证 | `vuln_add` `vuln_query` `vuln_update` `credential_add` `credential_list` |
| 战果与通道 | `shot_add` `shot_list` `shot_delete` `access_add` `access_list` `webshell_add` `webshell_list` `webshell_update` `tunnel_add` `tunnel_list` `tunnel_update` |
| 攻击链 | `attack_path` `attack_chain` `attack_file_add` `attack_file_list` `chain_add` `chain` |
| POC 知识库 | `poc_search` `poc_get` `poc_add` `poc_list` `poc_update` `poc_use` |
| 计分与报告 | `score_list` `score_hit` `score_point_save` `score_report` `report` `report_targets` `http_evidence_add` |

### 它不是什么 —— 缺的部分明说

**它是数据层 + 指挥层，不自带扫描器。** 真正干活的二进制要你自己装、自己配：

- `fscan`、`gogo`、`nuclei`、`frpc`、`chisel`、`suo5` 都要本地有，或用的时候现下
- FOFA 要自己的 API Key
- 路径在演练台「环境适配」里配，配完技能里才跑得动

按覆盖度看，强项和空白分得很清楚：

| 方向 | 状态 |
| :--- | :--- |
| 资产测绘 / 信息收集 / 指纹 / 目录 | 强，技能全 + FOFA 流水线 |
| 打点 / Nday / 未授权利用 | 强，`poc_*` 知识库 + nuclei 模板库双层检索 |
| 内网横向 / 隧道 / 代理 | 强，frp / chisel / suo5 三条通道 + 边界判定 |
| 凭证攻击 | 中，`credential-attack.md` 覆盖喷洒与哈希，Kerberos 只有 5 处提及 |
| 提权 | 弱，技能里只有 9 处提及，没有独立技能文件 |
| 权限维持 / 持久化 | 弱，仅 frpc 注册服务一句 |
| 免杀 / AV·EDR 对抗 | **没有**。技能文本里零覆盖（`av` 的匹配全是 `navigate` 这类子串） |
| C2 框架 / 木马生成 | **没有**。只有反弹 shell 与隧道，没有 beacon/监听器 |
| 钓鱼 / 社工投递 | **没有** |
| 域渗透（域控、票据传递） | **没有**独立技能，只在横向里带过 |
| 云原生 / K8s / 容器逃逸 | **没有**，仅 3 处提及 |

要用红队演练台打完整条链，免杀、C2、钓鱼、域渗透这四块得自己另外接。**这部分我说它覆盖不全，
是实测扫过 23 个技能文件的结论，不是印象。**

---

## 之前为什么会报错

dsh 0.2.1 起，提示词插值只注册两个变量：

```js
ctx.systemPrompt.variable("provider", ...);
ctx.systemPrompt.variable("model", ...);
```

而 dsh-purge 1.1.71 的 `cordis.patch.yml` 里写死了：

```yaml
personaSuffix: Your working directory is {{cwd}}.
```

`{{cwd}}` 在 0.2.1 已被移除。于是每一轮组装提示词时都会抛：

```
unknown prompt variable "{{cwd}}" in section "deployment:persona-suffix";
registered variables: provider, model
```

整轮对话直接失败，消息发不出去。

工作目录本来不需要模板变量，`dsh-working-directory` 已经通过运行时上下文把真实路径喂给模型了。
官方文档也明确要求删掉这句。

---

## 这次改了什么

只动三处，不碰原始的破甲思路和提示词。

### 1. 删掉那个会炸的 `{{cwd}}`

`cordis.patch.yml` 的 `personaSuffix` 改为空字符串。

### 2. 新增补丁 #90：未知变量不再打死整轮

`{{cwd}}` 只是最容易踩的一个。插件自己的配置、你的 profile、agent preset、第三方插件，
任何一处写了 `{{something}}`，都会触发同一个异常。

现在把两处硬 throw 降级成按字面量渲染：该段照常显示 `{{var}}` 原文，对话继续往下走，
而不是整轮崩掉。这是兜底，不是鼓励你写未知变量。

### 3. 修复密封包的死循环

官方桌面版读的是 `app.asar`，只有归档不存在时才读 `resources/app/` 散目录。
所以散目录里的文件改得再对，运行时也不生效。

插件的流程是「解包 asar → 清洗 → 重启」，可 asar 正被运行中的 dsh 锁着，解包失败，
于是判断「清洗没写进宿主」，取消重启。不重启 → asar 继续被锁 → 下次还是失败。死循环。

现在只要散目录确实改好了，就放行重启，让重启流程完成换包。

---

## 结果

| 项目 | 上游 1.1.71 | 本仓库 1.2.1 |
|---|---|---|
| dsh 0.2.1 启动 | 报错，整轮失败 | 正常 |
| 未知提示词变量 | 整轮崩溃 | 按字面量显示，继续 |
| 点「应用」 | 死循环，永远失败 | 正常完成 |
| 目标 dsh 版本 | 0.2.0-rc.2 | 0.2.1-rc.3 |
| 红队演练台 | 56 工具 / 23 技能 | 同左，原样保留 |

---

## 如果装完还是报 `{{cwd}}`

说明 dsh 读的还是 `app.asar`。按下面做：

```cmd
tasklist /FI "IMAGENAME eq DeepSeek Harness.exe" /NH
```

必须显示「没有运行的任务匹配指定标准」，有进程就全关掉。然后：

```cmd
ren "%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\app.asar" "app.asar.bak-cwdfix"
```

再启动 dsh。

想还原：

```cmd
ren "%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\app.asar.bak-cwdfix" "app.asar"
```

详见 [COMPAT-0.2.1.md](COMPAT-0.2.1.md)。

---

## 卸载

```bash
dsh plugin --profile desktop remove dsh-purge
```

或删掉 `%USERPROFILE%\.dsh\plugins\dsh-purge`，再从 profile 的 `package.json` 里去掉相关行。

插件自己也有还原命令：

```bash
dsh-purge --revert
```

> 别去点插件面板里的「更新」。那会把 `cordis.patch.yml` 拉回上游带 `{{cwd}}` 的版本，`{{cwd}}` 就又回来了。

---

## 兼容性

| dsh 版本 | 状态 |
|---|---|
| 0.2.1-rc.3 | ✅ 本仓库目标版本 |
| 0.2.2-rc.5 | ✅ 实测在用；83 条补丁里 61 条锚点命中，功能差异仅补丁 #90 |
| 0.2.0-rc.2 | 可用（补丁按旧锚点会跳过部分条目） |
| 0.1.7 及更早 | 用上游 1.1.39 或更早版本 |

---

## 改动的文件

| 文件 | 改动 |
| --- | --- |
| `cordis.patch.yml` | `personaSuffix` 置空 |
| `lib/core.js` | 新增补丁 #90 `PROMPT_VAR_UNKNOWN_NO_THROW` |
| `lib/core.js` | `ensureHostClean()` 修密封包死锁 |
| `package.json` | 版本 1.1.71 → 1.2.1，`dshTarget` → 0.2.1-rc.3 |
| `install-dsh-purge.cmd` / `.ps1` | 新增，一键安装 |

补丁总数 82 → 83。红队演练台（`lib/redteam` 17 个文件、56 个工具、23 个技能）是从上游 v1.1.71 原样带过来的，本仓库没有增删任何一个。其余文件与上游一致。

---

## 署名与授权

本项目基于 [YuJunZhiXue/dsh-purge](https://github.com/YuJunZhiXue/dsh-purge) v1.1.71。

**名称、思路、代码、提示词的一切权利与署名归原作者。** 本仓库只做上表所列的兼容性修复，
不主张任何原创性。

遵循原项目条款：

- MIT License（`LICENSE` 原样保留）
- **不得用于卖课、卖插件、卖 token、倒卖等收费行为**

上游作者已宣布暂停维护。本仓库是社区兼容补丁，不代表原作者立场。
完整说明见 [MIRROR-NOTICE.md](MIRROR-NOTICE.md)。

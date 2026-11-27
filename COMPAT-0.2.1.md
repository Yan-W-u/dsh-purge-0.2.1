# dsh 0.2.1-rc.3 兼容修复说明

本仓库基于上游 **dsh-purge v1.1.71**，只做 dsh **0.2.1-rc.3** 的兼容性修复，不改动原作者的破甲思路与提示词。
署名与授权条款见 [MIRROR-NOTICE.md](MIRROR-NOTICE.md)。

---

## 你遇到的是哪个报错

```
unknown prompt variable "{{cwd}}" in section "deployment:persona-suffix";
registered variables: provider, model
```

表现：消息发不出去，整轮对话直接失败，破甲后“运行失败”。

---

## 三处根因

### 1. 插件自己写的 `{{cwd}}` 已经不存在了

`cordis.patch.yml` 原来是：

```yaml
personaSuffix: Your working directory is {{cwd}}.
```

dsh 0.2.1 起，提示词插值只注册两个变量（见 `dsh-agent-loop/lib/index.js`）：

```js
ctx.systemPrompt.variable("provider", (context) => context.agent?.options.provider);
ctx.systemPrompt.variable("model", (context) => context.agent?.options.model);
```

`{{cwd}}` 已被移除。`dsh-system-prompt/lib/index.js` 遇到未注册变量直接 throw：

```js
if (!Object.hasOwn(variables, name)) {
  throw new Error(`unknown prompt variable "{{${name}}}" in ${kind} "${input.name}"; ...`);
}
```

工作目录本来就不需要模板变量——`dsh-working-directory` 通过运行时上下文
（`working-directory:current`）把真实路径喂给模型。

官方文档原话（在 `app.asar` 里能找到）：

> Custom persona templates must not depend on a built-in `{{cwd}}` variable: the loop does not
> register it, so unresolved references fail prompt assembly before any model request.
> **Remove the `Your working directory is {{cwd}}.` clause from home, profile, or invocation
> `personaSuffix` settings and preset `suffix` fields.**

**本仓库改动**：`personaSuffix` 改为 `""`。

### 2. 任何模板残留未知变量都会打死整轮

`{{cwd}}` 只是最容易踩中的一个。插件自己的 YAML、用户 profile、agent preset 的 `suffix`、
第三方插件，任何一处写了 `{{something}}` 都会触发同一个异常。逐个去改不现实，也不该由清洗插件
替用户决定删什么。

**本仓库改动**：新增补丁 **#90 `PROMPT_VAR_UNKNOWN_NO_THROW`**，把「未注册变量」和
「注册了但值为 undefined」两处硬 throw 降级为按字面量渲染——该段照常输出 `{{var}}` 原文，
本轮继续，而不是整个 turn 崩掉。

### 3. 官方桌面读的是 `app.asar`，导致 Apply 永远失败

Electron 优先加载 `resources/app.asar`；只有归档不存在时才回退到 `resources/app/`。
归档在的时候，松散目录的文件改得再对，运行时也不读。

插件的流程是「先解包 asar → 再清洗 → 再重启」，但 asar 正被运行中的 dsh 自己锁着，
`renameAsarAside` 拿到 `EBUSY`/`EPERM`，解包失败，于是 `ensureHostClean()` 返回：

```
清洗没有写进全部宿主，已取消重启
```

不重启 → asar 继续被锁 → 下次点 Apply 还是同样的失败。**死循环。**

**本仓库改动**：`app.asar` 仍在、但松散宿主确实写了 marker 时，不再拦下，
改为放行并标记 `sealedPendingSwap`，让重启流程去换包。

---

## 安装

### 方式一：从 GitHub 装

```bash
dsh plugin add https://github.com/Yan-W-u/dsh-purge-0.2.1/archive/refs/heads/master.tar.gz
```

### 方式二：手动放目录

```bash
git clone https://github.com/Yan-W-u/dsh-purge-0.2.1.git "$DSH_HOME/plugins/dsh-purge"
```

### 方式三：覆盖已有安装

把本仓库的 `lib/`、`bin/`、`cordis.patch.yml`、`package.json`、`client.js`
覆盖到你现有的 `$DSH_HOME/plugins/dsh-purge/` 对应位置，然后**完全退出 dsh** 再启动。

---

## 已经装过旧版、报错还在的，按这个顺序处理

### 步骤 1：确认散目录里的模块已打补丁

```cmd
findstr /C:"renders literally" "%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\app\dsh\node_modules\@deepseek-ai\dsh-system-prompt\lib\index.js" >nul 2>&1 && echo PATCHED || echo NOT_PATCHED
```

- `NOT_PATCHED` → 新版插件装好后点一次 **Apply**，或先看步骤 3 手动处理
- `PATCHED` → 继续下一步

### 步骤 2：确认散目录完整

```cmd
dir /s /b "%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\app" 2>nul | find /c /v ""
```

数字应 ≥ 18000（官方归档内约 18188 个文件）。明显偏小说明没解包完整，别往下做。

### 步骤 3：如果 Apply 仍然失败，手动挪开归档

先完全退出 dsh：

```cmd
tasklist /FI "IMAGENAME eq DeepSeek Harness.exe" /NH
```

必须只显示「没有运行的任务匹配指定标准」。然后：

```cmd
ren "%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\app.asar" "app.asar.bak-cwdfix"
```

确认归档已不在：

```cmd
dir /b "%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\app.asar"
```

预期输出 `The system cannot find the file specified.`

### 步骤 4：启动 dsh，开新会话

---

## 回滚

```cmd
ren "%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\app.asar.bak-cwdfix" "app.asar"
```

插件侧：

```bash
dsh-purge --revert
```

或在 profile 的 `cordis.patch.yml` 里删掉 `personaSuffix` 覆盖那一行。

---

## 注意事项

1. **别点插件的「更新」**。`lib/update.js` 的 `COPY_NAMES` 含 `cordis.patch.yml`，
   会把它覆盖回上游带 `{{cwd}}` 的版本。profile 层覆盖不受影响。
2. **dsh 官方升级后要复查**。升级可能把 `app.asar` 放回来，届时重跑步骤 3。
3. **上游已停止维护**，原作者不保证跟进新版 dsh。本仓库是社区补丁，不代表原作者立场。
4. 本项目遵循上游非盈利条款：**不得用于卖课、卖插件、卖 token、倒卖等收费行为。**

---

## 改了什么（完整清单）

| 文件 | 改动 |
| --- | --- |
| `cordis.patch.yml` | `personaSuffix` → `""` |
| `lib/core.js` | 新增补丁 #90 `PROMPT_VAR_UNKNOWN_NO_THROW` |
| `lib/core.js` | `ensureHostClean()` 修密封包死锁，新增 `sealedPendingSwap` 返回 |
| `lib/core.js` | `PATCH_DISPLAY_GROUPS` 新增 `prompt_var: [66, 90]` |
| `package.json` | `version` 1.1.71 → 1.2.0，`dshTarget` 0.2.0-rc.2 → 0.2.1-rc.3 |
| `README*.md` | 版本徽章、仓库链接 |
| `MIRROR-NOTICE.md` | 改为二开说明，列出上述改动 |
| `release-notes.md` | 新增 1.2.0 中英文条目 |

补丁总数 82 → 83。其余文件与上游 v1.1.71 一致。

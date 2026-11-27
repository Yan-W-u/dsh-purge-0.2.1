# dsh-purge 0.2.1

> **为 dsh 0.2.1 适配的 dsh-purge（破甲插件）。**
> 上游 [YuJunZhiXue/dsh-purge](https://github.com/YuJunZhiXue/dsh-purge) 停更后，dsh 升到 0.2.1 会报
> `unknown prompt variable "{{cwd}}"` 整轮失败。本仓库把它修好了，并加了一个双击就能装上的安装器。

---

## 你要的只有一件事

双击 `install-dsh-purge.cmd`，等它跑完，重启 dsh。

就这两步。脚本会自己找 dsh、自己装插件、自己改配置，不需要你懂命令行，也不需要你手动改任何文件。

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

| 项目 | 上游 1.1.71 | 本仓库 1.2.0 |
|---|---|---|
| dsh 0.2.1 启动 | 报错，整轮失败 | 正常 |
| 未知提示词变量 | 整轮崩溃 | 按字面量显示，继续 |
| 点「应用」 | 死循环，永远失败 | 正常完成 |
| 目标 dsh 版本 | 0.2.0-rc.2 | 0.2.1-rc.3 |

---

## 安装

### 方式一：双击安装器（推荐）

下载本仓库，双击 **`install-dsh-purge.cmd`**。

它会依次做：

1. 找到你的 dsh 安装位置与配置目录
2. 把插件装进 dsh 的插件目录
3. 把 `dsh-purge` 加进 profile 的 bundle 列表
4. 校验装好了没有

跑完重启 dsh 即可。想先看看会做什么，右键编辑这个文件，或先用 `--dry-run` 参数跑。

### 方式二：让 dsh 自己装（一条命令）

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

---

## 兼容性

| dsh 版本 | 状态 |
|---|---|
| 0.2.1-rc.3 | ✅ 本仓库目标版本 |
| 0.2.0-rc.2 | 可用（补丁按旧锚点会跳过部分条目） |
| 0.1.7 及更早 | 用上游 1.1.39 或更早版本 |

---

## 改动的文件

| 文件 | 改动 |
| --- | --- |
| `cordis.patch.yml` | `personaSuffix` 置空 |
| `lib/core.js` | 新增补丁 #90 `PROMPT_VAR_UNKNOWN_NO_THROW` |
| `lib/core.js` | `ensureHostClean()` 修密封包死锁 |
| `package.json` | 版本 1.1.71 → 1.2.0，`dshTarget` → 0.2.1-rc.3 |
| `install-dsh-purge.cmd` | 新增，一键安装 |

补丁总数 82 → 83。其余文件与上游 v1.1.71 一致。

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

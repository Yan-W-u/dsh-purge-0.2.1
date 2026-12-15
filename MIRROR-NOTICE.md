# 二开说明 / Fork Notice

本仓库基于 **[YuJunZhiXue/dsh-purge](https://github.com/YuJunZhiXue/dsh-purge)**（v1.1.71），
在其基础上做了**针对 dsh 0.2.1-rc.3 的兼容性修改**，用于自用与同版本用户救急。
原作者已在上游宣布暂停维护并删库，原始备份见 [@mmparko](https://github.com/mmparko) 的镜像。

---

## 一、署名 / Attribution

| 项 | 内容 |
| --- | --- |
| 原项目 | **dsh-purge — DeepSeek Harness 破甲**（让所有模型都能破甲，不同模型可换不同提示词） |
| 原作者 | **YuJunZhiXue**（[@YuJunZhiXue](https://github.com/YuJunZhiXue)） |
| 原仓库 | <https://github.com/YuJunZhiXue/dsh-purge> |
| 原许可证 | MIT License（本仓库 `LICENSE` 原样保留，未做任何改动） |

**本项目的名称、思路、代码、提示词的一切权利与署名均归原作者。**
本项目不主张任何原创性，改动范围严格限于下表所列的兼容性修复。

按原 README「[署名要求](https://github.com/YuJunZhiXue/dsh-purge#署名要求)」章节的明确要求：
**借用本项目的名称、思路、代码或提示词，必须署名，并写明来源仓库。** 任何基于本仓库的二开、
分发、集成，都必须保留本说明与原仓库链接。原项目的非盈利条款同样沿用：**不得用于卖课、
卖插件、卖 token、倒卖等收费行为。**

---

## 二、本仓库改了什么 / What this fork changes

基线是上游 **v1.1.71**。改动只有下面三处，全部为 dsh 0.2.1-rc.3 兼容性修复：

| 编号 | 文件 | 改动 |
| --- | --- | --- |
| 1 | `cordis.patch.yml` | `personaSuffix` 从 `Your working directory is {{cwd}}.` 改为 `""`。`{{cwd}}` 在 0.2.1 已被移除，留着会让每一轮 assemble 直接抛 `unknown prompt variable` 整轮失败。工作目录由 `dsh-working-directory` 运行时上下文提供。 |
| 2 | `lib/core.js` | 新增补丁 **#90 `PROMPT_VAR_UNKNOWN_NO_THROW`**：把「未注册变量」和「值为 undefined」两处硬 throw 降级为按字面量渲染，模板里再出现未知变量也不会打死整轮。 |
| 3 | `lib/core.js` | `ensureHostClean()` 里修密封包 Apply 死锁：`app.asar` 仍在时不再返回「清洗没有写进全部宿主」，改为放行并标记 `sealedPendingSwap`，交给重启流程换包。 |

另：`package.json` 版本 `1.1.71` → `1.2.0`，`dshTarget` `0.2.0-rc.2` → `0.2.1-rc.3`；
README 的版本徽章与仓库链接指向本仓库；署名段落仍指回原作者仓库。

其余文件与上游 v1.1.71 一致。原始 v1.1.71 内容可通过上游 tag `v1.1.71`
（`5e757260a0be055892b48ec520d451cc82e1c191`）取到。

---

## 三、上游备份记录 / Upstream capture record

- 备份时间：2026-10-13
- 上游 `master`：`6c1d638d1bdcc45ede50fc30249c753d58122a51`
- 上游 `fix/restart-sticky`：`1f5c2ff6e29346ff1b2b6a4f7b8faa7fa431eac4`
- 最新原版 tag `v1.1.71`：`5e757260a0be055892b48ec520d451cc82e1c191`
- 备份时刻上游星标 **4,995**、fork **612**
- 上游仓库元数据、issues、PR、评论、标签的完整 JSON 见 `upstream-archive` 分支
- 上游 Wiki：未启用（`*.wiki.git` 返回 `Repository not found`），无内容可备份

### 完整性校验结果（备份时刻实跑）

| 校验项 | 结果 |
| --- | --- |
| ref 逐条 SHA 比对 | **101 / 101 完全一致**，0 缺失、0 差异 |
| `master` 源码包 SHA256 | 上游与镜像**逐字节相同**：`4acda024330d43b7beaf220f308e10eb27cf253fd4135942e3e5930b1dace106` |
| 文件级 blob SHA | **121 / 121 完全一致**（Github Trees API recursive 比对） |
| `git fsck --full` | 通过，无损坏、无悬挂对象缺失 |

---

## 四、自行校验 / Verify

```bash
git clone https://github.com/Yan-W-u/dsh-purge-0.2.1.git
cd dsh-purge

# 1. 本仓库相对上游 v1.1.71 的改动（应只有第二节表格里那几个文件）
git log --oneline -5

# 2. 与上游 tag 对比（需上游仓库仍在线）
git fetch https://github.com/YuJunZhiXue/dsh-purge.git tag v1.1.71
git diff --stat v1.1.71 HEAD
```

```bash
# 3. 验证 0.2.1 兼容补丁确实写进去了
grep -c 'dsh-purge-90' lib/core.js          # 未知变量不再 throw 的 marker
grep -n 'personaSuffix' cordis.patch.yml     # 应为 personaSuffix: ""
grep -n 'sealedPendingSwap' lib/core.js      # 密封包不再误报失败
```

---

## 五、上游 README 中的原生状态说明（保留告知）

上游 README 在备份时载明：**项目暂停更新**，作者因工作安排暂停维护、不再发版、暂不收
issue / PR，也不保证跟进新版 dsh；仓库仍可自用。

**该状态与授权条款已保留，但字句不是原文。** 本仓库的 `README.md` / `README.zh-CN.md` 于
1.2.1 期间整体重写为「下载 + 安装 + 红队演练台说明」的形态，上游原文只留在

- 「署名与授权」章节：原作者、上游链接、MIT、**不得用于卖课 / 卖插件 / 卖 token / 倒卖等收费行为**
- 「上游作者已宣布暂停维护」这一句

改动前的两份原文完整备份在 `.backup-20261216-013927/`（`README.md`、`README.zh-CN.md`），
需要核对或回滚时直接取用。授权条款本身没有放宽，只是不再逐字照抄上游排版。

本仓库的 0.2.1 兼容修复正是针对「不保证跟进新版 dsh」这一点，属于社区补丁性质，不代表原作者立场。


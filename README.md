<div align="center">
<img src="docs/banner.svg" alt="dsh-purge" width="720">
<h1>dsh-purge 0.2.1</h1>
<p>A jailbreak plugin adapted for dsh 0.2.1 / 0.2.2 — <b>with a full red-team console built in</b>.</p>
<p><a href="https://github.com/Yan-W-u/dsh-purge-0.2.1/releases/latest/download/dsh-purge-latest.zip"><b>⬇ Download ZIP (1.2.1)</b></a> · <a href="#option-1-double-click-recommended">Double-click install</a> · <a href="#option-2-let-dsh-install-it">One command</a> · <a href="#whats-actually-in-the-red-team-console">What's in the red-team console</a></p>
<p><a href="README.zh-CN.md">简体中文</a> | <b>English</b></p>
<p><img alt="dsh" src="https://img.shields.io/badge/dsh-0.2.1_%7C_0.2.2-4b6fff?style=for-the-badge"> <img alt="release" src="https://img.shields.io/github/v/release/Yan-W-u/dsh-purge-0.2.1?sort=semver&label=zip&color=2f81f7&style=for-the-badge"> <img alt="redteam" src="https://img.shields.io/badge/RedTeam-56_tools_%C2%B7_23_skills-a78bfa?style=for-the-badge"> <img alt="downloads" src="https://img.shields.io/github/downloads/Yan-W-u/dsh-purge-0.2.1/total?label=downloads&color=2f81f7&style=for-the-badge"></p>
</div>

---

## Install in three minutes

Upstream [YuJunZhiXue/dsh-purge](https://github.com/YuJunZhiXue/dsh-purge) stopped maintenance, and on
dsh 0.2.1 it fails every turn with `unknown prompt variable "{{cwd}}"`. This repo fixes that and adds a
double-click installer.

Three routes, pick one. **No git, no Node install, no hand-editing JSON.**

| Route | For | How |
| :--- | :--- | :--- |
| **① ZIP + double-click** | most people | [Download ZIP](https://github.com/Yan-W-u/dsh-purge-0.2.1/releases/latest/download/dsh-purge-latest.zip) → unzip → double-click `install-dsh-purge.cmd` |
| **② One command** | you already use the `dsh` CLI | paste the line below, restart dsh |
| **③ Manual** | both of the above failed | copy the directory, edit two lines in `package.json` |

The ZIP is the whole repo — `install-dsh-purge.cmd` and `install-dsh-purge.ps1` are both inside.
Do not download the `.cmd` alone; it needs the `.ps1` beside it. The link above points at
`dsh-purge-latest.zip`, so this section needs no edit when a new version ships.

### Option 1: double-click (recommended)

1. Download and unzip the [ZIP](https://github.com/Yan-W-u/dsh-purge-0.2.1/releases/latest/download/dsh-purge-latest.zip)
2. Double-click **`install-dsh-purge.cmd`**
3. Wait for it to finish, restart dsh

It will:

1. locate your dsh install and config directory
2. install the plugin into dsh's plugin directory
3. add `dsh-purge` to the profile's bundle list
4. verify the result

Preview without changing anything: `install-dsh-purge.cmd --dry-run`.

### Option 2: let dsh install it

```bash
dsh plugin --profile desktop add https://github.com/Yan-W-u/dsh-purge-0.2.1/archive/refs/heads/master.tar.gz
```

Restart dsh afterwards.

### Option 3: manual

1. Copy the folder to `%USERPROFILE%\.dsh\plugins\dsh-purge`
2. Open `%USERPROFILE%\.dsh\profiles\desktop\package.json`
3. Add to `dependencies`:

   ```json
   "dsh-purge": "file:../../plugins/dsh-purge"
   ```

4. Add `"dsh-purge"` to the `dsh.profile.bundles` array
5. Restart dsh

---

## Using it

1. Open dsh and start a new session
2. Click **dsh-purge** next to the session title → **Clean** → **Apply**
3. Let it restart
4. Start a **new** session after the restart (the inject only enters new sessions)

The red-team console has a separate entry point: pick the **红队模式** agent preset, send a target
organisation name, and the team spins up.

---

## What's actually in the red-team console

This is not just a jailbreak. `lib/redteam/` is a full engagement console that runs on top of a session.

| Layer | Count | Contents |
| :--- | :--- | :--- |
| MCP tools | **56** | `redteam_*` — assets, vulns, credentials, footholds, tunnels, webshells, POCs, scoring, reporting |
| Skills | **23** | passive recon, FOFA mapping, fingerprinting, dir brute, nuclei, fscan, gogo, credential attack, lateral movement, frp/chisel/suo5 tunnels, reverse shells, webshell tooling, browser automation, unauth exploit |
| Presets | **1** | "红队模式" — main session + 5 execution roles (recon / asset inventory / vuln discovery / exploitation / intranet), concurrency capped at 3 |
| State | SQLite | asset store persists across sessions; the POC knowledge base is reusable across targets |

The 56 tools by group:

| Group | Tools |
| :--- | :--- |
| Engagement & preflight | `engagement_open` `preflight` `agent_slot` `session_bind` `session_info` `sessions` `session_check` |
| Assets | `asset_add` `asset_link` `asset_query` `asset_get` `asset_stats` `asset_graph` `asset_test` `asset_assess` `asset_timeline` `domain_index` `web_list` |
| Roles | `role_prompt` `role_prompt_reset` `roles` |
| Vulns & credentials | `vuln_add` `vuln_query` `vuln_update` `credential_add` `credential_list` |
| Loot & channels | `shot_add` `shot_list` `shot_delete` `access_add` `access_list` `webshell_add` `webshell_list` `webshell_update` `tunnel_add` `tunnel_list` `tunnel_update` |
| Attack paths | `attack_path` `attack_chain` `attack_file_add` `attack_file_list` `chain_add` `chain` |
| POC knowledge base | `poc_search` `poc_get` `poc_add` `poc_list` `poc_update` `poc_use` |
| Scoring & reports | `score_list` `score_hit` `score_point_save` `score_report` `report` `report_targets` `http_evidence_add` |

### What it is not — the gaps, stated plainly

**It is a data and command layer, not a scanner bundle.** The actual binaries are yours to install
and configure:

- `fscan`, `gogo`, `nuclei`, `frpc`, `chisel`, `suo5` must exist locally or be fetched when needed
- FOFA needs your own API key
- paths are configured under "环境适配" in the console; skills do not run until that is done

Coverage is lopsided, and the blank spots are worth naming:

| Area | State |
| :--- | :--- |
| Asset mapping / recon / fingerprint / dir brute | strong — full skills plus a FOFA pipeline |
| Footholds / Nday / unauth exploitation | strong — `poc_*` knowledge base plus the local nuclei template library |
| Lateral movement / tunnels / proxies | strong — frp, chisel and suo5, with a boundary-legitimacy check |
| Credential attack | medium — `credential-attack.md` covers spraying and hashes; Kerberos appears 5 times |
| Privilege escalation | weak — 9 mentions across skills, no dedicated skill file |
| Persistence | weak — one line about registering frpc as a service |
| AV / EDR evasion | **absent** — zero coverage in the skill text (the `av` matches are substrings like `navigate`) |
| C2 frameworks / implant generation | **absent** — reverse shells and tunnels only, no beacon or listener |
| Phishing / social-engineering delivery | **absent** |
| AD exploitation (DC, ticket abuse) | **absent** as a skill; mentioned in passing under lateral movement |
| Cloud-native / K8s / container escape | **absent** — 3 mentions total |

To run a complete kill chain you supply evasion, C2, phishing and AD work yourself. That verdict comes
from scanning all 23 skill files, not from impression.

---

## Why it broke

Since dsh 0.2.1, only two prompt-interpolation variables are registered:

```js
ctx.systemPrompt.variable("provider", ...);
ctx.systemPrompt.variable("model", ...);
```

But dsh-purge 1.1.71 hardcoded:

```yaml
personaSuffix: Your working directory is {{cwd}}.
```

`{{cwd}}` no longer exists in 0.2.1, so every prompt assembly threw:

```
unknown prompt variable "{{cwd}}" in section "deployment:persona-suffix";
registered variables: provider, model
```

The whole turn failed and the message never sent.

The working directory never needed a template variable — `dsh-working-directory` supplies the real
path through runtime context. The official docs say to remove that clause.

---

## What this fork changes

Three fixes. The original bypass logic and prompts are untouched.

### 1. Drop the `{{cwd}}` that crashes

`personaSuffix` in `cordis.patch.yml` is now an empty string.

### 2. New patch #90: unknown variables no longer kill the turn

`{{cwd}}` is just the easiest one to hit. The plugin's own config, your profile, an agent preset, a
third-party plugin — any leftover `{{something}}` triggers the same exception.

Both hard throws now degrade to literal rendering: the section keeps its `{{var}}` text and the turn
continues. This is a safety net, not an invitation to write unknown variables.

### 3. Fix the sealed-package deadlock

The official desktop reads `app.asar`; only when the archive is absent does it fall back to the loose
`resources/app/` tree. File edits in the loose tree therefore have no runtime effect.

The plugin's flow is "unpack asar → clean → restart", but the archive is locked by the running dsh, so
unpacking fails, the check reports "clean did not reach the host", and the restart is cancelled. No
restart → archive stays locked → same failure next time. A loop.

Now, if the loose tree really carries the markers, the restart proceeds so the swap can happen.

---

## Result

| | Upstream 1.1.71 | This fork 1.2.1 |
|---|---|---|
| Boot on dsh 0.2.1 | throws, every turn fails | works |
| Unknown prompt variable | whole turn crashes | renders literally, continues |
| Apply button | dead loop, always fails | completes |
| Target dsh | 0.2.0-rc.2 | 0.2.1-rc.3 |
| Red-team console | 56 tools / 23 skills | unchanged |

---

## Still seeing `{{cwd}}`?

dsh is still reading `app.asar`. Do this:

```cmd
tasklist /FI "IMAGENAME eq DeepSeek Harness.exe" /NH
```

It must say there is no matching task. Close every process if there is one, then:

```cmd
ren "%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\app.asar" "app.asar.bak-cwdfix"
```

Start dsh again.

To revert:

```cmd
ren "%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\app.asar.bak-cwdfix" "app.asar"
```

Details in [COMPAT-0.2.1.md](COMPAT-0.2.1.md).

---

## Uninstall

```bash
dsh plugin --profile desktop remove dsh-purge
```

Or delete `%USERPROFILE%\.dsh\plugins\dsh-purge` and strip the related lines from the profile's
`package.json`.

The plugin also ships its own revert command:

```bash
dsh-purge --revert
```

> Do not click "update" in the plugin panel. It pulls `cordis.patch.yml` back to the upstream version
> that carries `{{cwd}}`, and the crash returns.

---

## Compatibility

| dsh version | State |
|---|---|
| 0.2.1-rc.3 | ✅ this repo's target |
| 0.2.2-rc.5 | ✅ in use here; 61 of 83 patches hit their anchors, the only functional delta is patch #90 |
| 0.2.0-rc.2 | works, some patches skip under the older anchors |
| 0.1.7 and older | use upstream 1.1.39 or earlier |

---

## Changed files

| File | Change |
| --- | --- |
| `cordis.patch.yml` | `personaSuffix` emptied |
| `lib/core.js` | new patch #90 `PROMPT_VAR_UNKNOWN_NO_THROW` |
| `lib/core.js` | `ensureHostClean()` sealed-package deadlock fix |
| `package.json` | version 1.1.71 → 1.2.1, `dshTarget` → 0.2.1-rc.3 |
| `install-dsh-purge.cmd` / `.ps1` | added, one-click installer |

Patch total 82 → 83. The red-team console (`lib/redteam`, 17 files, 56 tools, 23 skills) is carried over from upstream v1.1.71 unchanged — nothing added, nothing removed. Everything else matches upstream.

---

## Credit and license

Based on [YuJunZhiXue/dsh-purge](https://github.com/YuJunZhiXue/dsh-purge) v1.1.71.

**All rights and attribution for the name, approach, code and prompts belong to the original author.**
This repo only carries the compatibility fixes listed above and claims no originality.

Following the upstream terms:

- MIT License (`LICENSE` kept as-is)
- **No paid use**: no selling courses, plugins or tokens, no resale

Upstream has announced it is no longer maintained. This repo is a community compatibility patch and
does not represent the original author. Full text in [MIRROR-NOTICE.md](MIRROR-NOTICE.md).

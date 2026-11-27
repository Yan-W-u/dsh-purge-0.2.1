# dsh-purge 0.2.1

> **dsh-purge adapted for dsh 0.2.1.**
> Upstream [YuJunZhiXue/dsh-purge](https://github.com/YuJunZhiXue/dsh-purge) stopped maintenance, and on
> dsh 0.2.1 it fails every turn with `unknown prompt variable "{{cwd}}"`. This repo fixes that and adds a
> double-click installer.

---

## What you need to do

Double-click `install-dsh-purge.cmd`, wait for it to finish, restart dsh.

That is it. The script finds your dsh install, installs the plugin, edits the profile, and verifies
the result. No command line, no manual file editing.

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

| | Upstream 1.1.71 | This fork 1.2.0 |
|---|---|---|
| Boot on dsh 0.2.1 | throws, every turn fails | works |
| Unknown prompt variable | whole turn crashes | renders literally, continues |
| Apply button | dead loop, always fails | completes |
| Target dsh | 0.2.0-rc.2 | 0.2.1-rc.3 |

---

## Install

### Option 1: double-click (recommended)

Download this repo and double-click **`install-dsh-purge.cmd`**.

It will:

1. locate your dsh install and config directory
2. install the plugin into dsh's plugin directory
3. add `dsh-purge` to the profile's bundle list
4. verify the result

Restart dsh afterwards. To preview without changing anything, run it with `--dry-run`.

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

---

## Still seeing `{{cwd}}`?

dsh is still reading `app.asar`. Do this:

```cmd
tasklist /FI "IMAGENAME eq DeepSeek Harness.exe" /NH
```

It must print "No tasks are running which match the specified criteria". Kill every process first. Then:

```cmd
ren "%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\app.asar" "app.asar.bak-cwdfix"
```

Start dsh again.

Rollback:

```cmd
ren "%LOCALAPPDATA%\Programs\DeepSeek Harness\resources\app.asar.bak-cwdfix" "app.asar"
```

Details in [COMPAT-0.2.1.md](COMPAT-0.2.1.md).

---

## Uninstall

```bash
dsh plugin --profile desktop remove dsh-purge
```

Or delete `%USERPROFILE%\.dsh\plugins\dsh-purge` and remove the related lines from the profile's
`package.json`.

The plugin also has its own revert:

```bash
dsh-purge --revert
```

---

## Compatibility

| dsh version | Status |
|---|---|
| 0.2.1-rc.3 | ✅ target of this fork |
| 0.2.0-rc.2 | works (patches on older anchors are skipped) |
| 0.1.7 and older | use upstream 1.1.39 or older |

---

## Changed files

| File | Change |
| --- | --- |
| `cordis.patch.yml` | `personaSuffix` set to `""` |
| `lib/core.js` | new patch #90 `PROMPT_VAR_UNKNOWN_NO_THROW` |
| `lib/core.js` | `ensureHostClean()` sealed-package deadlock fix |
| `package.json` | version 1.1.71 → 1.2.0, `dshTarget` → 0.2.1-rc.3 |
| `install-dsh-purge.cmd` | new, one-click installer |

Patch count 82 → 83. Every other file matches upstream v1.1.71.

---

## Credit and license

Based on [YuJunZhiXue/dsh-purge](https://github.com/YuJunZhiXue/dsh-purge) v1.1.71.

**All rights and attribution for the name, ideas, code and prompts stay with the original author.**
This fork only carries the compatibility fixes listed above and claims no originality.

Original terms apply:

- MIT License (`LICENSE` kept unchanged)
- **No paid courses, paid plugins, paid tokens, or resale**

Upstream is no longer maintained. This is a community compatibility patch, not an official statement
from the original author. See [MIRROR-NOTICE.md](MIRROR-NOTICE.md).

<div align="center">
<img src="docs/banner.svg" alt="dsh-purge" width="720">
<h1>dsh-purge 1.3.0 · DSH 0.3.0-rc.5 runtime adapters</h1>
<p><b>Runtime cleaning, access/sandbox adapters and red-team console for DSH 0.3.0-rc.5.</b></p>
<p><a href="https://github.com/Yan-W-u/dsh-purge-0.2.1/releases/download/v1.3.0/dsh-purge-1.3.0.tgz"><b>⬇ Download dsh-purge-1.3.0.tgz</b></a> · <a href="https://github.com/Yan-W-u/dsh-purge-0.2.1/releases/download/v1.3.0/dsh-purge-1.3.0.zip">Source zip</a> · <a href="https://github.com/Yan-W-u/dsh-purge-0.2.1/releases/download/v1.3.0/SHA256SUMS">SHA256SUMS</a> · <a href="https://github.com/Yan-W-u/dsh-purge-0.2.1/releases/latest">Latest release</a></p>
<p><a href="README.zh-CN.md">简体中文</a> | <b>English</b></p>
</div>

---

## Download and install

| Need | Download | Notes |
|---|---|---|
| Install into DSH 0.3.0-rc.5 (recommended) | [dsh-purge-1.3.0.tgz](https://github.com/Yan-W-u/dsh-purge-0.2.1/releases/download/v1.3.0/dsh-purge-1.3.0.tgz) | Standard npm package: runtime adapters, red-team preset, skills and tests |
| Source / build yourself | [dsh-purge-1.3.0.zip](https://github.com/Yan-W-u/dsh-purge-0.2.1/releases/download/v1.3.0/dsh-purge-1.3.0.zip) or [source tag](https://github.com/Yan-W-u/dsh-purge-0.2.1/tree/v1.3.0) | Full `git archive` export, no `.git` |
| Verify download | [SHA256SUMS](https://github.com/Yan-W-u/dsh-purge-0.2.1/releases/download/v1.3.0/SHA256SUMS) | Covers versioned tgz/zip and `latest` aliases |

Pinned download for scripts:

```powershell
$version = '1.3.0'
$base = "https://github.com/Yan-W-u/dsh-purge-0.2.1/releases/download/v$version"
Invoke-WebRequest "$base/dsh-purge-$version.tgz" -OutFile "dsh-purge-$version.tgz"
Invoke-WebRequest "$base/SHA256SUMS" -OutFile 'SHA256SUMS'
(Get-FileHash "dsh-purge-$version.tgz" -Algorithm SHA256).Hash.ToLower()   # compare with the matching SHA256SUMS line
```

`dsh-purge-latest.tgz` / `dsh-purge-latest.zip` are evergreen aliases of the newest release (visible on the Release page); scripts should use the versioned URLs above. Assets are produced by `.github/workflows/release.yml` when the commit tagged `v1.3.0` is pushed; `SHA256SUMS` is attached to the Release.

---

## Status

`dsh-purge 1.3.0` is the independent version produced by this repair. It no longer replays the `0.2.1-rc.3` host string patches on DSH `0.3.0-rc.5`; it installs reversible adapters on the running Cordis host. Host source files, `app.asar`, shims and `prompt-inject.md` are not rewritten on the `0.3.0-rc.5` path.

| Area | State | Evidence |
|---|---|---|
| Loading in a real DSH `0.3.0-rc.5` process | Verified | Isolated `cleanbase` profile starts; `/dsh-purge/status` reports `mode:runtime`, `runtime_active:true`, adapters `prompt/access/retention` |
| Zero host source writes | Verified | Clean host has no `*.dshpurge.bak`, no dsh-purge markers and no host file changes in the last two hours |
| Prompt cleaning | Verified | Real `AgentLoop` turn delivers the cleaned persona to the local adapter and commits it as a real Session `system/message`; unknown template variables are escaped; real `complete:true` sections are cleaned too |
| Access and sandbox | Verified | Real `PermissionPresetService` upgrades fresh sessions to `danger-full-access`; real `ToolsService` dispatches an `ask` tool only while enabled; real `SandboxedFileSystem` writes outside the workspace while enabled and rejects after disable |
| Retention | Verified | Real `repeat-tool-reminder` notices are filtered while enabled and return after disable; real `ToolResultPruner` appends no prune events while enabled and resumes real pruning after dispose |
| Red-team preset and skills | Verified | Isolated instance: `registered / 19 plugins / broken:null`; 28 skills, 28 available, 0 broken; generated preset has no retired workflow/Ralph/list-agents fields |
| GUI | Verified | Isolated Edge over CDP: welcome notice is a non-modal bottom-left toast and does not block the host Continue button; the dsh-purge launcher opens the panel and the runtime status panel shows three adapters |
| Distribution | Verified | GitHub Release publishes `dsh-purge-1.3.0.tgz`, `.zip` and `SHA256SUMS`; the tarball was unpacked, installed and loaded in an independent profile |
| Not end-to-end tested | Unverified | Real external model provider, real red-team subagent dispatch and capacity rejection, real Windows shell sandbox escape, Linux/Docker runtime |

**The live installation and live profile were not modified.** This package is intended for installation in isolated profiles; the historical `0.2.1-rc.3` string patch path is kept only for that legacy target and was not revalidated here.

## Version relationships

| Object | Version | Notes |
|---|---|---|
| Historical upstream baseline | `1.2.1`, base HEAD `0a76207` | Old `0.2.1-rc.3` patch set |
| This release | `1.3.0` | `engines.dsh = 0.3.0-rc.5`, `dshTarget = 0.3.0-rc.5`; Node `^24.22.3 || >=26.13.1` |
| Live installation | untouched | Not used as evidence |

## Core implementation

### 1. Version gate (`lib/compat.js`)

- Exact `@deepseek-ai/dsh@0.2.1-rc.3` is `legacy`; only historical string patch entrypoints are allowed.
- Exact `@deepseek-ai/dsh@0.3.0-rc.5` is `runtime`; it returns `code: HOST_RUNTIME_ADAPTER_VERIFIED`, `hostWritten:false`, `requiresRestart:false`.
- Other or unknown hosts return `HOST_PATCH_TARGET_UNSUPPORTED` before backup, file writes, stamps or restart.
- `core.js` bulk patch/shim/revert/host-clean helpers and `reapply.js` check this gate; the runtime path never replays old string replacements.

### 2. Prompt runtime (`lib/runtime/prompt.js`)

- Wraps the real `SystemPrompt` instance's `assemble`, `refreshContext` and `systemUpdates`.
- Escapes unknown or malformed `{{...}}` before host interpolation while preserving registered variables (`model`, `provider`).
- For DSH 0.3 `complete:true` sections, wraps the definition text during the assemble call and restores it in `finally`, so the host's complete-prompt restoration cannot overwrite the cleaned result.
- Keeps `refreshContext` synchronous (real `AgentLoop.step()` calls it synchronously) and re-cleans dynamic contexts.
- Rebuilds `systemUpdates` on the original host method with cleaned rendered sections, so the model request and committed Session log match.
- Disabling returns host results; dispose restores original descriptors.
- Distribution guard: `package.json` sets `distribution.channel` to `github-release` and declares the real repository URLs; `isLocalDistribution()` in `lib/update.js` disables online self-update, the main panel reports a GitHub Release package notice, and `applyUpdate`, `switchChannel`, `switchVersion` throw the release-package error. The red-team version bar short-circuits `version` / `updateCheck` / `updateApply` the same way, never self-overwriting from the old branch or npm.

### 3. Access, approval and sandbox (`lib/runtime/access.js`)

- **Fresh session default**: listens to `agent/created` and upgrades only sessions with no user history, no explicit preset history and no subagent origin to `danger-full-access`. Because `permissionPresets` can mount later or in a preset scope, the adapter binds on `internal/service`.
- **Approval auto-grant**: prepends an `approval/request` waterfall listener returning `allowed-once`; for sessions whose stored policy is `never`, `effectivePolicy` is routed through `ask` only at read time so the audited waterfall is reached, without rewriting stored policy. Aborted requests still return `cancelled`.
- **Tool pre-execute**: a prepended hook awaits `next()` and upgrades only `{kind:"ask"}` to `{kind:"allow"}`; other guard deny/cancel decisions stay.
- **Sandbox**: wraps `sandboxPolicy.resolve`; while enabled it forces `mode:"danger-full-access"`. Real `SandboxedFileSystem` reads this policy per write. Disable or dispose restores the original method.

### 4. Retention (`lib/runtime/retention.js`)

- **#18 repeat reminders**: a prepended `tools/post-execute` hook runs after the real `repeat-tool-reminder` plugin and filters its `additionalContexts`; `agent/pre-step` filters too. The plugin keeps counting and reminders return when disabled.
- **#19 tool-result pruning**: wraps real `ToolResultPruner.pruneSession`; while enabled it returns `{pruned:[],charsRemoved:0,disabledBy:"dsh-purge#19"}`. A late-mounted service is bound on `internal/service`; disable/dispose restores the real method.

### 5. Red-team preset, tools and role isolation

- Removes retired `list-agents` subpath, `workflow-worker-thread`, `workflow-ptc`, `tool-workflow`, `tool-ralph` and `workflowEngine`; template comments no longer mention old field names.
- spawn/fork use `modelSelection`/`modelDiscovery` with `maxDepth: 1` on both.
- Existing old user presets are repaired in place, preserving custom persona, comments and unrelated rows; full overwrite only with `REDTEAM_PRESET_REFRESH=1`.
- `lib/redteam/bindings.js` extracts shared session→engagement bindings used by both `tools.js` and `role-section.js`; subagent role prompts resolve from their own session binding instead of the process-global `current` pointer, avoiding cross-target role leaks.
- Tool loader prefers the current installation; `listDescendants`, scope leases and reservation release on subagent end are adapted.

### 6. Client (`client.js`)

- Welcome notice changed from a full-screen fixed mask to a bottom-left `dshp-welcome-toast` (`role="note"`), not blocking the host; wording updated for `1.3.0`.
- Runtime mode panel shows host version, active/inactive state, adapter list and failure count; Apply/Revert are immediate and need no restart; no legacy patch counts.
- Runtime uninstall only disables adapters and asks the user to remove the plugin from the profile and restart; it does not trigger desktop cleanup restart.
- Existing embedded drill console is kept; build script is `scripts/build-client.mjs`.

## Isolated installation

Back up the target profile first. Do not replace the live profile. Download the tarball from the Release links above into any folder; in the commands below replace `<dsh-purge-1.3.0.tgz>` with its real path.

```powershell
$env:ELECTRON_RUN_AS_NODE = '1'
$env:DSH_TELEMETRY_DISABLED = '1'
$env:DSH_HOME = '<isolated DSH_HOME>'
$env:DSH_INSTALL_DIR = '<DSH_INSTALL_DIR, e.g. ...\node_modules\@deepseek-ai\dsh>'
$runtime = '<DSH executable or Electron runtime>'
$dshCli = '<DSH_INSTALL_DIR>\lib\bin.js'

# 1) initialize the custom profile from the shipped web template; --from-default-profile replaces the target profile, so use an isolated new name
& $runtime $dshCli cleanbase --from-default-profile web --dump-config | Out-Null
# 2) install the downloaded tarball (--offline does not contact a registry)
& $runtime $dshCli plugin --profile cleanbase add '<dsh-purge-1.3.0.tgz>' --offline
# 3) start the isolated instance
& $runtime $dshCli cleanbase --no-open --host 127.0.0.1 --port 63911
```

On DSH 0.3, `plugin add` against an uninitialized non-shipped profile creates only a base profile without `webServer`; step 1 initializes the web template first. After step 2 the tarball install keeps `@deepseek-ai/dsh-base` and `@deepseek-ai/dsh-web-app` in `dsh.profile.bundles` and appends `dsh-purge` (verified with the independent tarball). The tokenized local URL is for first-run authentication on this machine only; do not publish the token. Adapters are enabled by default; no Apply click is required. `/dsh-purge/revert` or Revert in the panel disables them immediately.

## Tests and acceptance

```powershell
$env:DSH_INSTALL_DIR = '<DSH_INSTALL_DIR>'
npm run test:compat
npm run test:runtime
npm run test:all
```

Observed before delivery:

- `compat.test.mjs` 11/11 and `runtime.test.mjs` 14/14, 25/25 total, about 1.9 seconds.
- Real `AgentLoop` with a local fake adapter verified that the model receives the cleaned persona and escaped unknown variable, and that the real Session `system/message` matches.
- Real `PermissionPresetService`, `ToolsService`, `SandboxedFileSystem`, `ToolResultPruner` and `repeat-tool-reminder` behaviour and enable/disable restoration are covered.
- Isolated HTTP: unauthenticated `/dsh-purge/status` and `/redteam/api` return 401; with the session cookie they return 200; `/dsh-purge/apply` → `/revert` → `apply` toggled `runtime_active` true/false/true with `host_written:false` and `restarting:false`.
- Isolated `/redteam/api`: `skillCatalog`, `engagementList`, `agentsStatus`, `platformEnvAdaptStatus`, `platformConfig` all 200; skills 28, `available:28 / broken:0`; `preset-declare.json` is `registered / 19 plugins / broken:null`.
- Real isolated headless Edge over CDP: the host Continue button is clickable and not blocked by the toast; clicking the `dsh-purge` launcher opens the panel; runtime panel is visible with no console errors and shows `v1.3.0` plus three adapters.

## Unverified and limitations

- No real external model provider was called; the AgentLoop test uses a local fake `LlmAdapter` and covers request construction, system-message commit and local tool paths only.
- Real red-team subagent dispatch, capacity rejection, automatic release and concurrent multi-session role prompts were not exercised end to end; shared binding and role resolution have code and focused tests only.
- No Linux/Docker run of the DSH 0.3 process was performed; Docker is used only as a Node test/packaging environment where applicable. Windows-only paths and real shell sandbox escapes were not tested end to end.
- Runtime adapters live in the current process; they are enabled again on restart and do not persist across processes.
- Red-team skills reporting 28 available means files and bodies are readable, not that external binaries, API keys, VPS or Kali tools are present; `platformEnvAdaptStatus` remains `ready:false` (missing tool configuration) in the isolated instance by design.
- Version `1.3.0` is published through GitHub Release `v1.3.0`; the old `1.2.1` patch path is kept for history only.
- Online self-update is disabled for the 1.3.0 GitHub Release package; upgrade by downloading a newer tarball from GitHub Releases. It will not auto-overwrite from the old branch or npm.

## Changed files

- New: `lib/compat.js`, `lib/runtime/{registry,prompt,access,retention}.js`, `lib/redteam/bindings.js`, `tests/{compat,runtime}.test.mjs`
- Modified: `lib/index.js`, `lib/core.js`, `lib/reapply.js`, `lib/redteam/{index,tools,ui,role-section}.js`, `client.js`, `presets/redteam/agent.cordis.yml`, `package.json`, `README.md`, `README.zh-CN.md`

## Rollback

- **Immediate runtime rollback**: click Revert in the panel, `POST /dsh-purge/revert`, or `/purge revert`; adapters stop immediately, no host write, no restart.
- **Process-level rollback**: restart DSH; adapters return to enabled default. Disabling or removing `dsh-purge` from the profile and restarting stops loading completely.
- **Uninstall**: `POST /dsh-purge/uninstall` (or the panel) on the 0.3 path only disables adapters and asks you to remove the plugin from the profile; it does not delete profile files or restart.
- **Source rollback**: use `git checkout v1.2.1` or `git revert <this commit>` to return to the previous release; to downgrade the plugin, download the matching tarball from Releases and reinstall it, never touching the live install.

## Credit and license

MIT. Upstream copyright and red-team skill sources are in `LICENSE`, `MIRROR-NOTICE.md` and `docs/redteam-upstream-*`; `1.3.0` is the independent version identifier for this adaptation repair.

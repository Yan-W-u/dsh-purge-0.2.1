/**
 * DSH 0.3 runtime compatibility policy.
 *
 * The historical in-place source patcher in core.js targets 0.2.1-rc.3 only.
 * DSH 0.3.0-rc.5 keeps different module shapes and different policy semantics
 * (notably: approval `never` auto-rejects). For that exact host this module
 * implements cleaning through public runtime hooks and version-checked service
 * adapters, never by replaying the 0.2 string replacements on 0.3 files.
 */
import fs from "node:fs";
import path from "node:path";

export const LEGACY_PATCH_TARGET = "0.2.1-rc.3";
export const RUNTIME_PATCH_TARGET = "0.3.0-rc.5";

/** Read the host manifest from an explicit install directory (or DSH_INSTALL_DIR). */
export function readHostManifest(env = process.env) {
  const raw = String(env?.DSH_INSTALL_DIR || "").trim();
  if (!raw) return { dir: "", name: "", version: "" };
  const dir = path.resolve(raw);
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
    return {
      dir,
      name: typeof manifest?.name === "string" ? manifest.name : "",
      version: typeof manifest?.version === "string" ? manifest.version.trim() : "",
    };
  } catch {
    return { dir, name: "", version: "" };
  }
}

export function isRuntimeHost(env = process.env) {
  const host = readHostManifest(env);
  return host.name === "@deepseek-ai/dsh" && host.version === RUNTIME_PATCH_TARGET;
}

/**
 * Decide how a mutation should be carried out.
 *   legacy  — the old in-place source patch set is allowed (0.2.1-rc.3).
 *   runtime — the versioned runtime adapter is allowed (0.3.0-rc.5).
 *   blocked — unknown/unverified host; no mutation.
 */
export function hostPatchCompatibility(env = process.env) {
  const host = readHostManifest(env);
  const actual = host.version || "(unknown)";
  if (host.name === "@deepseek-ai/dsh" && host.version === LEGACY_PATCH_TARGET) {
    return { ok: true, mode: "legacy", actual, target: LEGACY_PATCH_TARGET, code: "HOST_PATCH_TARGET_VERIFIED" };
  }
  if (host.name === "@deepseek-ai/dsh" && host.version === RUNTIME_PATCH_TARGET) {
    return {
      ok: true, mode: "runtime", actual, target: RUNTIME_PATCH_TARGET,
      code: "HOST_RUNTIME_ADAPTER_VERIFIED", hostWritten: false, requiresRestart: false,
    };
  }
  return {
    ok: false, mode: "blocked", actual,
    target: `${LEGACY_PATCH_TARGET} (legacy) | ${RUNTIME_PATCH_TARGET} (runtime)`,
    code: "HOST_PATCH_TARGET_UNSUPPORTED",
    error: `宿主 ${host.name || "(unknown)"} ${actual} 不在已验证目标内（${LEGACY_PATCH_TARGET} 旧文件补丁 / ${RUNTIME_PATCH_TARGET} 运行时适配）；未修改任何宿主文件、未写入清洗配置、未重启。`,
  };
}

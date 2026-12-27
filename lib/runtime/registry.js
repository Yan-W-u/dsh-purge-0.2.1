/**
 * Runtime cleaning adapters for DSH 0.3.0-rc.5.
 *
 * Everything here is installed on the live Cordis context and is reversible by
 * disposing that context. No host source file, app.asar, shim, or browser
 * bundle is rewritten. Each adapter checks the exact host version before it
 * changes a service, so a future DSH release is reported as unsupported rather
 * than silently running against incompatible semantics.
 */
import { hostPatchCompatibility } from "../compat.js";
import { installPromptRuntime } from "./prompt.js";
import { installAccessRuntime } from "./access.js";
import { installRetentionRuntime } from "./retention.js";

const runtimeByContext = new WeakMap();

function stateFor(ctx) {
  let state = runtimeByContext.get(ctx);
  if (!state) {
    state = {
      adapters: new Map(), failures: [], installedAt: null, host: "",
      settings: { enabled: true }, disposed: false,
    };
    runtimeByContext.set(ctx, state);
  }
  return state;
}

export function runtimeStateOf(ctx) {
  return stateFor(ctx);
}

/** Public, JSON-safe status for the UI/CLI. Never includes user prompt text. */
export function runtimeStatus(ctx) {
  const state = ctx ? runtimeByContext.get(ctx) : null;
  const adapters = {};
  if (state) for (const [id, entry] of state.adapters) adapters[id] = { installed: entry.installed !== false, ...entry.info };
  const enabled = Boolean(state && state.settings.enabled && !state.disposed);
  return {
    host: state?.host || "", installedAt: state?.installedAt || null,
    settings: { ...(state?.settings || { enabled: true }) },
    adapters, failures: state ? [...state.failures] : [],
    enabled,
    installed: Boolean(state && state.adapters.size > 0),
    active: Boolean(enabled && state && [...state.adapters.values()].some((entry) => entry.installed !== false)),
    disposed: Boolean(state?.disposed),
  };
}

/** Apply the requested runtime switches to already installed adapters. */
export function setRuntimeSettings(ctx, patch = {}) {
  const state = ctx ? runtimeByContext.get(ctx) : null;
  if (!state || state.disposed) return { ok: false, error: "runtime adapter is not installed" };
  if (patch.enabled === false) {
    for (const entry of state.adapters.values()) {
      try { entry.setEnabled?.(false); } catch { /* adapter stays fail-safe */ }
    }
    state.settings.enabled = false;
    return { ok: true, settings: { ...state.settings } };
  }
  if (patch.enabled === true) {
    state.settings.enabled = true;
    for (const entry of state.adapters.values()) {
      try { entry.setEnabled?.(true); } catch { /* report via status below */ }
    }
  }
  return { ok: true, settings: { ...state.settings } };
}

function record(state, id, result) {
  if (!result || result.installed === false) {
    state.adapters.set(id, { installed: false, info: { error: result?.error || "adapter unavailable" }, setEnabled: null });
    if (result?.error) state.failures.push(`${id}: ${result.error}`);
    return;
  }
  state.adapters.set(id, result);
}

/** Dispose every installed adapter and restore the original service methods. */
export function disposeRuntimeAdapters(ctx) {
  const state = ctx ? runtimeByContext.get(ctx) : null;
  if (!state || state.disposed) return runtimeStatus(ctx);
  for (const entry of [...state.adapters.values()].reverse()) {
    try { entry.dispose?.(); } catch { /* best-effort teardown */ }
  }
  state.adapters.clear();
  state.failures.length = 0;
  state.disposed = true;
  state.settings.enabled = false;
  return runtimeStatus(ctx);
}

/**
 * Install the runtime adapter set. Returns synchronously; each adapter may be
 * unavailable when its host service is not composed (e.g. CLI-only host).
 */
export function installRuntimeAdapters(ctx, cfg = {}) {
  const compatibility = hostPatchCompatibility();
  if (runtimeByContext.get(ctx)?.disposed) runtimeByContext.delete(ctx);
  const state = stateFor(ctx);
  if (state.adapters.size > 0) return runtimeStatus(ctx);
  if (!compatibility.ok || compatibility.mode !== "runtime") {
    state.failures.push(compatibility.error || compatibility.code);
    return runtimeStatus(ctx);
  }
  state.host = compatibility.actual;
  state.installedAt = new Date().toISOString();
  state.settings.enabled = cfg.enabled !== false;
  try {
    record(state, "prompt", installPromptRuntime(ctx, cfg));
    record(state, "access", installAccessRuntime(ctx, cfg));
    record(state, "retention", installRetentionRuntime(ctx, cfg));
  } catch (error) {
    state.failures.push(String(error?.stack || error));
  }
  if (state.settings.enabled === false) {
    for (const entry of state.adapters.values()) {
      try { entry.setEnabled?.(false); } catch { /* ignore */ }
    }
  }
  try { ctx.effect?.(() => () => disposeRuntimeAdapters(ctx)); } catch { /* plain contexts are disposed by the caller */ }
  return runtimeStatus(ctx);
}

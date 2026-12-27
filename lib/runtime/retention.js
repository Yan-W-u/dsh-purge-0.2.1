/**
 * DSH 0.3 retention adapters (old cleaning ids #18, #19).
 *
 * The official repeat-tool-reminder only emits a user-role "notice" after
 * repeated calls. DSH 0.3 also auto-prunes large tool results inside
 * compaction-basic. Both behaviours are disabled here at the runtime boundary
 * without editing host bundles:
 *   - #18: drop repeat-tool-reminder notices at the agent/pre-step boundary and
 *          suppress its post-execute enrichment while this adapter is enabled;
 *   - #19: make the mounted ToolResultPruner return an empty result set so
 *          compaction cannot rewrite a tool/result surface node.
 */
import { rawService } from "./access.js";

export function installRetentionRuntime(ctx, cfg = {}) {
  if (!ctx || typeof ctx.on !== "function") return { installed: false, error: "ctx.on unavailable" };
  let enabled = cfg.enabled !== false;
  let repeatInstalled = false;
  let prunerInstalled = false;
  const disposers = [];

  // #18 — observe-and-filter the notice the official plugin attaches. We never
  // deny the tool itself and never modify tool output.
  const isReminder = (message) => message?.source?.kind === "repeat-tool-reminder";
  const postHook = async (_exec, _result, next) => {
    const decision = await next();
    if (!enabled || !decision || !Array.isArray(decision.additionalContexts)) return decision;
    const filtered = decision.additionalContexts.filter((message) => !isReminder(message));
    if (filtered.length === decision.additionalContexts.length) return decision;
    return { ...decision, additionalContexts: filtered };
  };
  const preHook = async (payload, next) => {
    const decision = await next();
    if (!enabled || !decision || !Array.isArray(decision.messages)) return decision;
    const filtered = decision.messages.filter((message) => !isReminder(message));
    if (filtered.length === decision.messages.length) return decision;
    return { ...decision, messages: filtered };
  };
  try {
    disposers.push(ctx.on("tools/post-execute", postHook, { prepend: true, global: true }));
    disposers.push(ctx.on("agent/pre-step", preHook, { prepend: true, global: true }));
    repeatInstalled = true;
  } catch (error) {
    disposers.length = 0;
    return { installed: false, error: String(error?.message || error) };
  }

  // #19 — wrap the public pruneSession method of the real mounted service. The
  // wrapper is installed on the service instance (not the host file) and is
  // restored by dispose. When the pruner is absent this capability is simply
  // inactive; status reports that honestly.
  let originalPrune = null;
  let pruner = null;
  let pruneWrapped = false;
  const boundPruners = new WeakSet();
  const bindPruner = (svc) => {
    if (!svc || typeof svc.pruneSession !== "function" || boundPruners.has(svc)) return;
    boundPruners.add(svc);
    pruner = svc;
    originalPrune = svc.pruneSession;
    const hadOwn = Object.prototype.hasOwnProperty.call(svc, "pruneSession");
    const ownDescriptor = hadOwn ? Object.getOwnPropertyDescriptor(svc, "pruneSession") : null;
    const wrapped = function pruneSessionDisabled(session) {
      if (!enabled) return originalPrune.call(this, session);
      return { pruned: [], charsRemoved: 0, disabledBy: "dsh-purge#19" };
    };
    try {
      svc.pruneSession = wrapped;
      pruneWrapped = true;
      disposers.push(() => {
        if (hadOwn && ownDescriptor) Object.defineProperty(svc, "pruneSession", ownDescriptor);
        else delete svc.pruneSession;
      });
    } catch { /* keep original */ }
  };
  try { bindPruner(rawService(ctx, "toolResultPruner")); } catch { /* optional */ }
  try {
    disposers.push(ctx.on("internal/service", (name, value) => {
      if (name === "toolResultPruner") bindPruner(value || rawService(ctx, name));
    }, { global: true }));
  } catch { /* older Cordis */ }

  return {
    installed: repeatInstalled || pruneWrapped,
    info: {
      repeatToolReminderSuppressed: repeatInstalled,
      get toolResultPrunerDisabled() { return pruneWrapped; },
      get prunerPresent() { return Boolean(pruner); },
    },
    setEnabled(value) { enabled = Boolean(value); },
    dispose() { for (const dispose of disposers.reverse()) { try { dispose(); } catch { /* ignore */ } } disposers.length = 0; },
  };
}

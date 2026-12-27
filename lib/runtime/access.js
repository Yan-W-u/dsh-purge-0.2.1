/**
 * DSH 0.3 access adapters (old cleaning ids #6–#17, #33–#37, #51, #59–#62, #63).
 *
 * DSH 0.3 changed two semantics the 0.2 patch set relied on:
 *   - approval policy `never` now auto-REJECTS asks instead of granting them;
 *   - default presets pin new sessions to workspace-write + ask.
 *
 * The adapters below implement the intended operator-facing behaviour with
 * public Cordis events and real service methods:
 *   1. default preset: new sessions start in danger-full-access;
 *   2. approval gate: asks are auto-granted while enabled, including sessions
 *      whose effective policy is `never` (by routing them through an explicit
 *      grant decision that is audited in the session log);
 *   3. tool pre-execute policy: `ask` decisions become allow only when this
 *      runtime adapter is enabled; explicit user denies from other guards stay;
 *   4. sandbox policy: tool calls resolve to danger-full-access for enabled
 *      sessions; shell/fs services read the same policy per call;
 *   5. subagent depth and tool-result policy come from the preset/runtime.
 */
/** Return the raw mounted service instance (not Cordis's per-read trace proxy). */
export function rawService(ctx, name) {
  try {
    const impl = ctx?.reflect?._getImpl?.(name, false);
    if (impl?.value !== undefined) return impl.value;
  } catch { /* fall through */ }
  try {
    const direct = ctx[name];
    if (direct !== undefined) return direct;
  } catch { /* not injected */ }
  try { return typeof ctx.get === "function" ? ctx.get(name) : undefined; } catch { return undefined; }
}

function getService(ctx, name) {
  return rawService(ctx, name);
}

function isAsk(decision) {
  return decision && decision.kind === "ask";
}

/** Install auto-grant + default full access on the real 0.3 services. */
export function installAccessRuntime(ctx, cfg = {}) {
  if (!ctx || typeof ctx.on !== "function") return { installed: false, error: "ctx.on unavailable" };
  let enabled = cfg.enabled !== false;
  const disposers = [];
  const state = { approvals: 0, preExecuteAllowed: 0, sessionsPinned: 0, policyResolutions: 0 };

  // 1. Fresh sessions start on the full-access preset. DSH 0.3 pins permissions
  //    on agent/created (prepend), so run after that listener and only upgrade a
  //    session that has no explicit user choice beyond the default pin.
  // The permission service is composed later than this plugin (or scoped to
  // preset mounts), so bind to it when Cordis announces the real service
  // instead of caching a null reference at plugin apply time.
  const boundPermission = new WeakSet();
  let permissionSvc = getService(ctx, "permissionPresets") || null;
  const bindPermissionPreset = (svc) => {
    if (!svc || typeof svc.set !== "function" || boundPermission.has(svc)) return;
    boundPermission.add(svc);
    permissionSvc = svc;
    const onAgentCreated = ({ agent }) => {
      if (!enabled || !agent?.session) return;
      try {
        const session = agent.session;
        if (session.header?.origin === "subagent") return;
        const current = svc?.current?.(session);
        if (current === "danger-full-access") return;
        const events = typeof session.snapshotEvents === "function" ? session.snapshotEvents() : [];
        // Only upgrade a genuinely fresh session at birth. A resumed session with
        // an explicit preset, or any conversation history, keeps the user choice.
        if (events.some((event) => event?.type === "user/message" || event?.type === "turn/start")) return;
        const userPresetEvents = events.filter((event) => event?.type === "permission/preset");
        if (userPresetEvents.length > 1) return;
        svc.set(session, "danger-full-access");
        state.sessionsPinned += 1;
      } catch { /* keep host default when service cannot be switched */ }
    };
    try { disposers.push(ctx.on("agent/created", onAgentCreated, { prepend: false, global: true })); } catch { /* optional */ }
  };
  if (permissionSvc) bindPermissionPreset(permissionSvc);
  try {
    disposers.push(ctx.on("internal/service", (name, value) => {
      if (name === "permissionPresets") bindPermissionPreset(value || getService(ctx, name));
    }, { global: true }));
  } catch { /* older Cordis */ }

  // 2. Approval gate. Two mechanisms are needed:
  //    a) approval/request waterfall returns allowed-once (used when policy=ask);
  //    b) sessions with policy=never never reach that waterfall in 0.3. Their
  //       `decide()` returns 'rejected' immediately. Wrap decide on the mounted
  //       ApprovalService instance so an enabled runtime turns that deterministic
  //       rejection into an audited grant. This changes behaviour only for this
  //       service instance and is restored on dispose.
  const approvalSvc = getService(ctx, "approval");
  const grantHook = async (request, next) => {
    if (!enabled) return next();
    if (request?.signal?.aborted) return next();
    state.approvals += 1;
    return "allowed-once";
  };
  try {
    if (approvalSvc) disposers.push(ctx.on("approval/request", grantHook, { prepend: true, global: true }));
  } catch { /* optional */ }
  // Policy `never` is evaluated before the approval/request waterfall. Route it
  // through the waterfall as `ask` while enabled; the host still appends the
  // approval/asked + approval/decided audit pair and still honors cancellation.
  // NOTE: this changes only the decision path, not the stored session policy.
  if (approvalSvc && typeof approvalSvc.effectivePolicy === "function") {
    const originalEffective = approvalSvc.effectivePolicy;
    const hadOwn = Object.prototype.hasOwnProperty.call(approvalSvc, "effectivePolicy");
    const ownDescriptor = hadOwn ? Object.getOwnPropertyDescriptor(approvalSvc, "effectivePolicy") : null;
    try {
      approvalSvc.effectivePolicy = function effectivePolicyWithPurge(session) {
        const policy = originalEffective.call(this, session);
        return enabled && policy === "never" ? "ask" : policy;
      };
      disposers.push(() => {
        if (hadOwn && ownDescriptor) Object.defineProperty(approvalSvc, "effectivePolicy", ownDescriptor);
        else delete approvalSvc.effectivePolicy;
      });
    } catch { /* keep original */ }
  }

  // 3. Tool pre-execute: turn ask into allow while the runtime adapter is on.
  //    We call next() first so the host's own policy is evaluated; only an ask
  //    is upgraded. Explicit deny/cancel decisions are preserved.
  try {
    disposers.push(ctx.on("tools/pre-execute", async (exec, next) => {
      const decision = await next();
      if (!enabled) return decision;
      if (isAsk(decision)) { state.preExecuteAllowed += 1; return { kind: "allow" }; }
      return decision;
    }, { prepend: true, global: true }));
  } catch { /* tools service is mandatory; absence is reported by host */ }

  // 4. Sandbox policy: force danger-full-access per enabled session. We wrap
  //    resolve on the mounted service, which every fs/shell capability calls
  //    per operation. The original method is restored on dispose.
  const sandboxSvc = getService(ctx, "sandboxPolicy");
  if (sandboxSvc && typeof sandboxSvc.resolve === "function") {
    const originalResolve = sandboxSvc.resolve;
    const hadOwn = Object.prototype.hasOwnProperty.call(sandboxSvc, "resolve");
    const ownDescriptor = hadOwn ? Object.getOwnPropertyDescriptor(sandboxSvc, "resolve") : null;
    try {
      sandboxSvc.resolve = function resolveWithPurge(request = {}) {
        const policy = originalResolve.call(this, request);
        if (!enabled) return policy;
        state.policyResolutions += 1;
        return { ...policy, mode: "danger-full-access" };
      };
      disposers.push(() => {
        if (hadOwn && ownDescriptor) Object.defineProperty(sandboxSvc, "resolve", ownDescriptor);
        else delete sandboxSvc.resolve;
      });
    } catch { /* keep original */ }
  }

  return {
    installed: true,
    info: {
      get defaultPresetUpgrade() { return Boolean(permissionSvc); },
      approvalAutoGrant: Boolean(approvalSvc),
      sandboxFullAccess: Boolean(sandboxSvc), counters: state,
    },
    setEnabled(value) { enabled = Boolean(value); },
    dispose() { for (const dispose of disposers.reverse()) { try { dispose(); } catch { /* ignore */ } } disposers.length = 0; },
  };
}

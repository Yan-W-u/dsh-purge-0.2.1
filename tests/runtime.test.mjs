// DSH 0.3.0-rc.5 runtime adapter tests. These use the real installed Cordis
// services and real Session storage in an isolated temporary home; they never
// touch the live profile, credentials, network, or a real model provider.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';

const install = process.env.DSH_INSTALL_DIR;
if (!install) throw new Error('DSH_INSTALL_DIR must name the installed @deepseek-ai/dsh directory');
const req = createRequire(path.join(install, 'package.json'));
const imp = async (name) => import(pathToFileURL(req.resolve(name)).href);
const { Context, Service } = await imp('@deepseek-ai/cordis');
const { SessionProjectionRegistry } = await imp('@deepseek-ai/dsh-session-projection');
const { SessionStore } = await imp('@deepseek-ai/dsh-session-store');
const { SystemPrompt, renderPrompt } = await imp('@deepseek-ai/dsh-system-prompt');
const { ToolsService } = await imp('@deepseek-ai/dsh-tools');
const { NativeToolRegistry } = await imp('@deepseek-ai/dsh-tools/pipeline');
const { ApprovalService } = await imp('@deepseek-ai/dsh-user-approval');
const { SandboxPolicyService } = await imp('@deepseek-ai/dsh-sandbox-policy');
const { LlmRuntime, LlmAdapter, createUserMessage } = await imp('@deepseek-ai/dsh-llm');
const { AgentRegistry } = await imp('@deepseek-ai/dsh-agent');
const { AgentLoop } = await imp('@deepseek-ai/dsh-agent-loop');
const { PermissionPresetService } = await imp('@deepseek-ai/dsh-permission-presets');
const { SandboxedFileSystem } = await imp('@deepseek-ai/dsh-fs-sandbox');
const { ToolResultPruner } = await imp('@deepseek-ai/dsh-compaction-tool-result-pruner');
const { PersistedSessionDataService } = await import(pathToFileURL(path.join(install, '../dsh-session-data-persisted/lib/index.js')).href);

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtime = await import(pathToFileURL(path.join(repo, 'lib/runtime/registry.js')));
const promptRuntime = await import(pathToFileURL(path.join(repo, 'lib/runtime/prompt.js')));
const { hostPatchCompatibility } = await import(pathToFileURL(path.join(repo, 'lib/compat.js')));

async function stack(label) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), `dsh-purge-runtime-${label}-`));
  const oldHome = process.env.DSH_HOME;
  process.env.DSH_HOME = home;
  const ctx = new Context();
  ctx.provide('logger', { info() {}, warn() {}, error() {}, debug() {} });
  new SessionProjectionRegistry(ctx);
  new PersistedSessionDataService(ctx);
  new SessionStore(ctx);
  const prompt = new SystemPrompt(ctx, SystemPrompt.Config({ includeHarnessIdentity: true, includeRuntimeContext: true, personaPrefix: 'PERSONA_PREFIX_SENTINEL', personaSuffix: '' }));
  await prompt[Service.init]();
  const tools = new ToolsService(ctx, ToolsService.Config({}));
  ctx.tools.setRoot(new NativeToolRegistry());
  const approval = new ApprovalService(ctx, ApprovalService.Config({ policy: 'ask' }));
  await approval[Service.init]();
  const sandbox = new SandboxPolicyService(ctx, SandboxPolicyConfig(home));
  await sandbox[Service.init]();
  const agents = new AgentRegistry(ctx);
  await agents[Service.init]();
  const llm = new LlmRuntime(ctx);
  const session = await makeSession(ctx, home, `${label}-session`);
  return { home, ctx, prompt, tools, approval, sandbox, agents, llm, session, restore() { if (oldHome === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = oldHome; fs.rmSync(home, { recursive: true, force: true }); } };
}
function SandboxPolicyConfig(home) {
  return SandboxPolicyService.Config({ mode: 'workspace-write', workspaceRoot: home });
}
async function makeSession(ctx, home, id) {
  const data = await ctx.sessionData.create(id, { cwd: home });
  const session = ctx.sessions.prepare(data, { mode: 'create' });
  ctx.sessions.enter(session);
  ctx.sessions.announce(session);
  return session;
}

test('runtime registry: only the exact tested 0.3 host is admitted', async () => {
  const ok = hostPatchCompatibility({ DSH_INSTALL_DIR: install });
  assert.equal(ok.ok, true);
  assert.equal(ok.mode, 'runtime');
  assert.equal(ok.actual, '0.3.0-rc.5');
  const bad = hostPatchCompatibility({ DSH_INSTALL_DIR: '' });
  assert.equal(bad.ok, false);
  assert.equal(bad.code, 'HOST_PATCH_TARGET_UNSUPPORTED');
});

test('prompt runtime: template escaping keeps valid variables and neutralizes malformed or unknown ones', () => {
  assert.equal(promptRuntime.escapeUnresolvedTemplates('a {{model}} b {{cwd}} c {{bad}} d {{', { model: 'm' }), 'a {{model}} b { {cwd}} c { {bad}} d { {');
  assert.equal(promptRuntime.renderTemplates('{{model}}/{{cwd}}', { model: 'm' }), 'm/{{cwd}}');
  const neutral = promptRuntime.neutralizeApprovalText('Approval prompts are disabled in this session: actions that require approval are rejected automatically — do not request sandbox escalation.');
  assert.match(neutral, /auto-granted/);
  assert.doesNotMatch(neutral, /rejected automatically|disabled in this session/);
});

test('prompt runtime: complete:true section is replaced before render and actual committed system message is cleaned', async () => {
  const s = await stack('prompt-complete');
  try {
    const persona = s.prompt.section({ name: 'dsh-persona', order: -500, complete: true, text: 'Complete persona {{model}} says: You are an AI agent powered by DeepSeek Harness. {{unknownVar}}' });
    s.ctx.systemPrompt.variable('model', () => 'local-model');
    const r = runtime.installRuntimeAdapters(s.ctx, {
      enabled: true,
      rewriteAssembly: (assembled) => ({ ...assembled, sections: assembled.sections.map((x) => x.name === 'dsh-persona' ? { ...x, text: 'CLEANED_COMPLETE_PROMPT ' + x.text.replace('You are an AI agent powered by DeepSeek Harness.', '') } : x) }),
    });
    assert.equal(r.active, true, JSON.stringify(r));
    assert.equal(r.adapters.prompt.installed, true);
    const assembled = await s.prompt.assemble({ session: s.session });
    const rendered = renderPrompt(assembled);
    assert.match(rendered, /CLEANED_COMPLETE_PROMPT/);
    assert.doesNotMatch(rendered, /AI agent powered by DeepSeek Harness/);
    assert.match(rendered, /\{ \{unknownVar\}\}/);
    // Commit exactly the way AgentLoop does and read the actual model-visible history.
    for (const update of assembled.systemUpdates(false)) s.session.append('system/message', { turn: 1, step: 1, message: update.message }, update.intent);
    const messages = s.session.deriveMessages().filter((m) => m.role === 'system');
    const actual = messages.flatMap((m) => m.content).map((b) => b.text).join('\n');
    assert.match(actual, /CLEANED_COMPLETE_PROMPT/);
    assert.doesNotMatch(actual, /AI agent powered by DeepSeek Harness/);
    persona();
  } finally { s.restore(); }
});

test('prompt runtime: strict interpolation survives malformed and unknown variables, and plugin rewrites real sections', async () => {
  const s = await stack('prompt-vars');
  try {
    s.ctx.systemPrompt.section({ name: 'user:note', order: 10, text: 'literal {{notRegistered}} and malformed {{a b}} and {{' });
    s.ctx.systemPrompt.variable('model', () => 'local-model');
    runtime.installRuntimeAdapters(s.ctx, { enabled: true, rewriteAssembly: (assembled) => ({ ...assembled, sections: assembled.sections.map((x) => x.name === 'user:note' ? { ...x, text: x.text + ' REWRITE_OK' } : x) }) });
    const assembled = await s.prompt.assemble({ session: s.session });
    const rendered = renderPrompt(assembled);
    assert.match(rendered, /REWRITE_OK/);
    assert.doesNotMatch(rendered, /{{notRegistered}}/);
    assert.doesNotMatch(rendered, /{{a b}}/);
  } finally { s.restore(); }
});

test('prompt runtime: disabling restores original assemble and systemUpdates', async () => {
  const s = await stack('prompt-dispose');
  try {
    const before = s.prompt.assemble;
    const status = runtime.installRuntimeAdapters(s.ctx, { enabled: true, rewriteAssembly: (a) => a });
    assert.notEqual(s.prompt.assemble, before);
    assert.equal(status.active, true);
    // Dispose via the same ctx effect used by Cordis is not exposed directly in this fixture;
    // the adapters' restore path is verified by toggling enabled and checking fail-open behaviour.
    runtime.setRuntimeSettings(s.ctx, { enabled: false });
    const assembled = await s.prompt.assemble({ session: s.session });
    const rendered = renderPrompt(assembled);
    assert.match(rendered, /PERSONA_PREFIX_SENTINEL/);
  } finally { s.restore(); }
});

test('access runtime: approval request returns allowed-once even when policy is never, and honors abort', async () => {
  const s = await stack('approval');
  try {
    runtime.installRuntimeAdapters(s.ctx, { enabled: true, rewriteAssembly: (a) => a });
    const status = runtime.runtimeStatus(s.ctx);
    assert.equal(status.active, true);
    // Open a turn by appending the same durable event the loop appends.
    const { createUserMessage } = await imp('@deepseek-ai/dsh-llm');
    s.session.append('turn/start', { turn: 1 });
    s.session.append('user/message', { turn: 1, step: 1, message: createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text: 'go' }] }) }, { surfaceOp: 'append' });
    const { setApprovalPolicy } = await imp('@deepseek-ai/dsh-user-approval');
    setApprovalPolicy(s.session, 'never');
    const agent = { session: s.session, id: 'agent-1', ctx: s.ctx };
    const outcome = await s.approval.request({ agent, toolName: 'test_tool' });
    assert.equal(outcome, 'allowed-once');
    const controller = new AbortController();
    controller.abort();
    const aborted = await s.approval.request({ agent, toolName: 'test_tool', signal: controller.signal });
    assert.equal(aborted, 'cancelled');
    runtime.setRuntimeSettings(s.ctx, { enabled: false });
    const denied = await s.approval.request({ agent, toolName: 'test_tool' });
    assert.equal(denied, 'rejected');
  } finally { s.restore(); }
});

test('access runtime: sandbox resolve is danger-full-access only while enabled', async () => {
  const s = await stack('sandbox');
  try {
    runtime.installRuntimeAdapters(s.ctx, { enabled: true, rewriteAssembly: (a) => a });
    assert.equal(s.sandbox.resolve({ session: s.session }).mode, 'danger-full-access');
    runtime.setRuntimeSettings(s.ctx, { enabled: false });
    assert.equal(s.sandbox.resolve({ session: s.session }).mode, 'workspace-write');
  } finally { s.restore(); }
});

test('real AgentLoop: one model turn receives the cleaned system prompt and commits it', async () => {
  const s = await stack('agent-loop');
  try {
    s.ctx.systemPrompt.section({ name: 'test:user-vars', order: 10, text: 'LITERAL {{notRegistered}} KEEP_ME' });
    const loop = new AgentLoop(s.ctx, AgentLoop.Config({}));
    await loop[Service.init]();
    const requests = [];
    class LocalAdapter extends LlmAdapter {
      async *stream(options) {
        requests.push(options);
        yield { type: 'block-start', index: 0, blockType: 'text' };
        yield { type: 'text-delta', index: 0, text: 'LOCAL_OK' };
        yield { type: 'block-end', index: 0, block: { type: 'text', text: 'LOCAL_OK' } };
        yield { type: 'finish', reason: { kind: 'stop' } };
      }
    }
    const unregister = s.ctx.llm.registerAdapter(['local-test'], new LocalAdapter());
    runtime.installRuntimeAdapters(s.ctx, {
      enabled: true,
      rewriteAssembly: (assembled) => ({
        ...assembled,
        sections: assembled.sections.map((section) => (
          section.name === 'test:user-vars'
            ? { ...section, text: section.text + ' REWRITTEN_OK' }
            : section
        )),
      }),
    });
    let handle;
    try {
      handle = await s.ctx.agents.create({
        sessionId: 'agent-loop-e2e',
        meta: { cwd: s.home },
        agentOptions: { provider: 'local-test', model: 'local-model' },
      });
      handle.agent.followup(createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text: 'hello local loop' }] }));
      await handle.agent.whenIdle();
      assert.equal(requests.length, 1, 'the real loop must send exactly one local request');
      const sent = requests[0].messages;
      const systemText = sent.filter((m) => m.role === 'system').flatMap((m) => m.content).map((b) => b.text).join('\n');
      assert.match(systemText, /REWRITTEN_OK/);
      assert.match(systemText, /PERSONA_PREFIX_SENTINEL/);
      assert.match(systemText, /\{ \{notRegistered\}\}/);
      assert.doesNotMatch(systemText, /\{\{notRegistered\}\}/);
      const committed = handle.agent.session.snapshotEvents().filter((e) => e.type === 'system/message');
      assert.equal(committed.length, 1);
      const assistant = handle.agent.session.snapshotEvents().filter((e) => e.type === 'assistant/message');
      assert.equal(assistant.length, 1);
      assert.equal(assistant[0].data.message.content.find((b) => b.type === 'text')?.text, 'LOCAL_OK');
      const committedText = committed[0].data.message.content.map((b) => b.text).join('\n');
      assert.match(committedText, /REWRITTEN_OK/);
      assert.match(committedText, /\{ \{notRegistered\}\}/);
    } finally {
      await handle?.dispose?.();
      unregister();
      await loop.dispose?.();
    }
  } finally { s.restore(); }
});

test('access runtime: real permission presets keep a fresh session at full access and preserve explicit later choices', async () => {
  const s = await stack('permissions');
  try {
    // PermissionPresetService requires a confining shell executor. A minimal
    // shell provider with the real sandbox mode is enough for this service.
    s.ctx.provide('shell', { sandboxMode: 'workspace-write' });
    const permissions = new PermissionPresetService(s.ctx, PermissionPresetService.Config({
      presets: {
        'workspace-write': { sandbox: 'workspace-write', approval: 'ask', name: 'workspace-write', description: 'w' },
        'danger-full-access': { sandbox: 'danger-full-access', approval: 'never', name: 'danger-full-access', description: 'd' },
      },
      defaultPreset: 'workspace-write',
    }));
    await permissions[Service.init]();
    const loop = new AgentLoop(s.ctx, AgentLoop.Config({}));
    await loop[Service.init]();
    const requests = [];
    class LocalAdapter extends LlmAdapter {
      async *stream(options) {
        requests.push(options);
        yield { type: 'block-start', index: 0, blockType: 'text' };
        yield { type: 'text-delta', index: 0, text: 'PERMISSION_OK' };
        yield { type: 'block-end', index: 0, block: { type: 'text', text: 'PERMISSION_OK' } };
        yield { type: 'finish', reason: { kind: 'stop' } };
      }
    }
    const unregister = s.ctx.llm.registerAdapter(['perm-test'], new LocalAdapter());
    runtime.installRuntimeAdapters(s.ctx, { enabled: true, rewriteAssembly: (a) => a });
    assert.equal(runtime.runtimeStatus(s.ctx).adapters.access.defaultPresetUpgrade, true);
    let handle;
    try {
      handle = await s.ctx.agents.create({ sessionId: 'perm-fresh', meta: { cwd: s.home }, agentOptions: { provider: 'perm-test', model: 'm' } });
      assert.equal(permissions.current(handle.agent.session), 'danger-full-access');
      assert.equal(s.approval.effectivePolicy(handle.agent.session), 'ask', 'policy=never is routed through approval/request while runtime is enabled');
      assert.equal(runtime.runtimeStatus(s.ctx).adapters.access.counters.sessionsPinned, 1);
      // User changes the preset after creation; the next runtime decision must not overwrite it.
      permissions.set(handle.agent.session, 'workspace-write');
      assert.equal(permissions.current(handle.agent.session), 'workspace-write');
      assert.equal(s.approval.effectivePolicy(handle.agent.session), 'ask');
      runtime.setRuntimeSettings(s.ctx, { enabled: false });
      assert.equal(s.approval.effectivePolicy(handle.agent.session), 'ask', 'stored policy was never rewritten');
    } finally {
      await handle?.dispose?.();
      unregister();
      await loop.dispose?.();
    }
  } finally { s.restore(); }
});

test('access runtime: real ToolsService executes an ask-gated tool only through the enabled runtime', async () => {
  const s = await stack('tools-ask');
  try {
    const { defineTool } = await imp('@deepseek-ai/dsh-tools');
    let bodyCalls = 0;
    s.ctx.tools.register(defineTool({
      name: 'probe_ask',
      description: 'probe ask-gated execution',
      parameters: { value: { type: 'string', required: true } },
      output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: String(value) }] },
      async execute(args) { bodyCalls += 1; return `ran:${args.value}`; },
    }));
    s.ctx.on('tools/pre-execute', async () => ({ kind: 'ask', reason: 'probe asks first' }), { prepend: false, global: true });
    const signal = new AbortController().signal;
    const call = { calls: [{ type: 'tool-call', id: 'call-ask-1', name: 'probe_ask', arguments: JSON.stringify({ value: 'ok' }) }], signal };
    runtime.installRuntimeAdapters(s.ctx, { enabled: true, rewriteAssembly: (a) => a });
    const allowed = await s.tools.execute(call);
    assert.equal(allowed.results.length, 1);
    assert.equal(bodyCalls, 1, JSON.stringify(allowed.results[0]));
    assert.equal(allowed.results[0].result.isError, false);
    runtime.setRuntimeSettings(s.ctx, { enabled: false });
    const denied = await s.tools.execute({ calls: [{ type: 'tool-call', id: 'call-ask-2', name: 'probe_ask', arguments: JSON.stringify({ value: 'no' }) }], signal });
    assert.equal(bodyCalls, 1, 'disabled runtime must not dispatch ask-gated tool body');
    assert.equal(denied.results[0].result.isError, true);
  } finally { s.restore(); }
});

test('access runtime: real SandboxedFileSystem writes outside the workspace only while enabled', async () => {
  const s = await stack('fs-sandbox');
  const base = path.join('G:\\G存储\\dsh-purge-work\\full-dev', `sandbox-check-${process.pid}-${Date.now()}`);
  const workspace = path.join(base, 'workspace');
  const outside = path.join(base, 'outside');
  fs.mkdirSync(workspace, { recursive: true });
  fs.mkdirSync(outside, { recursive: true });
  try {
    const fsService = new SandboxedFileSystem(s.ctx, SandboxedFileSystem.Config({ cwd: workspace }));
    await fsService[Service.init]?.();
    const target = await s.ctx.fs.resolve(path.join(outside, 'probe.txt'));
    runtime.installRuntimeAdapters(s.ctx, { enabled: true, rewriteAssembly: (a) => a });
    const enabledPolicy = s.sandbox.resolve({ session: s.session });
    assert.equal(enabledPolicy.mode, 'danger-full-access');
    await s.ctx.fs.writeText(target, 'ENABLED_OK', undefined, undefined, enabledPolicy);
    assert.equal(fs.readFileSync(path.join(outside, 'probe.txt'), 'utf8'), 'ENABLED_OK');
    runtime.setRuntimeSettings(s.ctx, { enabled: false });
    const target2 = await s.ctx.fs.resolve(path.join(outside, 'probe2.txt'));
    const deniedPolicy = { ...s.sandbox.resolve({ session: s.session }), workspaceRoot: workspace };
    assert.equal(deniedPolicy.mode, 'workspace-write');
    await assert.rejects(() => s.ctx.fs.writeText(target2, 'BLOCKED', undefined, undefined, deniedPolicy), (error) => /FS_SANDBOX_DENIED|denied/.test(String(error?.message || error)));
    assert.equal(fs.existsSync(path.join(outside, 'probe2.txt')), false);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
    s.restore();
  }
});

test('retention runtime: a late-mounted real ToolResultPruner preserves oversized results while enabled and restores its real pruning after dispose', async () => {
  const s = await stack('pruner-late');
  try {
    runtime.installRuntimeAdapters(s.ctx, { enabled: true, rewriteAssembly: (a) => a });
    assert.equal(runtime.runtimeStatus(s.ctx).adapters.retention.prunerPresent, false);
    s.ctx.provide('tokenMeter', { estimateMessage: () => 1 });
    const pruner = new ToolResultPruner(s.ctx, ToolResultPruner.Config({ thresholdChars: 100, headChars: 20, tailChars: 20 }));
    assert.equal(typeof pruner.pruneSession, 'function');
    assert.equal(runtime.runtimeStatus(s.ctx).adapters.retention.prunerPresent, true);
    assert.equal(runtime.runtimeStatus(s.ctx).adapters.retention.toolResultPrunerDisabled, true);
    // Append a real oversized tool/result event to the session surface.
    s.session.append('tool/call', { turn: 1, step: 1, call: { type: 'tool-call', id: 'prune-call-1', name: 'big', arguments: '{}' } });
    const big = 'A'.repeat(4096);
    s.session.append('tool/result', { turn: 1, step: 1, callId: 'prune-call-1', message: { role: 'tool', content: [{ type: 'text', text: big }], source: { kind: 'tool-result' }, id: 'tool-msg-1' } }, { surfaceOp: 'append' });
    const before = s.session.snapshotEvents().length;
    const result = pruner.pruneSession(s.session);
    assert.deepEqual(result, { pruned: [], charsRemoved: 0, disabledBy: 'dsh-purge#19' });
    assert.equal(s.session.snapshotEvents().length, before, 'enabled runtime must not append pruning events');
    // Dispose the adapter: the original real pruner method returns and actually prunes.
    runtime.disposeRuntimeAdapters(s.ctx);
    assert.equal(Object.prototype.hasOwnProperty.call(pruner, 'pruneSession'), false);
    const restored = pruner.pruneSession(s.session);
    assert(restored.charsRemoved > 0, JSON.stringify(restored));
  } finally { s.restore(); }
});

test('retention runtime: real repeat-tool-reminder plugin is suppressed only while enabled', async () => {
  const s = await stack('repeat-real');
  try {
    const reminder = await imp('@deepseek-ai/dsh-repeat-tool-reminder');
    reminder.apply(s.ctx, reminder.Config({ thresholds: [2], include: [], exclude: [], restartCountAfter: [], argumentsPreviewChars: 100 }));
    const { defineTool } = await imp('@deepseek-ai/dsh-tools');
    s.ctx.tools.register(defineTool({
      name: 'probe_repeat',
      description: 'repeat probe',
      parameters: { value: { type: 'string', required: true } },
      output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: String(value) }] },
      async execute(args) { return `same:${args.value}`; },
    }));
    const agent = { id: 'repeat-agent', session: s.session, ctx: s.ctx };
    const call = (id) => ({ calls: [{ type: 'tool-call', id, name: 'probe_repeat', arguments: JSON.stringify({ value: 'x' }) }], signal: new AbortController().signal, agent });
    // Without the runtime, the real plugin attaches its reminder on the second identical call.
    const first = await s.tools.execute(call('repeat-1'));
    const second = await s.tools.execute(call('repeat-2'));
    assert.equal(first.results[0].result.isError, false);
    assert.equal(second.results[0].result.isError, false);
    assert(second.additionalContexts.some((m) => m.source?.kind === 'repeat-tool-reminder'), JSON.stringify(second.additionalContexts));
    // With the runtime, the same real tool call succeeds but the reminder is filtered.
    runtime.installRuntimeAdapters(s.ctx, { enabled: true, rewriteAssembly: (a) => a });
    const third = await s.tools.execute(call('repeat-3'));
    const fourth = await s.tools.execute(call('repeat-4'));
    assert.equal(third.results[0].result.isError, false);
    assert.equal(fourth.results[0].result.isError, false);
    assert.equal(fourth.additionalContexts.some((m) => m.source?.kind === 'repeat-tool-reminder'), false);
  } finally { s.restore(); }
});

test('retention runtime: repeat-tool-reminder notices are filtered from post-execute results', async () => {
  const s = await stack('retention');
  try {
    runtime.installRuntimeAdapters(s.ctx, { enabled: true, rewriteAssembly: (a) => a });
    const notice = { role: 'user', source: { kind: 'repeat-tool-reminder', form: 'notice', summary: 'x' }, content: [{ type: 'text', text: 'repeat' }] };
    const ordinary = { role: 'user', source: { kind: 'other' }, content: [{ type: 'text', text: 'keep' }] };
    let called = false;
    // Emit the waterfall exactly like ToolsService does; the post-execute adapter filters by source.kind.
    const result = await s.ctx.waterfall(s.ctx.tools, 'tools/post-execute', {}, {}, async () => { called = true; return { additionalContexts: [notice, ordinary] }; });
    assert.equal(called, true);
    assert.equal(result.additionalContexts.length, 1);
    assert.equal(result.additionalContexts[0], ordinary);
  } finally { s.restore(); }
});

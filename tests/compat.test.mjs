// Offline contract tests against the installed DSH runtime. No live profile,
// provider credentials, network, desktop restart, or model request is used.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, URL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const install = process.env.DSH_INSTALL_DIR;
if (!install) throw new Error('DSH_INSTALL_DIR must name the installed @deepseek-ai/dsh directory');
const req = createRequire(path.join(install, 'package.json'));
const toolsPkg = req.resolve('@deepseek-ai/dsh-tools');
const { defineTool, ToolsService, parameterSchemaSpecToJsonSchema, validateArgs, validateJsonSchemaValue, ToolArgsError } = await import(pathToFileURL(toolsPkg));
const { NativeToolRegistry } = await import(pathToFileURL(req.resolve('@deepseek-ai/dsh-tools/pipeline')));
const { Context } = await import(pathToFileURL(req.resolve('@deepseek-ai/cordis')));
const { entryListProblem } = await import(pathToFileURL(req.resolve('@deepseek-ai/dsh-agent-preset-registry')));
const { SystemPrompt } = await import(pathToFileURL(req.resolve('@deepseek-ai/dsh-system-prompt')));
const plugin = await import(pathToFileURL(path.join(root, 'lib/redteam/tools.js')));
const { repairCurrentComposition } = await import(pathToFileURL(path.join(root, 'lib/redteam/index.js')));
const { readPresetDefinition, readCompositionRows } = await import(pathToFileURL(path.join(root, 'lib/redteam/preset-composition.js')));
const read = (p) => fs.readFileSync(p, 'utf8');
const tmp = (label) => fs.mkdtempSync(path.join(os.tmpdir(), `dsh-purge-compat-${label}-`));
const json = JSON.parse(read(path.join(root, 'package.json')));
const template = read(path.join(root, 'presets/redteam/agent.cordis.yml'));

test('manifest: explicit prerelease runtime and real Node floor; obsolete client dependency removed', () => {
  assert.equal(json.version, '1.3.0');
  assert.equal(json.engines.dsh, '0.3.0-rc.5');
  assert.equal(json.dshTarget, '0.3.0-rc.5');
  assert.equal(req('@deepseek-ai/dsh/package.json').version, '0.3.0-rc.5');
  assert.equal(json.engines.node, '^24.22.3 || >=26.13.1');
  assert.equal(req('@deepseek-ai/dsh/package.json').engines.node, json.engines.node);
  assert(!json.dsh.client.inject.includes('@deepseek-ai/dsh-client-runtime'));
  assert.deepEqual(json.engines.dsh, '0.3.0-rc.5'); // exact tested target; never a broad wildcard or exemption
  assert.equal(json.distribution.channel, 'github-release');
  assert.equal(json.repository.url, 'git+https://github.com/Yan-W-u/dsh-purge-0.2.1.git');
  assert.equal(json.homepage, 'https://github.com/Yan-W-u/dsh-purge-0.2.1#readme');
  assert.equal(json.bugs.url, 'https://github.com/Yan-W-u/dsh-purge-0.2.1/issues');
  assert.equal(json.dsh.install.preferred, 'tarball');
  assert.equal(typeof json.dsh.install.note, 'string');
  assert(!('tarball' in json.dsh.install) && !('zip' in json.dsh.install) && !('git' in json.dsh.install));
});

test('updater: local 1.3.0 distribution never queries or overwrites from the historical repository', async () => {
  const updater = await import(pathToFileURL(path.join(root, 'lib/update.js')).href);
  assert.equal(updater.isLocalDistribution(), true);
  assert.equal(updater.localVersion(), '1.3.0');
  const checked = await updater.checkUpdate();
  assert.equal(checked.ok, true);
  assert.equal(checked.localDistribution, true);
  assert.equal(checked.hasUpdate, false);
  assert.equal(checked.hasBeta, false);
  assert.deepEqual(checked.versions, []);
  assert.match(checked.error, /GitHub Release/);
  await assert.rejects(() => updater.applyUpdate([], {}), /GitHub Release/);
  await assert.rejects(() => updater.switchChannel('stable'), /GitHub Release/);
  await assert.rejects(() => updater.switchVersion('1.2.1'), /GitHub Release/);
  const auto = await updater.autoUpdateIfNeeded();
  assert.equal(auto.localDistribution, true);
  assert.equal(auto.hasUpdate, false);
  assert.equal(auto.skipped, 'manual-only');
});

test('preset template: valid row list; no retired rows or options; both delegation tools are bounded', () => {
  assert.equal(entryListProblem([{ name: 'example', config: {} }]), undefined);
  assert.equal(entryListProblem([{ name: 'bad', group: true, config: [{ nope: true }] }]).includes('names no plugin'), true);
  const rows = readPresetDefinition('redteam', path.join(root, 'presets/redteam'));
  assert.equal(entryListProblem(rows.plugins), undefined);
  const flat = (xs) => xs.flatMap(x => [x, ...(x.group === true ? flat(x.config) : [])]);
  const all = flat(rows.plugins);
  assert(!all.some(x => x.name === '@deepseek-ai/dsh-tool-subagent-control/list-agents'));
  assert(!all.some(x => x.id === 'workflow-worker-thread'));
  assert.equal(all.filter(x => x.name === '@deepseek-ai/dsh-tool-subagent' && !x.disabled).length, 2);
  const spawn = all.find(x => x.id === 'tool-subagent');
  const fork = all.find(x => x.id === 'tool-subagent-fork');
  for (const key of ['toolFilter', 'backgroundMode', 'modelSelectionSettings']) {
    assert(!Object.hasOwn(spawn.config, key)); assert(!Object.hasOwn(fork.config, key));
  }
  assert.equal(spawn.config.modelSelection, true);
  assert.equal(spawn.config.modelDiscovery, true);
  assert.equal(spawn.config.maxDepth, 1);
  assert.equal(fork.config.maxDepth, 1);
  // Current package exports must actually resolve every enabled bare module.
  const requireProfile = createRequire(path.join(install, 'package.json'));
  for (const r of all.filter(x => x.name.startsWith('@deepseek-ai/') && !x.disabled)) {
    assert.doesNotThrow(() => requireProfile.resolve(r.name), r.name);
  }
  assert.throws(() => requireProfile.resolve('@deepseek-ai/dsh-tool-subagent-control/list-agents'), { code: 'ERR_PACKAGE_PATH_NOT_EXPORTED' });
});

test('preset migration: original rc.3 user config repaired, user data preserved, second pass is a no-op', async () => {
  const custom = [
    '- id: persona', '  name: custom', '  config:', '    prefix: CUSTOM_PERSONA_SENTINEL',
    '- id: tool-subagent-control', "  name: '@deepseek-ai/dsh-tool-subagent-control'", '  disabled: false',
    '- id: tool-subagent-list-agents', "  name: '@deepseek-ai/dsh-tool-subagent-control/list-agents'", '  disabled: false',
    '- id: tool-subagent', "  name: '@deepseek-ai/dsh-tool-subagent'", '  disabled: false', '  config:',
    '    provider: spawn', '    modelSelectionSettings: true', '    backgroundMode: continuable',
    '    maxDepth: 1', '    toolFilter:', '      deny:', '        - subagent_fork', '        - workflow', '        - ralph',
    '- id: tool-subagent-fork', "  name: '@deepseek-ai/dsh-tool-subagent'", '  disabled: false', '  config:',
    '    provider: fork', '    backgroundMode: continuable', '    toolFilter:', '      deny:', '        - workflow',
    '- id: workflow-worker-thread', "  name: '@deepseek-ai/dsh-workflow-worker-thread'", '  disabled: true', '  config:', '    provider: spawn',
    '- id: workflow-ptc', "  name: '@deepseek-ai/dsh-workflow-ptc'", '  config:', '    provider: spawn', '',
  ].join('\n');
  const one = repairCurrentComposition(custom);
  assert.equal(one.changed, true);
  assert(one.text.includes('CUSTOM_PERSONA_SENTINEL'));
  for (const key of ['toolFilter:', 'backgroundMode:', 'modelSelectionSettings:', 'dsh-tool-subagent-control/list-agents', 'workflow-worker-thread']) assert(!one.text.includes(key), key);
  assert.match(one.text, /modelSelection: true/);
  assert.match(one.text, /modelDiscovery: true/);
  for (const retired of ['- id: workflow-ptc', '- id: tool-workflow', '- id: tool-ralph', 'workflowEngine:']) assert(!one.text.includes(retired), retired);
  const rows = readCompositionRows(one.text, root);
  const spawn = rows.find(x => x.id === 'tool-subagent');
  const fork = rows.find(x => x.id === 'tool-subagent-fork');
  assert.deepEqual(spawn.config, { provider: 'spawn', modelSelection: true, modelDiscovery: true, maxDepth: 1 });
  assert.deepEqual(fork.config, { provider: 'fork', maxDepth: 1 });
  assert.deepEqual(spawn.config, rows.find(x => x.id === 'tool-subagent' && x.config.provider === 'spawn').config);
  assert.equal(rows.filter(x => x.name === '@deepseek-ai/dsh-tool-subagent-control').length, 1);
  assert.equal(repairCurrentComposition(one.text).changed, false);
  assert.equal(repairCurrentComposition(one.text).text, one.text);
  assert.equal(repairCurrentComposition(template).changed, false);
  assert(!template.includes('toolFilter:'));
  assert(!template.includes('modelSelectionSettings:'));
  assert(!template.includes('@deepseek-ai/dsh-workflow-worker-thread'));
});

test('tool loader: uses current installation, tolerates absent export and reports candidates on failure', () => {
  const missing = path.join(tmp('no-runtime'), 'dsh');
  fs.mkdirSync(missing, { recursive: true });
  fs.writeFileSync(path.join(missing, 'package.json'), JSON.stringify({ name: '@deepseek-ai/dsh', version: '0.3.0-rc.5' }));
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', `import(${JSON.stringify(pathToFileURL(path.join(root, 'lib/redteam/tools.js')).href)})`], {
    env: { ...process.env, DSH_INSTALL_DIR: missing, DSH_HOME: missing, PATH: '' }, encoding: 'utf8', timeout: 8000,
  });
  assert.notEqual(child.status, 0);
  assert.match(child.stderr, /cannot resolve @deepseek-ai\/dsh-tools from host/);
  assert.match(child.stderr, /candidates:/);
});

async function loadTools(label) {
  const ctx = new Context();
  // Real Cordis DI, not hand-wired fake ctx.tools. Dependencies are declared
  // as services here because a bare Context has no Loader/bootstrap provider.
  ctx.provide('sessionProjections', { register: async () => ({ stateOf: () => [] }) });
  let declarations = () => ({ schemas: [], knownNames: [] });
  ctx.provide('systemPrompt', {
    tools(provider) { declarations = () => provider({ scope: undefined, toolStep: undefined }); return () => {}; },
    section: () => () => {}, context: () => () => {},
  });
  const ts = new ToolsService(ctx, {}); // its base Service registers the live registry on ctx.tools
  // A redteam store is needed only for the engagement tools. Provide a real
  // isolated SQLite store, not a live profile database.
  const storeHome = tmp(label);
  const store = await import(pathToFileURL(path.join(root, 'lib/redteam/store-core.js')));
  const instance = new store.RedteamStore(path.join(storeHome, 'redteam'));
  ctx.provide('redteam', instance);
  const disposer = ctx.plugin(plugin);
  await disposer;
  return { ctx, disposer, instance, home: storeHome, declarations };
}

test('tool registration: actual ToolsService accepts all redteam definitions; registration is reversible', async () => {
  const { ctx, disposer, instance, home } = await loadTools('register');
  try {
    ctx.tools.setRoot(new NativeToolRegistry());
    const entries = ctx.tools.getAll();
    assert(entries.length > 40, `expected redteam tools, got ${entries.length}`);
    for (const def of entries) {
      assert.equal(typeof def.name, 'string');
      assert.equal(def.output.schema.type, 'string');
      assert.equal(typeof def.output.render, 'function');
      const rendered = def.output.render({}, 'probe');
      assert(Array.isArray(rendered) && rendered[0].type === 'text' && rendered[0].text === 'probe', def.name);
    }
    assert(entries.some(x => x.name === 'redteam_agent_slot'));
    assert(entries.some(x => x.name === 'redteam_preflight'));
    const before = entries.length;
    await disposer.dispose();
    assert.equal(ctx.tools.getAll().length, 0, 'the plugin must own and remove every registration');
    assert.equal(before, entries.length);
  } finally { await disposer.dispose?.(); instance.close(); fs.rmSync(home, { recursive: true, force: true }); }
});

test('schema negative case: current defineTool compiles the real subset and validates args and outputs', async () => {
  assert.throws(() => parameterSchemaSpecToJsonSchema({ bad: { type: 'not-a-json-type' } }), /unsupported JSON schema/);
  const badArgs = validateArgs({ value: { type: 'string' } }, { value: 42 });
  assert(badArgs.length > 0);
  assert.match(badArgs[0], /string|type|expected|invalid/i);
  assert.deepEqual(validateArgs({ value: { type: 'string' } }, { value: 'ok' }), []);
  // Registration, not defineTool alone, owns structural rejection.
  assert.throws(() => new NativeToolRegistry().register({ name: 'bad-output', description: 'probe', parameters: {}, output: { schema: { type: 'string' } }, execute: async () => 'x' }), /must declare output/);
  const strictArgs = defineTool({ name: 'args-probe', description: 'probe', parameters: { target: { type: 'string', required: true } }, output: { schema: { type: 'string' }, render: () => [] }, execute: async (a) => a.target });
  assert.equal(strictArgs.parameters.required[0], 'target');
  await assert.rejects(() => strictArgs.execute({}, {}), ToolArgsError);
});

test('installPreset: repairs an existing old preset in place without replacing persona or unrelated rows', async () => {
  const home = tmp('in-place');
  const presetDir = path.join(home, '.agent-presets', 'redteam');
  fs.mkdirSync(presetDir, { recursive: true });
  const custom = [
    '# USER_CUSTOM_COMMENT', '- id: my-own-plugin', '  name: ./my-plugin.mjs', '  config:', '    sentinel: USER_UNRELATED_DATA',
    '- id: persona', '  name: custom', '  config:', '    prefix: USER_PERSONA_KEEP_ME',
    '- id: tool-subagent-list-agents', "  name: '@deepseek-ai/dsh-tool-subagent-control/list-agents'", '  disabled: false',
    '- id: tool-subagent', "  name: '@deepseek-ai/dsh-tool-subagent'", '  disabled: false', '  config:',
    '    provider: spawn', '    modelSelectionSettings: true', '    backgroundMode: continuable', '    maxDepth: 1', '    toolFilter:', '      deny:', '        - workflow',
    '- id: workflow-worker-thread', "  name: '@deepseek-ai/dsh-workflow-worker-thread'", '  disabled: true', '  config:', '    provider: spawn', '',
  ].join('\r\n');
  fs.writeFileSync(path.join(presetDir, 'agent.cordis.yml'), custom);
  const script = [
    'import fs from "node:fs";', 'import path from "node:path";',
    'const root=process.env.REPAIR_ROOT;', 'const home=process.env.DSH_HOME;',
    'const {pathToFileURL}=await import("node:url");',
    'const index=await import(pathToFileURL(path.join(root,"lib/redteam/index.js")).href);',
    'const first=index.installPreset({force:false});',
    'const file=path.join(home,".agent-presets","redteam","agent.cordis.yml");',
    'const after=fs.readFileSync(file,"utf8");',
    'const second=index.installPreset({force:false});',
    'const again=fs.readFileSync(file,"utf8");',
    'console.log(JSON.stringify({first,second,unchanged:after===again,after,hasSkills:fs.existsSync(path.join(home,"redteam","skills"))}));',
  ].join('\n');
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    env: { ...process.env, DSH_HOME: home, USERPROFILE: home, HOME: home, REPAIR_ROOT: root }, encoding: 'utf8', timeout: 15000,
  });
  assert.equal(child.status, 0, child.stderr);
  const result = JSON.parse(child.stdout.trim().split('\n').at(-1));
  try {
    assert.equal(result.first.action, 'repaired');
    assert.match(result.first.repaired, /composition/);
    assert.equal(result.second.action, 'kept');
    assert.equal(result.unchanged, true);
    assert.equal(result.hasSkills, fs.existsSync(path.join(root, 'skills/redteam')));
    for (const sentinel of ['# USER_CUSTOM_COMMENT', 'id: my-own-plugin', 'sentinel: USER_UNRELATED_DATA', 'prefix: USER_PERSONA_KEEP_ME']) assert(result.after.includes(sentinel), sentinel);
    for (const retired of ['tool-subagent-list-agents', 'dsh-tool-subagent-control/list-agents', 'toolFilter:', 'backgroundMode:', 'modelSelectionSettings:', 'workflow-worker-thread', '- id: workflow-ptc', '- id: tool-workflow', '- id: tool-ralph', 'workflowEngine:']) assert(!result.after.includes(retired), retired);
    assert.match(result.after, /modelSelection: true/);
    assert.match(result.after, /modelDiscovery: true/);
    assert.equal(readCompositionRows(result.after, presetDir).find(x => x.id === 'tool-subagent').config.maxDepth, 1);
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test('host mutation gate: 0.3.0-rc.5 uses runtime mode; legacy string patches and unknown versions refuse', async () => {
  const core = await import(pathToFileURL(path.join(root, 'lib/core.js')));
  const real = core.hostPatchCompatibility({ DSH_INSTALL_DIR: install });
  assert.equal(real.ok, true);
  assert.equal(real.mode, 'runtime');
  assert.equal(real.actual, '0.3.0-rc.5');
  assert.equal(real.target, '0.3.0-rc.5');
  assert.equal(real.code, 'HOST_RUNTIME_ADAPTER_VERIFIED');
  assert.equal(real.hostWritten, false);
  assert.equal(real.requiresRestart, false);
  const unknown = core.hostPatchCompatibility({ DSH_INSTALL_DIR: '' });
  assert.equal(unknown.ok, false);
  assert.equal(unknown.code, 'HOST_PATCH_TARGET_UNSUPPORTED');
  const multi = await core.applyPatchesAllHosts([], {});
  assert.deepEqual(multi.hosts, []);
  assert.deepEqual(multi.report, []);
  assert.equal(multi.mode, 'runtime');
  assert.equal(multi.ok, true);
  assert.match(multi.error, /0\.3\.0-rc\.5/);
  assert.equal((await core.applyPatches(install))[0].status, 'blocked');
  assert.equal((await core.revertAll(install)).reverted.length, 0);
  assert.equal((await core.revertAll(install)).errors.length, 0);
  assert.deepEqual(await core.patchAllShims(), { _blocked: 'HOST_RUNTIME_ADAPTER_VERIFIED' });
  assert.deepEqual(await core.revertAllShims(), { _blocked: 'HOST_RUNTIME_ADAPTER_VERIFIED' });
  assert.deepEqual(core.patchWatchedClientBundlesSync(install), []);
  // No host source file may be written by the runtime path.
});

test('real tool-subagent: current Config accepts migrated spawn/fork and rejects the retired keys', async () => {
  const sub = await import(pathToFileURL(req.resolve('@deepseek-ai/dsh-tool-subagent')));
  const spawn = sub.Config({ provider: 'spawn', toolName: 'subagent', modelSelection: true, modelDiscovery: true, maxDepth: 1 });
  assert.equal(spawn.modelSelection, true);
  assert.equal(spawn.modelDiscovery, true);
  assert.equal(spawn.maxDepth, 1);
  // Schema parsing retains unknown keys. Apply (not schema parsing) owns the
  // rejection of retired fields. Also assert a retired setting is not mapped
  // to the live modelSelection/modelDiscovery switches by schema defaults.
  const legacySelection = sub.Config({ provider: 'spawn', modelSelectionSettings: true });
  assert.equal(legacySelection.modelSelection, false);
  assert.equal(legacySelection.modelDiscovery, false);
  // The apply guard rejects even configs that bypass the schema, before it
  // touches providers. The tools fixture's root already supplies systemPrompt.
  const { ctx, disposer, instance, home } = await loadTools('subagent-retired');
  try {
    const control = await import(pathToFileURL(req.resolve('@deepseek-ai/dsh-tool-subagent-control')));
    assert.equal(typeof control.apply, 'function');
    assert.throws(() => sub.apply(ctx, { provider: 'spawn', toolFilter: { deny: ['workflow'] } }), /toolFilter is no longer supported/);
    // backgroundMode is an unknown key, not an apply guard: it is ignored.
    // This fixture has no subagents service, so reaching that lookup proves
    // the removed backgroundMode did not itself reject the row.
    assert.throws(() => sub.apply(ctx, { provider: 'spawn', backgroundMode: 'continuable' }), /getProvider|subagents/);
  } finally { await disposer.dispose?.(); instance.close(); fs.rmSync(home, { recursive: true, force: true }); }
});

test('real native registry: tool schemas are model-visible and include model selection fields', async () => {
  const { ctx, disposer, instance, home, declarations } = await loadTools('native');
  try {
    // Native root with the real public ToolsService. Prompt capture is the
    // public provider contract; the complete SystemPrompt plugin needs
    // sessionProjections and is exercised by the real DSH profile below.
    ctx.tools.setRoot(new NativeToolRegistry());
    const observed = declarations();
    assert(observed, 'ToolsService must subscribe to the prompt tool declaration provider');
    const def = ctx.tools.get('redteam_agent_slot');
    assert(def, 'redteam_agent_slot must be visible from the root registry');
    assert(Array.isArray(def.parameters.required));
    const schemas = observed.schemas;
    assert(schemas.length > 40);
    const names = schemas.map(x => x.name);
    assert(names.includes('redteam_agent_slot'), 'native root must publish registered tools to the prompt provider');
    const slotSchema = schemas.find(x => x.name === 'redteam_agent_slot');
    assert(Array.isArray(slotSchema.parameters.required));
    assert.deepEqual(slotSchema.parameters.required, ['action']);
    assert(slotSchema.parameters.properties.action.enum.includes('acquire'));
  } finally { await disposer.dispose?.(); instance.close(); fs.rmSync(home, { recursive: true, force: true }); }
});

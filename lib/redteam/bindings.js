/**
 * Shared, process-local session -> engagement bindings for the red-team plane.
 *
 * Kept separate from tools.js so prompt assembly (role-section.js) can read the
 * exact same binding without importing the tool registry or its host loader.
 */
const bindings = new Map()
const BINDINGS_CAP = 500

function capMap(m, cap) {
  const origSet = m.set.bind(m)
  m.set = (k, v) => {
    if (!m.has(k) && m.size >= cap) {
      const first = m.keys().next().value
      if (first !== undefined) m.delete(first)
    }
    return origSet(k, v)
  }
}
capMap(bindings, BINDINGS_CAP)

/** One call's session facts (0.3 uses header.parentSession). */
export function sessionInfoOf(exec) {
  const agent = exec && exec.agent
  const session = agent && agent.session
  if (session === undefined || session === null) return {}
  const id = session.id === undefined ? undefined : String(session.id)
  let parentId
  try {
    const header = session.header
    parentId = header && header.parentSession !== undefined && header.parentSession !== null
      ? String(header.parentSession)
      : undefined
  } catch { parentId = undefined }
  return { id, parentId, session }
}

/** Walk header.parentSession to the root; tolerate parents absent from the store. */
export function resolveRootSession(session, ctx) {
  const chain = []
  let cur = session
  let guard = 0
  while (cur !== undefined && cur !== null && guard < 64) {
    const info = sessionInfoOf({ agent: { session: cur } })
    if (info.id === undefined) break
    chain.push(info.id)
    if (info.parentId === undefined || info.parentId === '') break
    let parent
    try {
      const store = cur.store
      parent = store && typeof store.get === 'function' ? store.get(info.parentId) : undefined
    } catch { parent = undefined }
    if (parent === undefined || parent === null) {
      try {
        const sessions = ctx && typeof ctx.get === 'function' ? ctx.get('sessions') : undefined
        parent = sessions && typeof sessions.get === 'function' ? sessions.get(info.parentId) : undefined
      } catch { parent = undefined }
    }
    if (parent === undefined || parent === null) {
      return { rootId: info.parentId, chain: chain.concat([info.parentId]) }
    }
    cur = parent
    guard += 1
  }
  return { rootId: chain.length > 0 ? chain[chain.length - 1] : undefined, chain }
}

/** Root binding key plus the exact session chain. */
export function bindingKeyOf(exec, ctx) {
  const info = sessionInfoOf(exec)
  if (info.id === undefined) return { rootId: undefined, sessionId: undefined, chain: [] }
  const resolved = resolveRootSession(info.session, ctx)
  const rootId = resolved.rootId === undefined ? info.id : resolved.rootId
  return { rootId, sessionId: info.id, chain: resolved.chain }
}

/** Resolve the engagement bound to a session (or any ancestor in its chain). */
export function boundEngagementForSession(session, ctx) {
  if (!session) return ''
  const { rootId, sessionId, chain } = bindingKeyOf({ agent: { session } }, ctx)
  const keys = Array.from(new Set([rootId, sessionId, ...chain].filter(Boolean)))
  for (const key of keys) {
    const bound = bindings.get(key)
    if (typeof bound === 'string' && bound.length > 0) return bound
  }
  return ''
}

export { bindings }

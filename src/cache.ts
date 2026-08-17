/**
 * Stale-while-revalidate over two layers, and one thing that cannot be done.
 *
 * ## The layers
 *
 * 1. **Memory.** Survives a client-side navigation, dies on reload. Answers in
 *    microseconds and is what makes moving between index and post pages feel
 *    instant.
 * 2. **localStorage.** Survives a reload and a new tab. Read once per key, then
 *    promoted into memory.
 *
 * A read returns whatever is cached IMMEDIATELY, even when stale, and kicks off
 * a background refresh when the entry is past its TTL. The component renders
 * old content now and new content a moment later, rather than a spinner in
 * between. That is the whole point: the customer's blog must not show a loading
 * state on a page the visitor has already seen.
 *
 * ## The thing that cannot be done
 *
 * The obvious design is to read the `ETag` off each response, store it, and send
 * it back as `If-None-Match` so the origin can answer 304. **That does not work
 * from a customer's site, and the failure is silent.**
 *
 * Measured against the live Supabase Storage CDN on 17 Aug 2026, from a
 * cross-origin request:
 *
 *   Access-Control-Allow-Origin      *
 *   Access-Control-Allow-Headers     if-none-match      (preflight passes)
 *   Access-Control-Expose-Headers    (absent)
 *   conditional GET                  304                (server honours it)
 *
 * So the browser may SEND `If-None-Match` and the server DOES honour it — but
 * `Access-Control-Expose-Headers` does not name `etag`, and a response header
 * that is not exposed is not readable from JavaScript. `response.headers.get(
 * 'etag')` returns `null` cross-origin. Code that stores that null and sends it
 * back next time revalidates nothing, forever, while looking exactly like code
 * that works.
 *
 * So revalidation is delegated to the layer that CAN see the header: the
 * browser's own HTTP cache. A plain `fetch(url)` with the default cache mode
 * revalidates once the object's `max-age` (60s, set per-object by Credlyst)
 * expires, sends `If-None-Match` itself, and serves its stored body on a 304.
 * Those 304s are real and visible in the network tab; they are simply not
 * visible to us. Two consequences for anyone changing this file:
 *
 *   - **Never pass `cache: 'no-store'`.** It disables exactly the mechanism
 *     being relied on and turns every revalidation into a full download.
 *   - **Never branch on a read ETag.** It is null in the only environment that
 *     matters.
 *
 * To answer "did this actually change?" without the header, entries carry a hash
 * of the body computed here. Cheap, works cross-origin, and is what
 * `onChange` fires on.
 */

export interface CacheEntry<T> {
  value: T
  /** ms since epoch when this was stored. */
  storedAt: number
  /** Hash of the serialised body — our stand-in for an unreadable ETag. */
  digest: string
}

const memory = new Map<string, CacheEntry<unknown>>()

const STORAGE_PREFIX = 'credlyst:blog:'

/**
 * FNV-1a, 32-bit.
 *
 * Not cryptographic and does not need to be: it answers "are these the same
 * bytes I already have?" for content that only Credlyst can write. Chosen over
 * `crypto.subtle.digest` because that is async and would turn every cache read
 * into a promise, and over a length check because two edits of the same length
 * are not unusual.
 */
export function digestOf(serialised: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < serialised.length; i += 1) {
    hash ^= serialised.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(36)
}

function storage(): Storage | null {
  // Absent during SSR, and throws rather than returning null in a Safari
  // private window, so both are handled the same way: no persistent layer,
  // memory still works.
  try {
    if (typeof globalThis === 'undefined') return null
    const candidate = (globalThis as { localStorage?: Storage }).localStorage
    if (!candidate) return null
    // Touch it — presence is not the same as usability.
    const probe = `${STORAGE_PREFIX}__probe__`
    candidate.setItem(probe, '1')
    candidate.removeItem(probe)
    return candidate
  } catch {
    return null
  }
}

export function readCache<T>(key: string): CacheEntry<T> | null {
  const inMemory = memory.get(key)
  if (inMemory) return inMemory as CacheEntry<T>

  const store = storage()
  if (!store) return null

  try {
    const raw = store.getItem(STORAGE_PREFIX + key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CacheEntry<T>
    if (!parsed || typeof parsed.storedAt !== 'number') return null
    memory.set(key, parsed as CacheEntry<unknown>)
    return parsed
  } catch {
    // Corrupt entry, or a shape written by an older version of this package.
    // Dropping it is always safe — the network is the source of truth.
    return null
  }
}

export function writeCache<T>(key: string, value: T, serialised: string): CacheEntry<T> {
  const entry: CacheEntry<T> = {
    value,
    storedAt: Date.now(),
    digest: digestOf(serialised),
  }
  memory.set(key, entry as CacheEntry<unknown>)

  const store = storage()
  if (store) {
    try {
      store.setItem(STORAGE_PREFIX + key, JSON.stringify(entry))
    } catch {
      // Quota exceeded. The memory layer still works and the network still
      // works, so a full localStorage degrades the experience by exactly one
      // page reload. Not worth evicting someone else's data over.
    }
  }
  return entry
}

export function isStale(entry: CacheEntry<unknown>, ttlMs: number, now = Date.now()): boolean {
  return now - entry.storedAt >= ttlMs
}

/** Drop everything this package has cached. Exported for tests and for tooling. */
export function clearCredlystCache(): void {
  memory.clear()
  const store = storage()
  if (!store) return
  try {
    const keys: string[] = []
    for (let i = 0; i < store.length; i += 1) {
      const key = store.key(i)
      if (key?.startsWith(STORAGE_PREFIX)) keys.push(key)
    }
    for (const key of keys) store.removeItem(key)
  } catch {
    // Nothing to do; the memory layer is already cleared.
  }
}

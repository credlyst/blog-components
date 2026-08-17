/**
 * Fetching snapshots.
 *
 * Plain async functions with no React in sight, for two reasons: a TanStack
 * Start route loader calls them directly on the server so crawler-visible HTML
 * contains the content, and the hooks in ./hooks call the same functions on the
 * client. One code path, two callers — the alternative is a server fetch and a
 * client fetch that quietly disagree about, say, how a 410 is handled.
 */

import {
  indexUrl,
  postUrl,
  taxonomyUrl,
  type CredlystConfig,
} from './config'
import { digestOf, readCache, writeCache } from './cache'
import type {
  CredlystIndex,
  CredlystPostResult,
  CredlystTaxonomy,
} from './types'

export class CredlystFetchError extends Error {
  readonly status: number
  readonly url: string
  constructor(message: string, status: number, url: string) {
    super(message)
    this.name = 'CredlystFetchError'
    this.status = status
    this.url = url
  }
}

/** Thrown when a slug has no object at all — as opposed to a retracted one. */
export class CredlystNotFoundError extends CredlystFetchError {
  constructor(url: string) {
    super('No snapshot at this path', 404, url)
    this.name = 'CredlystNotFoundError'
  }
}

interface FetchOptions {
  signal?: AbortSignal
  /** Injected in tests. Defaults to the global. */
  fetchImpl?: typeof fetch
}

async function fetchJson<T>(url: string, options: FetchOptions = {}): Promise<{ value: T; serialised: string }> {
  const impl = options.fetchImpl ?? fetch

  // No `cache` option, deliberately. The default mode is what lets the browser's
  // own HTTP cache revalidate with If-None-Match and serve its stored body on a
  // 304 — see the header of cache.ts for why that job cannot be done here.
  const response = await impl(url, { signal: options.signal })

  if (response.status === 404 || response.status === 400) {
    // Supabase Storage answers 400, not 404, for an object that is not there.
    // Both mean the same thing to a reader.
    throw new CredlystNotFoundError(url)
  }
  if (!response.ok) {
    throw new CredlystFetchError(`Snapshot request failed (${response.status})`, response.status, url)
  }

  const serialised = await response.text()
  try {
    return { value: JSON.parse(serialised) as T, serialised }
  } catch {
    throw new CredlystFetchError('Snapshot was not valid JSON', response.status, url)
  }
}

/**
 * Fetch, and record it in the cache.
 *
 * Returns the digest alongside the value so a caller can tell a real change
 * from a re-fetch of identical bytes — the substitute for an ETag comparison
 * that cross-origin CORS makes impossible.
 */
export async function fetchAndCache<T>(
  key: string,
  url: string,
  options: FetchOptions = {},
): Promise<{ value: T; digest: string; changed: boolean }> {
  const previous = readCache<T>(key)
  const { value, serialised } = await fetchJson<T>(url, options)
  const digest = digestOf(serialised)
  writeCache(key, value, serialised)
  return { value, digest, changed: previous?.digest !== digest }
}

export function indexCacheKey(config: CredlystConfig, page: number): string {
  return `${config.siteKey}:index:${page}`
}

export function postCacheKey(config: CredlystConfig, slug: string): string {
  return `${config.siteKey}:post:${slug}`
}

export function taxonomyCacheKey(config: CredlystConfig): string {
  return `${config.siteKey}:taxonomy`
}

/**
 * One page of the blog index.
 *
 * Safe to call from a TanStack route loader. A page number past the end throws
 * `CredlystNotFoundError` rather than returning an empty page, because "page 9
 * of a 3-page blog" is a bad URL, not an empty result.
 */
export async function fetchCredlystIndex(
  config: CredlystConfig,
  page = 1,
  options: FetchOptions = {},
): Promise<CredlystIndex> {
  const { value } = await fetchAndCache<CredlystIndex>(
    indexCacheKey(config, page),
    indexUrl(config, page),
    options,
  )
  return value
}

/**
 * One post.
 *
 * Resolves to a 410 marker rather than throwing when the post has been
 * retracted — that is a state to render, not an error. Use `isGone()` from
 * ./types to discriminate. A slug that never existed still throws
 * `CredlystNotFoundError`.
 */
export async function fetchCredlystPost(
  config: CredlystConfig,
  slug: string,
  options: FetchOptions = {},
): Promise<CredlystPostResult> {
  const { value } = await fetchAndCache<CredlystPostResult>(
    postCacheKey(config, slug),
    postUrl(config, slug),
    options,
  )
  return value
}

export async function fetchCredlystTaxonomy(
  config: CredlystConfig,
  options: FetchOptions = {},
): Promise<CredlystTaxonomy> {
  const { value } = await fetchAndCache<CredlystTaxonomy>(
    taxonomyCacheKey(config),
    taxonomyUrl(config),
    options,
  )
  return value
}

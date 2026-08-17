/**
 * The three hooks a site actually calls.
 *
 * Each is a thin binding of `useSnapshot` to one snapshot family: the key, the
 * URL and the type. Deliberately separate rather than one `useCredlyst(kind)` —
 * three names that each return one shape read better at the call site, and
 * TypeScript can discriminate them without a generic parameter the caller has
 * to supply.
 */

import {
  indexUrl,
  postUrl,
  resolveTtl,
  taxonomyUrl,
  type CredlystConfig,
} from '../config'
import { indexCacheKey, postCacheKey, taxonomyCacheKey } from '../client'
import type { CredlystIndex, CredlystPostResult, CredlystTaxonomy } from '../types'
import { useSnapshot, type SnapshotState } from './useSnapshot'

export { useSnapshot } from './useSnapshot'
export type { SnapshotState, SnapshotStatus } from './useSnapshot'

export interface UseCredlystIndexOptions {
  page?: number
  /** From a TanStack route loader. Skips the initial fetch. */
  initialData?: CredlystIndex | null
}

export function useCredlystIndex(
  config: CredlystConfig,
  options: UseCredlystIndexOptions = {},
): SnapshotState<CredlystIndex> {
  const page = options.page ?? 1
  return useSnapshot<CredlystIndex>({
    cacheKey: indexCacheKey(config, page),
    url: indexUrl(config, page),
    ttlMs: resolveTtl(config),
    initialData: options.initialData ?? null,
  })
}

export interface UseCredlystPostOptions {
  initialData?: CredlystPostResult | null
}

/**
 * One post, or its 410 marker.
 *
 * A null or empty `slug` disables the hook rather than fetching a nonsense URL —
 * a route renders before its params resolve often enough that this is the
 * difference between a working component and a 400 on every mount.
 */
export function useCredlystPost(
  config: CredlystConfig,
  slug: string | null | undefined,
  options: UseCredlystPostOptions = {},
): SnapshotState<CredlystPostResult> {
  const usable = typeof slug === 'string' && slug.length > 0 ? slug : null
  return useSnapshot<CredlystPostResult>({
    cacheKey: usable ? postCacheKey(config, usable) : null,
    url: usable ? postUrl(config, usable) : null,
    ttlMs: resolveTtl(config),
    initialData: options.initialData ?? null,
  })
}

export interface UseCredlystTaxonomyOptions {
  initialData?: CredlystTaxonomy | null
}

export function useCredlystTaxonomy(
  config: CredlystConfig,
  options: UseCredlystTaxonomyOptions = {},
): SnapshotState<CredlystTaxonomy> {
  return useSnapshot<CredlystTaxonomy>({
    cacheKey: taxonomyCacheKey(config),
    url: taxonomyUrl(config),
    ttlMs: resolveTtl(config),
    initialData: options.initialData ?? null,
  })
}

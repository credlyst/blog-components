/**
 * The one hook the three public hooks are made of.
 *
 * Stale-while-revalidate, expressed as a state machine a component can render
 * without branching on five booleans:
 *
 *   nothing cached   -> status 'loading', data null
 *   cached and fresh -> status 'success', data present, no network call
 *   cached and stale -> status 'success', data present, `isValidating` true,
 *                       network call in flight
 *   network failed   -> status 'error' ONLY if there was nothing to show;
 *                       otherwise the stale data stays and `error` is set
 *
 * That last rule is the important one. A blog that has been rendering fine for a
 * week should not go blank because one revalidation timed out. Cached content
 * plus a quiet error beats an error page.
 *
 * SSR: `initialData` is how a TanStack route loader hands its result in. When
 * present, the first render is a hydrated success with no fetch and no flash —
 * the loader already paid for it, and re-fetching on mount would waste a request
 * and briefly blank the content the crawler just read.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { isStale, readCache } from '../cache'
import { fetchAndCache } from '../client'

export type SnapshotStatus = 'loading' | 'success' | 'error'

export interface SnapshotState<T> {
  data: T | null
  status: SnapshotStatus
  error: Error | null
  /** A background refresh is in flight over data that is already rendered. */
  isValidating: boolean
  /** Force a refresh, ignoring the TTL. */
  refresh: () => Promise<void>
}

export interface UseSnapshotOptions<T> {
  /** Null disables the hook — used when a route has no slug yet. */
  cacheKey: string | null
  url: string | null
  ttlMs: number
  /** From an SSR route loader. Skips the initial fetch entirely. */
  initialData?: T | null
  /** Fires when a refresh brings back genuinely different bytes. */
  onChange?: (value: T) => void
}

export function useSnapshot<T>(options: UseSnapshotOptions<T>): SnapshotState<T> {
  const { cacheKey, url, ttlMs, initialData } = options

  // Read synchronously during the first render rather than in an effect. An
  // effect would render one empty frame first, which on a cached page is a
  // visible flash of a loading state for content the browser already has.
  const [state, setState] = useState<{ data: T | null; status: SnapshotStatus; error: Error | null }>(
    () => {
      if (initialData) return { data: initialData, status: 'success', error: null }
      if (!cacheKey) return { data: null, status: 'loading', error: null }
      const cached = readCache<T>(cacheKey)
      return cached
        ? { data: cached.value, status: 'success', error: null }
        : { data: null, status: 'loading', error: null }
    },
  )
  const [isValidating, setIsValidating] = useState(false)

  // Held in a ref so `load` does not change identity when they do — otherwise
  // the effect below re-runs on every render that produces a new callback.
  const onChangeRef = useRef(options.onChange)
  onChangeRef.current = options.onChange

  const mountedRef = useRef(true)
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const load = useCallback(
    async (signal?: AbortSignal) => {
      if (!cacheKey || !url) return
      setIsValidating(true)
      try {
        const { value, changed } = await fetchAndCache<T>(cacheKey, url, { signal })
        if (!mountedRef.current || signal?.aborted) return
        setState({ data: value, status: 'success', error: null })
        if (changed) onChangeRef.current?.(value)
      } catch (thrown) {
        if (!mountedRef.current || signal?.aborted) return
        const error = thrown instanceof Error ? thrown : new Error('Snapshot request failed')
        setState(previous =>
          // Keep whatever is on screen. Only a failure with nothing cached is an
          // error state a reader should see.
          previous.data
            ? { ...previous, error }
            : { data: null, status: 'error', error },
        )
      } finally {
        if (mountedRef.current) setIsValidating(false)
      }
    },
    [cacheKey, url],
  )

  useEffect(() => {
    if (!cacheKey || !url) return
    // Handed in by a loader: already current, nothing to do until the TTL
    // expires on a later navigation.
    if (initialData) return

    const cached = readCache<T>(cacheKey)
    if (cached && !isStale(cached, ttlMs)) return

    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [cacheKey, url, ttlMs, initialData, load])

  const refresh = useCallback(async () => {
    await load()
  }, [load])

  return { ...state, isValidating, refresh }
}

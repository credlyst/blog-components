/**
 * The cache, and the constraint that shaped it.
 *
 * The design note worth pinning here: revalidation is NOT done by reading an
 * ETag and sending If-None-Match, because `Access-Control-Expose-Headers` is
 * absent on the Supabase Storage CDN and a cross-origin response's ETag is
 * therefore unreadable from JavaScript. The last test in this file is the guard
 * against someone "fixing" that later and shipping code that revalidates
 * nothing while looking like it does.
 */

import { describe, expect, it, vi } from 'vitest'
import { clearCredlystCache, digestOf, isStale, readCache, writeCache } from '../src/cache'
import { fetchAndCache, CredlystNotFoundError, CredlystFetchError } from '../src/client'

describe('digest', () => {
  it('is stable for identical bytes and different for changed ones', () => {
    expect(digestOf('{"a":1}')).toBe(digestOf('{"a":1}'))
    expect(digestOf('{"a":1}')).not.toBe(digestOf('{"a":2}'))
  })

  it('distinguishes same-length payloads', () => {
    // A length check would call these equal, and two edits of the same length
    // are not unusual in prose.
    expect(digestOf('{"title":"aaaa"}')).not.toBe(digestOf('{"title":"bbbb"}'))
  })
})

describe('layers', () => {
  it('reads back from memory', () => {
    writeCache('k', { hello: 'world' }, '{"hello":"world"}')
    expect(readCache<{ hello: string }>('k')?.value).toEqual({ hello: 'world' })
  })

  it('survives a memory clear by falling back to localStorage', () => {
    writeCache('k', { hello: 'world' }, '{"hello":"world"}')
    // Simulate a page reload: memory is gone, localStorage is not.
    const persisted = localStorage.getItem('credlyst:blog:k')
    clearCredlystCache()
    localStorage.setItem('credlyst:blog:k', persisted!)

    expect(readCache<{ hello: string }>('k')?.value).toEqual({ hello: 'world' })
  })

  it('drops a corrupt entry rather than throwing', () => {
    // The network is always the source of truth, so an unreadable cache entry
    // costs one fetch and nothing else.
    localStorage.setItem('credlyst:blog:k', 'not json at all')
    expect(readCache('k')).toBeNull()
  })

  it('survives localStorage being unavailable', () => {
    // Safari private browsing throws on setItem rather than returning.
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    expect(() => writeCache('k', { a: 1 }, '{"a":1}')).not.toThrow()
    spy.mockRestore()
  })

  it('measures staleness against the TTL', () => {
    const entry = { value: 1, storedAt: 1_000, digest: 'x' }
    expect(isStale(entry, 5_000, 4_000)).toBe(false)
    expect(isStale(entry, 5_000, 6_000)).toBe(true)
  })
})

describe('fetchAndCache', () => {
  const okResponse = (body: unknown) =>
    ({
      ok: true,
      status: 200,
      text: async () => JSON.stringify(body),
      headers: new Headers(),
    }) as unknown as Response

  it('reports whether the bytes actually changed', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(okResponse({ n: 1 }))
      .mockResolvedValueOnce(okResponse({ n: 1 }))
      .mockResolvedValueOnce(okResponse({ n: 2 }))

    const first = await fetchAndCache('k', 'https://x/index.json', { fetchImpl })
    const second = await fetchAndCache('k', 'https://x/index.json', { fetchImpl })
    const third = await fetchAndCache('k', 'https://x/index.json', { fetchImpl })

    expect(first.changed).toBe(true) // nothing cached before
    expect(second.changed).toBe(false) // identical bytes
    expect(third.changed).toBe(true) // genuinely different
  })

  it('treats a 400 as not-found, because that is what Storage answers', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue({
      ok: false,
      status: 400,
      text: async () => 'nope',
      headers: new Headers(),
    } as unknown as Response)

    await expect(fetchAndCache('k', 'https://x/missing.json', { fetchImpl })).rejects.toBeInstanceOf(
      CredlystNotFoundError,
    )
  })

  it('surfaces a server error as a fetch error, not a not-found', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue({
      ok: false,
      status: 503,
      text: async () => '',
      headers: new Headers(),
    } as unknown as Response)

    const error = await fetchAndCache('k', 'https://x/index.json', { fetchImpl }).catch(e => e)
    expect(error).toBeInstanceOf(CredlystFetchError)
    expect(error).not.toBeInstanceOf(CredlystNotFoundError)
    expect(error.status).toBe(503)
  })

  it('rejects a non-JSON body rather than caching garbage', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => '<html>404</html>',
      headers: new Headers(),
    } as unknown as Response)

    await expect(fetchAndCache('k', 'https://x/index.json', { fetchImpl })).rejects.toThrow(
      /not valid JSON/,
    )
    expect(readCache('k')).toBeNull()
  })
})

describe('in-flight deduplication', () => {
  it('shares one request between concurrent callers for the same key', async () => {
    // The pattern that found this: a page calls useCredlystPost for its SEO
    // head and passes the result into <BlogPost initialData>, which calls the
    // same hook again. Two instances, one key, cold cache — two requests for
    // identical bytes on every first load, measured on a real deployment.
    let resolve!: (r: Response) => void
    const fetchImpl = vi.fn<typeof fetch>().mockReturnValue(
      new Promise<Response>(r => {
        resolve = r
      }),
    )

    const a = fetchAndCache('k', 'https://x/index.json', { fetchImpl })
    const b = fetchAndCache('k', 'https://x/index.json', { fetchImpl })

    resolve({
      ok: true,
      status: 200,
      text: async () => '{"n":1}',
      headers: new Headers(),
    } as unknown as Response)

    const [first, second] = await Promise.all([a, b])

    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(first.value).toEqual({ n: 1 })
    expect(second.value).toEqual({ n: 1 })
    // One fetch, one answer about whether the bytes moved.
    expect(first.changed).toBe(second.changed)
  })

  it('does not coalesce across different keys', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => '{"n":1}',
      headers: new Headers(),
    } as unknown as Response)

    await Promise.all([
      fetchAndCache('a', 'https://x/a.json', { fetchImpl }),
      fetchAndCache('b', 'https://x/b.json', { fetchImpl }),
    ])

    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('releases the key after a failure, so a blip does not pin an error', async () => {
    // Without the finally, a rejected promise would stay in the map and every
    // later call for that key would replay the same failure forever.
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => '{"n":2}',
        headers: new Headers(),
      } as unknown as Response)

    await expect(fetchAndCache('k', 'https://x/index.json', { fetchImpl })).rejects.toThrow(
      'network down',
    )

    const retry = await fetchAndCache<{ n: number }>('k', 'https://x/index.json', { fetchImpl })
    expect(retry.value).toEqual({ n: 2 })
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('starts a fresh request once the previous one has settled', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => '{"n":1}',
      headers: new Headers(),
    } as unknown as Response)

    await fetchAndCache('k', 'https://x/index.json', { fetchImpl })
    await fetchAndCache('k', 'https://x/index.json', { fetchImpl })

    // Sequential calls are not concurrent, so they are not coalesced — the
    // cache TTL, not this map, decides whether the second one was necessary.
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })
})

describe('the CORS constraint', () => {
  it('never passes a cache mode that would disable browser revalidation', async () => {
    // `cache: 'no-store'` would turn every refresh into a full download and
    // remove the only mechanism that can revalidate, since JS cannot read the
    // ETag cross-origin. Measured against the live CDN, 17 Aug 2026:
    //   Access-Control-Allow-Headers  if-none-match   (we may SEND it)
    //   Access-Control-Expose-Headers (absent)        (we cannot READ the tag)
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => '{"n":1}',
      headers: new Headers(),
    } as unknown as Response)

    await fetchAndCache('k', 'https://x/index.json', { fetchImpl })

    const init = fetchImpl.mock.calls[0]?.[1] as RequestInit | undefined
    expect(init?.cache).toBeUndefined()
  })

  it('does not depend on being able to read an ETag header', async () => {
    // A cross-origin response exposes no ETag at all. Everything must still work.
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => '{"n":1}',
      headers: new Headers(), // deliberately empty, as CORS leaves it
    } as unknown as Response)

    const result = await fetchAndCache<{ n: number }>('k', 'https://x/index.json', { fetchImpl })
    expect(result.value).toEqual({ n: 1 })
    expect(result.digest).toBeTruthy()
  })
})

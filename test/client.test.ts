/**
 * The loader path.
 *
 * `fetchCredlystIndex` / `fetchCredlystPost` / `fetchCredlystTaxonomy` are what a
 * TanStack Start route loader calls on the server. They are the reason a
 * crawler receives article text instead of an empty shell, so they get direct
 * tests rather than being covered incidentally through the hooks.
 */

import { describe, expect, it, vi } from 'vitest'
import {
  CredlystNotFoundError,
  fetchCredlystIndex,
  fetchCredlystPost,
  fetchCredlystTaxonomy,
  indexCacheKey,
  postCacheKey,
} from '../src/client'
import { indexUrl, pageHref, postHref, postUrl, sitemapUrl, taxonomyUrl } from '../src/config'
import { isGone } from '../src/types'
import { config, goneSnapshot, indexSnapshot, postSnapshot, taxonomySnapshot } from './fixtures/snapshots'

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status < 400,
    status,
    text: async () => JSON.stringify(body),
    headers: new Headers(),
  } as unknown as Response
}

describe('fetchCredlystIndex', () => {
  it('fetches page 1 from index.json', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(indexSnapshot()))
    const result = await fetchCredlystIndex(config, 1, { fetchImpl })

    expect(fetchImpl.mock.calls[0]?.[0]).toBe(`${config.baseUrl}/index.json`)
    expect(result.posts).toHaveLength(1)
  })

  it('fetches later pages from index-N.json', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(indexSnapshot({ page: 3 })))
    await fetchCredlystIndex(config, 3, { fetchImpl })
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(`${config.baseUrl}/index-3.json`)
  })

  it('throws for a page past the end rather than returning an empty one', async () => {
    // "Page 9 of a 3-page blog" is a bad URL, and a route should be able to
    // answer it with a 404 rather than an empty list that looks published.
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({}, 400))
    await expect(fetchCredlystIndex(config, 9, { fetchImpl })).rejects.toBeInstanceOf(
      CredlystNotFoundError,
    )
  })
})

describe('fetchCredlystPost', () => {
  it('fetches the post object for a slug', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(postSnapshot()))
    const result = await fetchCredlystPost(config, 'shipping-snapshots', { fetchImpl })

    expect(fetchImpl.mock.calls[0]?.[0]).toBe(`${config.baseUrl}/posts/shipping-snapshots.json`)
    expect(isGone(result)).toBe(false)
  })

  it('resolves a retracted post instead of throwing', async () => {
    // A 410 marker is a state to render, not an error to catch — a loader that
    // threw here would take the whole route down for a post the author simply
    // unpublished.
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(goneSnapshot()))
    const result = await fetchCredlystPost(config, 'shipping-snapshots', { fetchImpl })

    expect(isGone(result)).toBe(true)
  })

  it('still throws for a slug that never existed', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({}, 400))
    await expect(fetchCredlystPost(config, 'never-written', { fetchImpl })).rejects.toBeInstanceOf(
      CredlystNotFoundError,
    )
  })

  it('encodes the slug into the path', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(postSnapshot()))
    await fetchCredlystPost(config, 'a b', { fetchImpl })
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(`${config.baseUrl}/posts/a%20b.json`)
  })
})

describe('fetchCredlystTaxonomy', () => {
  it('fetches taxonomy.json', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(taxonomySnapshot()))
    const result = await fetchCredlystTaxonomy(config, { fetchImpl })

    expect(fetchImpl.mock.calls[0]?.[0]).toBe(`${config.baseUrl}/taxonomy.json`)
    expect(result.categories).toEqual([{ value: 'authority', count: 2 }])
    expect(result.tags).toEqual([{ value: 'Publishing', count: 2 }])
  })
})

describe('urls and hrefs', () => {
  it('tolerates a trailing slash on baseUrl', () => {
    const withSlash = { ...config, baseUrl: `${config.baseUrl}/` }
    expect(indexUrl(withSlash)).toBe(`${config.baseUrl}/index.json`)
    expect(postUrl(withSlash, 'a')).toBe(`${config.baseUrl}/posts/a.json`)
    expect(taxonomyUrl(withSlash)).toBe(`${config.baseUrl}/taxonomy.json`)
    expect(sitemapUrl(withSlash)).toBe(`${config.baseUrl}/sitemap-blog.xml`)
  })

  it('builds site-side hrefs from basePath', () => {
    expect(postHref(config, { slug: 'a-post' })).toBe('/blog/a-post')
    expect(pageHref(config, 1)).toBe('/blog')
    expect(pageHref(config, 3)).toBe('/blog/page/3')
  })

  it('defaults basePath to /blog', () => {
    const bare = { siteKey: 'k', baseUrl: 'https://x' }
    expect(postHref(bare, { slug: 'a-post' })).toBe('/blog/a-post')
    expect(pageHref(bare, 2)).toBe('/blog/page/2')
  })

  it('honours a custom basePath', () => {
    const custom = { ...config, basePath: '/insights/' }
    expect(postHref(custom, { slug: 'a-post' })).toBe('/insights/a-post')
    expect(pageHref(custom, 2)).toBe('/insights/page/2')
  })
})

describe('cache keys', () => {
  it('are namespaced by site so two blogs on one domain cannot collide', () => {
    const other = { ...config, siteKey: 'another-site' }
    expect(indexCacheKey(config, 1)).not.toBe(indexCacheKey(other, 1))
    expect(postCacheKey(config, 'a')).not.toBe(postCacheKey(other, 'a'))
  })

  it('separate pages and posts from each other', () => {
    expect(indexCacheKey(config, 1)).not.toBe(indexCacheKey(config, 2))
    expect(postCacheKey(config, 'a')).not.toBe(postCacheKey(config, 'b'))
  })
})

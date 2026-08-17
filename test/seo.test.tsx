/**
 * PC-1.4 — the SEO layer.
 *
 * The acceptance criterion is that crawler-fetched HTML contains title, meta
 * description, OG tags, JSON-LD and canonical on both stacks. Here that splits
 * three ways:
 *
 *   - the descriptor carries the right tags (pure, exhaustive)
 *   - `toTanStackHead` shapes it the way a route `head()` must return
 *   - `useCredlystHead` gets it into `document.head` and, critically, takes the
 *     previous page's tags back out
 *
 * The last one is the bug this file exists to prevent. In an SPA, navigating
 * post A → post B without cleanup leaves A's canonical and OG tags in the head
 * alongside B's, and Lovable's crawler prerender — which serialises the DOM
 * after navigation — reads both. The page then claims two canonical URLs, which
 * is worse than claiming none.
 */

import * as React from 'react'
import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { buildArticleJsonLd, buildIndexHead, buildPostHead, metaDescription } from '../src/seo/meta'
import { toTanStackHead, useCredlystHead } from '../src/seo/head'
import { config, indexSnapshot, postSnapshot, teaser } from './fixtures/snapshots'

const post = postSnapshot().post
const seo = { siteUrl: 'https://demo.lovable.app', siteName: 'Acme', twitterHandle: '@acme' }

function find(meta: ReturnType<typeof buildPostHead>['meta'], key: string) {
  return meta.find(t => t.property === key || t.name === key)?.content
}

describe('metaDescription', () => {
  it('passes a short excerpt through', () => {
    expect(metaDescription('Short and sweet.')).toBe('Short and sweet.')
  })

  it('trims to 160 characters on a word boundary', () => {
    // Cut mid-word, a search result looks like a broken page rather than a long
    // one — and 160 is where every major engine truncates anyway.
    const long = 'word '.repeat(60)
    const result = metaDescription(long)!
    expect(result.length).toBeLessThanOrEqual(161)
    expect(result.endsWith('…')).toBe(true)
    expect(result).not.toMatch(/wor…$/)
  })

  it('collapses whitespace', () => {
    expect(metaDescription('  two   words  ')).toBe('two words')
  })

  it('returns null rather than an empty tag', () => {
    expect(metaDescription(null)).toBeNull()
    expect(metaDescription('   ')).toBeNull()
  })
})

describe('post head', () => {
  it('carries title, description, OG, Twitter and canonical', () => {
    const head = buildPostHead(post, config, seo)

    expect(head.title).toBe('Shipping snapshots — Acme')
    expect(find(head.meta, 'description')).toBe('Publishing is the easy half.')
    expect(find(head.meta, 'og:type')).toBe('article')
    expect(find(head.meta, 'og:title')).toBe('Shipping snapshots')
    expect(find(head.meta, 'og:description')).toBe('Publishing is the easy half.')
    expect(find(head.meta, 'og:site_name')).toBe('Acme')
    expect(find(head.meta, 'twitter:site')).toBe('@acme')
    expect(head.links).toContainEqual({
      rel: 'canonical',
      href: 'https://demo.lovable.app/blog/shipping-snapshots',
    })
  })

  it('takes the canonical from the snapshot rather than recomputing it', () => {
    // The whole point of the workspace canonical setting is that the API, the
    // snapshots and these tags agree. A second opinion here is how they stop.
    const elsewhere = { ...post, canonical_url: 'https://credlyst.example/pub/asset-1' }
    const head = buildPostHead(elsewhere, config, seo)
    expect(head.links[0]?.href).toBe('https://credlyst.example/pub/asset-1')
  })

  it('claims a large image card only when there is an image', () => {
    expect(find(buildPostHead(post, config, seo).meta, 'twitter:card')).toBe('summary')

    const withHero = { ...post, hero_image_url: 'https://cdn.example.com/hero.png' }
    const head = buildPostHead(withHero, config, seo)
    expect(find(head.meta, 'twitter:card')).toBe('summary_large_image')
    expect(find(head.meta, 'og:image')).toBe('https://cdn.example.com/hero.png')
  })

  it('makes a relative hero image absolute', () => {
    const relative = { ...post, hero_image_url: '/uploads/hero.png' }
    const head = buildPostHead(relative, config, seo)
    expect(find(head.meta, 'og:image')).toBe('https://demo.lovable.app/uploads/hero.png')
  })

  it('emits article dates, author, section and one tag each', () => {
    const tagged = { ...post, tags: ['Publishing', 'Caching'] }
    const head = buildPostHead(tagged, config, seo)

    expect(find(head.meta, 'article:published_time')).toBe('2026-08-10T00:00:00.000Z')
    expect(find(head.meta, 'article:author')).toBe('Ada Lovelace')
    expect(find(head.meta, 'article:section')).toBe('authority')
    expect(head.meta.filter(t => t.property === 'article:tag')).toHaveLength(2)
  })

  it('omits what it does not know rather than inventing it', () => {
    const bare = {
      ...post,
      excerpt: null,
      hero_image_url: null,
      canonical_url: null,
      author: { display_name: null },
      tags: [],
      category: null,
      language: null,
    }
    const head = buildPostHead(bare, config, {})

    expect(find(head.meta, 'description')).toBeUndefined()
    expect(find(head.meta, 'og:image')).toBeUndefined()
    expect(head.meta.every(t => t.content !== '')).toBe(true)
  })
})

describe('article JSON-LD', () => {
  it('is valid schema.org Article with the fields that are known', () => {
    const data = JSON.parse(buildArticleJsonLd(post, seo))

    expect(data['@context']).toBe('https://schema.org')
    expect(data['@type']).toBe('Article')
    expect(data.headline).toBe('Shipping snapshots')
    expect(data.datePublished).toBe('2026-08-10T00:00:00.000Z')
    expect(data.dateModified).toBe('2026-08-10T00:00:00.000Z')
    expect(data.author).toEqual({ '@type': 'Person', name: 'Ada Lovelace' })
    expect(data.publisher).toEqual({ '@type': 'Organization', name: 'Acme' })
    expect(data.mainEntityOfPage).toEqual({
      '@type': 'WebPage',
      '@id': 'https://demo.lovable.app/blog/shipping-snapshots',
    })
  })

  it('fabricates nothing it was not given', () => {
    // Structured data is a claim about the page. An invented publisher logo or
    // word count passes a validator and lies to a search engine.
    const bare = {
      ...post,
      excerpt: null,
      hero_image_url: null,
      canonical_url: null,
      author: { display_name: null },
      tags: [],
      category: null,
      language: null,
      published_at: null,
      updated_at: null,
    }
    const data = JSON.parse(buildArticleJsonLd(bare, {}))

    expect(Object.keys(data).sort()).toEqual(['@context', '@type', 'headline'])
  })

  it('serialises to something a script tag can hold', () => {
    const json = buildArticleJsonLd(post, seo)
    expect(() => JSON.parse(json)).not.toThrow()
    expect(json).not.toContain('</script')
  })
})

describe('index head', () => {
  it('names the page number so paginated pages are not duplicate titles', () => {
    const head = buildIndexHead(indexSnapshot({ page: 3 }), config, seo)
    expect(head.title).toBe('Blog — page 3 — Acme')
  })

  it('self-canonicalises, and links prev/next when they exist', () => {
    const head = buildIndexHead(
      indexSnapshot({ page: 2, prev_page: 'index.json', next_page: 'index-3.json' }),
      config,
      seo,
    )

    expect(head.links).toContainEqual({
      rel: 'canonical',
      href: 'https://demo.lovable.app/blog/page/2',
    })
    expect(head.links).toContainEqual({ rel: 'prev', href: 'https://demo.lovable.app/blog' })
    expect(head.links).toContainEqual({ rel: 'next', href: 'https://demo.lovable.app/blog/page/3' })
  })

  it('carries no JSON-LD — a list of links is not an Article', () => {
    expect(buildIndexHead(indexSnapshot(), config, seo).jsonLd).toBeNull()
  })
})

describe('toTanStackHead', () => {
  it('puts the title in meta, the way TanStack expects', () => {
    const result = toTanStackHead(buildPostHead(post, config, seo))

    expect(result.meta[0]).toEqual({ title: 'Shipping snapshots — Acme' })
    expect(result.links[0]?.rel).toBe('canonical')
    expect(result.scripts[0]?.type).toBe('application/ld+json')
    expect(JSON.parse(result.scripts[0]!.children)['@type']).toBe('Article')
  })

  it('emits no script when there is no JSON-LD', () => {
    expect(toTanStackHead(buildIndexHead(indexSnapshot(), config, seo)).scripts).toEqual([])
  })
})

describe('useCredlystHead — the legacy Vite path', () => {
  function Harness({ descriptor }: { descriptor: ReturnType<typeof buildPostHead> | null }) {
    useCredlystHead(descriptor)
    return null
  }

  it('writes title, meta, canonical and JSON-LD into document.head', () => {
    render(<Harness descriptor={buildPostHead(post, config, seo)} />)

    expect(document.title).toBe('Shipping snapshots — Acme')
    expect(
      document.head.querySelector('meta[property="og:title"]')?.getAttribute('content'),
    ).toBe('Shipping snapshots')
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://demo.lovable.app/blog/shipping-snapshots',
    )
    const script = document.head.querySelector('script[type="application/ld+json"]')
    expect(JSON.parse(script!.textContent!)['@type']).toBe('Article')
  })

  it('removes the previous page tags on navigation', () => {
    // The bug this whole file exists for: without cleanup, a crawler
    // prerendering after an SPA navigation reads two canonicals.
    const view = render(<Harness descriptor={buildPostHead(post, config, seo)} />)

    const second = { ...post, title: 'A second post', slug: 'a-second-post', canonical_url: null }
    view.rerender(<Harness descriptor={buildPostHead(second, config, seo)} />)

    expect(document.head.querySelectorAll('link[rel="canonical"]')).toHaveLength(1)
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://demo.lovable.app/blog/a-second-post',
    )
    expect(document.head.querySelectorAll('meta[property="og:title"]')).toHaveLength(1)
    expect(document.title).toBe('A second post — Acme')
  })

  it('cleans up entirely on unmount', () => {
    const view = render(<Harness descriptor={buildPostHead(post, config, seo)} />)
    view.unmount()
    expect(document.head.querySelectorAll('[data-credlyst-seo]')).toHaveLength(0)
  })

  it('leaves existing tags alone while loading', () => {
    // Wrong tags beat no tags: one is a mis-titled search result, the other is
    // an untitled one.
    const view = render(<Harness descriptor={buildPostHead(post, config, seo)} />)
    view.rerender(<Harness descriptor={null} />)

    expect(document.head.querySelector('link[rel="canonical"]')).toBeTruthy()
  })

  it('displaces the host site static tags instead of duplicating them', () => {
    // Found on a real deployment (PC-1.6). Every Lovable project scaffolds
    // static og:title / description / og:type in index.html. Appending ours
    // leaves two of each, and a crawler taking the first reads the site's
    // generic marketing values instead of the post's.
    const staticOg = document.createElement('meta')
    staticOg.setAttribute('property', 'og:title')
    staticOg.setAttribute('content', 'CatScat — Revolutionary Cat Training')
    document.head.appendChild(staticOg)

    const staticDesc = document.createElement('meta')
    staticDesc.setAttribute('name', 'description')
    staticDesc.setAttribute('content', 'Transform your cat’s behaviour.')
    document.head.appendChild(staticDesc)

    const view = render(<Harness descriptor={buildPostHead(post, config, seo)} />)

    const ogTitles = [...document.head.querySelectorAll('meta[property="og:title"]')]
    expect(ogTitles).toHaveLength(1)
    expect(ogTitles[0]!.getAttribute('content')).toBe('Shipping snapshots')

    const descriptions = [...document.head.querySelectorAll('meta[name="description"]')]
    expect(descriptions).toHaveLength(1)
    expect(descriptions[0]!.getAttribute('content')).toBe('Publishing is the easy half.')

    // ...and the site gets its own tags back untouched when the blog unmounts.
    view.unmount()
    const restored = [...document.head.querySelectorAll('meta[property="og:title"]')]
    expect(restored).toHaveLength(1)
    expect(restored[0]!.getAttribute('content')).toBe('CatScat — Revolutionary Cat Training')
    expect(document.head.querySelectorAll('meta[name="description"]')).toHaveLength(1)

    staticOg.remove()
    staticDesc.remove()
  })

  it('restores the host title on unmount', () => {
    document.title = 'CatScat'
    const view = render(<Harness descriptor={buildPostHead(post, config, seo)} />)
    expect(document.title).toBe('Shipping snapshots — Acme')
    view.unmount()
    expect(document.title).toBe('CatScat')
  })

  it('leaves unrelated link tags alone', () => {
    // Displacing is only for tags we are actually setting. rel=prev/next and a
    // site's own stylesheet links must survive.
    const stylesheet = document.createElement('link')
    stylesheet.setAttribute('rel', 'stylesheet')
    stylesheet.setAttribute('href', '/site.css')
    document.head.appendChild(stylesheet)

    render(<Harness descriptor={buildPostHead(post, config, seo)} />)
    expect(document.head.querySelector('link[rel="stylesheet"]')).toBeTruthy()
    stylesheet.remove()
  })

  it('never touches head elements it did not write', () => {
    const theirs = document.createElement('meta')
    theirs.setAttribute('name', 'viewport')
    theirs.setAttribute('content', 'width=device-width')
    document.head.appendChild(theirs)

    const view = render(<Harness descriptor={buildPostHead(post, config, seo)} />)
    view.unmount()

    expect(document.head.querySelector('meta[name="viewport"]')).toBeTruthy()
    theirs.remove()
  })
})

describe('the shape the sitemap is built from', () => {
  it('matches what Credlyst puts in the teaser', () => {
    // Credlyst builds sitemap-blog.xml from `updated_at` and the slug. If either
    // stopped being present on a teaser the sitemap would silently empty out, so
    // this pins the contract from the consuming side.
    const t = teaser()
    expect(t.slug).toBeTruthy()
    expect(t.updated_at).toBeTruthy()
  })
})

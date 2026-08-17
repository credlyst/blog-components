/**
 * The tags a crawler needs, computed once and consumed two ways.
 *
 * TanStack Start wants a `head()` returning `{ meta, links, scripts }`. A legacy
 * Vite SPA has no such hook and must write into `document.head` imperatively.
 * Both are driven from the same builders here, so a change to the OG tags cannot
 * land on one stack and not the other — which is exactly the failure mode that
 * makes SEO bugs so hard to spot: the stack you test looks fine.
 *
 * Nothing here touches the DOM. `./head.ts` does.
 */

import type { CredlystConfig } from '../config'
import { postHref } from '../config'
import type { CredlystIndex, CredlystPost } from '../types'

export interface MetaTag {
  /** One of these two is set. `name` for standard/Twitter, `property` for OG. */
  name?: string
  property?: string
  content: string
}

export interface LinkTag {
  rel: string
  href: string
  type?: string
  title?: string
}

export interface HeadDescriptor {
  title: string
  meta: MetaTag[]
  links: LinkTag[]
  /** JSON-LD, already serialised. Empty when there is nothing to say. */
  jsonLd: string | null
}

export interface SeoOptions {
  /** The public origin of the customer's site, e.g. `https://acme.com`. */
  siteUrl?: string | null
  /** Appended to page titles, e.g. `"Acme"` gives `Post title — Acme`. */
  siteName?: string | null
  /** `summary_large_image` when there is a hero, `summary` otherwise. */
  twitterHandle?: string | null
  /** Overrides the post's own canonical. Rarely needed. */
  canonicalUrl?: string | null
}

function absolute(url: string | null | undefined, siteUrl?: string | null): string | null {
  if (!url) return null
  if (/^https?:\/\//i.test(url)) return url
  if (!siteUrl) return null
  return `${siteUrl.replace(/\/+$/, '')}${url.startsWith('/') ? '' : '/'}${url}`
}

function titleWithSite(title: string, siteName?: string | null): string {
  return siteName ? `${title} — ${siteName}` : title
}

/**
 * Meta description.
 *
 * The excerpt, trimmed to 160 characters on a word boundary. 160 is the point
 * past which every major engine truncates, and being cut mid-word in a search
 * result looks like a broken page rather than a long one.
 */
export function metaDescription(excerpt: string | null | undefined): string | null {
  if (!excerpt) return null
  const clean = excerpt.replace(/\s+/g, ' ').trim()
  if (!clean) return null
  if (clean.length <= 160) return clean
  const cut = clean.slice(0, 160)
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > 100 ? cut.slice(0, lastSpace) : cut).replace(/[,;:.\s]+$/, '')}…`
}

/**
 * Head descriptor for a single post.
 *
 * The canonical comes from the snapshot's `canonical_url`, which Credlyst
 * resolved from the workspace's setting. It is NOT recomputed here: the whole
 * point of that setting is that the API, the snapshots and these tags agree, and
 * a second opinion in the package is how they stop agreeing.
 */
export function buildPostHead(
  post: CredlystPost,
  config: CredlystConfig,
  options: SeoOptions = {},
): HeadDescriptor {
  const description = metaDescription(post.excerpt)
  const image = absolute(post.hero_image_url, options.siteUrl)
  const canonical =
    options.canonicalUrl ?? post.canonical_url ?? absolute(postHref(config, post), options.siteUrl)
  const title = titleWithSite(post.title, options.siteName)

  const meta: MetaTag[] = [
    { property: 'og:type', content: 'article' },
    { property: 'og:title', content: post.title },
    // `summary_large_image` only when there is an image to be large. Claiming it
    // without one gives a card with an empty box where the picture should be.
    { name: 'twitter:card', content: image ? 'summary_large_image' : 'summary' },
    { name: 'twitter:title', content: post.title },
  ]

  if (description) {
    meta.push(
      { name: 'description', content: description },
      { property: 'og:description', content: description },
      { name: 'twitter:description', content: description },
    )
  }
  if (image) {
    meta.push(
      { property: 'og:image', content: image },
      { name: 'twitter:image', content: image },
    )
  }
  if (canonical) meta.push({ property: 'og:url', content: canonical })
  if (options.siteName) meta.push({ property: 'og:site_name', content: options.siteName })
  if (options.twitterHandle) meta.push({ name: 'twitter:site', content: options.twitterHandle })
  if (post.published_at) {
    meta.push({ property: 'article:published_time', content: post.published_at })
  }
  if (post.updated_at) {
    meta.push({ property: 'article:modified_time', content: post.updated_at })
  }
  if (post.author.display_name) {
    meta.push({ property: 'article:author', content: post.author.display_name })
  }
  for (const tag of post.tags) meta.push({ property: 'article:tag', content: tag })
  if (post.category) meta.push({ property: 'article:section', content: post.category })
  if (post.language) meta.push({ property: 'og:locale', content: post.language })

  const links: LinkTag[] = canonical ? [{ rel: 'canonical', href: canonical }] : []

  return { title, meta, links, jsonLd: buildArticleJsonLd(post, { ...options, canonical }) }
}

/** Head descriptor for an index page. */
export function buildIndexHead(
  index: CredlystIndex | null,
  config: CredlystConfig,
  options: SeoOptions & { title?: string; description?: string } = {},
): HeadDescriptor {
  const baseTitle = options.title ?? 'Blog'
  // Page 2 onwards says so in the title. Without it, every page of a paginated
  // blog carries an identical title and reads as duplicate content.
  const page = index?.page ?? 1
  const title = titleWithSite(page > 1 ? `${baseTitle} — page ${page}` : baseTitle, options.siteName)
  const description = options.description ?? null

  const meta: MetaTag[] = [
    { property: 'og:type', content: 'website' },
    { property: 'og:title', content: title },
  ]
  if (description) {
    meta.push(
      { name: 'description', content: description },
      { property: 'og:description', content: description },
    )
  }
  if (options.siteName) meta.push({ property: 'og:site_name', content: options.siteName })

  const links: LinkTag[] = []
  const origin = options.siteUrl?.replace(/\/+$/, '')
  if (origin) {
    const basePath = (config.basePath ?? '/blog').replace(/\/+$/, '')
    const self = page > 1 ? `${origin}${basePath}/page/${page}` : `${origin}${basePath}`
    links.push({ rel: 'canonical', href: self })
    // rel=prev/next: Google retired them as an indexing signal in 2019, but
    // Bing still uses them and they cost two lines.
    if (index?.prev_page) {
      links.push({
        rel: 'prev',
        href: page - 1 > 1 ? `${origin}${basePath}/page/${page - 1}` : `${origin}${basePath}`,
      })
    }
    if (index?.next_page) links.push({ rel: 'next', href: `${origin}${basePath}/page/${page + 1}` })
  }

  return { title, meta, links, jsonLd: null }
}

/**
 * `article` JSON-LD.
 *
 * Only fields that are actually known. An `Article` with a fabricated
 * `publisher.logo` or an invented `wordCount` passes a validator and lies to a
 * search engine, which is worse than omitting it — structured data is a claim
 * about the page, not decoration.
 */
export function buildArticleJsonLd(
  post: CredlystPost,
  options: SeoOptions & { canonical?: string | null } = {},
): string {
  const canonical = options.canonical ?? post.canonical_url
  const image = absolute(post.hero_image_url, options.siteUrl)

  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
  }

  if (post.excerpt) data.description = metaDescription(post.excerpt)
  if (image) data.image = [image]
  if (post.published_at) data.datePublished = post.published_at
  if (post.updated_at) data.dateModified = post.updated_at
  if (post.author.display_name) {
    data.author = { '@type': 'Person', name: post.author.display_name }
  }
  if (canonical) {
    data.mainEntityOfPage = { '@type': 'WebPage', '@id': canonical }
    data.url = canonical
  }
  if (options.siteName) {
    data.publisher = { '@type': 'Organization', name: options.siteName }
  }
  if (post.language) data.inLanguage = post.language
  if (post.tags.length > 0) data.keywords = post.tags.join(', ')
  if (post.category) data.articleSection = post.category

  return JSON.stringify(data)
}

/**
 * Configuration, and the URLs derived from it.
 *
 * One object, pasted from the Credlyst channel setup panel. No secrets: the
 * snapshots are published blog posts on a public CDN, and `siteKey` is
 * unguessable but not confidential. Nothing here should ever be put in an
 * environment variable and hidden — doing so only makes the config harder to
 * see without making anything safer.
 */

import type { CredlystTeaser } from './types'

export interface CredlystConfig {
  /** From the Credlyst setup panel. Identifies this site's snapshot prefix. */
  siteKey: string
  /**
   * Everything up to the site prefix, e.g.
   * `https://xyz.supabase.co/storage/v1/object/public/lovable-snapshots/sites/{siteKey}`.
   * Copied from the setup panel rather than assembled here, so a change to
   * Credlyst's storage layout does not require a package release.
   */
  baseUrl: string
  /** Posts per page. Must match the channel's setting or pagination will skip. */
  pageSize?: number
  /** Whether to render the category facet. */
  categoriesEnabled?: boolean
  /**
   * How long a cached snapshot is considered fresh, in milliseconds.
   *
   * This governs when the components re-fetch, NOT how the network revalidates —
   * see cache.ts. Default 5 minutes, matching the spec.
   */
  ttlMs?: number
  /**
   * Where this blog lives on your site, e.g. `/blog`. Used to build post links
   * and the SEO canonical fallback. Trailing slash optional.
   */
  basePath?: string
}

export const DEFAULT_TTL_MS = 5 * 60 * 1000
export const DEFAULT_PAGE_SIZE = 10

export function resolveTtl(config: CredlystConfig): number {
  return config.ttlMs ?? DEFAULT_TTL_MS
}

function trimSlashes(value: string): string {
  return value.replace(/\/+$/, '')
}

/** URL of an index page. Page 1 is `index.json`; later pages are `index-N.json`. */
export function indexUrl(config: CredlystConfig, page = 1): string {
  const file = page <= 1 ? 'index.json' : `index-${page}.json`
  return `${trimSlashes(config.baseUrl)}/${file}`
}

export function postUrl(config: CredlystConfig, slug: string): string {
  return `${trimSlashes(config.baseUrl)}/posts/${encodeURIComponent(slug)}.json`
}

export function taxonomyUrl(config: CredlystConfig): string {
  return `${trimSlashes(config.baseUrl)}/taxonomy.json`
}

export function sitemapUrl(config: CredlystConfig): string {
  return `${trimSlashes(config.baseUrl)}/sitemap-blog.xml`
}

/** Where a post lives on THIS site — the href a teaser links to. */
export function postHref(config: CredlystConfig, teaser: Pick<CredlystTeaser, 'slug'>): string {
  const base = trimSlashes(config.basePath ?? '/blog')
  return `${base}/${teaser.slug ?? ''}`
}

/** Where a given index page lives on THIS site. */
export function pageHref(config: CredlystConfig, page: number): string {
  const base = trimSlashes(config.basePath ?? '/blog')
  return page <= 1 ? base || '/' : `${base}/page/${page}`
}

/**
 * @credlyst/blog — public surface.
 *
 * Everything here is API. Anything not re-exported from this file is an
 * implementation detail and may change in a patch release.
 */

export type {
  CredlystTeaser,
  CredlystPost,
  CredlystPostBody,
  CredlystIndex,
  CredlystPostSnapshot,
  CredlystGoneSnapshot,
  CredlystPostResult,
  CredlystTaxonomy,
  CredlystTaxonomyEntry,
  PublicAuthor,
  PublicStatus,
  SiteStatus,
} from './types'
export { isGone } from './types'

export type { CredlystConfig } from './config'
export {
  DEFAULT_PAGE_SIZE,
  DEFAULT_TTL_MS,
  indexUrl,
  pageHref,
  postHref,
  postUrl,
  sitemapUrl,
  taxonomyUrl,
} from './config'

// Server-safe. Call these from a TanStack Start route loader so the HTML a
// crawler receives already contains the content.
export {
  CredlystFetchError,
  CredlystNotFoundError,
  fetchCredlystIndex,
  fetchCredlystPost,
  fetchCredlystTaxonomy,
} from './client'

export { clearCredlystCache } from './cache'

export {
  useCredlystIndex,
  useCredlystPost,
  useCredlystTaxonomy,
  useSnapshot,
} from './hooks'
export type {
  SnapshotState,
  SnapshotStatus,
  UseCredlystIndexOptions,
  UseCredlystPostOptions,
  UseCredlystTaxonomyOptions,
} from './hooks'

export { BlogIndex } from './components/BlogIndex'
export type { BlogIndexProps } from './components/BlogIndex'
export { BlogPost } from './components/BlogPost'
export type { BlogPostProps } from './components/BlogPost'
export { BlogTeaserGrid } from './components/BlogTeaserGrid'
export type { BlogTeaserGridProps } from './components/BlogTeaserGrid'
export { BlogCard, DefaultLink, formatDate } from './components/BlogCard'
export type { BlogCardProps, LinkComponent, LinkComponentProps } from './components/BlogCard'
export { EmptyState, ErrorState, GoneState, Skeleton, defaultCopy } from './components/states'
export type { StateCopy } from './components/states'

export { CredlystThemeProvider, defaultTheme, useTheme } from './theme'
export type { CredlystTheme } from './theme'

// SEO (PC-1.4). `buildPostHead` / `buildIndexHead` compute the tags;
// `toTanStackHead` feeds a route's head(), `useCredlystHead` writes them into
// document.head on the legacy Vite stack.
export {
  buildArticleJsonLd,
  buildIndexHead,
  buildPostHead,
  metaDescription,
  toTanStackHead,
  useCredlystHead,
} from './seo'
export type { HeadDescriptor, LinkTag, MetaTag, SeoOptions, TanStackHead } from './seo'

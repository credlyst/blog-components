/**
 * The snapshot shapes, as Credlyst writes them.
 *
 * Mirrors two things on the Credlyst side, and must not drift from either:
 *
 *   - the PUBLIC payload shape — `PublicTeaser` and `PublicPost` in
 *     src/lib/content/public-shape.ts, versioned by `shape_version`
 *   - the snapshot ENVELOPE — src/lib/publishing/lovable-snapshots.ts,
 *     versioned separately by `snapshot_version`
 *
 * Two version numbers because they move independently: adding a field to a post
 * is a shape change, renaming `index-2.json` is an envelope change. Both travel
 * inside every object so a component can tell a freshly-written snapshot from
 * one a CDN has been holding.
 *
 * Everything here is a plain interface with no runtime cost. There is no
 * validation layer: the snapshots are written by Credlyst and served from a
 * bucket only Credlyst can write to, so a malformed payload means a Credlyst
 * bug, and failing loudly at the point of use tells you more than a schema error
 * three frames up.
 */

/** The only statuses that ever leave Credlyst. */
export type PublicStatus = 'published' | 'partially_published'

export interface PublicAuthor {
  display_name: string | null
}

/** A post as it appears in a list. */
export interface CredlystTeaser {
  id: string
  slug: string | null
  title: string
  excerpt: string | null
  hero_image_url: string | null
  author: PublicAuthor
  /** Free text, one per post. Defaults to `authority` on the Credlyst side. */
  category: string | null
  /** Curated, many-to-many. Empty array for an untagged post — never null. */
  tags: string[]
  asset_type: string | null
  language: string | null
  status: PublicStatus
  published_at: string | null
  updated_at: string | null
  /**
   * Where search engines should treat this post as living. Follows the
   * workspace's canonical setting: the Credlyst-hosted page, or this site.
   * Render it into a `<link rel="canonical">` rather than computing your own.
   */
  canonical_url: string | null
  shape_version: string
}

export interface CredlystPostBody {
  /**
   * Sanitised at the origin, at publish time, by Credlyst's one renderer.
   * Safe to pass to `dangerouslySetInnerHTML` — that is the whole reason it is
   * sanitised there rather than here, and why this package ships no Markdown
   * renderer and no sanitiser of its own.
   */
  html: string
  markdown: string
  /**
   * `'html+markdown'` — both stored at publish time; these bytes do not move
   * when Credlyst upgrades its renderer.
   * `'markdown'` — a legacy post whose HTML was derived on read.
   */
  stored_format: 'html+markdown' | 'markdown'
}

export interface CredlystPost extends CredlystTeaser {
  body: CredlystPostBody
}

interface SnapshotEnvelope {
  snapshot_version: number
  shape_version: string
  site_key: string
  generated_at: string
}

export type SiteStatus = 'active' | 'disconnected'

export interface CredlystIndex extends SnapshotEnvelope {
  /** `disconnected` means the channel was disconnected in Credlyst. */
  site_status: SiteStatus
  page: number
  page_size: number
  total_posts: number
  /** Always at least 1: an empty blog is one empty page, not zero pages. */
  total_pages: number
  /** Relative filename, e.g. `index-2.json`. Null at the ends. */
  next_page: string | null
  prev_page: string | null
  posts: CredlystTeaser[]
}

export interface CredlystPostSnapshot extends SnapshotEnvelope {
  gone?: false
  post: CredlystPost
}

/**
 * What a retracted post's object contains.
 *
 * Storage answers 200 for any object that exists and 400 for one that does not,
 * so a retraction cannot be a status code. Credlyst REPLACES the post object
 * with this rather than deleting it — a deleted object 400s, which is
 * indistinguishable from a slug that never existed and from a snapshot that
 * failed to write.
 */
export interface CredlystGoneSnapshot extends SnapshotEnvelope {
  gone: true
  status: 410
  slug: string
  reason: 'retracted'
}

export type CredlystPostResult = CredlystPostSnapshot | CredlystGoneSnapshot

export function isGone(result: CredlystPostResult | null | undefined): result is CredlystGoneSnapshot {
  return Boolean(result && (result as CredlystGoneSnapshot).gone === true)
}

export interface CredlystTaxonomyEntry {
  value: string
  count: number
}

export interface CredlystTaxonomy extends SnapshotEnvelope {
  /** Empty when the channel has the category facet switched off. */
  categories: CredlystTaxonomyEntry[]
  tags: CredlystTaxonomyEntry[]
}

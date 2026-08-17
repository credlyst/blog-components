/**
 * One article.
 *
 * ## dangerouslySetInnerHTML, and why it is the right call here
 *
 * `body.html` is inserted directly. That is normally a smell, so the reasoning
 * is worth stating rather than leaving to be rediscovered:
 *
 * The HTML is produced by Credlyst at publish time, through a single renderer
 * whose output is sanitised with a `rehype-sanitize` ALLOWLIST — not a blocklist
 * — and written to a bucket that only Credlyst's service role can write to. The
 * bytes that arrive here are the bytes that were sanitised, and no path exists
 * for a third party to substitute others: the origin is public-read and
 * service-role-write, verified against the live bucket.
 *
 * Sanitising again here would mean shipping a sanitiser in a package whose stated
 * constraint is "zero runtime deps beyond React", and would put a second,
 * necessarily different policy in front of content that has already passed the
 * first. Two policies means the rendered article can differ from the one the
 * author previewed, which is the class of bug PC-0.4 spent a ticket removing.
 *
 * The honest summary: this trusts the origin, and the origin is worth trusting
 * because of who can write to it. If that ever stops being true, this is the
 * line that has to change.
 */

import * as React from 'react'
import { useCallback } from 'react'
import type { CredlystConfig } from '../config'
import { useCredlystPost } from '../hooks'
import { isGone, type CredlystPostResult } from '../types'
import { useTheme, type CredlystTheme } from '../theme'
import { formatDate } from './BlogCard'
import { dropDuplicateLeadingHeading } from '../leading-heading'
import { ErrorState, GoneState, Skeleton, type StateCopy } from './states'

export interface BlogPostProps {
  config: CredlystConfig
  slug: string | null | undefined
  /** From a TanStack route loader — renders without a client fetch. */
  initialData?: CredlystPostResult | null
  theme?: Partial<CredlystTheme>
  copy?: StateCopy
  locale?: string
  /** Rendered above the article body — a breadcrumb, a back link, share buttons. */
  header?: React.ReactNode
  footer?: React.ReactNode
  /**
   * Drop the body's opening `<h1>` when it repeats the post title. Default true.
   *
   * Credlyst articles usually begin with an H1 that IS the headline, and the
   * headline is also rendered above. Left in, every post shows its title twice
   * and the page carries two `<h1>` elements. Set false if your body content
   * genuinely starts with a heading that differs in meaning.
   */
  dedupeLeadingHeading?: boolean
}

export function BlogPost({
  config,
  slug,
  initialData,
  theme: themeOverrides,
  copy,
  locale,
  header,
  footer,
  dedupeLeadingHeading = true,
}: BlogPostProps) {
  const theme = useTheme(themeOverrides)
  const { data, status, error, refresh } = useCredlystPost(config, slug, { initialData })
  const handleRetry = useCallback(() => void refresh(), [refresh])

  if (status === 'loading') return <Skeleton theme={theme} lines={6} />

  // Retracted. A state, not an error: the author unpublished it, and a visitor
  // arriving from an old link is better served by "this was taken down" than by
  // "something went wrong".
  if (isGone(data)) {
    return <GoneState theme={theme} copy={copy?.gone} detail={copy?.goneDetail} />
  }

  if (status === 'error' || !data) {
    return <ErrorState theme={theme} copy={copy?.error} onRetry={handleRetry} />
  }

  const post = data.post
  const published = formatDate(post.published_at, locale)
  const updated = formatDate(post.updated_at, locale)
  const wasUpdated = Boolean(updated && updated !== published)

  return (
    <article className={theme.post}>
      {header}
      <header className={theme.postHeader}>
        <h1 className={theme.postTitle}>{post.title}</h1>
        <div className={theme.postMeta}>
          {post.author.display_name && <span>{post.author.display_name}</span>}
          {post.author.display_name && published && <span aria-hidden="true">·</span>}
          {published && <time dateTime={post.published_at ?? undefined}>{published}</time>}
          {wasUpdated && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Updated <time dateTime={post.updated_at ?? undefined}>{updated}</time>
              </span>
            </>
          )}
        </div>
        {post.tags.length > 0 && (
          <ul className={theme.tagList}>
            {post.tags.map(tag => (
              <li key={tag} className={theme.tag}>
                {tag}
              </li>
            ))}
          </ul>
        )}
      </header>

      {post.hero_image_url && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={post.hero_image_url} alt="" aria-hidden="true" className={theme.postHero} />
      )}

      {/* See the module header. Sanitised once, at the origin, by the same
          renderer that produced the author's preview. */}
      <div
        className={theme.postBody}
        dangerouslySetInnerHTML={{
          __html: dedupeLeadingHeading
            ? dropDuplicateLeadingHeading(post.body.html, post.title)
            : post.body.html,
        }}
      />

      {footer}
    </article>
  )
}

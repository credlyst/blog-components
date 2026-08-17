/**
 * One teaser, rendered.
 *
 * Shared by BlogIndex and BlogTeaserGrid so a post looks the same in a list and
 * in a home-page strip. Exported because a site that wants its own layout
 * usually still wants this card.
 */

import * as React from 'react'
import { postHref, type CredlystConfig } from '../config'
import type { CredlystTeaser } from '../types'
import { useTheme, type CredlystTheme } from '../theme'

export interface LinkComponentProps {
  href: string
  className?: string
  children: React.ReactNode
}

/**
 * How to render a link.
 *
 * Defaults to a plain `<a>`, which works everywhere and costs a full page load
 * on a client-routed site. A TanStack or React Router site passes its own Link
 * component and gets client-side navigation — which is also what makes the
 * memory cache worth having, since a full reload would throw it away.
 */
export type LinkComponent = React.ComponentType<LinkComponentProps>

export const DefaultLink: LinkComponent = ({ href, className, children }) => (
  <a href={href} className={className}>
    {children}
  </a>
)

export interface BlogCardProps {
  config: CredlystConfig
  teaser: CredlystTeaser
  theme?: Partial<CredlystTheme>
  linkComponent?: LinkComponent
  /** Hide the tag chips — useful in a dense home-page grid. */
  showTags?: boolean
  locale?: string
}

export function formatDate(value: string | null, locale?: string): string | null {
  if (!value) return null
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return null
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(parsed)
}

export function BlogCard({
  config,
  teaser,
  theme: themeOverrides,
  linkComponent: Link = DefaultLink,
  showTags = true,
  locale,
}: BlogCardProps) {
  const theme = useTheme(themeOverrides)
  const href = postHref(config, teaser)
  const published = formatDate(teaser.published_at ?? teaser.updated_at, locale)

  return (
    <article className={theme.card}>
      {teaser.hero_image_url && (
        <Link href={href}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={teaser.hero_image_url}
            alt=""
            // Decorative: the headline immediately below carries the meaning, so
            // announcing the image too would just repeat it.
            aria-hidden="true"
            loading="lazy"
            className={theme.cardMedia}
          />
        </Link>
      )}
      <div className={theme.cardBody}>
        <h2 className={theme.cardTitle}>
          <Link href={href}>{teaser.title}</Link>
        </h2>
        {teaser.excerpt && <p className={theme.cardExcerpt}>{teaser.excerpt}</p>}
        <div className={theme.cardMeta}>
          {teaser.author.display_name && <span>{teaser.author.display_name}</span>}
          {teaser.author.display_name && published && <span aria-hidden="true">·</span>}
          {published && (
            <time dateTime={teaser.published_at ?? teaser.updated_at ?? undefined}>{published}</time>
          )}
          {teaser.category && (
            <>
              <span aria-hidden="true">·</span>
              <span>{teaser.category}</span>
            </>
          )}
        </div>
        {showTags && teaser.tags.length > 0 && (
          <ul className={theme.tagList}>
            {teaser.tags.map(tag => (
              <li key={tag} className={theme.tag}>
                {tag}
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  )
}

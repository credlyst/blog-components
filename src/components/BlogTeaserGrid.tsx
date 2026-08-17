/**
 * Latest-N, for a home page.
 *
 * Reads page 1 and slices. Never paginates, never filters, never searches: this
 * is a strip on a page that is mostly about something else, and every control
 * added to it is a control competing with whatever that page is actually for.
 *
 * Renders nothing at all when there are no posts. On a home page an empty state
 * saying "nothing published yet" is worse than the section simply not being
 * there — an empty band with apologetic copy reads as broken.
 */

import * as React from 'react'
import type { CredlystConfig } from '../config'
import { useCredlystIndex } from '../hooks'
import type { CredlystIndex } from '../types'
import { useTheme, type CredlystTheme } from '../theme'
import { BlogCard, DefaultLink, type LinkComponent } from './BlogCard'
import { Skeleton } from './states'

export interface BlogTeaserGridProps {
  config: CredlystConfig
  /** How many to show. Capped by the channel's page size. */
  limit?: number
  initialData?: CredlystIndex | null
  theme?: Partial<CredlystTheme>
  linkComponent?: LinkComponent
  showTags?: boolean
  locale?: string
  /** Rendered above the grid when there is at least one post. */
  heading?: React.ReactNode
}

export function BlogTeaserGrid({
  config,
  limit = 3,
  initialData,
  theme: themeOverrides,
  linkComponent: Link = DefaultLink,
  showTags = false,
  locale,
  heading,
}: BlogTeaserGridProps) {
  const theme = useTheme(themeOverrides)
  const { data, status } = useCredlystIndex(config, { initialData })

  if (status === 'loading') return <Skeleton theme={theme} lines={limit} />

  // An error is silence too, for the same reason: a home page should not carry
  // an error message about a section that is decoration.
  const posts = data?.posts.slice(0, limit) ?? []
  if (posts.length === 0) return null

  return (
    <div className={theme.root}>
      {heading}
      <div className={theme.grid}>
        {posts.map(teaser => (
          <BlogCard
            key={teaser.id}
            config={config}
            teaser={teaser}
            theme={themeOverrides}
            linkComponent={Link}
            showTags={showTags}
            locale={locale}
          />
        ))}
      </div>
    </div>
  )
}

/**
 * The blog index: a page of posts, with pagination, a category/tag filter and
 * a search box.
 *
 * ## Why filtering and search are client-side over one page
 *
 * The snapshots are static JSON on a CDN. There is no query endpoint to ask for
 * "posts tagged X", and building one would put Credlyst's origin back on the
 * render path — the exact thing this connector exists to avoid. So the filter
 * and the search operate on the posts in the page that has been fetched.
 *
 * That is stated plainly rather than hidden, because it is a real limitation: on
 * a blog with more pages than one, searching finds matches on the current page
 * only. `searchScope="all"` fetches every page once and searches the lot — right
 * for a blog of a few dozen posts, wasteful for hundreds, and the caller is the
 * only one who knows which they have.
 */

import * as React from 'react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { pageHref, type CredlystConfig } from '../config'
import { useCredlystIndex } from '../hooks'
import type { CredlystIndex, CredlystTeaser } from '../types'
import { useTheme, type CredlystTheme } from '../theme'
import { BlogCard, DefaultLink, type LinkComponent } from './BlogCard'
import { EmptyState, ErrorState, Skeleton, type StateCopy } from './states'
import { fetchCredlystIndex } from '../client'

export interface BlogIndexProps {
  config: CredlystConfig
  /** 1-based. Drive it from the route so pagination is linkable and indexable. */
  page?: number
  /** From a TanStack route loader — renders without a client fetch. */
  initialData?: CredlystIndex | null
  theme?: Partial<CredlystTheme>
  copy?: StateCopy
  linkComponent?: LinkComponent
  /** Show the category filter. Defaults to the channel's `categoriesEnabled`. */
  showCategoryFilter?: boolean
  showTagFilter?: boolean
  showSearch?: boolean
  /** `page` searches what is loaded; `all` fetches every page once first. */
  searchScope?: 'page' | 'all'
  searchPlaceholder?: string
  locale?: string
}

function matches(teaser: CredlystTeaser, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  return (
    teaser.title.toLowerCase().includes(needle) ||
    (teaser.excerpt ?? '').toLowerCase().includes(needle) ||
    (teaser.category ?? '').toLowerCase().includes(needle) ||
    teaser.tags.some(tag => tag.toLowerCase().includes(needle))
  )
}

export function BlogIndex({
  config,
  page = 1,
  initialData,
  theme: themeOverrides,
  copy,
  linkComponent: Link = DefaultLink,
  showCategoryFilter,
  showTagFilter = false,
  showSearch = true,
  searchScope = 'page',
  searchPlaceholder = 'Search posts',
  locale,
}: BlogIndexProps) {
  const theme = useTheme(themeOverrides)
  const { data, status, error, refresh } = useCredlystIndex(config, { page, initialData })

  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<string | null>(null)
  const [tag, setTag] = useState<string | null>(null)
  const [allPosts, setAllPosts] = useState<CredlystTeaser[] | null>(null)

  // searchScope="all": pull the remaining pages once, on first use, and keep
  // them. Deliberately triggered by a non-empty query rather than on mount —
  // a visitor who never searches should not pay for pages they never see.
  const wantsEveryPage = searchScope === 'all' && query.trim().length > 0
  useEffect(() => {
    if (!wantsEveryPage || allPosts || !data) return
    let cancelled = false
    void (async () => {
      const pages = Array.from({ length: data.total_pages }, (_, i) => i + 1).filter(n => n !== page)
      const rest = await Promise.all(
        pages.map(n => fetchCredlystIndex(config, n).catch(() => null)),
      )
      if (cancelled) return
      setAllPosts([...data.posts, ...rest.filter(Boolean).flatMap(p => p!.posts)])
    })()
    return () => {
      cancelled = true
    }
  }, [wantsEveryPage, allPosts, data, config, page])

  const source = wantsEveryPage && allPosts ? allPosts : (data?.posts ?? [])

  const categories = useMemo(
    () => [...new Set(source.map(p => p.category).filter(Boolean))] as string[],
    [source],
  )
  const tags = useMemo(() => [...new Set(source.flatMap(p => p.tags))], [source])

  const visible = useMemo(
    () =>
      source.filter(
        p =>
          matches(p, query) &&
          (!category || p.category === category) &&
          (!tag || p.tags.includes(tag)),
      ),
    [source, query, category, tag],
  )

  const handleRetry = useCallback(() => void refresh(), [refresh])

  if (status === 'loading') return <Skeleton theme={theme} />
  if (status === 'error' || !data) {
    return <ErrorState theme={theme} copy={copy?.error} onRetry={handleRetry} />
  }

  // The channel was disconnected in Credlyst. Posts still resolve at their own
  // URLs, but there is no list any more — and saying so beats an empty page that
  // looks like a bug.
  if (data.site_status === 'disconnected') {
    return <EmptyState theme={theme} copy={copy?.empty} />
  }

  const wantsCategories = showCategoryFilter ?? config.categoriesEnabled ?? true
  const filtering = (wantsCategories && categories.length > 1) || (showTagFilter && tags.length > 0)

  return (
    <div className={theme.root}>
      {(filtering || showSearch) && (
        <div className={theme.filterBar}>
          {wantsCategories && categories.length > 1 && (
            <>
              <button
                type="button"
                className={category === null ? theme.filterButtonActive : theme.filterButton}
                aria-pressed={category === null}
                onClick={() => setCategory(null)}
              >
                All
              </button>
              {categories.map(value => (
                <button
                  key={value}
                  type="button"
                  className={category === value ? theme.filterButtonActive : theme.filterButton}
                  aria-pressed={category === value}
                  onClick={() => setCategory(category === value ? null : value)}
                >
                  {value}
                </button>
              ))}
            </>
          )}
          {showTagFilter &&
            tags.map(value => (
              <button
                key={value}
                type="button"
                className={tag === value ? theme.filterButtonActive : theme.filterButton}
                aria-pressed={tag === value}
                onClick={() => setTag(tag === value ? null : value)}
              >
                {value}
              </button>
            ))}
          {showSearch && (
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className={theme.searchInput}
            />
          )}
        </div>
      )}

      {visible.length === 0 ? (
        <EmptyState theme={theme} copy={copy?.empty} />
      ) : (
        <div className={theme.list}>
          {visible.map(teaser => (
            <BlogCard
              key={teaser.id}
              config={config}
              teaser={teaser}
              theme={themeOverrides}
              linkComponent={Link}
              locale={locale}
            />
          ))}
        </div>
      )}

      {/* Pagination is hidden while a filter is active: the page numbers describe
          the unfiltered set and would take a visitor somewhere that does not
          match what they asked for. */}
      {data.total_pages > 1 && !query && !category && !tag && (
        <nav className={theme.pagination} aria-label="Pagination">
          {data.prev_page && (
            <Link href={pageHref(config, page - 1)} className={theme.paginationLink}>
              Previous
            </Link>
          )}
          {Array.from({ length: data.total_pages }, (_, i) => i + 1).map(n => (
            <Link
              key={n}
              href={pageHref(config, n)}
              className={n === data.page ? theme.paginationCurrent : theme.paginationLink}
            >
              {String(n)}
            </Link>
          ))}
          {data.next_page && (
            <Link href={pageHref(config, page + 1)} className={theme.paginationLink}>
              Next
            </Link>
          )}
        </nav>
      )}
    </div>
  )
}

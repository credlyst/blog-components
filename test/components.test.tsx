/**
 * The components, rendered.
 *
 * The acceptance criteria this file covers:
 *
 *   - a retracted post shows the 410 state, not a crash
 *   - repeat navigation serves from local cache (no second network call)
 *   - loading and error states exist and say something
 *
 * The two stack-specific criteria — content in first-response HTML on TanStack,
 * the same from a client fetch on legacy Vite — are covered by
 * `test/ssr.test.tsx` (which renders to a string with no fetch at all, the way a
 * route loader does) and by PC-1.6 against real Lovable projects.
 */

import * as React from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { BlogIndex } from '../src/components/BlogIndex'
import { BlogPost } from '../src/components/BlogPost'
import { BlogTeaserGrid } from '../src/components/BlogTeaserGrid'
import {
  config,
  goneSnapshot,
  indexSnapshot,
  postSnapshot,
  teaser,
} from './fixtures/snapshots'

function mockFetchOnce(body: unknown, init: { status?: number } = {}) {
  const impl = vi.fn(async () =>
    ({
      ok: (init.status ?? 200) < 400,
      status: init.status ?? 200,
      text: async () => JSON.stringify(body),
      headers: new Headers(),
    }) as unknown as Response,
  )
  vi.stubGlobal('fetch', impl)
  return impl
}

describe('BlogIndex', () => {
  it('renders posts fetched from the snapshot', async () => {
    mockFetchOnce(indexSnapshot())
    render(<BlogIndex config={config} />)

    expect(await screen.findByText('Shipping snapshots')).toBeTruthy()
    expect(screen.getByText('Ada Lovelace')).toBeTruthy()
  })

  it('renders immediately from initialData with no network call at all', () => {
    // This is the TanStack SSR path: the route loader already fetched, so
    // mounting must not re-fetch and must not flash a loading state over
    // content the crawler has already read.
    const impl = mockFetchOnce(indexSnapshot())
    render(<BlogIndex config={config} initialData={indexSnapshot()} />)

    expect(screen.getByText('Shipping snapshots')).toBeTruthy()
    expect(impl).not.toHaveBeenCalled()
  })

  it('serves a repeat mount from cache without a second request', async () => {
    const impl = mockFetchOnce(indexSnapshot())
    const first = render(<BlogIndex config={config} />)
    await screen.findByText('Shipping snapshots')
    expect(impl).toHaveBeenCalledTimes(1)

    first.unmount()
    render(<BlogIndex config={config} />)

    // Rendered synchronously from the memory layer — this is what makes moving
    // between index and post pages instant.
    expect(screen.getByText('Shipping snapshots')).toBeTruthy()
    expect(impl).toHaveBeenCalledTimes(1)
  })

  it('filters by category without touching the network', async () => {
    mockFetchOnce(
      indexSnapshot({
        posts: [
          teaser({ id: '1', slug: 'a', title: 'Authority piece', category: 'authority' }),
          teaser({ id: '2', slug: 'b', title: 'Opinion piece', category: 'opinion' }),
        ],
      }),
    )
    const { getByRole } = render(<BlogIndex config={config} />)
    await screen.findByText('Authority piece')

    fireEvent.click(getByRole('button', { name: 'opinion' }))

    await waitFor(() => {
      expect(screen.queryByText('Authority piece')).toBeNull()
      expect(screen.getByText('Opinion piece')).toBeTruthy()
    })
  })

  it('searches titles, excerpts, categories and tags', async () => {
    mockFetchOnce(
      indexSnapshot({
        posts: [
          teaser({ id: '1', slug: 'a', title: 'About renditions', tags: [] }),
          teaser({ id: '2', slug: 'b', title: 'Unrelated', tags: ['Caching'] }),
        ],
      }),
    )
    render(<BlogIndex config={config} />)
    await screen.findByText('About renditions')

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'caching' } })

    await waitFor(() => {
      expect(screen.queryByText('About renditions')).toBeNull()
      expect(screen.getByText('Unrelated')).toBeTruthy()
    })
  })

  it('says the blog is empty rather than showing a broken list when disconnected', async () => {
    // The channel was disconnected in Credlyst. Posts still resolve at their own
    // URLs; there is simply no index any more.
    mockFetchOnce(indexSnapshot({ site_status: 'disconnected', posts: [], total_posts: 0 }))
    render(<BlogIndex config={config} />)

    expect(await screen.findByText(/Nothing published here yet/)).toBeTruthy()
  })

  it('shows an error state when there is nothing cached to fall back on', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('network down')
      }),
    )
    render(<BlogIndex config={config} />)

    expect(await screen.findByRole('alert')).toBeTruthy()
  })

  it('keeps rendering cached content when a refresh fails', async () => {
    // A blog that has worked for a week must not go blank because one
    // revalidation timed out.
    const impl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => JSON.stringify(indexSnapshot()),
        headers: new Headers(),
      } as unknown as Response)
      .mockRejectedValue(new Error('network down'))
    vi.stubGlobal('fetch', impl)

    const view = render(<BlogIndex config={config} />)
    await screen.findByText('Shipping snapshots')
    view.unmount()

    // TTL 0 forces the remount to revalidate, and the revalidation fails.
    render(<BlogIndex config={{ ...config, ttlMs: 0 }} />)
    expect(screen.getByText('Shipping snapshots')).toBeTruthy()
    await waitFor(() => expect(impl).toHaveBeenCalledTimes(2))
    expect(screen.getByText('Shipping snapshots')).toBeTruthy()
  })

  it('hides pagination while a filter narrows the list', async () => {
    // The page numbers describe the unfiltered set, so following one would take
    // a visitor somewhere that does not match what they asked for.
    mockFetchOnce(
      indexSnapshot({
        total_pages: 3,
        next_page: 'index-2.json',
        posts: [
          teaser({ id: '1', slug: 'a', title: 'Authority piece', category: 'authority' }),
          teaser({ id: '2', slug: 'b', title: 'Opinion piece', category: 'opinion' }),
        ],
      }),
    )
    const { getByRole } = render(<BlogIndex config={config} />)
    await screen.findByText('Authority piece')
    expect(screen.getByRole('navigation', { name: 'Pagination' })).toBeTruthy()

    fireEvent.click(getByRole('button', { name: 'opinion' }))
    await waitFor(() => expect(screen.queryByRole('navigation', { name: 'Pagination' })).toBeNull())
  })
})

describe('BlogPost', () => {
  it('renders the article body as HTML', async () => {
    mockFetchOnce(postSnapshot())
    const { container } = render(<BlogPost config={config} slug="shipping-snapshots" />)

    await screen.findByRole('heading', { level: 1, name: 'Shipping snapshots' })
    // Sanitised once, at the origin, by the renderer that produced the author's
    // preview — see the module header on BlogPost.
    expect(container.querySelector('p')?.textContent).toContain('Publishing is the easy half')
  })

  it('does not render the headline twice', async () => {
    // Credlyst bodies open with an H1 that is usually the headline, and the
    // headline is rendered above the body as well. Two h1s on a page is bad for
    // a reader and worse for a crawler.
    mockFetchOnce(postSnapshot())
    const { container } = render(<BlogPost config={config} slug="shipping-snapshots" />)

    await screen.findByRole('heading', { level: 1, name: 'Shipping snapshots' })
    expect(container.querySelectorAll('h1')).toHaveLength(1)
  })

  it('keeps the body heading when asked to', async () => {
    mockFetchOnce(postSnapshot())
    const { container } = render(
      <BlogPost config={config} slug="shipping-snapshots" dedupeLeadingHeading={false} />,
    )

    await screen.findAllByText('Shipping snapshots')
    expect(container.querySelectorAll('h1')).toHaveLength(2)
  })

  it('shows the 410 state for a retracted post rather than crashing', async () => {
    mockFetchOnce(goneSnapshot())
    render(<BlogPost config={config} slug="shipping-snapshots" />)

    expect(await screen.findByText('This post is no longer available')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull() // a state, not an error
  })

  it('accepts custom copy for the gone state', async () => {
    mockFetchOnce(goneSnapshot())
    render(
      <BlogPost
        config={config}
        slug="shipping-snapshots"
        copy={{ gone: 'Taken down', goneDetail: 'Ask us about it.' }}
      />,
    )
    expect(await screen.findByText('Taken down')).toBeTruthy()
  })

  it('does not fetch at all without a slug', () => {
    // A route renders before its params resolve often enough that this is the
    // difference between working and a 400 on every mount.
    const impl = mockFetchOnce(postSnapshot())
    render(<BlogPost config={config} slug={undefined} />)
    expect(impl).not.toHaveBeenCalled()
  })

  it('shows an updated date only when it differs from the published one', async () => {
    mockFetchOnce(
      postSnapshot({
        post: {
          ...postSnapshot().post,
          updated_at: '2026-08-14T00:00:00.000Z',
        },
      }),
    )
    render(<BlogPost config={config} slug="shipping-snapshots" locale="en-GB" />)
    expect(await screen.findByText(/Updated/)).toBeTruthy()
  })
})

describe('BlogTeaserGrid', () => {
  it('shows the latest N', async () => {
    mockFetchOnce(
      indexSnapshot({
        posts: [
          teaser({ id: '1', slug: 'a', title: 'One' }),
          teaser({ id: '2', slug: 'b', title: 'Two' }),
          teaser({ id: '3', slug: 'c', title: 'Three' }),
        ],
      }),
    )
    render(<BlogTeaserGrid config={config} limit={2} />)

    expect(await screen.findByText('One')).toBeTruthy()
    expect(screen.getByText('Two')).toBeTruthy()
    expect(screen.queryByText('Three')).toBeNull()
  })

  it('renders nothing rather than an empty state on a home page', async () => {
    // An empty band with apologetic copy reads as broken; absence does not.
    mockFetchOnce(indexSnapshot({ posts: [], total_posts: 0 }))
    const { container } = render(<BlogTeaserGrid config={config} />)

    await waitFor(() => expect(container.textContent).toBe(''))
  })
})

/**
 * The TanStack Start path: content must be in the first response's HTML.
 *
 * `renderToString` with no `fetch` available at all is the honest test. If the
 * components needed a network call to produce markup, this file would throw
 * rather than quietly render a spinner — which is exactly the failure mode that
 * makes a blog invisible to crawlers while looking fine in a browser.
 *
 * The real check on a real Lovable project belongs to PC-1.6; this is the one
 * that fails fast in CI when someone moves a fetch out of the loader.
 */

import * as React from 'react'
import { describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import { BlogIndex } from '../src/components/BlogIndex'
import { BlogPost } from '../src/components/BlogPost'
import { config, goneSnapshot, indexSnapshot, postSnapshot } from './fixtures/snapshots'

/** Nothing may reach the network during a server render. */
function withoutFetch<T>(run: () => T): T {
  const original = globalThis.fetch
  globalThis.fetch = (() => {
    throw new Error('a server render must not fetch — the route loader already did')
  }) as typeof fetch
  try {
    return run()
  } finally {
    globalThis.fetch = original
  }
}

describe('server rendering', () => {
  it('puts index content in the HTML with no fetch available', () => {
    const html = withoutFetch(() =>
      renderToString(<BlogIndex config={config} initialData={indexSnapshot()} />),
    )

    expect(html).toContain('Shipping snapshots')
    expect(html).toContain('Ada Lovelace')
    expect(html).toContain('/blog/shipping-snapshots')
  })

  it('puts the full article body in the HTML', () => {
    const html = withoutFetch(() =>
      renderToString(
        <BlogPost config={config} slug="shipping-snapshots" initialData={postSnapshot()} />,
      ),
    )

    // A crawler must receive the prose, not a shell that fills in later.
    expect(html).toContain('Publishing is the easy half')
    expect(html).toContain('<h1')
  })

  it('renders the 410 state server-side too', () => {
    const html = withoutFetch(() =>
      renderToString(
        <BlogPost config={config} slug="shipping-snapshots" initialData={goneSnapshot()} />,
      ),
    )
    expect(html).toContain('no longer available')
  })

  it('does not touch localStorage during a server render', () => {
    // localStorage does not exist on a server. The cache layer has to notice
    // that rather than throwing halfway through a render.
    const spy = vi.spyOn(Storage.prototype, 'getItem')
    withoutFetch(() => renderToString(<BlogIndex config={config} initialData={indexSnapshot()} />))
    expect(spy).not.toHaveBeenCalled()
  })

  it('renders a loading state rather than throwing when a loader supplied nothing', () => {
    // The legacy Vite path on first paint. It must be a shell, never an
    // exception — an error here takes the whole page down.
    const html = withoutFetch(() => renderToString(<BlogIndex config={config} />))
    expect(html).toContain('aria-busy="true"')
  })
})

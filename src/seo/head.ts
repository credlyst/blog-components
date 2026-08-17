/**
 * Getting the tags into the document, on each stack.
 *
 * ## TanStack Start
 *
 * `toTanStackHead()` converts a descriptor into the `{ meta, links, scripts }`
 * shape a route's `head()` returns. The framework renders it server-side, so the
 * tags are in the first response — which is the entire point on that stack.
 *
 * ## Legacy Vite SPA
 *
 * There is no head hook, so `useCredlystHead()` writes into `document.head`
 * imperatively and cleans up on unmount. Two things make that harder than it
 * looks:
 *
 *   1. **Every tag must be removable.** A visitor navigating from post A to post
 *      B in an SPA would otherwise accumulate A's tags alongside B's, and a
 *      crawler that prerenders after navigation reads both. Every element this
 *      writes carries `data-credlyst-seo`, and the next render removes anything
 *      bearing it before writing.
 *   2. **It must run before the prerender snapshot.** Lovable prerenders for
 *      verified crawlers by loading the page and serialising the DOM. A layout
 *      effect writes during commit, before paint and before that snapshot;
 *      `useEffect` can be late enough to miss it. Hence `useLayoutEffect` on the
 *      client — and `useEffect` on the server, where `useLayoutEffect` warns and
 *      there is no DOM to write to anyway.
 */

import { useEffect, useLayoutEffect, useRef } from 'react'
import type { HeadDescriptor, LinkTag, MetaTag } from './meta'

const MARKER = 'data-credlyst-seo'
/** Marks a host-site tag we have temporarily displaced. */
const DISPLACED = 'data-credlyst-displaced'

/**
 * The selector identifying the host site's version of a tag we are about to write.
 *
 * Found the hard way, on a real deployment (PC-1.6). Every Lovable project
 * scaffolds static `og:title`, `description`, `og:type` and `twitter:card` tags
 * in index.html. Appending ours after them leaves TWO of each in the document,
 * and a crawler that takes the first occurrence reads the site's generic
 * marketing values instead of the post's — so the blog page advertises itself as
 * "CatScat - Revolutionary Cat Training Device" and `og:type: website`.
 *
 * Only the SPA stack is affected: TanStack renders the head server-side and its
 * own head manager dedupes.
 *
 * The original rule here was "never touch an element we did not write", which is
 * still right for anything unrelated — but a competing copy of a tag we are
 * setting is not unrelated. So a conflicting tag is displaced rather than
 * deleted: hidden with an attribute, ignored by the document while our version
 * stands, and put back verbatim on cleanup. Leaving the site's own head exactly
 * as we found it when the blog unmounts.
 */
function conflictSelectorFor(tag: MetaTag): string | null {
  if (tag.property) return `meta[property="${tag.property}"]`
  if (tag.name) return `meta[name="${tag.name}"]`
  return null
}

/** Move the host's copies of a tag out of the document, remembering them. */
function displaceConflicts(selector: string, store: Element[]): void {
  document.head.querySelectorAll(selector).forEach(node => {
    if (node.hasAttribute(MARKER)) return
    node.setAttribute(DISPLACED, '')
    store.push(node)
    node.remove()
  })
}

export interface TanStackHead {
  meta: Array<{ title?: string; name?: string; property?: string; content?: string }>
  links: LinkTag[]
  scripts: Array<{ type: string; children: string }>
}

/**
 * Convert a descriptor into what a TanStack Start route `head()` returns.
 *
 * ```ts
 * export const Route = createFileRoute('/blog/$slug')({
 *   loader: ({ params }) => fetchCredlystPost(config, params.slug),
 *   head: ({ loaderData }) =>
 *     toTanStackHead(buildPostHead(loaderData.post, config, { siteUrl, siteName })),
 * })
 * ```
 */
export function toTanStackHead(descriptor: HeadDescriptor): TanStackHead {
  return {
    // The title goes in `meta` as a `{ title }` entry — that is TanStack's
    // convention, not a mistake.
    meta: [{ title: descriptor.title }, ...descriptor.meta],
    links: descriptor.links,
    scripts: descriptor.jsonLd
      ? [{ type: 'application/ld+json', children: descriptor.jsonLd }]
      : [],
  }
}

/** SSR-safe: `useLayoutEffect` warns on the server and has nothing to do there. */
const useIsomorphicLayoutEffect = typeof document === 'undefined' ? useEffect : useLayoutEffect

function clearPrevious(): void {
  document.head.querySelectorAll(`[${MARKER}]`).forEach(node => node.remove())
}

function applyMeta(tag: MetaTag): void {
  const element = document.createElement('meta')
  if (tag.property) element.setAttribute('property', tag.property)
  if (tag.name) element.setAttribute('name', tag.name)
  element.setAttribute('content', tag.content)
  element.setAttribute(MARKER, '')
  document.head.appendChild(element)
}

function applyLink(tag: LinkTag): void {
  const element = document.createElement('link')
  element.setAttribute('rel', tag.rel)
  element.setAttribute('href', tag.href)
  if (tag.type) element.setAttribute('type', tag.type)
  if (tag.title) element.setAttribute('title', tag.title)
  element.setAttribute(MARKER, '')
  document.head.appendChild(element)
}

/**
 * Write a descriptor into `document.head`. For the legacy Vite stack.
 *
 * A null descriptor is the loading state — the tags are left exactly as they
 * are rather than cleared, so a crawler prerendering mid-load reads the previous
 * page's tags instead of none at all. Wrong tags beat no tags: one is a
 * mis-titled result, the other is an untitled one.
 */
export function useCredlystHead(descriptor: HeadDescriptor | null): void {
  const latest = useRef<HeadDescriptor | null>(null)
  const key = useRef<string>('')

  if (descriptor) {
    latest.current = descriptor
    key.current = JSON.stringify(descriptor)
  }

  // The dependency is the last NON-NULL descriptor, which is subtler than it
  // looks and is the only way to honour "leave the tags alone while loading".
  //
  // React runs the previous effect's cleanup before the next effect body, every
  // time a dependency changes. So keying on the descriptor directly means a
  // transition to null fires `clearPrevious()` and only then decides there is
  // nothing to write — the head is stripped exactly when a crawler prerendering
  // mid-load would read it. Holding the dependency still across a null keeps the
  // effect from re-running at all, and the tags stay where they are.
  const dependency = key.current

  useIsomorphicLayoutEffect(() => {
    const current = latest.current
    if (typeof document === 'undefined' || !current) return

    clearPrevious()
    const descriptor = current

    // Host-site tags we displace for the lifetime of this descriptor, restored
    // in the cleanup below so the site's own head is left as we found it.
    const displaced: Element[] = []
    const originalTitle = document.title

    if (descriptor.title) document.title = descriptor.title
    for (const tag of descriptor.meta) {
      const selector = conflictSelectorFor(tag)
      if (selector) displaceConflicts(selector, displaced)
      applyMeta(tag)
    }
    for (const tag of descriptor.links) {
      // Only `canonical` is displaced. `prev`/`next` and anything else can
      // legitimately coexist with a site's own links, and removing them would be
      // the overreach the original rule guarded against.
      if (tag.rel === 'canonical') displaceConflicts('link[rel="canonical"]', displaced)
      applyLink(tag)
    }

    if (descriptor.jsonLd) {
      const script = document.createElement('script')
      script.type = 'application/ld+json'
      script.textContent = descriptor.jsonLd
      script.setAttribute(MARKER, '')
      document.head.appendChild(script)
    }

    return () => {
      clearPrevious()
      document.title = originalTitle
      for (const node of displaced) {
        node.removeAttribute(DISPLACED)
        document.head.appendChild(node)
      }
    }
    // Keyed on the serialised descriptor rather than the object: it is rebuilt
    // on every render, so an identity comparison would rewrite the entire head
    // on every keystroke in the search box.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dependency])
}

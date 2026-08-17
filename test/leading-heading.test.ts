/**
 * The duplicate-headline trim.
 *
 * Credlyst articles begin with an H1 that is usually the finished headline, and
 * the headline is rendered above the body as well. Without this, every post
 * shows its title twice and the page carries two `<h1>` elements.
 *
 * The rule these tests protect: when in doubt, change nothing. A trim that
 * removes the wrong heading damages the article; one that fires too rarely just
 * leaves a duplicate title, which is what the reader had before.
 */

import { describe, expect, it } from 'vitest'
import { dropDuplicateLeadingHeading } from '../src/leading-heading'

describe('dropDuplicateLeadingHeading', () => {
  it('removes a leading h1 that matches the title', () => {
    const html = '<h1>Shipping snapshots</h1>\n<p>Body.</p>'
    expect(dropDuplicateLeadingHeading(html, 'Shipping snapshots')).toBe('<p>Body.</p>')
  })

  it('ignores case, whitespace and inline markup when comparing', () => {
    const html = '<h1>  Shipping <em>snapshots</em>  </h1><p>Body.</p>'
    expect(dropDuplicateLeadingHeading(html, 'shipping snapshots')).toBe('<p>Body.</p>')
  })

  it('handles an h1 carrying attributes', () => {
    const html = '<h1 id="shipping-snapshots">Shipping snapshots</h1><p>Body.</p>'
    expect(dropDuplicateLeadingHeading(html, 'Shipping snapshots')).toBe('<p>Body.</p>')
  })

  it('compares decoded entities, not raw ones', () => {
    const html = '<h1>Publishing &amp; caching</h1><p>Body.</p>'
    expect(dropDuplicateLeadingHeading(html, 'Publishing & caching')).toBe('<p>Body.</p>')
  })

  it('leaves a heading that says something different', () => {
    const html = '<h1>A different opening</h1><p>Body.</p>'
    expect(dropDuplicateLeadingHeading(html, 'Shipping snapshots')).toBe(html)
  })

  it('leaves a matching h1 that is not the first thing in the body', () => {
    // Removing a heading from the middle of an article would delete a section
    // break the author wrote on purpose.
    const html = '<p>Intro.</p><h1>Shipping snapshots</h1><p>Body.</p>'
    expect(dropDuplicateLeadingHeading(html, 'Shipping snapshots')).toBe(html)
  })

  it('leaves an h2, even when it matches', () => {
    const html = '<h2>Shipping snapshots</h2><p>Body.</p>'
    expect(dropDuplicateLeadingHeading(html, 'Shipping snapshots')).toBe(html)
  })

  it('leaves everything alone for an empty title or body', () => {
    expect(dropDuplicateLeadingHeading('<h1>x</h1>', '')).toBe('<h1>x</h1>')
    expect(dropDuplicateLeadingHeading('', 'x')).toBe('')
  })

  it('does not remove an empty heading', () => {
    // `<h1></h1>` normalises to '' and would otherwise match any title that
    // also normalises to '' — a trim firing on a coincidence of emptiness.
    const html = '<h1></h1><p>Body.</p>'
    expect(dropDuplicateLeadingHeading(html, '')).toBe(html)
  })
})

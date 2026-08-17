/**
 * Dropping a body's leading `<h1>` when it repeats the post title.
 *
 * ## Why this is needed at all
 *
 * Credlyst articles are written in Markdown that starts with an H1, and that H1
 * is usually the finished headline. `assets.title` is often the same string.
 * Render the title as an `<h1>` and then insert the body verbatim and the reader
 * sees the headline twice, with two `<h1>` elements on the page — which is also
 * what a crawler sees.
 *
 * This is a known, deliberately unsettled question on the Credlyst side: the RSS
 * feed prefers the body's first H1 while `/api/v1` returns `assets.title`, and
 * the divergence is recorded in `documentation/public-content-api.md` rather
 * than resolved, because "the same asset appearing under two different names on
 * two public surfaces is a product decision, not a serialiser detail". Until it
 * is decided, this package has to render something sensible, and rendering the
 * headline twice is not it.
 *
 * ## Why a regex, when regexes and HTML are a bad pairing
 *
 * This is not parsing HTML. It matches ONE shape — a leading `<h1>` before any
 * other content — and only removes it when its text equals the title. Anything
 * it does not recognise is left completely alone, so the failure mode is "the
 * duplicate heading stays", never "the article is mangled".
 *
 * A DOM-based version would be more precise and is not available: this runs
 * during server rendering on TanStack Start, where there is no `document`.
 * Reaching for `jsdom` would break the package's zero-runtime-dependency
 * constraint for a cosmetic fix.
 */

const LEADING_H1 = /^\s*<h1\b[^>]*>([\s\S]*?)<\/h1>\s*/i

/** Strip tags and collapse whitespace, so `<em>Hi</em>  there` compares as `hi there`. */
function normalise(value: string): string {
  return value
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(?:39|x27);/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

/**
 * Remove the body's opening `<h1>` if it says the same thing as `title`.
 *
 * Returns the HTML untouched when there is no leading `<h1>`, when its text
 * differs from the title, or when either is empty.
 */
export function dropDuplicateLeadingHeading(html: string, title: string): string {
  if (!html || !title) return html

  const match = LEADING_H1.exec(html)
  if (!match) return html

  const headingText = normalise(match[1] ?? '')
  if (!headingText || headingText !== normalise(title)) return html

  return html.slice(match[0].length)
}

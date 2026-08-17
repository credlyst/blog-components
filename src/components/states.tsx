/**
 * Loading, empty, error and gone.
 *
 * Four states with real copy rather than four nulls, because each one means
 * something different to a visitor and a blank page means nothing to anybody.
 * The wording is overridable — a customer's blog should not be forced to say
 * "post" if it publishes "notes" or "case studies".
 */

import * as React from 'react'
import type { CredlystTheme } from '../theme'

export interface StateCopy {
  loading?: string
  empty?: string
  error?: string
  /** Shown for a retracted post — the 410 marker state. */
  gone?: string
  goneDetail?: string
}

export const defaultCopy: Required<StateCopy> = {
  loading: 'Loading…',
  empty: 'Nothing published here yet.',
  error: 'This content could not be loaded. Please try again shortly.',
  gone: 'This post is no longer available',
  goneDetail: 'It has been removed by the author.',
}

export function Skeleton({ theme, lines = 3 }: { theme: CredlystTheme; lines?: number }) {
  return (
    // aria-busy plus a visually hidden label: a screen reader should be told
    // the region is loading, not read an empty list and move on.
    <div className={theme.list} aria-busy="true" aria-live="polite">
      <span className="sr-only">{defaultCopy.loading}</span>
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="flex flex-col gap-3">
          <div className={theme.skeleton} style={{ height: '1.5rem', width: '60%' }} />
          <div className={theme.skeleton} style={{ height: '1rem', width: '100%' }} />
          <div className={theme.skeleton} style={{ height: '1rem', width: '80%' }} />
        </div>
      ))}
    </div>
  )
}

export function EmptyState({ theme, copy }: { theme: CredlystTheme; copy?: string }) {
  return <p className={theme.emptyState}>{copy ?? defaultCopy.empty}</p>
}

export function ErrorState({
  theme,
  copy,
  onRetry,
}: {
  theme: CredlystTheme
  copy?: string
  onRetry?: () => void
}) {
  return (
    <div className={theme.errorState} role="alert">
      <p>{copy ?? defaultCopy.error}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="mt-3 underline">
          Try again
        </button>
      )}
    </div>
  )
}

/**
 * The 410 state.
 *
 * A retracted post is a real, expected outcome — the author unpublished it — so
 * it gets its own state rather than being folded into the error branch. The
 * distinction matters to a visitor arriving from an old link: "this was here and
 * has been taken down" is information, "something went wrong" is not.
 */
export function GoneState({
  theme,
  copy,
  detail,
}: {
  theme: CredlystTheme
  copy?: string
  detail?: string
}) {
  return (
    <div className={theme.goneState}>
      <p className="font-medium">{copy ?? defaultCopy.gone}</p>
      <p className="mt-1">{detail ?? defaultCopy.goneDetail}</p>
    </div>
  )
}

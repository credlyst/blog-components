/**
 * The restyling seam.
 *
 * PC-1.3's constraint is "Tailwind classes with a token layer the Lovable agent
 * can restyle". This is that layer: every element the components render takes
 * its class string from one named slot here, and a site overrides any subset.
 *
 * Why a class map rather than CSS variables or a `styled` wrapper: the reader
 * doing the restyling is a Lovable agent editing a Tailwind project. It is
 * already fluent in class strings and will reach for them first. Handing it
 * `theme={{ postTitle: 'text-5xl font-black' }}` is a one-line edit it gets
 * right; handing it a CSS custom property it must define elsewhere is a
 * two-file change it gets wrong.
 *
 * REPLACEMENT, not concatenation. An override replaces the default for that slot
 * outright. Merging would mean `text-2xl` and `text-5xl` both landing on the
 * same element with the winner decided by Tailwind's build order — which looks
 * like the theme silently not working. Replacing is predictable, and a site that
 * wants the default plus one class can write both.
 */

import { createContext, useContext, useMemo } from 'react'

export interface CredlystTheme {
  root: string
  list: string
  card: string
  cardMedia: string
  cardBody: string
  cardTitle: string
  cardExcerpt: string
  cardMeta: string
  tagList: string
  tag: string
  grid: string
  pagination: string
  paginationLink: string
  paginationCurrent: string
  filterBar: string
  filterButton: string
  filterButtonActive: string
  searchInput: string
  post: string
  postHeader: string
  postTitle: string
  postMeta: string
  postHero: string
  postBody: string
  emptyState: string
  errorState: string
  goneState: string
  skeleton: string
}

/**
 * Neutral on purpose.
 *
 * Greys, system spacing, `prose` for the article body. A template that arrived
 * looking designed would fight whatever the customer's site already looks like,
 * and the agent's first job would be undoing it.
 */
export const defaultTheme: CredlystTheme = {
  root: 'credlyst-blog w-full',
  list: 'flex flex-col gap-8',
  card: 'group flex flex-col gap-3 border-b border-gray-200 pb-8 last:border-b-0 dark:border-gray-800',
  cardMedia: 'aspect-[16/9] w-full rounded-lg object-cover',
  cardBody: 'flex flex-col gap-2',
  cardTitle: 'text-xl font-semibold text-gray-900 group-hover:underline dark:text-gray-50',
  cardExcerpt: 'text-sm leading-relaxed text-gray-600 dark:text-gray-400',
  cardMeta: 'flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-500',
  tagList: 'flex flex-wrap gap-1.5',
  tag: 'rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700 dark:bg-gray-800 dark:text-gray-300',
  grid: 'grid gap-8 sm:grid-cols-2 lg:grid-cols-3',
  pagination: 'mt-10 flex items-center justify-center gap-2',
  paginationLink:
    'rounded-md px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800',
  paginationCurrent: 'rounded-md bg-gray-900 px-3 py-1.5 text-sm text-white dark:bg-gray-100 dark:text-gray-900',
  filterBar: 'mb-8 flex flex-wrap items-center gap-2',
  filterButton:
    'rounded-full border border-gray-200 px-3 py-1 text-sm text-gray-700 hover:bg-gray-50 dark:border-gray-800 dark:text-gray-300 dark:hover:bg-gray-900',
  filterButtonActive:
    'rounded-full border border-gray-900 bg-gray-900 px-3 py-1 text-sm text-white dark:border-gray-100 dark:bg-gray-100 dark:text-gray-900',
  searchInput:
    'w-full rounded-md border border-gray-200 px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-900 dark:border-gray-800 dark:bg-gray-950 dark:text-gray-100 dark:focus:ring-gray-100 sm:w-64',
  post: 'mx-auto flex w-full max-w-2xl flex-col gap-6',
  postHeader: 'flex flex-col gap-3',
  postTitle: 'text-3xl font-bold leading-tight text-gray-900 dark:text-gray-50 sm:text-4xl',
  postMeta: 'flex flex-wrap items-center gap-2 text-sm text-gray-500 dark:text-gray-500',
  postHero: 'aspect-[16/9] w-full rounded-lg object-cover',
  postBody: 'prose prose-gray max-w-none dark:prose-invert',
  emptyState: 'py-16 text-center text-sm text-gray-500 dark:text-gray-400',
  errorState: 'py-16 text-center text-sm text-gray-500 dark:text-gray-400',
  goneState: 'py-16 text-center text-sm text-gray-500 dark:text-gray-400',
  skeleton: 'animate-pulse rounded bg-gray-100 dark:bg-gray-800',
}

const ThemeContext = createContext<Partial<CredlystTheme> | null>(null)

export const CredlystThemeProvider = ThemeContext.Provider

/**
 * Resolve the theme for a component.
 *
 * Precedence: prop over context over default, slot by slot. A component deep in
 * a page can override one slot without the surrounding provider having to know.
 */
export function useTheme(overrides?: Partial<CredlystTheme>): CredlystTheme {
  const fromContext = useContext(ThemeContext)
  return useMemo(
    () => ({ ...defaultTheme, ...(fromContext ?? {}), ...(overrides ?? {}) }),
    [fromContext, overrides],
  )
}

/**
 * Per-test isolation.
 *
 * The package caches in module-level memory AND in localStorage, both of which
 * outlive a test file's individual cases. Without this, a test asserting "no
 * network call because it was cached" would pass for the wrong reason after an
 * unrelated test warmed the same key.
 */
import '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'
import { clearCredlystCache } from '../src/cache'

beforeEach(() => {
  clearCredlystCache()
  localStorage.clear()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  clearCredlystCache()
  localStorage.clear()
})

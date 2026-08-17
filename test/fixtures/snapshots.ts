/**
 * A fixture snapshot set.
 *
 * Written to match what Credlyst actually produces, field for field, rather than
 * to whatever the components happen to read. That is the point of having
 * fixtures at all: a test built from a hand-trimmed object passes when the
 * package drifts from the real payload.
 */

import type {
  CredlystGoneSnapshot,
  CredlystIndex,
  CredlystPostSnapshot,
  CredlystTaxonomy,
  CredlystTeaser,
} from '../../src/types'

export const SITE_KEY = '11111111-2222-3333-4444-555555555555'
export const BASE_URL = `https://xyz.supabase.co/storage/v1/object/public/lovable-snapshots/sites/${SITE_KEY}`
export const SHAPE_VERSION = '2026-08-06.1'

export function teaser(overrides: Partial<CredlystTeaser> = {}): CredlystTeaser {
  return {
    id: 'asset-1',
    slug: 'shipping-snapshots',
    title: 'Shipping snapshots',
    excerpt: 'Publishing is the easy half.',
    hero_image_url: null,
    author: { display_name: 'Ada Lovelace' },
    category: 'authority',
    tags: ['Publishing'],
    asset_type: 'blog',
    language: 'en',
    status: 'published',
    published_at: '2026-08-10T00:00:00.000Z',
    updated_at: '2026-08-10T00:00:00.000Z',
    canonical_url: 'https://demo.lovable.app/blog/shipping-snapshots',
    shape_version: SHAPE_VERSION,
    ...overrides,
  }
}

export function indexSnapshot(overrides: Partial<CredlystIndex> = {}): CredlystIndex {
  const posts = overrides.posts ?? [teaser()]
  return {
    snapshot_version: 1,
    shape_version: SHAPE_VERSION,
    site_key: SITE_KEY,
    generated_at: '2026-08-17T09:00:00.000Z',
    site_status: 'active',
    page: 1,
    page_size: 10,
    total_posts: posts.length,
    total_pages: 1,
    next_page: null,
    prev_page: null,
    ...overrides,
    posts,
  }
}

export function postSnapshot(overrides: Partial<CredlystPostSnapshot> = {}): CredlystPostSnapshot {
  return {
    snapshot_version: 1,
    shape_version: SHAPE_VERSION,
    site_key: SITE_KEY,
    generated_at: '2026-08-17T09:00:00.000Z',
    post: {
      ...teaser(),
      body: {
        html: '<h1>Shipping snapshots</h1>\n<p>Publishing is the easy half.</p>',
        markdown: '# Shipping snapshots\n\nPublishing is the easy half.',
        stored_format: 'html+markdown',
      },
    },
    ...overrides,
  }
}

export function goneSnapshot(slug = 'shipping-snapshots'): CredlystGoneSnapshot {
  return {
    snapshot_version: 1,
    shape_version: SHAPE_VERSION,
    site_key: SITE_KEY,
    generated_at: '2026-08-17T11:00:00.000Z',
    gone: true,
    status: 410,
    slug,
    reason: 'retracted',
  }
}

export function taxonomySnapshot(overrides: Partial<CredlystTaxonomy> = {}): CredlystTaxonomy {
  return {
    snapshot_version: 1,
    shape_version: SHAPE_VERSION,
    site_key: SITE_KEY,
    generated_at: '2026-08-17T09:00:00.000Z',
    categories: [{ value: 'authority', count: 2 }],
    tags: [{ value: 'Publishing', count: 2 }],
    ...overrides,
  }
}

export const config = {
  siteKey: SITE_KEY,
  baseUrl: BASE_URL,
  pageSize: 10,
  categoriesEnabled: true,
  basePath: '/blog',
}

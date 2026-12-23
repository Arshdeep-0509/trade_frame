/** The swing-trade strategies, in menu order. Each gets its own page at /swing-trade/<slug>. */
export interface SwingStrategy {
  slug: string
  label: string
  /** Listed in the sidebar for the developer only. */
  developerOnly?: boolean
  /** Listed in the sidebar for the developer and admins only. */
  staffOnly?: boolean
}

export const SWING_STRATEGIES: readonly SwingStrategy[] = [
  { slug: 'short-term-future-strategy', label: 'Short term Future Strategy' },
  { slug: 'six-figure', label: '6 Figure Strategy', staffOnly: true },
]

export const SWING_TRADE_PATH = '/swing-trade'

/** Old slugs, sent on to their new page so saved links keep working. */
export const RENAMED_SWING_SLUGS: Readonly<Record<string, string>> = {
  'grandfather-father-son': 'short-term-future-strategy',
}

export function swingStrategyPath(slug: string): string {
  return `${SWING_TRADE_PATH}/${slug}`
}

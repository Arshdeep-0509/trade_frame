/** The swing-trade strategies, in menu order. Each gets its own page at /swing-trade/<slug>. */
export interface SwingStrategy {
  slug: string
  label: string
}

export const SWING_STRATEGIES: readonly SwingStrategy[] = [
  { slug: 'grandfather-father-son', label: 'Short term Future Strategy' },
  { slug: 'six-figure', label: '6 Figure Strategy' },
]

export const SWING_TRADE_PATH = '/swing-trade'

export function swingStrategyPath(slug: string): string {
  return `${SWING_TRADE_PATH}/${slug}`
}

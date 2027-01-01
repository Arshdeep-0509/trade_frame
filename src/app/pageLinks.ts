import { Activity, BarChart3, Bot, KeyRound, TrendingUp, Users, type LucideIcon } from 'lucide-react'
import { DEVELOPER_ROLE } from '../features/auth/authApi'
import { useAuthStore } from '../features/auth/authStore'
import { SWING_STRATEGIES, SWING_TRADE_PATH, swingStrategyPath } from '../features/swing/strategies'

export interface PageLink {
  /** The page's address; for a dropdown, the address prefix its sub-pages share. */
  to: string
  label: string
  icon: LucideIcon
  /** Makes this entry a dropdown of these sub-pages instead of a page of its own. */
  children?: { to: string; label: string }[]
}

/** Swing Trade is hidden from the menu for every role, for now; its pages still open by address. Set to true to bring it back. */
export const SHOW_SWING_TRADE: boolean = false

/** Algo Trade is hidden from the menu too, for now; its page still opens by address. Set to true to bring it back (developer only). */
export const SHOW_ALGO_TRADE: boolean = false

/**
 * The pages the logged-in person can open, in menu order. Shared by the
 * sidebar on every screen size (docked from md up, a slide-in drawer below),
 * so the two never offer different pages.
 */
export function usePageLinks(): PageLink[] {
  const role = useAuthStore((s) => s.session?.user.role ?? null)
  const isDeveloper = role === DEVELOPER_ROLE
  return [
    { to: '/rsi-ha', label: 'Screener', icon: BarChart3 },
    { to: '/intraday', label: 'Intraday', icon: Activity },
    ...(SHOW_SWING_TRADE
      ? [
          {
            to: SWING_TRADE_PATH,
            label: 'Swing Trade',
            icon: TrendingUp,
            children: SWING_STRATEGIES.filter((s) => isDeveloper || !s.developerOnly).map((s) => ({
              to: swingStrategyPath(s.slug),
              label: s.label,
            })),
          },
        ]
      : []),
    // Algo Trade: the developer only, when shown at all.
    ...(SHOW_ALGO_TRADE && isDeveloper ? [{ to: '/algo-trade', label: 'Algo Trade', icon: Bot }] : []),
    // User management: the developer and admins. The Master Trust login: the developer only.
    ...(isDeveloper || role === 'admin' ? [{ to: '/users', label: 'Users', icon: Users }] : []),
    ...(isDeveloper ? [{ to: '/master-trust', label: 'Master Trust', icon: KeyRound }] : []),
  ]
}

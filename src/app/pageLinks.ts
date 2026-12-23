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
    {
      to: SWING_TRADE_PATH,
      label: 'Swing Trade',
      icon: TrendingUp,
      children: SWING_STRATEGIES.filter(
        (s) => isDeveloper || (!s.developerOnly && (!s.staffOnly || role === 'admin')),
      ).map((s) => ({
        to: swingStrategyPath(s.slug),
        label: s.label,
      })),
    },
    // Algo Trade: the developer only, for now. (The 6 Figure swing strategy, above: the developer and admins.)
    ...(isDeveloper ? [{ to: '/algo-trade', label: 'Algo Trade', icon: Bot }] : []),
    // User management: the developer and admins. The Master Trust login: the developer only.
    ...(isDeveloper || role === 'admin' ? [{ to: '/users', label: 'Users', icon: Users }] : []),
    ...(isDeveloper ? [{ to: '/master-trust', label: 'Master Trust', icon: KeyRound }] : []),
  ]
}

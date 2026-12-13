import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { PanelErrorBoundary } from '../components/ui/PanelErrorBoundary'
import { useUiStore } from '../store/uiStore'
import { ShortcutsOverlay } from './ShortcutsOverlay'
import { useGlobalShortcuts } from './useGlobalShortcuts'
import { TopBar } from './TopBar'
import { MobileSidebar, Sidebar } from './Sidebar'
import { StatusBar } from './StatusBar'

export function AppShell() {
  const theme = useUiStore((s) => s.theme)
  // The screener's status bar and scan readout describe /rsi-ha only — not /intraday, /users or /master-trust.
  const onScreenerPage = useLocation().pathname.startsWith('/rsi-ha')

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  useGlobalShortcuts()

  return (
    // dvh, not vh: on mobile, browser chrome (the address bar) shows and
    // hides as the user scrolls, and vh doesn't account for that — it would
    // clip the status bar under the chrome instead of resizing around it the
    // way dvh does.
    <div className="flex h-dvh min-w-0 flex-col overflow-hidden bg-surface">
      <TopBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main className="min-w-0 flex-1 overflow-y-auto">
          <PanelErrorBoundary panelName="Screener">
            <Outlet />
          </PanelErrorBoundary>
        </main>
      </div>
      {onScreenerPage && <StatusBar />}
      <footer role="contentinfo" className="border-t border-border bg-surface px-4 py-1 text-center text-[10px] text-text-muted">
        Market data from Master Trust via mastertrust_intraday_api.py. Not investment advice.
      </footer>
      <MobileSidebar />
      <ShortcutsOverlay />
    </div>
  )
}

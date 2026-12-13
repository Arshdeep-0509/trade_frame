import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { NavLink, useLocation } from 'react-router-dom'
import { ChevronDown, ChevronsLeft, ChevronsRight, LogOut, Mail, Maximize2, Minimize2, Phone, ShieldCheck, UserRound, X } from 'lucide-react'
import { cn } from '../lib/cn'
import { useUiStore } from '../store/uiStore'
import { ROLE_LABEL, type AuthUser } from '../features/auth/authApi'
import { useAuthStore } from '../features/auth/authStore'
import { usePageLinks, type PageLink } from './pageLinks'

/** Two-letter avatar text from the email's local part, else the phone's last two digits. */
function initialsOf(user: AuthUser): string {
  if (user.email) {
    const parts = user.email.split('@')[0].split(/[._\-+]/).filter(Boolean)
    const letters = parts.length > 1 ? parts[0][0] + parts[1][0] : (parts[0] ?? '?').slice(0, 2)
    return letters.toUpperCase()
  }
  return user.phone ? user.phone.slice(-2) : '?'
}

function Avatar({ user, size = 'sm' }: { user: AuthUser; size?: 'sm' | 'lg' }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-neutral/15 font-semibold text-neutral ring-1 ring-neutral/30',
        size === 'sm' ? 'h-8 w-8 text-xs' : 'h-14 w-14 text-lg',
      )}
    >
      {initialsOf(user)}
    </span>
  )
}

/** A centred dialog: Escape and a backdrop click close it, focus moves into it on open. */
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    panelRef.current?.focus()
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  // Portalled to <body>: the mobile drawer is CSS-transformed, which would otherwise pin this "fixed" overlay inside it.
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-surface/70 backdrop-blur-sm" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="relative w-full max-w-sm rounded-lg border border-border bg-panel shadow-2xl outline-none"
      >
        <div className="flex items-center justify-between border-b border-border-hairline px-4 py-3">
          <h2 className="text-sm font-semibold text-text-primary">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded p-1 text-text-secondary transition-colors hover:bg-surface hover:text-text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

function DetailRow({ icon: Icon, label, value }: { icon: typeof Mail; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 rounded-md border border-border-hairline bg-surface px-3 py-2">
      <Icon className="h-4 w-4 shrink-0 text-text-muted" aria-hidden="true" />
      <div className="min-w-0">
        <div className="text-[10px] uppercase tracking-wide text-text-muted">{label}</div>
        <div className="truncate text-xs text-text-primary" title={value}>
          {value}
        </div>
      </div>
    </div>
  )
}

function ProfileDialog({ user, onClose, onLogout }: { user: AuthUser; onClose: () => void; onLogout: () => void }) {
  return (
    <Modal title="Profile" onClose={onClose}>
      <div className="flex flex-col items-center gap-2 pb-4">
        <Avatar user={user} size="lg" />
        <div className="max-w-full truncate text-sm font-medium text-text-primary">{user.email ?? user.phone}</div>
        <span className="rounded-full border border-neutral/40 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-neutral">
          {ROLE_LABEL[user.role]}
        </span>
      </div>
      <div className="flex flex-col gap-2">
        <DetailRow icon={Mail} label="Email" value={user.email ?? 'Not set'} />
        <DetailRow icon={Phone} label="Phone" value={user.phone ?? 'Not set'} />
        <DetailRow
          icon={ShieldCheck}
          label="Permissions"
          value={user.role === 'user' ? 'Standard access' : user.canCreateAdmins ? 'Can create admins' : 'Can manage users'}
        />
      </div>
      <button
        type="button"
        onClick={onLogout}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-md border border-bearish/40 px-3 py-2 text-xs font-medium text-bearish-text transition-colors hover:bg-bearish/10"
      >
        <LogOut className="h-4 w-4" aria-hidden="true" />
        Log out
      </button>
    </Modal>
  )
}

function LogoutConfirm({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
  return (
    <Modal title="Log out?" onClose={onCancel}>
      <p className="text-xs text-text-secondary">You'll need to sign in again to see the screener and your pages.</p>
      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-surface hover:text-text-primary"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          autoFocus
          className="flex items-center gap-1.5 rounded-md bg-bearish px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          Log out
        </button>
      </div>
    </Modal>
  )
}

/** Pages whose sidebar offers Full screen. */
const FULL_SCREEN_PAGES = ['/rsi-ha', '/intraday']

/**
 * Full screen for the whole app, so the sidebar (and this button's "Exit full screen")
 * stays on screen. Also follows the browser leaving full screen by itself, on Escape.
 */
function useFullScreen(): { active: boolean; toggle: () => void } {
  const [active, setActive] = useState(() => Boolean(document.fullscreenElement))

  useEffect(() => {
    const sync = () => setActive(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  function toggle(): void {
    const request = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
    request.catch(() => {}) // refused by the browser: the page simply stays as it is
  }

  return { active, toggle }
}

/** Hover label for the icon-only (collapsed) sidebar. */
function CollapsedHint({ show, label }: { show: boolean; label: string }) {
  if (!show) return null
  return (
    <span
      role="presentation"
      className="pointer-events-none absolute left-full top-1/2 z-50 ml-2 -translate-y-1/2 whitespace-nowrap rounded border border-border bg-panel px-2 py-1 text-xs text-text-primary opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
    >
      {label}
    </span>
  )
}

const itemBase =
  'group relative flex h-10 w-full items-center gap-3 rounded-md px-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral/60'

const itemActive =
  'bg-neutral/10 text-neutral before:absolute before:left-0 before:top-2 before:h-6 before:w-0.5 before:rounded-r before:bg-neutral'
const itemIdle = 'text-text-secondary hover:bg-surface hover:text-text-primary'

/**
 * A menu entry with no page of its own: a button that opens a dropdown of its sub-pages.
 * Starts open while one of them is showing. In the icon rail, it expands the sidebar to show them.
 */
function NavGroup({ link, collapsed, onNavigate }: { link: PageLink; collapsed: boolean; onNavigate?: () => void }) {
  const { pathname } = useLocation()
  const inside = pathname.startsWith(`${link.to}/`)
  const [open, setOpen] = useState(inside)
  const menuId = useId()
  const Icon = link.icon

  // Opens when navigation lands on one of its pages (back/forward, a link elsewhere).
  const [wasInside, setWasInside] = useState(inside)
  if (inside !== wasInside) {
    setWasInside(inside)
    if (inside) setOpen(true)
  }

  function onClick(): void {
    if (collapsed) {
      useUiStore.getState().toggleSidebarCollapsed()
      setOpen(true)
    } else {
      setOpen((o) => !o)
    }
  }

  const showMenu = open && !collapsed

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={onClick}
        aria-label={collapsed ? link.label : undefined}
        aria-expanded={showMenu}
        aria-controls={showMenu ? menuId : undefined}
        className={cn(itemBase, collapsed && 'justify-center px-0', inside && collapsed ? itemActive : itemIdle, inside && !collapsed && 'text-neutral')}
      >
        <Icon className="h-[18px] w-[18px] shrink-0 transition-transform group-hover:scale-110" aria-hidden="true" />
        {!collapsed && (
          <>
            <span className="flex-1 truncate text-left">{link.label}</span>
            <ChevronDown className={cn('h-4 w-4 shrink-0 transition-transform duration-200', open && 'rotate-180')} aria-hidden="true" />
          </>
        )}
        <CollapsedHint show={collapsed} label={link.label} />
      </button>
      {showMenu && (
        <ul id={menuId} className="ml-[1.2rem] flex flex-col gap-0.5 border-l border-border-hairline pl-2">
          {link.children?.map((child) => (
            <li key={child.to}>
              <NavLink
                to={child.to}
                end
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    'block truncate rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral/60',
                    isActive ? 'bg-neutral/10 text-neutral' : itemIdle,
                  )
                }
              >
                {child.label}
              </NavLink>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** The sidebar's contents. `collapsed` shows icons only (desktop); the mobile drawer is always expanded. */
function SidebarBody({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const links = usePageLinks()
  const user = useAuthStore((s) => s.session?.user ?? null)
  const [profileOpen, setProfileOpen] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)
  const { pathname } = useLocation()
  const fullScreen = useFullScreen()
  const showFullScreen = FULL_SCREEN_PAGES.some((page) => pathname.startsWith(page))
  const fullScreenLabel = fullScreen.active ? 'Exit full screen' : 'Full screen'

  const logout = () => {
    setConfirmLogout(false)
    setProfileOpen(false)
    useUiStore.getState().setMobileSidebarOpen(false)
    useAuthStore.getState().logout()
  }

  return (
    <>
      {/* Collapsed: no scroll container, or it would clip the hover labels that stick out to the right. */}
      <nav aria-label="Pages" className={cn('flex flex-1 flex-col gap-1 p-2', !collapsed && 'overflow-y-auto')}>
        {!collapsed && <div className="px-2.5 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-text-muted">Menu</div>}
        {links.map((link) =>
          link.children ? (
            <NavGroup key={link.to} link={link} collapsed={collapsed} onNavigate={onNavigate} />
          ) : (
            <NavLink
              key={link.to}
              to={link.to}
              onClick={onNavigate}
              aria-label={collapsed ? link.label : undefined}
              className={({ isActive }) => cn(itemBase, collapsed && 'justify-center px-0', isActive ? itemActive : itemIdle)}
            >
              <link.icon className="h-[18px] w-[18px] shrink-0 transition-transform group-hover:scale-110" aria-hidden="true" />
              {!collapsed && <span className="truncate">{link.label}</span>}
              <CollapsedHint show={collapsed} label={link.label} />
            </NavLink>
          ),
        )}
      </nav>

      <div className="flex flex-col gap-1 border-t border-border p-2">
        {showFullScreen && (
          <button
            type="button"
            onClick={fullScreen.toggle}
            aria-label={collapsed ? fullScreenLabel : undefined}
            aria-pressed={fullScreen.active}
            className={cn(
              itemBase,
              fullScreen.active ? 'bg-neutral/10 text-neutral' : 'text-text-secondary hover:bg-surface hover:text-text-primary',
              collapsed && 'justify-center px-0',
            )}
          >
            {fullScreen.active ? (
              <Minimize2 className="h-[18px] w-[18px] shrink-0 transition-transform group-hover:scale-90" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-[18px] w-[18px] shrink-0 transition-transform group-hover:scale-110" aria-hidden="true" />
            )}
            {!collapsed && <span>{fullScreenLabel}</span>}
            <CollapsedHint show={collapsed} label={fullScreenLabel} />
          </button>
        )}
        <button
          type="button"
          onClick={() => setProfileOpen(true)}
          aria-label={collapsed ? 'Profile' : undefined}
          aria-haspopup="dialog"
          className={cn(itemBase, 'text-text-secondary hover:bg-surface hover:text-text-primary', collapsed && 'justify-center px-0', !collapsed && 'h-auto py-2')}
        >
          {user ? <Avatar user={user} /> : <UserRound className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />}
          {!collapsed && (
            <span className="flex min-w-0 flex-col items-start text-left">
              <span className="text-sm text-text-primary">Profile</span>
              {user && <span className="w-full truncate text-[11px] font-normal text-text-muted">{user.email ?? user.phone}</span>}
            </span>
          )}
          <CollapsedHint show={collapsed} label="Profile" />
        </button>
        <button
          type="button"
          onClick={() => setConfirmLogout(true)}
          aria-label={collapsed ? 'Log out' : undefined}
          aria-haspopup="dialog"
          className={cn(itemBase, 'text-text-secondary hover:bg-bearish/10 hover:text-bearish-text', collapsed && 'justify-center px-0')}
        >
          <LogOut className="h-[18px] w-[18px] shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          {!collapsed && <span>Log out</span>}
          <CollapsedHint show={collapsed} label="Log out" />
        </button>
      </div>

      {profileOpen && user && (
        <ProfileDialog
          user={user}
          onClose={() => setProfileOpen(false)}
          onLogout={() => {
            setProfileOpen(false)
            setConfirmLogout(true)
          }}
        />
      )}
      {confirmLogout && <LogoutConfirm onCancel={() => setConfirmLogout(false)} onConfirm={logout} />}
    </>
  )
}

/** Docked sidebar from `md` up; collapses to an icon rail, remembered between visits. */
export function Sidebar() {
  const collapsed = useUiStore((s) => s.sidebarCollapsed)

  return (
    <aside
      className={cn(
        'hidden shrink-0 flex-col border-r border-border bg-panel transition-[width] duration-200 ease-out md:flex',
        collapsed ? 'w-16' : 'w-56',
      )}
    >
      <SidebarBody collapsed={collapsed} />
      <div className="border-t border-border p-2">
        <button
          type="button"
          onClick={() => useUiStore.getState().toggleSidebarCollapsed()}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={cn(
            'flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-xs text-text-muted transition-colors hover:bg-surface hover:text-text-primary',
            collapsed && 'justify-center px-0',
          )}
        >
          {collapsed ? <ChevronsRight className="h-4 w-4" aria-hidden="true" /> : <ChevronsLeft className="h-4 w-4" aria-hidden="true" />}
          {!collapsed && <span>Collapse</span>}
        </button>
      </div>
    </aside>
  )
}

/** Below `md`: the same sidebar sliding in from the left, opened by the top bar's menu button. */
export function MobileSidebar() {
  const open = useUiStore((s) => s.mobileSidebarOpen)
  const close = () => useUiStore.getState().setMobileSidebarOpen(false)
  const { pathname } = useLocation()
  const drawerRef = useRef<HTMLElement>(null)

  // While closed, keep its links out of the Tab order (React 18 has no typed `inert` prop).
  useEffect(() => {
    drawerRef.current?.toggleAttribute('inert', !open)
  }, [open])

  // Close on navigation (including back/forward), and on Escape.
  useEffect(() => {
    useUiStore.getState().setMobileSidebarOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!open) return
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') useUiStore.getState().setMobileSidebarOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  return (
    <div className={cn('fixed inset-0 z-50 md:hidden', !open && 'pointer-events-none')} aria-hidden={!open}>
      <div className={cn('absolute inset-0 bg-surface/70 transition-opacity duration-200', open ? 'opacity-100' : 'opacity-0')} onClick={close} />
      <aside
        ref={drawerRef}
        aria-label="Navigation"
        className={cn(
          'relative flex h-full w-64 max-w-[80vw] flex-col border-r border-border bg-panel shadow-2xl transition-transform duration-200 ease-out',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
          <span className="text-sm font-semibold tracking-tight text-text-primary">Trade Frame</span>
          <button
            type="button"
            onClick={close}
            aria-label="Close menu"
            className="inline-flex h-10 w-10 items-center justify-center rounded text-text-secondary hover:bg-surface hover:text-text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <SidebarBody collapsed={false} onNavigate={close} />
      </aside>
    </div>
  )
}

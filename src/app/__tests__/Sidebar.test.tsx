import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Role } from '../../features/auth/authApi'
import { useAuthStore } from '../../features/auth/authStore'
import { SHOW_ALGO_TRADE, SHOW_SWING_TRADE } from '../pageLinks'
import { Sidebar } from '../Sidebar'

function logInAs(role: Role) {
  useAuthStore.setState({
    session: {
      accessToken: 't',
      tokenType: 'bearer',
      expiresAt: Date.now() + 60_000,
      user: { id: 1, role, email: 'a@b.co', phone: null, canCreateAdmins: false },
    },
  })
}

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Sidebar />
    </MemoryRouter>,
  )
}

describe('Sidebar full screen', () => {
  afterEach(() => {
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null })
    localStorage.clear()
  })

  it.each(['/rsi-ha', '/intraday'])('is offered on %s', (path) => {
    renderAt(path)
    expect(screen.getByRole('button', { name: 'Full screen' })).toBeInTheDocument()
  })

  it.each(['/users', '/master-trust'])('is not offered on %s', (path) => {
    renderAt(path)
    expect(screen.queryByRole('button', { name: 'Full screen' })).toBeNull()
  })

  it('fills the screen with the app, and then offers the way back', () => {
    renderAt('/rsi-ha')
    const request = vi.fn(() => Promise.resolve())
    document.documentElement.requestFullscreen = request
    fireEvent.click(screen.getByRole('button', { name: 'Full screen' }))
    expect(request).toHaveBeenCalledTimes(1)

    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: document.documentElement })
    act(() => void document.dispatchEvent(new Event('fullscreenchange')))
    const exit = vi.fn(() => Promise.resolve())
    document.exitFullscreen = exit
    fireEvent.click(screen.getByRole('button', { name: 'Exit full screen' }))
    expect(exit).toHaveBeenCalledTimes(1)
  })

  it('notices when Escape leaves full screen', () => {
    renderAt('/intraday')
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: document.documentElement })
    act(() => void document.dispatchEvent(new Event('fullscreenchange')))
    expect(screen.getByRole('button', { name: 'Exit full screen' })).toBeInTheDocument()

    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null })
    act(() => void document.dispatchEvent(new Event('fullscreenchange')))
    expect(screen.getByRole('button', { name: 'Full screen' })).toBeInTheDocument()
  })
})

describe('Sidebar links by role', () => {
  afterEach(() => {
    localStorage.clear()
    useAuthStore.setState({ session: null })
  })

  // Runs again once SHOW_ALGO_TRADE is turned back on.
  it.skipIf(!SHOW_ALGO_TRADE)('links the developer to Algo Trade', () => {
    logInAs('super_admin')
    renderAt('/rsi-ha')
    expect(screen.getByRole('link', { name: 'Algo Trade' })).toHaveAttribute('href', '/algo-trade')
  })

  it.each(['user', 'admin'] as const)('does not show %s Algo Trade', (role) => {
    logInAs(role)
    renderAt('/rsi-ha')
    expect(screen.queryByRole('link', { name: 'Algo Trade' })).toBeNull()
  })

  it.skipIf(SHOW_ALGO_TRADE)('hides Algo Trade from the developer', () => {
    logInAs('super_admin')
    renderAt('/rsi-ha')
    expect(screen.queryByRole('link', { name: 'Algo Trade' })).toBeNull()
  })

  it.skipIf(SHOW_SWING_TRADE).each(['user', 'admin', 'super_admin'] as const)('hides Swing Trade from %s', (role) => {
    logInAs(role)
    renderAt('/rsi-ha')
    expect(screen.queryByRole('button', { name: /Swing Trade/ })).toBeNull()
  })
})

// Runs again once SHOW_SWING_TRADE is turned back on.
describe.skipIf(!SHOW_SWING_TRADE)('Sidebar Swing Trade dropdown', () => {
  afterEach(() => {
    localStorage.clear()
    useAuthStore.setState({ session: null })
  })

  it('opens and closes the list of strategies', () => {
    logInAs('super_admin')
    renderAt('/rsi-ha')
    const toggle = screen.getByRole('button', { name: /Swing Trade/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('link', { name: 'Short term Future Strategy' })).toBeNull()

    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('link', { name: 'Short term Future Strategy' })).toHaveAttribute('href', '/swing-trade/short-term-future-strategy')
    expect(screen.getByRole('link', { name: '6 Figure Strategy' })).toHaveAttribute('href', '/swing-trade/six-figure')

    fireEvent.click(toggle)
    expect(screen.queryByRole('link', { name: 'Short term Future Strategy' })).toBeNull()
  })

  it('starts open on a strategy page', () => {
    renderAt('/swing-trade/six-figure')
    expect(screen.getByRole('button', { name: /Swing Trade/ })).toHaveAttribute('aria-expanded', 'true')
  })

  it.each(['user', 'admin'] as const)('shows %s both swing strategies', (role) => {
    logInAs(role)
    renderAt('/rsi-ha')
    fireEvent.click(screen.getByRole('button', { name: /Swing Trade/ }))
    expect(screen.getByRole('link', { name: 'Short term Future Strategy' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '6 Figure Strategy' })).toHaveAttribute('href', '/swing-trade/six-figure')
  })
})

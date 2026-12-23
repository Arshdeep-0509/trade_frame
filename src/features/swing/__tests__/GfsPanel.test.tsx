import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthSession, Role } from '../../auth/authApi'
import { useAuthStore } from '../../auth/authStore'
import { GfsPanel } from '../GfsPanel'
import type { GfsState } from '../gfsApi'

function session(role: Role): AuthSession {
  return {
    accessToken: 'token-123',
    tokenType: 'bearer',
    expiresAt: Date.now() + 60_000,
    user: { id: 1, role, email: 'a@b.co', phone: null, canCreateAdmins: false },
  }
}

const state: GfsState = {
  rules: { rsiPeriod: 14, monthAbove: 60, week: [58, 63], day: [38, 42], runAt: '20:00' },
  running: null,
  lastError: null,
  nextRunAt: '2026-12-07T20:00:00+05:30',
  result: {
    rows: [
      { symbol: 'AAA', name: 'Aaa Ltd', segment: 'F&O', token: '1', close: 1500.5, candleDate: '2026-12-04', rsiMonth: 65.12, rsiWeek: 60.5, rsiDay: 40.25 },
      { symbol: 'BBB', name: 'Bbb Ltd', segment: 'Equity', token: '2', close: 99.9, candleDate: '2026-12-04', rsiMonth: 70.01, rsiWeek: 58.2, rsiDay: 38.9 },
    ],
    total: 10,
    scanned: 9,
    failed: 0,
    notEnoughHistory: 2,
    noRecentData: 1,
    asOf: '2026-12-04',
    errors: [],
    trigger: 'schedule',
    startedAt: '2026-12-04T20:00:00+05:30',
    finishedAt: '2026-12-04T20:03:00+05:30',
    officialClose: true,
  },
}

/** A stand-in server: GET returns the state, POST starts a run that then stays running. */
function mockApi() {
  let current: GfsState = state
  const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === 'POST') current = { ...state, running: { trigger: 'manual', startedAt: '2026-12-04T17:00:00+05:30', done: 0, total: 0 } }
    return Promise.resolve(new Response(JSON.stringify(current), { status: 200, headers: { 'Content-Type': 'application/json' } }))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('GfsPanel', () => {
  beforeEach(() => useAuthStore.setState({ session: session('user') }))
  afterEach(() => {
    vi.unstubAllGlobals()
    useAuthStore.setState({ session: null })
  })

  it('lists the matching stocks without their RSIs for everyone but the developer', async () => {
    mockApi()
    render(<GfsPanel />)
    const row = (await screen.findByText('AAA')).closest('tr')
    expect(row).not.toBeNull()
    const cells = within(row as HTMLElement)
    expect(cells.getByText('F&O')).toBeInTheDocument()
    expect(cells.getByText('1,500.50')).toBeInTheDocument()
    expect(cells.queryByText('65.12')).toBeNull()
    expect(cells.queryByText('60.50')).toBeNull()
    expect(cells.queryByText('40.25')).toBeNull()
    expect(screen.queryByRole('columnheader', { name: 'Monthly RSI' })).toBeNull()
    expect(screen.queryByRole('columnheader', { name: 'Weekly RSI' })).toBeNull()
    expect(screen.queryByRole('columnheader', { name: 'Daily RSI' })).toBeNull()
  })

  it('shows the developer the three RSIs', async () => {
    useAuthStore.setState({ session: session('super_admin') })
    mockApi()
    render(<GfsPanel />)
    const row = (await screen.findByText('AAA')).closest('tr')
    expect(row).not.toBeNull()
    const cells = within(row as HTMLElement)
    expect(cells.getByText('65.12')).toBeInTheDocument()
    expect(cells.getByText('60.50')).toBeInTheDocument()
    expect(cells.getByText('40.25')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Monthly RSI' })).toBeInTheDocument()
  })

  it('hides the rules and the run details from everyone but the developer', async () => {
    const failed: GfsState = { ...state, lastError: 'RuntimeError: boom' }
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify(failed), { status: 200 }))))
    render(<GfsPanel />)
    await screen.findByText('AAA')
    expect(screen.queryByRole('region', { name: 'Rules' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Run details' })).toBeNull()
    expect(screen.queryByText('RSI(14) above 60')).toBeNull()
    expect(screen.queryByText(/stocks checked/)).toBeNull()
    expect(screen.queryByText(/The last run failed/)).toBeNull()
  })

  it('shows the developer the rules and the run details', async () => {
    useAuthStore.setState({ session: session('super_admin') })
    mockApi()
    render(<GfsPanel />)
    await screen.findByText('AAA')
    expect(screen.getByText('RSI(14) above 60')).toBeInTheDocument()
    expect(screen.getByText(/9 of 10 stocks checked/)).toBeInTheDocument()
    expect(screen.getByText(/Latest RSI calculated 04 Dec 2026, 20:03/)).toBeInTheDocument()
    expect(screen.getByText(/Runs every trading day at 20:00 IST/)).toBeInTheDocument()
    expect(screen.getByText(/NSE official closing prices/)).toBeInTheDocument()
  })

  it('says when the latest day is not yet on official prices', async () => {
    useAuthStore.setState({ session: session('super_admin') })
    const provisional: GfsState = { ...state, result: state.result && { ...state.result, officialClose: false } }
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify(provisional), { status: 200 }))))
    render(<GfsPanel />)
    expect(await screen.findByText(/NSE hadn't published the day's official prices yet/)).toBeInTheDocument()
    expect(screen.queryByText(/NSE official closing prices/)).toBeNull()
  })

  it('shows how long the run took', async () => {
    useAuthStore.setState({ session: session('super_admin') })
    const perf = {
      totalSeconds: 754.2, nseSyncSeconds: 3, universeSeconds: 1, nsePrepareSeconds: 0.2, scanSeconds: 750,
      fetchSeconds: 5800, computeSeconds: 40, rateLimitRetries: 12, workers: 8, lowestConcurrency: 4,
      skippedInactive: 150, retriedFailures: 3, recoveredOnRetry: 3,
    }
    const timed: GfsState = { ...state, result: state.result && { ...state.result, perf } }
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify(timed), { status: 200 }))))
    render(<GfsPanel />)
    expect(await screen.findByText(/took 12m 34s/)).toBeInTheDocument()
  })

  it('filters by segment', async () => {
    mockApi()
    render(<GfsPanel />)
    await screen.findByText('AAA')
    await userEvent.click(screen.getByRole('tab', { name: /Equity/ }))
    expect(screen.queryByText('AAA')).toBeNull()
    expect(screen.getByText('BBB')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: /F&O/ }))
    expect(screen.getByText('AAA')).toBeInTheDocument()
    expect(screen.queryByText('BBB')).toBeNull()
  })

  it('offers Run now to the developer only', async () => {
    mockApi()
    const { unmount } = render(<GfsPanel />)
    await screen.findByText('AAA')
    expect(screen.queryByRole('button', { name: /Run now/ })).toBeNull()
    unmount()

    useAuthStore.setState({ session: session('super_admin') })
    const fetchMock = mockApi()
    render(<GfsPanel />)
    await userEvent.click(await screen.findByRole('button', { name: /Run now/ }))
    await waitFor(() => expect(fetchMock.mock.calls.some(([url, init]) => String(url).endsWith('/api/swing/gfs/run') && init?.method === 'POST')).toBe(true))
    expect(await screen.findByRole('button', { name: /Running/ })).toBeDisabled()
  })
})

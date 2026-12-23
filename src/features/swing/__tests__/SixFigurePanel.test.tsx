import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthSession, Role } from '../../auth/authApi'
import { useAuthStore } from '../../auth/authStore'
import { SixFigurePanel } from '../SixFigurePanel'
import type { SixFigureState } from '../sixFigureApi'

function session(role: Role): AuthSession {
  return {
    accessToken: 'token-123',
    tokenType: 'bearer',
    expiresAt: Date.now() + 60_000,
    user: { id: 1, role, email: 'a@b.co', phone: null, canCreateAdmins: false },
  }
}

const state: SixFigureState = {
  rules: {
    rsiPeriod: 14,
    month: [38, 40],
    patterns: ['Hammer', 'Inverted hammer', 'Bullish engulfing', 'Bullish harami', 'Piercing', 'Morning star'],
    runAt: '16:00',
  },
  running: null,
  lastError: null,
  nextRunAt: '2027-01-01T16:00:00+05:30',
  result: {
    rows: [
      {
        symbol: 'AAA', name: 'Aaa Ltd', segment: 'F&O', token: '1', close: 1500.5, candleDate: '2026-12-24',
        rsiMonth: 39.12, patterns: ['Hammer', 'Bullish engulfing'], weekStart: '2026-12-21', weekEnd: '2026-12-24',
        future: { symbol: 'AAA27JANFUT', token: 'f1', expiry: '2027-01-26', lastPrice: 1510.25, priceDate: '2026-12-24' },
        call: { symbol: 'AAA27JAN1500CE', token: 'c1', expiry: '2027-01-26', strike: 1500, lastPrice: null, priceDate: null },
      },
      {
        symbol: 'BBB', name: 'Bbb Ltd', segment: 'Equity', token: '2', close: 99.9, candleDate: '2026-12-24',
        rsiMonth: 38.5, patterns: ['Morning star'], weekStart: '2026-12-21', weekEnd: '2026-12-24', future: null, call: null,
      },
    ],
    total: 10,
    scanned: 9,
    failed: 0,
    notEnoughHistory: 2,
    noRecentData: 1,
    monthBand: 5,
    asOf: '2026-12-24',
    errors: [],
    officialClose: true,
    weekComplete: true,
    trigger: 'schedule',
    startedAt: '2026-12-24T16:00:00+05:30',
    finishedAt: '2026-12-24T16:12:00+05:30',
  },
}

function respond(body: SixFigureState) {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }))))
}

/** A stand-in server: GET returns the state, POST starts a run that then stays running. */
function mockApi() {
  let current: SixFigureState = state
  const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === 'POST') {
      current = { ...state, running: { trigger: 'manual', startedAt: '2026-12-24T17:00:00+05:30', done: 0, total: 0, waiting: 'gfs' } }
    }
    return Promise.resolve(new Response(JSON.stringify(current), { status: 200, headers: { 'Content-Type': 'application/json' } }))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('SixFigurePanel', () => {
  beforeEach(() => useAuthStore.setState({ session: session('user') }))
  afterEach(() => {
    vi.unstubAllGlobals()
    useAuthStore.setState({ session: null })
  })

  it('shows a user only the symbol, segment, future and ATM call', async () => {
    mockApi()
    render(<SixFigurePanel />)
    const row = (await screen.findByText('AAA')).closest('tr')
    expect(row).not.toBeNull()
    const cells = within(row as HTMLElement)
    expect(cells.getByText('F&O')).toBeInTheDocument()
    expect(cells.getByText('AAA27JANFUT')).toBeInTheDocument()
    expect(cells.getByText('AAA27JAN1500CE')).toBeInTheDocument()
    for (const header of ['Pattern', 'Week', 'Close', 'Monthly RSI']) {
      expect(screen.queryByRole('columnheader', { name: header })).toBeNull()
    }
    expect(cells.queryByText('Hammer')).toBeNull()
    expect(cells.queryByText('1,500.50')).toBeNull()
    expect(cells.queryByText('39.12')).toBeNull()
  })

  it('lists each match with its patterns, future and ATM call', async () => {
    useAuthStore.setState({ session: session('admin') })
    mockApi()
    render(<SixFigurePanel />)
    const row = (await screen.findByText('AAA')).closest('tr')
    expect(row).not.toBeNull()
    const cells = within(row as HTMLElement)
    expect(cells.getByText('Hammer')).toBeInTheDocument()
    expect(cells.getByText('Bullish engulfing')).toBeInTheDocument()
    expect(cells.getByText('1,500.50')).toBeInTheDocument()
    expect(cells.getByText('AAA27JANFUT')).toBeInTheDocument()
    expect(cells.getByText('1,510.25')).toBeInTheDocument()
    expect(cells.getByText('AAA27JAN1500CE')).toBeInTheDocument()
    expect(cells.getByText(/Strike 1,500/)).toBeInTheDocument()
    expect(cells.getByText('No price')).toBeInTheDocument()
  })

  it('hides the RSI, rules, run details and Run now from a user', async () => {
    respond({ ...state, lastError: 'RuntimeError: boom' })
    render(<SixFigurePanel />)
    await screen.findByText('AAA')
    expect(screen.queryByRole('columnheader', { name: 'Monthly RSI' })).toBeNull()
    expect(screen.queryByText('39.12')).toBeNull()
    expect(screen.queryByRole('region', { name: 'Rules' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Run details' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Run now/ })).toBeNull()
    expect(screen.queryByText(/The last run failed/)).toBeNull()
  })

  it('shows an admin the monthly RSI and Run now, but not the rules or the run details', async () => {
    useAuthStore.setState({ session: session('admin') })
    respond({ ...state, lastError: 'RuntimeError: boom' })
    render(<SixFigurePanel />)
    await screen.findByText('AAA')
    expect(screen.getByRole('columnheader', { name: 'Monthly RSI' })).toBeInTheDocument()
    expect(screen.getByText('39.12')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Run now/ })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Rules' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Run details' })).toBeNull()
    expect(screen.queryByText(/stocks checked/)).toBeNull()
    expect(screen.queryByText(/The last run failed/)).toBeNull()
  })

  it('shows the developer the rules, the run details and the monthly RSI', async () => {
    useAuthStore.setState({ session: session('super_admin') })
    mockApi()
    render(<SixFigurePanel />)
    await screen.findByText('AAA')
    expect(screen.getByText('RSI(14) 38 to 40')).toBeInTheDocument()
    expect(screen.getByText(/Any of: Hammer, Inverted hammer/)).toBeInTheDocument()
    expect(screen.getByText(/9 of 10 stocks checked · 5 in the monthly RSI band/)).toBeInTheDocument()
    expect(screen.getByText(/last trading day of each week. Next: 01 Jan 2027, 16:00/)).toBeInTheDocument()
    expect(screen.getByText('39.12')).toBeInTheDocument()
    expect(screen.getByText(/NSE official prices/)).toBeInTheDocument()
  })

  it.each(['super_admin', 'admin'] as const)('lets %s run it now', async (role) => {
    useAuthStore.setState({ session: session(role) })
    const fetchMock = mockApi()
    render(<SixFigurePanel />)
    await userEvent.click(await screen.findByRole('button', { name: /Run now/ }))
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url, init]) => String(url).endsWith('/api/swing/six-figure/run') && init?.method === 'POST')).toBe(true),
    )
    expect(await screen.findByRole('button', { name: /Running/ })).toBeDisabled()
    if (role === 'super_admin') {
      expect(screen.getByText(/waiting for the Short term Future Strategy run to finish/)).toBeInTheDocument()
    }
  })

  it('warns the developer when prices are provisional or the week was still forming', async () => {
    useAuthStore.setState({ session: session('super_admin') })
    respond({ ...state, result: state.result && { ...state.result, officialClose: false, weekComplete: false } })
    render(<SixFigurePanel />)
    expect(await screen.findByText(/NSE hadn't published the day's official prices yet/)).toBeInTheDocument()
    expect(screen.getByText(/the latest weekly candle was still forming/)).toBeInTheDocument()
  })

  it('filters by segment and drops the F&O columns for Equity', async () => {
    mockApi()
    render(<SixFigurePanel />)
    await screen.findByText('AAA')
    await userEvent.click(screen.getByRole('tab', { name: /Equity/ }))
    expect(screen.queryByText('AAA')).toBeNull()
    expect(screen.getByText('BBB')).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'ATM Call' })).toBeNull()
    await userEvent.click(screen.getByRole('tab', { name: /F&O/ }))
    expect(screen.getByText('AAA')).toBeInTheDocument()
    expect(screen.queryByText('BBB')).toBeNull()
    expect(screen.getByRole('columnheader', { name: 'ATM Call' })).toBeInTheDocument()
  })
})

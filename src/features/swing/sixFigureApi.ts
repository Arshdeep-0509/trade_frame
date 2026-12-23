/** Client for the backend's /api/swing/six-figure (six_figure.py) — the 6 Figure Strategy screener. */
import { apiRequest } from '../auth/authFetch'

export type SixFigureSegment = 'F&O' | 'Equity'

export type SixFigurePattern =
  | 'Hammer'
  | 'Inverted hammer'
  | 'Bullish engulfing'
  | 'Bullish harami'
  | 'Piercing'
  | 'Morning star'

export interface SixFigureContract {
  symbol: string
  token: string
  /** YYYY-MM-DD */
  expiry: string
  /** The contract's latest daily close, or null when it couldn't be fetched. */
  lastPrice: number | null
  /** The date of that close (YYYY-MM-DD), or null. */
  priceDate: string | null
}

export interface SixFigureCall extends SixFigureContract {
  strike: number
}

export interface SixFigureRow {
  symbol: string
  name: string
  segment: SixFigureSegment
  token: string
  close: number
  /** The latest daily candle's date (YYYY-MM-DD). */
  candleDate: string
  rsiMonth: number
  patterns: SixFigurePattern[]
  /** The weekly candle the patterns were read on (YYYY-MM-DD, first and last trading day). */
  weekStart: string
  weekEnd: string
  /** F&O stocks only: the stock future and the ATM call. */
  future: SixFigureContract | null
  call: SixFigureCall | null
}

export interface SixFigurePerf {
  totalSeconds: number
  nseSyncSeconds: number
  waitSeconds: number
  universeSeconds: number
  nsePrepareSeconds: number
  scanSeconds: number
  contractSeconds: number
  fetchSeconds: number
  computeSeconds: number
  rateLimitRetries: number
  workers: number
  lowestConcurrency: number
  skippedInactive: number
  retriedFailures: number
  recoveredOnRetry: number
}

export interface SixFigureResult {
  rows: SixFigureRow[]
  total: number
  scanned: number
  failed: number
  notEnoughHistory: number
  noRecentData: number
  /** Stocks whose monthly RSI was in the band, with or without a pattern. */
  monthBand: number
  asOf: string | null
  errors: string[]
  /** True: the latest day uses NSE's official prices. False: Master Trust's, until NSE publishes. */
  officialClose: boolean
  /** False: the run was before the week's last trading day closed, so the latest week is still forming. */
  weekComplete: boolean
  perf?: SixFigurePerf
  trigger: 'schedule' | 'manual'
  startedAt: string
  finishedAt: string
}

export interface SixFigureState {
  rules: {
    rsiPeriod: number
    month: [number, number]
    patterns: SixFigurePattern[]
    /** HH:MM IST */
    runAt: string
  }
  running: {
    trigger: 'schedule' | 'manual'
    startedAt: string
    done: number
    total: number
    /** What the run is waiting for before it scans: NSE's prices, or a GFS run to finish. */
    waiting: 'prices' | 'gfs' | null
  } | null
  lastError: string | null
  nextRunAt: string | null
  result: SixFigureResult | null
}

export function getSixFigureState(): Promise<SixFigureState> {
  return apiRequest<SixFigureState>('/api/swing/six-figure')
}

/** The developer and admins: starts a run now. */
export function runSixFigure(): Promise<SixFigureState> {
  return apiRequest<SixFigureState>('/api/swing/six-figure/run', { method: 'POST' })
}

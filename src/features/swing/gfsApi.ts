/** Client for the backend's /api/swing/gfs (swing_gfs.py) — the Short term Future Strategy RSI screener. */
import { apiRequest } from '../auth/authFetch'

export type GfsSegment = 'F&O' | 'Equity'

export interface GfsRow {
  symbol: string
  name: string
  segment: GfsSegment
  token: string
  close: number
  /** The latest daily candle's date (YYYY-MM-DD). */
  candleDate: string
  rsiMonth: number
  rsiWeek: number
  rsiDay: number
}

export interface GfsPerf {
  totalSeconds: number
  nseSyncSeconds: number
  universeSeconds: number
  nsePrepareSeconds: number
  scanSeconds: number
  /** Summed over the worker threads, so it can exceed scanSeconds. */
  fetchSeconds: number
  computeSeconds: number
  rateLimitRetries: number
  workers: number
  lowestConcurrency: number
  skippedInactive: number
  retriedFailures: number
  recoveredOnRetry: number
}

export interface GfsResult {
  rows: GfsRow[]
  total: number
  scanned: number
  failed: number
  notEnoughHistory: number
  noRecentData: number
  /** The newest daily candle seen in the run (YYYY-MM-DD), or null. */
  asOf: string | null
  errors: string[]
  /** True: the latest day's closes are NSE's official ones (bhavcopy). False: Master Trust's, until NSE publishes. */
  officialClose?: boolean
  /** How the run went: seconds per phase, Master Trust rate limits, stocks skipped or retried. */
  perf?: GfsPerf
  trigger: 'schedule' | 'manual'
  startedAt: string
  finishedAt: string
}

export interface GfsState {
  rules: {
    rsiPeriod: number
    monthAbove: number
    week: [number, number]
    day: [number, number]
    /** HH:MM IST */
    runAt: string
  }
  running: { trigger: 'schedule' | 'manual'; startedAt: string; done: number; total: number } | null
  lastError: string | null
  nextRunAt: string | null
  result: GfsResult | null
}

export function getGfsState(): Promise<GfsState> {
  return apiRequest<GfsState>('/api/swing/gfs')
}

/** Developer only: starts a run now. */
export function runGfs(): Promise<GfsState> {
  return apiRequest<GfsState>('/api/swing/gfs/run', { method: 'POST' })
}

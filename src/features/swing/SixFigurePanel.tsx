import { useCallback, useEffect, useMemo, useState } from 'react'
import { Play, RefreshCw, TrendingUp } from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from '../../components/ui/Table'
import { cn } from '../../lib/cn'
import { formatISTDate, formatISTTime, formatNumber } from '../../lib/formatters'
import { DEVELOPER_ROLE } from '../auth/authApi'
import { useAuthStore } from '../auth/authStore'
import {
  getSixFigureState,
  runSixFigure,
  type SixFigureContract,
  type SixFigureSegment,
  type SixFigureState,
} from './sixFigureApi'

const POLL_RUNNING_MS = 2_000
const POLL_IDLE_MS = 60_000

type SegmentFilter = 'All' | SixFigureSegment
const SEGMENT_FILTERS: SegmentFilter[] = ['All', 'F&O', 'Equity']

function formatWhen(iso: string): string {
  const date = new Date(iso)
  return `${formatISTDate(date)}, ${formatISTTime(date)} IST`
}

function formatDuration(totalSeconds: number): string {
  const seconds = Math.round(totalSeconds)
  const minutes = Math.floor(seconds / 60)
  return minutes > 0 ? `${minutes}m ${seconds % 60}s` : `${seconds}s`
}

function formatDay(isoDate: string): string {
  return formatISTDate(new Date(`${isoDate}T12:00:00+05:30`))
}

/** /swing-trade/six-figure — 6 Figure Strategy: stocks whose monthly RSI is in the band and whose latest weekly
 * candle forms a bullish pattern, with the future and ATM call for F&O stocks. The developer and admins can run it
 * and see the pattern, week, close and monthly RSI columns (a user sees only symbol, segment and the contracts); only
 * the developer sees the rules and the run details. */
export function SixFigurePanel() {
  const role = useAuthStore((s) => s.session?.user.role ?? null)
  const isDeveloper = role === DEVELOPER_ROLE
  const isStaff = isDeveloper || role === 'admin'
  const [state, setState] = useState<SixFigureState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)
  const [segment, setSegment] = useState<SegmentFilter>('All')

  const refresh = useCallback(
    () =>
      getSixFigureState().then(
        (next) => {
          setState(next)
          setError(null)
        },
        (err: unknown) => setError(err instanceof Error ? err.message : 'Could not load the results.'),
      ),
    [],
  )

  const running = state?.running ?? null
  const isRunning = running !== null
  useEffect(() => {
    void refresh()
    const id = window.setInterval(() => void refresh(), isRunning ? POLL_RUNNING_MS : POLL_IDLE_MS)
    return () => window.clearInterval(id)
  }, [refresh, isRunning])

  async function runNow() {
    setStarting(true)
    try {
      setState(await runSixFigure())
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the run.')
    } finally {
      setStarting(false)
    }
  }

  const result = state?.result ?? null
  const rows = useMemo(
    () => (result?.rows ?? []).filter((row) => segment === 'All' || row.segment === segment),
    [result, segment],
  )
  const counts = useMemo(() => {
    const all = result?.rows ?? []
    return { All: all.length, 'F&O': all.filter((r) => r.segment === 'F&O').length, Equity: all.filter((r) => r.segment === 'Equity').length }
  }, [result])
  const showFno = segment !== 'Equity'

  const rules = state?.rules

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold text-text-primary">6 Figure Strategy</h1>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" onClick={() => void refresh()} aria-label="Refresh">
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
          {isStaff && (
            <Button size="sm" variant="primary" onClick={() => void runNow()} disabled={starting || running !== null}>
              <Play className="h-3.5 w-3.5" /> {running ? 'Running…' : 'Run now'}
            </Button>
          )}
        </div>
      </div>

      {isDeveloper && rules && (
        <section aria-label="Rules" className="grid gap-2 sm:grid-cols-2">
          <RuleCard title="Monthly" text={`RSI(${rules.rsiPeriod}) ${rules.month[0]} to ${rules.month[1]}`} />
          <RuleCard title="Weekly" text={`Any of: ${rules.patterns.join(', ')}`} />
        </section>
      )}

      {isDeveloper && (
        <section aria-label="Run details" className="flex flex-col gap-1 rounded-lg border border-border bg-panel px-4 py-3 text-xs text-text-secondary">
          {running ? (
            <RunProgress running={running} />
          ) : result ? (
            <>
              <p className="text-sm font-medium text-text-primary">
                Last run {formatWhen(result.finishedAt)}
                {result.asOf && <> on the prices of {formatDay(result.asOf)}</>}
              </p>
              <p>
                {result.trigger === 'manual' ? 'Run by hand' : 'Scheduled run'} · {result.scanned} of {result.total} stocks checked ·{' '}
                {result.monthBand} in the monthly RSI band
                {result.perf && <> · took {formatDuration(result.perf.totalSeconds)}</>}
                {result.officialClose && <> · NSE official prices</>}
              </p>
              {!result.officialClose && (
                <p className="text-warning">
                  NSE hadn't published the day's official prices yet, so the latest day uses Master Trust's prices. This
                  updates by itself once NSE publishes them.
                </p>
              )}
              {!result.weekComplete && (
                <p className="text-warning">This run was before the week closed, so the latest weekly candle was still forming.</p>
              )}
            </>
          ) : (
            state && <p>Not run yet.</p>
          )}
          {result && !running && (result.notEnoughHistory > 0 || result.noRecentData > 0 || result.failed > 0) && (
            <p className="text-text-muted">
              {result.notEnoughHistory > 0 && <>{result.notEnoughHistory} without enough history for a monthly RSI. </>}
              {result.noRecentData > 0 && <>{result.noRecentData} with no recent trading. </>}
              {result.failed > 0 && <>{result.failed} could not be loaded.</>}
            </p>
          )}
          {state?.nextRunAt && rules && (
            <p className="text-text-muted">
              Runs at {rules.runAt} IST on the last trading day of each week. Next: {formatWhen(state.nextRunAt)}.
            </p>
          )}
        </section>
      )}

      {(error ?? (isDeveloper ? state?.lastError : null)) && (
        <p role="alert" className="rounded border border-bearish/40 bg-bearish/10 px-3 py-2 text-xs text-bearish-text">
          {error ?? `The last run failed: ${state?.lastError}`}
        </p>
      )}

      {result && (
        <section className="flex flex-col gap-2">
          <div role="tablist" aria-label="Segment" className="flex gap-1">
            {SEGMENT_FILTERS.map((option) => (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={segment === option}
                onClick={() => setSegment(option)}
                className={cn(
                  'rounded-md border px-3 py-1.5 text-xs font-medium transition-colors',
                  segment === option ? 'border-neutral/50 bg-neutral/10 text-neutral' : 'border-border text-text-secondary hover:text-text-primary',
                )}
              >
                {option} <span className="text-text-muted">{counts[option]}</span>
              </button>
            ))}
          </div>

          <div className="overflow-x-auto rounded-lg border border-border bg-panel">
            {rows.length === 0 ? (
              <EmptyState
                icon={<TrendingUp className="h-6 w-6" />}
                title="No stocks match"
                description="No stock met both rules in the last run."
              />
            ) : (
              <Table>
                <TableHead>
                  <tr>
                    <TableHeaderCell className="py-2">Symbol</TableHeaderCell>
                    <TableHeaderCell className="py-2">Segment</TableHeaderCell>
                    {isStaff && (
                      <>
                        <TableHeaderCell className="py-2">Pattern</TableHeaderCell>
                        <TableHeaderCell className="py-2">Week</TableHeaderCell>
                        <TableHeaderCell className="py-2 text-right">Close</TableHeaderCell>
                        <TableHeaderCell className="py-2 text-right">Monthly RSI</TableHeaderCell>
                      </>
                    )}
                    {showFno && (
                      <>
                        <TableHeaderCell className="py-2">Future</TableHeaderCell>
                        <TableHeaderCell className="py-2">ATM Call</TableHeaderCell>
                      </>
                    )}
                  </tr>
                </TableHead>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.token}>
                      <TableCell className="py-2">
                        <div className="font-medium">{row.symbol}</div>
                        <div className="max-w-[14rem] truncate text-[11px] text-text-muted" title={row.name}>
                          {row.name}
                        </div>
                      </TableCell>
                      <TableCell className="py-2">
                        <Badge variant={row.segment === 'F&O' ? 'neutral' : 'default'}>{row.segment}</Badge>
                      </TableCell>
                      {isStaff && (
                        <>
                          <TableCell className="py-2">
                            <div className="flex flex-wrap gap-1">
                              {row.patterns.map((pattern) => (
                                <Badge key={pattern} variant="bullish">
                                  {pattern}
                                </Badge>
                              ))}
                            </div>
                          </TableCell>
                          <TableCell className="py-2 whitespace-nowrap text-xs text-text-secondary">
                            {formatDay(row.weekStart)} – {formatDay(row.weekEnd)}
                          </TableCell>
                          <TableCell className="py-2 text-right font-mono tabular-nums">{formatNumber(row.close)}</TableCell>
                          <TableCell className="py-2 text-right font-mono tabular-nums">{formatNumber(row.rsiMonth)}</TableCell>
                        </>
                      )}
                      {showFno && (
                        <>
                          <TableCell className="py-2">
                            <ContractCell contract={row.future} />
                          </TableCell>
                          <TableCell className="py-2">
                            <ContractCell contract={row.call} detail={row.call ? `Strike ${formatNumber(row.call.strike)}` : undefined} />
                          </TableCell>
                        </>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </section>
      )}
    </div>
  )
}

function ContractCell({ contract, detail }: { contract: SixFigureContract | null; detail?: string }) {
  if (!contract) return <span className="text-text-muted">—</span>
  return (
    <div className="text-xs">
      <div className="font-medium text-text-primary">{contract.symbol}</div>
      <div className="text-[11px] text-text-muted">
        {detail && <>{detail} · </>}Exp {formatDay(contract.expiry)}
      </div>
      <div className="font-mono tabular-nums">
        {contract.lastPrice === null ? <span className="text-text-muted">No price</span> : formatNumber(contract.lastPrice)}
      </div>
    </div>
  )
}

function RuleCard({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-lg border border-border bg-panel px-4 py-3">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">{title}</div>
      <div className="mt-1 text-sm font-medium text-text-primary">{text}</div>
    </div>
  )
}

function RunProgress({ running }: { running: NonNullable<SixFigureState['running']> }) {
  const { done, total, trigger, waiting } = running
  const percent = total > 0 ? Math.round((done / total) * 100) : 0
  const what =
    waiting === 'gfs'
      ? 'waiting for the Short term Future Strategy run to finish…'
      : waiting === 'prices'
        ? 'updating NSE prices…'
        : total > 0
          ? `${done} of ${total} stocks checked`
          : 'loading the stock list…'
  return (
    <div role="status" className="flex flex-col gap-1.5">
      <p>
        {trigger === 'manual' ? 'Running now' : 'Scheduled run in progress'} — {what}
      </p>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface">
        <div className="h-full bg-neutral transition-[width] duration-500" style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}

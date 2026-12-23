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
import { getGfsState, runGfs, type GfsSegment, type GfsState } from './gfsApi'

const POLL_RUNNING_MS = 2_000
const POLL_IDLE_MS = 60_000

type SegmentFilter = 'All' | GfsSegment
const SEGMENT_FILTERS: SegmentFilter[] = ['All', 'F&O', 'Equity']

function formatWhen(iso: string): string {
  const date = new Date(iso)
  return `${formatISTDate(date)}, ${formatISTTime(date)} IST`
}

/** 754 -> "12m 34s", 42 -> "42s". */
function formatDuration(totalSeconds: number): string {
  const seconds = Math.round(totalSeconds)
  const minutes = Math.floor(seconds / 60)
  return minutes > 0 ? `${minutes}m ${seconds % 60}s` : `${seconds}s`
}

function formatDay(isoDate: string): string {
  return formatISTDate(new Date(`${isoDate}T12:00:00+05:30`))
}

/** /swing-trade/short-term-future-strategy — Short term Future Strategy: the stocks whose monthly, weekly and daily RSI all meet
 * the rules. The rules, the run details and the three RSI columns are shown to the developer only; everyone else sees
 * the list (symbol, segment, close). */
export function GfsPanel() {
  const isDeveloper = useAuthStore((s) => s.session?.user.role === DEVELOPER_ROLE)
  const [state, setState] = useState<GfsState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)
  const [segment, setSegment] = useState<SegmentFilter>('All')

  const refresh = useCallback(
    () =>
      getGfsState().then(
        (next) => {
          setState(next)
          setError(null)
        },
        (err: unknown) => setError(err instanceof Error ? err.message : 'Could not load the results.'),
      ),
    [],
  )

  // Polls quickly while a run is going (its progress), slowly otherwise (to pick up the daily run).
  // Keyed on a boolean: `running` is a new object on every poll, which would restart this each time.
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
      setState(await runGfs())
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

  const rules = state?.rules

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold text-text-primary">Short term Future Strategy</h1>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" onClick={() => void refresh()} aria-label="Refresh">
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
          {isDeveloper && (
            <Button size="sm" variant="primary" onClick={() => void runNow()} disabled={starting || running !== null}>
              <Play className="h-3.5 w-3.5" /> {running ? 'Running…' : 'Run now'}
            </Button>
          )}
        </div>
      </div>

      {isDeveloper && rules && (
        <section aria-label="Rules" className="grid gap-2 sm:grid-cols-3">
          <RuleCard title="Monthly" text={`RSI(${rules.rsiPeriod}) above ${rules.monthAbove}`} />
          <RuleCard title="Weekly" text={`RSI(${rules.rsiPeriod}) ${rules.week[0]} to ${rules.week[1]}`} />
          <RuleCard title="Daily" text={`RSI(${rules.rsiPeriod}) ${rules.day[0]} to ${rules.day[1]}`} />
        </section>
      )}

      {isDeveloper && (
        <section aria-label="Run details" className="flex flex-col gap-1 rounded-lg border border-border bg-panel px-4 py-3 text-xs text-text-secondary">
          {running ? (
            <RunProgress done={running.done} total={running.total} trigger={running.trigger} />
          ) : result ? (
            <>
              <p className="text-sm font-medium text-text-primary">
                Latest RSI calculated {formatWhen(result.finishedAt)}
                {result.asOf && <> from the closing prices of {formatDay(result.asOf)}</>}
              </p>
              <p>
                {result.trigger === 'manual' ? 'Run by the developer' : 'Scheduled run'} · {result.scanned} of {result.total} stocks checked
                {result.perf && <> · took {formatDuration(result.perf.totalSeconds)}</>}
                {result.officialClose === true && <> · NSE official closing prices</>}
              </p>
              {result.officialClose === false && (
                <p className="text-warning">
                  NSE hadn't published the day's official prices yet, so the latest day uses Master Trust's prices. This
                  updates by itself once NSE publishes them.
                </p>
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
              Runs every trading day at {rules.runAt} IST. Next: {formatWhen(state.nextRunAt)}.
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

          <div className="rounded-lg border border-border bg-panel">
            {rows.length === 0 ? (
              <EmptyState
                icon={<TrendingUp className="h-6 w-6" />}
                title="No stocks match"
                description="No stock met all three RSI rules in the last run."
              />
            ) : (
              <Table>
                <TableHead>
                  <tr>
                    <TableHeaderCell className="py-2">Symbol</TableHeaderCell>
                    <TableHeaderCell className="py-2">Segment</TableHeaderCell>
                    <TableHeaderCell className="py-2 text-right">Close</TableHeaderCell>
                    {isDeveloper && (
                      <>
                        <TableHeaderCell className="py-2 text-right">Monthly RSI</TableHeaderCell>
                        <TableHeaderCell className="py-2 text-right">Weekly RSI</TableHeaderCell>
                        <TableHeaderCell className="py-2 text-right">Daily RSI</TableHeaderCell>
                      </>
                    )}
                  </tr>
                </TableHead>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.token}>
                      <TableCell className="py-2">
                        <div className="font-medium">{row.symbol}</div>
                        <div className="max-w-[16rem] truncate text-[11px] text-text-muted" title={row.name}>
                          {row.name}
                        </div>
                      </TableCell>
                      <TableCell className="py-2">
                        <Badge variant={row.segment === 'F&O' ? 'neutral' : 'default'}>{row.segment}</Badge>
                      </TableCell>
                      <TableCell className="py-2 text-right font-mono tabular-nums">{formatNumber(row.close)}</TableCell>
                      {isDeveloper && (
                        <>
                          <TableCell className="py-2 text-right font-mono tabular-nums">{formatNumber(row.rsiMonth)}</TableCell>
                          <TableCell className="py-2 text-right font-mono tabular-nums">{formatNumber(row.rsiWeek)}</TableCell>
                          <TableCell className="py-2 text-right font-mono tabular-nums">{formatNumber(row.rsiDay)}</TableCell>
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

function RuleCard({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-lg border border-border bg-panel px-4 py-3">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">{title}</div>
      <div className="mt-1 text-sm font-medium text-text-primary">{text}</div>
    </div>
  )
}

function RunProgress({ done, total, trigger }: { done: number; total: number; trigger: 'schedule' | 'manual' }) {
  const percent = total > 0 ? Math.round((done / total) * 100) : 0
  return (
    <div role="status" className="flex flex-col gap-1.5">
      <p>
        {trigger === 'manual' ? 'Running now' : 'Scheduled run in progress'} — {total > 0 ? `${done} of ${total} stocks checked` : 'loading the stock list…'}
      </p>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface">
        <div className="h-full bg-neutral transition-[width] duration-500" style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}

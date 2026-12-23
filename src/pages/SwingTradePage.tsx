import { Navigate, useParams } from 'react-router-dom'
import { TrendingUp } from 'lucide-react'
import { EmptyState } from '../components/ui/EmptyState'
import { GfsPanel } from '../features/swing/GfsPanel'
import { SixFigurePanel } from '../features/swing/SixFigurePanel'
import { RENAMED_SWING_SLUGS, SWING_STRATEGIES, swingStrategyPath } from '../features/swing/strategies'

/** /swing-trade/:slug — one swing-trade strategy's page. Strategies without rules yet stay blank. */
export function SwingStrategyPage() {
  const { slug } = useParams()
  const renamed = slug ? RENAMED_SWING_SLUGS[slug] : undefined
  if (renamed) return <Navigate to={swingStrategyPath(renamed)} replace />
  const strategy = SWING_STRATEGIES.find((s) => s.slug === slug)
  if (!strategy) return <Navigate to="/rsi-ha" replace />
  if (strategy.slug === 'short-term-future-strategy') return <GfsPanel />
  if (strategy.slug === 'six-figure') return <SixFigurePanel />

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4 p-4 md:p-6">
      <h1 className="text-lg font-semibold text-text-primary">{strategy.label}</h1>
      <section className="rounded-lg border border-border bg-panel">
        <EmptyState icon={<TrendingUp className="h-6 w-6" />} title="Nothing here yet" description="This strategy hasn't been set up." />
      </section>
    </div>
  )
}

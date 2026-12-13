import { Bot } from 'lucide-react'
import { EmptyState } from '../components/ui/EmptyState'

/** /algo-trade — blank until its contents are defined. */
export function AlgoTradePage() {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4 p-4 md:p-6">
      <h1 className="text-lg font-semibold text-text-primary">Algo Trade</h1>
      <section className="rounded-lg border border-border bg-panel">
        <EmptyState icon={<Bot className="h-6 w-6" />} title="Nothing here yet" description="This page hasn't been set up." />
      </section>
    </div>
  )
}

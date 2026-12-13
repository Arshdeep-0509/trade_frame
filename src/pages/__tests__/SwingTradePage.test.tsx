import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SwingStrategyPage } from '../SwingTradePage'

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/swing-trade/:slug" element={<><Where /><SwingStrategyPage /></>} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('SwingStrategyPage', () => {
  // The Short term Future Strategy page loads its results; no server here.
  beforeEach(() => vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {}))))
  afterEach(() => vi.unstubAllGlobals())

  it('opens a strategy at its own address', () => {
    renderAt('/swing-trade/short-term-future-strategy')
    expect(screen.getByTestId('where')).toHaveTextContent('/swing-trade/short-term-future-strategy')
    expect(screen.getByRole('heading', { name: 'Short term Future Strategy' })).toBeInTheDocument()
  })

  it('sends the old Grandfather-Father-Son address on to Short term Future Strategy', () => {
    renderAt('/swing-trade/grandfather-father-son')
    expect(screen.getByTestId('where')).toHaveTextContent('/swing-trade/short-term-future-strategy')
  })
})

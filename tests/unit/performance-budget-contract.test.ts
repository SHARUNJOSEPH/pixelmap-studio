import { describe, expect, it } from 'vitest'
import { defaultPerformanceBudgets } from '../../src/infrastructure/platform/performance-monitor'

describe('performance budget contract', () => {
  it('keeps the release thresholds explicit', () => {
    expect(defaultPerformanceBudgets.homeColdStart.budgetMs).toBe(2000)
    expect(defaultPerformanceBudgets.projectOpen.budgetMs).toBe(1000)
    expect(defaultPerformanceBudgets.screenCalculation.budgetMs).toBe(100)
    expect(defaultPerformanceBudgets.inputResponse.budgetMs).toBe(50)
  })
})

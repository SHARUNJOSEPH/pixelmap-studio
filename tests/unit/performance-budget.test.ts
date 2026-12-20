import { describe, expect, it } from 'vitest'
import { measureBudget, performanceBudgets } from '../../src/infrastructure/platform/performance-budget'

describe('performance budgets', () => {
  it('records a passing synchronous measurement', () => {
    const measurement = measureBudget(performanceBudgets.inputResponse, () => undefined)
    expect(measurement.passed).toBe(true)
    expect(measurement.budgetMs).toBe(50)
  })
})

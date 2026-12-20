export type PerformanceBudget = {
  name: string
  budgetMs: number
}

export const performanceBudgets = {
  homeColdStart: { name: 'home-cold-start', budgetMs: 2000 },
  projectOpen: { name: 'project-open', budgetMs: 1000 },
  screenCalculation: { name: 'screen-calculation', budgetMs: 100 },
  inputResponse: { name: 'input-response', budgetMs: 50 },
} as const satisfies Record<string, PerformanceBudget>

export type PerformanceMeasurement = PerformanceBudget & { durationMs: number; passed: boolean }

export function measureBudget(budget: PerformanceBudget, action: () => void): PerformanceMeasurement {
  const start = globalThis.performance?.now?.() ?? Date.now()
  action()
  const end = globalThis.performance?.now?.() ?? Date.now()
  const durationMs = end - start
  return { ...budget, durationMs, passed: durationMs <= budget.budgetMs }
}

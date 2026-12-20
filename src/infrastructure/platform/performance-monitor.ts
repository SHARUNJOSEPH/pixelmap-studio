import { performanceBudgets, type PerformanceBudget, type PerformanceMeasurement } from './performance-budget'

export type PerformanceEvent = PerformanceMeasurement & { timestamp: number }
export type PerformanceMonitor = {
  measure: <T>(budget: PerformanceBudget, operation: () => T) => { value: T; event: PerformanceEvent }
  measureAsync: <T>(budget: PerformanceBudget, operation: () => Promise<T>) => Promise<{ value: T; event: PerformanceEvent }>
  events: () => PerformanceEvent[]
  clear: () => void
}

export function createPerformanceMonitor(clock: () => number = () => globalThis.performance?.now?.() ?? Date.now()): PerformanceMonitor {
  const recorded: PerformanceEvent[] = []
  return {
    measure(budget, operation) {
      const start = clock()
      const value = operation()
      const durationMs = clock() - start
      const event = { ...budget, durationMs, passed: durationMs <= budget.budgetMs, timestamp: Date.now() }
      recorded.push(event)
      return { value, event }
    },
    async measureAsync(budget, operation) {
      const start = clock()
      const value = await operation()
      const durationMs = clock() - start
      const event = { ...budget, durationMs, passed: durationMs <= budget.budgetMs, timestamp: Date.now() }
      recorded.push(event)
      return { value, event }
    },
    events: () => recorded.map((event) => ({ ...event })),
    clear: () => { recorded.length = 0 },
  }
}

export const defaultPerformanceBudgets = performanceBudgets

export function measureNextFrame(budget: PerformanceBudget = defaultPerformanceBudgets.inputResponse): void {
  const start = globalThis.performance?.now?.() ?? Date.now()
  const publish = () => {
    const durationMs = (globalThis.performance?.now?.() ?? Date.now()) - start
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.inputResponseMs = durationMs.toFixed(1)
      document.documentElement.dataset.inputResponseBudget = durationMs <= budget.budgetMs ? 'pass' : 'fail'
    }
  }
  if (typeof globalThis.requestAnimationFrame === 'function') globalThis.requestAnimationFrame(publish)
  else globalThis.queueMicrotask(publish)
}

import { describe, expect, it } from 'vitest'
import { createPerformanceMonitor, measureNextFrame } from '../../src/infrastructure/platform/performance-monitor'

describe('performance monitor', () => {
  it('records a budget result without mutating the operation', () => {
    let now = 10
    const monitor = createPerformanceMonitor(() => now)
    const result = monitor.measure({ name: 'project-open', budgetMs: 1000 }, () => { now = 12; return 'opened' })
    expect(result.value).toBe('opened')
    expect(result.event.durationMs).toBe(2)
    expect(result.event.passed).toBe(true)
    expect(monitor.events()).toHaveLength(1)
  })
  it('can clear measurements between benchmark runs', () => {
    const monitor = createPerformanceMonitor(() => 0)
    monitor.measure({ name: 'input-response', budgetMs: 50 }, () => undefined)
    monitor.clear()
    expect(monitor.events()).toEqual([])
  })
  it('measures asynchronous operations', async () => {
    let now = 0
    const monitor = createPerformanceMonitor(() => now)
    const result = await monitor.measureAsync({ name: 'screen-calculation', budgetMs: 100 }, async () => { now = 8; return 72 })
    expect(result.value).toBe(72)
    expect(result.event.durationMs).toBe(8)
    expect(result.event.passed).toBe(true)
  })
  it('remains safe in non-DOM environments', () => {
    expect(() => measureNextFrame()).not.toThrow()
  })
})

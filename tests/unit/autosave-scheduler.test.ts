import { describe, expect, it, vi } from 'vitest'
import { AutosaveScheduler } from '../../src/infrastructure/storage/autosave-scheduler'

describe('autosave scheduler', () => {
  it('coalesces rapid edits and saves only the latest project', async () => {
    vi.useFakeTimers()
    const save = vi.fn().mockResolvedValue(undefined)
    const scheduler = new AutosaveScheduler(save, 100)

    scheduler.schedule({ revision: 1 })
    scheduler.schedule({ revision: 2 })
    await vi.advanceTimersByTimeAsync(99)
    expect(save).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledWith({ revision: 2 })
    vi.useRealTimers()
  })

  it('flushes a pending edit immediately', async () => {
    vi.useFakeTimers()
    const save = vi.fn().mockResolvedValue(undefined)
    const scheduler = new AutosaveScheduler(save, 1000)
    scheduler.schedule({ revision: 3 })
    await scheduler.flush()
    expect(save).toHaveBeenCalledWith({ revision: 3 })
    vi.useRealTimers()
  })

  it('cancels a matching pending edit without running save', async () => {
    vi.useFakeTimers()
    const save = vi.fn().mockResolvedValue(undefined)
    const scheduler = new AutosaveScheduler<{ projectId: string }>(save, 500)
    scheduler.schedule({ projectId: 'p1' })
    await scheduler.cancel((pending) => pending.projectId === 'p1')
    await vi.advanceTimersByTimeAsync(1000)
    expect(save).not.toHaveBeenCalled()
    vi.useRealTimers()
  })
})


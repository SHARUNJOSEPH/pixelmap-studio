import { calculateScreen, type ScreenCalculation, type ScreenCalculationInput } from './screen-calculation'
import { createPerformanceMonitor, defaultPerformanceBudgets } from '../../infrastructure/platform/performance-monitor'

type CalculationWorker = Worker & { __pixelMapWorker?: true }
type PendingCalculation = { requestId: number; input: ScreenCalculationInput; resolve: (value: ScreenCalculation) => void; reject: (error: unknown) => void; startedAt: number }

let worker: CalculationWorker | undefined
let nextRequestId = 0
let active: PendingCalculation | undefined
let queued: PendingCalculation | undefined

function superseded(request: PendingCalculation): void { request.reject(new Error('Screen calculation superseded by newer input.')) }

function postNext(): void {
  if (!worker || active || !queued) return
  active = queued
  queued = undefined
  active.startedAt = performance.now()
  try { worker.postMessage({ requestId: active.requestId, input: active.input }) }
  catch (error) { const failed = active; active = undefined; failed.reject(error); postNext() }
}

function getWorker(): CalculationWorker {
  if (worker) return worker
  worker = new Worker(new URL('../../workers/screen-calculation.worker.ts', import.meta.url), { type: 'module' }) as CalculationWorker
  worker.onmessage = (event: MessageEvent) => {
    const requestId = event.data?.requestId as number
    const request = active?.requestId === requestId ? active : undefined
    if (!request) return
    active = undefined
    const durationMs = performance.now() - request.startedAt
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.screenCalculationMs = durationMs.toFixed(1)
      document.documentElement.dataset.screenCalculationBudget = durationMs <= defaultPerformanceBudgets.screenCalculation.budgetMs ? 'pass' : 'fail'
    }
    request.resolve(event.data.result as ScreenCalculation)
    postNext()
  }
  worker.onerror = (error) => {
    if (active) active.reject(error)
    if (queued) queued.reject(error)
    active = undefined
    queued = undefined
    worker?.terminate()
    worker = undefined
  }
  return worker
}

export function calculateScreenAsync(input: ScreenCalculationInput): Promise<ScreenCalculation> {
  const monitor = createPerformanceMonitor()
  if (typeof Worker === 'undefined') {
    const measured = monitor.measure(defaultPerformanceBudgets.screenCalculation, () => calculateScreen(input))
    return Promise.resolve(measured.value)
  }

  return new Promise((resolve, reject) => {
    const requestId = ++nextRequestId
    if (queued) superseded(queued)
    queued = { requestId, input, resolve, reject, startedAt: 0 }
    getWorker()
    postNext()
  })
}


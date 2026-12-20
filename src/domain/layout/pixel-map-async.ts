import { generatePixelMap, type PixelMap, type PixelMapInput } from './pixel-map'

let worker: Worker | undefined
let nextRequestId = 0
const pending = new Map<number, { resolve: (value: PixelMap) => void; reject: (error: unknown) => void }>()

function getWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('../../workers/pixel-map.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (event: MessageEvent) => {
    const requestId = event.data?.requestId as number
    const request = pending.get(requestId)
    if (!request) return
    pending.delete(requestId)
    if (event.data.error) request.reject(new Error(event.data.error))
    else request.resolve(event.data.result as PixelMap)
  }
  worker.onerror = (error) => {
    for (const request of pending.values()) request.reject(error)
    pending.clear()
    worker?.terminate()
    worker = undefined
  }
  return worker
}

export function generatePixelMapAsync(input: PixelMapInput): Promise<PixelMap> {
  if (typeof Worker === 'undefined') return Promise.resolve().then(() => generatePixelMap(input))
  return new Promise((resolve, reject) => {
    const requestId = ++nextRequestId
    pending.set(requestId, { resolve, reject })
    try { getWorker().postMessage({ requestId, input }) }
    catch (error) { pending.delete(requestId); reject(error) }
  })
}


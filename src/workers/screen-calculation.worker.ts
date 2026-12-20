import { calculateScreen } from '../domain/led/screen-calculation'

self.onmessage = (event: MessageEvent) => {
  const { requestId, input } = event.data as { requestId: number; input: Parameters<typeof calculateScreen>[0] }
  const result = calculateScreen(input)
  self.postMessage({ requestId, result })
}


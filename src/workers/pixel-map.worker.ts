import { generatePixelMap } from '../domain/layout/pixel-map'

self.onmessage = (event: MessageEvent) => {
  const { requestId, input } = event.data as { requestId: number; input: Parameters<typeof generatePixelMap>[0] }
  try { self.postMessage({ requestId, result: generatePixelMap(input) }) }
  catch (error) { self.postMessage({ requestId, error: error instanceof Error ? error.message : 'Pixel map generation failed.' }) }
}


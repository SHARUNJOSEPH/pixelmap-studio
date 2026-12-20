import { generatePixelMap, type PixelMap, type PixelMapPattern } from './pixel-map'

export type CanvasMapInput = { columns: number; rows: number; pattern: PixelMapPattern; disabledPanels: string[] }

export function buildCanvasMap(input: CanvasMapInput): PixelMap { return generatePixelMap(input) }

export function toggleCanvasPanel(disabledPanels: string[], panelKey: string): string[] {
  const next = new Set(disabledPanels)
  if (next.has(panelKey)) next.delete(panelKey)
  else next.add(panelKey)
  return [...next].sort((left, right) => left.localeCompare(right, undefined, { numeric: true }))
}

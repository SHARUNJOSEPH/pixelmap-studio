export type PixelMapPattern = 'row-major' | 'serpentine-row'

export type PixelMapInput = {
  columns: number
  rows: number
  pattern: PixelMapPattern
  disabledPanels: string[]
}

export type PixelMapPanel = {
  key: string
  column: number
  row: number
  sequence: number
  enabled: boolean
}

export type PixelMap = {
  columns: number
  rows: number
  panels: PixelMapPanel[]
  activePanelCount: number
  chains: number[][]
}

export function generatePixelMap(input: PixelMapInput): PixelMap {
  if (!Number.isInteger(input.columns) || !Number.isInteger(input.rows) || input.columns <= 0 || input.rows <= 0) throw new Error('Pixel map dimensions must be positive integers.')
  const disabled = new Set(input.disabledPanels)
  const panels: PixelMapPanel[] = []
  let sequence = 1
  for (let row = 0; row < input.rows; row += 1) {
    const columns = input.pattern === 'serpentine-row' && row % 2 === 1 ? [...Array(input.columns).keys()].reverse() : [...Array(input.columns).keys()]
    for (const column of columns) {
      const key = column + ',' + row
      const enabled = !disabled.has(key)
      panels.push({ key, column, row, sequence: enabled ? sequence : 0, enabled })
      if (enabled) sequence += 1
    }
  }
  const chains: number[][] = []
  let chainRow = -1
  for (const panel of panels) {
    if (!panel.enabled) continue
    const chain = chains[chains.length - 1]
    if (!chain || panel.row !== chainRow) {
      chains.push([panel.sequence])
      chainRow = panel.row
    }
    else chain.push(panel.sequence)
  }
  return { columns: input.columns, rows: input.rows, panels, activePanelCount: sequence - 1, chains }
}


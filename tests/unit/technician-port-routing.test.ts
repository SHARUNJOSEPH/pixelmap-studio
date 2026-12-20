import { describe, expect, it } from 'vitest'
import { routeAcrossProcessorRig, resolveRigUnits, type ProcessorRigUnit } from '../../src/features/pixel-map/multi-processor-layout'

const unit = (index: number): ProcessorRigUnit => ({
  id: `p${index}`,
  name: `Processor ${index}`,
  model: 'Test processor',
  maximumPixels: 10_000_000,
  maximumPixelsPerPort: 400_000,
  outputPorts: 8,
  sparePorts: 0,
  refreshRateHz: 60,
  bitDepth: 8,
})

describe('technician-first processor routing', () => {
  it('splits a wall into clean vertical processor zones and assigns complete rows first', () => {
    const result = routeAcrossProcessorRig({
      topologyId: 's-lr',
      selection: { startRow: 0, startCol: 0, endRow: 4, endCol: 19 },
      panelPxWidth: 128,
      panelPxHeight: 128,
      disabledPanels: [],
      mergedPanels: [],
      rig: resolveRigUnits([unit(1), unit(2)]),
      balancePorts: true,
      panelsPerChain: 999,
      lineColor: '#fff',
      lineWidth: 2,
    })

    expect(result.unroutedPanels).toBe(0)
    expect(result.chainsSummary).toHaveLength(10)
    expect(result.chainsSummary.map((item) => item.panelCount)).toEqual([10, 10, 10, 10, 10, 10, 10, 10, 10, 10])
    expect(result.chainsSummary.map((item) => item.processorIndex)).toEqual([1, 1, 1, 1, 1, 2, 2, 2, 2, 2])
    expect(result.chainsSummary.every((item) => item.pixels === 10 * 128 * 128)).toBe(true)
    expect(result.lines.every((line) => line.processorIndex === 1 || line.processorIndex === 2)).toBe(true)
  })

  it('splits only an oversized row into contiguous port segments', () => {
    const result = routeAcrossProcessorRig({
      topologyId: 's-lr',
      selection: { startRow: 0, startCol: 0, endRow: 0, endCol: 9 },
      panelPxWidth: 128,
      panelPxHeight: 128,
      disabledPanels: [],
      mergedPanels: [],
      rig: resolveRigUnits([{ ...unit(1), outputPorts: 3, maximumPixelsPerPort: 3 * 128 * 128 }]),
      balancePorts: true,
      panelsPerChain: 999,
      lineColor: '#fff',
      lineWidth: 2,
    })

    expect(result.unroutedPanels).toBe(1)
    expect(result.chainsSummary.map((item) => item.panelCount)).toEqual([3, 3, 3])
    expect(result.chainsSummary.map((item) => item.pixels)).toEqual([3 * 128 * 128, 3 * 128 * 128, 3 * 128 * 128])
  })
})

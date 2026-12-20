import { describe, expect, it } from 'vitest'
import {
  buildCompositeMultiDisplayGrid,
  buildProcessorUnitFromProfile,
  resolveRigUnits,
  routeAcrossProcessorRig,
} from '../../src/features/pixel-map/multi-processor-layout'
import { getProcessorProfile } from '../../src/domain/led/processor-profiles'

describe('multi-processor-layout', () => {
  it('combines multiple displays onto one shared processor grid with isolated spacer columns and preserved merges', () => {
    const composite = buildCompositeMultiDisplayGrid([
      {
        key: 'left',
        label: 'Left Wing',
        columns: 4,
        rows: 4,
        cabPxW: 128,
        cabPxH: 128,
        cabWidthM: 0.5,
        cabHeightM: 0.5,
        disabledPanels: ['0,0'],
        mergedPanels: [{ col: 1, row: 1, colSpan: 2, rowSpan: 1 }],
      },
      {
        key: 'right',
        label: 'Right Wing',
        columns: 4,
        rows: 6,
        cabPxW: 128,
        cabPxH: 128,
        cabWidthM: 0.5,
        cabHeightM: 0.5,
        disabledPanels: [],
        mergedPanels: [{ col: 0, row: 0, colSpan: 1, rowSpan: 2 }],
      },
    ])

    // 4 cols + 1 spacer col + 4 cols = 9 columns; max height = 6 rows
    expect(composite.columns).toBe(9)
    expect(composite.rows).toBe(6)
    expect(composite.label).toBe('Left Wing + Right Wing')

    // Spacer column 4 must be disabled on every row
    for (let r = 0; r < 6; r += 1) {
      expect(composite.disabledPanels).toContain(`4,${r}`)
    }
    // Shorter Left Wing's rows 4..5 must be disabled, plus its disabled 0,0
    expect(composite.disabledPanels).toContain('0,0')
    expect(composite.disabledPanels).toContain('0,4')
    expect(composite.disabledPanels).toContain('3,5')

    // Merged span in Right Wing shifts by startCol=5
    expect(composite.mergedPanels).toContainEqual({ col: 1, row: 1, colSpan: 2, rowSpan: 1 })
    expect(composite.mergedPanels).toContainEqual({ col: 5, row: 0, colSpan: 1, rowSpan: 2 })

    expect(composite.regions).toEqual([
      { label: 'Left Wing', startCol: 0, endCol: 3, rows: 4, activePanels: 15, pixels: 15 * 128 * 128 },
      { label: 'Right Wing', startCol: 5, endCol: 8, rows: 6, activePanels: 24, pixels: 24 * 128 * 128 },
    ])
    expect(composite.mixedResolutionWarning).toBeUndefined()
  })

  it('auto-splits a large screen across multiple processors while respecting each processor and port pixel ceiling', () => {
    const mctrl660 = getProcessorProfile('novastar-mctrl660')!
    const unit1 = buildProcessorUnitFromProfile(1, mctrl660, 60, 8)
    const unit2 = buildProcessorUnitFromProfile(2, mctrl660, 60, 8)
    const rig = resolveRigUnits([unit1, unit2])

    // 20x10 of 128x128 px panels = 200 panels = 3,276,800 px > single MCTRL660 (2,600,000 px)
    const routed = routeAcrossProcessorRig({
      topologyId: 's-lr',
      selection: { startCol: 0, startRow: 0, endCol: 19, endRow: 9 },
      panelPxWidth: 128,
      panelPxHeight: 128,
      disabledPanels: [],
      mergedPanels: [],
      rig,
      balancePorts: true,
      panelsPerChain: 39,
      lineColor: '#ff0000',
      lineWidth: 4,
    })

    expect(routed.unroutedPanels).toBe(0)
    expect(routed.unroutedPixels).toBe(0)

    const p1Chains = routed.chainsSummary.filter((c) => c.processorIndex === 1)
    const p2Chains = routed.chainsSummary.filter((c) => c.processorIndex === 2)
    expect(p1Chains.length).toBeGreaterThan(0)
    expect(p2Chains.length).toBeGreaterThan(0)

    const p1Pixels = p1Chains.reduce((sum, c) => sum + c.pixels, 0)
    const p2Pixels = p2Chains.reduce((sum, c) => sum + c.pixels, 0)
    expect(p1Pixels).toBeLessThanOrEqual(mctrl660.maximumPixels)
    expect(p1Pixels + p2Pixels).toBe(200 * 128 * 128)
    for (const c of routed.chainsSummary) {
      expect(c.pixels).toBeLessThanOrEqual(mctrl660.maximumPixelsPerPort)
    }

    const badges = routed.lines.map((l) => l.badgeLabel).filter(Boolean)
    expect(badges).toContain('P1·1')
    expect(badges).toContain('P2·1')

    // Even Left/Right halves + whole-row grouping (10 rows > 4 ports => [3,3,2,2] rows per processor)
    expect(p1Chains.map((c) => c.panelCount)).toEqual([30, 30, 20, 20])
    expect(p2Chains.map((c) => c.panelCount)).toEqual([30, 30, 20, 20])
    expect(routed.lines.filter((l) => l.processorIndex === 1).every((l) => l.x1 < 10 * 128 && l.x2 < 10 * 128)).toBe(true)
    expect(routed.lines.filter((l) => l.processorIndex === 2).every((l) => l.x1 > 10 * 128 && l.x2 > 10 * 128)).toBe(true)
  })

  it('splits 2-processor rigs into even Left/Right halves by default and supports Top/Bottom bands and sequential fallback', () => {
    const mctrl4k = getProcessorProfile('novastar-mctrl4k')!
    const rig = resolveRigUnits([
      buildProcessorUnitFromProfile(1, mctrl4k, 60, 8),
      buildProcessorUnitFromProfile(2, mctrl4k, 60, 8),
    ])

    // 12x6 wall -> Left Half = cols 0..5 (P1), Right Half = cols 6..11 (P2), 1 straight row of 6 panels per port
    const leftRight = routeAcrossProcessorRig({
      topologyId: 's-lr',
      selection: { startCol: 0, startRow: 0, endCol: 11, endRow: 5 },
      panelPxWidth: 128,
      panelPxHeight: 128,
      disabledPanels: [],
      mergedPanels: [],
      rig,
      balancePorts: true,
      panelsPerChain: 39,
      lineColor: '#ff0000',
      lineWidth: 4,
      zoneSplitMode: 'left-right',
    })

    expect(leftRight.unroutedPanels).toBe(0)
    expect(leftRight.chainsSummary).toHaveLength(12)
    expect(leftRight.chainsSummary.filter((c) => c.processorIndex === 1).map((c) => c.panelCount)).toEqual([6, 6, 6, 6, 6, 6])
    expect(leftRight.chainsSummary.filter((c) => c.processorIndex === 2).map((c) => c.panelCount)).toEqual([6, 6, 6, 6, 6, 6])
    expect(leftRight.lines.every((l) => l.y1 === l.y2)).toBe(true)
    expect(leftRight.lines.filter((l) => l.processorIndex === 1).every((l) => l.x1 < 6 * 128 && l.x2 < 6 * 128)).toBe(true)
    expect(leftRight.lines.filter((l) => l.processorIndex === 2).every((l) => l.x1 > 6 * 128 && l.x2 > 6 * 128)).toBe(true)

    // Top/Bottom bands -> Top Half = rows 0..2 (P1), Bottom Half = rows 3..5 (P2), 3 straight rows of 12 panels per processor
    const topBottom = routeAcrossProcessorRig({
      topologyId: 's-lr',
      selection: { startCol: 0, startRow: 0, endCol: 11, endRow: 5 },
      panelPxWidth: 128,
      panelPxHeight: 128,
      disabledPanels: [],
      mergedPanels: [],
      rig,
      balancePorts: true,
      panelsPerChain: 39,
      lineColor: '#ff0000',
      lineWidth: 4,
      zoneSplitMode: 'top-bottom',
    })

    expect(topBottom.unroutedPanels).toBe(0)
    expect(topBottom.chainsSummary).toHaveLength(6)
    expect(topBottom.chainsSummary.filter((c) => c.processorIndex === 1).map((c) => c.panelCount)).toEqual([12, 12, 12])
    expect(topBottom.chainsSummary.filter((c) => c.processorIndex === 2).map((c) => c.panelCount)).toEqual([12, 12, 12])
    expect(topBottom.lines.every((l) => l.y1 === l.y2)).toBe(true)
    expect(topBottom.lines.filter((l) => l.processorIndex === 1).every((l) => l.y1 < 3 * 128 && l.y2 < 3 * 128)).toBe(true)
    expect(topBottom.lines.filter((l) => l.processorIndex === 2).every((l) => l.y1 > 3 * 128 && l.y2 > 3 * 128)).toBe(true)

    // Sequential fallback packs P1 to capacity before spilling onto P2
    const mctrl660 = getProcessorProfile('novastar-mctrl660')!
    const smallRig = resolveRigUnits([
      buildProcessorUnitFromProfile(1, mctrl660, 60, 8),
      buildProcessorUnitFromProfile(2, mctrl660, 60, 8),
    ])
    const sequential = routeAcrossProcessorRig({
      topologyId: 's-lr',
      selection: { startCol: 0, startRow: 0, endCol: 19, endRow: 9 },
      panelPxWidth: 128,
      panelPxHeight: 128,
      disabledPanels: [],
      mergedPanels: [],
      rig: smallRig,
      balancePorts: true,
      panelsPerChain: 39,
      lineColor: '#ff0000',
      lineWidth: 4,
      zoneSplitMode: 'sequential',
      straightLinePerPort: false,
    })
    expect(sequential.unroutedPanels).toBe(0)
    expect(sequential.chainsSummary.filter((c) => c.processorIndex === 1).map((c) => c.panelCount)).toEqual([39, 39, 39, 39])
    expect(sequential.chainsSummary.filter((c) => c.processorIndex === 2).map((c) => c.panelCount)).toEqual([39, 5])
  })

  it('routes 1 straight row or column per port on single-processor walls without mid-row breaks even when a port holds 1.5+ rows', () => {
    const mctrl4k = getProcessorProfile('novastar-mctrl4k')!
    // At 120 Hz, MCTRL4K port limit is 325,000 px = 19 panels (~1.58 rows of 12 panels)
    const singleRig120 = resolveRigUnits([buildProcessorUnitFromProfile(1, mctrl4k, 120, 8)])

    const straightRows = routeAcrossProcessorRig({
      topologyId: 's-lr',
      selection: { startCol: 0, startRow: 0, endCol: 11, endRow: 5 },
      panelPxWidth: 128,
      panelPxHeight: 128,
      disabledPanels: [],
      mergedPanels: [],
      rig: singleRig120,
      balancePorts: true,
      panelsPerChain: 19,
      lineColor: '#ff0000',
      lineWidth: 4,
      straightLinePerPort: true,
    })

    expect(straightRows.unroutedPanels).toBe(0)
    expect(straightRows.chainsSummary.map((c) => c.panelCount)).toEqual([12, 12, 12, 12, 12, 12])
    expect(straightRows.lines.every((l) => l.y1 === l.y2)).toBe(true)

    // Column topology routes 1 straight vertical column per port (12 cols <= 16 ports)
    const straightCols = routeAcrossProcessorRig({
      topologyId: 's-td',
      selection: { startCol: 0, startRow: 0, endCol: 11, endRow: 5 },
      panelPxWidth: 128,
      panelPxHeight: 128,
      disabledPanels: [],
      mergedPanels: [],
      rig: singleRig120,
      balancePorts: true,
      panelsPerChain: 19,
      lineColor: '#ff0000',
      lineWidth: 4,
      straightLinePerPort: true,
    })

    expect(straightCols.unroutedPanels).toBe(0)
    expect(straightCols.chainsSummary.map((c) => c.panelCount)).toEqual([6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6])
    expect(straightCols.lines.every((l) => l.x1 === l.x2)).toBe(true)

    // Groups whole rows cleanly when rows > active ports (10x10 wall on 4-port MCTRL660)
    const mctrl660 = getProcessorProfile('novastar-mctrl660')!
    const groupedRows = routeAcrossProcessorRig({
      topologyId: 's-lr',
      selection: { startCol: 0, startRow: 0, endCol: 9, endRow: 9 },
      panelPxWidth: 128,
      panelPxHeight: 128,
      disabledPanels: [],
      mergedPanels: [],
      rig: resolveRigUnits([buildProcessorUnitFromProfile(1, mctrl660, 60, 8)]),
      balancePorts: true,
      panelsPerChain: 39,
      lineColor: '#ff0000',
      lineWidth: 4,
      straightLinePerPort: true,
    })

    expect(groupedRows.unroutedPanels).toBe(0)
    expect(groupedRows.chainsSummary.map((c) => c.panelCount)).toEqual([30, 30, 20, 20])
  })

  it('reports unrouted panels cleanly if total rig capacity is smaller than the display', () => {
    const rig = resolveRigUnits([
      {
        id: 'proc-small',
        name: 'Small Controller',
        model: 'Small',
        maximumPixels: 400_000,
        maximumPixelsPerPort: 650_000,
        outputPorts: 2,
        sparePorts: 0,
        refreshRateHz: 60,
        bitDepth: 8,
      },
      {
        id: 'proc-zero',
        name: 'Second Small',
        model: 'Small 2',
        maximumPixels: 100_000,
        maximumPixelsPerPort: 650_000,
        outputPorts: 1,
        sparePorts: 0,
        refreshRateHz: 60,
        bitDepth: 8,
      },
    ])

    // 10x10 panels @ 128x128 = 16,384 px each; 400,000 + 100,000 = 500,000 px max -> 24 panels on P1 + 6 on P2 = 30 max
    const routed = routeAcrossProcessorRig({
      topologyId: 's-lr',
      selection: { startCol: 0, startRow: 0, endCol: 9, endRow: 9 },
      panelPxWidth: 128,
      panelPxHeight: 128,
      disabledPanels: [],
      mergedPanels: [],
      rig,
      balancePorts: true,
      panelsPerChain: 39,
      lineColor: '#ff0000',
      lineWidth: 4,
    })

    expect(routed.chainsSummary.reduce((sum, c) => sum + c.pixels, 0)).toBeLessThanOrEqual(500_000)
    expect(routed.unroutedPanels).toBe(70)
  })
})

import { describe, expect, it } from 'vitest'
import {
  PALETTE_COLORS,
  PIXEL_MAP_COLOR_PROFILES,
  TOPOLOGY_PRESETS,
  adjustColorBrightness,
  adjustMergedTileColor,
  assignMergedTileParities,
  buildSpecificationLines,
  buildTopologyLines,
  calculateTileSelectionCapacity,
  contrastRatio,
  deriveCompanionTileColor,
  deriveMergedTilePair,
  expandSelectionGridKeys,
  fitSelectionToPortLimit,
  formatPanelNumber,
  metersToUnit,
  relativeLuminance,
  resolveReadableInk,
  unitToMeters,
} from '../../src/features/pixel-map/pixel-map-appearance'
import { buildPixelMapCanvasModel } from '../../src/features/pixel-map/pixel-map-canvas-model'
import { summarizePanelCounts } from '../../src/features/pixel-map/tile-layout'

describe('pixel-map appearance and legacy features', () => {
  it('converts between meters, cm, mm, and feet cleanly', () => {
    expect(metersToUnit(2, 'cm')).toBe(200)
    expect(metersToUnit(1.5, 'mm')).toBe(1500)
    expect(unitToMeters(200, 'cm')).toBe(2)
    expect(unitToMeters(1500, 'mm')).toBe(1.5)
    expect(Math.round(unitToMeters(metersToUnit(6, 'feet'), 'feet') * 100)).toBe(600)
  })

  it('computes calibrated color profiles, companion tones, and readable contrast across all 16 presets', () => {
    expect(PALETTE_COLORS).toHaveLength(16)
    expect(PIXEL_MAP_COLOR_PROFILES).toHaveLength(16)
    expect(adjustColorBrightness('#4a90e2', 0.5)).toBe('#a5c8f1')
    expect(deriveCompanionTileColor('#4a90e2')).not.toBe('#4a90e2')
    expect(deriveCompanionTileColor('#ffffff')).not.toBe('#ffffff')

    // Every curated profile guarantees legible numbering, crisp borders, and clear checkerboard lightness separation
    for (const profile of PIXEL_MAP_COLOR_PROFILES) {
      expect(profile.color1.toLowerCase()).not.toBe(profile.color2.toLowerCase())
      expect(contrastRatio(profile.numberingColor, profile.color1)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(profile.numberingColor, profile.color2)).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(profile.outlineColor, profile.color1)).toBeGreaterThanOrEqual(4.0)
      expect(contrastRatio(profile.outlineColor, profile.color2)).toBeGreaterThanOrEqual(4.0)
      expect(Math.abs(relativeLuminance(profile.color2) - relativeLuminance(profile.color1))).toBeGreaterThanOrEqual(0.14)
    }

    // Auto-contrast rescues black numbering on dark walls and white numbering on silver walls
    expect(resolveReadableInk('#1e293b', '#000000')).toBe('#f8fafc')
    expect(resolveReadableInk('#e2e8f0', '#ffffff')).toBe('#0f172a')
  })

  it('formats panel numbers across 1,1, 1,A, and sequential modes', () => {
    expect(formatPanelNumber(0, 0, 1, '1,1')).toBe('1,1')
    expect(formatPanelNumber(1, 2, 7, '1,A')).toBe('2,C')
    expect(formatPanelNumber(1, 2, 7, '1,2,3,4')).toBe('7')
  })

  it('builds single-line and multi-line specification overlays with GCD aspect ratio', () => {
    const single = buildSpecificationLines({
      widthMeters: 6,
      heightMeters: 3,
      unit: 'meter',
      columns: 12,
      rows: 6,
      widthPixels: 1536,
      heightPixels: 768,
      oneLineText: 'Main Stage',
      format: 'single-line',
    })
    expect(single[0]).toBe('Main Stage')
    expect(single[1]).toContain('Size: 6 m × 3 m')
    expect(single[1]).toContain('Panels: 12 × 6 (72 total)')
    expect(single[1]).toContain('Resolution: 1536 × 768')
    expect(single[1]).toContain('Aspect Ratio: 2:1')

    const multi = buildSpecificationLines({
      widthMeters: 2,
      heightMeters: 2,
      unit: 'cm',
      columns: 4,
      rows: 4,
      widthPixels: 512,
      heightPixels: 512,
      oneLineText: '',
      format: 'multi-line',
    })
    expect(multi).toHaveLength(4)
    expect(multi[0]).toBe('Size: 200 cm × 200 cm')
    expect(multi[3]).toBe('Aspect Ratio: 1:1')

    const withDisabledAndMerged = buildSpecificationLines({
      widthMeters: 6,
      heightMeters: 3,
      unit: 'meter',
      columns: 12,
      rows: 6,
      totalPanels: 71,
      enabledPanels: 65,
      widthPixels: 1536,
      heightPixels: 768,
      oneLineText: '',
      format: 'single-line',
    })
    expect(withDisabledAndMerged[0]).toContain('Panels: 12 × 6 (71 total, 65 enabled)')
    expect(summarizePanelCounts({
      columns: 12,
      rows: 6,
      disabledPanels: ['0,0', '1,0', '2,0', '3,0', '4,0', '5,0'],
      mergedPanels: [{ col: 6, row: 0, colSpan: 1, rowSpan: 2 }],
    })).toEqual({ totalPanels: 71, enabledPanels: 65 })
  })

  it('generates numbered serpentine topology routing lines across 8 presets', () => {
    expect(TOPOLOGY_PRESETS).toHaveLength(8)
    const { nextLines, nextCounter } = buildTopologyLines({
      topologyId: 's-lr',
      selection: { startRow: 0, startCol: 0, endRow: 1, endCol: 1 },
      panelPxWidth: 128,
      panelPxHeight: 128,
      disabledPanels: [],
      existingLines: [],
      lineCounter: 1,
      color: '#ff0000',
      width: 5,
    })

    expect(nextLines).toHaveLength(3)
    expect(nextLines[0].startNumber).toBe(1)
    expect(nextLines.every((line) => line.arrowEnd)).toBe(true)
    expect(nextCounter).toBe(2)
  })

  it('expands a dragged selection grid into col,row tile keys', () => {
    expect(expandSelectionGridKeys({ startRow: 1, startCol: 2, endRow: 2, endCol: 3 })).toEqual([
      '2,1', '3,1',
      '2,2', '3,2',
    ])
  })

  it('smartly splits topology chains according to processor port capacity and merged/disabled panels', () => {
    const fullWall = { startRow: 0, startCol: 0, endRow: 5, endCol: 11 } // 12x6 = 72 panels (128x128 = 16,384 px each = 1,179,648 px)

    // At 60 Hz 8-bit (650k px/port): 2 balanced ports of 36 panels (589,824 px each)
    const routed60 = buildTopologyLines({
      topologyId: 's-lr',
      selection: fullWall,
      panelPxWidth: 128,
      panelPxHeight: 128,
      disabledPanels: [],
      existingLines: [],
      lineCounter: 1,
      color: '#ff0000',
      width: 5,
      useSmartPortSplit: true,
      maxPixelsPerPort: 650_000,
      balancePorts: true,
    })
    expect(routed60.chainsSummary).toHaveLength(2)
    expect(routed60.chainsSummary[0].panelCount).toBe(36)
    expect(routed60.chainsSummary[1].panelCount).toBe(36)
    expect(routed60.nextLines.filter((l) => l.startNumber !== undefined).map((l) => l.startNumber)).toEqual([1, 2])
    expect(routed60.nextLines).toHaveLength(70) // 35 segments in chain 1 + 35 in chain 2 (no cross-port jumper!)

    // At 120 Hz 8-bit (325k px/port): 4 balanced ports of 18 panels (294,912 px each)
    const routed120 = buildTopologyLines({
      topologyId: 's-lr',
      selection: fullWall,
      panelPxWidth: 128,
      panelPxHeight: 128,
      disabledPanels: [],
      existingLines: [],
      lineCounter: 1,
      color: '#ff0000',
      width: 5,
      useSmartPortSplit: true,
      maxPixelsPerPort: 325_000,
      balancePorts: true,
    })
    expect(routed120.chainsSummary).toHaveLength(4)
    expect(routed120.chainsSummary.map((c) => c.panelCount)).toEqual([18, 18, 18, 18])
  })

  it('derives matching profile tones for merged tiles and alternates touching merged tiles cleanly', () => {
    expect(adjustMergedTileColor('#4a90e2', 1, 1)).toBe('#4a90e2')
    const blueOdd = adjustMergedTileColor('#4a90e2', 1, 2, ['#4a90e2', '#7ab4f5'])
    const blueEven = adjustMergedTileColor('#7ab4f5', 2, 1, ['#4a90e2', '#7ab4f5'])
    expect(blueOdd).not.toBe('#4a90e2')
    expect(blueOdd).not.toBe('#7ab4f5')
    expect(blueEven).not.toBe('#4a90e2')
    expect(blueEven).not.toBe('#7ab4f5')
    expect(blueEven).not.toBe(blueOdd)
    expect(parseInt(blueOdd.slice(5, 7), 16)).toBeGreaterThan(parseInt(blueOdd.slice(1, 3), 16))
    expect(parseInt(blueEven.slice(5, 7), 16)).toBeGreaterThan(parseInt(blueEven.slice(1, 3), 16))

    // Adjacent merged tiles use richer/deeper shades on brighter walls instead of pale chalky tints
    const [cobaltMerged0, cobaltMerged1] = deriveMergedTilePair('#4a90e2', '#7ab4f5')
    expect(relativeLuminance(cobaltMerged0)).toBeLessThan(relativeLuminance('#4a90e2'))
    expect(relativeLuminance(cobaltMerged1)).toBeLessThan(relativeLuminance('#4a90e2'))
    const rgbDiff =
      Math.abs(parseInt(cobaltMerged0.slice(1, 3), 16) - parseInt(cobaltMerged1.slice(1, 3), 16))
      + Math.abs(parseInt(cobaltMerged0.slice(3, 5), 16) - parseInt(cobaltMerged1.slice(3, 5), 16))
      + Math.abs(parseInt(cobaltMerged0.slice(5, 7), 16) - parseInt(cobaltMerged1.slice(5, 7), 16))
    expect(rgbDiff).toBeGreaterThanOrEqual(45)

    // Green profile stays green and avoids colliding with color1/color2
    const greenOdd = adjustMergedTileColor('#10b981', 1, 2, ['#10b981', '#34d399'])
    const greenEven = adjustMergedTileColor('#34d399', 1, 2, ['#10b981', '#34d399'])
    expect(greenOdd).not.toBe('#10b981')
    expect(greenEven).not.toBe('#34d399')
    expect(parseInt(greenOdd.slice(3, 5), 16)).toBeGreaterThan(parseInt(greenOdd.slice(1, 3), 16))
    expect(parseInt(greenEven.slice(3, 5), 16)).toBeGreaterThan(parseInt(greenEven.slice(1, 3), 16))

    // Grayscale/neutral profiles stay neutral gray (R === G === B)
    const neutralMerged = adjustMergedTileColor('#595959', 2, 1, ['#595959', '#757575'])
    expect(neutralMerged).not.toBe('#595959')
    expect(neutralMerged.slice(1, 3)).toBe(neutralMerged.slice(3, 5))
    expect(neutralMerged.slice(3, 5)).toBe(neutralMerged.slice(5, 7))

    // Touching horizontal 1x0.5 tiles (0,0 & 2,0) and vertical 0.5x1 tiles (0,0 & 0,2)
    // must receive opposite parity so touching merged tiles always show distinct tones
    const horizontalPairModel = buildPixelMapCanvasModel({
      columns: 4,
      rows: 2,
      panelPixelWidth: 128,
      panelPixelHeight: 128,
      pattern: 'row-major',
      mergedPanels: [
        { col: 0, row: 0, colSpan: 2, rowSpan: 1 },
        { col: 2, row: 0, colSpan: 2, rowSpan: 1 },
      ],
    })
    const horizontalParities = assignMergedTileParities(horizontalPairModel.panels)
    expect(horizontalParities.get('0,0')).not.toBe(horizontalParities.get('2,0'))

    const verticalPairModel = buildPixelMapCanvasModel({
      columns: 2,
      rows: 4,
      panelPixelWidth: 128,
      panelPixelHeight: 128,
      pattern: 'row-major',
      mergedPanels: [
        { col: 0, row: 0, colSpan: 1, rowSpan: 2 },
        { col: 0, row: 2, colSpan: 1, rowSpan: 2 },
      ],
    })
    const verticalParities = assignMergedTileParities(verticalPairModel.panels)
    expect(verticalParities.get('0,0')).not.toBe(verticalParities.get('0,2'))
  })

  it('tracks real-time port capacity, blocks over-capacity tile selection, and routes independent custom ports', () => {
    // 12x6 wall of 128x128 tiles (16,384 px each). MCTRL4K @ 60Hz = 650,000 px/port -> max 39 single tiles (638,976 px)
    const keys40 = Array.from({ length: 40 }, (_, i) => `${i % 10},${Math.floor(i / 10)}`)
    const fitted = fitSelectionToPortLimit({
      candidateKeys: keys40,
      previousKeys: keys40.slice(0, 39),
      columns: 12,
      rows: 6,
      panelPxWidth: 128,
      panelPxHeight: 128,
      disabledPanels: [],
      mergedPanels: [],
      maxPixelsPerPort: 650_000,
    })
    expect(fitted.acceptedKeys).toHaveLength(39)
    expect(fitted.blockedCount).toBe(1)
    expect(fitted.acceptedPixels).toBe(39 * 16_384)

    // Merged 1x0.5 tile counts double pixels (32,768 px) in real-time capacity calculation
    const cap = calculateTileSelectionCapacity({
      selectedKeys: ['0,0', '2,0'],
      columns: 4,
      rows: 2,
      panelPxWidth: 128,
      panelPxHeight: 128,
      disabledPanels: [],
      mergedPanels: [{ col: 0, row: 0, colSpan: 2, rowSpan: 1 }],
      maxPixelsPerPort: 650_000,
    })
    expect(cap.panelCount).toBe(2)
    expect(cap.totalPixels).toBe(3 * 16_384)
    expect(cap.exceedsLimit).toBe(false)

    // Route custom non-rectangular L-shape onto Port 1, then route separate tiles onto Port 2 without erasing Port 1
    const port1 = buildTopologyLines({
      topologyId: 's-lr',
      selection: { startRow: 0, startCol: 0, endRow: 1, endCol: 1 },
      panelPxWidth: 128,
      panelPxHeight: 128,
      disabledPanels: [],
      existingLines: [],
      lineCounter: 1,
      color: '#ff0000',
      width: 5,
      useSmartPortSplit: true,
      maxPixelsPerPort: 650_000,
      includedPanelKeys: ['0,0', '1,0', '0,1'],
      fixedPortNumber: 1,
    })
    expect(port1.chainsSummary).toHaveLength(1)
    expect(port1.chainsSummary[0]).toMatchObject({ portNumber: 1, panelCount: 3, pixels: 3 * 16_384 })
    expect(port1.nextLines.every((l) => l.portNumber === 1)).toBe(true)

    const port2 = buildTopologyLines({
      topologyId: 's-td',
      selection: { startRow: 0, startCol: 0, endRow: 1, endCol: 2 },
      panelPxWidth: 128,
      panelPxHeight: 128,
      disabledPanels: [],
      existingLines: port1.nextLines,
      lineCounter: 2,
      color: '#ff0000',
      width: 5,
      useSmartPortSplit: true,
      maxPixelsPerPort: 650_000,
      includedPanelKeys: ['1,1', '2,1'],
      fixedPortNumber: 2,
    })
    expect(port2.nextLines.filter((l) => l.portNumber === 1)).toHaveLength(2)
    expect(port2.nextLines.filter((l) => l.portNumber === 2)).toHaveLength(1)
  })
})

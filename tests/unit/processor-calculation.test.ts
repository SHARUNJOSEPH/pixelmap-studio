import { describe, expect, it } from 'vitest'
import { calculateProcessorLoad } from '../../src/domain/led/processor-calculation'
import { computeEffectiveProcessorSpecs, getDefaultProcessorProfile, getProcessorProfile, ledProcessorProfiles } from '../../src/domain/led/processor-profiles'

describe('processor capacity calculation', () => {
  it('blocks when processor capacity is not configured', () => {
    const result = calculateProcessorLoad({ widthPixels: 1536, heightPixels: 768, maximumPixels: 0, maximumPixelsPerPort: 0, outputPorts: 0 })
    expect(result.status).toBe('blocked')
    expect(result.warnings[0]).toContain('not configured')
  })

  it('provides NovaStar MCTRL4K as default and validates max raster width/height and min input notices', () => {
    const mctrl4k = getDefaultProcessorProfile()
    expect(mctrl4k.id).toBe('novastar-mctrl4k')
    expect(mctrl4k.maximumPixels).toBe(8_800_000)
    expect(mctrl4k.maximumPixelsPerPort).toBe(650_000)
    expect(mctrl4k.outputPorts).toBe(16)
    expect(mctrl4k.maxWidthPx).toBe(7680)
    expect(mctrl4k.maxHeightPx).toBe(7680)
    expect(mctrl4k.minWidthPx).toBe(640)
    expect(mctrl4k.minHeightPx).toBe(480)
    expect(ledProcessorProfiles.length).toBeGreaterThanOrEqual(10)

    const tooWide = calculateProcessorLoad({
      widthPixels: 8000,
      heightPixels: 512,
      maximumPixels: mctrl4k.maximumPixels,
      maximumPixelsPerPort: mctrl4k.maximumPixelsPerPort,
      outputPorts: mctrl4k.outputPorts,
      maxWidthPx: mctrl4k.maxWidthPx,
      maxHeightPx: mctrl4k.maxHeightPx,
    })
    expect(tooWide.status).toBe('blocked')
    expect(tooWide.warnings[0]).toContain('maximum width')

    const belowMinInput = calculateProcessorLoad({
      widthPixels: 512,
      heightPixels: 256,
      maximumPixels: mctrl4k.maximumPixels,
      maximumPixelsPerPort: mctrl4k.maximumPixelsPerPort,
      outputPorts: mctrl4k.outputPorts,
      minWidthPx: mctrl4k.minWidthPx,
      minHeightPx: mctrl4k.minHeightPx,
    })
    expect(belowMinInput.status).toBe('planning')
    expect(belowMinInput.notices?.[0]).toContain('640×480')

    // Refresh rate & bit-depth scaling (50 Hz increases port cap; 120 Hz / 240 Hz / 10-bit reduces it)
    const spec50 = computeEffectiveProcessorSpecs({ baseMaximumPixels: mctrl4k.maximumPixels, basePixelsPerPort: mctrl4k.maximumPixelsPerPort, outputPorts: mctrl4k.outputPorts, refreshRateHz: 50, bitDepth: 8 })
    expect(spec50.effectivePixelsPerPort).toBe(780_000)
    expect(spec50.effectiveMaximumPixels).toBe(8_800_000)

    const spec60 = computeEffectiveProcessorSpecs({ baseMaximumPixels: mctrl4k.maximumPixels, basePixelsPerPort: mctrl4k.maximumPixelsPerPort, outputPorts: mctrl4k.outputPorts, refreshRateHz: 60, bitDepth: 8 })
    expect(spec60.effectivePixelsPerPort).toBe(650_000)
    expect(spec60.effectiveMaximumPixels).toBe(8_800_000)

    const spec120 = computeEffectiveProcessorSpecs({ baseMaximumPixels: mctrl4k.maximumPixels, basePixelsPerPort: mctrl4k.maximumPixelsPerPort, outputPorts: mctrl4k.outputPorts, refreshRateHz: 120, bitDepth: 8 })
    expect(spec120.effectivePixelsPerPort).toBe(325_000)
    expect(spec120.effectiveMaximumPixels).toBe(4_400_000)

    const spec10bit = computeEffectiveProcessorSpecs({ baseMaximumPixels: mctrl4k.maximumPixels, basePixelsPerPort: mctrl4k.maximumPixelsPerPort, outputPorts: mctrl4k.outputPorts, refreshRateHz: 60, bitDepth: 10 })
    expect(spec10bit.effectivePixelsPerPort).toBe(325_000)
  })

  it('stores mode-specific MX40 Pro capacity from the official V1.5.1 table', () => {
    const mx40 = getProcessorProfile('novastar-mx40-pro')!
    expect(mx40.evidence?.[0]?.url).toContain('MX40%20Pro%20LED%20Display%20Controller%20Specifications-V1.5.1.pdf')
    expect(mx40.evidence?.[0]?.page).toContain('15')
    expect(mx40.capacityModes?.find((mode) => mode.bitDepth === 8)?.maximumPixelsPerLink).toBe(659_722)
    expect(mx40.capacityModes?.find((mode) => mode.bitDepth === 10)?.maximumPixelsPerLink).toBe(494_792)
    expect(mx40.capacityModes?.find((mode) => mode.bitDepth === 12)?.maximumPixelsPerLink).toBe(329_861)
  })

  it('keeps the current VX1000 Pro separate from the legacy VX1000 record', () => {
    const legacy = getProcessorProfile('novastar-vx1000')!
    const current = getProcessorProfile('novastar-vx1000-pro')!
    expect(current.id).not.toBe(legacy.id)
    expect(current.maximumPixels).toBe(6_500_000)
    expect(current.outputPorts).toBe(10)
    expect(current.fiberPorts).toBe(2)
    expect(current.maxWidthPx).toBe(8192)
    expect(current.evidence?.[0]?.page).toBe('2, 12')
    expect(current.reviewState).toBe('inferred')
  })

  it('models SX40 physical trunks separately from XD downstream fixture links', () => {
    const sx40 = getProcessorProfile('brompton-tessera-sx40')!
    expect(sx40.outputPorts).toBe(4)
    expect(sx40.physicalCopperOutputPorts).toBe(4)
    expect(sx40.physicalFiberOutputPorts).toBe(4)
    expect(sx40.logicalDownstreamLinks).toBe(40)
    expect(sx40.evidence?.[0]?.url).toContain('Brompton-SX40-Data-Sheet-Feb2025-EN.pdf')
    expect(sx40.evidence?.[0]?.page).toContain('2')
  })

  it('stores HELIOS 8K fibre topology from the official 2025 brochure', () => {
    const helios = getProcessorProfile('megapixel-helios')!
    expect(helios.physicalFiberOutputPorts).toBe(8)
    expect(helios.physicalCopperOutputPorts).toBe(0)
    expect(helios.capacityModes?.[0]?.maximumPixels).toBe(35_389_440)
    expect(helios.evidence?.[0]?.url).toContain('HELIOS-Brochure.pdf')
    expect(helios.evidence?.[0]?.page).toBe('10')
    expect(helios.reviewState).toBe('inferred')
  })
})

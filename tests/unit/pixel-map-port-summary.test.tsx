import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { PixelMapView } from '../../src/features/pixel-map/PixelMapView'

describe('PixelMap port summary', () => {
  it('shows assigned processor ports and spare ports', () => {
    const html = renderToStaticMarkup(<PixelMapView columns={4} rows={2} settings={{ panelsPerChain: 4, dataPorts: 4, sparePorts: 1, processorModel: 'Verified test processor', processorMaximumPixels: 1500000, processorMaximumPixelsPerPort: 250000, processorOutputPorts: 8, processorSparePorts: 1, processorConfidence: 'confirmed' }} />)
    expect(html).toContain('Port 1')
    expect(html).toContain('Port 2')
    expect(html).toContain('Spare ports')
    expect(html).toContain('Processor capacity check')
    expect(html).toContain('Pixel load')
  })

  it('shows a blocked port warning when assignment cannot fit', () => {
    const html = renderToStaticMarkup(<PixelMapView columns={4} rows={2} settings={{ panelsPerChain: 2, dataPorts: 2, sparePorts: 1 }} />)
    expect(html).toContain('Chains cannot be assigned')
    expect(html).toContain('Not enough active ports')
    expect(html).toContain('Required chains')
    expect(html).toContain('Available active ports')
  })
})


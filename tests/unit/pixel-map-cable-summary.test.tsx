import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { PixelMapView } from '../../src/features/pixel-map/PixelMapView'

describe('PixelMap cable summary', () => {
  it('shows cable quantities and an explicit planning estimate', () => {
    const html = renderToStaticMarkup(<PixelMapView columns={4} rows={2} settings={{ panelsPerChain: 4, dataPorts: 4, sparePorts: 1 }} />)
    expect(html).toContain('Cable plan')
    expect(html).toContain('Data cables')
    expect(html).toContain('Power cables')
    expect(html).toContain('Planning estimate')
  })
})


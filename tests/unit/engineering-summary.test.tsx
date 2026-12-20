import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { PixelMapView } from '../../src/features/pixel-map/PixelMapView'

describe('engineering summary', () => {
  it('shows support planning and an explicit structural disclaimer', () => {
    const html = renderToStaticMarkup(<PixelMapView columns={4} rows={2} settings={{ powerBasis: 'watts-per-panel', powerConfidence: 'confirmed', powerMaximum: 150, powerTypical: 50, powerVoltageV: 230, powerDesignMargin: 0.2, supportPanelWeightKg: 6.4, supportStructureWeightKg: 180, supportSafetyFactor: 1.5, supportConfidence: 'confirmed' }} />)
    expect(html).toContain('Support and load plan')
    expect(html).toContain('Display weight')
    expect(html).toContain('Design weight')
    expect(html).toContain('not structural approval')
  })
})


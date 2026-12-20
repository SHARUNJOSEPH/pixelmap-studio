import { describe, expect, it } from 'vitest'
import { createStageModel } from '../../src/domain/stage/stage-model'

describe('stage model', () => {
  it('converts a saved screen into a render-ready stage model', () => {
    const model = createStageModel({ id: 'screen-1', name: 'Main wall', geometry: 'rectangular', widthM: 6, heightM: 3, pitchMm: 3.9, cabinetColumns: 12, cabinetRows: 6 })
    expect(model.cabinetCount).toBe(72)
    expect(model.aspectRatio).toBe(2)
  })
})

import { describe, expect, it } from 'vitest'
import { createEmptyProject, upsertProjectScreen } from '../../src/domain/project/project-commands'

describe('project screen draft command', () => {
  it('replaces the edited screen instead of duplicating it', () => {
    const source = createEmptyProject('Draft')
    const first = { id: 'screen-1', name: 'Wall', geometry: 'rectangular' as const, widthM: 6, heightM: 3, pitchMm: 3.9, cabinetColumns: 12, cabinetRows: 6 }
    const edited = { ...first, widthM: 7, cabinetColumns: 14 }
    const once = upsertProjectScreen(source, first)
    const twice = upsertProjectScreen(once, edited)

    expect(twice.screens).toHaveLength(1)
    expect(twice.screens[0].widthM).toBe(7)
    expect(twice.revision).toBe(2)
  })
})


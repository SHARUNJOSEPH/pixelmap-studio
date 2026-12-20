import { describe, expect, it } from 'vitest'
import { createEmptyProject } from '../../src/domain/project/project-commands'
import { createOfflineAssistant } from '../../src/domain/ai/assistant-contract'

describe('offline AI assistant contract', () => {
  it('returns a reviewable proposal without network access', () => {
    const project = createEmptyProject('AI test')
    project.screens.push({ id: 'screen-1', name: '  Main wall  ', geometry: 'rectangular', widthM: 6, heightM: 3, pitchMm: 3.9, cabinetColumns: 12, cabinetRows: 6 })
    const proposal = createOfflineAssistant().suggest(project)
    expect(proposal?.changes[0]).toEqual({ path: 'screens[0].name', before: '  Main wall  ', after: 'Main wall' })
    const applied = proposal!.apply(project)
    expect(applied.screens[0].name).toBe('Main wall')
  })

  it('does not invent a proposal when no screen exists', () => {
    expect(createOfflineAssistant().suggest(createEmptyProject('Empty'))).toBeUndefined()
  })
})

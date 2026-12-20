import { describe, expect, it } from 'vitest'
import { getReviewedProfile } from '../../src/domain/led/reviewed-product-profiles'
import { createEmptyProject } from '../../src/domain/project/project-commands'
import { MemoryProjectStorage } from '../../src/infrastructure/storage/indexeddb-storage'
import { saveProjectProfileSnapshot } from '../../src/infrastructure/storage/project-lifecycle'

describe('project profile lifecycle', () => {
  it('persists a reviewed profile snapshot in the project file', async () => {
    const storage = new MemoryProjectStorage()
    const source = createEmptyProject('Profile project')
    const profile = getReviewedProfile('gloshine-lm3-91')!
    const next = await saveProjectProfileSnapshot(storage, 'profile-project', source, profile, '2026-12-09T00:00:00.000Z')
    const saved = await storage.getFile('profile-project')
    expect(next.profileSnapshots).toHaveLength(1)
    expect(saved?.project.sourceEvidence).toEqual(profile.evidence)
    expect(saved?.project.profileSnapshots[0]).not.toBe(profile)
  })
})

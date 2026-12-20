import { describe, expect, it } from 'vitest'
import { createEmptyProject, addProfileSnapshot } from '../../src/domain/project/project-commands'
import { getReviewedProfile } from '../../src/domain/led/reviewed-product-profiles'

describe('project profile snapshots', () => {
  it('stores a cloned hardware profile and source evidence in a new revision', () => {
    const source = createEmptyProject('Profile snapshot')
    const profile = getReviewedProfile('gloshine-lm3-91')!
    const next = addProfileSnapshot(source, profile)
    expect(next.revision).toBe(1)
    expect(next.profileSnapshots).toHaveLength(1)
    expect(next.sourceEvidence).toEqual(profile.evidence)
    expect(next.profileSnapshots[0]).not.toBe(profile)
  })
})


import { describe, expect, it } from 'vitest'
import { createProfileSnapshot, validateProfileForPlanning } from '../../src/domain/led/profile-confidence'
import { getReviewedProfile } from '../../src/domain/led/reviewed-product-profiles'

describe('hardware profile selection', () => {
  it('allows a reviewed profile to provide a planning snapshot', () => {
    const profile = getReviewedProfile('gloshine-lm3-91')!
    expect(validateProfileForPlanning(profile).status).toBe('planning')
    expect(createProfileSnapshot(profile)).not.toBe(profile)
  })

  it('blocks a profile without confirmed evidence', () => {
    expect(validateProfileForPlanning(getReviewedProfile('user-supplied-2025-measurement')!).status).toBe('blocked')
  })
})


import { describe, expect, it } from 'vitest'
import { createUnavailableConnectedFactory, offlineProvider } from '../../src/domain/ai/connected-assistant-contract'

describe('connected assistant boundary', () => {
  it('describes offline mode without requiring credentials', () => {
    expect(offlineProvider).toMatchObject({ id: 'offline-local', requiresSignIn: false, supportsOffline: true })
  })

  it('fails closed when no provider adapter is configured', async () => {
    await expect(createUnavailableConnectedFactory().connect({ id: 'future', label: 'Future provider', kind: 'hosted', requiresSignIn: true, supportsOffline: false })).rejects.toThrow('No connected provider is configured')
  })
})

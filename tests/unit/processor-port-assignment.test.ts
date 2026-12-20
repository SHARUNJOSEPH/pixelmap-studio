import { describe, expect, it } from 'vitest'
import { assignChainsToPorts } from '../../src/domain/layout/pixel-map-engineering'

describe('processor port assignment', () => {
  it('assigns chains to active ports and leaves a spare port unused', () => {
    const result = assignChainsToPorts({ chainsRequired: 6, dataPorts: 8, sparePorts: 1 })
    expect(result.assignments).toEqual([
      { chain: 1, port: 1 }, { chain: 2, port: 2 }, { chain: 3, port: 3 },
      { chain: 4, port: 4 }, { chain: 5, port: 5 }, { chain: 6, port: 6 },
    ])
    expect(result.sparePorts).toEqual([7, 8])
    expect(result.status).toBe('planning')
  })

  it('blocks assignment when chains exceed active ports', () => {
    const result = assignChainsToPorts({ chainsRequired: 6, dataPorts: 5, sparePorts: 1 })
    expect(result.assignments).toHaveLength(0)
    expect(result.status).toBe('blocked')
  })
})


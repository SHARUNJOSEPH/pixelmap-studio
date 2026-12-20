import { describe, expect, it } from 'vitest'
import { createEmptyProject } from '../../src/domain/project/project-commands'
import { parseProjectFile, serializeProjectFile } from '../../src/infrastructure/storage/project-file'

describe('project file portability', () => {
  it('round-trips a versioned project envelope', () => {
    const project = createEmptyProject('Portable wall')
    const restored = parseProjectFile(serializeProjectFile(project, '2026-12-09T00:00:00.000Z'))
    expect(restored).toEqual(project)
  })

  it('rejects unsupported file formats', () => {
    expect(() => parseProjectFile('{"format":"other","formatVersion":1,"project":{}}')).toThrow('supported PixelMap Studio project file')
  })
})

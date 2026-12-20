import { describe, expect, it } from 'vitest'
import { createEmptyProject, type ProjectDocument } from '../../src/domain/project/project-commands'
import {
  compareProjectVersions,
  createDraftRecord,
  resolveRecoveryConflict,
  type ProjectFileRecord,
} from '../../src/infrastructure/storage/project-storage'

function project(revision: number): ProjectDocument {
  const value = createEmptyProject('Recovery test')
  value.revision = revision
  value.metadata.updatedAt = '2026-12-09T00:00:0' + revision + '.000Z'
  return value
}

describe('project persistence recovery', () => {
  it('recognizes a newer draft without overwriting the file', () => {
    const file: ProjectFileRecord = { kind: 'file', projectId: 'p1', savedAt: '2026-12-09T00:00:01.000Z', project: project(1) }
    const draft = createDraftRecord('p1', project(2), '2026-12-09T00:00:02.000Z')

    expect(compareProjectVersions(draft.project, file.project)).toBe('draft-newer')
    expect(resolveRecoveryConflict(file, draft).action).toBe('restore-draft')
    expect(file.project.revision).toBe(1)
  })

  it('asks for a choice when file and draft are both newer than the last common revision', () => {
    const file: ProjectFileRecord = { kind: 'file', projectId: 'p1', savedAt: '2026-12-09T00:00:03.000Z', project: project(3) }
    const draft = createDraftRecord('p1', project(2), '2026-12-09T00:00:04.000Z', 1)

    expect(resolveRecoveryConflict(file, draft).action).toBe('compare')
  })

  it('serializes drafts as immutable snapshots', () => {
    const source = project(4)
    const draft = createDraftRecord('p1', source, '2026-12-09T00:00:05.000Z')
    source.revision = 99

    expect(draft.project.revision).toBe(4)
    expect(draft.status).toBe('pending')
  })
})


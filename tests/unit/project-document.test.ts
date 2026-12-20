import { describe, expect, it } from 'vitest'
import { createEmptyProject } from '../../src/domain/project/project-commands'
import { createProjectReport, renderProjectReportHtml, updateProjectReport } from '../../src/domain/documents/project-document'

describe('project document report', () => {
  it('creates a report from the saved screen definition', () => {
    const project = createEmptyProject('Dubai wall')
    project.screens.push({ id: 'screen-1', name: 'Main wall', geometry: 'rectangular', widthM: 6, heightM: 3, pitchMm: 3.9, cabinetColumns: 12, cabinetRows: 6 })
    expect(createProjectReport(project).summary).toContain('6 × 3 m')
  })

  it('includes saved cabinet resolution and planning confidence in the initial report', () => {
    const project = createEmptyProject('Planned wall')
    project.screens.push({ id: 'screen-1', name: 'Main wall', geometry: 'rectangular', widthM: 6, heightM: 3, pitchMm: 3.9, cabinetColumns: 12, cabinetRows: 6, cabinetPixelWidth: 128, cabinetPixelHeight: 128 })
    project.pixelMaps['screen-1'] = { pattern: 'row-major', disabledPanels: [], panelsPerChain: 12, dataPorts: 8, sparePorts: 1, cableStandardLengthM: 10, serviceLoopM: 0.5, powerCablePerPanelM: 0.8, powerBasis: 'watts-per-panel', powerConfidence: 'confirmed', powerMaximum: 200, powerTypical: 100, powerVoltageV: 230, powerDesignMargin: 0.2, supportPanelWeightKg: 6.4, supportStructureWeightKg: 0, supportSafetyFactor: 1.5, supportConfidence: 'confirmed', circuitAmps: 32, circuitUtilizationLimit: 0.8 }
    const report = createProjectReport(project)
    expect(report.summary).toContain('1536 × 768 px')
    expect(report.notes).toContain('Power planning')
    expect(report.notes).toContain('Support planning')
  })

  it('updates a snapshot and escapes report content for export', () => {
    const source = createEmptyProject('Report')
    const report = { title: '<Report>', summary: 'Summary', notes: '<script>alert(1)</script>' }
    const next = updateProjectReport(source, report)
    expect(next.documents?.report).toEqual(report)
    expect(renderProjectReportHtml(report)).not.toContain('<script>alert(1)</script>')
    expect(renderProjectReportHtml(report)).toContain('&lt;script&gt;')
  })

  it('keeps report updates immutable', () => {
    const source = createEmptyProject('Immutable report')
    const report = { title: 'Title', summary: 'Summary', notes: 'Notes' }
    const next = updateProjectReport(source, report, '2026-12-09T00:00:00.000Z')

    report.title = 'Changed after save'
    expect(next.documents?.report?.title).toBe('Title')
    expect(next.metadata.updatedAt).toBe('2026-12-09T00:00:00.000Z')
  })
})

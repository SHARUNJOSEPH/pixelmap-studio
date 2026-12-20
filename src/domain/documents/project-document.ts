import type { ProjectDocument } from '../project/project-commands'

export type ProjectReport = {
  title: string
  summary: string
  notes: string
}

export function createProjectReport(project: ProjectDocument): ProjectReport {
  const screen = project.screens[0]
  const settings = screen ? project.pixelMaps[screen.id] : undefined
  const panelCount = screen ? screen.cabinetColumns * screen.cabinetRows : 0
  const cabinetPixelWidth = screen?.cabinetPixelWidth ?? settings?.cabinetPixelWidth
  const cabinetPixelHeight = screen?.cabinetPixelHeight ?? settings?.cabinetPixelHeight
  const resolution = screen && cabinetPixelWidth && cabinetPixelHeight ? (screen.cabinetColumns * cabinetPixelWidth) + ' × ' + (screen.cabinetRows * cabinetPixelHeight) + ' px' : undefined
  return {
    title: project.metadata.name + ' — LED project report',
    summary: screen ? screen.widthM + ' × ' + screen.heightM + ' m screen, P' + screen.pitchMm.toFixed(1) + ', ' + panelCount + ' cabinets' + (resolution ? ', ' + resolution : '') + '.' : 'No screen definition has been saved yet.',
    notes: settings ? [
      settings.powerBasis !== 'unknown' && settings.powerMaximum > 0 ? 'Power planning: ' + settings.powerMaximum + ' ' + settings.powerBasis + (settings.powerTypical > 0 ? '; typical ' + settings.powerTypical : '') + '; confidence ' + settings.powerConfidence + '.' : 'Power planning data is incomplete or unverified.',
      settings.supportPanelWeightKg > 0 ? 'Support planning: ' + settings.supportPanelWeightKg + ' kg per cabinet, safety factor ' + settings.supportSafetyFactor + '; confidence ' + settings.supportConfidence + '.' : 'Support weight data is incomplete or unverified.',
      settings.circuitAmps ? 'Circuit assumption: ' + settings.circuitAmps + ' A at ' + Math.round((settings.circuitUtilizationLimit ?? 0.8) * 100) + '% utilization.' : '',
    ].filter(Boolean).join('\n') : '',
  }
}

export function updateProjectReport(source: ProjectDocument, report: ProjectReport, updatedAt = new Date().toISOString()): ProjectDocument {
  const next = structuredClone(source)
  next.documents = { report: structuredClone(report) }
  next.revision += 1
  next.metadata.updatedAt = updatedAt
  return next
}

export function renderProjectReportHtml(report: ProjectReport): string {
  const escape = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
  return '<!doctype html><html><head><meta charset="utf-8"><title>' + escape(report.title) + '</title><style>body{font-family:Segoe UI,Arial,sans-serif;color:#17232b;max-width:900px;margin:48px auto;padding:0 24px}h1{font-size:28px}section{border:1px solid #cbd7dc;border-radius:8px;padding:18px;margin:18px 0}p{white-space:pre-wrap;line-height:1.6}</style></head><body><h1>' + escape(report.title) + '</h1><section><h2>System summary</h2><p>' + escape(report.summary) + '</p></section><section><h2>Engineering notes</h2><p>' + escape(report.notes || 'No notes added.') + '</p></section></body></html>'
}

import { useEffect, useMemo, useState } from 'react'
import { createProjectReport, renderProjectReportHtml, type ProjectReport } from '../../domain/documents/project-document'
import type { ProjectDocument } from '../../domain/project/project-commands'

type DocumentsViewProps = { project: ProjectDocument; onSave: (report: ProjectReport) => Promise<void> }

export function DocumentsView({ project, onSave }: DocumentsViewProps) {
  const [report, setReport] = useState<ProjectReport>(() => project.documents?.report ? structuredClone(project.documents.report) : createProjectReport(project))
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  useEffect(() => {
    setReport(project.documents?.report ? structuredClone(project.documents.report) : createProjectReport(project))
    setSaveState('idle')
  }, [project.metadata.name, project.metadata.updatedAt, project.revision])
  const preview = useMemo(() => renderProjectReportHtml(report), [report])
  function update(field: keyof ProjectReport, value: string) { setReport((current) => ({ ...current, [field]: value })); setSaveState('idle') }
  async function save() {
    setSaveState('saving')
    try { await onSave(report); setSaveState('saved') }
    catch { setSaveState('error') }
  }
  function print() { const popup = globalThis.open('', '_blank', 'noopener,noreferrer'); if (!popup) return; popup.document.write(preview); popup.document.close(); popup.focus(); popup.print() }
  return (
    <section className="documents-view" aria-labelledby="documents-title">
      <div className="view-heading"><div><p className="app-kicker">Documents · offline report editor</p><h2 id="documents-title">Project report</h2></div><span className="calculation-status">{saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved locally' : saveState === 'error' ? 'Save failed' : 'Draft'}</span></div>
      {saveState === 'error' && <p role="alert" className="project-error">Unable to save the report. Your edits remain in this draft; try again.</p>}
      <div className="documents-grid">
        <form className="builder-form" onSubmit={(event) => event.preventDefault()}>
          <label>Report title<input value={report.title} onChange={(event) => update('title', event.target.value)} /></label>
          <label>System summary<textarea rows={5} value={report.summary} onChange={(event) => update('summary', event.target.value)} /></label>
          <label>Engineering notes<textarea rows={12} value={report.notes} onChange={(event) => update('notes', event.target.value)} placeholder="Add cable, power, processor, and installation notes." /></label>
          <div className="document-actions"><button className="primary-action" type="button" onClick={save} disabled={saveState === 'saving'}>{saveState === 'saved' ? 'Saved locally' : 'Save report'}</button><button type="button" onClick={print}>Print / Save PDF</button></div>
        </form>
        <article className="document-preview"><p className="app-kicker">Print preview</p><h3>{report.title}</h3><section><h4>System summary</h4><p>{report.summary}</p></section><section><h4>Engineering notes</h4><p>{report.notes || 'No notes added.'}</p></section></article>
      </div>
    </section>
  )
}

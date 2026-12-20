import { useState } from 'react'
import type { RecentProject } from '../../infrastructure/storage/recent-projects'

export type RecoveryNotice = { projectId: string; projectName: string }

type HomeViewProps = {
  recentProjects: RecentProject[]
  recovery?: RecoveryNotice
  onNewProject: () => void
  onOpenProject?: (projectId: string) => void
  onExportProject?: (projectId: string) => void
  onDeleteProject?: (projectId: string) => void
  onImportProject?: (file: File) => void
  onRestore?: () => void
  onCompare?: () => void
  onDiscard?: () => void
}

export function HomeView({ recentProjects, recovery, onNewProject, onOpenProject, onExportProject, onDeleteProject, onImportProject, onRestore, onCompare, onDiscard }: HomeViewProps) {
  const [confirmingProjectId, setConfirmingProjectId] = useState<string | undefined>()

  return (
    <section className="home-view" aria-labelledby="home-title">
      <div className="home-heading">
        <div><p className="app-kicker">Local-first workspace</p><h2 id="home-title">Your projects</h2><p>Open a saved LED plan or start a new screen from a measured brief.</p></div>
        <div className="home-heading-actions"><button type="button" onClick={() => document.getElementById('project-import')?.click()}>Import project</button><input id="project-import" className="visually-hidden" type="file" accept=".json,.pixl.json,application/json" onChange={(event) => { const file = event.target.files?.[0]; if (file) onImportProject?.(file); event.currentTarget.value = '' }} /><button className="primary-action" type="button" onClick={onNewProject}>＋ New project</button></div>
      </div>
      {recovery && <section className="recovery-card" aria-label="Draft recovery available"><div><p className="app-kicker">Draft recovery available</p><h3>{recovery.projectName}</h3><p>A newer local draft is available. Choose what to do before opening the project.</p></div><div className="recovery-actions"><button type="button" onClick={onRestore}>Restore draft</button><button type="button" onClick={onCompare}>Compare</button><button type="button" onClick={onDiscard}>Discard draft</button></div></section>}
      {recentProjects.length === 0 ? <div className="empty-projects"><span className="empty-icon" aria-hidden="true">□</span><h3>No projects yet</h3><p>Your projects stay on this device until you choose to export or sync them.</p><button className="primary-action" type="button" onClick={onNewProject}>Create your first project</button></div> : <div className="project-grid">{recentProjects.map((project) => <article className="project-card" key={project.projectId}><div className="project-card-icon" aria-hidden="true">▦</div><div><h3>{project.name}</h3><p>Revision {project.revision}</p><time dateTime={project.updatedAt}>{new Date(project.updatedAt).toLocaleDateString()}</time></div><div className="project-card-actions"><button className="card-open" aria-label={'Open project ' + project.name} type="button" onClick={() => onOpenProject?.(project.projectId)}>Open</button><button className="card-export" aria-label={'Export project ' + project.name} type="button" onClick={() => onExportProject?.(project.projectId)}>Export</button>{confirmingProjectId === project.projectId ? <><button className="card-delete-confirm" aria-label={'Confirm delete project ' + project.name} type="button" onClick={() => { setConfirmingProjectId(undefined); onDeleteProject?.(project.projectId) }}>Confirm delete</button><button className="card-delete-cancel" aria-label={'Cancel deleting project ' + project.name} type="button" onClick={() => setConfirmingProjectId(undefined)}>Cancel</button></> : <button className="card-delete" aria-label={'Delete project ' + project.name} type="button" onClick={() => setConfirmingProjectId(project.projectId)}>Delete</button>}</div></article>)}</div>}
    </section>
  )
}


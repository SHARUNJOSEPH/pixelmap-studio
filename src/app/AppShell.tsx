import { lazy, Suspense, type ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { clearCanvasComposition, clearSavedCanvases, loadAdvancedScreens, loadSavedCanvases, loadSentScreens, saveAdvancedScreens, saveSavedCanvases, saveSentScreens, type SavedCanvasEntry, type SentPixelMapPayload } from '../features/pixel-map/sent-screens-store'
import type { LedProcessorProfile } from '../domain/led/processor-profiles'
import { HomeView } from '../features/home/HomeView'
import { NewProjectView } from '../features/home/NewProjectView'
import { createProject, openProject, deleteProject, saveProjectScreen, saveProjectDraft, saveProjectPixelMap, saveProjectProfileSnapshot, saveProjectReport, saveProjectDrawingPack, saveProjectDocument, getProjectRecovery, restoreProjectDraft, discardProjectDraft, type ProjectRecovery } from '../infrastructure/storage/project-lifecycle'
import { updateProjectDrawingPack } from '../domain/documents/project-document'
import type { ProjectDrawingPack } from '../domain/documents/drawing-pack'
import type { HardwareProfile } from '../domain/led/profile-types'
import { upsertProjectScreen, type ProjectDocument, type ProjectScreen } from '../domain/project/project-commands'
import { AutosaveScheduler } from '../infrastructure/storage/autosave-scheduler'
import { createBrowserProjectStorage } from '../infrastructure/storage/browser-storage'
import type { RecentProject } from '../infrastructure/storage/recent-projects'
import { createPerformanceMonitor, defaultPerformanceBudgets } from '../infrastructure/platform/performance-monitor'
import { trackAnalyticsEvent } from '../infrastructure/platform/analytics'
import { createDefaultPixelMapSettings } from '../features/pixel-map/pixel-map-settings-model'
import { applyHardwareProfileToPixelMap } from '../features/pixel-map/profile-to-pixel-map'
import { applyStudioProfileToTitleBlockProject, getAiConnectionStatus, getMcpConnectionStatus, getStudioInitials, loadAiProviderConfig, loadMcpConfig, loadStudioProfile, type StoredAiProviderConfig, type StoredMcpConfig, type StudioProfile } from '../features/account/account-store'
import { serializeProjectFile } from '../infrastructure/storage/project-file'
import { parseProjectFile } from '../infrastructure/storage/project-file'
import { clearSavedStages, clearStageScene, loadSavedStages, saveSavedStages, type SavedStageEntry } from '../features/stage/stage-store'
import { clearMaskSession, clearSavedMasks, loadSavedMasks, saveSavedMasks } from '../features/mask/mask-store'
import type { ScreenMaskEntry } from '../domain/mask/mask-model'

const PixelMapView = lazy(() => import('../features/pixel-map/PixelMapView').then((module) => ({ default: module.PixelMapView })))
const StageView = lazy(() => import('../features/stage/StageView').then((module) => ({ default: module.StageView })))
const MaskView = lazy(() => import('../features/mask/MaskView').then((module) => ({ default: module.MaskView })))
const DocumentsView = lazy(() => import('../features/documents/DocumentsView').then((module) => ({ default: module.DocumentsView })))
const AiAssistantView = lazy(() => import('../features/ai/AiAssistantView').then((module) => ({ default: module.AiAssistantView })))
const CanvasMapView = lazy(() => import('../features/canvas-map/CanvasMapView').then((module) => ({ default: module.CanvasMapView })))
const ProductLibraryView = lazy(() => import('../features/product-library/ProductLibraryView').then((module) => ({ default: module.ProductLibraryView })))
const AccountPanel = lazy(() => import('../features/account/AccountPanel').then((module) => ({ default: module.AccountPanel })))

type NavItem = {
  label: string
  state: 'ready' | 'planned'
}

const navigation: NavItem[] = [
  { label: 'Home', state: 'ready' },
  { label: 'PixelMap', state: 'ready' },
  { label: 'CanvasMap', state: 'ready' },
  { label: 'Stage', state: 'ready' },
  { label: 'Mask', state: 'ready' },
  { label: 'Documents', state: 'ready' },
  { label: 'Product Library', state: 'ready' },
]

const SESSION_KEY = 'pixelmap-studio.session.v1'
const RESTORABLE_VIEWS = new Set(['Home', 'PixelMap', 'CanvasMap', 'Stage', 'Mask', 'Documents', 'Product Library'])
const PROJECT_REQUIRED_VIEWS = new Set(['PixelMap', 'CanvasMap', 'Stage', 'Mask', 'Documents'])
const EMPTY_RECENT_PROJECTS: RecentProject[] = []

interface PersistedSessionState {
  activeView: string
  activeProjectId?: string
}

function readSessionState(): PersistedSessionState {
  if (typeof localStorage === 'undefined') return { activeView: 'Home' }
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return { activeView: 'Home' }
    const parsed = JSON.parse(raw) as Partial<PersistedSessionState>
    const activeView = typeof parsed.activeView === 'string' && RESTORABLE_VIEWS.has(parsed.activeView) ? parsed.activeView : 'Home'
    const activeProjectId = typeof parsed.activeProjectId === 'string' && parsed.activeProjectId ? parsed.activeProjectId : undefined
    return { activeView, activeProjectId }
  } catch {
    return { activeView: 'Home' }
  }
}

function writeSessionState(activeView: string, activeProjectId?: string) {
  if (typeof localStorage === 'undefined') return
  try {
    const viewToSave = RESTORABLE_VIEWS.has(activeView) ? activeView : 'Home'
    localStorage.setItem(SESSION_KEY, JSON.stringify({ activeView: viewToSave, activeProjectId }))
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function AppShell({ children, recentProjects = EMPTY_RECENT_PROJECTS }: { children?: ReactNode; recentProjects?: RecentProject[] }) {
  const performanceMonitor = useRef(createPerformanceMonitor()).current
  const [initialSession] = useState(readSessionState)
  const [activeView, setActiveView] = useState(initialSession.activeView)
  const [restoringSession, setRestoringSession] = useState(Boolean(initialSession.activeProjectId))
  const [projectEntries, setProjectEntries] = useState(recentProjects)
  const [projectError, setProjectError] = useState<string | undefined>()
  const [activeProject, setActiveProject] = useState<{ projectId: string; project: ProjectDocument }>()
  const [recovery, setRecovery] = useState<ProjectRecovery>()
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [sentPixelMapsByProject, setSentPixelMapsByProject] = useState<Record<string, SentPixelMapPayload[]>>({})
  const [advancedScreensByProject, setAdvancedScreensByProject] = useState<Record<string, SentPixelMapPayload[]>>({})
  const [savedCanvasesByProject, setSavedCanvasesByProject] = useState<Record<string, SavedCanvasEntry[]>>({})
  const [savedStagesByProject, setSavedStagesByProject] = useState<Record<string, SavedStageEntry[]>>({})
  const [savedMasksByProject, setSavedMasksByProject] = useState<Record<string, ScreenMaskEntry[]>>({})
  const [selectedProcessor, setSelectedProcessor] = useState<LedProcessorProfile | undefined>()
  const [studioProfile, setStudioProfile] = useState<StudioProfile>(loadStudioProfile)
  const [aiConfig, setAiConfig] = useState<StoredAiProviderConfig>(loadAiProviderConfig)
  const [mcpConfig, setMcpConfig] = useState<StoredMcpConfig>(loadMcpConfig)
  const autosaveRef = useRef<AutosaveScheduler<{ projectId: string; project: ProjectDocument }> | undefined>(undefined)
  useEffect(() => {
    setProjectEntries(recentProjects)
  }, [recentProjects])
  useEffect(() => {
    const targetProjectId = initialSession.activeProjectId
    if (!targetProjectId) {
      setRestoringSession(false)
      return
    }
    let active = true
    openProject(createBrowserProjectStorage(), targetProjectId)
      .then((project) => {
        if (!active) return
        if (project) {
          setActiveProject((current) => current ?? { projectId: targetProjectId, project })
        } else {
          setActiveView((current) => (PROJECT_REQUIRED_VIEWS.has(current) ? 'Home' : current))
        }
      })
      .catch(() => {
        if (!active) return
        setActiveView((current) => (PROJECT_REQUIRED_VIEWS.has(current) ? 'Home' : current))
      })
      .finally(() => {
        if (active) setRestoringSession(false)
      })
    return () => { active = false }
  }, [initialSession.activeProjectId])
  useEffect(() => {
    if (restoringSession) return
    writeSessionState(activeView, activeProject?.projectId)
  }, [activeView, activeProject?.projectId, restoringSession])
  useEffect(() => {
    autosaveRef.current = new AutosaveScheduler(async ({ projectId, project }) => saveProjectDraft(createBrowserProjectStorage(), projectId, project, new Date().toISOString(), Math.max(0, project.revision - 1)), 700)
    return () => { void autosaveRef.current?.flush() }
  }, [])
  useEffect(() => {
    let active = true
    const storage = createBrowserProjectStorage()
    Promise.all(projectEntries.map((entry) => getProjectRecovery(storage, entry.projectId))).then((recoveries) => {
      if (active) setRecovery(recoveries.find((value): value is ProjectRecovery => Boolean(value)))
    }).catch(() => undefined)
    return () => { active = false }
  }, [projectEntries])
  function selectView(nextView: string) {
    setActiveView((current) => {
      if (current !== nextView) {
        void trackAnalyticsEvent('view_opened', { view: nextView })
      }
      return nextView
    })
  }
  async function handleCreateProject(name: string) {
    try {
      const projectId = globalThis.crypto?.randomUUID?.() ?? 'project-' + Date.now()
      const savedAt = new Date().toISOString()
      const storage = createBrowserProjectStorage()
      const result = await createProject(storage, name, projectId, savedAt)
      setProjectEntries((entries) => [{ projectId: result.projectId, name: result.project.metadata.name, updatedAt: savedAt, revision: result.project.revision }, ...entries])
      setActiveProject({ projectId: result.projectId, project: result.project })
      setSelectedProcessor(undefined)
      setProjectError(undefined)
      void trackAnalyticsEvent('project_created')
      selectView('PixelMap')
    } catch (error) {
      setProjectError(error instanceof Error ? error.message : 'Unable to create project.')
    }
  }
  async function handleSaveScreen(screen: ProjectScreen, selectedProfile?: HardwareProfile) {
    if (!activeProject) return
    const savedAt = new Date().toISOString()
    const storage = createBrowserProjectStorage()
    let project = await saveProjectScreen(storage, activeProject.projectId, activeProject.project, screen, savedAt)
    if (selectedProfile) {
      const settings = project.pixelMaps[screen.id] ?? createDefaultPixelMapSettings()
      project = await saveProjectPixelMap(storage, activeProject.projectId, project, screen.id, applyHardwareProfileToPixelMap(settings, selectedProfile), savedAt)
    }
    setActiveProject({ projectId: activeProject.projectId, project })
    autosaveRef.current?.schedule({ projectId: activeProject.projectId, project })
    setProjectEntries((entries) => entries.map((entry) => entry.projectId === activeProject.projectId ? { ...entry, revision: project.revision, updatedAt: savedAt } : entry))
    void trackAnalyticsEvent('screen_saved', { hasProfile: selectedProfile ? 1 : 0 })
  }
  async function handleOpenProject(projectId: string) {
    const measured = await performanceMonitor.measureAsync(defaultPerformanceBudgets.projectOpen, () => openProject(createBrowserProjectStorage(), projectId).catch(() => undefined))
    const project = measured.value
    document.documentElement.dataset.projectOpenMs = measured.event.durationMs.toFixed(1)
    document.documentElement.dataset.projectOpenBudget = measured.event.passed ? 'pass' : 'fail'
    if (project) { setActiveProject({ projectId, project }); setSelectedProcessor(undefined); void trackAnalyticsEvent('project_opened'); selectView('PixelMap'); setProjectError(undefined) }
    else setProjectError('Unable to open the selected project.')
  }
  async function handleRestoreDraft() {
    if (!recovery) return
    try {
      const savedAt = new Date().toISOString()
      const project = await restoreProjectDraft(createBrowserProjectStorage(), recovery, savedAt)
      setActiveProject({ projectId: recovery.projectId, project })
      setSelectedProcessor(undefined)
      setRecovery(undefined)
      setProjectEntries((entries) => entries.map((entry) => entry.projectId === recovery.projectId ? { ...entry, name: project.metadata.name, revision: project.revision, updatedAt: savedAt } : entry))
      selectView('PixelMap')
    } catch (error) { setProjectError(error instanceof Error ? error.message : 'Unable to restore the draft.') }
  }
  async function handleDiscardDraft() {
    if (!recovery) return
    try { await discardProjectDraft(createBrowserProjectStorage(), recovery.projectId); setRecovery(undefined) }
    catch (error) { setProjectError(error instanceof Error ? error.message : 'Unable to discard the draft.') }
  }
  async function handleCompareDraft() {
    if (!recovery) return
    setProjectError('A newer draft differs from the saved project. Restore it or discard it before opening the project.')
  }
  async function handleExportProject(projectId: string) {
    const project = await openProject(createBrowserProjectStorage(), projectId)
    if (!project || typeof document === 'undefined') return
    const blob = new Blob([serializeProjectFile(project)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = project.metadata.name.replace(/[^a-z0-9-_]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() + '.pixl.json'
    link.click()
    URL.revokeObjectURL(url)
    void trackAnalyticsEvent('project_exported')
  }
  async function handleDeleteProject(projectId: string) {
    try {
      await autosaveRef.current?.cancel((pending) => pending.projectId === projectId)
      await deleteProject(createBrowserProjectStorage(), projectId)
      saveSentScreens(projectId, [])
      saveAdvancedScreens(projectId, [])
      clearCanvasComposition(projectId)
      clearSavedCanvases(projectId)
      clearStageScene(projectId)
      clearSavedStages(projectId)
      clearMaskSession(projectId)
      clearSavedMasks(projectId)
      setSentPixelMapsByProject((current) => {
        const next = { ...current }
        delete next[projectId]
        return next
      })
      setAdvancedScreensByProject((current) => {
        const next = { ...current }
        delete next[projectId]
        return next
      })
      setSavedCanvasesByProject((current) => {
        const next = { ...current }
        delete next[projectId]
        return next
      })
      setSavedStagesByProject((current) => {
        const next = { ...current }
        delete next[projectId]
        return next
      })
      setSavedMasksByProject((current) => {
        const next = { ...current }
        delete next[projectId]
        return next
      })
      setProjectEntries((entries) => entries.filter((entry) => entry.projectId !== projectId))
      if (activeProject?.projectId === projectId) { setActiveProject(undefined); setSelectedProcessor(undefined) }
      if (recovery?.projectId === projectId) setRecovery(undefined)
      setProjectError(undefined)
      void trackAnalyticsEvent('project_deleted')
    } catch (error) {
      setProjectError(error instanceof Error ? error.message : 'Unable to delete the selected project.')
    }
  }
  async function handleImportProject(file: File) {
    try {
      const imported = parseProjectFile(await file.text())
      const projectId = globalThis.crypto?.randomUUID?.() ?? 'project-' + Date.now()
      const savedAt = new Date().toISOString()
      const storage = createBrowserProjectStorage()
      const created = await createProject(storage, imported.metadata.name, projectId, savedAt)
      const project = await saveProjectDocument(storage, projectId, { ...imported, metadata: { ...imported.metadata, updatedAt: savedAt } }, savedAt)
      setProjectEntries((entries) => [{ projectId, name: project.metadata.name, updatedAt: savedAt, revision: project.revision }, ...entries])
      setActiveProject({ projectId, project })
      setSelectedProcessor(undefined)
      void trackAnalyticsEvent('project_imported')
      selectView('PixelMap')
      setProjectError(undefined)
      void created
    } catch (error) {
      setProjectError(error instanceof Error ? error.message : 'Unable to import project file.')
    }
  }
  function handleDraftChange(screen: ProjectScreen) {
    if (!activeProject) return
    const draft = upsertProjectScreen(activeProject.project, screen)
    autosaveRef.current?.schedule({ projectId: activeProject.projectId, project: draft })
  }
  async function handlePixelMapSettings(settings: import('../domain/project/project-commands').PixelMapSettings) {
    if (!activeProject?.project.screens[0]) return
    const screenId = activeProject.project.screens[0].id
    const savedAt = new Date().toISOString()
    const project = await saveProjectPixelMap(createBrowserProjectStorage(), activeProject.projectId, activeProject.project, screenId, settings, savedAt)
    setActiveProject({ projectId: activeProject.projectId, project })
    setProjectEntries((entries) => entries.map((entry) => entry.projectId === activeProject.projectId ? { ...entry, revision: project.revision, updatedAt: savedAt } : entry))
  }
  async function handleScreenNameChange(name: string) {
    if (!activeProject?.project.screens[0]) return
    const trimmed = name.trim() || 'Main wall'
    if (trimmed === activeProject.project.screens[0].name) return
    const savedAt = new Date().toISOString()
    const project = await saveProjectScreen(createBrowserProjectStorage(), activeProject.projectId, activeProject.project, { ...activeProject.project.screens[0], name: trimmed }, savedAt)
    setActiveProject({ projectId: activeProject.projectId, project })
    setProjectEntries((entries) => entries.map((entry) => entry.projectId === activeProject.projectId ? { ...entry, revision: project.revision, updatedAt: savedAt } : entry))
  }
  async function handleProfileSelect(profile: HardwareProfile) {
    if (!activeProject) return
    const savedAt = new Date().toISOString()
    const storage = createBrowserProjectStorage()
    let project = await saveProjectProfileSnapshot(storage, activeProject.projectId, activeProject.project, profile, savedAt)
    const screen = project.screens[0]
    if (screen) {
      const currentSettings = project.pixelMaps[screen.id] ?? createDefaultPixelMapSettings()
      project = await saveProjectPixelMap(storage, activeProject.projectId, project, screen.id, applyHardwareProfileToPixelMap(currentSettings, profile), savedAt)
    }
    setActiveProject({ projectId: activeProject.projectId, project })
    setProjectEntries((entries) => entries.map((entry) => entry.projectId === activeProject.projectId ? { ...entry, revision: project.revision, updatedAt: savedAt } : entry))
    void trackAnalyticsEvent('hardware_profile_selected')
  }
  async function handleProcessorProfileSelect(processor: LedProcessorProfile) {
    setSelectedProcessor(processor)
    if (!activeProject?.project.screens[0]) {
      void trackAnalyticsEvent('processor_profile_selected')
      return
    }
    const screen = activeProject.project.screens[0]
    const savedAt = new Date().toISOString()
    const currentSettings = activeProject.project.pixelMaps[screen.id] ?? createDefaultPixelMapSettings()
    const nextSettings = {
      ...currentSettings,
      processorModel: processor.model,
      processorMaximumPixels: processor.maximumPixels,
      processorMaximumPixelsPerPort: processor.maximumPixelsPerPort,
      processorOutputPorts: processor.outputPorts,
      processorSparePorts: processor.sparePortsRecommended,
      processorConfidence: processor.reviewState,
      dataPorts: processor.outputPorts,
      sparePorts: processor.sparePortsRecommended,
    }
    const project = await saveProjectPixelMap(createBrowserProjectStorage(), activeProject.projectId, activeProject.project, screen.id, nextSettings, savedAt)
    setActiveProject({ projectId: activeProject.projectId, project })
    setProjectEntries((entries) => entries.map((entry) => entry.projectId === activeProject.projectId ? { ...entry, revision: project.revision, updatedAt: savedAt } : entry))
    void trackAnalyticsEvent('processor_profile_selected')
  }
  async function handleReportSave(report: import('../domain/documents/project-document').ProjectReport) {
    if (!activeProject) return
    const savedAt = new Date().toISOString()
    const project = await saveProjectReport(createBrowserProjectStorage(), activeProject.projectId, activeProject.project, report, savedAt)
    setActiveProject({ projectId: activeProject.projectId, project })
    setProjectEntries((entries) => entries.map((entry) => entry.projectId === activeProject.projectId ? { ...entry, revision: project.revision, updatedAt: savedAt } : entry))
  }
  async function handleDrawingPackSave(pack: ProjectDrawingPack) {
    if (!activeProject) return
    const savedAt = new Date().toISOString()
    const project = await saveProjectDrawingPack(createBrowserProjectStorage(), activeProject.projectId, activeProject.project, pack, savedAt)
    setActiveProject({ projectId: activeProject.projectId, project })
    setProjectEntries((entries) => entries.map((entry) => entry.projectId === activeProject.projectId ? { ...entry, revision: project.revision, updatedAt: savedAt } : entry))
  }
  function handleDrawingPackDraft(pack: ProjectDrawingPack) {
    if (!activeProject) return
    const draft = updateProjectDrawingPack(activeProject.project, pack)
    setActiveProject((current) =>
      current && current.projectId === activeProject.projectId
        ? { ...current, project: { ...current.project, documents: draft.documents } }
        : current,
    )
    autosaveRef.current?.schedule({ projectId: activeProject.projectId, project: draft })
  }
  async function handleAssistantApply(project: ProjectDocument) {
    if (!activeProject) return
    const savedAt = new Date().toISOString()
    await saveProjectDocument(createBrowserProjectStorage(), activeProject.projectId, project, savedAt)
    setActiveProject({ projectId: activeProject.projectId, project })
    setProjectEntries((entries) => entries.map((entry) => entry.projectId === activeProject.projectId ? { ...entry, revision: project.revision, updatedAt: savedAt } : entry))
  }
  async function handleApplyProfileToProject(profile: StudioProfile) {
    if (!activeProject) return
    const nextPack = applyStudioProfileToTitleBlockProject(activeProject.project, profile, activeProject.project.documents?.pack)
    await handleDrawingPackSave(nextPack)
  }
  const activeProjectId = activeProject?.projectId
  const activeSentPixelMaps = activeProjectId
    ? (sentPixelMapsByProject[activeProjectId] ?? loadSentScreens(activeProjectId))
    : []
  const activeAdvancedScreens = activeProjectId
    ? (advancedScreensByProject[activeProjectId] ?? loadAdvancedScreens(activeProjectId))
    : []
  const activeSavedCanvases = activeProjectId
    ? (savedCanvasesByProject[activeProjectId] ?? loadSavedCanvases(activeProjectId))
    : []
  const activeSavedStages = activeProjectId
    ? (savedStagesByProject[activeProjectId] ?? loadSavedStages(activeProjectId))
    : []
  const activeSavedMasks = activeProjectId
    ? (savedMasksByProject[activeProjectId] ?? loadSavedMasks(activeProjectId, activeSentPixelMaps))
    : []

  function updateActiveSentPixelMaps(next: SentPixelMapPayload[]) {
    if (!activeProjectId) return
    saveSentScreens(activeProjectId, next)
    setSentPixelMapsByProject((current) => ({ ...current, [activeProjectId]: next }))
  }

  function updateActiveAdvancedScreens(next: SentPixelMapPayload[]) {
    if (!activeProjectId) return
    saveAdvancedScreens(activeProjectId, next)
    setAdvancedScreensByProject((current) => ({ ...current, [activeProjectId]: next }))
  }

  function updateActiveSavedCanvases(next: SavedCanvasEntry[]) {
    if (!activeProjectId) return
    saveSavedCanvases(activeProjectId, next)
    setSavedCanvasesByProject((current) => ({ ...current, [activeProjectId]: next }))
  }

  function updateActiveSavedStages(next: SavedStageEntry[]) {
    if (!activeProjectId) return
    saveSavedStages(activeProjectId, next)
    setSavedStagesByProject((current) => ({ ...current, [activeProjectId]: next }))
  }

  function updateActiveSavedMasks(next: ScreenMaskEntry[]) {
    if (!activeProjectId) return
    saveSavedMasks(activeProjectId, next)
    setSavedMasksByProject((current) => ({ ...current, [activeProjectId]: next }))
  }

  function handleSendToCanvas(payload: SentPixelMapPayload) {
    updateActiveSentPixelMaps([payload, ...activeSentPixelMaps])
    void trackAnalyticsEvent('pixelmap_sent_to_canvas')
  }

  const activeScreen = activeProject?.project.screens[0]
  const activePixelMapSettings = activeScreen ? activeProject?.project.pixelMaps[activeScreen.id] : undefined
  const activeSnapshot = activeProject?.project.profileSnapshots[activeProject.project.profileSnapshots.length - 1] as { id?: string } | undefined
  const activePanelProfileId = activeSnapshot?.id
  const activeProcessorId = selectedProcessor?.id
  const activeProcessorModel = selectedProcessor?.model ?? activePixelMapSettings?.processorModel

  const content = activeView === 'PixelMap' ? activeProject ? <Suspense fallback={<section className="welcome-panel"><p className="app-kicker">PixelMap</p><h2>Loading PixelMap workspace…</h2></section>}><PixelMapView key={activeProject.projectId} columns={activeProject.project.screens[0]?.cabinetColumns ?? 12} rows={activeProject.project.screens[0]?.cabinetRows ?? 6} screen={activeProject.project.screens[0]} screenName={activeProject.project.screens[0]?.name ?? 'Main wall'} onScreenNameChange={handleScreenNameChange} onSaveScreen={handleSaveScreen} onDraftChange={handleDraftChange} onProfileSelect={handleProfileSelect} onSendToCanvas={handleSendToCanvas} sentPixelMaps={activeSentPixelMaps} onSentPixelMapsChange={updateActiveSentPixelMaps} advancedScreens={activeAdvancedScreens} onAdvancedScreensChange={updateActiveAdvancedScreens} screenWidthM={activeProject.project.screens[0]?.widthM ?? 6} screenHeightM={activeProject.project.screens[0]?.heightM ?? 3} cabinetWidthM={activeProject.project.screens[0]?.cabinetWidthM ?? 0.5} cabinetHeightM={activeProject.project.screens[0]?.cabinetHeightM ?? 0.5} settings={activeProject.project.screens[0] ? activeProject.project.pixelMaps[activeProject.project.screens[0].id] : undefined} onSettingsChange={handlePixelMapSettings} processorProfile={selectedProcessor ? { model: selectedProcessor.model, maximumPixels: selectedProcessor.maximumPixels, maximumPixelsPerPort: selectedProcessor.maximumPixelsPerPort, outputPorts: selectedProcessor.outputPorts, sparePortsRecommended: selectedProcessor.sparePortsRecommended, reviewState: selectedProcessor.reviewState, evidence: [{ sourceId: selectedProcessor.id, label: selectedProcessor.evidenceLabel }] } : undefined} /></Suspense> : restoringSession ? <section className="welcome-panel"><p className="app-kicker">PixelMap</p><h2>Restoring project…</h2><p>Loading your last opened project.</p></section> : <section className="welcome-panel"><p className="app-kicker">PixelMap</p><h2>Open a project first</h2><p>Create or open a project before defining a screen and generating its PixelMap.</p></section> : activeView === 'New Project' ? <NewProjectView onCancel={() => selectView('Home')} onCreate={handleCreateProject} /> : activeView === 'Home' ? <><HomeView recentProjects={projectEntries} recovery={recovery ? { projectId: recovery.projectId, projectName: recovery.draft.project.metadata.name } : undefined} onRestore={handleRestoreDraft} onCompare={handleCompareDraft} onDiscard={handleDiscardDraft} onNewProject={() => selectView('New Project')} onOpenProject={handleOpenProject} onExportProject={handleExportProject} onDeleteProject={handleDeleteProject} onImportProject={handleImportProject} />{projectError && <p role="alert" className="project-error">{projectError}</p>}</> : children ?? <section className="welcome-panel"><p className="app-kicker">Workspace ready</p><h2>Start with a project</h2><p>Create a local project and define the LED system before adding layout, stage, or documents.</p></section>
  const canvasMapContent = <Suspense fallback={<section className="welcome-panel"><p className="app-kicker">CanvasMap</p><h2>Loading composition editor…</h2></section>}>{activeProject?.project.screens[0] || activeSentPixelMaps.length > 0 || activeSavedCanvases.length > 0 ? <CanvasMapView key={activeProjectId ?? 'default'} projectId={activeProjectId} columns={activeProject?.project.screens[0]?.cabinetColumns ?? activeSentPixelMaps[0]?.columns ?? 12} rows={activeProject?.project.screens[0]?.cabinetRows ?? activeSentPixelMaps[0]?.rows ?? 6} settings={activeProject?.project.screens[0] ? activeProject.project.pixelMaps[activeProject.project.screens[0].id] : undefined} sentPixelMaps={activeSentPixelMaps} onSentPixelMapsChange={updateActiveSentPixelMaps} savedCanvases={activeSavedCanvases} onSavedCanvasesChange={updateActiveSavedCanvases} /> : restoringSession ? <section className="welcome-panel"><p className="app-kicker">CanvasMap</p><h2>Restoring project…</h2><p>Loading your last opened workspace.</p></section> : <section className="welcome-panel"><p className="app-kicker">CanvasMap</p><h2>Save a screen first</h2><p>Create and save a screen definition before composing it.</p></section>}</Suspense>
  const stageContent = <Suspense fallback={<section className="welcome-panel"><p className="app-kicker">Stage</p><h2>Loading 3D workspace…</h2></section>}>{activeProject?.project.screens[0] || activeSentPixelMaps.length > 0 || activeSavedStages.length > 0 ? <StageView key={activeProjectId ?? 'default'} projectId={activeProjectId} screen={activeProject?.project.screens[0]} sentPixelMaps={activeSentPixelMaps} savedStages={activeSavedStages} onSavedStagesChange={updateActiveSavedStages} /> : restoringSession ? <section className="welcome-panel"><p className="app-kicker">Stage</p><h2>Restoring project…</h2><p>Loading your last opened workspace.</p></section> : <section className="welcome-panel"><p className="app-kicker">Stage</p><h2>Send a screen first</h2><p>Send screens from PixelMap to place them in the 3D stage workspace.</p></section>}</Suspense>
  const maskContent = activeProject ? <Suspense fallback={<section className="welcome-panel"><p className="app-kicker">Mask</p><h2>Loading Mask editor…</h2></section>}><MaskView key={activeProjectId ?? 'default'} projectId={activeProjectId} screens={activeProject.project.screens} sentPixelMaps={activeSentPixelMaps} advancedScreens={activeAdvancedScreens} savedMasks={activeSavedMasks} onSavedMasksChange={updateActiveSavedMasks} /></Suspense> : restoringSession ? <section className="welcome-panel"><p className="app-kicker">Mask</p><h2>Restoring project…</h2><p>Loading your last opened workspace.</p></section> : <section className="welcome-panel"><p className="app-kicker">Mask</p><h2>Open a project first</h2><p>Create or open a project before masking screens.</p></section>
  const documentsContent = activeProject ? <Suspense fallback={<section className="welcome-panel"><p className="app-kicker">Documents</p><h2>Loading editor…</h2></section>}><DocumentsView projectId={activeProject.projectId} project={activeProject.project} studioEmail={studioProfile.email} sentPixelMaps={activeSentPixelMaps} advancedScreens={activeAdvancedScreens} savedCanvases={activeSavedCanvases} savedStages={activeSavedStages} savedMasks={activeSavedMasks} onSave={handleReportSave} onSavePack={handleDrawingPackSave} onDraftPackChange={handleDrawingPackDraft} /></Suspense> : restoringSession ? <section className="welcome-panel"><p className="app-kicker">Documents</p><h2>Restoring project…</h2><p>Loading your last opened workspace.</p></section> : <section className="welcome-panel"><p className="app-kicker">Documents</p><h2>Open a project first</h2><p>Create or open a project before editing its report.</p></section>
  const libraryContent = <Suspense fallback={<section className="welcome-panel"><p className="app-kicker">Product Library</p><h2>Loading hardware library…</h2></section>}><ProductLibraryView hasActiveProject={Boolean(activeProject)} activePanelProfileId={activePanelProfileId} activeProcessorId={activeProcessorId} activeProcessorModel={activeProcessorModel} onSelect={activeProject ? handleProfileSelect : undefined} onSelectProcessor={activeProject ? handleProcessorProfileSelect : undefined} /></Suspense>
  const aiStatus = getAiConnectionStatus(aiConfig)
  const mcpStatus = getMcpConnectionStatus(mcpConfig)
  const studioInitials = getStudioInitials(studioProfile)
  const hasCustomAuthor = Boolean(studioProfile.displayName.trim() || studioProfile.designer.trim() || studioProfile.drawnBy.trim())
  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <p className="app-kicker">LED planning workspace</p>
          <h1>PixelMap Studio</h1>
        </div>
        <div className="app-header-actions">
          <span className="offline-status" aria-label="Application status">
            <span aria-hidden="true">●</span> {mcpStatus.isConnected ? `${aiStatus.headerLabel} · MCP` : aiStatus.headerLabel}
          </span>
          <button type="button" onClick={() => { setAccountOpen(false); setAssistantOpen((open) => !open) }} aria-expanded={assistantOpen}>AI Assistant</button>
          <button type="button" onClick={() => { setAssistantOpen(false); setAccountOpen((open) => !open) }} aria-expanded={accountOpen}>
            {hasCustomAuthor ? `Account · ${studioInitials}` : 'Account'}
          </button>
        </div>
      </header>
      <div className="app-body">
        <nav aria-label="Project workspace">
          <button className="new-project-button" type="button" onClick={() => selectView('New Project')}>New Project</button>
          <ul>
            {navigation.map((item) => (
              <li key={item.label}>
                <button type="button" disabled={item.state === 'planned'} aria-current={activeView === item.label ? 'page' : undefined} onClick={() => selectView(item.label)}>
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <main className={activeView === 'PixelMap' ? 'main-pixel-map' : activeView === 'CanvasMap' ? 'main-canvas-map' : activeView === 'Stage' ? 'main-stage' : activeView === 'Mask' ? 'main-mask' : activeView === 'Documents' ? 'main-documents' : undefined}>{activeView === 'CanvasMap' ? canvasMapContent : activeView === 'Stage' ? stageContent : activeView === 'Mask' ? maskContent : activeView === 'Documents' ? documentsContent : activeView === 'Product Library' ? libraryContent : content}{accountOpen && <Suspense fallback={null}><AccountPanel onClose={() => setAccountOpen(false)} activeProject={activeProject} studioProfile={studioProfile} aiConfig={aiConfig} mcpConfig={mcpConfig} onStudioProfileChange={setStudioProfile} onAiConfigChange={setAiConfig} onMcpConfigChange={setMcpConfig} onApplyProfileToProject={handleApplyProfileToProject} /></Suspense>}{assistantOpen && activeProject && <Suspense fallback={null}><AiAssistantView project={activeProject.project} aiConfig={aiConfig} mcpConfig={mcpConfig} onApply={handleAssistantApply} onClose={() => setAssistantOpen(false)} onOpenAccount={() => { setAssistantOpen(false); setAccountOpen(true) }} /></Suspense>}</main>
      </div>
    </div>
  )
}

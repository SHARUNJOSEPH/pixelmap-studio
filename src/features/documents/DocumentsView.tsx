import { useEffect, useMemo, useRef, useState } from 'react'
import {
  buildEngineeringSummaryText,
  createDrawingPackFromProject,
  createEngineeringNotesPage,
  createMediaDeliveryPage,
  createOverviewPage,
  createScreenSpecPage,
  duplicatePageInPack,
  movePageInPack,
  removePageFromPack,
  resolvePageNumber,
  type DocumentProjectAssets,
  type DrawingPage,
  type DrawingPageSize,
  type ProjectDrawingPack,
} from '../../domain/documents/drawing-pack'
import {
  createWiringSpecPage,
  ensurePackEngineeringPanels,
} from '../../domain/documents/wiring-engineering'
import { createProjectReport, renderDrawingPackPrintHtml, type ProjectReport } from '../../domain/documents/project-document'
import type { ProjectDocument } from '../../domain/project/project-commands'
import type { SavedCanvasEntry, SentPixelMapPayload } from '../pixel-map/sent-screens-store'
import type { SavedStageEntry } from '../stage/stage-store'
import type { ScreenMaskEntry } from '../../domain/mask/mask-model'
import { DocumentPageForm } from './DocumentPageForm'
import { DrawingSheetPreview, type DocumentFocusSection } from './DrawingSheetPreview'
import { TitleBlockForm } from './TitleBlockForm'
import { exportDrawingPackToPdf } from './document-pdf-export'
import { trackAnalyticsEvent } from '../../infrastructure/platform/analytics'
import '../../styles/documents.css'

type DocumentsViewProps = {
  projectId?: string
  project: ProjectDocument
  studioEmail?: string
  sentPixelMaps?: SentPixelMapPayload[]
  advancedScreens?: SentPixelMapPayload[]
  savedCanvases?: SavedCanvasEntry[]
  savedStages?: SavedStageEntry[]
  savedMasks?: ScreenMaskEntry[]
  onSave?: (report: ProjectReport) => Promise<void>
  onSavePack?: (pack: ProjectDrawingPack) => Promise<void>
  onDraftPackChange?: (pack: ProjectDrawingPack) => void
}

const PAGE_KIND_LABEL: Record<DrawingPage['kind'], string> = {
  overview: 'Overview',
  'screen-spec': 'Screen Spec',
  'media-delivery': 'Delivery',
  'engineering-notes': 'Notes',
}

export function DocumentsView({
  projectId,
  project,
  studioEmail,
  sentPixelMaps = [],
  advancedScreens = [],
  savedCanvases = [],
  savedStages = [],
  savedMasks = [],
  onSave,
  onSavePack,
  onDraftPackChange,
}: DocumentsViewProps) {
  const assets = useMemo<DocumentProjectAssets>(
    () => ({ sentPixelMaps, advancedScreens, savedCanvases, savedStages, savedMasks }),
    [sentPixelMaps, advancedScreens, savedCanvases, savedStages, savedMasks],
  )

  const [pack, setPack] = useState<ProjectDrawingPack>(() =>
    project.documents?.pack
      ? ensurePackEngineeringPanels(structuredClone(project.documents.pack), project, assets)
      : ensurePackEngineeringPanels(createDrawingPackFromProject(project, assets), project, assets),
  )
  const [leftTab, setLeftTab] = useState<'pages' | 'title-block'>('pages')
  const [zoom, setZoom] = useState<'fit' | '75' | '100'>('fit')
  const [focusSection, setFocusSection] = useState<DocumentFocusSection | undefined>()
  const [saveState, setSaveState] = useState<'idle' | 'dirty' | 'saving' | 'saved' | 'error'>(
    project.documents?.pack ? 'saved' : 'idle',
  )
  const [exportState, setExportState] = useState<{ status: 'idle' | 'exporting' | 'done' | 'error'; message?: string }>({
    status: 'idle',
  })
  const [confirmAutoBuild, setConfirmAutoBuild] = useState(false)
  const [fitScale, setFitScale] = useState(0.65)
  const previewStageRef = useRef<HTMLDivElement>(null)
  const loadedProjectKeyRef = useRef<string>(`${projectId ?? ''}:${project.metadata.createdAt}`)
  const pendingDraftSyncRef = useRef(false)
  const onDraftPackChangeRef = useRef(onDraftPackChange)
  onDraftPackChangeRef.current = onDraftPackChange

  useEffect(() => {
    const nextKey = `${projectId ?? ''}:${project.metadata.createdAt}`
    if (loadedProjectKeyRef.current === nextKey) return
    loadedProjectKeyRef.current = nextKey
    pendingDraftSyncRef.current = false
    setPack(
      project.documents?.pack
        ? ensurePackEngineeringPanels(structuredClone(project.documents.pack), project, assets)
        : ensurePackEngineeringPanels(createDrawingPackFromProject(project, assets), project, assets),
    )
    setSaveState(project.documents?.pack ? 'saved' : 'idle')
    setExportState({ status: 'idle' })
    setConfirmAutoBuild(false)
  }, [projectId, project, assets])

  useEffect(() => {
    if (!pendingDraftSyncRef.current) return
    pendingDraftSyncRef.current = false
    onDraftPackChangeRef.current?.(pack)
  }, [pack])

  useEffect(() => {
    const stage = previewStageRef.current
    if (!stage) return
    const updateScale = () => {
      const availW = Math.max(240, stage.clientWidth - 28)
      const availH = Math.max(180, stage.clientHeight - 28)
      const next = Math.min(availW / 1120, availH / 792, 1.05)
      if (Number.isFinite(next) && next > 0) setFitScale(Math.max(0.25, next))
    }
    updateScale()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(updateScale)
    observer.observe(stage)
    return () => observer.disconnect()
  }, [])

  const activePage = useMemo(
    () => pack.pages.find((p) => p.id === pack.activePageId) ?? pack.pages[0],
    [pack.pages, pack.activePageId],
  )

  function updatePack(updater: (current: ProjectDrawingPack) => ProjectDrawingPack) {
    pendingDraftSyncRef.current = true
    setPack(updater)
    setSaveState('dirty')
    setExportState({ status: 'idle' })
  }

  function selectPage(pageId: string) {
    setPack((current) => (current.activePageId === pageId ? current : { ...current, activePageId: pageId }))
  }

  function updateActivePage(nextPage: DrawingPage) {
    updatePack((current) => ({
      ...current,
      pages: current.pages.map((p) => (p.id === nextPage.id ? nextPage : p)),
    }))
  }

  function addPage(page: DrawingPage) {
    updatePack((current) => ({
      ...current,
      activePageId: page.id,
      pages: [...current.pages, page],
    }))
    setLeftTab('pages')
  }

  function handleAutoBuild() {
    setConfirmAutoBuild(false)
    updatePack((current) => {
      const rebuilt = ensurePackEngineeringPanels(createDrawingPackFromProject(project, assets), project, assets)
      return {
        ...rebuilt,
        pageSize: current.pageSize,
        showPageNumbers: current.showPageNumbers,
        titleBlock: {
          ...rebuilt.titleBlock,
          ...current.titleBlock,
          projectName: current.titleBlock.projectName || rebuilt.titleBlock.projectName,
        },
      }
    })
  }

  async function handleSave() {
    setSaveState('saving')
    try {
      if (onSavePack) {
        await onSavePack(pack)
      } else if (onSave) {
        const notesPage = pack.pages.find((p): p is Extract<DrawingPage, { kind: 'engineering-notes' }> => p.kind === 'engineering-notes')
        const fallback = createProjectReport(project)
        await onSave({
          title: pack.titleBlock.projectName || fallback.title,
          summary: notesPage?.summary ?? fallback.summary,
          notes: notesPage?.notes ?? fallback.notes,
        })
      }
      setSaveState('saved')
      void trackAnalyticsEvent('drawing_pack_saved', { pages: pack.pages.length })
    } catch {
      setSaveState('error')
    }
  }

  async function handleExportPdf() {
    setExportState({ status: 'exporting' })
    try {
      const filename = await exportDrawingPackToPdf(pack, savedMasks)
      setExportState({ status: 'done', message: `Exported ${filename}` })
      void trackAnalyticsEvent('drawing_pack_pdf_exported', { pageSize: pack.pageSize, pages: pack.pages.length })
    } catch {
      setExportState({ status: 'error', message: 'PDF export failed. Try Print / Save PDF as a fallback.' })
    }
  }

  function handlePrint() {
    const html = renderDrawingPackPrintHtml(pack, savedMasks)
    const popup = globalThis.open('', '_blank', 'noopener,noreferrer')
    if (!popup) return
    popup.document.write(html)
    popup.document.close()
    popup.focus()
    popup.print()
    void trackAnalyticsEvent('drawing_pack_printed', { pageSize: pack.pageSize, pages: pack.pages.length })
  }

  function handlePreviewSectionClick(section: DocumentFocusSection) {
    setFocusSection(section)
    if (section === 'title-block') {
      setLeftTab('title-block')
    }
  }

  function getPageDisplayTitle(page: DrawingPage): string {
    if (page.sheetTitleOverride.trim()) return page.sheetTitleOverride.trim()
    if (page.kind === 'screen-spec') {
      const names = page.slots.map((s) => s.label).filter(Boolean)
      return names.length > 0 ? names.join(' & ') : 'LED Screen Sheet'
    }
    if (page.kind === 'overview') return page.sourceLabel || 'Overview / Elevation'
    if (page.kind === 'media-delivery') return page.headerTitleLine2.replaceAll('*', '').trim() || 'File Delivery Specs'
    return page.heading || 'Engineering Notes'
  }

  const statusLabel =
    saveState === 'saving'
      ? 'Saving…'
      : saveState === 'saved'
        ? 'Saved locally'
        : saveState === 'dirty'
          ? 'Unsaved edits'
          : saveState === 'error'
            ? 'Save failed'
            : 'Editable session'

  const statusClass =
    saveState === 'saved'
      ? 'doc-status-pill is-saved'
      : saveState === 'dirty'
        ? 'doc-status-pill is-dirty'
        : saveState === 'error'
          ? 'doc-status-pill is-error'
          : 'doc-status-pill'

  return (
    <section className="documents-studio" aria-labelledby="documents-title">
      <div className="doc-topbar">
        <div className="doc-topbar-title">
          <div>
            <p className="app-kicker">Documents · editable CAD drawing pack</p>
            <h2 id="documents-title">Document Session</h2>
          </div>
          <span className={statusClass}>{statusLabel}</span>
          {exportState.status === 'done' && exportState.message && (
            <span className="doc-status-pill is-saved">{exportState.message}</span>
          )}
          {exportState.status === 'error' && exportState.message && (
            <span role="alert" className="doc-status-pill is-error">{exportState.message}</span>
          )}
        </div>
      </div>

      {saveState === 'error' && (
        <p role="alert" className="project-error">
          Unable to save the document session. Your edits remain open here; try again.
        </p>
      )}

      <div className="doc-toolbar" role="toolbar" aria-label="Document session controls">
        <div className="doc-toolgroup">
          <span className="doc-toolgroup-label">Sheet</span>
          <select
            aria-label="Sheet paper size"
            value={pack.pageSize}
            onChange={(e) => updatePack((c) => ({ ...c, pageSize: e.target.value as DrawingPageSize }))}
          >
            <option value="a3-landscape">A3 Landscape</option>
            <option value="a4-landscape">A4 Landscape</option>
          </select>
          <button
            type="button"
            aria-pressed={pack.showPageNumbers}
            onClick={() => updatePack((c) => ({ ...c, showPageNumbers: !c.showPageNumbers }))}
          >
            Page #
          </button>
        </div>

        <div className="doc-toolgroup">
          <span className="doc-toolgroup-label">Zoom</span>
          <button type="button" aria-pressed={zoom === 'fit'} onClick={() => setZoom('fit')}>Fit</button>
          <button type="button" aria-pressed={zoom === '75'} onClick={() => setZoom('75')}>75%</button>
          <button type="button" aria-pressed={zoom === '100'} onClick={() => setZoom('100')}>100%</button>
        </div>

        {confirmAutoBuild ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 12, color: '#f6c46d' }}>Rebuild pages from project?</span>
            <button type="button" className="doc-btn-primary" onClick={handleAutoBuild}>Confirm</button>
            <button type="button" className="doc-btn-small" onClick={() => setConfirmAutoBuild(false)}>Cancel</button>
          </div>
        ) : (
          <button type="button" className="doc-btn" onClick={() => setConfirmAutoBuild(true)}>
            Auto-build from project
          </button>
        )}

        <div className="doc-toolbar-actions">
          <button
            type="button"
            className="doc-btn-primary"
            onClick={handleSave}
            disabled={saveState === 'saving'}
          >
            {saveState === 'saved' ? 'Saved locally' : 'Save session'}
          </button>
          <button
            type="button"
            className="doc-btn-export"
            onClick={handleExportPdf}
            disabled={exportState.status === 'exporting'}
          >
            {exportState.status === 'exporting' ? 'Exporting PDF…' : 'Export PDF'}
          </button>
          <button type="button" className="doc-btn" onClick={handlePrint}>
            Print
          </button>
        </div>
      </div>

      <div className="doc-workspace">
        <aside className="doc-pane" aria-label="Pages and shared title block">
          <div className="doc-pane-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={leftTab === 'pages'}
              onClick={() => setLeftTab('pages')}
            >
              Pages ({pack.pages.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={leftTab === 'title-block'}
              onClick={() => setLeftTab('title-block')}
            >
              Title Block
            </button>
          </div>

          {leftTab === 'pages' ? (
            <>
              <div className="doc-card">
                <div className="doc-card-head">
                  <h3>Add Sheet</h3>
                </div>
                <div className="doc-add-pages-grid">
                  <button
                    type="button"
                    className="doc-btn-small"
                    onClick={() => addPage(createScreenSpecPage([], { fallbackPitchMm: project.screens[0]?.pitchMm }))}
                  >
                    + Screen Sheet
                  </button>
                  <button
                    type="button"
                    className="doc-btn-small"
                    onClick={() => addPage(createOverviewPage())}
                  >
                    + Overview
                  </button>
                  <button
                    type="button"
                    className="doc-btn-small"
                    onClick={() => addPage(createMediaDeliveryPage('resolume'))}
                  >
                    + Delivery Spec
                  </button>
                  <button
                    type="button"
                    className="doc-btn-small"
                    onClick={() => {
                      const info = buildEngineeringSummaryText(project)
                      addPage(createEngineeringNotesPage(info.heading, info.summary, info.notes))
                    }}
                  >
                    + Eng. Notes
                  </button>
                  <button
                    type="button"
                    className="doc-btn-small"
                    style={{ gridColumn: '1 / -1' }}
                    onClick={() => addPage(createWiringSpecPage(project, assets.advancedScreens[0]))}
                  >
                    + Wiring Sheet{assets.advancedScreens.length > 0 ? ` (${assets.advancedScreens.length} saved)` : ''}
                  </button>
                </div>
              </div>

              <div className="doc-page-list" role="list" aria-label="Drawing pack pages">
                {pack.pages.map((page, index) => {
                  const info = resolvePageNumber(pack, page.id)
                  const isActive = activePage?.id === page.id
                  return (
                    <div
                      key={page.id}
                      role="listitem"
                      className={`doc-page-item${isActive ? ' is-active' : ''}${page.enabled ? '' : ' is-hidden'}`}
                    >
                      <button
                        type="button"
                        className="doc-page-item-main"
                        onClick={() => selectPage(page.id)}
                      >
                        <span className="doc-page-item-kicker">
                          {page.enabled ? `P${info.number}` : 'Hidden'} · {page.kind === 'screen-spec' && page.sheetRole === 'wiring' ? 'Wiring' : PAGE_KIND_LABEL[page.kind]}
                        </span>
                        <span className="doc-page-item-title">{getPageDisplayTitle(page)}</span>
                      </button>
                      <div className="doc-page-item-controls">
                        <button
                          type="button"
                          className="doc-btn-small"
                          aria-label={`Move page ${index + 1} up`}
                          disabled={index === 0}
                          onClick={() => updatePack((c) => movePageInPack(c, page.id, -1))}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="doc-btn-small"
                          aria-label={`Move page ${index + 1} down`}
                          disabled={index === pack.pages.length - 1}
                          onClick={() => updatePack((c) => movePageInPack(c, page.id, 1))}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className="doc-btn-small"
                          aria-label={`Duplicate page ${index + 1}`}
                          onClick={() => updatePack((c) => duplicatePageInPack(c, page.id))}
                        >
                          Dup
                        </button>
                        <button
                          type="button"
                          className="doc-btn-danger"
                          aria-label={`Delete page ${index + 1}`}
                          disabled={pack.pages.length <= 1}
                          onClick={() => updatePack((c) => removePageFromPack(c, page.id))}
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </>
          ) : (
            <TitleBlockForm
              titleBlock={pack.titleBlock}
              studioEmail={studioEmail}
              highlighted={focusSection === 'title-block'}
              onChange={(nextTitleBlock) => updatePack((c) => ({ ...c, titleBlock: nextTitleBlock }))}
            />
          )}
        </aside>

        <section className="doc-pane" aria-label="Selected sheet form editor">
          {activePage && (
            <DocumentPageForm
              page={activePage}
              project={project}
              assets={assets}
              focusSection={focusSection}
              onChangePage={updateActivePage}
            />
          )}
        </section>

        <div className="doc-preview-column">
          <div className="doc-preview-stage" ref={previewStageRef}>
            {(() => {
              const scale = zoom === 'fit' ? fitScale : zoom === '75' ? 0.75 : 1
              return (
                <div
                  className="doc-sheet-scale-box"
                  style={{ width: `${Math.round(1120 * scale)}px`, height: `${Math.round(792 * scale)}px` }}
                >
                  <div style={{ width: 1120, height: 792, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
                    {activePage && (
                      <DrawingSheetPreview
                        pack={pack}
                        page={activePage}
                        savedMasks={savedMasks}
                        onSelectSection={handlePreviewSectionClick}
                      />
                    )}
                  </div>
                </div>
              )
            })()}
          </div>

          <div className="doc-sheet-strip" aria-label="Sheet pages switcher">
            {pack.pages.map((page, index) => {
              const info = resolvePageNumber(pack, page.id)
              return (
                <button
                  key={page.id}
                  type="button"
                  className="doc-strip-chip"
                  aria-current={activePage?.id === page.id ? 'page' : undefined}
                  onClick={() => selectPage(page.id)}
                >
                  {page.enabled ? `${info.number}.` : `[Hidden ${index + 1}]`} {getPageDisplayTitle(page)}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}

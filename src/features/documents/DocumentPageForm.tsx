import { useRef, useState } from 'react'
import {
  applyMediaServerPreset,
  buildEngineeringSummaryText,
  buildScreenSpecRowsFromSlots,
  createSlotFromPixelMap,
  makeId,
  syncSlotFromAssets,
  type DocumentProjectAssets,
  type DrawingPage,
  type MediaDeliveryDrawingPage,
  type MediaServerPresetId,
  type OverviewDrawingPage,
  type ScreenLayoutPreset,
  type ScreenSpecDrawingPage,
  type ScreenVisualSlot,
  type SlotMaskDisplayMode,
  type SpecTableRow,
} from '../../domain/documents/drawing-pack'
import {
  buildWiringEngineeringSnapshotFromProject,
  resolveEngineeringPanelForSlots,
  type WiringEngineeringSnapshot,
} from '../../domain/documents/wiring-engineering'
import type { ProjectDocument } from '../../domain/project/project-commands'
import type { DocumentFocusSection } from './DrawingSheetPreview'
import {
  createSlotFromOptionKey,
  createUploadedImageSlot,
  listAssignableAssets,
  readImageFileAsDataUrl,
} from './document-asset-helpers'

type Props = {
  page: DrawingPage
  project: ProjectDocument
  assets: DocumentProjectAssets
  focusSection?: DocumentFocusSection
  onChangePage: (next: DrawingPage) => void
}

const LAYOUT_PRESETS: Array<{ id: ScreenLayoutPreset; label: string }> = [
  { id: 'single', label: '1 Screen' },
  { id: 'side-by-side', label: '2 Side-by-Side' },
  { id: 'stacked', label: '2 Stacked' },
  { id: 'three-across', label: '3 Across' },
  { id: 'grid-2x2', label: '2×2 Grid' },
]

const MEDIA_PRESETS: Array<{ id: MediaServerPresetId; label: string }> = [
  { id: 'resolume', label: 'Resolume DXV3' },
  { id: 'watchout-7', label: 'Watchout 7' },
  { id: 'disguise-d3', label: 'Disguise D3' },
  { id: 'custom', label: 'Custom' },
]

export function DocumentPageForm({ page, project, assets, focusSection, onChangePage }: Props) {
  const uploadSlotInputRef = useRef<HTMLInputElement>(null)
  const uploadOverviewInputRef = useRef<HTMLInputElement>(null)
  const [assignPickKey, setAssignPickKey] = useState<string>('')
  const [wiringPickId, setWiringPickId] = useState<string>('')

  const assignableOptions = listAssignableAssets(project, assets)
  const effectivePickKey = assignPickKey || assignableOptions[0]?.key || ''
  const effectiveWiringPickId =
    (wiringPickId && assets.advancedScreens.some((item) => item.id === wiringPickId) ? wiringPickId : '') ||
    assets.advancedScreens[0]?.id ||
    ''

  function updateSpecRows(rows: SpecTableRow[], updater: (row: SpecTableRow) => SpecTableRow, targetId: string) {
    return rows.map((row) => (row.id === targetId ? updater(row) : row))
  }

  async function handleAddUploadedSlot(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.currentTarget.value = ''
    if (!file || page.kind !== 'screen-spec') return
    try {
      const dataUrl = await readImageFileAsDataUrl(file)
      const label = file.name.replace(/\.[^.]+$/, '') || 'Uploaded Diagram'
      const nextSlots = [...page.slots, createUploadedImageSlot(label, dataUrl)]
      onChangePage({ ...page, slots: nextSlots })
    } catch {
      // Ignore unreadable file
    }
  }

  async function handleOverviewUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.currentTarget.value = ''
    if (!file || page.kind !== 'overview') return
    try {
      const dataUrl = await readImageFileAsDataUrl(file)
      onChangePage({
        ...page,
        sourceType: 'upload',
        sourceRefId: undefined,
        sourceLabel: file.name,
        imageDataUrl: dataUrl,
      })
    } catch {
      // Ignore unreadable file
    }
  }

  function renderCommonHeaderCard() {
    return (
      <section className={`doc-card${focusSection === 'header' ? ' is-highlighted' : ''}`} aria-label="Sheet frame settings">
        <div className="doc-card-head">
          <h3>Sheet Header &amp; Visibility</h3>
        </div>
        {page.kind !== 'media-delivery' && (
          <label className="doc-field">
            <span>Sheet Title Override (leave blank to use default)</span>
            <input
              type="text"
              placeholder="Uses default Sheet Title from Title Block"
              value={page.sheetTitleOverride}
              onChange={(e) => onChangePage({ ...page, sheetTitleOverride: e.target.value })}
            />
          </label>
        )}
        <label className="doc-checkbox">
          <input
            type="checkbox"
            checked={page.enabled}
            onChange={(e) => onChangePage({ ...page, enabled: e.target.checked })}
          />
          <span>Include this sheet in PDF export</span>
        </label>
      </section>
    )
  }

  function renderOverviewForm(overview: OverviewDrawingPage) {
    return (
      <>
        <section className={`doc-card${focusSection === 'visuals' ? ' is-highlighted' : ''}`} aria-label="Overview drawing source">
          <div className="doc-card-head">
            <h3>Elevation / Stage Drawing</h3>
            <button type="button" className="doc-btn-small" onClick={() => uploadOverviewInputRef.current?.click()}>
              Upload image
            </button>
            <input
              ref={uploadOverviewInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="visually-hidden"
              aria-label="Upload elevation image"
              onChange={handleOverviewUpload}
            />
          </div>

          <label className="doc-field">
            <span>Assign Saved Stage or CanvasMap</span>
            <select
              value={overview.sourceType === 'stage' || overview.sourceType === 'canvas' ? `${overview.sourceType}:${overview.sourceRefId ?? ''}` : ''}
              onChange={(e) => {
                const val = e.target.value
                if (!val) return
                const [kind, ...rest] = val.split(':')
                const id = rest.join(':')
                if (kind === 'stage') {
                  const found = assets.savedStages.find((s) => s.id === id)
                  if (found) {
                    onChangePage({
                      ...overview,
                      sourceType: 'stage',
                      sourceRefId: found.id,
                      sourceLabel: found.name,
                      imageDataUrl: found.thumbnailUrl,
                    })
                  }
                } else if (kind === 'canvas') {
                  const found = assets.savedCanvases.find((c) => c.id === id)
                  if (found) {
                    onChangePage({
                      ...overview,
                      sourceType: 'canvas',
                      sourceRefId: found.id,
                      sourceLabel: found.name,
                      imageDataUrl: found.thumbnailUrl,
                    })
                  }
                }
              }}
            >
              <option value="">
                {overview.sourceType === 'upload' ? `Uploaded: ${overview.sourceLabel}` : 'Select saved Stage or CanvasMap...'}
              </option>
              {assets.savedStages.length > 0 && (
                <optgroup label="Saved 3D Stages">
                  {assets.savedStages.map((stage) => (
                    <option key={stage.id} value={`stage:${stage.id}`}>
                      {stage.name} ({stage.objects.length} screens)
                    </option>
                  ))}
                </optgroup>
              )}
              {assets.savedCanvases.length > 0 && (
                <optgroup label="Saved CanvasMaps">
                  {assets.savedCanvases.map((canvas) => (
                    <option key={canvas.id} value={`canvas:${canvas.id}`}>
                      {canvas.name} ({canvas.logicalWidth}×{canvas.logicalHeight})
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>

          <div className="doc-field-grid">
            <label className="doc-field">
              <span>Image Fit</span>
              <select
                value={overview.fitMode}
                onChange={(e) => onChangePage({ ...overview, fitMode: e.target.value as 'contain' | 'cover' })}
              >
                <option value="contain">Contain (Full Drawing)</option>
                <option value="cover">Cover (Fill Area)</option>
              </select>
            </label>
            <label className="doc-field">
              <span>Vertical Alignment</span>
              <select
                value={overview.vAlign}
                onChange={(e) => onChangePage({ ...overview, vAlign: e.target.value as 'top' | 'center' | 'bottom' })}
              >
                <option value="top">Top</option>
                <option value="center">Center</option>
                <option value="bottom">Bottom</option>
              </select>
            </label>
          </div>
        </section>

        <section className={`doc-card${focusSection === 'notes' ? ' is-highlighted' : ''}`} aria-label="Overview notes">
          <div className="doc-card-head">
            <h3>Optional Overview Callout</h3>
          </div>
          <label className="doc-field">
            <span>Overview Caption</span>
            <input
              type="text"
              value={overview.caption}
              placeholder="e.g. Front facade elevation showing LED 01–05"
              onChange={(e) => onChangePage({ ...overview, caption: e.target.value })}
            />
          </label>
          <label className="doc-field">
            <span>Notes</span>
            <textarea
              rows={3}
              value={overview.notes}
              onChange={(e) => onChangePage({ ...overview, notes: e.target.value })}
            />
          </label>
        </section>
      </>
    )
  }

  function renderSlotEditor(screenPage: ScreenSpecDrawingPage, slot: ScreenVisualSlot, index: number) {
    const selectedOptionKey =
      slot.sourceRefId && slot.sourceType !== 'upload' ? `${slot.sourceType}:${slot.sourceRefId}` : ''
    const allMasks = assets.savedMasks ?? []
    const screenMasks = slot.sourceRefId
      ? allMasks.filter((m) => m.screenId === slot.sourceRefId)
      : []
    const otherMasks = allMasks.filter((m) => !slot.sourceRefId || m.screenId !== slot.sourceRefId)
    const displayMode: SlotMaskDisplayMode = slot.maskDisplayMode ?? 'original'

    function updateSlot(nextSlot: ScreenVisualSlot) {
      const nextSlots = screenPage.slots.map((item) => (item.id === slot.id ? nextSlot : item))
      if (nextSlot.sourceType === 'advanced-wiring') {
        onChangePage({
          ...screenPage,
          slots: nextSlots,
          showEngineeringPanel: true,
          engineeringPanel: resolveEngineeringPanelForSlots(nextSlots, project, assets),
        })
        return
      }
      onChangePage({ ...screenPage, slots: nextSlots })
    }

    return (
      <div key={slot.id} className="doc-slot-card">
        <div className="doc-slot-header">
          <strong>Slot {index + 1}: {slot.label}</strong>
          <div style={{ display: 'flex', gap: 4 }}>
            {slot.sourceRefId && (
              <button
                type="button"
                className="doc-btn-small"
                title="Refresh latest artwork & specs from source"
                onClick={() => updateSlot(syncSlotFromAssets(slot, assets, project))}
              >
                Sync
              </button>
            )}
            <button
              type="button"
              className="doc-btn-danger"
              aria-label={`Remove slot ${slot.label}`}
              onClick={() =>
                onChangePage({
                  ...screenPage,
                  slots: screenPage.slots.filter((item) => item.id !== slot.id),
                })
              }
            >
              Remove
            </button>
          </div>
        </div>

        <div className="doc-field-grid">
          <label className="doc-field">
            <span>Display Label</span>
            <input
              type="text"
              value={slot.label}
              onChange={(e) => updateSlot({ ...slot, label: e.target.value })}
            />
          </label>
          <label className="doc-field">
            <span>Assigned Source</span>
            <select
              value={selectedOptionKey}
              onChange={(e) => {
                const replacement = createSlotFromOptionKey(e.target.value, project, assets)
                if (replacement) updateSlot({ ...replacement, id: slot.id })
              }}
            >
              <option value="">
                {slot.sourceType === 'upload' ? 'Uploaded image' : 'Choose source...'}
              </option>
              {assignableOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="doc-field-grid">
          <label className="doc-field">
            <span>Screen Mask View</span>
            <select
              aria-label={`Screen mask display for ${slot.label}`}
              value={displayMode}
              onChange={(e) => {
                const nextMode = e.target.value as SlotMaskDisplayMode
                if (nextMode === 'original') {
                  updateSlot({ ...slot, maskDisplayMode: 'original' })
                  return
                }
                const autoMask =
                  (slot.maskId ? allMasks.find((m) => m.id === slot.maskId) : undefined) ??
                  screenMasks[0] ??
                  allMasks[0]
                updateSlot({
                  ...slot,
                  maskDisplayMode: nextMode,
                  maskId: autoMask?.id ?? slot.maskId,
                  maskImageDataUrl: autoMask?.maskedDataUrl ?? slot.maskImageDataUrl,
                })
              }}
            >
              <option value="original">Original Screen Only</option>
              <option value="side-by-side" disabled={allMasks.length === 0 && !slot.maskImageDataUrl}>
                Side-by-Side (Original + Mask)
              </option>
              <option value="masked-only" disabled={allMasks.length === 0 && !slot.maskImageDataUrl}>
                Custom Mask Only
              </option>
            </select>
          </label>

          <label className="doc-field">
            <span>Mask from Mask Session</span>
            <select
              aria-label={`Select saved mask for ${slot.label}`}
              value={slot.maskId ?? ''}
              disabled={allMasks.length === 0}
              onChange={(e) => {
                const chosen = allMasks.find((m) => m.id === e.target.value)
                if (!chosen) {
                  updateSlot({ ...slot, maskDisplayMode: 'original', maskId: undefined, maskImageDataUrl: undefined })
                  return
                }
                updateSlot({
                  ...slot,
                  maskId: chosen.id,
                  maskImageDataUrl: chosen.maskedDataUrl,
                  maskDisplayMode: displayMode === 'original' ? 'side-by-side' : displayMode,
                })
              }}
            >
              {allMasks.length === 0 ? (
                <option value="">Create a mask in the Mask tab</option>
              ) : (
                <>
                  <option value="">Select saved mask...</option>
                  {screenMasks.length > 0 && (
                    <optgroup label="Masks for this screen">
                      {screenMasks.map((mask) => (
                        <option key={mask.id} value={mask.id}>
                          {mask.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {otherMasks.length > 0 && (
                    <optgroup label="Other project masks">
                      {otherMasks.map((mask) => (
                        <option key={mask.id} value={mask.id}>
                          {mask.name} ({mask.screenLabel})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </>
              )}
            </select>
          </label>
        </div>
      </div>
    )
  }

  function renderScreenSpecForm(screenPage: ScreenSpecDrawingPage) {
    const isWiringSheet =
      screenPage.sheetRole === 'wiring' ||
      (Boolean(screenPage.showEngineeringPanel) &&
        screenPage.sheetTitleOverride.includes('WIRING DIAGRAM') &&
        screenPage.slots.every((s) => s.sourceType === 'advanced-wiring'))

    function handleAssignWiringDiagram(replaceExisting: boolean) {
      const chosen = assets.advancedScreens.find((i) => i.id === effectiveWiringPickId)
      if (!chosen) return
      const created = createSlotFromPixelMap(chosen, 'advanced-wiring', project.screens[0]?.pitchMm)
      const nextSlots = replaceExisting ? [created] : [...screenPage.slots, created]
      const nextRows =
        replaceExisting || screenPage.slots.length === 0
          ? buildScreenSpecRowsFromSlots(nextSlots, project.screens[0]?.pitchMm)
          : screenPage.specRows
      onChangePage({
        ...screenPage,
        slots: nextSlots,
        specRows: nextRows,
        showEngineeringPanel: true,
        engineeringPanel: buildWiringEngineeringSnapshotFromProject(project, chosen),
      })
    }

    return (
      <>
        <section className={`doc-card${focusSection === 'visuals' ? ' is-highlighted' : ''}`} aria-label="Layout alignment and screen assignment">
          <div className="doc-card-head">
            <h3>{isWiringSheet ? 'Assign & Align Wiring' : 'Assign & Align Screens'}</h3>
          </div>

          <div className="doc-preset-pills" role="group" aria-label="Sheet layout alignment preset">
            {LAYOUT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="doc-preset-pill"
                aria-pressed={screenPage.layoutPreset === preset.id}
                onClick={() => onChangePage({ ...screenPage, layoutPreset: preset.id })}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="doc-field-grid">
            <label className="doc-field">
              <span>Horizontal Align</span>
              <select
                value={screenPage.alignment.hAlign}
                onChange={(e) =>
                  onChangePage({
                    ...screenPage,
                    alignment: { ...screenPage.alignment, hAlign: e.target.value as 'left' | 'center' | 'right' },
                  })
                }
              >
                <option value="left">Left</option>
                <option value="center">Center</option>
                <option value="right">Right</option>
              </select>
            </label>
            <label className="doc-field">
              <span>Vertical Align</span>
              <select
                value={screenPage.alignment.vAlign}
                onChange={(e) =>
                  onChangePage({
                    ...screenPage,
                    alignment: { ...screenPage.alignment, vAlign: e.target.value as 'top' | 'center' | 'bottom' },
                  })
                }
              >
                <option value="top">Top</option>
                <option value="center">Middle</option>
                <option value="bottom">Bottom</option>
              </select>
            </label>
          </div>

          {!isWiringSheet && (
            <div className="doc-field-grid" style={{ alignItems: 'end' }}>
              <label className="doc-field">
                <span>Add from Project</span>
                <select
                  aria-label="Select screen or canvas to add"
                  value={effectivePickKey}
                  onChange={(e) => setAssignPickKey(e.target.value)}
                >
                  {assignableOptions.length === 0 ? (
                    <option value="">No project screens yet</option>
                  ) : (
                    assignableOptions.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))
                  )}
                </select>
              </label>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="doc-btn-primary"
                  disabled={!effectivePickKey}
                  onClick={() => {
                    const created = createSlotFromOptionKey(effectivePickKey, project, assets)
                    if (!created) return
                    const nextSlots = [...screenPage.slots, created]
                    const nextRows =
                      screenPage.slots.length === 0
                        ? buildScreenSpecRowsFromSlots(nextSlots, project.screens[0]?.pitchMm)
                        : screenPage.specRows
                    const isWiring = created.sourceType === 'advanced-wiring'
                    onChangePage({
                      ...screenPage,
                      slots: nextSlots,
                      specRows: nextRows,
                      ...(isWiring
                        ? {
                            showEngineeringPanel: true,
                            engineeringPanel: resolveEngineeringPanelForSlots(nextSlots, project, assets),
                          }
                        : {}),
                    })
                  }}
                >
                  + Assign
                </button>
                <button
                  type="button"
                  className="doc-btn-small"
                  onClick={() => uploadSlotInputRef.current?.click()}
                >
                  Upload
                </button>
              </div>
            </div>
          )}

          <div className="doc-field-grid" style={{ alignItems: 'end' }}>
            <label className="doc-field">
              <span>Saved Advanced Wiring Diagrams</span>
              <select
                aria-label="Saved Advanced Wiring Diagrams"
                value={effectiveWiringPickId}
                disabled={assets.advancedScreens.length === 0}
                onChange={(e) => setWiringPickId(e.target.value)}
              >
                {assets.advancedScreens.length === 0 ? (
                  <option value="">No saved wiring diagrams yet</option>
                ) : (
                  assets.advancedScreens.map((item) => {
                    const proc = item.snapshot?.engineeringSummary?.processorModel
                    return (
                      <option key={item.id} value={item.id}>
                        {item.label} ({item.widthPx}×{item.heightPx}{proc ? ` · ${proc}` : ''})
                      </option>
                    )
                  })
                )}
              </select>
            </label>
            <div style={{ display: 'flex', gap: 6 }}>
              {isWiringSheet && screenPage.slots.length === 1 && screenPage.layoutPreset === 'single' ? (
                <>
                  <button
                    type="button"
                    className="doc-btn-primary"
                    disabled={!effectiveWiringPickId}
                    onClick={() => handleAssignWiringDiagram(true)}
                  >
                    Use Selected
                  </button>
                  <button
                    type="button"
                    className="doc-btn-small"
                    disabled={!effectiveWiringPickId}
                    onClick={() => handleAssignWiringDiagram(false)}
                  >
                    + Add
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="doc-btn-primary"
                  disabled={!effectiveWiringPickId}
                  onClick={() => handleAssignWiringDiagram(false)}
                >
                  + Add Wiring
                </button>
              )}
            </div>
          </div>

          {!isWiringSheet && (
            <input
              ref={uploadSlotInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="visually-hidden"
              aria-label="Upload diagram image"
              onChange={handleAddUploadedSlot}
            />
          )}

          {isWiringSheet ? (
            screenPage.slots.length > 0 && (
              <div className="doc-card-stack">
                {screenPage.slots.map((slot) => (
                  <div key={slot.id} className="doc-slot-card">
                    <div className="doc-slot-header">
                      <strong>
                        {slot.label}
                        {slot.widthPx && slot.heightPx ? ` (${slot.widthPx}×${slot.heightPx})` : ''}
                      </strong>
                      <button
                        type="button"
                        className="doc-btn-danger"
                        aria-label={`Remove ${slot.label}`}
                        onClick={() => {
                          const nextSlots = screenPage.slots.filter((item) => item.id !== slot.id)
                          onChangePage({
                            ...screenPage,
                            slots: nextSlots,
                            specRows: buildScreenSpecRowsFromSlots(nextSlots, project.screens[0]?.pitchMm),
                            engineeringPanel: resolveEngineeringPanelForSlots(nextSlots, project, assets),
                          })
                        }}
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : (
            screenPage.slots.map((slot, index) => renderSlotEditor(screenPage, slot, index))
          )}
        </section>

        <section className={`doc-card${focusSection === 'specs' ? ' is-highlighted' : ''}`} aria-label="Screen specification table">
          <div className="doc-card-head">
            <h3>Screen Spec Box</h3>
            <div style={{ display: 'flex', gap: 5 }}>
              <button
                type="button"
                className="doc-btn-small"
                disabled={screenPage.slots.length === 0}
                onClick={() =>
                  onChangePage({
                    ...screenPage,
                    specRows: buildScreenSpecRowsFromSlots(screenPage.slots, project.screens[0]?.pitchMm),
                  })
                }
              >
                Auto-fill specs
              </button>
              <button
                type="button"
                className="doc-btn-small"
                onClick={() =>
                  onChangePage({
                    ...screenPage,
                    specRows: [...screenPage.specRows, { id: makeId('spec'), label: 'NOTE', value: '' }],
                  })
                }
              >
                + Row
              </button>
            </div>
          </div>

          <label className="doc-checkbox">
            <input
              type="checkbox"
              checked={screenPage.showSpecBox}
              onChange={(e) => onChangePage({ ...screenPage, showSpecBox: e.target.checked })}
            />
            <span>Show bottom-left specification box</span>
          </label>

          {screenPage.showSpecBox &&
            screenPage.specRows.map((row) => (
              <div key={row.id} className="doc-spec-row-edit">
                <input
                  type="text"
                  aria-label="Specification label"
                  value={row.label}
                  onChange={(e) =>
                    onChangePage({
                      ...screenPage,
                      specRows: updateSpecRows(screenPage.specRows, (r) => ({ ...r, label: e.target.value }), row.id),
                    })
                  }
                />
                <input
                  type="text"
                  aria-label={`Value for ${row.label || 'spec row'}`}
                  value={row.value}
                  onChange={(e) =>
                    onChangePage({
                      ...screenPage,
                      specRows: updateSpecRows(screenPage.specRows, (r) => ({ ...r, value: e.target.value }), row.id),
                    })
                  }
                />
                <button
                  type="button"
                  className="doc-btn-danger"
                  aria-label={`Delete ${row.label || 'row'}`}
                  onClick={() =>
                    onChangePage({
                      ...screenPage,
                      specRows: screenPage.specRows.filter((r) => r.id !== row.id),
                    })
                  }
                >
                  ×
                </button>
              </div>
            ))}
        </section>

        <section
          className={`doc-card${focusSection === 'engineering' ? ' is-highlighted' : ''}`}
          aria-label="Signal, processor and electrical details on sheet"
        >
          <div className="doc-card-head">
            <h3>Signal, Processor &amp; Electrical</h3>
            <button
              type="button"
              className="doc-btn-small"
              onClick={() =>
                onChangePage({
                  ...screenPage,
                  showEngineeringPanel: true,
                  engineeringPanel: resolveEngineeringPanelForSlots(screenPage.slots, project, assets),
                })
              }
            >
              Sync from Wiring
            </button>
          </div>

          <label className="doc-checkbox">
            <input
              type="checkbox"
              checked={Boolean(screenPage.showEngineeringPanel)}
              onChange={(e) => {
                const enabled = e.target.checked
                const panel = screenPage.engineeringPanel ?? resolveEngineeringPanelForSlots(screenPage.slots, project, assets)
                onChangePage({
                  ...screenPage,
                  showEngineeringPanel: enabled,
                  engineeringPanel: panel,
                })
              }}
            />
            <span>Include 2 · Signal &amp; processor plan &amp; 3 · Electrical estimate on sheet / PDF</span>
          </label>

          {screenPage.showEngineeringPanel && (() => {
            const eng: WiringEngineeringSnapshot =
              screenPage.engineeringPanel ?? resolveEngineeringPanelForSlots(screenPage.slots, project, assets)
            const updateEng = (patch: Partial<WiringEngineeringSnapshot>) =>
              onChangePage({ ...screenPage, engineeringPanel: { ...eng, ...patch } })

            return (
              <div className="doc-card-stack">
                <details open className="doc-slot-card">
                  <summary style={{ cursor: 'pointer', fontSize: 12, fontWeight: 700 }}>
                    2 · Signal &amp; processor plan
                  </summary>
                  <div className="doc-field-grid" style={{ marginTop: 6 }}>
                    <label className="doc-field">
                      <span>Processor Model</span>
                      <input
                        type="text"
                        value={eng.processorModel}
                        onChange={(e) => updateEng({ processorModel: e.target.value })}
                      />
                    </label>
                    <label className="doc-field">
                      <span>Confidence</span>
                      <input
                        type="text"
                        value={eng.confidence}
                        onChange={(e) => updateEng({ confidence: e.target.value })}
                      />
                    </label>
                    <label className="doc-field">
                      <span>Refresh Rate (Hz)</span>
                      <input
                        type="number"
                        value={eng.refreshRateHz}
                        onChange={(e) => updateEng({ refreshRateHz: Number(e.target.value) || 60 })}
                      />
                    </label>
                    <label className="doc-field">
                      <span>Bit Depth</span>
                      <input
                        type="number"
                        value={eng.bitDepth}
                        onChange={(e) => updateEng({ bitDepth: Number(e.target.value) || 8 })}
                      />
                    </label>
                    <label className="doc-field">
                      <span>Eff. px / port</span>
                      <input
                        type="number"
                        value={eng.effectivePixelsPerPort}
                        onChange={(e) => updateEng({ effectivePixelsPerPort: Number(e.target.value) || 0 })}
                      />
                    </label>
                    <label className="doc-field">
                      <span>Total pixel capacity</span>
                      <input
                        type="number"
                        value={eng.maximumPixels}
                        onChange={(e) => updateEng({ maximumPixels: Number(e.target.value) || 0 })}
                      />
                    </label>
                    <label className="doc-field">
                      <span>Pixels / port (base)</span>
                      <input
                        type="number"
                        value={eng.maximumPixelsPerPort}
                        onChange={(e) => updateEng({ maximumPixelsPerPort: Number(e.target.value) || 0 })}
                      />
                    </label>
                    <label className="doc-field">
                      <span>Pixel load</span>
                      <input
                        type="number"
                        value={eng.pixelLoad}
                        onChange={(e) => updateEng({ pixelLoad: Number(e.target.value) || 0 })}
                      />
                    </label>
                    <label className="doc-field">
                      <span>Utilization %</span>
                      <input
                        type="number"
                        step="0.1"
                        value={eng.utilizationPct}
                        onChange={(e) => updateEng({ utilizationPct: Number(e.target.value) || 0 })}
                      />
                    </label>
                    <label className="doc-field">
                      <span>Output / Spare ports</span>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <input
                          type="number"
                          aria-label="Output ports"
                          value={eng.outputPorts}
                          onChange={(e) => updateEng({ outputPorts: Number(e.target.value) || 0 })}
                        />
                        <input
                          type="number"
                          aria-label="Spare ports"
                          value={eng.sparePorts}
                          onChange={(e) => updateEng({ sparePorts: Number(e.target.value) || 0 })}
                        />
                      </div>
                    </label>
                    <label className="doc-field">
                      <span>Ports req. / Active</span>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <input
                          type="number"
                          aria-label="Ports required"
                          value={eng.portsRequired}
                          onChange={(e) => updateEng({ portsRequired: Number(e.target.value) || 0 })}
                        />
                        <input
                          type="number"
                          aria-label="Active ports"
                          value={eng.activePorts}
                          onChange={(e) => updateEng({ activePorts: Number(e.target.value) || 0 })}
                        />
                      </div>
                    </label>
                    <label className="doc-field">
                      <span>Required chains</span>
                      <input
                        type="number"
                        value={eng.requiredChains}
                        onChange={(e) => updateEng({ requiredChains: Number(e.target.value) || 0 })}
                      />
                    </label>
                    <label className="doc-field">
                      <span>Data / Power cables</span>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <input
                          type="number"
                          aria-label="Data cables"
                          value={eng.dataCables}
                          onChange={(e) => updateEng({ dataCables: Number(e.target.value) || 0 })}
                        />
                        <input
                          type="number"
                          aria-label="Power cables"
                          value={eng.powerCables}
                          onChange={(e) => updateEng({ powerCables: Number(e.target.value) || 0 })}
                        />
                      </div>
                    </label>
                    <label className="doc-field">
                      <span>Data / Power length (m)</span>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <input
                          type="number"
                          step="0.1"
                          aria-label="Data length m"
                          value={eng.dataLengthM}
                          onChange={(e) => updateEng({ dataLengthM: Number(e.target.value) || 0 })}
                        />
                        <input
                          type="number"
                          step="0.1"
                          aria-label="Power length m"
                          value={eng.powerLengthM}
                          onChange={(e) => updateEng({ powerLengthM: Number(e.target.value) || 0 })}
                        />
                      </div>
                    </label>
                  </div>
                </details>

                <details open className="doc-slot-card">
                  <summary style={{ cursor: 'pointer', fontSize: 12, fontWeight: 700 }}>
                    3 · Electrical &amp; rigging estimate
                  </summary>
                  <div className="doc-field-grid" style={{ marginTop: 6 }}>
                    <label className="doc-field">
                      <span>Power basis</span>
                      <select
                        value={eng.powerBasisLabel}
                        onChange={(e) => updateEng({ powerBasisLabel: e.target.value })}
                      >
                        <option value="Unknown">Unknown</option>
                        <option value="W/m²">W/m²</option>
                        <option value="W/panel">W/panel</option>
                        <option value="W/set">W/set</option>
                      </select>
                    </label>
                    <label className="doc-field">
                      <span>Max W</span>
                      <input
                        type="number"
                        value={eng.powerMaxW}
                        onChange={(e) => updateEng({ powerMaxW: Number(e.target.value) || 0 })}
                      />
                    </label>
                    <label className="doc-field">
                      <span>Circuit A</span>
                      <input
                        type="number"
                        value={eng.circuitAmps}
                        onChange={(e) => updateEng({ circuitAmps: Number(e.target.value) || 0 })}
                      />
                    </label>
                    <label className="doc-field">
                      <span>Power Utilization %</span>
                      <input
                        type="number"
                        value={eng.circuitUtilizationPct}
                        onChange={(e) => updateEng({ circuitUtilizationPct: Number(e.target.value) || 0 })}
                      />
                    </label>
                  </div>
                  <label className="doc-field">
                    <span>Power &amp; load plan status note</span>
                    <textarea
                      rows={2}
                      value={eng.powerWarnings.join(' ')}
                      onChange={(e) =>
                        updateEng({
                          powerWarnings: e.target.value.trim() ? [e.target.value.trim()] : [],
                        })
                      }
                    />
                  </label>
                  <label className="doc-field">
                    <span>Support &amp; load plan status note</span>
                    <textarea
                      rows={2}
                      value={eng.supportWarnings.join(' ')}
                      onChange={(e) =>
                        updateEng({
                          supportWarnings: e.target.value.trim() ? [e.target.value.trim()] : [],
                        })
                      }
                    />
                  </label>
                </details>
              </div>
            )
          })()}
        </section>
      </>
    )
  }

  function renderMediaDeliveryForm(delivery: MediaDeliveryDrawingPage) {
    return (
      <>
        <section className={`doc-card${focusSection === 'delivery' || focusSection === 'header' ? ' is-highlighted' : ''}`} aria-label="Media server preset and header">
          <div className="doc-card-head">
            <h3>Media Server Preset</h3>
          </div>
          <div className="doc-preset-pills" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            {MEDIA_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="doc-preset-pill"
                aria-pressed={delivery.preset === preset.id}
                onClick={() => onChangePage(applyMediaServerPreset(delivery, preset.id))}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <label className="doc-field">
            <span>Banner Line 1</span>
            <input
              type="text"
              value={delivery.headerTitleLine1}
              onChange={(e) => onChangePage({ ...delivery, headerTitleLine1: e.target.value })}
            />
          </label>
          <label className="doc-field">
            <span>Banner Line 2</span>
            <input
              type="text"
              value={delivery.headerTitleLine2}
              onChange={(e) => onChangePage({ ...delivery, headerTitleLine2: e.target.value })}
            />
          </label>
        </section>

        <section className={`doc-card${focusSection === 'delivery' ? ' is-highlighted' : ''}`} aria-label="Delivery specification fields">
          <div className="doc-card-head">
            <h3>Delivery Spec Rows</h3>
            <button
              type="button"
              className="doc-btn-small"
              onClick={() =>
                onChangePage({
                  ...delivery,
                  rows: [...delivery.rows, { id: makeId('ms'), label: 'Custom Field', value: '' }],
                })
              }
            >
              + Row
            </button>
          </div>
          {delivery.rows.map((row) => {
            const multiline = row.value.includes('\n') || row.value.length > 55
            return (
              <div key={row.id} className="doc-spec-row-edit">
                <input
                  type="text"
                  aria-label="Delivery field label"
                  value={row.label}
                  onChange={(e) =>
                    onChangePage({
                      ...delivery,
                      preset: 'custom',
                      rows: updateSpecRows(delivery.rows, (r) => ({ ...r, label: e.target.value }), row.id),
                    })
                  }
                />
                {multiline ? (
                  <textarea
                    rows={3}
                    aria-label={`Value for ${row.label || 'field'}`}
                    value={row.value}
                    onChange={(e) =>
                      onChangePage({
                        ...delivery,
                        preset: 'custom',
                        rows: updateSpecRows(delivery.rows, (r) => ({ ...r, value: e.target.value }), row.id),
                      })
                    }
                  />
                ) : (
                  <input
                    type="text"
                    aria-label={`Value for ${row.label || 'field'}`}
                    value={row.value}
                    onChange={(e) =>
                      onChangePage({
                        ...delivery,
                        preset: 'custom',
                        rows: updateSpecRows(delivery.rows, (r) => ({ ...r, value: e.target.value }), row.id),
                      })
                    }
                  />
                )}
                <button
                  type="button"
                  className="doc-btn-danger"
                  aria-label={`Delete ${row.label || 'field'}`}
                  onClick={() =>
                    onChangePage({
                      ...delivery,
                      rows: delivery.rows.filter((r) => r.id !== row.id),
                    })
                  }
                >
                  ×
                </button>
              </div>
            )
          })}

          <label className="doc-field">
            <span>Validation Notice Prefix</span>
            <input
              type="text"
              value={delivery.validationPrefix}
              onChange={(e) => onChangePage({ ...delivery, validationPrefix: e.target.value })}
            />
          </label>
          <label className="doc-field">
            <span>Validation Email</span>
            <input
              type="email"
              placeholder="name@company.com"
              value={delivery.validationEmail}
              onChange={(e) => onChangePage({ ...delivery, validationEmail: e.target.value })}
            />
          </label>
          <label className="doc-field">
            <span>Delivery Warnings (one per line)</span>
            <textarea
              rows={4}
              value={delivery.warningLines.join('\n')}
              onChange={(e) =>
                onChangePage({
                  ...delivery,
                  warningLines: e.target.value.split('\n').filter((line) => line.length > 0),
                })
              }
            />
          </label>
        </section>
      </>
    )
  }

  function renderEngineeringNotesForm(notesPage: Extract<DrawingPage, { kind: 'engineering-notes' }>) {
    return (
      <section className={`doc-card${focusSection === 'notes' ? ' is-highlighted' : ''}`} aria-label="Engineering summary and notes">
        <div className="doc-card-head">
          <h3>Engineering Summary</h3>
          <button
            type="button"
            className="doc-btn-small"
            onClick={() => {
              const synced = buildEngineeringSummaryText(project)
              onChangePage({ ...notesPage, ...synced })
            }}
          >
            Sync from project
          </button>
        </div>
        <label className="doc-field">
          <span>Section Heading</span>
          <input
            type="text"
            value={notesPage.heading}
            onChange={(e) => onChangePage({ ...notesPage, heading: e.target.value })}
          />
        </label>
        <label className="doc-field">
          <span>System Summary</span>
          <textarea
            rows={4}
            value={notesPage.summary}
            onChange={(e) => onChangePage({ ...notesPage, summary: e.target.value })}
          />
        </label>
        <label className="doc-field">
          <span>Power, Rigging &amp; Signal Notes</span>
          <textarea
            rows={8}
            value={notesPage.notes}
            onChange={(e) => onChangePage({ ...notesPage, notes: e.target.value })}
          />
        </label>
      </section>
    )
  }

  return (
    <div className="doc-card-stack">
      {renderCommonHeaderCard()}
      {page.kind === 'overview' && renderOverviewForm(page)}
      {page.kind === 'screen-spec' && renderScreenSpecForm(page)}
      {page.kind === 'media-delivery' && renderMediaDeliveryForm(page)}
      {page.kind === 'engineering-notes' && renderEngineeringNotesForm(page)}
    </div>
  )
}

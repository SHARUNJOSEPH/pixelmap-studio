import { useId, useRef, useState } from 'react'
import {
  filterAndSortScreenMasks,
  type MaskSortBy,
  type ScreenMaskEntry,
} from '../../domain/mask/mask-model'
import { parseSavedMasksJson } from './mask-store'

type Props = {
  items: ScreenMaskEntry[]
  activeId?: string | null
  statusMessage?: string
  onSaveCurrent: () => void
  onLoad: (entry: ScreenMaskEntry) => void
  onSaveToItem: (id: string) => void
  onRenameItem: (id: string, nextName: string) => void
  onDeleteItem: (id: string) => void
  onClearAll: () => void
  onImportList: (items: ScreenMaskEntry[]) => void
}

export function SavedMasksGallery({
  items,
  activeId,
  statusMessage: externalStatus,
  onSaveCurrent,
  onLoad,
  onSaveToItem,
  onRenameItem,
  onDeleteItem,
  onClearAll,
  onImportList,
}: Props) {
  const titleId = useId()
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<MaskSortBy>('recent')
  const [confirmClear, setConfirmClear] = useState(false)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [localStatus, setLocalStatus] = useState<string | undefined>()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const shown = filterAndSortScreenMasks(items, searchQuery, sortBy)
  const countLabel = searchQuery.trim()
    ? `${shown.length} shown | ${items.length} total`
    : `${items.length} ${items.length === 1 ? 'item' : 'items'}`
  const shownStatus = localStatus ?? externalStatus

  function exportList() {
    const blob = new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'saved_masks.json'
    link.click()
    URL.revokeObjectURL(url)
  }

  function handleImportChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    file
      .text()
      .then((raw) => {
        const parsed = parseSavedMasksJson(raw)
        onImportList(parsed)
        setLocalStatus(`Loaded ${parsed.length} saved masks`)
      })
      .catch(() => {
        setLocalStatus('Invalid saved masks JSON file.')
      })
  }

  return (
    <section className="sent-screens-section saved-masks-section" aria-labelledby={titleId}>
      <div className="sent-screens-header">
        <div className="sent-screens-title-row">
          <h3 id={titleId}>Saved Screen Masks</h3>
          <span className="sent-count-badge">{countLabel}</span>
          {shownStatus && <span className="calculation-note">{shownStatus}</span>}
        </div>
        <div className="sent-screens-controls">
          <button
            type="button"
            className="sent-btn-primary"
            onClick={() => {
              setLocalStatus(undefined)
              onSaveCurrent()
            }}
          >
            Save current mask
          </button>
          <label className="sent-control-field">
            <span>Search</span>
            <input
              type="text"
              aria-label="Search saved masks"
              placeholder="mask or screen..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </label>
          <label className="sent-control-field">
            <span>Sort</span>
            <select
              aria-label="Sort saved masks"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as MaskSortBy)}
            >
              <option value="recent">Most recent</option>
              <option value="name">Name</option>
              <option value="screen">Screen</option>
            </select>
          </label>
          {confirmClear ? (
            <div className="sent-inline-confirm">
              <button
                type="button"
                className="sent-btn-danger"
                onClick={() => {
                  setConfirmClear(false)
                  setLocalStatus(undefined)
                  onClearAll()
                }}
              >
                Confirm clear
              </button>
              <button type="button" className="sent-btn-secondary" onClick={() => setConfirmClear(false)}>
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="sent-btn-danger-outline"
              disabled={items.length === 0}
              onClick={() => setConfirmClear(true)}
            >
              Clear all
            </button>
          )}
          <button type="button" className="sent-btn-secondary" disabled={items.length === 0} onClick={exportList}>
            Save list
          </button>
          <button type="button" className="sent-btn-secondary" onClick={() => fileInputRef.current?.click()}>
            Load list
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="visually-hidden"
            aria-label="Load saved masks JSON"
            onChange={handleImportChange}
          />
        </div>
      </div>

      <div className="sent-gallery" role="list" aria-label="Saved Screen Masks">
        {items.length === 0 ? (
          <p className="sent-gallery-empty">
            No custom masks saved yet. Draw points around the visible screen area, fill, and click &quot;Save Mask&quot; to make it selectable in Documents.
          </p>
        ) : shown.length === 0 ? (
          <p className="sent-gallery-empty">No matching masks found for &quot;{searchQuery}&quot;.</p>
        ) : (
          shown.map((entry) => {
            const thumb = entry.thumbnailUrl || entry.maskedDataUrl
            return (
              <article
                key={entry.id}
                role="listitem"
                className={activeId === entry.id ? 'sent-item is-active' : 'sent-item'}
                title="Double-click to load this mask"
                onDoubleClick={() => {
                  setLocalStatus(undefined)
                  onLoad(entry)
                }}
              >
                <div className="sent-thumb" style={{ backgroundColor: entry.maskColor || '#000000' }}>
                  {thumb ? (
                    <img src={thumb} alt={entry.name} />
                  ) : (
                    <div className="saved-canvas-thumb-fallback" aria-hidden="true">
                      {entry.shapes.length} {entry.shapes.length === 1 ? 'shape' : 'shapes'}
                    </div>
                  )}
                  <div className="sent-badges">
                    <span className="badge-chip">{entry.screenLabel}</span>
                    <span className="badge-chip">{entry.invertMask ? 'Inverted' : 'Cutout'}</span>
                  </div>
                </div>
                {renamingId === entry.id ? (
                  <div className="sent-rename-row">
                    <input
                      type="text"
                      aria-label={`Rename ${entry.name}`}
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          const trimmed = renameDraft.trim()
                          if (trimmed) onRenameItem(entry.id, trimmed)
                          setRenamingId(null)
                        }
                        if (e.key === 'Escape') setRenamingId(null)
                      }}
                      autoFocus
                    />
                    <button
                      type="button"
                      className="sent-btn-primary"
                      onClick={() => {
                        const trimmed = renameDraft.trim()
                        if (trimmed) onRenameItem(entry.id, trimmed)
                        setRenamingId(null)
                      }}
                    >
                      OK
                    </button>
                  </div>
                ) : (
                  <div className="sent-title">{entry.name}</div>
                )}
                <div className="sent-meta">
                  {entry.shapes.length} {entry.shapes.length === 1 ? 'shape' : 'shapes'} ·{' '}
                  {entry.widthPx && entry.heightPx ? `${entry.widthPx}×${entry.heightPx} px` : 'Custom image'}
                </div>
                <div className="sent-actions">
                  <button
                    type="button"
                    className="sent-btn-primary"
                    onClick={() => {
                      setLocalStatus(undefined)
                      onLoad(entry)
                    }}
                  >
                    Load
                  </button>
                  <button
                    type="button"
                    className="sent-btn-save"
                    onClick={() => {
                      setLocalStatus(undefined)
                      onSaveToItem(entry.id)
                    }}
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    className="sent-btn-secondary"
                    onClick={() => {
                      setRenamingId(entry.id)
                      setRenameDraft(entry.name)
                    }}
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    className="sent-btn-danger"
                    aria-label={`Delete ${entry.name}`}
                    onClick={() => {
                      setLocalStatus(undefined)
                      onDeleteItem(entry.id)
                    }}
                  >
                    Delete
                  </button>
                </div>
              </article>
            )
          })
        )}
      </div>
    </section>
  )
}

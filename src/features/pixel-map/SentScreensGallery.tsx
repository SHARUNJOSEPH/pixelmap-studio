import { useId, useRef, useState } from 'react'
import {
  filterAndSortSentScreens,
  parseSentScreensJson,
  type SentPixelMapPayload,
  type SentScreensSortBy,
} from './sent-screens-store'

type SentScreensGalleryProps = {
  items: SentPixelMapPayload[]
  activeId?: string
  title?: string
  emptyText?: string
  exportFilename?: string
  sectionClassName?: string
  onLoad: (item: SentPixelMapPayload) => void
  onSaveItem: (id: string) => void
  onRenameItem: (id: string, nextLabel: string) => void
  onDeleteItem: (id: string) => void
  onClearAll: () => void
  onImportList: (items: SentPixelMapPayload[]) => void
}

/** Gallery of LED screens created in PixelMap or Advanced Wiring Diagrams. */
export function SentScreensGallery({
  items,
  activeId,
  title = 'Screens sent to CanvasMap list',
  emptyText = 'No screens sent yet. Click "Send to Canvas" to add.',
  exportFilename = 'screens_list.json',
  sectionClassName = 'sent-screens-section',
  onLoad,
  onSaveItem,
  onRenameItem,
  onDeleteItem,
  onClearAll,
  onImportList,
}: SentScreensGalleryProps) {
  const titleId = useId()
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<SentScreensSortBy>('recent')
  const [confirmClear, setConfirmClear] = useState(false)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [statusMessage, setStatusMessage] = useState<string | undefined>()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const shown = filterAndSortSentScreens(items, searchQuery, sortBy)
  const countLabel = searchQuery.trim()
    ? `${shown.length} shown | ${items.length} total`
    : `${items.length} ${items.length === 1 ? 'item' : 'items'}`

  function startRename(item: SentPixelMapPayload) {
    setRenamingId(item.id)
    setRenameDraft(item.label)
  }

  function commitRename(id: string) {
    const trimmed = renameDraft.trim()
    if (trimmed) onRenameItem(id, trimmed)
    setRenamingId(null)
  }

  function exportList() {
    const blob = new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = exportFilename
    link.click()
    URL.revokeObjectURL(url)
  }

  function handleImportChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    file.text().then((raw) => {
      const parsed = parseSentScreensJson(raw)
      onImportList(parsed)
      setStatusMessage(`Loaded ${parsed.length} screens`)
    }).catch(() => {
      setStatusMessage('Invalid screens list JSON file.')
    })
  }

  return (
    <section className={sectionClassName} aria-labelledby={titleId}>
      <div className="sent-screens-header">
        <div className="sent-screens-title-row">
          <h3 id={titleId}>{title}</h3>
          <span className="sent-count-badge">{countLabel}</span>
          {statusMessage && <span className="calculation-note">{statusMessage}</span>}
        </div>
        <div className="sent-screens-controls">
          <label className="sent-control-field">
            <span>Search</span>
            <input
              type="text"
              aria-label="Search sent screens"
              placeholder="name or size..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
          </label>
          <label className="sent-control-field">
            <span>Sort</span>
            <select
              aria-label="Sort sent screens"
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value as SentScreensSortBy)}
            >
              <option value="recent">Most recent</option>
              <option value="name">Name</option>
              <option value="res">Resolution</option>
            </select>
          </label>
          {confirmClear ? (
            <div className="sent-inline-confirm">
              <button
                type="button"
                className="sent-btn-danger"
                onClick={() => { setConfirmClear(false); onClearAll() }}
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
            aria-label="Load screens list JSON"
            onChange={handleImportChange}
          />
        </div>
      </div>

      <div className="sent-gallery" role="list" aria-label={title}>
        {items.length === 0 ? (
          <p className="sent-gallery-empty">{emptyText}</p>
        ) : shown.length === 0 ? (
          <p className="sent-gallery-empty">No matching screens found for &quot;{searchQuery}&quot;.</p>
        ) : (
          shown.map((item) => {
            const thumb = item.thumbnailUrl || item.dataUrl
            return (
              <article
                key={item.id}
                role="listitem"
                className={activeId === item.id ? 'sent-item is-active' : 'sent-item'}
                title="Double-click to load into PixelMap"
                onDoubleClick={() => onLoad(item)}
              >
                <div className="sent-thumb">
                  {thumb ? (
                    <img src={thumb} alt={item.label} />
                  ) : (
                    <div className="sent-thumb-placeholder" aria-hidden="true">
                      {item.columns}×{item.rows}
                    </div>
                  )}
                  <div className="sent-badges">
                    <span className="badge-chip">{item.widthPx}×{item.heightPx}</span>
                    <span className="badge-chip">{item.columns}×{item.rows}</span>
                  </div>
                </div>
                {renamingId === item.id ? (
                  <div className="sent-rename-row">
                    <input
                      type="text"
                      aria-label={`Rename ${item.label}`}
                      value={renameDraft}
                      onChange={(event) => setRenameDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') commitRename(item.id)
                        if (event.key === 'Escape') setRenamingId(null)
                      }}
                      autoFocus
                    />
                    <button type="button" className="sent-btn-primary" onClick={() => commitRename(item.id)}>OK</button>
                  </div>
                ) : (
                  <div className="sent-title">{item.label}</div>
                )}
                <div className="sent-meta">{item.widthPx}×{item.heightPx}px | {item.columns}×{item.rows} panels</div>
                <div className="sent-actions">
                  <button
                    type="button"
                    className="sent-btn-primary"
                    title="Load this screen into PixelMap for editing"
                    onClick={() => onLoad(item)}
                  >
                    Load
                  </button>
                  <button
                    type="button"
                    className="sent-btn-save"
                    title="Save current PixelMap changes to this item"
                    onClick={() => onSaveItem(item.id)}
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    className="sent-btn-secondary"
                    onClick={() => startRename(item)}
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    className="sent-btn-danger"
                    aria-label={`Delete ${item.label}`}
                    onClick={() => onDeleteItem(item.id)}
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

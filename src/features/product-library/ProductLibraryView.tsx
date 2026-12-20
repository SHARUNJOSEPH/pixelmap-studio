import { useMemo, useState } from 'react'
import { reviewedProductProfiles } from '../../domain/led/reviewed-product-profiles'
import { DEFAULT_PROCESSOR_ID, ledProcessorProfiles, type LedProcessorProfile } from '../../domain/led/processor-profiles'
import type { HardwareProfile } from '../../domain/led/profile-types'

type LibrarySectionFilter = 'all' | 'panels' | 'processors'

export function ProductLibraryView({
  profiles = reviewedProductProfiles,
  processors = ledProcessorProfiles,
  activePanelProfileId,
  activeProcessorId,
  activeProcessorModel,
  hasActiveProject = false,
  onSelect,
  onSelectProcessor,
}: {
  profiles?: HardwareProfile[]
  processors?: LedProcessorProfile[]
  activePanelProfileId?: string
  activeProcessorId?: string
  activeProcessorModel?: string
  hasActiveProject?: boolean
  onSelect?: (profile: HardwareProfile) => void
  onSelectProcessor?: (processor: LedProcessorProfile) => void
}) {
  const [query, setQuery] = useState('')
  const [sectionFilter, setSectionFilter] = useState<LibrarySectionFilter>('all')
  const [appliedMessage, setAppliedMessage] = useState<string | undefined>()
  const [localActivePanelId, setLocalActivePanelId] = useState<string | undefined>()
  const [localActiveProcessorId, setLocalActiveProcessorId] = useState<string | undefined>()

  const effectiveActivePanelId = activePanelProfileId ?? localActivePanelId
  const matchedProcessorByModel = activeProcessorModel
    ? processors.find((proc) => proc.model.toLowerCase() === activeProcessorModel.toLowerCase())?.id
    : undefined
  const effectiveActiveProcessorId = activeProcessorId
    ?? matchedProcessorByModel
    ?? localActiveProcessorId
    ?? (hasActiveProject ? DEFAULT_PROCESSOR_ID : undefined)

  const activePanelProfile = effectiveActivePanelId ? profiles.find((p) => p.id === effectiveActivePanelId) : undefined
  const activeProcessorProfile = effectiveActiveProcessorId ? processors.find((p) => p.id === effectiveActiveProcessorId) : undefined

  const normalized = query.trim().toLowerCase()
  const matchesPanels = useMemo(() => {
    if (!normalized) return profiles
    return profiles.filter((profile) =>
      [profile.manufacturer, profile.model, profile.geometry].some((value) => value.toLowerCase().includes(normalized)),
    )
  }, [profiles, normalized])

  const matchesProcessors = useMemo(() => {
    if (!normalized) return processors
    return processors.filter((proc) =>
      [proc.manufacturer, proc.model, proc.category, proc.portSummary, proc.inputsSummary, proc.notes]
        .some((value) => value.toLowerCase().includes(normalized)),
    )
  }, [processors, normalized])

  const showPanels = sectionFilter === 'all' || sectionFilter === 'panels'
  const showProcessors = sectionFilter === 'all' || sectionFilter === 'processors'

  return (
    <section className="library-view" aria-labelledby="library-title">
      <div className="view-heading">
        <div>
          <p className="app-kicker">Product library · company evidence</p>
          <h2 id="library-title">LED hardware profiles</h2>
        </div>
        <span className="calculation-status">
          {matchesPanels.length} panels · {matchesProcessors.length} processors
        </span>
      </div>

      <div className="library-toolbar">
        <label className="library-search">
          Search manufacturer, model, or geometry
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="e.g. MCTRL4K, Brompton, Colorlight, Absen"
          />
        </label>
        <div className="library-section-tabs" role="tablist" aria-label="Product categories">
          <button type="button" role="tab" aria-selected={sectionFilter === 'all'} className={sectionFilter === 'all' ? 'toggle-pill is-on' : 'toggle-pill'} onClick={() => setSectionFilter('all')}>All</button>
          <button type="button" role="tab" aria-selected={sectionFilter === 'panels'} className={sectionFilter === 'panels' ? 'toggle-pill is-on' : 'toggle-pill'} onClick={() => setSectionFilter('panels')}>LED Panels ({matchesPanels.length})</button>
          <button type="button" role="tab" aria-selected={sectionFilter === 'processors'} className={sectionFilter === 'processors' ? 'toggle-pill is-on' : 'toggle-pill'} onClick={() => setSectionFilter('processors')}>LED Processors ({matchesProcessors.length})</button>
        </div>
      </div>

      {(activePanelProfile || activeProcessorProfile) && (
        <div className="library-active-bar" role="status" aria-label="Active PixelMap hardware">
          {activePanelProfile && (
            <span className="library-active-pill">
              Active Panel: <strong>{activePanelProfile.manufacturer} {activePanelProfile.model}</strong>
            </span>
          )}
          {activeProcessorProfile && (
            <span className="library-active-pill">
              Active Processor: <strong>{activeProcessorProfile.model}</strong>
            </span>
          )}
        </div>
      )}

      {appliedMessage && <p className="calculation-note" role="status">{appliedMessage}</p>}

      {showPanels && (
        <section className="library-section" aria-labelledby="library-panels-heading">
          <div className="library-section-head">
            <h3 id="library-panels-heading">LED Panels</h3>
            <span className="sent-count-badge">{matchesPanels.length} of {profiles.length}</span>
          </div>
          <div className="library-grid">
            {matchesPanels.map((profile) => {
              const isActive = effectiveActivePanelId === profile.id
              return (
                <article className={isActive ? 'library-card is-active' : 'library-card'} key={profile.id}>
                  <div className="library-card-heading">
                    <h3>{profile.manufacturer} {profile.model}</h3>
                    <div className="library-badges">
                      {isActive && <span className="confidence is-active-badge">Active in PixelMap</span>}
                      <span className={profile.power?.reviewState === 'unverified' ? 'confidence unverified' : 'confidence'}>
                        {profile.power?.reviewState ?? 'unverified'}
                      </span>
                    </div>
                  </div>
                  <p>{profile.geometry} · {profile.cabinetWidthM ? profile.cabinetWidthM * 1000 + ' × ' + (profile.cabinetHeightM ?? 0) * 1000 + ' mm' : 'custom geometry'}</p>
                  <dl>
                    <div><dt>Pixels / cabinet</dt><dd>{profile.cabinetPixelWidth && profile.cabinetPixelHeight ? profile.cabinetPixelWidth + ' × ' + profile.cabinetPixelHeight : 'Not supplied'}</dd></div>
                    <div><dt>Power</dt><dd>{profile.power?.maximumWatts !== undefined ? profile.power.maximumWatts + ' ' + profile.power.basis : 'Not supplied'}</dd></div>
                    <div><dt>Weight</dt><dd>{profile.support?.panelWeightKg !== undefined ? profile.support.panelWeightKg + ' kg' : 'Not supplied'}</dd></div>
                  </dl>
                  <p className="library-source">
                    Source: {profile.evidence.map((evidence) => evidence.label).join(', ') || 'None'}
                    {profile.evidence[0]?.path && <><br /><small>{profile.evidence[0].path}</small></>}
                  </p>
                  {onSelect && (
                    <button
                      type="button"
                      className={isActive ? 'is-active-selection' : undefined}
                      aria-pressed={isActive}
                      onClick={() => {
                        setLocalActivePanelId(profile.id)
                        onSelect(profile)
                        setAppliedMessage(`Applied LED panel "${profile.manufacturer} ${profile.model}" to active project.`)
                      }}
                    >
                      {isActive ? 'Active in PixelMap ✓' : 'Use in PixelMap'}
                    </button>
                  )}
                </article>
              )
            })}
          </div>
          {matchesPanels.length === 0 && <p className="welcome-panel">No LED panel profile matches this search.</p>}
        </section>
      )}

      {showProcessors && (
        <section className="library-section" aria-labelledby="library-processors-heading">
          <div className="library-section-head">
            <h3 id="library-processors-heading">LED Processors</h3>
            <span className="sent-count-badge">{matchesProcessors.length} of {processors.length}</span>
          </div>
          <div className="library-grid">
            {matchesProcessors.map((proc) => {
              const isActive = effectiveActiveProcessorId === proc.id
              return (
                <article className={isActive ? 'library-card is-active' : 'library-card'} key={proc.id}>
                  <div className="library-card-heading">
                    <h3>{proc.model}</h3>
                    <div className="library-badges">
                      {isActive && <span className="confidence is-active-badge">Active in PixelMap</span>}
                      {proc.id === DEFAULT_PROCESSOR_ID && <span className="confidence">Default</span>}
                      <span className={proc.reviewState === 'confirmed' ? 'confidence' : 'confidence unverified'}>
                        {proc.reviewState}
                      </span>
                    </div>
                  </div>
                  <p>{proc.manufacturer} · {proc.category}</p>
                  <dl>
                    <div><dt>Total pixel capacity</dt><dd>{proc.maximumPixels.toLocaleString()} px</dd></div>
                    <div><dt>Port capacity</dt><dd>{proc.maximumPixelsPerPort.toLocaleString()} px/port</dd></div>
                    <div><dt>Bit-depth limit</dt><dd>{proc.bitDepthNote}</dd></div>
                    <div><dt>Output ports</dt><dd>{proc.portSummary}</dd></div>
                    <div><dt>Canvas capacity</dt><dd>{proc.canvasCapacity}</dd></div>
                    <div><dt>Max width × height</dt><dd>{proc.maxWidthPx.toLocaleString()} × {proc.maxHeightPx.toLocaleString()} px</dd></div>
                    <div><dt>Min width × height</dt><dd>{proc.minWidthPx && proc.minHeightPx ? `${proc.minWidthPx} × ${proc.minHeightPx} px` : 'Cabinet / EDID defined'}</dd></div>
                    <div><dt>Video inputs</dt><dd>{proc.inputsSummary}</dd></div>
                    <div><dt>Redundancy</dt><dd>{proc.redundancySupport}</dd></div>
                  </dl>
                  <p className="library-source">
                    Source: {proc.evidenceLabel}
                    <br />
                    <small>{proc.notes}</small>
                  </p>
                  {onSelectProcessor && (
                    <button
                      type="button"
                      className={isActive ? 'is-active-selection' : undefined}
                      aria-pressed={isActive}
                      onClick={() => {
                        setLocalActiveProcessorId(proc.id)
                        onSelectProcessor(proc)
                        setAppliedMessage(`Applied LED processor "${proc.model}" (${proc.outputPorts} ports) to active project.`)
                      }}
                    >
                      {isActive ? 'Active Processor ✓' : 'Use Processor in PixelMap'}
                    </button>
                  )}
                </article>
              )
            })}
          </div>
          {matchesProcessors.length === 0 && <p className="welcome-panel">No LED processor profile matches this search.</p>}
        </section>
      )}
    </section>
  )
}

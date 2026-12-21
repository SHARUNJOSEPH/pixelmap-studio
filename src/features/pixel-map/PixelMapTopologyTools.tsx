import {
  TOPOLOGY_PORT_COLORS,
  TOPOLOGY_PRESETS,
  type SmartChainSummary,
  type TileSelectionCapacity,
  type TopologyPresetId,
} from './pixel-map-appearance'
import type { ProcessorZoneSplitMode } from './multi-processor-layout'

export type DrawingToolSettings = {
  drawMode: boolean
  color: string
  width: number
  arrowStart: boolean
  arrowEnd: boolean
  autoPortColor?: boolean
}

export type TopologyRoutingMode = 'auto-port' | 'row-per-port' | 'panels-per-chain' | 'custom-port'

export type TopologyRigUnitSummary = {
  index: number
  name: string
  activePorts: number
  effectiveMaximumPixels: number
  effectivePixelsPerPort: number
}

type PixelMapTopologyToolsProps = {
  drawing: DrawingToolSettings
  onDrawingChange: (next: DrawingToolSettings) => void
  canUndo: boolean
  onUndo: () => void
  onClearDrawing: () => void
  onApplyTopology: (id: TopologyPresetId) => void
  smartMode?: TopologyRoutingMode
  onSmartModeChange?: (mode: TopologyRoutingMode) => void
  zoneSplitMode?: ProcessorZoneSplitMode
  onZoneSplitModeChange?: (mode: ProcessorZoneSplitMode) => void
  smartSummary?: SmartChainSummary[]
  maxPixelsPerPort?: number
  availablePorts?: number
  targetPort?: number
  onTargetPortChange?: (port: number) => void
  rigUnits?: TopologyRigUnitSummary[]
  targetProcessorIndex?: number
  onTargetProcessorChange?: (procIndex: number) => void
  targetProcOtherPortsPixels?: number
  enforcePortLimit?: boolean
  onEnforcePortLimitChange?: (enforce: boolean) => void
  portSelectionCapacity?: TileSelectionCapacity | null
  previewCapacity?: TileSelectionCapacity | null
  portLimitWarning?: string
  onClearTargetPort?: (port: number, processorIndex?: number) => void
  onClearSelection?: () => void
  unroutedPanels?: number
}

/** Manual drawing and smart serpentine topology routing controls inside Advanced options. */
export function PixelMapTopologyTools({
  drawing,
  onDrawingChange,
  canUndo,
  onUndo,
  onClearDrawing,
  onApplyTopology,
  smartMode = 'auto-port',
  onSmartModeChange,
  zoneSplitMode = 'left-right',
  onZoneSplitModeChange,
  smartSummary = [],
  maxPixelsPerPort = 650_000,
  availablePorts = 16,
  targetPort = 1,
  onTargetPortChange,
  rigUnits = [],
  targetProcessorIndex = 1,
  onTargetProcessorChange,
  targetProcOtherPortsPixels = 0,
  enforcePortLimit = true,
  onEnforcePortLimitChange,
  portSelectionCapacity = null,
  previewCapacity = null,
  portLimitWarning,
  onClearTargetPort,
  onClearSelection,
  unroutedPanels = 0,
}: PixelMapTopologyToolsProps) {
  const activeProcUnit = rigUnits.find((unit) => unit.index === targetProcessorIndex) ?? rigUnits[0]
  const effectivePortOptions = activeProcUnit ? activeProcUnit.activePorts : availablePorts
  const effectivePortPxCap = activeProcUnit ? activeProcUnit.effectivePixelsPerPort : maxPixelsPerPort
  const portOptionsCount = Math.max(1, effectivePortOptions)
  const routedByKey = new Map(smartSummary.map((item) => [`${item.processorIndex ?? 1}:${item.portNumber}`, item]))
  const currentTargetRouted = routedByKey.get(`${targetProcessorIndex}:${targetPort}`)
  const hasPreview = Boolean(previewCapacity && previewCapacity.panelCount > 0)
  const hasActiveSelection = Boolean(portSelectionCapacity && portSelectionCapacity.panelCount > 0)
  const displayPanels = hasPreview
    ? previewCapacity!.panelCount
    : hasActiveSelection
      ? portSelectionCapacity!.panelCount
      : (currentTargetRouted?.panelCount ?? 0)
  const displayPixels = hasPreview
    ? previewCapacity!.totalPixels
    : hasActiveSelection
      ? portSelectionCapacity!.totalPixels
      : (currentTargetRouted?.pixels ?? 0)
  const displayPct = effectivePortPxCap > 0 ? Math.round((displayPixels / effectivePortPxCap) * 100) : 0
  const displayRemainingPx = effectivePortPxCap > 0 ? effectivePortPxCap - displayPixels : 0
  const colorSeed = (targetProcessorIndex - 1) * 8 + (Math.max(1, targetPort) - 1)
  const targetPortColor = TOPOLOGY_PORT_COLORS[colorSeed % TOPOLOGY_PORT_COLORS.length]
  const autoPortColor = drawing.autoPortColor !== false
  const meterClass = displayPct > 100 ? 'port-meter-fill is-over' : displayPct >= 85 ? 'port-meter-fill is-warn' : 'port-meter-fill'

  const procMaxPx = activeProcUnit?.effectiveMaximumPixels ?? 0
  const procTotalUsedWithSelection = targetProcOtherPortsPixels + displayPixels
  const procTotalPct = procMaxPx > 0 ? Math.round((procTotalUsedWithSelection / procMaxPx) * 100) : 0
  const isMultiProc = rigUnits.length > 1
  const singleProcPortOverflow = !isMultiProc && smartSummary.length > availablePorts

  return (
    <div className="pixel-map-advanced-topology" aria-label="Manual drawing and topology presets">
      <details className="manual-drawing-controls">
        <summary>Manual drawing / annotations</summary>
        <div className="style-group">
        <div className="style-row-head">
          <strong>Draw Mode</strong>
          <button
            type="button"
            className={drawing.drawMode ? 'toggle-pill is-on' : 'toggle-pill'}
            onClick={() => onDrawingChange({ ...drawing, drawMode: !drawing.drawMode })}
          >
            {drawing.drawMode ? 'On' : 'Off'}
          </button>
        </div>
        <div className="style-two-col">
          <label>
            Line Color
            <input
              type="color"
              value={autoPortColor ? targetPortColor : drawing.color}
              onChange={(event) => onDrawingChange({ ...drawing, color: event.target.value, autoPortColor: false })}
            />
          </label>
          <label>
            Line Width
            <input
              type="number"
              min="1"
              value={drawing.width}
              onChange={(event) => onDrawingChange({ ...drawing, width: Math.max(1, Number(event.target.value) || 1) })}
            />
          </label>
        </div>
        <label className="style-checkbox">
          <input
            type="checkbox"
            checked={autoPortColor}
            onChange={(event) => onDrawingChange({ ...drawing, autoPortColor: event.target.checked })}
          />
          <span>Auto-color cables by selected port</span>
        </label>
        <div className="style-two-col">
          <button
            type="button"
            className={drawing.arrowStart ? 'toggle-pill is-on' : 'toggle-pill'}
            onClick={() => onDrawingChange({ ...drawing, arrowStart: !drawing.arrowStart })}
          >
            Arrow Start: {drawing.arrowStart ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            className={drawing.arrowEnd ? 'toggle-pill is-on' : 'toggle-pill'}
            onClick={() => onDrawingChange({ ...drawing, arrowEnd: !drawing.arrowEnd })}
          >
            Arrow End: {drawing.arrowEnd ? 'On' : 'Off'}
          </button>
        </div>
        <div className="style-two-col">
          <button type="button" className="toggle-pill" disabled={!canUndo} onClick={onUndo}>
            Undo
          </button>
          <button type="button" className="toggle-pill is-danger" onClick={onClearDrawing}>
            Clear
          </button>
        </div>
        </div>
      </details>

      {onTargetPortChange && (
        <div className="adv-custom-port-box" aria-label="Custom port cabling setup">
          <div className="adv-port-box-header">
            <div>
              <strong>Manual Port Patch</strong>
              <small className="style-hint">
                {drawing.drawMode
                  ? `Click & drag along tiles (stops when released) · Click a single tile to jump individually without touching tiles between · ← ↑ ↓ → / Backspace`
                  : `Click & Ctrl+click start/end tiles (or drag box) for ${isMultiProc ? `P${targetProcessorIndex}·Port ${targetPort}` : `Port ${targetPort}`}`}
              </small>
            </div>
            <div className="adv-quick-draw-actions">
              <button
                type="button"
                className={drawing.drawMode ? 'toggle-pill is-on' : 'toggle-pill'}
                onClick={() => onDrawingChange({ ...drawing, drawMode: !drawing.drawMode })}
                title="Switch between manual cable drawing and tile selection"
              >
                {drawing.drawMode ? 'Drawing' : 'Selecting'}
              </button>
              <button type="button" className="toggle-pill" disabled={!canUndo} onClick={onUndo} title="Undo last cable segment">
                Undo
              </button>
            </div>
          </div>

          {isMultiProc && onTargetProcessorChange && (
            <label>
              Target Processor
              <select
                aria-label="Target processor for cabling"
                value={targetProcessorIndex}
                onChange={(event) => onTargetProcessorChange(Number(event.target.value))}
              >
                {rigUnits.map((unit) => {
                  const unitUsed = smartSummary
                    .filter((item) => (item.processorIndex ?? 1) === unit.index)
                    .reduce((sum, item) => sum + item.pixels, 0)
                  const unitPct = unit.effectiveMaximumPixels > 0 ? Math.round((unitUsed / unit.effectiveMaximumPixels) * 100) : 0
                  return (
                    <option key={unit.index} value={unit.index}>
                      {unit.name} ({unitPct}% used · {unit.activePorts}p)
                    </option>
                  )
                })}
              </select>
            </label>
          )}

          <div className="adv-port-matrix" role="group" aria-label="Select processor port">
            {Array.from({ length: portOptionsCount }, (_, idx) => idx + 1).map((portNum) => {
              const existing = routedByKey.get(`${targetProcessorIndex}:${portNum}`)
              const portPct = existing && effectivePortPxCap > 0
                ? Math.round((existing.pixels / effectivePortPxCap) * 100)
                : 0
              const chipColor = TOPOLOGY_PORT_COLORS[((targetProcessorIndex - 1) * 8 + (portNum - 1)) % TOPOLOGY_PORT_COLORS.length]
              const isSelected = portNum === targetPort
              return (
                <button
                  key={portNum}
                  type="button"
                  className={isSelected ? 'adv-port-chip is-selected' : existing ? 'adv-port-chip is-used' : 'adv-port-chip'}
                  onClick={() => onTargetPortChange(portNum)}
                  aria-pressed={isSelected}
                  title={`Port ${portNum}${existing ? `: ${existing.panelCount} panels · ${existing.pixels.toLocaleString()} px (${portPct}%)` : ' (Free)'}`}
                >
                  <span className="smart-port-dot" style={{ backgroundColor: chipColor }} aria-hidden="true" />
                  <span>P{portNum}</span>
                  {existing && <small>{portPct}%</small>}
                </button>
              )
            })}
          </div>

          <div className="adv-custom-port-row">
            <label className="adv-port-select-label">
              <span>
                <span className="smart-port-dot" style={{ backgroundColor: targetPortColor }} aria-hidden="true" />
                {' '}Target Port
              </span>
              <select
                aria-label="Target port for cabling"
                value={targetPort}
                onChange={(event) => onTargetPortChange(Number(event.target.value))}
              >
                {Array.from({ length: portOptionsCount }, (_, idx) => idx + 1).map((portNum) => {
                  const existing = routedByKey.get(`${targetProcessorIndex}:${portNum}`)
                  const portPct = existing && effectivePortPxCap > 0
                    ? Math.round((existing.pixels / effectivePortPxCap) * 100)
                    : 0
                  return (
                    <option key={portNum} value={portNum}>
                      {isMultiProc ? `P${targetProcessorIndex}·Port ${portNum}` : `Port ${portNum}`}{existing ? ` (${existing.panelCount}p · ${portPct}%)` : ' (Free)'}
                    </option>
                  )
                })}
              </select>
            </label>
            {currentTargetRouted && onClearTargetPort && (
              <button
                type="button"
                className="toggle-pill is-danger"
                onClick={() => onClearTargetPort(targetPort, targetProcessorIndex)}
              >
                Clear {isMultiProc ? `P${targetProcessorIndex}·P${targetPort}` : `Port ${targetPort}`}
              </button>
            )}
          </div>

          {onEnforcePortLimitChange && (
            <label className="style-checkbox">
              <input
                type="checkbox"
                checked={enforcePortLimit}
                onChange={(event) => onEnforcePortLimitChange(event.target.checked)}
              />
              <span>Enforce port limit ({effectivePortPxCap > 0 ? `${effectivePortPxCap.toLocaleString()} px/port` : 'unconfigured'})</span>
            </label>
          )}

          <div className="port-meter-box" aria-label="Real-time selected port capacity" aria-live="polite">
            <div className="port-meter-head">
              <span>
                {hasPreview
                  ? `Drawing → ${isMultiProc ? `P${targetProcessorIndex}·Port ${targetPort}` : `Port ${targetPort}`}`
                  : hasActiveSelection
                    ? `Selected → ${isMultiProc ? `P${targetProcessorIndex}·Port ${targetPort}` : `Port ${targetPort}`}`
                    : `${isMultiProc ? `P${targetProcessorIndex}·Port ${targetPort}` : `Port ${targetPort}`} ${currentTargetRouted ? 'Routed' : 'Ready'}`}
              </span>
              <strong>{displayPanels} {displayPanels === 1 ? 'panel' : 'panels'} · {displayPct}%</strong>
            </div>
            <div className="port-meter-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, displayPct)}>
              <div className={meterClass} style={{ width: `${Math.min(100, Math.max(0, displayPct))}%` }} />
            </div>
            <div className="port-meter-meta">
              <span>{displayPixels.toLocaleString()} / {effectivePortPxCap.toLocaleString()} px</span>
              <span>
                {(() => {
                  if (displayRemainingPx < 0) return `Over by ${Math.abs(displayRemainingPx).toLocaleString()} px`
                  const capSource = previewCapacity ?? portSelectionCapacity
                  const estPanels = capSource ? Math.floor(displayRemainingPx / capSource.singlePanelPixels) : 0
                  return `${displayRemainingPx.toLocaleString()} px free (~${estPanels} ${estPanels === 1 ? 'panel' : 'panels'})`
                })()}
              </span>
            </div>
            {procMaxPx > 0 && (isMultiProc || targetProcOtherPortsPixels > 0) && (
              <div className="port-meter-meta">
                <span>{activeProcUnit?.name ?? `Processor ${targetProcessorIndex}`} total:</span>
                <strong>{procTotalUsedWithSelection.toLocaleString()} / {procMaxPx.toLocaleString()} px ({procTotalPct}%)</strong>
              </div>
            )}
            {hasActiveSelection && onClearSelection && (
              <button type="button" className="toggle-pill" onClick={onClearSelection}>
                Clear tile selection
              </button>
            )}
          </div>

          {portLimitWarning && (
            <p className="pixel-map-warning" role="alert">{portLimitWarning}</p>
          )}
        </div>
      )}

      <div className="style-group">
        <strong>Topology Presets</strong>
        {onSmartModeChange && (
          <label>
            Smart Routing
            <select
              aria-label="Smart topology routing mode"
              value={smartMode}
              onChange={(event) => onSmartModeChange(event.target.value as TopologyRoutingMode)}
            >
              <option value="auto-port">{isMultiProc ? 'Auto split across Processor Rig' : 'Auto split by Processor & Hz'}</option>
              <option value="row-per-port">1 straight row / col per port</option>
              <option value="custom-port">Custom Port (Select Port &amp; Tiles)</option>
              <option value="panels-per-chain">Manual Panels / chain (port-capped)</option>
            </select>
          </label>
        )}

        {isMultiProc && smartMode !== 'custom-port' && onZoneSplitModeChange && (
          <label>
            Processor Zones
            <select
              aria-label="Processor zone split mode"
              value={zoneSplitMode}
              onChange={(event) => onZoneSplitModeChange(event.target.value as ProcessorZoneSplitMode)}
            >
              <option value="left-right">Left / Right halves (even zones)</option>
              <option value="top-bottom">Top / Bottom bands (even zones)</option>
              <option value="sequential">Sequential overflow (fill P1 → P2)</option>
            </select>
          </label>
        )}

        <p className="style-hint">
          {smartMode === 'custom-port'
            ? `Click, Ctrl+click, or drag cabinets on the canvas to load ${isMultiProc ? `P${targetProcessorIndex}·Port ${targetPort}` : `Port ${targetPort}`}, then click a preset below to cable it.`
            : isMultiProc
              ? zoneSplitMode === 'sequential'
                ? `Click a preset to fill Processor 1 before spilling onto Processor 2–${rigUnits.length}.`
                : `Click a preset to split ${zoneSplitMode === 'top-bottom' ? 'Top / Bottom bands' : 'Left / Right zones'} across all ${rigUnits.length} processors with straight line-per-port routing.`
              : smartMode === 'row-per-port'
                ? 'Click a preset to route 1 straight row (or column) per port without mid-row breaks.'
                : 'Click a preset to smart-route across processor ports (set Draw Mode Off to drag-select a sub-region).'}
        </p>
        <div className="topology-grid">
          {TOPOLOGY_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="topology-btn"
              title={smartMode === 'custom-port' ? `Assign ${isMultiProc ? `P${targetProcessorIndex}·` : ''}Port ${targetPort}: ${preset.label}` : preset.label}
              aria-label={preset.label}
              onClick={() => onApplyTopology(preset.id)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                {preset.paths.map((d) => <path key={d} d={d} />)}
                <circle className="topo-dot" cx={preset.start[0]} cy={preset.start[1]} r="2.5" />
                <circle cx={preset.end[0]} cy={preset.end[1]} r="1.5" fill="none" />
              </svg>
            </button>
          ))}
        </div>
        {smartSummary.length > 0 && (
          <div className="smart-port-breakdown" aria-label="Smart port routing summary">
            <span className="style-hint">
              Routed across <strong>{smartSummary.length}</strong> {smartSummary.length === 1 ? 'port' : 'ports'}{isMultiProc ? ` on ${new Set(smartSummary.map((s) => s.processorIndex ?? 1)).size} processors${smartMode !== 'custom-port' ? ` (${zoneSplitMode === 'top-bottom' ? 'Top/Bottom bands' : zoneSplitMode === 'sequential' ? 'Sequential' : 'Left/Right zones'})` : ''}` : ` (limit ${effectivePortPxCap.toLocaleString()} px/port)`}
            </span>
            {singleProcPortOverflow && (
              <p className="pixel-map-warning" role="alert">
                Routed ports ({smartSummary.length}) exceed active ports ({availablePorts}); add another processor or lower refresh rate.
              </p>
            )}
            {unroutedPanels > 0 && (
              <p className="pixel-map-warning" role="alert">
                {unroutedPanels} {unroutedPanels === 1 ? 'panel could' : 'panels could'} not fit within rig capacity; add another processor to cover the entire wall.
              </p>
            )}
            <ul className="smart-port-list">
              {smartSummary.map((chain) => {
                const chainProc = rigUnits.find((u) => u.index === (chain.processorIndex ?? 1))
                const cap = chainProc?.effectivePixelsPerPort ?? effectivePortPxCap
                const pct = cap > 0 ? Math.min(999, Math.round((chain.pixels / cap) * 100)) : 0
                const prefix = isMultiProc ? `P${chain.processorIndex ?? 1}·` : ''
                return (
                  <li key={`${chain.processorIndex ?? 1}:${chain.portNumber}`}>
                    <span className="smart-port-dot" style={{ backgroundColor: chain.color }} aria-hidden="true" />
                    <span>{prefix}Port {chain.portNumber}: <strong>{chain.panelCount}</strong> panels · {chain.pixels.toLocaleString()} px ({pct}%){pct > 100 ? ' ⚠' : ''}</span>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}

import {
  resolvePageNumber,
  resolveSlotMaskImageUrl,
  type DocumentMaskAsset,
  type DrawingPage,
  type ProjectDrawingPack,
  type ScreenSpecDrawingPage,
  type ScreenVisualSlot,
} from '../../domain/documents/drawing-pack'
import { formatCompactNumber, type WiringEngineeringSnapshot } from '../../domain/documents/wiring-engineering-types'

export type DocumentFocusSection = 'header' | 'visuals' | 'specs' | 'engineering' | 'delivery' | 'notes' | 'title-block'

type Props = {
  pack: ProjectDrawingPack
  page: DrawingPage
  savedMasks?: DocumentMaskAsset[]
  onSelectSection?: (section: DocumentFocusSection) => void
}

function renderProceduralGridSvg(slot: ScreenVisualSlot) {
  const cols = Math.max(1, slot.columns ?? 4)
  const rows = Math.max(1, slot.rows ?? 4)
  const disabled = new Set(slot.disabledPanels ?? [])
  const cellW = 100
  const cellH = Math.max(40, Math.round(100 * ((slot.cabinetHeightM ?? 0.5) / Math.max(0.1, slot.cabinetWidthM ?? 0.5))))
  const width = cols * cellW
  const height = rows * cellH
  const cells = []
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (disabled.has(`${c},${r}`)) continue
      const even = (r + c) % 2 === 0
      cells.push(
        <g key={`${c}-${r}`}>
          <rect
            x={c * cellW}
            y={r * cellH}
            width={cellW}
            height={cellH}
            fill={even ? '#4298db' : '#f2a124'}
            stroke="#16222c"
            strokeWidth={2}
          />
          {cols <= 18 && rows <= 16 && (
            <text x={c * cellW + 8} y={r * cellH + 24} fontSize={18} fill="#10151b" fontFamily="Arial, sans-serif">
              {r + 1},{c + 1}
            </text>
          )}
        </g>,
      )
    }
  }
  const labelFont = Math.max(18, Math.min(48, Math.round(width / 14)))
  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={slot.label}>
      {cells}
      <line x1={0} y1={0} x2={width} y2={height} stroke="#ffffff" strokeWidth={3} opacity={0.85} />
      <line x1={width} y1={0} x2={0} y2={height} stroke="#ffffff" strokeWidth={3} opacity={0.85} />
      <circle cx={width / 2} cy={height / 2} r={Math.min(width, height) * 0.45} fill="none" stroke="#ffffff" strokeWidth={3} opacity={0.85} />
      <rect
        x={width * 0.25}
        y={height / 2 - labelFont * 0.85}
        width={width * 0.5}
        height={labelFont * 1.7}
        rx={6}
        fill="rgba(255,255,255,0.9)"
      />
      <text
        x={width / 2}
        y={height / 2 + labelFont * 0.3}
        textAnchor="middle"
        fontSize={labelFont}
        fontWeight="700"
        fill="#11161c"
        fontFamily="Arial, sans-serif"
      >
        {slot.label}
      </text>
    </svg>
  )
}

function renderSlotVisual(slot: ScreenVisualSlot) {
  if (slot.imageDataUrl) {
    return <img src={slot.imageDataUrl} alt={slot.label} />
  }
  if (slot.columns && slot.rows) {
    return renderProceduralGridSvg(slot)
  }
  return <div className="doc-slot-empty">{slot.label || 'Assign screen or image'}</div>
}

function renderEngineeringPanelBlock(
  eng: WiringEngineeringSnapshot,
  onSelectSection?: (section: DocumentFocusSection) => void,
) {
  const portAssignmentsText =
    eng.portAssignments.length > 0
      ? eng.portAssignments.map((a) => `Ch ${a.chain} -> P${a.port}`).join(', ')
      : ''
  const routedSummaryText =
    eng.routedPortSummary && eng.routedPortSummary.length > 0
      ? eng.routedPortSummary
          .map((p) => `${p.processorIndex && (eng.rigUnitCount ?? 1) > 1 ? `P${p.processorIndex}.` : 'P'}${p.portNumber}: ${p.panelCount} (${formatCompactNumber(p.pixels)} px)`)
          .join(' · ')
      : ''

  return {
    signalPanel: (
      <div className="doc-eng-card" onClick={() => onSelectSection?.('engineering')}>
        <div className="doc-eng-card-head">
          <span>2 · Signal &amp; processor plan — Ports, capacity &amp; cabling</span>
          <span className="doc-eng-badge">Confidence: {eng.confidence}</span>
        </div>

        <div className="doc-eng-subblock">
          <div className="doc-eng-subtitle">Processor capacity check</div>
          <div className="doc-eng-line">
            Active: <strong>{eng.processorModel}</strong> · {eng.refreshRateHz} Hz / {eng.bitDepth}-bit (Eff. {formatCompactNumber(eng.effectivePixelsPerPort)} px/port)
          </div>
          {eng.rigUnitCount && eng.rigUnitCount > 1 && (
            <div className="doc-eng-line">
              Multi-processor rig ({eng.rigUnitCount} controllers): Combined {formatCompactNumber(eng.rigCombinedMaxPixels ?? 0)} px · {eng.rigCombinedActivePorts ?? 0} active ports
            </div>
          )}
          {(eng.portSummary || eng.canvasCapacity) && (
            <div className="doc-eng-hint">
              {[eng.portSummary, eng.canvasCapacity ? `Canvas: ${eng.canvasCapacity}` : '', eng.minInputPx ? `Min input: ${eng.minInputPx}` : ''].filter(Boolean).join(' · ')}
            </div>
          )}
          <div className="doc-eng-kv-grid is-4">
            <span><small>Total pixel capacity</small><strong>{formatCompactNumber(eng.maximumPixels)}</strong></span>
            <span><small>Pixels / port</small><strong>{formatCompactNumber(eng.maximumPixelsPerPort)}</strong></span>
            <span><small>Output ports</small><strong>{eng.outputPorts}</strong></span>
            <span><small>Spare ports</small><strong>{eng.sparePorts}</strong></span>
            <span><small>Pixel load</small><strong>{formatCompactNumber(eng.pixelLoad)}</strong></span>
            <span><small>Utilization</small><strong>{eng.utilizationPct.toFixed(1)}%</strong></span>
            <span><small>Ports required</small><strong>{eng.portsRequired}</strong></span>
            <span><small>Active ports</small><strong>{eng.activePorts}</strong></span>
          </div>
          {eng.processorWarnings.length > 0 && <div className="doc-eng-warn">{eng.processorWarnings.join(' ')}</div>}
          {eng.processorNotices.length > 0 && <div className="doc-eng-hint">{eng.processorNotices.join(' ')}</div>}
          <div className="doc-eng-footnote">{eng.processorNote}</div>
        </div>

        <div className="doc-eng-subblock">
          <div className="doc-eng-subtitle">Processor port plan</div>
          {eng.portPlanStatus === 'blocked' ? (
            <div className="doc-eng-warn">
              <strong>Not enough active ports for the required chains.</strong>{' '}
              Required chains: {eng.requiredChains} · Available active ports: {eng.availableActivePorts}.{' '}
              {eng.portPlanWarnings.join(' ')}
            </div>
          ) : (
            <div className="doc-eng-line">
              {portAssignmentsText || `Chains: ${eng.requiredChains} / Active ports: ${eng.availableActivePorts}`}
              {eng.portSparePorts.length > 0 ? ` · Spare: ${eng.portSparePorts.join(', ')}` : ''}
            </div>
          )}
          {routedSummaryText && <div className="doc-eng-hint">Routed ports: {routedSummaryText}</div>}
          {eng.signalWarnings.length > 0 && <div className="doc-eng-warn">{eng.signalWarnings.join(' ')}</div>}
        </div>

        <div className="doc-eng-subblock">
          <div className="doc-eng-subtitle">Cable plan</div>
          <div className="doc-eng-kv-grid is-4">
            <span><small>Data cables</small><strong>{eng.dataCables}</strong></span>
            <span><small>Power cables</small><strong>{eng.powerCables}</strong></span>
            <span><small>Data length</small><strong>{eng.dataLengthM.toFixed(1)} m</strong></span>
            <span><small>Power length</small><strong>{eng.powerLengthM.toFixed(1)} m</strong></span>
          </div>
          <div className="doc-eng-footnote">{eng.cableNote}</div>
        </div>
      </div>
    ),
    electricalPanel: (
      <div className="doc-eng-card" onClick={() => onSelectSection?.('engineering')}>
        <div className="doc-eng-card-head">
          <span>3 · Electrical &amp; rigging estimate — Power, circuits &amp; load</span>
        </div>

        <div className="doc-eng-kv-grid is-4">
          <span><small>Power basis</small><strong>{eng.powerBasisLabel}</strong></span>
          <span><small>Max W</small><strong>{eng.powerMaxW}</strong></span>
          <span><small>Circuit A</small><strong>{eng.circuitAmps}</strong></span>
          <span><small>Utilization %</small><strong>{eng.circuitUtilizationPct}</strong></span>
        </div>

        <div className="doc-eng-subblock">
          <div className="doc-eng-subtitle">Power and load plan</div>
          {eng.powerStatus === 'planning' ? (
            <div className="doc-eng-kv-grid is-4">
              <span><small>Maximum</small><strong>{eng.powerMaximumW ?? 0} W</strong></span>
              <span><small>Typical</small><strong>{eng.powerTypicalW ?? '—'} W</strong></span>
              <span><small>Planned max</small><strong>{eng.powerPlannedMaxW ?? 0} W</strong></span>
              <span><small>Current</small><strong>{(eng.powerCurrentA ?? 0).toFixed(1)} A</strong></span>
            </div>
          ) : (
            <div className="doc-eng-hint">
              {eng.powerWarnings.join(' ') || 'Power measurement basis or confidence is not confirmed.'}
            </div>
          )}
          <div className="doc-eng-footnote">{eng.powerNote}</div>
        </div>

        {eng.circuitEstimate && (
          <div className="doc-eng-subblock">
            <div className="doc-eng-subtitle">Circuit grouping estimate</div>
            <div className="doc-eng-kv-grid is-3">
              <span><small>Circuits</small><strong>{eng.circuitEstimate.circuitsRequired}</strong></span>
              <span><small>Current / circuit</small><strong>{eng.circuitEstimate.currentPerCircuitA.toFixed(1)} A</strong></span>
              <span><small>Basis</small><strong>{eng.circuitEstimate.basisLabel}</strong></span>
            </div>
            <div className="doc-eng-footnote">{eng.circuitEstimate.note}</div>
          </div>
        )}

        <div className="doc-eng-subblock">
          <div className="doc-eng-subtitle">Support and load plan</div>
          {eng.supportStatus === 'planning' ? (
            <div className="doc-eng-kv-grid is-2">
              <span><small>Display weight</small><strong>{(eng.displayWeightKg ?? 0).toFixed(1)} kg</strong></span>
              <span><small>Design weight</small><strong>{(eng.designWeightKg ?? 0).toFixed(1)} kg</strong></span>
            </div>
          ) : (
            <div className="doc-eng-hint">
              {eng.supportWarnings.join(' ') || 'Support values or confidence are not confirmed.'}
            </div>
          )}
          <div className="doc-eng-footnote">{eng.supportNote}</div>
        </div>
      </div>
    ),
  }
}

function renderScreenSpecBody(
  page: ScreenSpecDrawingPage,
  savedMasks: DocumentMaskAsset[],
  onSelectSection?: (section: DocumentFocusSection) => void,
) {
  const { alignment, layoutPreset, slots } = page
  const gridClass = [
    'doc-visuals-area',
    `preset-${layoutPreset}`,
    `halign-${alignment.hAlign}`,
    `valign-${alignment.vAlign}`,
  ].join(' ')
  const eng = page.showEngineeringPanel ? page.engineeringPanel : undefined
  const engBlocks = eng ? renderEngineeringPanelBlock(eng, onSelectSection) : null

  return (
    <div className="doc-sheet-body">
      <div
        className={gridClass}
        style={{ gap: `${Math.max(2, alignment.gapMm * 0.2)}%` }}
        onClick={() => onSelectSection?.('visuals')}
      >
        {slots.length === 0 ? (
          <div className="doc-slot-empty">
            No screens assigned to this sheet yet. Use the form on the left to pick a PixelMap, Saved Wiring Diagram, CanvasMap, or Stage image.
          </div>
        ) : (
          slots.map((slot) => {
            const mode = slot.maskDisplayMode ?? 'original'
            const maskUrl = resolveSlotMaskImageUrl(slot, savedMasks)
            const showSideBySide = mode === 'side-by-side' && Boolean(maskUrl)
            const showMaskedOnly = mode === 'masked-only' && Boolean(maskUrl)
            return (
              <div key={slot.id} className={`doc-slot-pair${showSideBySide ? ' has-cutout' : ''}`}>
                <figure className="doc-slot-figure" style={{ margin: 0 }}>
                  {showMaskedOnly && maskUrl ? (
                    <img src={maskUrl} alt={`${slot.label} custom mask`} />
                  ) : (
                    renderSlotVisual(slot)
                  )}
                </figure>
                {showSideBySide && maskUrl && (
                  <figure className="doc-slot-figure" style={{ margin: 0 }}>
                    <img src={maskUrl} alt={`${slot.label} custom mask`} />
                  </figure>
                )}
              </div>
            )
          })
        )}
      </div>

      {engBlocks ? (
        <div className="doc-bottom-engineering-dock">
          <div className="doc-eng-left-col">
            {page.showSpecBox && (
              <div className="doc-spec-box is-compact" onClick={() => onSelectSection?.('specs')}>
                <table className="doc-spec-table">
                  <tbody>
                    {page.specRows.map((row) => (
                      <tr key={row.id}>
                        <th scope="row">{row.label}</th>
                        <td className="doc-spec-colon">:</td>
                        <td className="doc-spec-val">{row.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {engBlocks.electricalPanel}
          </div>
          <div className="doc-eng-right-col">{engBlocks.signalPanel}</div>
        </div>
      ) : (
        page.showSpecBox && (
          <div className="doc-spec-box" onClick={() => onSelectSection?.('specs')}>
            <table className="doc-spec-table">
              <tbody>
                {page.specRows.map((row) => (
                  <tr key={row.id}>
                    <th scope="row">{row.label}</th>
                    <td className="doc-spec-colon">:</td>
                    <td className="doc-spec-val">{row.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </div>
  )
}

export function DrawingSheetPreview({ pack, page, savedMasks = [], onSelectSection }: Props) {
  const { titleBlock } = pack
  const pageInfo = resolvePageNumber(pack, page.id)
  const resolvedSheetTitle = page.sheetTitleOverride.trim() || titleBlock.defaultSheetTitle || titleBlock.projectName

  return (
    <div className={`doc-sheet size-${pack.pageSize}`} aria-label={`Sheet preview page ${pageInfo.number}`}>
      <div className="doc-sheet-frame">
        <div className="doc-sheet-main">
          {page.kind === 'media-delivery' ? (
            <div className="doc-sheet-banner is-delivery" onClick={() => onSelectSection?.('header')}>
              <h3>
                {page.headerTitleLine1}
                <br />
                {page.headerTitleLine2}
              </h3>
            </div>
          ) : (
            <div className="doc-sheet-banner" onClick={() => onSelectSection?.('header')}>
              <h3>{resolvedSheetTitle || 'UNTITLED SHEET'}</h3>
            </div>
          )}

          {page.kind === 'overview' && (
            <div className="doc-sheet-body">
              <div
                className={`doc-visuals-area preset-single valign-${page.vAlign}`}
                onClick={() => onSelectSection?.('visuals')}
              >
                {page.imageDataUrl ? (
                  <figure className="doc-slot-figure" style={{ margin: 0 }}>
                    <img
                      src={page.imageDataUrl}
                      alt={page.sourceLabel || 'Overview drawing'}
                      style={{ objectFit: page.fitMode }}
                    />
                  </figure>
                ) : (
                  <div className="doc-slot-empty">
                    Select a saved 3D Stage snapshot, CanvasMap, or upload a CAD elevation drawing on the left.
                  </div>
                )}
              </div>
              {(page.caption.trim() || page.notes.trim()) && (
                <div className="doc-spec-box" onClick={() => onSelectSection?.('notes')}>
                  <table className="doc-spec-table">
                    <tbody>
                      {page.caption.trim() && (
                        <tr>
                          <th scope="row">OVERVIEW</th>
                          <td className="doc-spec-colon">:</td>
                          <td className="doc-spec-val">{page.caption}</td>
                        </tr>
                      )}
                      {page.notes.trim() && (
                        <tr>
                          <th scope="row">NOTES</th>
                          <td className="doc-spec-colon">:</td>
                          <td className="doc-spec-val">{page.notes}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {page.kind === 'screen-spec' && renderScreenSpecBody(page, savedMasks, onSelectSection)}

          {page.kind === 'media-delivery' && (
            <div className="doc-delivery-wrap" onClick={() => onSelectSection?.('delivery')}>
              <div className="doc-delivery-box">
                <table className="doc-delivery-table">
                  <tbody>
                    {page.rows.map((row) => (
                      <tr key={row.id}>
                        <th scope="row">{row.label}</th>
                        <td className="doc-spec-colon">:</td>
                        <td className="doc-delivery-val">{row.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {(page.validationPrefix.trim() || page.validationEmail.trim()) && (
                <p className="doc-delivery-validation">
                  {page.validationPrefix}{' '}
                  {page.validationEmail.trim() && <span>{page.validationEmail}</span>}
                </p>
              )}
              {page.warningLines.length > 0 && (
                <div className="doc-delivery-warnings">
                  {page.warningLines.map((line, index) => (
                    <div key={index}>{line}</div>
                  ))}
                </div>
              )}
            </div>
          )}

          {page.kind === 'engineering-notes' && (
            <div className="doc-notes-sheet" onClick={() => onSelectSection?.('notes')}>
              <div className="doc-notes-block">
                <h4>{page.heading || 'Engineering summary'}</h4>
                <p>{page.summary || 'No summary added.'}</p>
              </div>
              <div className="doc-notes-block" style={{ flex: '1 1 auto' }}>
                <h4>Power, rigging &amp; signal planning notes</h4>
                <p>{page.notes || 'No engineering notes added.'}</p>
              </div>
            </div>
          )}
        </div>

        <aside className="doc-title-block" onClick={() => onSelectSection?.('title-block')}>
          {(titleBlock.copyrightText.trim() || titleBlock.notificationText.trim()) && (
            <div className="doc-tb-legal">
              {titleBlock.copyrightText.trim() && (
                <>
                  {titleBlock.copyrightTitle.trim() && <strong>{titleBlock.copyrightTitle}</strong>}
                  <div>{titleBlock.copyrightText}</div>
                </>
              )}
              {titleBlock.notificationText.trim() && (
                <>
                  {titleBlock.notificationTitle.trim() && <strong>{titleBlock.notificationTitle}</strong>}
                  <div>{titleBlock.notificationText}</div>
                </>
              )}
            </div>
          )}

          <div className="doc-tb-brand">
            {titleBlock.logoDataUrl && <img src={titleBlock.logoDataUrl} alt={titleBlock.companyName || 'Company logo'} />}
            {titleBlock.companyName && <div className="doc-tb-company">{titleBlock.companyName}</div>}
            {titleBlock.companySubtitle && <div className="doc-tb-subtitle">{titleBlock.companySubtitle}</div>}
            {titleBlock.addressLines.length > 0 && (
              <div className="doc-tb-address">
                {titleBlock.addressLines.map((line, index) => (
                  <div key={index}>{line}</div>
                ))}
              </div>
            )}
          </div>

          <div className="doc-tb-rows">
            <div className="doc-tb-row">
              <span className="doc-tb-k">Job No :</span>
              <span className="doc-tb-v">{titleBlock.jobNo}</span>
            </div>
            <div className="doc-tb-row">
              <span className="doc-tb-k">Project name :</span>
              <span className="doc-tb-v">{titleBlock.projectName}</span>
            </div>
            <div className="doc-tb-row">
              <span className="doc-tb-k">Project Date:</span>
              <span className="doc-tb-v">{titleBlock.projectDate}</span>
            </div>
            <div className="doc-tb-row">
              <span className="doc-tb-k">Venue :</span>
              <span className="doc-tb-v">{titleBlock.venue}</span>
            </div>
            <div className="doc-tb-row is-split">
              <div className="doc-tb-cell">
                <span className="doc-tb-k">Sales :</span>
                <span className="doc-tb-v">{titleBlock.sales}</span>
              </div>
              <div className="doc-tb-cell">
                <span className="doc-tb-k">Client :</span>
                <span className="doc-tb-v">{titleBlock.client}</span>
              </div>
            </div>
            <div className="doc-tb-row">
              <span className="doc-tb-k">Sheet Title :</span>
              <span className="doc-tb-v">{resolvedSheetTitle}</span>
            </div>
            <div className="doc-tb-row">
              <span className="doc-tb-k">Issue Date :</span>
              <span className="doc-tb-v">{titleBlock.issueDate}</span>
            </div>
            <div className="doc-tb-row is-split">
              <div className="doc-tb-cell">
                <span className="doc-tb-k">Unit :</span>
                <span className="doc-tb-v">{titleBlock.unit}</span>
              </div>
              <div className="doc-tb-cell">
                <span className="doc-tb-k">Page :</span>
                <span className="doc-tb-v">
                  {pack.showPageNumbers ? `${pageInfo.number}` : '—'}
                </span>
              </div>
            </div>
            <div className="doc-tb-row">
              <span className="doc-tb-k">Drawn By :</span>
              <span className="doc-tb-v">{titleBlock.drawnBy}</span>
            </div>
            <div className="doc-tb-row is-split">
              <div className="doc-tb-cell">
                <span className="doc-tb-k">Designer :</span>
                <span className="doc-tb-v">{titleBlock.designer}</span>
              </div>
              <div className="doc-tb-cell">
                <span className="doc-tb-k">Version:</span>
                <span className="doc-tb-v">{titleBlock.version}</span>
              </div>
            </div>
            <div className="doc-tb-row">
              <span className="doc-tb-k">File Name :</span>
              <span className="doc-tb-v">{titleBlock.fileName}</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}

import type { ProjectDocument } from '../project/project-commands'
import {
  getExportablePages,
  resolvePageNumber,
  resolveSlotMaskImageUrl,
  type DocumentMaskAsset,
  type DrawingPage,
  type ProjectDrawingPack,
} from './drawing-pack'
import { formatCompactNumber, type WiringEngineeringSnapshot } from './wiring-engineering-types'

export type ProjectReport = {
  title: string
  summary: string
  notes: string
}

export function createProjectReport(project: ProjectDocument): ProjectReport {
  const screen = project.screens[0]
  const settings = screen ? project.pixelMaps[screen.id] : undefined
  const panelCount = screen ? screen.cabinetColumns * screen.cabinetRows : 0
  const cabinetPixelWidth = screen?.cabinetPixelWidth ?? settings?.cabinetPixelWidth
  const cabinetPixelHeight = screen?.cabinetPixelHeight ?? settings?.cabinetPixelHeight
  const resolution = screen && cabinetPixelWidth && cabinetPixelHeight ? (screen.cabinetColumns * cabinetPixelWidth) + ' × ' + (screen.cabinetRows * cabinetPixelHeight) + ' px' : undefined
  return {
    title: project.metadata.name + ' — LED project report',
    summary: screen ? screen.widthM + ' × ' + screen.heightM + ' m screen, P' + screen.pitchMm.toFixed(1) + ', ' + panelCount + ' cabinets' + (resolution ? ', ' + resolution : '') + '.' : 'No screen definition has been saved yet.',
    notes: settings ? [
      settings.powerBasis !== 'unknown' && settings.powerMaximum > 0 ? 'Power planning: ' + settings.powerMaximum + ' ' + settings.powerBasis + (settings.powerTypical > 0 ? '; typical ' + settings.powerTypical : '') + '; confidence ' + settings.powerConfidence + '.' : 'Power planning data is incomplete or unverified.',
      settings.supportPanelWeightKg > 0 ? 'Support planning: ' + settings.supportPanelWeightKg + ' kg per cabinet, safety factor ' + settings.supportSafetyFactor + '; confidence ' + settings.supportConfidence + '.' : 'Support weight data is incomplete or unverified.',
      settings.circuitAmps ? 'Circuit assumption: ' + settings.circuitAmps + ' A at ' + Math.round((settings.circuitUtilizationLimit ?? 0.8) * 100) + '% utilization.' : '',
    ].filter(Boolean).join('\n') : '',
  }
}

export function updateProjectReport(source: ProjectDocument, report: ProjectReport, updatedAt = new Date().toISOString()): ProjectDocument {
  const next = structuredClone(source)
  next.documents = { ...next.documents, report: structuredClone(report) }
  next.revision += 1
  next.metadata.updatedAt = updatedAt
  return next
}

export function updateProjectDrawingPack(source: ProjectDocument, pack: ProjectDrawingPack, updatedAt = new Date().toISOString()): ProjectDocument {
  const next = structuredClone(source)
  next.documents = { ...next.documents, pack: structuredClone(pack) }
  next.revision += 1
  next.metadata.updatedAt = updatedAt
  return next
}

export function renderProjectReportHtml(report: ProjectReport): string {
  const escape = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
  return '<!doctype html><html><head><meta charset="utf-8"><title>' + escape(report.title) + '</title><style>body{font-family:Segoe UI,Arial,sans-serif;color:#17232b;max-width:900px;margin:48px auto;padding:0 24px}h1{font-size:28px}section{border:1px solid #cbd7dc;border-radius:8px;padding:18px;margin:18px 0}p{white-space:pre-wrap;line-height:1.6}</style></head><body><h1>' + escape(report.title) + '</h1><section><h2>System summary</h2><p>' + escape(report.summary) + '</p></section><section><h2>Engineering notes</h2><p>' + escape(report.notes || 'No notes added.') + '</p></section></body></html>'
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function renderSafeImgSrc(src?: string): string {
  if (!src) return ''
  return /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);/i.test(src) ? escapeHtml(src) : ''
}

function renderEngineeringHtmlSection(eng: WiringEngineeringSnapshot): string {
  const portText =
    eng.portPlanStatus === 'blocked'
      ? `Not enough active ports for the required chains. Required chains: ${eng.requiredChains}, Available active ports: ${eng.availableActivePorts}. ${eng.portPlanWarnings.join(' ')}`
      : (eng.portAssignments.map((a) => `Chain ${a.chain} → Port ${a.port}`).join(', ') || `Chains: ${eng.requiredChains} / Active: ${eng.availableActivePorts}`) +
        (eng.portSparePorts.length > 0 ? ` · Spare: ${eng.portSparePorts.join(', ')}` : '')

  const powerPlanHtml =
    eng.powerStatus === 'planning'
      ? `Maximum: ${eng.powerMaximumW ?? 0} W · Typical: ${eng.powerTypicalW ?? '—'} W · Planned max: ${eng.powerPlannedMaxW ?? 0} W · Current: ${(eng.powerCurrentA ?? 0).toFixed(1)} A`
      : escapeHtml(eng.powerWarnings.join(' ') || 'Power measurement basis or confidence is not confirmed.')

  const supportPlanHtml =
    eng.supportStatus === 'planning'
      ? `Display weight: ${(eng.displayWeightKg ?? 0).toFixed(1)} kg · Design weight: ${(eng.designWeightKg ?? 0).toFixed(1)} kg`
      : escapeHtml(eng.supportWarnings.join(' ') || 'Support values or confidence are not confirmed.')

  return `<div class="eng-card"><h4>2 · Signal &amp; processor plan (Confidence: ${escapeHtml(eng.confidence)})</h4><div><b>Active:</b> ${escapeHtml(eng.processorModel)} · ${eng.refreshRateHz} Hz / ${eng.bitDepth}-bit (Eff. ${escapeHtml(formatCompactNumber(eng.effectivePixelsPerPort))} px/port)</div><div>Total px cap: ${escapeHtml(formatCompactNumber(eng.maximumPixels))} · Px/port: ${escapeHtml(formatCompactNumber(eng.maximumPixelsPerPort))} · Output: ${eng.outputPorts} · Spare: ${eng.sparePorts} · Load: ${escapeHtml(formatCompactNumber(eng.pixelLoad))} · Util: ${eng.utilizationPct.toFixed(1)}% · Req: ${eng.portsRequired} · Active: ${eng.activePorts}</div><div><b>Processor port plan:</b> ${escapeHtml(portText)}</div><div><b>Cable plan:</b> Data cables: ${eng.dataCables} · Power cables: ${eng.powerCables} · Data length: ${eng.dataLengthM.toFixed(1)} m · Power length: ${eng.powerLengthM.toFixed(1)} m</div></div><div class="eng-card"><h4>3 · Electrical &amp; rigging estimate</h4><div><b>Settings:</b> Power basis: ${escapeHtml(eng.powerBasisLabel)} · Max W: ${eng.powerMaxW} · Circuit A: ${eng.circuitAmps} · Util %: ${eng.circuitUtilizationPct}</div><div><b>Power and load plan:</b> ${powerPlanHtml}</div>${eng.circuitEstimate ? `<div><b>Circuit grouping:</b> Circuits: ${eng.circuitEstimate.circuitsRequired} · Current/circuit: ${eng.circuitEstimate.currentPerCircuitA.toFixed(1)} A · Basis: ${escapeHtml(eng.circuitEstimate.basisLabel)}</div>` : ''}<div><b>Support and load plan:</b> ${supportPlanHtml}</div></div>`
}

function renderPageBodyHtml(page: DrawingPage, savedMasks: DocumentMaskAsset[]): string {
  if (page.kind === 'overview') {
    const src = renderSafeImgSrc(page.imageDataUrl)
    return `<div class="vis">${src ? `<img src="${src}" alt="${escapeHtml(page.sourceLabel)}"/>` : '<div class="empty">No overview image</div>'}</div>`
  }
  if (page.kind === 'screen-spec') {
    const slotsHtml = page.slots
      .map((slot) => {
        const mode = slot.maskDisplayMode ?? 'original'
        const maskUrl = resolveSlotMaskImageUrl(slot, savedMasks)
        const showSideBySide = mode === 'side-by-side' && Boolean(maskUrl)
        const showMaskedOnly = mode === 'masked-only' && Boolean(maskUrl)
        const mainSrc = renderSafeImgSrc(showMaskedOnly && maskUrl ? maskUrl : slot.imageDataUrl)
        const maskImg = showSideBySide && maskUrl ? `<img src="${renderSafeImgSrc(maskUrl)}" alt="${escapeHtml(slot.label)} mask"/>` : ''
        return `<div class="slot">${mainSrc ? `<img src="${mainSrc}" alt="${escapeHtml(slot.label)}"/>` : `<div class="empty">${escapeHtml(slot.label)}</div>`}${maskImg}</div>`
      })
      .join('')
    const rowsHtml = page.showSpecBox
      ? `<table class="spec">${page.specRows.map((r) => `<tr><th>${escapeHtml(r.label)}</th><td>:</td><td><b>${escapeHtml(r.value)}</b></td></tr>`).join('')}</table>`
      : ''
    const engHtml = page.showEngineeringPanel && page.engineeringPanel ? renderEngineeringHtmlSection(page.engineeringPanel) : ''
    return `<div class="vis grid-${escapeHtml(page.layoutPreset)}">${slotsHtml}</div><div class="bottom-row">${rowsHtml}${engHtml}</div>`
  }
  if (page.kind === 'media-delivery') {
    const rowsHtml = page.rows.map((r) => `<tr><th>${escapeHtml(r.label)}</th><td>:</td><td>${escapeHtml(r.value)}</td></tr>`).join('')
    const warnHtml = page.warningLines.map((w) => `<div>${escapeHtml(w)}</div>`).join('')
    return `<div class="delivery"><table>${rowsHtml}</table></div><p class="val">${escapeHtml(page.validationPrefix)} <span>${escapeHtml(page.validationEmail)}</span></p><div class="warn">${warnHtml}</div>`
  }
  return `<div class="notes"><h4>${escapeHtml(page.heading)}</h4><p>${escapeHtml(page.summary)}</p><h4>Notes</h4><p>${escapeHtml(page.notes)}</p></div>`
}

export function renderDrawingPackPrintHtml(pack: ProjectDrawingPack, savedMasks: DocumentMaskAsset[] = []): string {
  const pages = getExportablePages(pack)
  const list = pages.length > 0 ? pages : pack.pages.slice(0, 1)
  const tb = pack.titleBlock
  const pageSizeCss = pack.pageSize === 'a4-landscape' ? 'A4 landscape' : 'A3 landscape'

  const pagesHtml = list
    .map((page) => {
      const info = resolvePageNumber(pack, page.id)
      const sheetTitle = page.sheetTitleOverride.trim() || tb.defaultSheetTitle || tb.projectName
      const banner =
        page.kind === 'media-delivery'
          ? `${escapeHtml(page.headerTitleLine1)}<br>${escapeHtml(page.headerTitleLine2)}`
          : escapeHtml(sheetTitle)
      const copyrightHtml = tb.copyrightText.trim()
        ? `${tb.copyrightTitle.trim() ? `<b>${escapeHtml(tb.copyrightTitle)}</b>` : ''}<div>${escapeHtml(tb.copyrightText)}</div>`
        : ''
      const notificationHtml = tb.notificationText.trim()
        ? `${tb.notificationTitle.trim() ? `<b>${escapeHtml(tb.notificationTitle)}</b>` : ''}<div>${escapeHtml(tb.notificationText)}</div>`
        : ''
      const legalHtml = copyrightHtml || notificationHtml ? `<div class="legal">${copyrightHtml}${notificationHtml}</div>` : ''
      return `<section class="sheet"><div class="frame"><div class="main"><div class="banner">${banner}</div>${renderPageBodyHtml(page, savedMasks)}</div><aside class="tb">${legalHtml}<div class="brand"><b>${escapeHtml(tb.companyName)}</b><small>${escapeHtml(tb.companySubtitle)}</small></div><div class="meta"><div><b>Job No:</b> ${escapeHtml(tb.jobNo)}</div><div><b>Project:</b> ${escapeHtml(tb.projectName)}</div><div><b>Client:</b> ${escapeHtml(tb.client)}</div><div><b>Sheet:</b> ${escapeHtml(sheetTitle)}</div><div><b>Date:</b> ${escapeHtml(tb.issueDate)}</div><div><b>Page:</b> ${pack.showPageNumbers ? info.number : '-'}</div><div><b>Drawn By:</b> ${escapeHtml(tb.drawnBy)}</div><div><b>Version:</b> ${escapeHtml(tb.version)}</div><div><b>File:</b> ${escapeHtml(tb.fileName)}</div></div></aside></div></section>`
    })
    .join('')

  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(tb.fileName || tb.projectName)}</title><style>@page{size:${pageSizeCss};margin:6mm}body{margin:0;font-family:Segoe UI,Arial,sans-serif;color:#111}.sheet{page-break-after:always;height:96vh;padding:6px;box-sizing:border-box}.sheet:last-child{page-break-after:auto}.frame{display:grid;grid-template-columns:1fr 16%;gap:8px;height:100%;border:1px solid #8c959f;padding:8px;box-sizing:border-box}.main{display:flex;flex-direction:column;gap:8px;min-height:0}.banner{background:#eceff2;border:1px solid #8c959f;padding:8px;text-align:center;font-size:20px;font-weight:700}.vis{flex:1;display:flex;gap:10px;align-items:center;justify-content:center;min-height:0}.vis img{max-width:100%;max-height:100%;object-fit:contain}.spec,.delivery table{background:#e7eaed;border:1px solid #8c959f;padding:8px 12px;font-size:11px;border-collapse:collapse}.spec th,.delivery th{text-align:left;padding:2px 10px 2px 0}.val{text-align:center;color:#b42318;font-weight:700;font-size:11px}.warn{text-align:center;color:#d96b14;font-weight:700;font-size:11px}.tb{display:flex;flex-direction:column;border:1px solid #8c959f;font-size:8px}.legal,.brand,.meta div{padding:4px 6px;border-bottom:1px solid #8c959f}.brand{flex:1;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center}.notes{padding:12px;background:#f4f6f8;border:1px solid #b8c0c8}.bottom-row{display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap}.eng-card{flex:1;min-width:220px;background:#f1f4f7;border:1px solid #8c959f;padding:6px 8px;font-size:9px;line-height:1.3}.eng-card h4{margin:0 0 3px;font-size:9.5px;text-transform:uppercase;border-bottom:1px solid #adb7c0;padding-bottom:2px}p{white-space:pre-wrap}</style></head><body>${pagesHtml}</body></html>`
}

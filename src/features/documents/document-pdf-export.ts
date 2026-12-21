import type { PDFDocument, PDFFont, PDFImage, PDFPage } from 'pdf-lib'
import {
  getExportablePages,
  getSuggestedPdfFilename,
  resolvePageNumber,
  resolveSlotMaskImageUrl,
  type DocumentMaskAsset,
  type DrawingPage,
  type EngineeringNotesDrawingPage,
  type MediaDeliveryDrawingPage,
  type OverviewDrawingPage,
  type ProjectDrawingPack,
  type ScreenSpecDrawingPage,
  type ScreenVisualSlot,
} from '../../domain/documents/drawing-pack'
import { formatCompactNumber, type WiringEngineeringSnapshot } from '../../domain/documents/wiring-engineering-types'

const PAGE_DIMENSIONS: Record<ProjectDrawingPack['pageSize'], [number, number]> = {
  'a3-landscape': [1190.55, 841.89],
  'a4-landscape': [841.89, 595.28],
}

type PdfContext = {
  pdfDoc: PDFDocument
  fontRegular: PDFFont
  fontBold: PDFFont
  rgb: typeof import('pdf-lib').rgb
  imageCache: Map<string, PDFImage | null>
}

function safePdfText(font: PDFFont, raw: string): string {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\t/g, '  ').replace(/→/g, '->')
  let out = ''
  for (const ch of normalized) {
    if (ch === '\n') {
      out += ch
      continue
    }
    try {
      font.encodeText(ch)
      out += ch
    } catch {
      const stripped = ch.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      for (const s of stripped) {
        try {
          font.encodeText(s)
          out += s
        } catch {
          // Skip glyphs outside WinAnsi encoding
        }
      }
    }
  }
  return out
}

function wrapTextLines(font: PDFFont, text: string, fontSize: number, maxWidth: number): string[] {
  const safe = safePdfText(font, text)
  const paragraphs = safe.split('\n')
  const lines: string[] = []
  for (const paragraph of paragraphs) {
    const trimmed = paragraph.trim()
    if (!trimmed) {
      lines.push('')
      continue
    }
    const words = trimmed.split(/\s+/)
    let current = ''
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth || !current) {
        current = candidate
      } else {
        lines.push(current)
        current = word
      }
    }
    if (current) lines.push(current)
  }
  return lines.length > 0 ? lines : ['']
}

function dataUrlToBytes(dataUrl: string): { mime: string; bytes: Uint8Array } | null {
  const match = /^data:([^;,]+)?(;base64)?,(.*)$/i.exec(dataUrl)
  if (!match) return null
  const mime = (match[1] ?? '').toLowerCase()
  const isBase64 = Boolean(match[2])
  const payload = match[3] ?? ''
  if (!isBase64) return null
  const binary = atob(payload)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return { mime, bytes }
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Unable to load image'))
    img.src = src
  })
}

function drawProceduralGridOnCanvas(ctx: CanvasRenderingContext2D, slot: ScreenVisualSlot, w: number, h: number) {
  const cols = Math.max(1, slot.columns ?? 4)
  const rows = Math.max(1, slot.rows ?? 4)
  const disabled = new Set(slot.disabledPanels ?? [])
  const cellW = w / cols
  const cellH = h / rows
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (disabled.has(`${c},${r}`)) continue
      ctx.fillStyle = (r + c) % 2 === 0 ? '#4298db' : '#f2a124'
      ctx.fillRect(c * cellW, r * cellH, cellW, cellH)
      ctx.strokeStyle = '#16222c'
      ctx.lineWidth = 2
      ctx.strokeRect(c * cellW, r * cellH, cellW, cellH)
    }
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(w, h)
  ctx.moveTo(w, 0)
  ctx.lineTo(0, h)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.45, 0, Math.PI * 2)
  ctx.stroke()
}

async function rasterizeSlotToPngDataUrl(slot: ScreenVisualSlot): Promise<string | null> {
  if (typeof document === 'undefined' || !slot.columns || !slot.rows) return null
  const canvas = document.createElement('canvas')
  const w = 1200
  const h = Math.max(240, Math.min(1600, Math.round(w * (slot.rows / Math.max(1, slot.columns)))))
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  drawProceduralGridOnCanvas(ctx, slot, w, h)
  try {
    return canvas.toDataURL('image/png')
  } catch {
    return null
  }
}

async function embedImageFromDataUrl(ctx: PdfContext, dataUrl: string): Promise<PDFImage | null> {
  if (ctx.imageCache.has(dataUrl)) return ctx.imageCache.get(dataUrl) ?? null
  const parsed = dataUrlToBytes(dataUrl)
  if (!parsed) {
    ctx.imageCache.set(dataUrl, null)
    return null
  }
  try {
    if (parsed.mime.includes('png')) {
      const embedded = await ctx.pdfDoc.embedPng(parsed.bytes)
      ctx.imageCache.set(dataUrl, embedded)
      return embedded
    }
    if (parsed.mime.includes('jpeg') || parsed.mime.includes('jpg')) {
      const embedded = await ctx.pdfDoc.embedJpg(parsed.bytes)
      ctx.imageCache.set(dataUrl, embedded)
      return embedded
    }
    if (typeof document !== 'undefined') {
      const img = await loadHtmlImage(dataUrl)
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, img.naturalWidth || img.width || 800)
      canvas.height = Math.max(1, img.naturalHeight || img.height || 600)
      const canvasCtx = canvas.getContext('2d')
      if (canvasCtx) {
        canvasCtx.drawImage(img, 0, 0, canvas.width, canvas.height)
        const pngBytes = dataUrlToBytes(canvas.toDataURL('image/png'))
        if (pngBytes) {
          const embedded = await ctx.pdfDoc.embedPng(pngBytes.bytes)
          ctx.imageCache.set(dataUrl, embedded)
          return embedded
        }
      }
    }
  } catch {
    // Ignore corrupt or unsupported image bytes
  }
  ctx.imageCache.set(dataUrl, null)
  return null
}

function drawFittedImage(
  pdfPage: PDFPage,
  img: PDFImage,
  boxX: number,
  boxBottomY: number,
  boxW: number,
  boxH: number,
  hAlign: 'left' | 'center' | 'right' = 'center',
  vAlign: 'top' | 'center' | 'bottom' = 'center',
) {
  const scale = Math.min(boxW / Math.max(1, img.width), boxH / Math.max(1, img.height))
  const drawW = img.width * scale
  const drawH = img.height * scale
  const x =
    hAlign === 'left'
      ? boxX
      : hAlign === 'right'
        ? boxX + (boxW - drawW)
        : boxX + (boxW - drawW) / 2
  const y =
    vAlign === 'bottom'
      ? boxBottomY
      : vAlign === 'top'
        ? boxBottomY + (boxH - drawH)
        : boxBottomY + (boxH - drawH) / 2
  pdfPage.drawImage(img, { x, y, width: drawW, height: drawH })
}

function drawCenteredText(
  pdfPage: PDFPage,
  font: PDFFont,
  text: string,
  centerX: number,
  y: number,
  size: number,
  color: ReturnType<PdfContext['rgb']>,
) {
  const safe = safePdfText(font, text)
  const w = font.widthOfTextAtSize(safe, size)
  pdfPage.drawText(safe, { x: centerX - w / 2, y, size, font, color })
}

function drawTitleBlock(
  pdfPage: PDFPage,
  ctx: PdfContext,
  pack: ProjectDrawingPack,
  page: DrawingPage,
  x: number,
  bottomY: number,
  width: number,
  height: number,
  embeddedLogo: PDFImage | null,
) {
  const { rgb, fontRegular, fontBold } = ctx
  const { titleBlock } = pack
  const borderColor = rgb(0.55, 0.58, 0.62)
  const ink = rgb(0.07, 0.09, 0.11)
  const pageInfo = resolvePageNumber(pack, page.id)
  const sheetTitle = page.sheetTitleOverride.trim() || titleBlock.defaultSheetTitle || titleBlock.projectName

  pdfPage.drawRectangle({ x, y: bottomY, width, height, borderColor, borderWidth: 0.9, color: rgb(1, 1, 1) })

  const topY = bottomY + height
  const legalSize = 5.4
  const legalLineH = 6.8
  const hasCopyright = Boolean(titleBlock.copyrightText.trim())
  const hasNotif = Boolean(titleBlock.notificationText.trim())
  const copyrightLines = hasCopyright
    ? wrapTextLines(fontRegular, titleBlock.copyrightText, legalSize, width - 14)
    : []
  const notifLines = hasNotif
    ? wrapTextLines(fontRegular, titleBlock.notificationText, legalSize, width - 14)
    : []
  const legalHeadingCount = (hasCopyright && titleBlock.copyrightTitle.trim() ? 1 : 0) + (hasNotif && titleBlock.notificationTitle.trim() ? 1 : 0)
  const legalHeight =
    hasCopyright || hasNotif
      ? Math.min(height * 0.34, 14 + legalHeadingCount * legalLineH + (copyrightLines.length + notifLines.length) * legalLineH)
      : 0
  const legalBottom = topY - legalHeight

  if (legalHeight > 0) {
    pdfPage.drawLine({ start: { x, y: legalBottom }, end: { x: x + width, y: legalBottom }, thickness: 0.8, color: borderColor })

    let cursorY = topY - 10
    if (hasCopyright) {
      if (titleBlock.copyrightTitle.trim()) {
        drawCenteredText(pdfPage, fontBold, titleBlock.copyrightTitle, x + width / 2, cursorY, legalSize + 0.4, ink)
        cursorY -= legalLineH
      }
      for (const line of copyrightLines) {
        if (cursorY < legalBottom + 4) break
        drawCenteredText(pdfPage, fontRegular, line, x + width / 2, cursorY, legalSize, ink)
        cursorY -= legalLineH
      }
      cursorY -= 3
    }
    if (hasNotif && cursorY > legalBottom + 10) {
      if (titleBlock.notificationTitle.trim()) {
        drawCenteredText(pdfPage, fontBold, titleBlock.notificationTitle, x + width / 2, cursorY, legalSize + 0.4, ink)
        cursorY -= legalLineH
      }
      for (const line of notifLines) {
        if (cursorY < legalBottom + 4) break
        drawCenteredText(pdfPage, fontRegular, line, x + width / 2, cursorY, legalSize, ink)
        cursorY -= legalLineH
      }
    }
  }

  const rowHeight = Math.min(20, (height * 0.36) / 11)
  const rowsHeight = rowHeight * 11
  const brandBottom = bottomY + rowsHeight
  const brandHeight = Math.max(40, legalBottom - brandBottom)

  pdfPage.drawLine({ start: { x, y: brandBottom }, end: { x: x + width, y: brandBottom }, thickness: 0.8, color: borderColor })

  let brandY: number
  if (embeddedLogo) {
    const logoBoxH = Math.min(34, brandHeight * 0.32)
    drawFittedImage(pdfPage, embeddedLogo, x + 12, legalBottom - logoBoxH - 8, width - 24, logoBoxH, 'center', 'center')
    brandY = legalBottom - logoBoxH - 22
  } else {
    brandY = brandBottom + brandHeight * 0.68
  }
  if (titleBlock.companyName) {
    drawCenteredText(pdfPage, fontBold, titleBlock.companyName, x + width / 2, brandY, 13, ink)
    brandY -= 11
  }
  if (titleBlock.companySubtitle) {
    drawCenteredText(pdfPage, fontBold, titleBlock.companySubtitle, x + width / 2, brandY, 5.5, ink)
    brandY -= 10
  }
  for (const addr of titleBlock.addressLines.slice(0, 8)) {
    if (brandY < brandBottom + 6) break
    drawCenteredText(pdfPage, fontRegular, addr, x + width / 2, brandY, 5.2, rgb(0.18, 0.21, 0.25))
    brandY -= 6.8
  }

  const rows: Array<{ leftK: string; leftV: string; rightK?: string; rightV?: string }> = [
    { leftK: 'Job No :', leftV: titleBlock.jobNo },
    { leftK: 'Project name :', leftV: titleBlock.projectName },
    { leftK: 'Project Date:', leftV: titleBlock.projectDate },
    { leftK: 'Venue :', leftV: titleBlock.venue },
    { leftK: 'Sales :', leftV: titleBlock.sales, rightK: 'Client :', rightV: titleBlock.client },
    { leftK: 'Sheet Title :', leftV: sheetTitle },
    { leftK: 'Issue Date :', leftV: titleBlock.issueDate },
    { leftK: 'Unit :', leftV: titleBlock.unit, rightK: 'Page :', rightV: pack.showPageNumbers ? String(pageInfo.number) : '-' },
    { leftK: 'Drawn By :', leftV: titleBlock.drawnBy },
    { leftK: 'Designer :', leftV: titleBlock.designer, rightK: 'Version:', rightV: titleBlock.version },
    { leftK: 'File Name :', leftV: titleBlock.fileName },
  ]

  const metaFontSize = 6.2
  rows.forEach((row, index) => {
    const rowTop = brandBottom - index * rowHeight
    const rowBottom = rowTop - rowHeight
    if (index > 0) {
      pdfPage.drawLine({ start: { x, y: rowTop }, end: { x: x + width, y: rowTop }, thickness: 0.7, color: borderColor })
    }
    const textY = rowBottom + rowHeight * 0.34
    if (row.rightK !== undefined) {
      const midX = x + width / 2
      pdfPage.drawLine({ start: { x: midX, y: rowBottom }, end: { x: midX, y: rowTop }, thickness: 0.7, color: borderColor })
      const lk = safePdfText(fontBold, row.leftK)
      const rk = safePdfText(fontBold, row.rightK)
      pdfPage.drawText(lk, { x: x + 5, y: textY, size: metaFontSize, font: fontBold, color: ink })
      const lkW = fontBold.widthOfTextAtSize(lk, metaFontSize)
      pdfPage.drawText(safePdfText(fontRegular, row.leftV).slice(0, 18), {
        x: x + 8 + lkW,
        y: textY,
        size: metaFontSize,
        font: fontRegular,
        color: ink,
      })
      pdfPage.drawText(rk, { x: midX + 5, y: textY, size: metaFontSize, font: fontBold, color: ink })
      const rkW = fontBold.widthOfTextAtSize(rk, metaFontSize)
      pdfPage.drawText(safePdfText(fontRegular, row.rightV ?? '').slice(0, 18), {
        x: midX + 8 + rkW,
        y: textY,
        size: metaFontSize,
        font: fontRegular,
        color: ink,
      })
    } else {
      const lk = safePdfText(fontBold, row.leftK)
      pdfPage.drawText(lk, { x: x + 5, y: textY, size: metaFontSize, font: fontBold, color: ink })
      const lkW = fontBold.widthOfTextAtSize(lk, metaFontSize)
      pdfPage.drawText(safePdfText(fontRegular, row.leftV).slice(0, 42), {
        x: x + 9 + lkW,
        y: textY,
        size: metaFontSize,
        font: fontRegular,
        color: ink,
      })
    }
  })
}

function drawSpecBox(
  pdfPage: PDFPage,
  ctx: PdfContext,
  rows: Array<{ label: string; value: string }>,
  x: number,
  bottomY: number,
  maxWidth: number,
  compact = false,
) {
  if (rows.length === 0) return
  const { rgb, fontRegular, fontBold } = ctx
  const fontSize = compact ? 7.4 : 9.5
  const rowH = compact ? 11.2 : 14.5
  const boxH = rows.length * rowH + (compact ? 14 : 18)
  const boxW = compact ? maxWidth : Math.min(maxWidth, 480)
  pdfPage.drawRectangle({
    x,
    y: bottomY,
    width: boxW,
    height: boxH,
    color: rgb(0.906, 0.918, 0.929),
    borderColor: rgb(0.6, 0.64, 0.68),
    borderWidth: 0.9,
  })
  const labelColW = compact ? Math.min(118, boxW * 0.44) : 148
  rows.forEach((row, index) => {
    const y = bottomY + boxH - (compact ? 13 : 17) - index * rowH
    pdfPage.drawText(safePdfText(fontRegular, row.label), { x: x + 9, y, size: fontSize, font: fontRegular, color: rgb(0.06, 0.08, 0.1) })
    pdfPage.drawText(':', { x: x + 9 + labelColW, y, size: fontSize, font: fontRegular, color: rgb(0.06, 0.08, 0.1) })
    pdfPage.drawText(safePdfText(fontBold, row.value), {
      x: x + 16 + labelColW,
      y,
      size: fontSize,
      font: fontBold,
      color: rgb(0.04, 0.06, 0.08),
    })
  })
}

type PdfMetricCell = { label: string; value: string }
type PdfEngElement =
  | { kind: 'subtitle'; text: string }
  | { kind: 'lines'; lines: string[]; bold?: boolean; size: number; lineH: number; color: [number, number, number] }
  | { kind: 'grid'; cols: number; cells: PdfMetricCell[]; rowH: number; labelSize: number; valSize: number }
  | { kind: 'spacer'; h: number }

function buildSignalPdfItems(eng: WiringEngineeringSnapshot, contentW: number, ctx: PdfContext, isCompact: boolean): {
  items: PdfEngElement[]
  height: number
} {
  const { fontRegular, fontBold } = ctx
  const sz = isCompact ? 5.6 : 6.7
  const hintSz = isCompact ? 5.2 : 6.1
  const lh = isCompact ? 7.1 : 8.4
  const hintLh = isCompact ? 6.5 : 7.6
  const cellRowH = isCompact ? 17 : 20.5
  const items: PdfEngElement[] = []

  items.push({ kind: 'subtitle', text: 'Processor capacity check' })
  items.push({
    kind: 'lines',
    lines: wrapTextLines(
      fontBold,
      `Active: ${eng.processorModel} · ${eng.refreshRateHz} Hz / ${eng.bitDepth}-bit (Eff. ${formatCompactNumber(eng.effectivePixelsPerPort)} px/port)`,
      sz,
      contentW,
    ),
    bold: false,
    size: sz,
    lineH: lh,
    color: [0.06, 0.08, 0.1],
  })
  if (eng.rigUnitCount && eng.rigUnitCount > 1) {
    items.push({
      kind: 'lines',
      lines: wrapTextLines(
        fontRegular,
        `Multi-processor rig (${eng.rigUnitCount} controllers): Combined ${formatCompactNumber(eng.rigCombinedMaxPixels ?? 0)} px across ${eng.rigCombinedActivePorts ?? 0} active ports.`,
        hintSz,
        contentW,
      ),
      size: hintSz,
      lineH: hintLh,
      color: [0.16, 0.22, 0.28],
    })
  }
  const specSummary = [
    eng.portSummary ?? '',
    eng.canvasCapacity ? `Canvas: ${eng.canvasCapacity}` : '',
    eng.minInputPx ? `Min input: ${eng.minInputPx}` : '',
  ]
    .filter(Boolean)
    .join(' · ')
  if (specSummary) {
    items.push({
      kind: 'lines',
      lines: wrapTextLines(fontRegular, specSummary, hintSz, contentW),
      size: hintSz,
      lineH: hintLh,
      color: [0.22, 0.28, 0.34],
    })
  }
  items.push({
    kind: 'grid',
    cols: 4,
    cells: [
      { label: 'Total pixel capacity', value: formatCompactNumber(eng.maximumPixels) },
      { label: 'Pixels / port', value: formatCompactNumber(eng.maximumPixelsPerPort) },
      { label: 'Output ports', value: String(eng.outputPorts) },
      { label: 'Spare ports', value: String(eng.sparePorts) },
      { label: 'Pixel load', value: formatCompactNumber(eng.pixelLoad) },
      { label: 'Utilization', value: `${eng.utilizationPct.toFixed(1)}%` },
      { label: 'Ports required', value: String(eng.portsRequired) },
      { label: 'Active ports', value: String(eng.activePorts) },
    ],
    rowH: cellRowH,
    labelSize: isCompact ? 4.8 : 5.6,
    valSize: isCompact ? 6.0 : 7.0,
  })
  if (eng.processorWarnings.length > 0) {
    items.push({
      kind: 'lines',
      lines: wrapTextLines(fontBold, eng.processorWarnings.join(' '), hintSz, contentW),
      bold: true,
      size: hintSz,
      lineH: hintLh,
      color: [0.62, 0.24, 0.04],
    })
  }
  if (eng.processorNotices.length > 0) {
    items.push({
      kind: 'lines',
      lines: wrapTextLines(fontRegular, eng.processorNotices.join(' '), hintSz, contentW),
      size: hintSz,
      lineH: hintLh,
      color: [0.24, 0.31, 0.37],
    })
  }
  items.push({
    kind: 'lines',
    lines: wrapTextLines(fontRegular, eng.processorNote, hintSz, contentW),
    size: hintSz,
    lineH: hintLh,
    color: [0.32, 0.38, 0.44],
  })

  items.push({ kind: 'spacer', h: 3 })
  items.push({ kind: 'subtitle', text: 'Processor port plan' })
  if (eng.portPlanStatus === 'blocked') {
    const blockedMsg = `Not enough active ports for the required chains. Required chains: ${eng.requiredChains} · Available active ports: ${eng.availableActivePorts}. ${eng.portPlanWarnings.join(' ')}`
    items.push({
      kind: 'lines',
      lines: wrapTextLines(fontBold, blockedMsg, hintSz, contentW),
      bold: true,
      size: hintSz,
      lineH: hintLh,
      color: [0.62, 0.24, 0.04],
    })
  } else {
    const assignStr =
      eng.portAssignments.length > 0
        ? eng.portAssignments.map((a) => `Ch ${a.chain} -> P${a.port}`).join(', ')
        : `Chains: ${eng.requiredChains} / Active ports: ${eng.availableActivePorts}`
    const fullStr = eng.portSparePorts.length > 0 ? `${assignStr} · Spare ports: ${eng.portSparePorts.join(', ')}` : assignStr
    items.push({
      kind: 'lines',
      lines: wrapTextLines(fontRegular, fullStr, hintSz, contentW),
      size: hintSz,
      lineH: hintLh,
      color: [0.08, 0.12, 0.16],
    })
  }
  if (eng.routedPortSummary && eng.routedPortSummary.length > 0) {
    const routedText =
      'Routed ports: ' +
      eng.routedPortSummary
        .map((p) => `${p.processorIndex && (eng.rigUnitCount ?? 1) > 1 ? `P${p.processorIndex}.` : 'P'}${p.portNumber}: ${p.panelCount} (${formatCompactNumber(p.pixels)} px)`)
        .join(' · ')
    items.push({
      kind: 'lines',
      lines: wrapTextLines(fontRegular, routedText, hintSz, contentW),
      size: hintSz,
      lineH: hintLh,
      color: [0.22, 0.28, 0.34],
    })
  }
  if (eng.signalWarnings.length > 0) {
    items.push({
      kind: 'lines',
      lines: wrapTextLines(fontBold, eng.signalWarnings.join(' '), hintSz, contentW),
      bold: true,
      size: hintSz,
      lineH: hintLh,
      color: [0.62, 0.24, 0.04],
    })
  }

  items.push({ kind: 'spacer', h: 3 })
  items.push({ kind: 'subtitle', text: 'Cable plan' })
  items.push({
    kind: 'grid',
    cols: 4,
    cells: [
      { label: 'Data cables', value: String(eng.dataCables) },
      { label: 'Power cables', value: String(eng.powerCables) },
      { label: 'Data length', value: `${eng.dataLengthM.toFixed(1)} m` },
      { label: 'Power length', value: `${eng.powerLengthM.toFixed(1)} m` },
    ],
    rowH: cellRowH,
    labelSize: isCompact ? 4.8 : 5.6,
    valSize: isCompact ? 6.0 : 7.0,
  })
  items.push({
    kind: 'lines',
    lines: wrapTextLines(fontRegular, eng.cableNote, hintSz, contentW),
    size: hintSz,
    lineH: hintLh,
    color: [0.32, 0.38, 0.44],
  })

  return { items, height: measurePdfEngItemsHeight(items, isCompact) }
}

function buildElectricalPdfItems(eng: WiringEngineeringSnapshot, contentW: number, ctx: PdfContext, isCompact: boolean): {
  items: PdfEngElement[]
  height: number
} {
  const { fontRegular } = ctx
  const hintSz = isCompact ? 5.2 : 6.1
  const hintLh = isCompact ? 6.5 : 7.6
  const cellRowH = isCompact ? 17 : 20.5
  const items: PdfEngElement[] = []

  items.push({
    kind: 'grid',
    cols: 4,
    cells: [
      { label: 'Power basis', value: eng.powerBasisLabel },
      { label: 'Max W', value: String(eng.powerMaxW) },
      { label: 'Circuit A', value: String(eng.circuitAmps) },
      { label: 'Utilization %', value: String(eng.circuitUtilizationPct) },
    ],
    rowH: cellRowH,
    labelSize: isCompact ? 4.8 : 5.6,
    valSize: isCompact ? 6.0 : 7.0,
  })

  items.push({ kind: 'spacer', h: 3 })
  items.push({ kind: 'subtitle', text: 'Power and load plan' })
  if (eng.powerStatus === 'planning') {
    items.push({
      kind: 'grid',
      cols: 4,
      cells: [
        { label: 'Maximum', value: `${eng.powerMaximumW ?? 0} W` },
        { label: 'Typical', value: `${eng.powerTypicalW ?? '-'} W` },
        { label: 'Planned max', value: `${eng.powerPlannedMaxW ?? 0} W` },
        { label: 'Current', value: `${(eng.powerCurrentA ?? 0).toFixed(1)} A` },
      ],
      rowH: cellRowH,
      labelSize: isCompact ? 4.8 : 5.6,
      valSize: isCompact ? 6.0 : 7.0,
    })
  } else {
    items.push({
      kind: 'lines',
      lines: wrapTextLines(
        fontRegular,
        eng.powerWarnings.join(' ') || 'Power measurement basis or confidence is not confirmed.',
        hintSz,
        contentW,
      ),
      size: hintSz,
      lineH: hintLh,
      color: [0.22, 0.28, 0.34],
    })
  }
  items.push({
    kind: 'lines',
    lines: wrapTextLines(fontRegular, eng.powerNote, hintSz, contentW),
    size: hintSz,
    lineH: hintLh,
    color: [0.32, 0.38, 0.44],
  })

  if (eng.circuitEstimate) {
    items.push({ kind: 'spacer', h: 3 })
    items.push({ kind: 'subtitle', text: 'Circuit grouping estimate' })
    items.push({
      kind: 'grid',
      cols: 3,
      cells: [
        { label: 'Circuits', value: String(eng.circuitEstimate.circuitsRequired) },
        { label: 'Current / circuit', value: `${eng.circuitEstimate.currentPerCircuitA.toFixed(1)} A` },
        { label: 'Basis', value: eng.circuitEstimate.basisLabel },
      ],
      rowH: cellRowH,
      labelSize: isCompact ? 4.8 : 5.6,
      valSize: isCompact ? 6.0 : 7.0,
    })
    items.push({
      kind: 'lines',
      lines: wrapTextLines(fontRegular, eng.circuitEstimate.note, hintSz, contentW),
      size: hintSz,
      lineH: hintLh,
      color: [0.32, 0.38, 0.44],
    })
  }

  items.push({ kind: 'spacer', h: 3 })
  items.push({ kind: 'subtitle', text: 'Support and load plan' })
  if (eng.supportStatus === 'planning') {
    items.push({
      kind: 'grid',
      cols: 2,
      cells: [
        { label: 'Display weight', value: `${(eng.displayWeightKg ?? 0).toFixed(1)} kg` },
        { label: 'Design weight', value: `${(eng.designWeightKg ?? 0).toFixed(1)} kg` },
      ],
      rowH: cellRowH,
      labelSize: isCompact ? 4.8 : 5.6,
      valSize: isCompact ? 6.0 : 7.0,
    })
  } else {
    items.push({
      kind: 'lines',
      lines: wrapTextLines(
        fontRegular,
        eng.supportWarnings.join(' ') || 'Support values or confidence are not confirmed.',
        hintSz,
        contentW,
      ),
      size: hintSz,
      lineH: hintLh,
      color: [0.22, 0.28, 0.34],
    })
  }
  items.push({
    kind: 'lines',
    lines: wrapTextLines(fontRegular, eng.supportNote, hintSz, contentW),
    size: hintSz,
    lineH: hintLh,
    color: [0.32, 0.38, 0.44],
  })

  return { items, height: measurePdfEngItemsHeight(items, isCompact) }
}

function measurePdfEngItemsHeight(items: PdfEngElement[], isCompact: boolean): number {
  const headerH = isCompact ? 15 : 18
  const padBottom = isCompact ? 5 : 7
  const subTitleH = isCompact ? 8.5 : 10
  let total = headerH + padBottom
  for (const item of items) {
    if (item.kind === 'subtitle') total += subTitleH
    else if (item.kind === 'lines') total += item.lines.length * item.lineH + 1.5
    else if (item.kind === 'grid') total += Math.ceil(item.cells.length / item.cols) * item.rowH + 3
    else if (item.kind === 'spacer') total += item.h
  }
  return total
}

function drawPdfEngCard(
  pdfPage: PDFPage,
  ctx: PdfContext,
  title: string,
  badgeText: string | undefined,
  items: PdfEngElement[],
  x: number,
  bottomY: number,
  width: number,
  height: number,
  isCompact: boolean,
) {
  const { rgb, fontRegular, fontBold } = ctx
  const pad = isCompact ? 6 : 8
  const topY = bottomY + height

  pdfPage.drawRectangle({
    x,
    y: bottomY,
    width,
    height,
    color: rgb(0.945, 0.957, 0.969),
    borderColor: rgb(0.56, 0.61, 0.65),
    borderWidth: 0.85,
  })

  const headSize = isCompact ? 5.8 : 7.0
  const headY = topY - (isCompact ? 10 : 12)
  pdfPage.drawText(safePdfText(fontBold, title.toUpperCase()), {
    x: x + pad,
    y: headY,
    size: headSize,
    font: fontBold,
    color: rgb(0.05, 0.14, 0.22),
  })
  if (badgeText) {
    const safeBadge = safePdfText(fontBold, badgeText)
    const bw = fontBold.widthOfTextAtSize(safeBadge, isCompact ? 5.2 : 6.0)
    pdfPage.drawText(safeBadge, {
      x: x + width - pad - bw,
      y: headY,
      size: isCompact ? 5.2 : 6.0,
      font: fontBold,
      color: rgb(0.12, 0.26, 0.38),
    })
  }
  const dividerY = topY - (isCompact ? 13 : 16)
  pdfPage.drawLine({
    start: { x: x + pad, y: dividerY },
    end: { x: x + width - pad, y: dividerY },
    thickness: 0.6,
    color: rgb(0.68, 0.72, 0.76),
  })

  let cursorY = dividerY - (isCompact ? 7.5 : 9.5)
  const contentW = width - pad * 2
  const minY = bottomY + 3

  for (const item of items) {
    if (cursorY < minY) break
    if (item.kind === 'spacer') {
      cursorY -= item.h
      continue
    }
    if (item.kind === 'subtitle') {
      pdfPage.drawText(safePdfText(fontBold, item.text.toUpperCase()), {
        x: x + pad,
        y: cursorY,
        size: isCompact ? 5.2 : 6.1,
        font: fontBold,
        color: rgb(0.16, 0.25, 0.33),
      })
      cursorY -= isCompact ? 8.5 : 10
      continue
    }
    if (item.kind === 'lines') {
      const f = item.bold ? fontBold : fontRegular
      const [r, g, b] = item.color
      for (const line of item.lines) {
        if (cursorY < minY) break
        pdfPage.drawText(line, { x: x + pad, y: cursorY, size: item.size, font: f, color: rgb(r, g, b) })
        cursorY -= item.lineH
      }
      cursorY -= 1.5
      continue
    }
    if (item.kind === 'grid') {
      const rowsCount = Math.ceil(item.cells.length / item.cols)
      const gap = 3
      const cellW = (contentW - gap * (item.cols - 1)) / item.cols
      const blockTop = cursorY + (isCompact ? 4 : 5)
      for (let i = 0; i < item.cells.length; i += 1) {
        const colIdx = i % item.cols
        const rowIdx = Math.floor(i / item.cols)
        const cx = x + pad + colIdx * (cellW + gap)
        const cy = blockTop - (rowIdx + 1) * item.rowH + 2
        if (cy < minY) continue
        pdfPage.drawRectangle({
          x: cx,
          y: cy,
          width: cellW,
          height: item.rowH - 2,
          color: rgb(1, 1, 1),
          borderColor: rgb(0.79, 0.83, 0.86),
          borderWidth: 0.5,
        })
        const cell = item.cells[i]
        pdfPage.drawText(safePdfText(fontRegular, cell.label), {
          x: cx + 3,
          y: cy + item.rowH - (isCompact ? 7.8 : 9),
          size: item.labelSize,
          font: fontRegular,
          color: rgb(0.32, 0.38, 0.44),
        })
        pdfPage.drawText(safePdfText(fontBold, cell.value), {
          x: cx + 3,
          y: cy + (isCompact ? 3 : 3.5),
          size: item.valSize,
          font: fontBold,
          color: rgb(0.05, 0.07, 0.09),
        })
      }
      cursorY -= rowsCount * item.rowH + 3
    }
  }
}

async function drawScreenSpecPdfPage(
  pdfPage: PDFPage,
  ctx: PdfContext,
  page: ScreenSpecDrawingPage,
  savedMasks: DocumentMaskAsset[],
  x: number,
  bottomY: number,
  width: number,
  topY: number,
) {
  const { rgb, fontRegular } = ctx
  const eng = page.showEngineeringPanel ? page.engineeringPanel : undefined

  let visBottom: number
  if (eng) {
    const isCompact = width < 720
    const colGap = 8
    const bandW = width - 16
    const leftW = Math.round(bandW * 0.43)
    const rightW = bandW - leftW - colGap
    const leftX = x + 8
    const rightX = leftX + leftW + colGap
    const pad = isCompact ? 6 : 8

    const specRowH = 11.2
    const specH = page.showSpecBox && page.specRows.length > 0 ? page.specRows.length * specRowH + 14 : 0
    const electrical = buildElectricalPdfItems(eng, leftW - pad * 2, ctx, isCompact)
    const signal = buildSignalPdfItems(eng, rightW - pad * 2, ctx, isCompact)

    const leftTotalH = (specH > 0 ? specH + 5 : 0) + electrical.height
    const maxBandH = Math.max(150, (topY - bottomY) * 0.5)
    const bandH = Math.min(maxBandH, Math.max(leftTotalH, signal.height))
    const bandBottomY = bottomY + 8

    const elecBoxH = specH > 0 ? Math.max(90, bandH - specH - 5) : bandH
    if (specH > 0) {
      drawSpecBox(pdfPage, ctx, page.specRows, leftX, bandBottomY + elecBoxH + 5, leftW, true)
    }
    drawPdfEngCard(
      pdfPage,
      ctx,
      '3 · Electrical & rigging estimate — Power, circuits & load',
      undefined,
      electrical.items,
      leftX,
      bandBottomY,
      leftW,
      elecBoxH,
      isCompact,
    )
    drawPdfEngCard(
      pdfPage,
      ctx,
      '2 · Signal & processor plan — Ports, capacity & cabling',
      `Confidence: ${eng.confidence}`,
      signal.items,
      rightX,
      bandBottomY,
      rightW,
      bandH,
      isCompact,
    )
    visBottom = bandBottomY + bandH + 10
  } else {
    const specH = page.showSpecBox && page.specRows.length > 0 ? page.specRows.length * 14.5 + 18 : 0
    if (specH > 0) {
      drawSpecBox(pdfPage, ctx, page.specRows, x + 8, bottomY + 8, width * 0.62)
    }
    visBottom = bottomY + (specH > 0 ? specH + 18 : 10)
  }

  const visHeight = Math.max(80, topY - visBottom - 8)
  const visX = x + 10
  const visWidth = width - 20

  const slots = page.slots
  if (slots.length === 0) return

  const gap = Math.max(6, page.alignment.gapMm * 1.4)
  let cols = 1
  if (page.layoutPreset === 'side-by-side' || page.layoutPreset === 'grid-2x2') cols = 2
  else if (page.layoutPreset === 'three-across') cols = 3
  const rows = Math.max(1, Math.ceil(slots.length / cols))
  const cellW = (visWidth - gap * (cols - 1)) / cols
  const cellH = (visHeight - gap * (rows - 1)) / rows

  for (let i = 0; i < slots.length; i += 1) {
    const slot = slots[i]
    const colIdx = i % cols
    const rowIdx = Math.floor(i / cols)
    const cellX = visX + colIdx * (cellW + gap)
    const cellBottom = visBottom + (rows - 1 - rowIdx) * (cellH + gap)

    const mode = slot.maskDisplayMode ?? 'original'
    const maskUrl = resolveSlotMaskImageUrl(slot, savedMasks)
    const showSideBySide = mode === 'side-by-side' && Boolean(maskUrl)
    const showMaskedOnly = mode === 'masked-only' && Boolean(maskUrl)
    const mainW = showSideBySide ? (cellW - gap) / 2 : cellW

    let mainSrc = showMaskedOnly && maskUrl ? maskUrl : slot.imageDataUrl
    if (!mainSrc && slot.columns && slot.rows) {
      mainSrc = (await rasterizeSlotToPngDataUrl(slot)) ?? undefined
    }
    const mainImg = mainSrc ? await embedImageFromDataUrl(ctx, mainSrc) : null
    if (mainImg) {
      drawFittedImage(pdfPage, mainImg, cellX, cellBottom, mainW, cellH, page.alignment.hAlign, page.alignment.vAlign)
    } else {
      pdfPage.drawRectangle({
        x: cellX,
        y: cellBottom,
        width: mainW,
        height: cellH,
        borderColor: rgb(0.7, 0.75, 0.8),
        borderWidth: 0.8,
      })
      drawCenteredText(pdfPage, fontRegular, slot.label, cellX + mainW / 2, cellBottom + cellH / 2, 10, rgb(0.3, 0.35, 0.4))
    }

    if (showSideBySide && maskUrl) {
      const cutX = cellX + mainW + gap
      const cutImg = await embedImageFromDataUrl(ctx, maskUrl)
      if (cutImg) {
        drawFittedImage(pdfPage, cutImg, cutX, cellBottom, mainW, cellH, 'center', page.alignment.vAlign)
      }
    }
  }
}

async function drawOverviewPdfPage(
  pdfPage: PDFPage,
  ctx: PdfContext,
  page: OverviewDrawingPage,
  x: number,
  bottomY: number,
  width: number,
  topY: number,
) {
  const { rgb, fontRegular } = ctx
  const specRows: Array<{ label: string; value: string }> = []
  if (page.caption.trim()) specRows.push({ label: 'OVERVIEW', value: page.caption.trim() })
  if (page.notes.trim()) specRows.push({ label: 'NOTES', value: page.notes.trim() })
  const specH = specRows.length > 0 ? specRows.length * 14.5 + 18 : 0
  if (specH > 0) drawSpecBox(pdfPage, ctx, specRows, x + 8, bottomY + 8, width * 0.62)

  const areaBottom = bottomY + (specH > 0 ? specH + 18 : 10)
  const areaH = Math.max(80, topY - areaBottom - 8)
  const img = page.imageDataUrl ? await embedImageFromDataUrl(ctx, page.imageDataUrl) : null
  if (img) {
    drawFittedImage(pdfPage, img, x + 10, areaBottom, width - 20, areaH, 'center', page.vAlign)
  } else {
    pdfPage.drawRectangle({
      x: x + 16,
      y: areaBottom + 16,
      width: width - 32,
      height: areaH - 32,
      borderColor: rgb(0.75, 0.78, 0.82),
      borderWidth: 0.9,
    })
    drawCenteredText(
      pdfPage,
      fontRegular,
      page.sourceLabel || 'Overview drawing',
      x + width / 2,
      areaBottom + areaH / 2,
      11,
      rgb(0.35, 0.4, 0.45),
    )
  }
}

function drawMediaDeliveryPdfPage(
  pdfPage: PDFPage,
  ctx: PdfContext,
  page: MediaDeliveryDrawingPage,
  x: number,
  bottomY: number,
  width: number,
  topY: number,
) {
  const { rgb, fontRegular, fontBold } = ctx
  const padX = 18
  const boxX = x + padX
  const boxW = width - padX * 2
  const fontSize = 10
  const lineH = 14
  const labelW = 190
  const valMaxW = boxW - labelW - 44

  const wrappedRows = page.rows.map((row) => ({
    label: row.label,
    lines: wrapTextLines(fontRegular, row.value, fontSize, valMaxW),
  }))

  const totalContentLines = wrappedRows.reduce((sum, r) => sum + Math.max(1, r.lines.length), 0)
  const boxH = Math.min(topY - bottomY - 96, totalContentLines * lineH + page.rows.length * 4 + 26)
  const boxTop = topY - 14
  const boxBottom = boxTop - boxH

  pdfPage.drawRectangle({
    x: boxX,
    y: boxBottom,
    width: boxW,
    height: boxH,
    color: rgb(0.906, 0.918, 0.929),
    borderColor: rgb(0.37, 0.45, 0.55),
    borderWidth: 1,
  })

  let y = boxTop - 20
  for (const row of wrappedRows) {
    if (y < boxBottom + 10) break
    pdfPage.drawText(safePdfText(fontRegular, row.label), { x: boxX + 14, y, size: fontSize, font: fontRegular, color: rgb(0.06, 0.08, 0.1) })
    pdfPage.drawText(':', { x: boxX + 14 + labelW, y, size: fontSize, font: fontRegular, color: rgb(0.06, 0.08, 0.1) })
    for (const line of row.lines) {
      if (y < boxBottom + 8) break
      const isUrl = /https?:\/\//i.test(line)
      pdfPage.drawText(line, {
        x: boxX + 26 + labelW,
        y,
        size: fontSize,
        font: fontRegular,
        color: isUrl ? rgb(0.11, 0.31, 0.85) : rgb(0.06, 0.08, 0.1),
      })
      y -= lineH
    }
    y -= 4
  }

  let footerY = boxBottom - 20
  if (page.validationPrefix.trim() || page.validationEmail.trim()) {
    const valText = `${page.validationPrefix} ${page.validationEmail}`.trim()
    drawCenteredText(pdfPage, fontBold, valText, x + width / 2, footerY, 9.5, rgb(0.7, 0.14, 0.1))
    footerY -= 20
  }
  for (const warn of page.warningLines) {
    if (footerY < bottomY + 10) break
    drawCenteredText(pdfPage, fontBold, warn, x + width / 2, footerY, 9.2, rgb(0.85, 0.42, 0.08))
    footerY -= 14
  }
}

function drawEngineeringNotesPdfPage(
  pdfPage: PDFPage,
  ctx: PdfContext,
  page: EngineeringNotesDrawingPage,
  x: number,
  bottomY: number,
  width: number,
  topY: number,
) {
  const { rgb, fontRegular, fontBold } = ctx
  const padX = 16
  const boxW = width - padX * 2
  const blocks = [
    { heading: page.heading || 'Engineering summary', body: page.summary || 'No summary added.' },
    { heading: 'Power, rigging & signal planning notes', body: page.notes || 'No engineering notes added.' },
  ]
  let cursorTop = topY - 14
  for (const block of blocks) {
    const lines = wrapTextLines(fontRegular, block.body, 10, boxW - 28)
    const blockH = Math.max(70, Math.min(cursorTop - bottomY - 16, 36 + lines.length * 14))
    const blockBottom = cursorTop - blockH
    pdfPage.drawRectangle({
      x: x + padX,
      y: blockBottom,
      width: boxW,
      height: blockH,
      color: rgb(0.95, 0.96, 0.97),
      borderColor: rgb(0.68, 0.72, 0.76),
      borderWidth: 0.9,
    })
    pdfPage.drawText(safePdfText(fontBold, block.heading.toUpperCase()), {
      x: x + padX + 14,
      y: cursorTop - 18,
      size: 10.5,
      font: fontBold,
      color: rgb(0.12, 0.18, 0.22),
    })
    let lineY = cursorTop - 36
    for (const line of lines) {
      if (lineY < blockBottom + 10) break
      pdfPage.drawText(line, { x: x + padX + 14, y: lineY, size: 10, font: fontRegular, color: rgb(0.09, 0.13, 0.17) })
      lineY -= 14
    }
    cursorTop = blockBottom - 14
  }
}

export async function buildDrawingPackPdfBytes(
  pack: ProjectDrawingPack,
  savedMasks: DocumentMaskAsset[] = [],
): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib')
  const pdfDoc = await PDFDocument.create()
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica)
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold)
  const ctx: PdfContext = { pdfDoc, fontRegular, fontBold, rgb, imageCache: new Map() }

  const [pageW, pageH] = PAGE_DIMENSIONS[pack.pageSize]
  const margin = 16
  const innerX = margin + 8
  const innerBottom = margin + 8
  const innerW = pageW - (margin + 8) * 2
  const innerH = pageH - (margin + 8) * 2
  const tbWidth = innerW * 0.155
  const gap = 10
  const mainW = innerW - tbWidth - gap
  const tbX = innerX + mainW + gap

  const embeddedLogo = pack.titleBlock.logoDataUrl
    ? await embedImageFromDataUrl(ctx, pack.titleBlock.logoDataUrl)
    : null

  const pagesToExport = getExportablePages(pack)
  const effectivePages = pagesToExport.length > 0 ? pagesToExport : pack.pages.slice(0, 1)

  for (const page of effectivePages) {
    const pdfPage = pdfDoc.addPage([pageW, pageH])
    pdfPage.drawRectangle({
      x: margin,
      y: margin,
      width: pageW - margin * 2,
      height: pageH - margin * 2,
      borderColor: rgb(0.58, 0.62, 0.66),
      borderWidth: 1.2,
    })

    drawTitleBlock(pdfPage, ctx, pack, page, tbX, innerBottom, tbWidth, innerH, embeddedLogo)

    const bannerH = page.kind === 'media-delivery' ? 50 : 42
    const bannerBottom = innerBottom + innerH - bannerH
    pdfPage.drawRectangle({
      x: innerX,
      y: bannerBottom,
      width: mainW,
      height: bannerH,
      color: rgb(0.925, 0.937, 0.949),
      borderColor: rgb(0.58, 0.62, 0.66),
      borderWidth: 0.9,
    })

    if (page.kind === 'media-delivery') {
      drawCenteredText(pdfPage, fontBold, page.headerTitleLine1, innerX + mainW / 2, bannerBottom + 30, 13, rgb(0.05, 0.06, 0.08))
      drawCenteredText(pdfPage, fontBold, page.headerTitleLine2, innerX + mainW / 2, bannerBottom + 13, 13, rgb(0.05, 0.06, 0.08))
    } else {
      const sheetTitle = page.sheetTitleOverride.trim() || pack.titleBlock.defaultSheetTitle || pack.titleBlock.projectName || 'UNTITLED SHEET'
      drawCenteredText(pdfPage, fontRegular, sheetTitle, innerX + mainW / 2, bannerBottom + 14, 22, rgb(0.05, 0.06, 0.08))
    }

    if (page.kind === 'overview') {
      await drawOverviewPdfPage(pdfPage, ctx, page, innerX, innerBottom, mainW, bannerBottom)
    } else if (page.kind === 'screen-spec') {
      await drawScreenSpecPdfPage(pdfPage, ctx, page, savedMasks, innerX, innerBottom, mainW, bannerBottom)
    } else if (page.kind === 'media-delivery') {
      drawMediaDeliveryPdfPage(pdfPage, ctx, page, innerX, innerBottom, mainW, bannerBottom)
    } else {
      drawEngineeringNotesPdfPage(pdfPage, ctx, page, innerX, innerBottom, mainW, bannerBottom)
    }
  }

  return pdfDoc.save()
}

export async function exportDrawingPackToPdf(
  pack: ProjectDrawingPack,
  savedMasks: DocumentMaskAsset[] = [],
): Promise<string> {
  const bytes = await buildDrawingPackPdfBytes(pack, savedMasks)
  const filename = getSuggestedPdfFilename(pack)
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  const blob = new Blob([copy.buffer], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
  return filename
}

import type { MaskShape } from '../../domain/mask/mask-model'

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Failed to load screen image'))
    img.src = src
  })
}

function drawProceduralGrid(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  columns: number,
  rows: number,
  disabledPanels: string[],
  label: string,
) {
  const disabled = new Set(disabledPanels)
  const cellW = w / Math.max(1, columns)
  const cellH = h / Math.max(1, rows)
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < columns; c += 1) {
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
  ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.44, 0, Math.PI * 2)
  ctx.stroke()
  if (label) {
    const fontPx = Math.max(18, Math.min(44, Math.round(w / 16)))
    ctx.font = `700 ${fontPx}px Segoe UI, Arial, sans-serif`
    const tw = ctx.measureText(label).width
    ctx.fillStyle = 'rgba(255,255,255,0.9)'
    ctx.fillRect(w / 2 - tw / 2 - 14, h / 2 - fontPx * 0.75, tw + 28, fontPx * 1.45)
    ctx.fillStyle = '#11161c'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, w / 2, h / 2)
  }
}

export function traceMaskShapeCanvas(ctx: CanvasRenderingContext2D, shape: MaskShape, w: number, h: number): void {
  if (shape.kind === 'polygon') {
    if (!shape.closed || shape.points.length < 3) return
    shape.points.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x * w, pt.y * h)
      else ctx.lineTo(pt.x * w, pt.y * h)
    })
    ctx.closePath()
    return
  }
  if (shape.kind === 'rect') {
    ctx.rect(shape.x * w, shape.y * h, shape.width * w, shape.height * h)
    return
  }
  ctx.ellipse(
    shape.cx * w,
    shape.cy * h,
    Math.max(1, Math.abs(shape.rx) * w),
    Math.max(1, Math.abs(shape.ry) * h),
    0,
    0,
    Math.PI * 2,
  )
}

export function buildShapeSvgPath(shape: MaskShape, w: number, h: number): string {
  if (shape.kind === 'polygon') {
    if (shape.points.length === 0) return ''
    const cmds = shape.points.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${(pt.x * w).toFixed(2)} ${(pt.y * h).toFixed(2)}`)
    return shape.closed ? `${cmds.join(' ')} Z` : cmds.join(' ')
  }
  if (shape.kind === 'rect') {
    const x = Math.min(shape.x, shape.x + shape.width) * w
    const y = Math.min(shape.y, shape.y + shape.height) * h
    const rw = Math.abs(shape.width) * w
    const rh = Math.abs(shape.height) * h
    return `M ${x.toFixed(2)} ${y.toFixed(2)} H ${(x + rw).toFixed(2)} V ${(y + rh).toFixed(2)} H ${x.toFixed(2)} Z`
  }
  const cx = shape.cx * w
  const cy = shape.cy * h
  const rx = Math.max(0.5, Math.abs(shape.rx) * w)
  const ry = Math.max(0.5, Math.abs(shape.ry) * h)
  return `M ${(cx - rx).toFixed(2)} ${cy.toFixed(2)} A ${rx.toFixed(2)} ${ry.toFixed(2)} 0 1 0 ${(cx + rx).toFixed(2)} ${cy.toFixed(2)} A ${rx.toFixed(2)} ${ry.toFixed(2)} 0 1 0 ${(cx - rx).toFixed(2)} ${cy.toFixed(2)} Z`
}

export function buildInverseOverlaySvgPath(shapes: MaskShape[], w: number, h: number): string {
  const outer = `M 0 0 H ${w} V ${h} H 0 Z`
  const filledInner = shapes
    .filter((s) => s.filled && (s.kind !== 'polygon' || (s.closed && s.points.length >= 3)))
    .map((s) => buildShapeSvgPath(s, w, h))
    .filter(Boolean)
  if (filledInner.length === 0) return ''
  return `${outer} ${filledInner.join(' ')}`
}

function buildFallbackSvgDataUrl(
  w: number,
  h: number,
  shapes: MaskShape[],
  maskColor: string,
  invertMask: boolean,
): string {
  const fillPath = invertMask
    ? shapes
        .filter((s) => s.filled)
        .map((s) => `<path d="${buildShapeSvgPath(s, w, h)}" fill="${s.fillColor || maskColor}"/>`)
        .join('')
    : (() => {
        const d = buildInverseOverlaySvgPath(shapes, w, h)
        return d ? `<path d="${d}" fill="${maskColor}" fill-rule="evenodd"/>` : ''
      })()
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#2b5d82"/>${fillPath}</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

export async function renderMaskedScreenToDataUrl(params: {
  imageDataUrl?: string
  columns?: number
  rows?: number
  widthPx?: number
  heightPx?: number
  disabledPanels?: string[]
  label?: string
  shapes: MaskShape[]
  maskColor: string
  invertMask: boolean
}): Promise<string> {
  const baseW = Math.max(240, Math.min(2000, params.widthPx ?? (params.columns ?? 12) * 100))
  const aspect =
    params.widthPx && params.heightPx
      ? params.heightPx / Math.max(1, params.widthPx)
      : params.rows && params.columns
        ? params.rows / Math.max(1, params.columns)
        : 0.5625
  const baseH = Math.max(160, Math.min(2000, Math.round(baseW * aspect)))

  if (typeof document === 'undefined') {
    return buildFallbackSvgDataUrl(baseW, baseH, params.shapes, params.maskColor, params.invertMask)
  }

  let loadedImg: HTMLImageElement | null = null
  if (params.imageDataUrl) {
    try {
      loadedImg = await loadImage(params.imageDataUrl)
    } catch {
      loadedImg = null
    }
  }

  const w = loadedImg ? Math.max(1, Math.min(2400, loadedImg.naturalWidth || baseW)) : baseW
  const h = loadedImg ? Math.max(1, Math.min(2400, loadedImg.naturalHeight || baseH)) : baseH

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    return buildFallbackSvgDataUrl(w, h, params.shapes, params.maskColor, params.invertMask)
  }

  if (loadedImg) {
    ctx.drawImage(loadedImg, 0, 0, w, h)
  } else {
    drawProceduralGrid(
      ctx,
      w,
      h,
      params.columns ?? 12,
      params.rows ?? 6,
      params.disabledPanels ?? [],
      params.label ?? 'Screen',
    )
  }

  const filledShapes = params.shapes.filter(
    (s) => s.filled && (s.kind !== 'polygon' || (s.closed && s.points.length >= 3)),
  )

  if (filledShapes.length > 0) {
    if (params.invertMask) {
      for (const shape of filledShapes) {
        ctx.beginPath()
        traceMaskShapeCanvas(ctx, shape, w, h)
        ctx.fillStyle = shape.fillColor || params.maskColor
        ctx.fill()
      }
    } else {
      ctx.beginPath()
      ctx.rect(0, 0, w, h)
      for (const shape of filledShapes) {
        traceMaskShapeCanvas(ctx, shape, w, h)
      }
      ctx.fillStyle = params.maskColor
      ctx.fill('evenodd')
    }
  }

  try {
    return canvas.toDataURL('image/png')
  } catch {
    return buildFallbackSvgDataUrl(w, h, params.shapes, params.maskColor, params.invertMask)
  }
}

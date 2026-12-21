import type { PixelMapSettings, ProjectDocument, ProjectScreen } from '../project/project-commands'
import type { WiringEngineeringSnapshot } from './wiring-engineering-types'

export type DrawingPageSize = 'a3-landscape' | 'a4-landscape'

export type BrandingPreset = 'custom' | 'mediapro'

export type TitleBlockConfig = {
  brandingPreset: BrandingPreset
  companyName: string
  companySubtitle: string
  addressLines: string[]
  logoDataUrl?: string
  copyrightTitle: string
  copyrightText: string
  notificationTitle: string
  notificationText: string
  jobNo: string
  projectName: string
  projectDate: string
  venue: string
  sales: string
  client: string
  defaultSheetTitle: string
  issueDate: string
  unit: string
  drawnBy: string
  designer: string
  version: string
  fileName: string
}

export type SpecTableRow = {
  id: string
  label: string
  value: string
}

export type ScreenLayoutPreset =
  | 'single'
  | 'side-by-side'
  | 'stacked'
  | 'three-across'
  | 'grid-2x2'

export type SlotAlignment = {
  fit: 'contain' | 'match-height'
  hAlign: 'left' | 'center' | 'right'
  vAlign: 'top' | 'center' | 'bottom'
  gapMm: number
}

export type SlotMaskDisplayMode = 'original' | 'side-by-side' | 'masked-only'

export type ScreenSlotSourceType =
  | 'sent-pixel-map'
  | 'advanced-wiring'
  | 'saved-canvas'
  | 'saved-stage'
  | 'project-screen'
  | 'upload'

export type ScreenVisualSlot = {
  id: string
  sourceType: ScreenSlotSourceType
  sourceRefId?: string
  label: string
  imageDataUrl?: string
  columns?: number
  rows?: number
  widthPx?: number
  heightPx?: number
  widthM?: number
  heightM?: number
  cabinetWidthM?: number
  cabinetHeightM?: number
  cabinetPixelWidth?: number
  cabinetPixelHeight?: number
  pitchMm?: number
  disabledPanels?: string[]
  maskDisplayMode?: SlotMaskDisplayMode
  maskId?: string
  maskImageDataUrl?: string
}

export type OverviewSourceType = 'stage' | 'canvas' | 'upload' | 'none'

export type OverviewDrawingPage = {
  id: string
  kind: 'overview'
  enabled: boolean
  sheetTitleOverride: string
  sourceType: OverviewSourceType
  sourceRefId?: string
  imageDataUrl?: string
  sourceLabel: string
  fitMode: 'contain' | 'cover'
  vAlign: 'top' | 'center' | 'bottom'
  caption: string
  notes: string
}

export type ScreenSpecDrawingPage = {
  id: string
  kind: 'screen-spec'
  sheetRole?: 'screen' | 'wiring'
  enabled: boolean
  sheetTitleOverride: string
  layoutPreset: ScreenLayoutPreset
  alignment: SlotAlignment
  slots: ScreenVisualSlot[]
  showSpecBox: boolean
  specRows: SpecTableRow[]
  showEngineeringPanel?: boolean
  engineeringPanel?: WiringEngineeringSnapshot
}

export type MediaServerPresetId = 'resolume' | 'watchout-7' | 'disguise-d3' | 'custom'

export type MediaDeliveryDrawingPage = {
  id: string
  kind: 'media-delivery'
  enabled: boolean
  sheetTitleOverride: string
  preset: MediaServerPresetId
  headerTitleLine1: string
  headerTitleLine2: string
  rows: SpecTableRow[]
  validationPrefix: string
  validationEmail: string
  warningLines: string[]
}

export type EngineeringNotesDrawingPage = {
  id: string
  kind: 'engineering-notes'
  enabled: boolean
  sheetTitleOverride: string
  heading: string
  summary: string
  notes: string
}

export type DrawingPage =
  | OverviewDrawingPage
  | ScreenSpecDrawingPage
  | MediaDeliveryDrawingPage
  | EngineeringNotesDrawingPage

export type ProjectDrawingPack = {
  schemaVersion: 1
  pageSize: DrawingPageSize
  showPageNumbers: boolean
  activePageId: string
  titleBlock: TitleBlockConfig
  pages: DrawingPage[]
}

export type DocumentPixelMapAsset = {
  id: string
  label: string
  columns: number
  rows: number
  widthPx: number
  heightPx: number
  widthM?: number
  heightM?: number
  cabinetWidthM?: number
  cabinetHeightM?: number
  cabinetPixelWidth?: number
  cabinetPixelHeight?: number
  disabledPanels: string[]
  dataUrl: string
  thumbnailUrl?: string
  snapshot?: {
    screen?: {
      id?: string
      name?: string
      pitchMm?: number
      cabinetColumns?: number
      cabinetRows?: number
      cabinetWidthM?: number
      cabinetHeightM?: number
      cabinetPixelWidth?: number
      cabinetPixelHeight?: number
      widthM?: number
      heightM?: number
    }
    settings?: Partial<PixelMapSettings>
    engineeringSummary?: WiringEngineeringSnapshot
  }
}

export type DocumentCanvasAsset = {
  id: string
  name: string
  logicalWidth: number
  logicalHeight: number
  thumbnailUrl?: string
  objects: Array<{
    id: string
    label: string
    columns: number
    rows: number
    width: number
    height: number
  }>
}

export type DocumentStageAsset = {
  id: string
  name: string
  thumbnailUrl?: string
  objects: Array<{
    id: string
    label: string
    widthM: number
    heightM: number
  }>
}

export type DocumentMaskAsset = {
  id: string
  screenId: string
  screenLabel: string
  name: string
  maskedDataUrl: string
}

export type DocumentProjectAssets = {
  sentPixelMaps: DocumentPixelMapAsset[]
  advancedScreens: DocumentPixelMapAsset[]
  savedCanvases: DocumentCanvasAsset[]
  savedStages: DocumentStageAsset[]
  savedMasks?: DocumentMaskAsset[]
}

const STUDIO_DEFAULTS_KEY = 'pixelmap-studio.document-defaults.v1'
const STUDIO_EMAIL_KEY = 'pixelmap-studio.studio-email.v1'

export function isMediaProEmail(email?: string): boolean {
  return typeof email === 'string' && email.trim().toLowerCase().endsWith('@mediaproav.com')
}

export function hasUnlockedMediaProBranding(explicitEmail?: string): boolean {
  if (explicitEmail !== undefined) return isMediaProEmail(explicitEmail)
  try {
    if (typeof localStorage === 'undefined') return false
    const directEmail = localStorage.getItem(STUDIO_EMAIL_KEY)
    if (directEmail && isMediaProEmail(directEmail)) return true
    const rawProfile = localStorage.getItem('pixelmap-studio.studio-profile.v1')
    if (rawProfile) {
      const parsed = JSON.parse(rawProfile) as { email?: string }
      if (isMediaProEmail(parsed?.email)) return true
    }
    return false
  } catch {
    return false
  }
}

export const DEFAULT_ALIGNMENT: SlotAlignment = {
  fit: 'contain',
  hAlign: 'center',
  vAlign: 'center',
  gapMm: 8,
}

const MEDIAPRO_BRANDING = {
  companyName: 'mediaPrō',
  companySubtitle: 'I N T E R N A T I O N A L',
  addressLines: [
    'P.O. Box 114657, Dubai Investments Park 1',
    'Dubai, United Arab Emirates',
    'Tel +971 4 3388835',
    'contact@mediaproav.com | www.mediaproav.com',
    'UAE | KSA | OMAN | QATAR | BAHRAIN',
    'INDIA | MALAYSIA | INDONESIA',
    'CAMBODIA | SINGAPORE | SPAIN',
  ],
  copyrightTitle: 'Copyright:',
  copyrightText:
    'This drawing remains the property of mediaPro International LLC, and as such may not be copied, reproduced and/or disclosed without the written consent of mediaPro International LLC.',
  notificationTitle: 'Notification:',
  notificationText:
    'This drawing is supplied for reference purposes only and is subject to review and approval by the Project Designer and/or members of the Design and/or Production and/or Technical Teams. All work is to be carried out in strict accordance with local authorities requirements, national event and building regulations, and to relevant standards.',
}

const BLANK_CUSTOM_BRANDING = {
  companyName: '',
  companySubtitle: '',
  addressLines: [] as string[],
  copyrightTitle: 'Copyright:',
  copyrightText: '',
  notificationTitle: 'Notification:',
  notificationText: '',
}

const MEDIA_SERVER_PRESET_DETAILS: Record<
  Exclude<MediaServerPresetId, 'custom'>,
  { headerTitleLine2: string; serverName: string; codec: string; downloadLink: string }
> = {
  resolume: {
    headerTitleLine2: '*RESOLUME - FILE DELIVERY SPECIFICATIONS*',
    serverName: 'RESOLUME',
    codec: 'DXV3',
    downloadLink: 'DXV3 Codec Link\nhttps://resolume.com/download/file?file=Resolume_DXV_Codec_3_0_1_Installer.exe',
  },
  'watchout-7': {
    headerTitleLine2: '*WATCHOUT 7 - FILE DELIVERY SPECIFICATIONS*',
    serverName: 'DATATON WATCHOUT 7',
    codec: 'HAP / NOTCH LC',
    downloadLink: 'HAP CODEC: https://github.com/Vidvox/hap-qt-codec\nNOTCH LC CODEC: https://www.notch.one/support/downloads_area/',
  },
  'disguise-d3': {
    headerTitleLine2: '*DISGUISE - FILE DELIVERY SPECIFICATIONS*',
    serverName: 'DISGUISE - D3',
    codec: 'HAP / NOTCH LC',
    downloadLink: 'HAP CODEC: https://github.com/Vidvox/hap-qt-codec\nNOTCH LC CODEC: https://www.notch.one/support/downloads_area/',
  },
}

const DEFAULT_DELIVERY_WARNINGS = [
  '********* Final approved content must be delivered on a portable HDD/SSD. *********',
  '********* Online file-sharing platforms and download links may be used for review and approval purposes only *********',
  '********* Final show content will not be downloaded on-site to avoid transfer issues, version discrepancies, and deployment delays. *********',
]

export function makeId(prefix: string): string {
  const suffix = globalThis.crypto?.randomUUID?.()?.slice(0, 8) ?? Math.random().toString(36).slice(2, 10)
  return `${prefix}-${suffix}`
}

export function formatShortDate(isoOrDate = new Date()): string {
  const date = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate)
  if (Number.isNaN(date.getTime())) return ''
  const dd = String(date.getDate()).padStart(2, '0')
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const yyyy = String(date.getFullYear())
  return `${dd}/${mm}/${yyyy}`
}

export function getBrandingPresetValues(preset: BrandingPreset) {
  return structuredClone(preset === 'mediapro' ? MEDIAPRO_BRANDING : BLANK_CUSTOM_BRANDING)
}

export function loadStudioTitleBlockDefaults(): Partial<TitleBlockConfig> {
  try {
    if (typeof localStorage === 'undefined') return {}
    const raw = localStorage.getItem(STUDIO_DEFAULTS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Partial<TitleBlockConfig>
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function saveStudioTitleBlockDefaults(titleBlock: TitleBlockConfig): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(
      STUDIO_DEFAULTS_KEY,
      JSON.stringify({
        brandingPreset: titleBlock.brandingPreset,
        companyName: titleBlock.companyName,
        companySubtitle: titleBlock.companySubtitle,
        addressLines: titleBlock.addressLines,
        logoDataUrl: titleBlock.logoDataUrl,
        copyrightTitle: titleBlock.copyrightTitle,
        copyrightText: titleBlock.copyrightText,
        notificationTitle: titleBlock.notificationTitle,
        notificationText: titleBlock.notificationText,
        drawnBy: titleBlock.drawnBy,
        designer: titleBlock.designer,
        sales: titleBlock.sales,
        unit: titleBlock.unit,
      }),
    )
  } catch {
    // Ignore storage quota errors
  }
}

export function createDefaultTitleBlock(project: ProjectDocument, now = new Date()): TitleBlockConfig {
  const saved = loadStudioTitleBlockDefaults()
  const unlocked = hasUnlockedMediaProBranding()
  const rawPresetString = saved.brandingPreset as string | undefined
  const rawPreset: BrandingPreset = rawPresetString === 'mediapro' ? 'mediapro' : 'custom'
  const brandingPreset: BrandingPreset = rawPreset === 'mediapro' && !unlocked ? 'custom' : rawPreset
  const baseBranding = getBrandingPresetValues(brandingPreset)
  const resetCompanyDefaults =
    (rawPreset === 'mediapro' && !unlocked) || rawPresetString === 'neutral'
  const projectName = project.metadata.name.trim() || 'Untitled LED Project'
  const version = 'V-1'
  return {
    brandingPreset,
    companyName: resetCompanyDefaults ? baseBranding.companyName : (saved.companyName ?? baseBranding.companyName),
    companySubtitle: resetCompanyDefaults ? baseBranding.companySubtitle : (saved.companySubtitle ?? baseBranding.companySubtitle),
    addressLines: resetCompanyDefaults
      ? baseBranding.addressLines
      : (Array.isArray(saved.addressLines) ? [...saved.addressLines] : baseBranding.addressLines),
    ...(!resetCompanyDefaults && typeof saved.logoDataUrl === 'string' ? { logoDataUrl: saved.logoDataUrl } : {}),
    copyrightTitle: resetCompanyDefaults ? baseBranding.copyrightTitle : (saved.copyrightTitle ?? baseBranding.copyrightTitle),
    copyrightText: resetCompanyDefaults ? baseBranding.copyrightText : (saved.copyrightText ?? baseBranding.copyrightText),
    notificationTitle: resetCompanyDefaults ? baseBranding.notificationTitle : (saved.notificationTitle ?? baseBranding.notificationTitle),
    notificationText: resetCompanyDefaults ? baseBranding.notificationText : (saved.notificationText ?? baseBranding.notificationText),
    jobNo: '',
    projectName,
    projectDate: '',
    venue: '',
    sales: saved.sales ?? '',
    client: '',
    defaultSheetTitle: projectName.toUpperCase(),
    issueDate: formatShortDate(now),
    unit: saved.unit ?? 'mm / m',
    drawnBy: saved.drawnBy ?? '',
    designer: saved.designer ?? '',
    version,
    fileName: `${projectName.toUpperCase()} - ${version}`,
  }
}

export function applyBrandingPreset(
  titleBlock: TitleBlockConfig,
  preset: BrandingPreset,
  allowMediaPro = hasUnlockedMediaProBranding(),
): TitleBlockConfig {
  if (preset === 'mediapro' && allowMediaPro) {
    const values = getBrandingPresetValues('mediapro')
    return {
      ...titleBlock,
      brandingPreset: 'mediapro',
      companyName: values.companyName,
      companySubtitle: values.companySubtitle,
      addressLines: values.addressLines,
      copyrightTitle: values.copyrightTitle,
      copyrightText: values.copyrightText,
      notificationTitle: values.notificationTitle,
      notificationText: values.notificationText,
    }
  }
  const previousPreset = titleBlock.brandingPreset as string
  const clearPreviousPresetText = previousPreset === 'mediapro' || previousPreset === 'neutral' || (preset === 'mediapro' && !allowMediaPro)
  if (!clearPreviousPresetText) {
    return { ...titleBlock, brandingPreset: 'custom' }
  }
  const blank = getBrandingPresetValues('custom')
  return {
    ...titleBlock,
    brandingPreset: 'custom',
    companyName: blank.companyName,
    companySubtitle: blank.companySubtitle,
    addressLines: blank.addressLines,
    logoDataUrl: undefined,
    copyrightTitle: blank.copyrightTitle,
    copyrightText: blank.copyrightText,
    notificationTitle: blank.notificationTitle,
    notificationText: blank.notificationText,
  }
}

export function createMediaDeliveryRows(preset: Exclude<MediaServerPresetId, 'custom'> = 'resolume'): SpecTableRow[] {
  const detail = MEDIA_SERVER_PRESET_DETAILS[preset]
  return [
    { id: 'ms-server', label: 'Media Server', value: detail.serverName },
    { id: 'ms-format', label: 'Format', value: 'QUICKTIME' },
    { id: 'ms-codec', label: 'Codec', value: detail.codec },
    { id: 'ms-link', label: 'Download Link', value: detail.downloadLink },
    { id: 'ms-quality', label: 'Quality', value: '100%' },
    { id: 'ms-par', label: 'Pixel Aspect Ratio', value: 'Square Pixels (1:1)' },
    { id: 'ms-fps', label: 'FPS', value: '25' },
    { id: 'ms-audio', label: 'Embedded Audio Settings', value: 'Stereo, Uncompressed, 16 Bit' },
    { id: 'ms-rate', label: 'Sample Rate', value: '48000 Hz' },
    { id: 'ms-wav', label: 'Unembedded Audio Format', value: 'Wav' },
    { id: 'ms-still', label: 'Still Frame Format', value: 'PNG' },
    { id: 'ms-naming', label: 'Naming Structure', value: '"Bank Number"_"delivery"_"screen Name"_"resolution"_"version".Mov' },
    {
      id: 'ms-comments',
      label: 'Comments',
      value:
        'Media Servers Rely On File Names To Understand And Manage Updates On The Content. Please Make Sure The File Name Is Consistent And Use The Version Tag At The End Of The File.',
    },
    { id: 'ms-example', label: 'Example', value: '001_intro-video_center-screen_1920x1080_v01.Mov' },
  ]
}

export function createMediaDeliveryPage(
  preset: MediaServerPresetId = 'resolume',
  sheetTitleOverride = '',
): MediaDeliveryDrawingPage {
  const effective = preset === 'custom' ? 'resolume' : preset
  let savedValidationEmail = ''
  try {
    if (typeof localStorage !== 'undefined') {
      savedValidationEmail = localStorage.getItem('pixelmap-studio.studio-email.v1') ?? ''
    }
  } catch {
    savedValidationEmail = ''
  }
  return {
    id: makeId('page-delivery'),
    kind: 'media-delivery',
    enabled: true,
    sheetTitleOverride,
    preset,
    headerTitleLine1: 'TITLE SLIDE / NAME OF THE SHOW',
    headerTitleLine2: MEDIA_SERVER_PRESET_DETAILS[effective].headerTitleLine2,
    rows: createMediaDeliveryRows(effective),
    validationPrefix: 'For validation, please send a 30 seconds test file following the previous guidelines to the following Email Address:',
    validationEmail: savedValidationEmail,
    warningLines: [...DEFAULT_DELIVERY_WARNINGS],
  }
}

export function applyMediaServerPreset(
  page: MediaDeliveryDrawingPage,
  preset: MediaServerPresetId,
): MediaDeliveryDrawingPage {
  if (preset === 'custom') return { ...page, preset: 'custom' }
  const detail = MEDIA_SERVER_PRESET_DETAILS[preset]
  const nextRows = page.rows.map((row) => {
    if (row.id === 'ms-server' || row.label === 'Media Server') return { ...row, value: detail.serverName }
    if (row.id === 'ms-codec' || row.label === 'Codec') return { ...row, value: detail.codec }
    if (row.id === 'ms-link' || row.label === 'Download Link') return { ...row, value: detail.downloadLink }
    return row
  })
  return {
    ...page,
    preset,
    headerTitleLine2: detail.headerTitleLine2,
    rows: nextRows,
  }
}

function formatMeterValue(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value) || value <= 0) return '0'
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)))
}

export function createSlotFromPixelMap(
  item: DocumentPixelMapAsset,
  sourceType: 'sent-pixel-map' | 'advanced-wiring' = 'sent-pixel-map',
  fallbackPitchMm?: number,
): ScreenVisualSlot {
  const snapshotScreen = item.snapshot?.screen
  const cabinetWidthM = item.cabinetWidthM ?? snapshotScreen?.cabinetWidthM ?? 0.5
  const cabinetHeightM = item.cabinetHeightM ?? snapshotScreen?.cabinetHeightM ?? 0.5
  const cabinetPixelWidth =
    item.cabinetPixelWidth ?? snapshotScreen?.cabinetPixelWidth ?? Math.max(1, Math.round(item.widthPx / Math.max(1, item.columns)))
  const cabinetPixelHeight =
    item.cabinetPixelHeight ?? snapshotScreen?.cabinetPixelHeight ?? Math.max(1, Math.round(item.heightPx / Math.max(1, item.rows)))
  const widthM = item.widthM ?? Number((item.columns * cabinetWidthM).toFixed(2))
  const heightM = item.heightM ?? Number((item.rows * cabinetHeightM).toFixed(2))
  return {
    id: makeId('slot'),
    sourceType,
    sourceRefId: item.id,
    label: item.label || 'LED Screen',
    imageDataUrl: item.dataUrl || item.thumbnailUrl,
    columns: item.columns,
    rows: item.rows,
    widthPx: item.widthPx,
    heightPx: item.heightPx,
    widthM,
    heightM,
    cabinetWidthM,
    cabinetHeightM,
    cabinetPixelWidth,
    cabinetPixelHeight,
    pitchMm: snapshotScreen?.pitchMm ?? fallbackPitchMm,
    disabledPanels: [...(item.disabledPanels ?? [])],
    maskDisplayMode: 'original',
  }
}

export function createSlotFromProjectScreen(screen: ProjectScreen, project: ProjectDocument): ScreenVisualSlot {
  const settings = project.pixelMaps[screen.id]
  const cabinetWidthM = screen.cabinetWidthM ?? Number((screen.widthM / Math.max(1, screen.cabinetColumns)).toFixed(3))
  const cabinetHeightM = screen.cabinetHeightM ?? Number((screen.heightM / Math.max(1, screen.cabinetRows)).toFixed(3))
  const cabinetPixelWidth = screen.cabinetPixelWidth ?? settings?.cabinetPixelWidth ?? Math.max(1, Math.round((cabinetWidthM * 1000) / Math.max(0.1, screen.pitchMm)))
  const cabinetPixelHeight = screen.cabinetPixelHeight ?? settings?.cabinetPixelHeight ?? Math.max(1, Math.round((cabinetHeightM * 1000) / Math.max(0.1, screen.pitchMm)))
  return {
    id: makeId('slot'),
    sourceType: 'project-screen',
    sourceRefId: screen.id,
    label: screen.name || 'LED Screen',
    columns: screen.cabinetColumns,
    rows: screen.cabinetRows,
    widthPx: screen.cabinetColumns * cabinetPixelWidth,
    heightPx: screen.cabinetRows * cabinetPixelHeight,
    widthM: screen.widthM,
    heightM: screen.heightM,
    cabinetWidthM,
    cabinetHeightM,
    cabinetPixelWidth,
    cabinetPixelHeight,
    pitchMm: screen.pitchMm,
    disabledPanels: [...(settings?.disabledPanels ?? [])],
    maskDisplayMode: 'original',
  }
}

export function createSlotFromCanvas(canvas: DocumentCanvasAsset): ScreenVisualSlot {
  return {
    id: makeId('slot'),
    sourceType: 'saved-canvas',
    sourceRefId: canvas.id,
    label: canvas.name || 'Stage Full Canvas',
    imageDataUrl: canvas.thumbnailUrl,
    widthPx: canvas.logicalWidth,
    heightPx: canvas.logicalHeight,
    maskDisplayMode: 'original',
  }
}

export function createSlotFromStage(stage: DocumentStageAsset): ScreenVisualSlot {
  return {
    id: makeId('slot'),
    sourceType: 'saved-stage',
    sourceRefId: stage.id,
    label: stage.name || 'Stage View',
    imageDataUrl: stage.thumbnailUrl,
    maskDisplayMode: 'original',
  }
}

export function buildScreenSpecRowsFromSlots(slots: ScreenVisualSlot[], fallbackPitchMm?: number): SpecTableRow[] {
  const primary = slots[0]
  if (!primary) {
    return [
      { id: 'spec-name', label: 'SCREEN NAME', value: 'LED SCREEN' },
      { id: 'spec-size', label: 'SCREEN SIZE', value: '—' },
      { id: 'spec-panel', label: 'PANEL SIZE', value: '500 mm (W) x 500 mm (H)' },
      { id: 'spec-tile-res', label: 'PER TILE RESOLUTION', value: '—' },
      { id: 'spec-tiles', label: 'TILES CONFIGURATION', value: '—' },
      { id: 'spec-res', label: 'SCREEN RESOLUTION', value: '—' },
    ]
  }

  const labels = slots.map((slot) => slot.label.trim()).filter(Boolean)
  const uniqueLabels = Array.from(new Set(labels))
  const screenName = uniqueLabels.length > 0 ? uniqueLabels.join(' & ').toUpperCase() : 'LED SCREEN'

  const widthM = primary.widthM ?? (primary.columns && primary.cabinetWidthM ? primary.columns * primary.cabinetWidthM : undefined)
  const heightM = primary.heightM ?? (primary.rows && primary.cabinetHeightM ? primary.rows * primary.cabinetHeightM : undefined)
  const screenSize = widthM && heightM ? `${formatMeterValue(widthM)} M x ${formatMeterValue(heightM)} M (H)` : '—'

  const panelWmm = primary.cabinetWidthM ? Math.round(primary.cabinetWidthM * 1000) : 500
  const panelHmm = primary.cabinetHeightM ? Math.round(primary.cabinetHeightM * 1000) : 500
  const panelSize = `${panelWmm} mm (W) x ${panelHmm} mm (H)`

  const pitch = primary.pitchMm ?? fallbackPitchMm
  const pitchSuffix = pitch && Number.isFinite(pitch) ? ` (P.${Number(pitch.toFixed(1))})` : ''
  const perTileRes =
    primary.cabinetPixelWidth && primary.cabinetPixelHeight
      ? `${primary.cabinetPixelWidth} x ${primary.cabinetPixelHeight} PX${pitchSuffix}`
      : pitchSuffix.trim() || '—'

  const cols = primary.columns
  const rows = primary.rows
  const disabledCount = primary.disabledPanels?.length ?? 0
  let tilesConfig = '—'
  if (cols && rows) {
    const total = cols * rows
    const enabled = Math.max(0, total - disabledCount)
    tilesConfig =
      disabledCount > 0
        ? `${cols} (W) x ${rows} (H) (Enabled Panels: ${enabled})`
        : `${cols} (W) x ${rows} (H) (${total} Tiles)`
  }

  const screenRes = primary.widthPx && primary.heightPx ? `${primary.widthPx} x ${primary.heightPx} Pixels` : '—'

  return [
    { id: 'spec-name', label: 'SCREEN NAME', value: screenName },
    { id: 'spec-size', label: 'SCREEN SIZE', value: screenSize },
    { id: 'spec-panel', label: 'PANEL SIZE', value: panelSize },
    { id: 'spec-tile-res', label: 'PER TILE RESOLUTION', value: perTileRes },
    { id: 'spec-tiles', label: 'TILES CONFIGURATION', value: tilesConfig },
    { id: 'spec-res', label: 'SCREEN RESOLUTION', value: screenRes },
  ]
}

export function createScreenSpecPage(
  slots: ScreenVisualSlot[],
  options?: {
    sheetTitleOverride?: string
    sheetRole?: 'screen' | 'wiring'
    layoutPreset?: ScreenLayoutPreset
    fallbackPitchMm?: number
    showEngineeringPanel?: boolean
    engineeringPanel?: WiringEngineeringSnapshot
  },
): ScreenSpecDrawingPage {
  const layoutPreset: ScreenLayoutPreset =
    options?.layoutPreset ??
    (slots.length >= 4
      ? 'grid-2x2'
      : slots.length === 3
        ? 'three-across'
        : slots.length === 2
          ? 'side-by-side'
          : 'single')
  return {
    id: makeId('page-screen'),
    kind: 'screen-spec',
    ...(options?.sheetRole ? { sheetRole: options.sheetRole } : {}),
    enabled: true,
    sheetTitleOverride: options?.sheetTitleOverride ?? '',
    layoutPreset,
    alignment: { ...DEFAULT_ALIGNMENT },
    slots,
    showSpecBox: true,
    specRows: buildScreenSpecRowsFromSlots(slots, options?.fallbackPitchMm),
    ...(options?.showEngineeringPanel !== undefined ? { showEngineeringPanel: options.showEngineeringPanel } : {}),
    ...(options?.engineeringPanel !== undefined ? { engineeringPanel: options.engineeringPanel } : {}),
  }
}

export function createOverviewPage(options?: {
  sheetTitleOverride?: string
  sourceType?: OverviewSourceType
  sourceRefId?: string
  imageDataUrl?: string
  sourceLabel?: string
  caption?: string
}): OverviewDrawingPage {
  return {
    id: makeId('page-overview'),
    kind: 'overview',
    enabled: true,
    sheetTitleOverride: options?.sheetTitleOverride ?? '',
    sourceType: options?.sourceType ?? 'none',
    sourceRefId: options?.sourceRefId,
    imageDataUrl: options?.imageDataUrl,
    sourceLabel: options?.sourceLabel ?? 'Stage / Elevation Overview',
    fitMode: 'contain',
    vAlign: 'center',
    caption: options?.caption ?? '',
    notes: '',
  }
}

export function createEngineeringNotesPage(
  heading: string,
  summary: string,
  notes: string,
  sheetTitleOverride = '',
): EngineeringNotesDrawingPage {
  return {
    id: makeId('page-notes'),
    kind: 'engineering-notes',
    enabled: true,
    sheetTitleOverride,
    heading,
    summary,
    notes,
  }
}

export function buildEngineeringSummaryText(project: ProjectDocument): { heading: string; summary: string; notes: string } {
  const screen = project.screens[0]
  const settings = screen ? project.pixelMaps[screen.id] : undefined
  const panelCount = screen ? screen.cabinetColumns * screen.cabinetRows : 0
  const cabinetPixelWidth = screen?.cabinetPixelWidth ?? settings?.cabinetPixelWidth
  const cabinetPixelHeight = screen?.cabinetPixelHeight ?? settings?.cabinetPixelHeight
  const resolution =
    screen && cabinetPixelWidth && cabinetPixelHeight
      ? `${screen.cabinetColumns * cabinetPixelWidth} × ${screen.cabinetRows * cabinetPixelHeight} px`
      : undefined
  return {
    heading: `${project.metadata.name} — Engineering summary`,
    summary: screen
      ? `${screen.widthM} × ${screen.heightM} m screen, P${screen.pitchMm.toFixed(1)}, ${panelCount} cabinets${resolution ? `, ${resolution}` : ''}.`
      : 'No screen definition has been saved yet.',
    notes: settings
      ? [
          settings.powerBasis !== 'unknown' && settings.powerMaximum > 0
            ? `Power planning: ${settings.powerMaximum} ${settings.powerBasis}${settings.powerTypical > 0 ? `; typical ${settings.powerTypical}` : ''}; confidence ${settings.powerConfidence}.`
            : 'Power planning data is incomplete or unverified.',
          settings.supportPanelWeightKg > 0
            ? `Support planning: ${settings.supportPanelWeightKg} kg per cabinet, safety factor ${settings.supportSafetyFactor}; confidence ${settings.supportConfidence}.`
            : 'Support weight data is incomplete or unverified.',
          settings.circuitAmps
            ? `Circuit assumption: ${settings.circuitAmps} A at ${Math.round((settings.circuitUtilizationLimit ?? 0.8) * 100)}% utilization.`
            : '',
        ]
          .filter(Boolean)
          .join('\n')
      : '',
  }
}

export function createDrawingPackFromProject(
  project: ProjectDocument,
  assets: Partial<DocumentProjectAssets> = {},
  now = new Date(),
): ProjectDrawingPack {
  const sentPixelMaps = assets.sentPixelMaps ?? []
  const advancedScreens = assets.advancedScreens ?? []
  const savedCanvases = assets.savedCanvases ?? []
  const savedStages = assets.savedStages ?? []
  const fallbackPitch = project.screens[0]?.pitchMm

  const pages: DrawingPage[] = []

  // Include an overview sheet first if a saved Stage 3D view or CanvasMap composition exists.
  if (savedStages[0]) {
    pages.push(
      createOverviewPage({
        sourceType: 'stage',
        sourceRefId: savedStages[0].id,
        imageDataUrl: savedStages[0].thumbnailUrl,
        sourceLabel: savedStages[0].name,
      }),
    )
  } else if (savedCanvases[0]) {
    pages.push(
      createOverviewPage({
        sourceType: 'canvas',
        sourceRefId: savedCanvases[0].id,
        imageDataUrl: savedCanvases[0].thumbnailUrl,
        sourceLabel: savedCanvases[0].name,
      }),
    )
  }

  if (sentPixelMaps.length > 0) {
    for (const item of sentPixelMaps) {
      pages.push(
        createScreenSpecPage([createSlotFromPixelMap(item, 'sent-pixel-map', fallbackPitch)], {
          fallbackPitchMm: fallbackPitch,
        }),
      )
    }
  } else if (project.screens.length > 0) {
    for (const screen of project.screens) {
      pages.push(
        createScreenSpecPage([createSlotFromProjectScreen(screen, project)], {
          fallbackPitchMm: screen.pitchMm,
        }),
      )
    }
  } else {
    pages.push(createScreenSpecPage([], { fallbackPitchMm: fallbackPitch }))
  }

  for (const wiringItem of advancedScreens) {
    pages.push(
      createScreenSpecPage([createSlotFromPixelMap(wiringItem, 'advanced-wiring', fallbackPitch)], {
        sheetTitleOverride: `${wiringItem.label} — WIRING DIAGRAM`,
        sheetRole: 'wiring',
        fallbackPitchMm: fallbackPitch,
        showEngineeringPanel: true,
        ...(wiringItem.snapshot?.engineeringSummary
          ? { engineeringPanel: structuredClone(wiringItem.snapshot.engineeringSummary) }
          : {}),
      }),
    )
  }

  const existingReport = project.documents?.report
  if (existingReport) {
    pages.push(createEngineeringNotesPage(existingReport.title, existingReport.summary, existingReport.notes))
  }

  pages.push(createMediaDeliveryPage('resolume'))

  return {
    schemaVersion: 1,
    pageSize: 'a3-landscape',
    showPageNumbers: true,
    activePageId: pages[0]?.id ?? '',
    titleBlock: createDefaultTitleBlock(project, now),
    pages,
  }
}

export function resolveSlotMaskImageUrl(
  slot: ScreenVisualSlot,
  savedMasks: DocumentMaskAsset[] = [],
): string | undefined {
  if (slot.maskId) {
    const found = savedMasks.find((m) => m.id === slot.maskId)
    if (found?.maskedDataUrl) return found.maskedDataUrl
  }
  return slot.maskImageDataUrl
}

export function syncSlotFromAssets(
  slot: ScreenVisualSlot,
  assets: DocumentProjectAssets,
  project: ProjectDocument,
): ScreenVisualSlot {
  const maskPreserve = {
    maskDisplayMode: slot.maskDisplayMode ?? ('original' as const),
    maskId: slot.maskId,
    maskImageDataUrl: resolveSlotMaskImageUrl(slot, assets.savedMasks),
  }
  if (!slot.sourceRefId) return { ...slot, ...maskPreserve }
  const fallbackPitch = project.screens[0]?.pitchMm
  if (slot.sourceType === 'sent-pixel-map') {
    const found = assets.sentPixelMaps.find((item) => item.id === slot.sourceRefId)
    if (!found) return { ...slot, ...maskPreserve }
    const refreshed = createSlotFromPixelMap(found, 'sent-pixel-map', fallbackPitch)
    return { ...refreshed, id: slot.id, ...maskPreserve }
  }
  if (slot.sourceType === 'advanced-wiring') {
    const found = assets.advancedScreens.find((item) => item.id === slot.sourceRefId)
    if (!found) return { ...slot, ...maskPreserve }
    const refreshed = createSlotFromPixelMap(found, 'advanced-wiring', fallbackPitch)
    return { ...refreshed, id: slot.id, ...maskPreserve }
  }
  if (slot.sourceType === 'saved-canvas') {
    const found = assets.savedCanvases.find((item) => item.id === slot.sourceRefId)
    if (!found) return { ...slot, ...maskPreserve }
    const refreshed = createSlotFromCanvas(found)
    return { ...refreshed, id: slot.id, ...maskPreserve }
  }
  if (slot.sourceType === 'saved-stage') {
    const found = assets.savedStages.find((item) => item.id === slot.sourceRefId)
    if (!found) return { ...slot, ...maskPreserve }
    const refreshed = createSlotFromStage(found)
    return { ...refreshed, id: slot.id, ...maskPreserve }
  }
  if (slot.sourceType === 'project-screen') {
    const found = project.screens.find((screen) => screen.id === slot.sourceRefId)
    if (!found) return { ...slot, ...maskPreserve }
    const refreshed = createSlotFromProjectScreen(found, project)
    return { ...refreshed, id: slot.id, imageDataUrl: slot.imageDataUrl, ...maskPreserve }
  }
  return { ...slot, ...maskPreserve }
}

export function getExportablePages(pack: ProjectDrawingPack): DrawingPage[] {
  return pack.pages.filter((page) => page.enabled)
}

export function resolvePageNumber(pack: ProjectDrawingPack, pageId: string): { number: number; total: number } {
  const exportable = getExportablePages(pack)
  const idx = exportable.findIndex((page) => page.id === pageId)
  if (idx >= 0) return { number: idx + 1, total: exportable.length }
  const allIdx = pack.pages.findIndex((page) => page.id === pageId)
  return { number: Math.max(1, allIdx + 1), total: Math.max(1, pack.pages.length) }
}

export function movePageInPack(pack: ProjectDrawingPack, pageId: string, direction: -1 | 1): ProjectDrawingPack {
  const index = pack.pages.findIndex((page) => page.id === pageId)
  if (index === -1) return pack
  const target = index + direction
  if (target < 0 || target >= pack.pages.length) return pack
  const pages = [...pack.pages]
  const [moved] = pages.splice(index, 1)
  pages.splice(target, 0, moved)
  return { ...pack, pages }
}

export function duplicatePageInPack(pack: ProjectDrawingPack, pageId: string): ProjectDrawingPack {
  const index = pack.pages.findIndex((page) => page.id === pageId)
  if (index === -1) return pack
  const copy = structuredClone(pack.pages[index])
  copy.id = makeId(`page-${copy.kind}`)
  if (copy.sheetTitleOverride) copy.sheetTitleOverride = `${copy.sheetTitleOverride} (Copy)`
  const pages = [...pack.pages]
  pages.splice(index + 1, 0, copy)
  return { ...pack, activePageId: copy.id, pages }
}

export function removePageFromPack(pack: ProjectDrawingPack, pageId: string): ProjectDrawingPack {
  if (pack.pages.length <= 1) return pack
  const pages = pack.pages.filter((page) => page.id !== pageId)
  const activePageId = pack.activePageId === pageId ? (pages[0]?.id ?? '') : pack.activePageId
  return { ...pack, activePageId, pages }
}

export function getSuggestedPdfFilename(pack: ProjectDrawingPack): string {
  const raw = pack.titleBlock.fileName.trim() || pack.titleBlock.projectName.trim() || 'pixelmap-drawing-pack'
  const safe = raw.replace(/[<>:"/\\|?*]+/g, '-').replace(/\s+/g, ' ').trim()
  return safe.toLowerCase().endsWith('.pdf') ? safe : `${safe}.pdf`
}

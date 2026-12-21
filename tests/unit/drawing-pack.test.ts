import { describe, expect, it } from 'vitest'
import { createEmptyProject } from '../../src/domain/project/project-commands'
import {
  applyBrandingPreset,
  applyMediaServerPreset,
  buildScreenSpecRowsFromSlots,
  createDrawingPackFromProject,
  createMediaDeliveryPage,
  createSlotFromPixelMap,
  duplicatePageInPack,
  getSuggestedPdfFilename,
  movePageInPack,
  removePageFromPack,
  resolvePageNumber,
  resolveSlotMaskImageUrl,
  syncSlotFromAssets,
  type DocumentProjectAssets,
} from '../../src/domain/documents/drawing-pack'
import { buildWiringEngineeringSnapshotFromProject } from '../../src/domain/documents/wiring-engineering'
import { updateProjectDrawingPack } from '../../src/domain/documents/project-document'

describe('drawing pack domain model', () => {
  it('hydrates an editable drawing pack from project screens, sent pixel maps, and saved stages', () => {
    const project = createEmptyProject('BELADI - LIWA')
    project.screens.push({
      id: 'scr-1',
      name: 'LED SCREEN 1',
      geometry: 'rectangular',
      widthM: 2,
      heightM: 6,
      pitchMm: 4.8,
      cabinetColumns: 4,
      cabinetRows: 12,
      cabinetWidthM: 0.5,
      cabinetHeightM: 0.5,
      cabinetPixelWidth: 104,
      cabinetPixelHeight: 104,
    })

    const assets: DocumentProjectAssets = {
      sentPixelMaps: [
        {
          id: 'sent-1',
          label: 'LED SCREEN 1',
          columns: 4,
          rows: 12,
          widthPx: 416,
          heightPx: 1248,
          widthM: 2,
          heightM: 6,
          cabinetWidthM: 0.5,
          cabinetHeightM: 0.5,
          cabinetPixelWidth: 104,
          cabinetPixelHeight: 104,
          disabledPanels: ['0,0'],
          dataUrl: 'data:image/png;base64,AAA=',
          snapshot: { screen: { pitchMm: 4.8 } },
        },
      ],
      advancedScreens: [],
      savedCanvases: [],
      savedStages: [
        {
          id: 'stage-1',
          name: 'Front Elevation',
          thumbnailUrl: 'data:image/png;base64,BBB=',
          objects: [{ id: 'obj-1', label: 'LED SCREEN 1', widthM: 2, heightM: 6 }],
        },
      ],
    }

    const pack = createDrawingPackFromProject(project, assets, new Date('2026-12-08T00:00:00.000Z'))
    expect(pack.pages.map((p) => p.kind)).toEqual(['overview', 'screen-spec', 'media-delivery'])
    expect(pack.titleBlock.projectName).toBe('BELADI - LIWA')
    expect(pack.titleBlock.issueDate).toBe('08/12/2026')

    const screenPage = pack.pages[1]
    expect(screenPage.kind).toBe('screen-spec')
    if (screenPage.kind === 'screen-spec') {
      const tilesRow = screenPage.specRows.find((r) => r.label === 'TILES CONFIGURATION')
      const tileResRow = screenPage.specRows.find((r) => r.label === 'PER TILE RESOLUTION')
      expect(tilesRow?.value).toBe('4 (W) x 12 (H) (Enabled Panels: 47)')
      expect(tileResRow?.value).toBe('104 x 104 PX (P.4.8)')
    }
  })

  it('builds spec rows for multi-screen slots and updates media server & branding presets cleanly', () => {
    const slot1 = createSlotFromPixelMap({
      id: 's1',
      label: 'Screen 1',
      columns: 12,
      rows: 4,
      widthPx: 1248,
      heightPx: 416,
      widthM: 6,
      heightM: 2,
      cabinetWidthM: 0.5,
      cabinetHeightM: 0.5,
      cabinetPixelWidth: 104,
      cabinetPixelHeight: 104,
      disabledPanels: [],
      dataUrl: '',
    }, 'sent-pixel-map', 4.8)
    const slot2 = { ...slot1, id: 'slot-2', label: 'Screen 2' }
    const rows = buildScreenSpecRowsFromSlots([slot1, slot2], 4.8)
    expect(rows.find((r) => r.label === 'SCREEN NAME')?.value).toBe('SCREEN 1 & SCREEN 2')
    expect(rows.find((r) => r.label === 'TILES CONFIGURATION')?.value).toBe('12 (W) x 4 (H) (48 Tiles)')

    const delivery = applyMediaServerPreset(createMediaDeliveryPage('resolume'), 'watchout-7')
    expect(delivery.headerTitleLine2).toContain('WATCHOUT 7')
    expect(delivery.rows.find((r) => r.label === 'Media Server')?.value).toBe('DATATON WATCHOUT 7')
    expect(delivery.rows.find((r) => r.label === 'Codec')?.value).toBe('HAP / NOTCH LC')

    const project = createEmptyProject('MPA')
    const basePack = createDrawingPackFromProject(project)
    expect(basePack.titleBlock.brandingPreset).toBe('custom')
    expect(basePack.titleBlock.companyName).toBe('')
    expect(basePack.titleBlock.copyrightText).toBe('')
    expect(basePack.titleBlock.notificationText).toBe('')

    const publicFallback = applyBrandingPreset(basePack.titleBlock, 'mediapro')
    expect(publicFallback.brandingPreset).toBe('custom')
    expect(publicFallback.companyName).toBe('')

    const branded = applyBrandingPreset(basePack.titleBlock, 'mediapro', true)
    expect(branded.companyName).toContain('mediaPr')
    expect(branded.copyrightText).toContain('mediaPro International LLC')

    // Switching back from mediaPro preset to Custom clears mediaPro fields so unedited company text is never left behind
    const switchedToCustom = applyBrandingPreset(branded, 'custom', true)
    expect(switchedToCustom.brandingPreset).toBe('custom')
    expect(switchedToCustom.companyName).toBe('')
    expect(switchedToCustom.copyrightText).toBe('')
  })

  it('reorders, duplicates, hides, removes pages and computes export page numbers accurately', () => {
    const project = createEmptyProject('WANASA')
    let pack = createDrawingPackFromProject(project)
    const firstId = pack.pages[0].id
    pack = duplicatePageInPack(pack, firstId)
    expect(pack.pages).toHaveLength(3)
    pack = movePageInPack(pack, pack.pages[2].id, -1)
    expect(pack.pages[1].kind).toBe('media-delivery')

    pack.pages[0].enabled = false
    expect(resolvePageNumber(pack, pack.pages[1].id)).toEqual({ number: 1, total: 2 })
    expect(resolvePageNumber(pack, pack.pages[2].id)).toEqual({ number: 2, total: 2 })

    pack = removePageFromPack(pack, pack.pages[0].id)
    expect(pack.pages).toHaveLength(2)
  })

  it('preserves assigned saved mask when syncing slot from updated PixelMap assets and saves immutably', () => {
    const project = createEmptyProject('HOUSE OF HORROR')
    const initialSlot = createSlotFromPixelMap({
      id: 'sent-1',
      label: 'LED SCREEN 1',
      columns: 4,
      rows: 12,
      widthPx: 416,
      heightPx: 1248,
      disabledPanels: [],
      dataUrl: 'data:image/png;base64,OLD',
    })
    initialSlot.maskDisplayMode = 'side-by-side'
    initialSlot.maskId = 'mask-1'

    const savedMasks = [
      {
        id: 'mask-1',
        screenId: 'sent-1',
        screenLabel: 'LED SCREEN 1',
        name: 'Facade Aperture',
        maskedDataUrl: 'data:image/png;base64,MASKED_NEW',
      },
    ]

    const updated = syncSlotFromAssets(
      initialSlot,
      {
        sentPixelMaps: [
          {
            id: 'sent-1',
            label: 'LED SCREEN 1 UPDATED',
            columns: 4,
            rows: 12,
            widthPx: 416,
            heightPx: 1248,
            disabledPanels: ['0,0', '3,0'],
            dataUrl: 'data:image/png;base64,NEW',
          },
        ],
        advancedScreens: [],
        savedCanvases: [],
        savedStages: [],
        savedMasks,
      },
      project,
    )

    expect(updated.label).toBe('LED SCREEN 1 UPDATED')
    expect(updated.imageDataUrl).toBe('data:image/png;base64,NEW')
    expect(updated.disabledPanels).toEqual(['0,0', '3,0'])
    expect(updated.maskDisplayMode).toBe('side-by-side')
    expect(updated.maskId).toBe('mask-1')
    expect(resolveSlotMaskImageUrl(updated, savedMasks)).toBe('data:image/png;base64,MASKED_NEW')

    const pack = createDrawingPackFromProject(project)
    pack.titleBlock.fileName = 'HOUSE OF HORROR V-3'
    expect(getSuggestedPdfFilename(pack)).toBe('HOUSE OF HORROR V-3.pdf')

    const saved = updateProjectDrawingPack(project, pack, '2026-12-20T12:00:00.000Z')
    expect(saved.documents?.pack?.titleBlock.fileName).toBe('HOUSE OF HORROR V-3')
    expect(saved.revision).toBe(1)
  })

  it('auto-includes Saved Advanced Wiring Diagrams with Section 2 Signal & Section 3 Electrical engineering summaries', () => {
    const project = createEmptyProject('LIWA WIRING')
    project.screens.push({
      id: 'scr-main',
      name: 'Main wall',
      geometry: 'rectangular',
      widthM: 12,
      heightM: 5,
      pitchMm: 3.9,
      cabinetColumns: 24,
      cabinetRows: 10,
      cabinetWidthM: 0.5,
      cabinetHeightM: 0.5,
      cabinetPixelWidth: 128,
      cabinetPixelHeight: 128,
    })

    const assets: DocumentProjectAssets = {
      sentPixelMaps: [],
      advancedScreens: [
        {
          id: 'adv-1',
          label: 'Main wall (Wiring)',
          columns: 24,
          rows: 10,
          widthPx: 3072,
          heightPx: 1280,
          widthM: 12,
          heightM: 5,
          cabinetWidthM: 0.5,
          cabinetHeightM: 0.5,
          cabinetPixelWidth: 128,
          cabinetPixelHeight: 128,
          disabledPanels: [],
          dataUrl: '',
          snapshot: {
            screen: { pitchMm: 3.9 },
            engineeringSummary: {
              confidence: 'confirmed',
              processorModel: 'NovaStar MCTRL4K',
              refreshRateHz: 50,
              bitDepth: 8,
              effectiveMaximumPixels: 8_800_000,
              effectivePixelsPerPort: 780_000,
              portSummary: '16 × Neutrik 1G RJ45 + 4 × 10G optical fiber',
              canvasCapacity: '8,800,000 px',
              minInputPx: '640×480 px',
              maximumPixels: 8_800_000,
              maximumPixelsPerPort: 650_000,
              outputPorts: 16,
              sparePorts: 0,
              pixelLoad: 3_932_160,
              utilizationPct: 44.7,
              portsRequired: 6,
              activePorts: 16,
              processorNotices: [],
              processorWarnings: [],
              processorNote: 'Planning check only',
              portPlanStatus: 'blocked',
              requiredChains: 20,
              availableActivePorts: 16,
              portAssignments: [],
              portSparePorts: [],
              portPlanWarnings: ['Chains cannot be assigned within the available active ports.'],
              signalWarnings: [],
              dataCables: 0,
              powerCables: 0,
              dataLengthM: 0,
              powerLengthM: 0,
              cableNote: 'Planning estimate cable note',
              powerBasisLabel: 'W/m²',
              powerMaxW: 0,
              circuitAmps: 32,
              circuitUtilizationPct: 80,
              powerStatus: 'blocked',
              powerWarnings: ['Power measurement basis or confidence is not confirmed.'],
              powerNote: 'Planning estimate power note',
              supportStatus: 'blocked',
              supportWarnings: ['Support values or confidence are not confirmed.'],
              supportNote: 'Planning estimate support note',
            },
          },
        },
      ],
      savedCanvases: [],
      savedStages: [],
    }

    const pack = createDrawingPackFromProject(project, assets)
    const wiringPage = pack.pages.find(
      (p): p is Extract<(typeof pack.pages)[number], { kind: 'screen-spec' }> =>
        p.kind === 'screen-spec' && Boolean(p.showEngineeringPanel),
    )
    expect(wiringPage).toBeDefined()
    expect(wiringPage?.slots[0]?.sourceType).toBe('advanced-wiring')
    expect(wiringPage?.engineeringPanel?.processorModel).toBe('NovaStar MCTRL4K')
    expect(wiringPage?.engineeringPanel?.refreshRateHz).toBe(50)
    expect(wiringPage?.engineeringPanel?.effectivePixelsPerPort).toBe(780_000)
    expect(wiringPage?.engineeringPanel?.requiredChains).toBe(20)
    expect(wiringPage?.engineeringPanel?.powerBasisLabel).toBe('W/m²')

    // Fallback computation directly from project pixelMap settings when no snapshot exists
    const fallbackSnap = buildWiringEngineeringSnapshotFromProject(project)
    expect(fallbackSnap.pixelLoad).toBe(3072 * 1280)
    expect(fallbackSnap.processorModel).toBe('NovaStar MCTRL4K')
  })
})

// @vitest-environment jsdom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { PDFDocument } from 'pdf-lib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createEmptyProject } from '../../src/domain/project/project-commands'
import {
  applyBrandingPreset,
  createDrawingPackFromProject,
  createEngineeringNotesPage,
  createOverviewPage,
  type ProjectDrawingPack,
} from '../../src/domain/documents/drawing-pack'
import { renderDrawingPackPrintHtml } from '../../src/domain/documents/project-document'
import { DocumentsView } from '../../src/features/documents/DocumentsView'
import { buildDrawingPackPdfBytes } from '../../src/features/documents/document-pdf-export'
import type { SentPixelMapPayload } from '../../src/features/pixel-map/sent-screens-store'
import type { ScreenMaskEntry } from '../../src/domain/mask/mask-model'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function setInputValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
  setter?.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
}

describe('DocumentsView & on-demand PDF export', () => {
  afterEach(() => {
    localStorage.clear()
    document.body.innerHTML = ''
  })

  it('switches layout presets cleanly without adding masks, attaches custom Saved Masks, and saves edits', async () => {
    const project = createEmptyProject('BELADI - LIWA')
    project.screens.push({
      id: 'scr-1',
      name: 'Led Screen 1',
      geometry: 'rectangular',
      widthM: 6,
      heightM: 2,
      pitchMm: 4.8,
      cabinetColumns: 12,
      cabinetRows: 4,
      cabinetWidthM: 0.5,
      cabinetHeightM: 0.5,
      cabinetPixelWidth: 104,
      cabinetPixelHeight: 104,
    })
    const sentMaps: SentPixelMapPayload[] = [
      {
        id: 'sent-1',
        label: 'Led Screen 1',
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
      },
    ]
    const savedMasks: ScreenMaskEntry[] = [
      {
        id: 'mask-1',
        screenId: 'sent-1',
        screenLabel: 'Led Screen 1',
        name: 'Beladi Custom Mask',
        shapes: [],
        maskColor: '#000000',
        invertMask: false,
        maskedDataUrl: 'data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%2F%3E',
        createdAt: 1,
        updatedAt: 1,
      },
    ]

    const onSavePack = vi.fn<(pack: ProjectDrawingPack) => Promise<void>>(async () => undefined)
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(
        <DocumentsView
          projectId="proj-1"
          project={project}
          studioEmail="engineer@mediaproav.com"
          sentPixelMaps={sentMaps}
          savedMasks={savedMasks}
          onSavePack={onSavePack}
        />,
      )
    })

    expect(container.textContent).toContain('Document Session')
    expect(container.textContent).toContain('12 (W) x 4 (H) (48 Tiles)')

    // Switch layout preset to 2 Side-by-Side and cleanly back to 1 Screen (no leftover cutout)
    const twoSideBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === '2 Side-by-Side') as HTMLButtonElement
    const oneScreenBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === '1 Screen') as HTMLButtonElement
    act(() => {
      twoSideBtn.click()
    })
    expect(container.querySelector('.doc-visuals-area.preset-side-by-side')).not.toBeNull()
    act(() => {
      oneScreenBtn.click()
    })
    expect(container.querySelector('.doc-visuals-area.preset-single')).not.toBeNull()
    expect(container.querySelector('.doc-slot-pair.has-cutout')).toBeNull()

    // Assign the custom mask created in the Mask session
    const maskSelect = container.querySelector('select[aria-label="Select saved mask for Led Screen 1"]') as HTMLSelectElement
    act(() => {
      setInputValue(maskSelect, 'mask-1')
    })
    expect(container.querySelector('.doc-slot-pair.has-cutout')).not.toBeNull()
    expect(container.querySelector('img[alt="Led Screen 1 custom mask"]')).not.toBeNull()

    // Switch back to Original Screen Only and verify mask disappears cleanly
    const modeSelect = container.querySelector('select[aria-label="Screen mask display for Led Screen 1"]') as HTMLSelectElement
    act(() => {
      setInputValue(modeSelect, 'original')
    })
    expect(container.querySelector('.doc-slot-pair.has-cutout')).toBeNull()

    // Turn Side-by-Side mask back on for saving check
    act(() => {
      setInputValue(modeSelect, 'side-by-side')
    })

    // Edit Title Block client & preset (no Studio Neutral preset should ever appear)
    const titleBlockTab = Array.from(container.querySelectorAll('[role="tab"]')).find((b) => b.textContent === 'Title Block') as HTMLButtonElement
    act(() => {
      titleBlockTab.click()
    })
    expect(container.textContent).not.toContain('Studio Neutral')
    const mediaproBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'mediaPro Preset') as HTMLButtonElement
    act(() => {
      mediaproBtn.click()
    })
    const clientInput = Array.from(container.querySelectorAll('label.doc-field')).find((l) => l.textContent?.includes('Client'))?.querySelector('input') as HTMLInputElement
    act(() => {
      setInputValue(clientInput, 'LINKVIVA')
    })
    expect(container.querySelector('.doc-title-block')?.textContent).toContain('LINKVIVA')

    // Switch to Delivery page and select Watchout 7 preset
    const pagesTab = Array.from(container.querySelectorAll('[role="tab"]')).find((b) => b.textContent?.startsWith('Pages')) as HTMLButtonElement
    act(() => {
      pagesTab.click()
    })
    const deliveryPageBtn = Array.from(container.querySelectorAll('.doc-page-item-main')).find((b) => b.textContent?.includes('Delivery')) as HTMLButtonElement
    act(() => {
      deliveryPageBtn.click()
    })
    const watchoutBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Watchout 7') as HTMLButtonElement
    act(() => {
      watchoutBtn.click()
    })
    expect(container.querySelector('.doc-delivery-box')?.textContent).toContain('DATATON WATCHOUT 7')

    // Save edited pack (no PDF created until Export PDF is explicitly invoked)
    const saveBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Save session') as HTMLButtonElement
    await act(async () => {
      saveBtn.click()
    })

    expect(onSavePack).toHaveBeenCalledTimes(1)
    const savedPack = onSavePack.mock.calls[0][0]
    expect(savedPack.titleBlock.client).toBe('LINKVIVA')
    expect(savedPack.pages[0].kind).toBe('screen-spec')
    if (savedPack.pages[0].kind === 'screen-spec') {
      expect(savedPack.pages[0].layoutPreset).toBe('single')
      expect(savedPack.pages[0].slots[0].maskId).toBe('mask-1')
      expect(savedPack.pages[0].slots[0].maskDisplayMode).toBe('side-by-side')
    }

    act(() => {
      root.unmount()
    })
  })

  it('builds a valid multi-page A3 landscape PDF via pdf-lib across all sheet types and safely handles non-WinAnsi characters', async () => {
    const project = createEmptyProject('HOUSE OF HORROR')
    project.screens.push({
      id: 's1',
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

    const blankLegalPack = createDrawingPackFromProject(project)
    expect(renderDrawingPackPrintHtml(blankLegalPack)).not.toContain('Copyright:')
    expect(renderDrawingPackPrintHtml(blankLegalPack)).not.toContain('Notification:')
    const blankLegalBytes = await buildDrawingPackPdfBytes(blankLegalPack)
    expect(blankLegalBytes.byteLength).toBeGreaterThan(1000)

    const pack = createDrawingPackFromProject(project)
    pack.titleBlock = applyBrandingPreset(pack.titleBlock, 'mediapro', true)
    pack.titleBlock.client = 'LINKVIVA'
    pack.pages.unshift(createOverviewPage({ sourceLabel: 'Front Facade Elevation', caption: 'Screens 01-05' }))
    pack.pages.push(createEngineeringNotesPage('Summary', '2 x 6 m wall', '<script>alert(1)</script>'))

    const bytes = await buildDrawingPackPdfBytes(pack)
    expect(bytes.byteLength).toBeGreaterThan(1000)

    const loaded = await PDFDocument.load(bytes)
    expect(loaded.getPageCount()).toBe(4)
    const firstPage = loaded.getPage(0)
    expect(firstPage.getWidth()).toBeCloseTo(1190.55, 1)
    expect(firstPage.getHeight()).toBeCloseTo(841.89, 1)

    const printHtml = renderDrawingPackPrintHtml(pack)
    expect(printHtml).not.toContain('<script>alert(1)</script>')
    expect(printHtml).toContain('&lt;script&gt;')
    expect(printHtml).toContain('LINKVIVA')
  })

  it('syncs drafts with a stateful parent without setState-during-render errors and keeps Saved locally when browsing pages', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const initialProject = createEmptyProject('SYNC TEST')
    initialProject.screens.push({
      id: 'scr-1',
      name: 'Center Wall',
      geometry: 'rectangular',
      widthM: 4,
      heightM: 2,
      pitchMm: 3.9,
      cabinetColumns: 8,
      cabinetRows: 4,
    })

    function Harness() {
      const [proj, setProj] = useState(initialProject)
      return (
        <DocumentsView
          projectId="proj-sync"
          project={proj}
          onDraftPackChange={(nextPack) =>
            setProj((prev) => ({ ...prev, documents: { ...prev.documents, pack: nextPack } }))
          }
          onSavePack={async (nextPack) => {
            setProj((prev) => ({ ...prev, documents: { ...prev.documents, pack: nextPack } }))
          }}
        />
      )
    }

    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(<Harness />)
    })

    const titleTab = Array.from(container.querySelectorAll('[role="tab"]')).find((b) => b.textContent === 'Title Block') as HTMLButtonElement
    act(() => {
      titleTab.click()
    })
    const venueInput = Array.from(container.querySelectorAll('label.doc-field')).find((l) => l.textContent?.includes('Venue'))?.querySelector('input') as HTMLInputElement
    act(() => {
      setInputValue(venueInput, 'Liwa Festival')
    })

    const saveBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Save session') as HTMLButtonElement
    await act(async () => {
      saveBtn.click()
    })
    expect(container.textContent).toContain('Saved locally')

    const deliveryChip = Array.from(container.querySelectorAll('.doc-strip-chip')).find((b) => b.textContent?.includes('RESOLUME')) as HTMLButtonElement
    act(() => {
      deliveryChip.click()
    })
    expect(container.textContent).toContain('Saved locally')
    expect(errorSpy).not.toHaveBeenCalled()

    errorSpy.mockRestore()
    act(() => {
      root.unmount()
    })
  })

  it('assigns a Saved Advanced Wiring Diagram with Signal & Electrical details and renders them cleanly in preview and PDF', async () => {
    const project = createEmptyProject('WIRING DOC SPEC')
    project.screens.push({
      id: 'scr-1',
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

    const advancedScreens: SentPixelMapPayload[] = [
      {
        id: 'adv-saved-1',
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
          screen: project.screens[0],
          unit: 'm',
          appearance: {} as never,
          customTextSynced: true,
          drawnLines: [],
          lineCounter: 1,
          settings: {} as never,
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
            processorNote: 'Planning check only · confirm processor model, receiving cards, scan mode, bit depth, and manufacturer limits.',
            portPlanStatus: 'blocked',
            requiredChains: 20,
            availableActivePorts: 16,
            portAssignments: [],
            portSparePorts: [],
            portPlanWarnings: ['Chains cannot be assigned within the available active ports.'],
            signalWarnings: [],
            dataCables: 240,
            powerCables: 240,
            dataLengthM: 84.5,
            powerLengthM: 120.0,
            cableNote: 'Planning estimate · confirm physical routing and manufacturer cable limits before installation.',
            powerBasisLabel: 'W/m²',
            powerMaxW: 600,
            circuitAmps: 32,
            circuitUtilizationPct: 80,
            powerStatus: 'planning',
            powerMaximumW: 36000,
            powerTypicalW: 18000,
            powerPlannedMaxW: 41400,
            powerCurrentA: 180.0,
            powerWarnings: [],
            powerNote: 'Planning estimate · electrical design requires verified product data and qualified review.',
            circuitEstimate: {
              circuitsRequired: 8,
              currentPerCircuitA: 22.5,
              basisLabel: '32 A @ 80%',
              note: 'Distribute load evenly across 3-phase distros.',
            },
            supportStatus: 'planning',
            displayWeightKg: 1920.0,
            designWeightKg: 2400.0,
            supportWarnings: [],
            supportNote: 'Planning estimate · not structural approval; verify with a qualified engineer.',
          },
        },
      },
    ]

    const onSavePack = vi.fn<(pack: ProjectDrawingPack) => Promise<void>>(async () => undefined)
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(
        <DocumentsView
          projectId="proj-wiring"
          project={project}
          advancedScreens={advancedScreens}
          onSavePack={onSavePack}
        />,
      )
    })

    // Add Wiring Sheet from toolbar / switch via Saved Advanced Wiring Diagrams selector
    const addWiringSheetBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('+ Wiring Sheet'),
    ) as HTMLButtonElement
    expect(addWiringSheetBtn).toBeDefined()

    const wiringSelect = container.querySelector(
      'select[aria-label="Saved Advanced Wiring Diagrams"]',
    ) as HTMLSelectElement
    expect(wiringSelect).not.toBeNull()
    expect(wiringSelect.textContent).toContain('Main wall (Wiring)')

    // Switch to the auto-generated Wiring sheet
    const wiringChip = Array.from(container.querySelectorAll('.doc-strip-chip')).find((b) =>
      b.textContent?.includes('WIRING DIAGRAM'),
    ) as HTMLButtonElement
    expect(wiringChip).toBeDefined()
    act(() => {
      wiringChip.click()
    })

    // On a Wiring sheet, only Saved Advanced Wiring Diagrams selector is shown (no Add from Project / Mask fields)
    expect(container.querySelector('select[aria-label="Saved Advanced Wiring Diagrams"]')).not.toBeNull()
    expect(container.querySelector('select[aria-label="Select screen or canvas to add"]')).toBeNull()
    expect(container.querySelector('select[aria-label^="Screen mask display"]')).toBeNull()
    expect(container.querySelector('select[aria-label^="Select saved mask"]')).toBeNull()
    expect(container.textContent).not.toContain('Display Label')
    expect(container.textContent).not.toContain('Assigned Source')

    // Click + Wiring Sheet explicitly and verify same clean wiring-only controls
    act(() => {
      addWiringSheetBtn.click()
    })
    expect(container.querySelector('select[aria-label="Select screen or canvas to add"]')).toBeNull()
    expect(container.querySelector('select[aria-label^="Screen mask display"]')).toBeNull()

    // Verify preview shows both 2 · Signal & processor plan and 3 · Electrical & rigging estimate
    const engDock = container.querySelector('.doc-bottom-engineering-dock')
    expect(engDock).not.toBeNull()
    expect(engDock?.textContent).toContain('2 · Signal & processor plan')
    expect(engDock?.textContent).toContain('NovaStar MCTRL4K')
    expect(engDock?.textContent).toContain('780,000 px/port')
    expect(engDock?.textContent).toContain('44.7%')
    expect(engDock?.textContent).toContain('Required chains: 20')
    expect(engDock?.textContent).toContain('3 · Electrical & rigging estimate')
    expect(engDock?.textContent).toContain('36000 W')
    expect(engDock?.textContent).toContain('1920.0 kg')

    // Click + Add Wiring on a fresh Screen Sheet too
    const addScreenBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent === '+ Screen Sheet',
    ) as HTMLButtonElement
    act(() => {
      addScreenBtn.click()
    })
    const addWiringBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent === '+ Add Wiring',
    ) as HTMLButtonElement
    act(() => {
      addWiringBtn.click()
    })
    expect(container.querySelector('.doc-bottom-engineering-dock')?.textContent).toContain('NovaStar MCTRL4K')

    const saveBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Save session') as HTMLButtonElement
    await act(async () => {
      saveBtn.click()
    })
    const savedPack = onSavePack.mock.calls[0][0]

    // Export both A3 and A4 PDFs cleanly without errors
    const a3Bytes = await buildDrawingPackPdfBytes(savedPack)
    expect(a3Bytes.byteLength).toBeGreaterThan(1500)
    const loadedA3 = await PDFDocument.load(a3Bytes)
    expect(loadedA3.getPageCount()).toBeGreaterThanOrEqual(2)

    const a4Bytes = await buildDrawingPackPdfBytes({ ...savedPack, pageSize: 'a4-landscape' })
    expect(a4Bytes.byteLength).toBeGreaterThan(1500)

    const html = renderDrawingPackPrintHtml(savedPack)
    expect(html).toContain('2 · Signal &amp; processor plan')
    expect(html).toContain('3 · Electrical &amp; rigging estimate')

    act(() => {
      root.unmount()
    })
  })
})

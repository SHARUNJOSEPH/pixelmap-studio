// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { PixelMapView } from '../../src/features/pixel-map/PixelMapView'
import { CanvasMapView } from '../../src/features/canvas-map/CanvasMapView'
import { clearCanvasComposition, clearSavedCanvases, filterAndSortSentScreens, loadCanvasComposition, loadSavedCanvases, parseSentScreensJson, type SentPixelMapPayload } from '../../src/features/pixel-map/sent-screens-store'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function setNativeInput(el: HTMLInputElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  const desc = Object.getOwnPropertyDescriptor(proto, 'value')
  desc?.set?.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
}

describe('Screens sent to CanvasMap list and Imported PixelMap List', () => {
  it('migrates legacy CanvasMap screen-list records into current payloads', () => {
    const imported = parseSentScreensJson(JSON.stringify([{
      id: 1795887537701,
      type: 'image',
      filename: 'R3',
      dataUrl: 'data:image/png;base64,legacy',
      thumbnailUrl: 'data:image/png;base64,legacy-thumb',
      details: { panelsWidth: 22, panelsHeight: 9, resWidth: 2288, resHeight: 936, actualWidth: 11, actualHeight: 4.5, unit: 'meter' },
      pixelMapState: { removedPanels: ['6,0', '0,9', '99,99'] },
    }]))

    expect(imported).toHaveLength(1)
    expect(imported[0]).toMatchObject({
      id: '1795887537701',
      label: 'R3',
      columns: 22,
      rows: 9,
      widthPx: 2288,
      heightPx: 936,
      widthM: 11,
      heightM: 4.5,
      cabinetPixelWidth: 104,
      cabinetPixelHeight: 104,
      disabledPanels: ['0,6', '9,0'],
      dataUrl: 'data:image/png;base64,legacy',
      thumbnailUrl: 'data:image/png;base64,legacy-thumb',
    })
  })

  it('filters and sorts sent screens by search query, name, resolution, and recent timestamp', () => {
    const sample: SentPixelMapPayload[] = [
      { id: '1', label: 'Beta Screen', columns: 4, rows: 2, widthPx: 512, heightPx: 256, disabledPanels: [], dataUrl: '', createdAt: 100 },
      { id: '2', label: 'Alpha Main', columns: 12, rows: 6, widthPx: 1536, heightPx: 768, disabledPanels: [], dataUrl: '', createdAt: 200 },
    ]
    expect(filterAndSortSentScreens(sample, '', 'recent').map((i) => i.id)).toEqual(['2', '1'])
    expect(filterAndSortSentScreens(sample, '', 'name').map((i) => i.label)).toEqual(['Alpha Main', 'Beta Screen'])
    expect(filterAndSortSentScreens(sample, '', 'res').map((i) => i.id)).toEqual(['2', '1'])
    expect(filterAndSortSentScreens(sample, '1536x768', 'recent').map((i) => i.id)).toEqual(['2'])
  })

  it('adds screens on Send to Canvas, supports Load, Save, Rename, Delete, and Clear all in PixelMapView', () => {
    const onSendToCanvas = vi.fn()
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(
        <PixelMapView
          columns={12}
          rows={6}
          screenName="Led Screen 1"
          disabledPanels={['0,0']}
          onSendToCanvas={onSendToCanvas}
        />,
      )
    })

    expect(container.textContent).toContain('Screens sent to CanvasMap list')
    expect(container.textContent).toContain('No screens sent yet')

    // Send first screen
    const sendBtn = container.querySelector('.canvas-send-btn') as HTMLButtonElement
    expect(sendBtn).not.toBeNull()
    act(() => { sendBtn.click() })

    expect(onSendToCanvas).toHaveBeenCalledTimes(1)
    expect(container.querySelector('.sent-count-badge')?.textContent).toBe('1 item')
    expect(container.querySelector('.sent-title')?.textContent).toBe('Led Screen 1')
    expect(container.querySelector('.sent-meta')?.textContent).toContain('1536×768px | 12×6 panels')

    // Change identity name and send a second screen
    const nameInput = container.querySelector('.pixel-map-identity input') as HTMLInputElement
    act(() => { setNativeInput(nameInput, 'Led Screen 2') })
    act(() => { sendBtn.click() })

    expect(container.querySelector('.sent-count-badge')?.textContent).toBe('2 items')
    expect([...container.querySelectorAll('.sent-title')].map((el) => el.textContent)).toContain('Led Screen 2')

    // Search filters visible cards
    const searchInput = container.querySelector('input[aria-label="Search sent screens"]') as HTMLInputElement
    act(() => { setNativeInput(searchInput, 'Led Screen 1') })
    expect(container.querySelector('.sent-count-badge')?.textContent).toBe('1 shown | 2 total')
    expect(container.querySelectorAll('.sent-item')).toHaveLength(1)

    // Clear search
    act(() => { setNativeInput(searchInput, '') })
    expect(container.querySelectorAll('.sent-item')).toHaveLength(2)

    // Rename first item
    const renameBtn = [...container.querySelectorAll('.sent-item .sent-actions button')].find((b) => b.textContent === 'Rename') as HTMLButtonElement
    act(() => { renameBtn.click() })
    const renameInput = container.querySelector('.sent-rename-row input') as HTMLInputElement
    act(() => {
      setNativeInput(renameInput, 'Main Stage Wall')
      renameInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    expect([...container.querySelectorAll('.sent-title')].map((el) => el.textContent)).toContain('Main Stage Wall')

    // Load restored screen item back into PixelMap
    const loadBtns = [...container.querySelectorAll('.sent-item .sent-actions button')].filter((b) => b.textContent === 'Load') as HTMLButtonElement[]
    act(() => { loadBtns[0].click() })
    expect(nameInput.value).toBe('Main Stage Wall')

    // Delete single item
    const deleteBtns = [...container.querySelectorAll('.sent-item .sent-actions button')].filter((b) => b.textContent === 'Delete') as HTMLButtonElement[]
    act(() => { deleteBtns[0].click() })
    expect(container.querySelectorAll('.sent-item')).toHaveLength(1)

    // Clear all with inline confirm
    const clearAllBtn = [...container.querySelectorAll('.sent-screens-controls button')].find((b) => b.textContent === 'Clear all') as HTMLButtonElement
    act(() => { clearAllBtn.click() })
    const confirmClearBtn = [...container.querySelectorAll('.sent-screens-controls button')].find((b) => b.textContent === 'Confirm clear') as HTMLButtonElement
    act(() => { confirmClearBtn.click() })
    expect(container.querySelectorAll('.sent-item')).toHaveLength(0)

    act(() => { root.unmount() })
    container.remove()
  })

  it('displays Imported PixelMap List in CanvasMapView and supports placing multiple screens and deleting items', () => {
    const items: SentPixelMapPayload[] = [
      { id: 'pm-1', label: 'Center Wall', columns: 12, rows: 6, widthPx: 1536, heightPx: 768, disabledPanels: [], dataUrl: '', createdAt: 100 },
      { id: 'pm-2', label: 'Side Wing', columns: 4, rows: 6, widthPx: 512, heightPx: 768, disabledPanels: [], dataUrl: '', createdAt: 200 },
    ]
    const onSentPixelMapsChange = vi.fn()
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(
        <CanvasMapView
          columns={12}
          rows={6}
          sentPixelMaps={items}
          onSentPixelMapsChange={onSentPixelMapsChange}
        />,
      )
    })

    expect(container.textContent).toContain('Imported PixelMap List')
    expect(container.querySelectorAll('.imported-map-item')).toHaveLength(2)
    expect(container.textContent).toContain('Center Wall')
    expect(container.textContent).toContain('Side Wing')

    // Place second screen onto canvas and verify inspector updates to Side Wing
    const placeBtns = [...container.querySelectorAll('.imported-map-actions button')].filter((b) => b.textContent === 'Place') as HTMLButtonElement[]
    act(() => { placeBtns[1].click() })
    expect(container.querySelector('.canvas-object-inspector')?.textContent).toContain('Side Wing')

    // Resize + changes W/H and Original size restores exact pixel size (512x768)
    const resizePlusBtn = [...container.querySelectorAll('.canvas-editor-toolbar button')].find((b) => b.textContent === 'Resize +') as HTMLButtonElement
    const originalSizeBtn = [...container.querySelectorAll('.canvas-editor-toolbar button')].find((b) => b.textContent === 'Original size') as HTMLButtonElement
    const wInput = container.querySelector('input[aria-label="Selected screen W"]') as HTMLInputElement
    const hInput = container.querySelector('input[aria-label="Selected screen H"]') as HTMLInputElement
    expect(wInput.value).toBe('512')
    expect(hInput.value).toBe('768')
    act(() => { resizePlusBtn.click() })
    expect(Number(wInput.value)).toBeGreaterThan(512)
    expect(Number(hInput.value)).toBeGreaterThan(768)
    act(() => { originalSizeBtn.click() })
    expect(wInput.value).toBe('512')
    expect(hInput.value).toBe('768')

    // Magnet toggle enables/disables magnetic snapping while dragging screens on the canvas
    const magnetBtn = [...container.querySelectorAll('.canvas-editor-toolbar button')].find((b) => b.textContent?.startsWith('Magnet:')) as HTMLButtonElement
    expect(magnetBtn).toBeDefined()
    expect(magnetBtn.textContent).toBe('Magnet: On')
    expect(magnetBtn.getAttribute('aria-pressed')).toBe('true')
    act(() => { magnetBtn.click() })
    expect(magnetBtn.textContent).toBe('Magnet: Off')
    expect(magnetBtn.getAttribute('aria-pressed')).toBe('false')
    act(() => { magnetBtn.click() })
    expect(magnetBtn.textContent).toBe('Magnet: On')

    // Editing Canvas Width (px) / Height (px) does not clamp mid-typing (e.g. '' -> '1' -> '19' -> '1920')
    const widthInput = container.querySelector('input[aria-label="Canvas width (px)"]') as HTMLInputElement
    const heightInput = container.querySelector('input[aria-label="Canvas height (px)"]') as HTMLInputElement
    act(() => { setNativeInput(widthInput, '') })
    expect(widthInput.value).toBe('')
    act(() => { setNativeInput(widthInput, '1') })
    expect(widthInput.value).toBe('1')
    act(() => { setNativeInput(widthInput, '1920') })
    expect(widthInput.value).toBe('1920')
    act(() => { setNativeInput(heightInput, '1080') })
    expect(heightInput.value).toBe('1080')
    const canvasEl = container.querySelector('canvas[aria-label="CanvasMap; drag the LED screen to position it"]') as HTMLCanvasElement
    expect(canvasEl.width).toBe(1920)
    expect(canvasEl.height).toBe(1080)

    // Delete item notifies parent handler
    const delBtn = container.querySelector('button[aria-label="Delete imported Side Wing"]') as HTMLButtonElement
    act(() => { delBtn.click() })
    expect(onSentPixelMapsChange).toHaveBeenCalledWith([items[0]])

    act(() => { root.unmount() })
    container.remove()
  })

  it('uses an isolated wiring diagram copy and separate Saved Advanced Wiring Diagrams list inside Advanced options', () => {
    const savedNormalScreens: SentPixelMapPayload[] = [
      { id: 'sent-side', label: 'Side Wing 4x2', columns: 4, rows: 2, widthPx: 512, heightPx: 256, disabledPanels: [], dataUrl: '', createdAt: 50 },
    ]
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(
        <PixelMapView
          columns={12}
          rows={6}
          screenName="Main Wall"
          sentPixelMaps={savedNormalScreens}
          onSentPixelMapsChange={() => undefined}
        />,
      )
    })

    const advanced = container.querySelector('.pixel-map-advanced')!
    expect(advanced.textContent).toContain('1 · Wiring diagram copy')
    expect(advanced.textContent).toContain('2 · Signal & processor plan')
    expect(advanced.textContent).toContain('3 · Electrical & rigging estimate')
    expect(advanced.textContent).toContain('4 · Separate advanced list')
    expect(advanced.textContent).toContain('Saved Advanced Wiring Diagrams')
    const drawModeToggle = advanced.querySelector('.style-row-head .toggle-pill') as HTMLButtonElement
    expect(drawModeToggle).not.toBeNull()
    expect(drawModeToggle.textContent).toBe('On')
    expect(drawModeToggle.className).toContain('is-on')

    // Main gallery still has 1 normal screen and Advanced gallery starts empty (0 items)
    const normalGallery = container.querySelector('.sent-screens-section:not(.adv-sent-section)')!
    const advGallery = container.querySelector('.adv-sent-section')!
    expect(normalGallery.querySelectorAll('.sent-item')).toHaveLength(1)
    expect(advGallery.querySelectorAll('.sent-item')).toHaveLength(0)

    // Switch Reference screen in Advanced options to saved 4x2 screen without affecting main 12x6 PixelMap
    const refSelect = advanced.querySelector('select[aria-label="Reference screen for wiring diagram"]') as HTMLSelectElement
    act(() => { setNativeInput(refSelect, 'sent-side') })
    expect(advanced.querySelector('.pixel-map-canvas-help')?.textContent).toContain('4×2 panels · 512×256 px')
    expect(container.querySelector('.pixel-map-stage .pixel-map-canvas-help')?.textContent).toContain('12×6')

    // Apply a topology preset on the isolated wiring copy and save to Advanced Wiring List
    const topoBtn = advanced.querySelector('.topology-btn') as HTMLButtonElement
    act(() => { topoBtn.click() })
    expect(advanced.querySelector('.smart-port-breakdown')?.textContent).toContain('Routed across')
    const saveWiringBtn = advanced.querySelector('.canvas-send-btn') as HTMLButtonElement
    expect(saveWiringBtn.textContent).toBe('Save Wiring Copy')
    act(() => { saveWiringBtn.click() })

    expect(advGallery.querySelectorAll('.sent-item')).toHaveLength(1)
    expect(advGallery.querySelector('.sent-title')?.textContent).toBe('Side Wing 4x2 (Wiring)')
    // Normal Sent Screens list stays completely untouched (still 1 item)
    expect(normalGallery.querySelectorAll('.sent-item')).toHaveLength(1)

    // Switch back to active 12x6 screen, test 50Hz -> 120Hz live port capacity & smart re-routing
    act(() => { setNativeInput(refSelect, 'active') })
    const hzSelect = advanced.querySelector('select[aria-label="Refresh rate (Hz)"]') as HTMLSelectElement
    expect(hzSelect).not.toBeNull()
    act(() => { setNativeInput(hzSelect, '50') })
    expect(advanced.querySelector('.adv-processor-quick-meta')?.textContent?.replace(/,/g, '')).toContain('780000 px')

    act(() => { topoBtn.click() })
    expect(advanced.querySelectorAll('.smart-port-list li')).toHaveLength(2)

    // Doubling refresh rate to 120 Hz halves port cap -> automatically re-routes into 4 ports!
    act(() => { setNativeInput(hzSelect, '120') })
    expect(advanced.querySelector('.adv-processor-quick-meta')?.textContent?.replace(/,/g, '')).toContain('325000 px')
    expect(advanced.querySelectorAll('.smart-port-list li')).toHaveLength(4)

    // Switch to Custom Port (Select Port & Tiles) -> turns Draw Mode Off and shows real-time Port Meter + Limit Guard
    const routingSelect = advanced.querySelector('select[aria-label="Smart topology routing mode"]') as HTMLSelectElement
    act(() => { setNativeInput(routingSelect, 'custom-port') })
    expect(drawModeToggle.textContent).toBe('Off')
    const portSelect = advanced.querySelector('select[aria-label="Target port for cabling"]') as HTMLSelectElement
    expect(portSelect).not.toBeNull()
    expect(portSelect.value).toBe('1')
    expect(advanced.querySelector('[aria-label="Real-time selected port capacity"]')?.textContent).toContain('Port 1 Routed')
    expect(advanced.querySelector('[aria-label="Real-time selected port capacity"]')?.textContent).toContain('18 panels')

    // Drag across top 3 rows (12x3 = 36 tiles = 589,824 px) -> at 120 Hz (325,000 px limit), caps selection cleanly to 19 tiles!
    const advCanvas = advanced.querySelector('canvas[aria-label*="Wiring diagram copy"]') as HTMLCanvasElement
    expect(advCanvas).not.toBeNull()
    vi.spyOn(advCanvas, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, right: 1536, bottom: 768, width: 1536, height: 768, x: 0, y: 0, toJSON: () => ({}),
    })
    act(() => {
      advCanvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: 64, clientY: 64, bubbles: true }))
      advCanvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 1472, clientY: 320, bubbles: true }))
      advCanvas.dispatchEvent(new PointerEvent('pointerup', { clientX: 1472, clientY: 320, bubbles: true }))
    })
    const hudText = advanced.querySelector('[aria-label="Live port selection meter"]')?.textContent?.replace(/,/g, '') ?? ''
    expect(hudText).toContain('Port 1 · 19 selected')
    expect(hudText).toContain('311296 / 325000 px (96%)')
    expect(hudText).toContain('17 cabinets excluded')

    // Clear canvas first, then route Port 1 custom selection cleanly and add Port 2 independently
    const clearBtn = [...advanced.querySelectorAll('.pixel-map-advanced-topology button')].find((b) => b.textContent === 'Clear') as HTMLButtonElement
    act(() => { clearBtn.click() })
    act(() => {
      advCanvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: 64, clientY: 64, bubbles: true }))
      advCanvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 1472, clientY: 320, bubbles: true }))
      advCanvas.dispatchEvent(new PointerEvent('pointerup', { clientX: 1472, clientY: 320, bubbles: true }))
    })
    act(() => { topoBtn.click() })
    expect(advanced.querySelectorAll('.smart-port-list li')).toHaveLength(1)
    expect(advanced.querySelector('.smart-port-list')?.textContent).toContain('Port 1: 19 panels')

    act(() => { setNativeInput(portSelect, '2') })
    act(() => {
      advCanvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: 64, clientY: 576, bubbles: true }))
      advCanvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 192, clientY: 576, bubbles: true }))
      advCanvas.dispatchEvent(new PointerEvent('pointerup', { clientX: 192, clientY: 576, bubbles: true }))
    })
    expect(advanced.querySelector('[aria-label="Real-time selected port capacity"]')?.textContent?.replace(/,/g, '')).toContain('Selected → Port 22 panels · 10%32768 / 325000 px')
    act(() => { topoBtn.click() })
    expect(advanced.querySelectorAll('.smart-port-list li')).toHaveLength(2)
    expect(advanced.querySelector('.smart-port-list')?.textContent).toContain('Port 2: 2 panels')

    act(() => { root.unmount() })
    container.remove()
  })

  it('supports adding multiple processors for a single screen and mapping multiple displays onto one shared processor', () => {
    const wingScreen: SentPixelMapPayload = {
      id: 'sent-wing',
      label: 'Stage Side Wing',
      dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      columns: 4,
      rows: 4,
      widthPx: 512,
      heightPx: 512,
      disabledPanels: [],
      createdAt: 2000,
    }

    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    act(() => {
      root.render(
        <PixelMapView
          columns={12}
          rows={6}
          screenName="Stage Main"
          sentPixelMaps={[wingScreen]}
          onSentPixelMapsChange={vi.fn()}
        />,
      )
    })

    const advanced = container.querySelector('.pixel-map-advanced')!
    const archSelect = advanced.querySelector('select[aria-label="Mapping architecture"]') as HTMLSelectElement
    expect(archSelect.value).toBe('single-screen')

    // 1. Add Processor 2 for a multi-processor rig and route Port 1 on P1 and Port 1 on P2 independently
    const addProcBtn = [...advanced.querySelectorAll('button')].find((b) => b.textContent?.includes('+ Add Processor')) as HTMLButtonElement
    expect(addProcBtn).not.toBeUndefined()
    act(() => { addProcBtn.click() })
    expect(advanced.querySelectorAll('.adv-rig-chip')).toHaveLength(2)
    expect(advanced.textContent).toContain('Rig total:')

    const routingSelect = advanced.querySelector('select[aria-label="Smart topology routing mode"]') as HTMLSelectElement
    act(() => { setNativeInput(routingSelect, 'custom-port') })
    const procTargetSelect = advanced.querySelector('select[aria-label="Target processor for cabling"]') as HTMLSelectElement
    expect(procTargetSelect).not.toBeNull()
    act(() => { setNativeInput(procTargetSelect, '1') })

    const advCanvas = advanced.querySelector('canvas[aria-label*="Wiring diagram copy"]') as HTMLCanvasElement
    vi.spyOn(advCanvas, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, right: 1536, bottom: 768, width: 1536, height: 768, x: 0, y: 0, toJSON: () => ({}),
    })
    act(() => {
      advCanvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: 64, clientY: 64, bubbles: true }))
      advCanvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 448, clientY: 192, bubbles: true }))
      advCanvas.dispatchEvent(new PointerEvent('pointerup', { clientX: 448, clientY: 192, bubbles: true }))
    })
    const topoBtn = advanced.querySelector('.topology-btn') as HTMLButtonElement
    act(() => { topoBtn.click() })

    act(() => { setNativeInput(procTargetSelect, '2') })
    act(() => {
      advCanvas.dispatchEvent(new PointerEvent('pointerdown', { clientX: 832, clientY: 64, bubbles: true }))
      advCanvas.dispatchEvent(new PointerEvent('pointermove', { clientX: 1088, clientY: 192, bubbles: true }))
      advCanvas.dispatchEvent(new PointerEvent('pointerup', { clientX: 1088, clientY: 192, bubbles: true }))
    })
    act(() => { topoBtn.click() })

    const chainTexts = [...advanced.querySelectorAll('.smart-port-list li')].map((el) => el.textContent ?? '')
    expect(chainTexts.some((t) => t.includes('P1·Port 1'))).toBe(true)
    expect(chainTexts.some((t) => t.includes('P2·Port 1'))).toBe(true)

    // 2. Switch to "Same Processor (Multiple Displays)" and route Stage Main + Stage Side Wing on Processor 1
    act(() => { setNativeInput(archSelect, 'multi-display') })
    expect(advanced.querySelector('.adv-multi-display-box')?.textContent).toContain('Stage Main')
    expect(advanced.querySelector('.adv-multi-display-box')?.textContent).toContain('Stage Side Wing')
    expect(advanced.querySelectorAll('.adv-region-pill')).toHaveLength(2)
    expect(advanced.querySelector('.pixel-map-canvas-help')?.textContent).toContain('2 displays')

    // Click first region pill ("Stage Main") to select it into Port 1 on the shared processor (capped to 39 panels / 650k px port ceiling)
    const firstRegionPill = advanced.querySelectorAll('.adv-region-pill')[0] as HTMLButtonElement
    act(() => { firstRegionPill.click() })
    act(() => { topoBtn.click() })

    // Select Port 2 and click second region pill ("Stage Side Wing") -> route onto Port 2
    const portSelect = advanced.querySelector('select[aria-label="Target port for cabling"]') as HTMLSelectElement
    act(() => { setNativeInput(portSelect, '2') })
    const secondRegionPill = advanced.querySelectorAll('.adv-region-pill')[1] as HTMLButtonElement
    act(() => { secondRegionPill.click() })
    act(() => { topoBtn.click() })

    const sharedChains = [...advanced.querySelectorAll('.smart-port-list li')].map((el) => el.textContent ?? '')
    expect(sharedChains.some((t) => t.includes('Port 1') && t.includes('39 panels'))).toBe(true)
    expect(sharedChains.some((t) => t.includes('Port 2') && t.includes('16 panels'))).toBe(true)

    act(() => { root.unmount() })
    container.remove()
  })

  it('supports straight row-per-port routing on single-processor walls and Left/Right, Top/Bottom, and Sequential zones on multi-processor rigs', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    act(() => {
      root.render(<PixelMapView columns={12} rows={6} screenName="Site Wall" />)
    })

    const advanced = container.querySelector('.pixel-map-advanced')!
    const hzSelect = advanced.querySelector('select[aria-label="Refresh rate (Hz)"]') as HTMLSelectElement
    const routingSelect = advanced.querySelector('select[aria-label="Smart topology routing mode"]') as HTMLSelectElement
    const topoBtn = advanced.querySelector('.topology-btn') as HTMLButtonElement

    // At 120 Hz (19 panels/port = 1.58 rows), straight row-per-port routes 6 clean rows of 12 panels
    act(() => { setNativeInput(hzSelect, '120') })
    act(() => { setNativeInput(routingSelect, 'row-per-port') })
    act(() => { topoBtn.click() })

    const singleStraightItems = [...advanced.querySelectorAll('.smart-port-list li')].map((el) => el.textContent ?? '')
    expect(singleStraightItems).toHaveLength(6)
    expect(singleStraightItems.every((text) => text.includes('12 panels'))).toBe(true)

    // Add Processor 2 -> splits automatically into Left Half (P1: 6x6) and Right Half (P2: 6x6)
    const addProcBtn = [...advanced.querySelectorAll('button')].find((b) => b.textContent?.includes('+ Add Processor')) as HTMLButtonElement
    act(() => { addProcBtn.click() })

    const zoneSelect = advanced.querySelector('select[aria-label="Processor zone split mode"]') as HTMLSelectElement
    expect(zoneSelect).not.toBeNull()
    expect(zoneSelect.value).toBe('left-right')

    const leftRightItems = [...advanced.querySelectorAll('.smart-port-list li')].map((el) => el.textContent ?? '')
    expect(leftRightItems).toHaveLength(12)
    expect(leftRightItems.filter((t) => t.includes('P1·')).every((t) => t.includes('6 panels'))).toBe(true)
    expect(leftRightItems.filter((t) => t.includes('P2·')).every((t) => t.includes('6 panels'))).toBe(true)

    // Switch to Top/Bottom bands -> Top 3 rows on P1 (12 panels/port), Bottom 3 rows on P2 (12 panels/port)
    act(() => { setNativeInput(zoneSelect, 'top-bottom') })
    const topBottomItems = [...advanced.querySelectorAll('.smart-port-list li')].map((el) => el.textContent ?? '')
    expect(topBottomItems).toHaveLength(6)
    expect(topBottomItems.filter((t) => t.includes('P1·')).every((t) => t.includes('12 panels'))).toBe(true)
    expect(topBottomItems.filter((t) => t.includes('P2·')).every((t) => t.includes('12 panels'))).toBe(true)

    // Switch to Sequential overflow in auto-port mode -> packs P1 ports to 120 Hz capacity before spilling onto P2
    act(() => { setNativeInput(routingSelect, 'auto-port') })
    act(() => { setNativeInput(zoneSelect, 'sequential') })
    const seqItems = [...advanced.querySelectorAll('.smart-port-list li')].map((el) => el.textContent ?? '')
    expect(seqItems.every((t) => t.includes('P1·'))).toBe(true)
    expect(seqItems[0]).toContain('19 panels')

    act(() => { root.unmount() })
    container.remove()
  })

  it('scales 4K CanvasMap backing transform without double-multiplying CSS zoom on Fit screen', () => {
    const setTransform = vi.fn()
    const fillRect = vi.fn()
    const ctxStub = {
      setTransform,
      fillRect,
      strokeRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      drawImage: vi.fn(),
      fillText: vi.fn(),
      fillStyle: '#000',
      strokeStyle: '#000',
      lineWidth: 1,
      font: '24px Segoe UI',
      textAlign: 'center',
    } as unknown as CanvasRenderingContext2D
    const getContextSpy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctxStub)

    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    try {
      act(() => {
        root.render(<CanvasMapView columns={12} rows={6} />)
      })

      const viewport = container.querySelector('.canvas-map-editor-viewport') as HTMLDivElement
      vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue({
        left: 0, top: 0, right: 1000, bottom: 500, width: 1000, height: 500, x: 0, y: 0, toJSON: () => ({}),
      })

      const fitBtn = [...container.querySelectorAll('.canvas-editor-toolbar button')].find((b) => b.textContent === 'Fit screen') as HTMLButtonElement
      const oneToOneBtn = [...container.querySelectorAll('.canvas-editor-toolbar button')].find((b) => b.textContent === '1:1') as HTMLButtonElement
      const canvasEl = container.querySelector('canvas[aria-label="CanvasMap; drag the LED screen to position it"]') as HTMLCanvasElement

      setTransform.mockClear()
      act(() => { oneToOneBtn.click() })
      expect(canvasEl.style.width).toBe('3840px')
      expect(canvasEl.style.height).toBe('2160px')
      expect(setTransform).toHaveBeenLastCalledWith(1, 0, 0, 1, 0, 0)

      setTransform.mockClear()
      act(() => { fitBtn.click() })
      expect(Number.parseInt(canvasEl.style.width, 10)).toBeLessThanOrEqual(962)
      expect(Number.parseInt(canvasEl.style.height, 10)).toBeLessThanOrEqual(462)
      // Transform must match canvas backing resolution (1:1 DPR), never dpr * zoom
      expect(setTransform).toHaveBeenLastCalledWith(1, 0, 0, 1, 0, 0)
    } finally {
      getContextSpy.mockRestore()
      act(() => { root.unmount() })
      container.remove()
    }
  })

  it('persists placed multi-screen CanvasMap composition and canvas settings across unmount/refresh', () => {
    const projectId = 'test-canvas-persist'
    clearCanvasComposition(projectId)
    const items: SentPixelMapPayload[] = [
      { id: 'pm-a', label: 'Center Wall', columns: 12, rows: 6, widthPx: 1536, heightPx: 768, disabledPanels: [], dataUrl: '', createdAt: 100 },
      { id: 'pm-b', label: 'Side Wing', columns: 4, rows: 6, widthPx: 512, heightPx: 768, disabledPanels: [], dataUrl: '', createdAt: 200 },
    ]

    const container1 = document.createElement('div')
    document.body.appendChild(container1)
    const root1 = createRoot(container1)
    try {
      act(() => {
        root1.render(<CanvasMapView projectId={projectId} columns={12} rows={6} sentPixelMaps={items} />)
      })

      // Place second screen onto canvas so 2 screens are arranged
      const placeBtns = [...container1.querySelectorAll('.imported-map-actions button')].filter((b) => b.textContent === 'Place') as HTMLButtonElement[]
      act(() => { placeBtns[1].click() })

      const xInput = container1.querySelector('input[aria-label="Selected screen X"]') as HTMLInputElement
      const wInput = container1.querySelector('input[aria-label="Selected screen W"]') as HTMLInputElement
      const canvasWInput = container1.querySelector('input[aria-label="Canvas width (px)"]') as HTMLInputElement
      act(() => {
        setNativeInput(xInput, '1700')
        setNativeInput(wInput, '640')
        setNativeInput(canvasWInput, '2560')
      })
      act(() => { root1.unmount() })
      container1.remove()

      // Remount (simulating page refresh) and confirm both screens + positions + canvas dimensions survive
      const saved = loadCanvasComposition(projectId)
      expect(saved?.objects).toHaveLength(2)

      const container2 = document.createElement('div')
      document.body.appendChild(container2)
      const root2 = createRoot(container2)
      try {
        act(() => {
          root2.render(<CanvasMapView projectId={projectId} columns={12} rows={6} sentPixelMaps={items} />)
        })

        expect((container2.querySelector('input[aria-label="Canvas width (px)"]') as HTMLInputElement).value).toBe('2560')
        expect(container2.querySelector('.canvas-object-inspector')?.textContent).toContain('Side Wing')
        expect((container2.querySelector('input[aria-label="Selected screen X"]') as HTMLInputElement).value).toBe('1700')
        expect((container2.querySelector('input[aria-label="Selected screen W"]') as HTMLInputElement).value).toBe('640')

        // Removing Side Wing reveals Center Wall is still on canvas (and removing Center Wall leaves 0)
        const removeFirstBtn = [...container2.querySelectorAll('.canvas-editor-toolbar button')].find((b) => b.textContent === 'Remove') as HTMLButtonElement
        act(() => { removeFirstBtn.click() })
        expect(container2.querySelector('.canvas-object-inspector')?.textContent).toContain('Center Wall')

        const removeSecondBtn = [...container2.querySelectorAll('.canvas-editor-toolbar button')].find((b) => b.textContent === 'Remove') as HTMLButtonElement
        act(() => { removeSecondBtn.click() })
        expect(container2.querySelector('.canvas-object-inspector')?.textContent).toContain('0 screens on canvas')
      } finally {
        act(() => { root2.unmount() })
        container2.remove()
      }
    } finally {
      clearCanvasComposition(projectId)
    }
  })

  it('saves, loads, updates, renames, deletes, and persists Saved Canvases across remounts', () => {
    const projectId = 'test-saved-canvases'
    clearCanvasComposition(projectId)
    clearSavedCanvases(projectId)
    const items: SentPixelMapPayload[] = [
      { id: 'pm-main', label: 'Main Stage', columns: 12, rows: 6, widthPx: 1536, heightPx: 768, disabledPanels: [], dataUrl: '', createdAt: 100 },
      { id: 'pm-wing', label: 'Left Wing', columns: 4, rows: 6, widthPx: 512, heightPx: 768, disabledPanels: [], dataUrl: '', createdAt: 200 },
    ]

    const container1 = document.createElement('div')
    document.body.appendChild(container1)
    const root1 = createRoot(container1)
    try {
      act(() => {
        root1.render(<CanvasMapView projectId={projectId} columns={12} rows={6} sentPixelMaps={items} />)
      })

      // Place Left Wing so 2 screens are arranged, move it to X=1700, name canvas "Festival Rig", and click Save canvas
      const placeBtns = [...container1.querySelectorAll('.imported-map-actions button')].filter((b) => b.textContent === 'Place') as HTMLButtonElement[]
      act(() => { placeBtns[1].click() })

      const xInput = container1.querySelector('input[aria-label="Selected screen X"]') as HTMLInputElement
      const nameInput = container1.querySelector('input[aria-label="Canvas name"]') as HTMLInputElement
      act(() => {
        setNativeInput(xInput, '1700')
        setNativeInput(nameInput, 'Festival Rig')
      })

      const saveCanvasBtn = [...container1.querySelectorAll('.canvas-editor-toolbar button')].find((b) => b.textContent === 'Save canvas') as HTMLButtonElement
      expect(saveCanvasBtn).toBeTruthy()
      act(() => { saveCanvasBtn.click() })

      const savedSection = container1.querySelector('.saved-canvases-section') as HTMLElement
      expect(savedSection).toBeTruthy()
      expect(savedSection.textContent).toContain('Festival Rig')
      expect(savedSection.textContent).toContain('2 screens')

      // Modify canvas to a different layout and save a second canvas
      const canvasWInput = container1.querySelector('input[aria-label="Canvas width (px)"]') as HTMLInputElement
      const removeBtn = [...container1.querySelectorAll('.canvas-editor-toolbar button')].find((b) => b.textContent === 'Remove') as HTMLButtonElement
      act(() => {
        setNativeInput(canvasWInput, '1920')
        setNativeInput(nameInput, 'Single Wall')
        removeBtn.click()
      })
      const saveHeaderBtn = [...savedSection.querySelectorAll('.sent-screens-controls button')].find((b) => b.textContent === 'Save current canvas') as HTMLButtonElement
      act(() => { saveHeaderBtn.click() })
      expect(savedSection.querySelectorAll('[role="listitem"]')).toHaveLength(2)

      // Rename "Single Wall" -> "Compact Wall"
      const compactCard = [...savedSection.querySelectorAll('[role="listitem"]')].find((card) => card.textContent?.includes('Single Wall')) as HTMLElement
      const renameCardBtn = [...compactCard.querySelectorAll('button')].find((b) => b.textContent === 'Rename') as HTMLButtonElement
      act(() => { renameCardBtn.click() })
      const renameField = compactCard.querySelector('input[aria-label="Rename Single Wall"]') as HTMLInputElement
      act(() => { setNativeInput(renameField, 'Compact Wall') })
      const okBtn = [...compactCard.querySelectorAll('.sent-rename-row button')].find((b) => b.textContent === 'OK') as HTMLButtonElement
      act(() => { okBtn.click() })
      expect(savedSection.textContent).toContain('Compact Wall')

      // Load "Festival Rig" back and verify 3840x2160 + 2 screens restored
      const rigCard = [...savedSection.querySelectorAll('[role="listitem"]')].find((card) => card.textContent?.includes('Festival Rig')) as HTMLElement
      const loadRigBtn = [...rigCard.querySelectorAll('button')].find((b) => b.textContent === 'Load') as HTMLButtonElement
      act(() => { loadRigBtn.click() })
      expect((container1.querySelector('input[aria-label="Canvas width (px)"]') as HTMLInputElement).value).toBe('3840')
      expect((container1.querySelector('input[aria-label="Selected screen X"]') as HTMLInputElement).value).toBe('80')

      // Overwrite "Festival Rig" in-place with updated width 4096
      act(() => { setNativeInput(canvasWInput, '4096') })
      const updatedRigCard = [...savedSection.querySelectorAll('[role="listitem"]')].find((card) => card.textContent?.includes('Festival Rig')) as HTMLElement
      const saveRigBtn = [...updatedRigCard.querySelectorAll('button')].find((b) => b.textContent === 'Save') as HTMLButtonElement
      act(() => { saveRigBtn.click() })
      expect(savedSection.querySelectorAll('[role="listitem"]')).toHaveLength(2)
      expect(updatedRigCard.textContent).toContain('4096×2160')

      // Unmount and remount to confirm Saved Canvases survive page refresh
      act(() => { root1.unmount() })
      container1.remove()
      expect(loadSavedCanvases(projectId)).toHaveLength(2)

      const container2 = document.createElement('div')
      document.body.appendChild(container2)
      const root2 = createRoot(container2)
      try {
        act(() => {
          root2.render(<CanvasMapView projectId={projectId} columns={12} rows={6} sentPixelMaps={items} />)
        })
        const remountedSection = container2.querySelector('.saved-canvases-section') as HTMLElement
        expect(remountedSection.querySelectorAll('[role="listitem"]')).toHaveLength(2)
        expect(remountedSection.textContent).toContain('Festival Rig')
        expect(remountedSection.textContent).toContain('Compact Wall')

        // Delete Compact Wall
        const delBtn = remountedSection.querySelector('button[aria-label="Delete Compact Wall"]') as HTMLButtonElement
        act(() => { delBtn.click() })
        expect(remountedSection.querySelectorAll('[role="listitem"]')).toHaveLength(1)
      } finally {
        act(() => { root2.unmount() })
        container2.remove()
      }
    } finally {
      clearCanvasComposition(projectId)
      clearSavedCanvases(projectId)
    }
  })
})

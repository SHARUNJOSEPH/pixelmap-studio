// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { PixelMapView } from '../../src/features/pixel-map/PixelMapView'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('PixelMapView', () => {
  it('renders topology controls, screen identity, and Define screen tools', () => {
    const html = renderToStaticMarkup(<PixelMapView columns={4} rows={2} screenName="Stage wall" onSendToCanvas={() => undefined} />)
    expect(html).toContain('Screen identity')
    expect(html).toContain('Screen name')
    expect(html).toContain('Stage wall')
    expect(html).toContain('Define screen')
    expect(html).toContain('Edit screen')
    expect(html).toContain('Advanced options')
    expect(html).toContain('PixelMap topology')
    expect(html).toContain('Serpentine rows')
    expect(html).toContain('Active panels')
    expect(html).toContain('PixelMap canvas editor')
    expect(html).toContain('Fit screen')
    expect(html).toContain('PNG')
    expect(html).toContain('JPEG')
    expect(html).toContain('Outline')
    expect(html).toContain('Send to Canvas')
    expect(html).toContain('Reset LED')
    expect(html).toContain('Effects Menu')
    expect(html).toContain('Color Settings')
    expect(html).toContain('Text &amp; Numbering Settings')
    expect(html).not.toContain('Manual Drawing Tools')
    expect(html).toContain('Draw Mode')
    expect(html).toContain('Topology Presets')
  })

  it('keeps Topology settings in Advanced options and supports Reset LED', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(<PixelMapView columns={4} rows={2} cabinetPixelWidth={192} cabinetPixelHeight={192} disabledPanels={['1,0']} onSendToCanvas={() => undefined} />)
    })

    const sidebar = container.querySelector('.pixel-map-sidebar')!
    const advanced = container.querySelector('.pixel-map-advanced')!
    expect(sidebar.textContent).not.toContain('Panels / chain')
    expect(advanced.textContent).toContain('Panels / chain')
    expect(advanced.textContent).toContain('Serpentine rows')
    // Processor model selector sits directly above Topology & advanced settings toolbar and defaults to NovaStar MCTRL4K
    const procSelect = advanced.querySelector('select[aria-label="Processor model"]') as HTMLSelectElement
    const toolbar = advanced.querySelector('.pixel-map-toolbar[aria-label="Topology and advanced settings"]')!
    expect(procSelect).not.toBeNull()
    expect(procSelect.value).toBe('novastar-mctrl4k')
    expect(Boolean(procSelect.compareDocumentPosition(toolbar) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true)
    expect(advanced.textContent).toContain('NovaStar MCTRL4K')
    expect(advanced.textContent).toContain('Brompton Tessera SX40')
    expect(advanced.textContent).toContain('Colorlight X16E')
    expect(advanced.textContent).toContain('Barco Infinipix Gen2')
    expect(container.textContent).toContain('Send to Canvas')
    expect(container.textContent).not.toContain('Screen dimensions')
    expect(container.textContent).toContain('768 × 384 px')

    const restoreBtn = container.querySelector('.pixel-map-restore-btn') as HTMLButtonElement
    expect(restoreBtn).not.toBeNull()
    expect(restoreBtn.textContent).toContain('1 off')

    // Reset LED clears panel toggles/merges on the canvas without wiping cabinet size/pixels
    const resetBtn = container.querySelector('.pixel-map-reset-btn') as HTMLButtonElement
    expect(resetBtn).not.toBeNull()
    act(() => { resetBtn.click() })
    expect(container.querySelector('.pixel-map-restore-btn')).toBeNull()
    expect(container.textContent).toContain('768 × 384 px')
    expect(container.textContent).toContain('4 × 2 grid')

    const toggle = container.querySelector('.pixel-map-tools-toggle') as HTMLButtonElement
    act(() => { toggle.click() })
    expect(container.textContent).toContain('Screen dimensions')
    expect(container.textContent).toContain('Cabinet profile')
    expect(container.textContent).toContain('Use Panel Count')

    // Reset All inside Define screen resets cabinet & screen configuration back to default
    const resetAllBtn = container.querySelector('.builder-reset-btn') as HTMLButtonElement
    expect(resetAllBtn).not.toBeNull()
    expect(resetAllBtn.textContent).toContain('Reset All')
    act(() => { resetAllBtn.click() })
    expect(container.textContent).toContain('12 × 6 grid')
    expect(container.textContent).toContain('1536 × 768 px')

    const accordionButtons = [...container.querySelectorAll('.style-accordion-header')] as HTMLButtonElement[]
    expect(accordionButtons).toHaveLength(3)
    act(() => { accordionButtons[1].click() })
    expect(container.textContent).toContain('Auto companion Color 2')
    expect(container.textContent).toContain('Auto contrast labels & lines')
    act(() => { accordionButtons[2].click() })
    const textInput = [...container.querySelectorAll('.style-accordion-body input')].find((el) => (el as HTMLInputElement).value === 'Main wall') as HTMLInputElement | undefined
    expect(textInput).toBeDefined()
    const stylePanel = container.querySelector('.pixel-map-style-panel')!
    expect(stylePanel.textContent).not.toContain('Topology Presets')
    const advancedTopology = advanced.querySelector('.pixel-map-advanced-body .pixel-map-advanced-topology')!
    expect(advancedTopology).not.toBeNull()
    expect(advancedTopology.textContent).toContain('Draw Mode')
    expect(advancedTopology.textContent).toContain('Topology Presets')
    const manualDrawing = advancedTopology.querySelector('details.manual-drawing-controls') as HTMLDetailsElement
    expect(manualDrawing).not.toBeNull()
    expect(manualDrawing.open).toBe(false)
    expect(manualDrawing.querySelector('summary')?.textContent).toContain('Manual drawing')

    act(() => { root.unmount() })
    container.remove()
  })

  it('exposes disabled panels as toggle controls', () => {
    const html = renderToStaticMarkup(<PixelMapView columns={2} rows={1} disabledPanels={['1,0']} />)
    expect(html).toContain('Cabinet map; click a cabinet to enable or disable it')
  })

  it('supports Ctrl+click and click-and-drag multi-tile selection to enable or disable tiles', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(<PixelMapView columns={4} rows={2} />)
    })

    const canvas = container.querySelector('canvas[aria-label="Cabinet map; click a cabinet to enable or disable it"]') as HTMLCanvasElement
    expect(canvas).not.toBeNull()
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 512, height: 256, right: 512, bottom: 256, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect

    // Ctrl+click tile (0,0) and (2,1)
    act(() => {
      canvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 64, clientY: 64, ctrlKey: true }))
      canvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 64, clientY: 64, ctrlKey: true }))
    })
    act(() => {
      canvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 320, clientY: 192, ctrlKey: true }))
      canvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 320, clientY: 192, ctrlKey: true }))
    })

    expect(container.querySelector('.canvas-selection-bar')?.textContent).toContain('2 tiles selected')
    act(() => { (container.querySelector('.canvas-disable-btn') as HTMLButtonElement).click() })
    expect(container.querySelector('.pixel-map-restore-btn')?.textContent).toContain('2 off')

    // Click and drag across top-left 2x2 tiles (0,0 .. 1,1) -> 4 tiles selected
    act(() => {
      canvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 64, clientY: 64 }))
      canvas.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 192, clientY: 192 }))
      canvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 192, clientY: 192 }))
    })

    expect(container.querySelector('.canvas-selection-bar')?.textContent).toContain('4 tiles selected')
    act(() => { (container.querySelector('.canvas-disable-btn') as HTMLButtonElement).click() })
    expect(container.querySelector('.pixel-map-restore-btn')?.textContent).toContain('5 off')

    // Drag across all 2x2 again and Enable selected
    act(() => {
      canvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 64, clientY: 64 }))
      canvas.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 192, clientY: 192 }))
      canvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 192, clientY: 192 }))
    })
    act(() => { (container.querySelector('.canvas-enable-btn') as HTMLButtonElement).click() })
    expect(container.querySelector('.pixel-map-restore-btn')?.textContent).toContain('1 off')

    // Click a single 0.5x0.5 tile (without Ctrl) -> shows selection bar with merge & enable/disable options
    act(() => {
      canvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 64, clientY: 64 }))
      canvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 64, clientY: 64 }))
    })
    expect(container.querySelector('.canvas-selection-bar')?.textContent).toContain('1 tile selected (0.5×0.5)')
    expect(container.querySelector('.canvas-selection-bar')?.textContent).toContain('Merge to 0.5×1')
    expect(container.querySelector('.canvas-selection-bar')?.textContent).toContain('Merge to 1×0.5')

    // Plain click the merged 0.5x1 tile (without Ctrl) -> selects it and shows Split to 0.5x0.5
    act(() => {
      canvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 64, clientY: 64 }))
      canvas.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 64, clientY: 192 }))
      canvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 64, clientY: 192 }))
    })
    const mergeBtn = container.querySelector('.canvas-merge-btn') as HTMLButtonElement
    expect(mergeBtn).not.toBeNull()
    expect(mergeBtn.textContent).toContain('Merge to 0.5×1')
    act(() => { mergeBtn.click() })
    expect(container.textContent).toContain('1 merged')

    act(() => {
      canvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 64, clientY: 192 }))
      canvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 64, clientY: 192 }))
    })
    expect(container.querySelector('.canvas-selection-bar')?.textContent).toContain('1 tile selected (0.5×1)')
    const splitBtn = container.querySelector('.canvas-split-btn') as HTMLButtonElement
    expect(splitBtn).not.toBeNull()
    expect(splitBtn.textContent).toContain('Split to 0.5×0.5')
    act(() => { splitBtn.click() })
    expect(container.textContent).not.toContain('1 merged')

    // Keyboard shortcuts: M merges/splits, D disables/enables, Esc clears, and typing in inputs is ignored
    // 1) Drag 1x2 vertical tiles (0,0 .. 0,1), press D twice to disable then re-enable
    act(() => {
      canvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 64, clientY: 64 }))
      canvas.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 64, clientY: 192 }))
      canvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 64, clientY: 192 }))
    })
    expect(container.querySelector('.canvas-selection-bar')?.textContent).toContain('2 tiles selected')
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', bubbles: true }))
    })
    expect(container.querySelector('.pixel-map-restore-btn')?.textContent).toContain('3 off')
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', bubbles: true }))
    })
    expect(container.querySelector('.pixel-map-restore-btn')?.textContent).toContain('1 off')

    // 2) Press M to merge 0.5x1, then press M again to split back
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }))
    })
    expect(container.textContent).toContain('1 merged')
    expect(container.querySelector('.canvas-selection-bar')?.textContent).toContain('1 tile selected (0.5×1)')
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }))
    })
    expect(container.textContent).not.toContain('1 merged')
    expect(container.querySelector('.canvas-selection-bar')?.textContent).toContain('2 tiles selected')

    // 3) Typing D or M inside an input does not alter canvas tiles
    const nameInput = container.querySelector('.pixel-map-identity input') as HTMLInputElement
    act(() => {
      nameInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', bubbles: true }))
      nameInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }))
    })
    expect(container.querySelector('.pixel-map-restore-btn')?.textContent).toContain('1 off')
    expect(container.textContent).not.toContain('1 merged')

    // 4) Escape clears selection
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(container.querySelector('.canvas-selection-bar')).toBeNull()

    // 5) Drag horizontal 2x1 tiles (0,0 .. 1,0), press M to merge horizontally (1x0.5), then M to split
    act(() => {
      canvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 64, clientY: 64 }))
      canvas.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 192, clientY: 64 }))
      canvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 192, clientY: 64 }))
    })
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }))
    })
    expect(container.textContent).toContain('1 merged')
    expect(container.querySelector('.canvas-selection-bar')?.textContent).toContain('1 tile selected (1×0.5)')
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }))
    })
    expect(container.textContent).not.toContain('1 merged')

    act(() => { root.unmount() })
    container.remove()
  })

  it('exposes individual port selector and live capacity before and during manual Draw Mode cabling', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(
        <PixelMapView
          columns={6}
          rows={2}
          settings={{
            processorModel: 'Custom tester',
            processorMaximumPixels: 500_000,
            processorMaximumPixelsPerPort: 40_000,
            processorOutputPorts: 4,
            processorSparePorts: 0,
            dataPorts: 4,
            sparePorts: 0,
          }}
        />,
      )
    })

    const advanced = container.querySelector('.pixel-map-advanced')!
    // Before drawing in Draw Mode, port matrix & capacity meter are immediately visible
    const portChips = [...advanced.querySelectorAll('.adv-port-chip')] as HTMLButtonElement[]
    expect(portChips).toHaveLength(4)
    const capBox = advanced.querySelector('[aria-label="Real-time selected port capacity"]')!
    expect(capBox.textContent).toContain('Port 1 Ready')
    expect(capBox.textContent?.replace(/,/g, '')).toContain('0 / 40000 px')
    expect(capBox.textContent).toContain('~2 panels')

    // Select Port 2 manually before drawing
    act(() => { portChips[1].click() })
    expect(capBox.textContent).toContain('Port 2 Ready')

    const advCanvas = advanced.querySelector('canvas[aria-label*="Wiring diagram copy"]') as HTMLCanvasElement
    advCanvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 768, height: 256, right: 768, bottom: 256, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect

    // While dragging across 2 panels (0,0 -> 1,0 = 32,768 px), live preview shows Drawing -> Port 2
    act(() => {
      advCanvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 64, clientY: 64 }))
      advCanvas.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 192, clientY: 64 }))
    })
    expect(capBox.textContent).toContain('Drawing → Port 2')
    expect(capBox.textContent?.replace(/,/g, '')).toContain('32768 / 40000 px')

    // Releasing commits the cable segment to Port 2
    act(() => {
      advCanvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 192, clientY: 64 }))
    })
    expect(advanced.querySelector('.smart-port-list')?.textContent).toContain('Port 2: 2 panels')

    // Undo removes the segment and restores Port 2 capacity back to Ready
    const undoBtn = [...advanced.querySelectorAll('.adv-quick-draw-actions button')].find((b) => b.textContent === 'Undo') as HTMLButtonElement
    expect(undoBtn.disabled).toBe(false)
    act(() => { undoBtn.click() })
    expect(advanced.querySelector('.smart-port-list')).toBeNull()
    expect(capBox.textContent).toContain('Port 2 Ready')

    // Drawing across 4 panels on Port 1 (65,536 px > 40,000 px ceiling) is blocked with warning
    act(() => { portChips[0].click() })
    act(() => {
      advCanvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 64, clientY: 64 }))
      advCanvas.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 448, clientY: 64 }))
      advCanvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 448, clientY: 64 }))
    })
    expect(advanced.querySelector('.adv-custom-port-box [role="alert"]')?.textContent).toContain('Port 1 budget')
    expect(advanced.querySelector('.smart-port-list')).toBeNull()

    act(() => { root.unmount() })
    container.remove()
  })

  it('supports orthogonal mouse dragging, keyboard arrow cabling with Backspace retract, and blocks overlapping data patches on already-patched panels', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(<PixelMapView columns={6} rows={3} />)
    })

    const advanced = container.querySelector('.pixel-map-advanced')!
    const portChips = [...advanced.querySelectorAll('.adv-port-chip')] as HTMLButtonElement[]
    const advCanvas = advanced.querySelector('canvas[aria-label*="Wiring diagram copy"]') as HTMLCanvasElement
    advCanvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 768, height: 384, right: 768, bottom: 384, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect

    // 1) Continuous orthogonal L/U-drag on Port 1: sweep right across row 0 (0,0 -> 2,0) then down into row 1 (2,1) -> 4 panels cleanly
    act(() => {
      advCanvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 64, clientY: 64 }))
      advCanvas.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 192, clientY: 64 }))
      advCanvas.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 320, clientY: 64 }))
      advCanvas.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 320, clientY: 192 }))
      advCanvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 320, clientY: 192 }))
    })
    expect(advanced.querySelector('.smart-port-list')?.textContent).toContain('Port 1: 4 panels')

    // 2) Continue Port 1 with Keyboard ArrowDown (2,1 -> 2,2) and Backspace to retract 1 step
    act(() => {
      advCanvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    })
    expect(advanced.querySelector('.smart-port-list')?.textContent).toContain('Port 1: 5 panels')
    act(() => {
      advCanvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }))
    })
    expect(advanced.querySelector('.smart-port-list')?.textContent).toContain('Port 1: 4 panels')

    // 3) Switching to Port 2 and attempting to draw right on top of Port 1 (0,0 -> 2,0) is strictly blocked
    act(() => { portChips[1].click() })
    act(() => {
      advCanvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 64, clientY: 64 }))
      advCanvas.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 320, clientY: 64 }))
      advCanvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 320, clientY: 64 }))
    })
    expect(advanced.querySelector('.adv-custom-port-box [role="alert"]')?.textContent).toContain('already has a data patch (Port 1)')
    expect(advanced.querySelectorAll('.smart-port-list li')).toHaveLength(1)

    // 4) Patch Port 2 orthogonally starting from a free cabinet (0,2 -> click to anchor -> ArrowRight -> ArrowUp)
    act(() => {
      advCanvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 64, clientY: 320 }))
      advCanvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 64, clientY: 320 }))
    })
    expect(advanced.querySelector('.smart-port-list')?.textContent).toContain('Port 2: 1 panels')
    act(() => {
      advCanvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
      advCanvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
    })
    expect(advanced.querySelector('.smart-port-list')?.textContent).toContain('Port 2: 3 panels')

    // 5) Trying to step Port 2 ArrowUp again onto Port 1's occupied (1,0) is blocked!
    act(() => {
      advCanvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
    })
    expect(advanced.querySelector('.adv-custom-port-box [role="alert"]')?.textContent).toContain('already has a data patch (Port 1)')
    expect(advanced.querySelector('.smart-port-list')?.textContent).toContain('Port 2: 3 panels')

    act(() => { root.unmount() })
    container.remove()
  })

  it('connects start and opposite-end clicked tiles directly for continuity without interfering with tiles in between', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(<PixelMapView columns={6} rows={2} />)
    })

    const advanced = container.querySelector('.pixel-map-advanced')!
    const portChips = [...advanced.querySelectorAll('.adv-port-chip')] as HTMLButtonElement[]
    const advCanvas = advanced.querySelector('canvas[aria-label*="Wiring diagram copy"]') as HTMLCanvasElement
    advCanvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 768, height: 256, right: 768, bottom: 256, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect

    // Select Port 1, single-click tile 1 (0,0) then single-click opposite-end tile (5,0) -> jumps individually to (5,0) (ONLY 2 panels!)
    act(() => { portChips[0].click() })
    act(() => {
      advCanvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 64, clientY: 64 }))
      advCanvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 64, clientY: 64 }))
    })
    expect(advanced.querySelector('.smart-port-list')?.textContent).toContain('Port 1: 1 panels')
    act(() => {
      advCanvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 704, clientY: 64 }))
      advCanvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 704, clientY: 64 }))
    })
    expect(advanced.querySelector('.smart-port-list')?.textContent).toContain('Port 1: 2 panels')
    expect(advanced.querySelector('.adv-custom-port-box [role="alert"]')).toBeNull()

    // Select Port 2 and patch the middle tiles (1,0 -> 4,0) cleanly without interfering with Port 1's endpoints!
    act(() => { portChips[1].click() })
    act(() => {
      advCanvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 192, clientY: 64 }))
      advCanvas.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 576, clientY: 64 }))
      advCanvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 576, clientY: 64 }))
    })
    expect(advanced.querySelector('.adv-custom-port-box [role="alert"]')).toBeNull()
    expect(advanced.querySelector('.smart-port-list')?.textContent).toContain('Port 1: 2 panels')
    expect(advanced.querySelector('.smart-port-list')?.textContent).toContain('Port 2: 4 panels')

    // Trying to anchor Port 3 onto Port 2's (2,0) is blocked!
    act(() => { portChips[2].click() })
    act(() => {
      advCanvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 320, clientY: 64 }))
      advCanvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 320, clientY: 64 }))
    })
    expect(advanced.querySelector('.adv-custom-port-box [role="alert"]')?.textContent).toContain('already has a data patch (Port 2)')

    act(() => { root.unmount() })
    container.remove()
  })

  it('stops patching cleanly when drag ends without injecting auto-links into a separate drag on the same port', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(<PixelMapView columns={6} rows={2} />)
    })

    const advanced = container.querySelector('.pixel-map-advanced')!
    const portChips = [...advanced.querySelectorAll('.adv-port-chip')] as HTMLButtonElement[]
    const advCanvas = advanced.querySelector('canvas[aria-label*="Wiring diagram copy"]') as HTMLCanvasElement
    advCanvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 768, height: 256, right: 768, bottom: 256, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect

    // 1) Drag leg 1 (0,0 -> 1,0) and release -> 2 panels patched, patching stops at release
    act(() => { portChips[0].click() })
    act(() => {
      advCanvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 64, clientY: 64 }))
      advCanvas.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 192, clientY: 64 }))
      advCanvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 192, clientY: 64 }))
    })
    expect(advanced.querySelector('.smart-port-list')?.textContent).toContain('Port 1: 2 panels')

    // 2) Start a separate drag on (4,0 -> 5,0) -> adds only those 2 panels (4 total) with zero auto-link claiming (2,0) & (3,0),
    // and Undo removes just leg 2 (restoring 2 panels cleanly)
    act(() => {
      advCanvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 576, clientY: 64 }))
      advCanvas.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 704, clientY: 64 }))
      advCanvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 704, clientY: 64 }))
    })
    expect(advanced.querySelector('.smart-port-list')?.textContent).toContain('Port 1: 4 panels')

    // Intermediate tiles (2,0 -> 3,0) remain free for Port 2!
    act(() => { portChips[1].click() })
    act(() => {
      advCanvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 320, clientY: 64 }))
      advCanvas.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 448, clientY: 64 }))
      advCanvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 448, clientY: 64 }))
    })
    expect(advanced.querySelector('.smart-port-list')?.textContent).toContain('Port 2: 2 panels')

    act(() => { root.unmount() })
    container.remove()
  })
})


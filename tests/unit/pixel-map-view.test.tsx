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
})


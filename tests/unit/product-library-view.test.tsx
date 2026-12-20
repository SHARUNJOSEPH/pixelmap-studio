// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ProductLibraryView } from '../../src/features/product-library/ProductLibraryView'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('ProductLibraryView', () => {
  it('renders LED Panels and LED Processors sections with industry processor specs', () => {
    const html = renderToStaticMarkup(<ProductLibraryView profiles={[]} />)
    expect(html).toContain('LED hardware profiles')
    expect(html).toContain('LED Panels')
    expect(html).toContain('LED Processors')
    expect(html).toContain('NovaStar MCTRL4K')
    expect(html).toContain('Brompton Tessera SX40')
    expect(html).toContain('Colorlight X16E')
    expect(html).toContain('Barco Infinipix Gen2')
    expect(html).toContain('Total pixel capacity')
    expect(html).toContain('Port capacity')
    expect(html).toContain('Canvas capacity')
    expect(html).toContain('Max width × height')
    expect(html).toContain('Min width × height')
    expect(html).toContain('8,800,000 px')
    expect(html).toContain('650,000 px/port')
    expect(html).toContain('7,680 × 7,680 px')
    expect(html).toContain('640 × 480 px')

    const filtered = renderToStaticMarkup(<ProductLibraryView profiles={[{ id: 'a', manufacturer: 'Absen', model: 'D4V', geometry: 'rectangular', evidence: [] }]} />)
    expect(filtered).toContain('Absen D4V')
    expect(filtered).toContain('company evidence')
  })

  it('clearly marks active panel and processor cards and buttons when selected', () => {
    const onSelect = vi.fn()
    const onSelectProcessor = vi.fn()
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(
        <ProductLibraryView
          profiles={[
            { id: 'panel-a', manufacturer: 'Absen', model: 'PL2.9', geometry: 'rectangular', cabinetWidthM: 0.5, cabinetHeightM: 0.5, cabinetPixelWidth: 168, cabinetPixelHeight: 168, evidence: [] },
          ]}
          hasActiveProject={true}
          onSelect={onSelect}
          onSelectProcessor={onSelectProcessor}
        />,
      )
    })

    const panelBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Use in PixelMap') as HTMLButtonElement
    expect(panelBtn).toBeDefined()
    act(() => {
      panelBtn.click()
    })
    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(panelBtn.textContent).toBe('Active in PixelMap ✓')
    expect(panelBtn.getAttribute('aria-pressed')).toBe('true')
    expect(panelBtn.closest('article')?.classList.contains('is-active')).toBe(true)

    const procBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Use Processor in PixelMap') as HTMLButtonElement
    expect(procBtn).toBeDefined()
    act(() => {
      procBtn.click()
    })
    expect(onSelectProcessor).toHaveBeenCalledTimes(1)
    expect(procBtn.textContent).toBe('Active Processor ✓')
    expect(procBtn.getAttribute('aria-pressed')).toBe('true')
    expect(container.textContent).toContain('Active Panel:')
    expect(container.textContent).toContain('Absen PL2.9')
    expect(container.textContent).toContain('Active Processor:')

    act(() => {
      root.unmount()
    })
    document.body.innerHTML = ''
  })
})

// @vitest-environment jsdom
import { useState } from 'react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ScreenBuilder, computeCabinetPixels } from '../../src/features/screen-builder/ScreenBuilder'
import type { ProjectScreen } from '../../src/domain/project/project-commands'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function setNativeValue(element: HTMLInputElement | HTMLSelectElement, value: string) {
  const proto = element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value')
  descriptor?.set?.call(element, value)
  element.dispatchEvent(new Event('input', { bubbles: true }))
  element.dispatchEvent(new Event('change', { bubbles: true }))
}

describe('ScreenBuilder', () => {
  it('renders the screen definition form without the calculated system summary card', () => {
    const html = renderToStaticMarkup(<ScreenBuilder />)

    expect(html).toContain('Define screen')
    expect(html).toContain('Define the LED wall')
    expect(html).toContain('Screen dimensions')
    expect(html).not.toContain('Screen identity')
    expect(html).not.toContain('Screen name')
    expect(html).not.toContain('calculation-card')
    expect(html).not.toContain('Calculated system')
  })

  it('supports embedded tool-panel rendering without a duplicate view heading and places Screen dimensions before Unit & sizing mode', () => {
    const html = renderToStaticMarkup(<ScreenBuilder embedded />)

    expect(html).toContain('Screen dimensions')
    expect(html).toContain('Unit &amp; sizing mode')
    expect(html.indexOf('Screen dimensions')).toBeLessThan(html.indexOf('Unit &amp; sizing mode'))
    expect(html).not.toContain('Define the LED wall')
  })

  it('scales cabinet pixel dimensions proportionally from pitch and cabinet size', () => {
    expect(computeCabinetPixels(2.6, 0.5)).toBe(192)
    expect(computeCabinetPixels(2.6, 1)).toBe(384)
    expect(computeCabinetPixels(3.9, 1)).toBe(256)

    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(<ScreenBuilder embedded />)
    })

    const pitchSelect = container.querySelector('select[aria-label="Pixel pitch"]') as HTMLSelectElement
    const presetSelect = container.querySelector('select[aria-label="Quick panel preset"]') as HTMLSelectElement
    const pxWInput = container.querySelector('input[aria-label="Cabinet pixel width"]') as HTMLInputElement
    const pxHInput = container.querySelector('input[aria-label="Cabinet pixel height"]') as HTMLInputElement

    act(() => { setNativeValue(pitchSelect, '2.6') })
    expect(pxWInput.value).toBe('192')
    expect(pxHInput.value).toBe('192')

    act(() => { setNativeValue(presetSelect, '1,0.5') })
    expect(pxWInput.value).toBe('384')
    expect(pxHInput.value).toBe('192')

    act(() => { setNativeValue(presetSelect, '0.5,1') })
    expect(pxWInput.value).toBe('192')
    expect(pxHInput.value).toBe('384')

    act(() => { root.unmount() })
    container.remove()
  })

  it('updates cabinet pixel resolution when selecting P4.8 on a saved screen without reverting', () => {
    function SavedScreenHarness() {
      const [savedScreen, setSavedScreen] = useState<ProjectScreen>({
        id: 'screen-1',
        name: 'Main wall',
        geometry: 'rectangular',
        widthM: 6,
        heightM: 3,
        pitchMm: 3.9,
        cabinetColumns: 12,
        cabinetRows: 6,
        cabinetWidthM: 0.5,
        cabinetHeightM: 0.5,
        cabinetPixelWidth: 128,
        cabinetPixelHeight: 128,
        roundingMode: 'round-up',
      })
      return (
        <ScreenBuilder
          embedded
          screen={savedScreen}
          onProfileSelect={() => setSavedScreen((current) => structuredClone(current))}
        />
      )
    }

    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(<SavedScreenHarness />)
    })

    const pitchSelect = container.querySelector('select[aria-label="Pixel pitch"]') as HTMLSelectElement
    const presetSelect = container.querySelector('select[aria-label="Quick panel preset"]') as HTMLSelectElement
    const pxWInput = container.querySelector('input[aria-label="Cabinet pixel width"]') as HTMLInputElement
    const pxHInput = container.querySelector('input[aria-label="Cabinet pixel height"]') as HTMLInputElement

    expect(pxWInput.value).toBe('128')
    expect(pxHInput.value).toBe('128')

    act(() => { setNativeValue(pitchSelect, '4.8') })
    expect(pxWInput.value).toBe('104')
    expect(pxHInput.value).toBe('104')

    act(() => { setNativeValue(presetSelect, '1,0.5') })
    expect(pxWInput.value).toBe('208')
    expect(pxHInput.value).toBe('104')

    act(() => { root.unmount() })
    container.remove()
  })
})

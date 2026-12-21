// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ScreenMaskEntry } from '../../src/domain/mask/mask-model'
import { MaskView } from '../../src/features/mask/MaskView'
import type { SentPixelMapPayload } from '../../src/features/pixel-map/sent-screens-store'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('MaskView', () => {
  afterEach(() => {
    localStorage.clear()
    document.body.innerHTML = ''
  })

  it('draws/adds custom mask shapes, toggles fill and invert mask, and saves to Saved Screen Masks', async () => {
    const sentMaps: SentPixelMapPayload[] = [
      {
        id: 'sent-1',
        label: 'LED SCREEN 1',
        columns: 4,
        rows: 12,
        widthPx: 416,
        heightPx: 1248,
        disabledPanels: [],
        dataUrl: '',
      },
    ]

    const onSavedMasksChange = vi.fn<(items: ScreenMaskEntry[]) => void>()
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(
        <MaskView
          projectId="proj-mask"
          sentPixelMaps={sentMaps}
          savedMasks={[]}
          onSavedMasksChange={onSavedMasksChange}
        />,
      )
    })

    expect(container.textContent).toContain('Screen Mask Editor')
    expect(container.textContent).toContain('Draw Points')
    expect(container.textContent).toContain('Color Fill')

    // Add a starter Trapezoid shape so user can adjust/fill/invert
    const trapezoidBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Trapezoid') as HTMLButtonElement
    act(() => {
      trapezoidBtn.click()
    })
    expect(container.textContent).toContain('Drawn Regions (1)')

    // Toggle Invert Mask
    const invertBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.includes('Invert: OFF')) as HTMLButtonElement
    act(() => {
      invertBtn.click()
    })
    expect(container.textContent).toContain('Invert: ON (Mask Inside)')

    // Pick white swatch and Fill all shapes
    const whiteSwatch = container.querySelector('button[aria-label="Mask color White"]') as HTMLButtonElement
    act(() => {
      whiteSwatch.click()
    })
    const fillAllBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Fill all shapes') as HTMLButtonElement
    act(() => {
      fillAllBtn.click()
    })

    // Save Mask -> emits saved mask entry ready for Documents
    const saveMaskBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Save Mask') as HTMLButtonElement
    await act(async () => {
      saveMaskBtn.click()
    })

    expect(onSavedMasksChange).toHaveBeenCalledTimes(1)
    const saved = onSavedMasksChange.mock.calls[0][0]
    expect(saved).toHaveLength(1)
    expect(saved[0].screenId).toBe('sent-1')
    expect(saved[0].invertMask).toBe(true)
    expect(saved[0].maskColor).toBe('#ffffff')
    expect(saved[0].shapes).toHaveLength(1)
    expect(saved[0].maskedDataUrl).toContain('data:image/')

    act(() => {
      root.unmount()
    })
  })
})

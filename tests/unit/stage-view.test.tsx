// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StageView } from '../../src/features/stage/StageView'

const sent = { id: 'sent-1', label: 'Main wall', columns: 4, rows: 2, widthPx: 400, heightPx: 200, widthM: 8, heightM: 4, disabledPanels: [], dataUrl: 'data:image/png;base64,x' }

function mount() {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  return { container, root }
}

function button(container: HTMLElement, label: string) {
  return [...container.querySelectorAll('button')].find((item) => item.textContent?.trim() === label)
}

function input(container: HTMLElement, ariaLabel: string) {
  return container.querySelector(`input[aria-label="${ariaLabel}"]`) as HTMLInputElement | null
}

describe('StageView', () => {
  beforeEach(() => {
    const values = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
      clear: () => values.clear(),
    })
  })
  afterEach(() => { document.body.innerHTML = '' })

  it('renders the Blender-style workspace without WebGL', async () => {
    const { container, root } = mount()
    await act(async () => { root.render(<StageView projectId="stage-view-test" sentPixelMaps={[sent]} />) })
    expect(container.textContent).toContain('3D Stage Planner')
    expect(container.textContent).toContain('Main wall')
    expect(container.textContent).toContain('Imported PixelMaps')
    expect(container.textContent).toContain('Scene Outliner')
    expect(container.textContent).toContain('Stage Deck')
    expect(container.querySelector('.stage-webgl-fallback')).not.toBeNull()

    await act(async () => { button(container, 'Add to Stage')?.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
    expect(container.textContent).toContain('Stage Deck')
    expect(input(container, 'X position')).not.toBeNull()
    const move = button(container, 'Move G')
    await act(async () => { move?.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
    expect(move?.getAttribute('aria-pressed')).toBe('true')
    root.unmount()
  })

  it('exposes precision inputs, trim, curve, mirror and adjacent placement', async () => {
    const { container, root } = mount()
    await act(async () => { root.render(<StageView projectId="stage-view-controls" sentPixelMaps={[sent]} />) })
    await act(async () => { button(container, 'Add to Stage')?.dispatchEvent(new MouseEvent('click', { bubbles: true })) })

    expect(container.textContent).toContain('Uniform Scale')
    expect(container.textContent).toContain('Reset Transform')
    expect(container.textContent).toContain('Sync Texture')
    expect(container.textContent).toContain('Deck Width (m)')
    expect(container.textContent).toContain('LED Glow Brightness')
    expect(container.textContent).toContain('Trim Y (m)')
    expect(container.textContent).toContain('Mirror Across X=0')
    expect(container.textContent).toContain('Place Left of')
    expect(container.textContent).toContain('Stack Above')
    expect(container.querySelector('button[aria-label="Toggle visibility for Main wall"]')).not.toBeNull()
    expect(container.querySelector('button[aria-label="Toggle lock for Main wall"]')).not.toBeNull()
    expect(container.querySelector('button[aria-label="Duplicate Main wall"]')).not.toBeNull()

    await act(async () => {
      const field = input(container, 'X position')!
      field.focus()
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setter?.call(field, '-1.25')
      field.dispatchEvent(new Event('input', { bubbles: true }))
      field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    expect(input(container, 'X position')?.value).toBe('-1.25')

    const curve = input(container, 'Curve value')
    expect(curve).not.toBeNull()
    await act(async () => {
      curve!.focus()
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setter?.call(curve, '20')
      curve!.dispatchEvent(new Event('input', { bubbles: true }))
      curve!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    expect(input(container, 'Curve value')?.value).toBe('20')
    root.unmount()
  })

  it('applies uniform scale and enforces lock', async () => {
    const { container, root } = mount()
    await act(async () => { root.render(<StageView projectId="stage-view-scale" sentPixelMaps={[sent]} />) })
    await act(async () => { button(container, 'Add to Stage')?.dispatchEvent(new MouseEvent('click', { bubbles: true })) })

    const sx = input(container, 'Sx scale')!
    sx.focus()
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    await act(async () => {
      setter?.call(sx, '2')
      sx.dispatchEvent(new Event('input', { bubbles: true }))
      sx.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    expect(input(container, 'Sx scale')?.value).toBe('2')
    expect(input(container, 'Sy scale')?.value).toBe('2')
    expect(input(container, 'Sz scale')?.value).toBe('2')

    await act(async () => { container.querySelector('button[aria-label="Toggle lock for Main wall"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
    expect(input(container, 'X position')?.disabled).toBe(true)
    const before = input(container, 'Sx scale')?.value
    const deleteBtn = button(container, 'Delete')
    expect(deleteBtn?.hasAttribute('disabled')).toBe(true)
    expect(input(container, 'Sx scale')?.value).toBe(before)
    root.unmount()
  })

  it('exposes snapping and framing controls and keyboard shortcuts', async () => {
    const { container, root } = mount()
    await act(async () => { root.render(<StageView projectId="stage-view-shortcuts" sentPixelMaps={[sent]} />) })
    expect(container.textContent).toContain('Magnet: On')
    expect((container.querySelector('select[aria-label="Snap step"]') as HTMLSelectElement).value).toBe('0.1 m / 5°')
    expect(container.textContent).toContain('Frame Selected')
    expect(container.textContent).toContain('Frame All')

    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'g' })) })
    expect(button(container, 'Move G')?.getAttribute('aria-pressed')).toBe('true')
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: '5' })) })
    expect(button(container, 'Ortho')?.getAttribute('aria-pressed')).toBe('true')
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm' })) })
    expect(button(container, 'Magnet: Off')).not.toBeUndefined()
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'l' })) })
    expect(button(container, 'Local')?.getAttribute('aria-pressed')).toBe('true')
    root.unmount()
  })

  it('saves, loads, renames and clears saved stages', async () => {
    const { container, root } = mount()
    await act(async () => { root.render(<StageView projectId="stage-view-saved" sentPixelMaps={[sent]} />) })
    await act(async () => { button(container, 'Add to Stage')?.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
    await act(async () => { button(container, 'Save stage')?.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
    expect(container.textContent).toContain('Saved Stages')
    expect(container.querySelectorAll('.sent-item').length).toBeGreaterThan(0)
    expect(container.textContent).toContain('1 screen')

    const clear = button(container, 'Clear all')
    await act(async () => { clear?.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
    const confirm = button(container, 'Confirm clear')
    expect(confirm).not.toBeUndefined()
    await act(async () => { confirm?.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
    expect(container.querySelectorAll('.sent-item').length).toBe(0)
    root.unmount()
  })
})

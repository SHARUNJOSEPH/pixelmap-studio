// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { AppShell } from '../../src/app/AppShell'
import { createBrowserProjectStorage } from '../../src/infrastructure/storage/browser-storage'
import { createProject } from '../../src/infrastructure/storage/project-lifecycle'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

async function flushMicrotasks(ticks = 6) {
  for (let i = 0; i < ticks; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10))
    })
  }
}

describe('AppShell', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    localStorage.clear()
    document.body.innerHTML = ''
  })

  it('renders the workspace shell and offline status', () => {
    const html = renderToStaticMarkup(<AppShell />)

    expect(html).toContain('PixelMap Studio')
    expect(html).toContain('Working offline')
    expect(html).toContain('New Project')
    expect(html).toContain('>PixelMap</button>')
    expect(html).toContain('>Mask</button>')
    expect(html.indexOf('>Stage</button>')).toBeLessThan(html.indexOf('>Mask</button>'))
    expect(html.indexOf('>Mask</button>')).toBeLessThan(html.indexOf('>Documents</button>'))
    expect(html).not.toContain('>Define screen</button>')
    expect(html).toContain('Account')
  })

  it('persists active view and active project across remounts and clears deleted active project', async () => {
    const storage = createBrowserProjectStorage()
    const created = await createProject(storage, 'Touring Stage', 'proj-refresh-1', '2026-12-10T10:00:00.000Z')
    const recent = [{ projectId: created.projectId, name: created.project.metadata.name, updatedAt: '2026-12-10T10:00:00.000Z', revision: created.project.revision }]

    const container = document.createElement('div')
    document.body.appendChild(container)
    let root = createRoot(container)

    act(() => {
      root.render(<AppShell recentProjects={recent} />)
    })
    await flushMicrotasks()

    const openBtn = container.querySelector('button[aria-label="Open project Touring Stage"]') as HTMLButtonElement
    expect(openBtn).not.toBeNull()
    act(() => {
      openBtn.click()
    })
    await flushMicrotasks()

    expect(JSON.parse(localStorage.getItem('pixelmap-studio.session.v1') ?? '{}')).toEqual({
      activeView: 'PixelMap',
      activeProjectId: 'proj-refresh-1',
    })

    const canvasBtn = Array.from(container.querySelectorAll('nav button')).find((btn) => btn.textContent === 'CanvasMap') as HTMLButtonElement
    act(() => {
      canvasBtn.click()
    })
    await flushMicrotasks()

    expect(JSON.parse(localStorage.getItem('pixelmap-studio.session.v1') ?? '{}')).toEqual({
      activeView: 'CanvasMap',
      activeProjectId: 'proj-refresh-1',
    })

    act(() => {
      root.unmount()
    })

    // Simulate page refresh by mounting a fresh AppShell instance
    const refreshedContainer = document.createElement('div')
    document.body.appendChild(refreshedContainer)
    root = createRoot(refreshedContainer)

    act(() => {
      root.render(<AppShell recentProjects={recent} />)
    })
    await flushMicrotasks()

    const activeNav = Array.from(refreshedContainer.querySelectorAll('nav button')).find((btn) => btn.getAttribute('aria-current') === 'page')
    expect(activeNav?.textContent).toBe('CanvasMap')
    expect(refreshedContainer.textContent).not.toContain('Open a project first')

    // Go back to Home and delete the active project -> session activeProjectId is cleared
    const homeBtn = Array.from(refreshedContainer.querySelectorAll('nav button')).find((btn) => btn.textContent === 'Home') as HTMLButtonElement
    act(() => {
      homeBtn.click()
    })
    await flushMicrotasks()

    const deleteBtn = refreshedContainer.querySelector('button[aria-label="Delete project Touring Stage"]') as HTMLButtonElement
    act(() => {
      deleteBtn.click()
    })
    const confirmDeleteBtn = refreshedContainer.querySelector('button[aria-label="Confirm delete project Touring Stage"]') as HTMLButtonElement
    expect(confirmDeleteBtn).not.toBeNull()
    act(() => {
      confirmDeleteBtn.click()
    })
    await flushMicrotasks()

    expect(JSON.parse(localStorage.getItem('pixelmap-studio.session.v1') ?? '{}')).toEqual({
      activeView: 'Home',
    })

    act(() => {
      root.unmount()
    })
  })

  it('falls back to Home when persisted active project no longer exists', async () => {
    localStorage.setItem('pixelmap-studio.session.v1', JSON.stringify({ activeView: 'PixelMap', activeProjectId: 'missing-project' }))
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(<AppShell />)
    })
    await flushMicrotasks()

    const activeNav = Array.from(container.querySelectorAll('nav button')).find((btn) => btn.getAttribute('aria-current') === 'page')
    expect(activeNav?.textContent).toBe('Home')
    expect(JSON.parse(localStorage.getItem('pixelmap-studio.session.v1') ?? '{}')).toEqual({
      activeView: 'Home',
    })

    act(() => {
      root.unmount()
    })
  })
})

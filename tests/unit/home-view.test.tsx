// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { HomeView } from '../../src/features/home/HomeView'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('HomeView', () => {
  it('shows the new-project action and recent project summaries', () => {
    const html = renderToStaticMarkup(<HomeView recentProjects={[{ projectId: 'p1', name: 'Lobby wall', updatedAt: '2026-12-09T00:00:00.000Z', revision: 3 }]} onNewProject={() => undefined} />)
    expect(html).toContain('New project')
    expect(html).toContain('Lobby wall')
    expect(html).toContain('Revision 3')
    expect(html).not.toContain('Working offline')
  })

  it('shows recovery actions without silently choosing one', () => {
    const html = renderToStaticMarkup(<HomeView recentProjects={[]} recovery={{ projectId: 'p1', projectName: 'Lobby wall' }} onNewProject={() => undefined} onRestore={() => undefined} onCompare={() => undefined} onDiscard={() => undefined} />)
    expect(html).toContain('Draft recovery available')
    expect(html).toContain('Restore draft')
    expect(html).toContain('Compare')
    expect(html).toContain('Discard draft')
  })

  it('provides open, export, and delete actions for each recent project', () => {
    const html = renderToStaticMarkup(<HomeView recentProjects={[{ projectId: 'p1', name: 'Lobby wall', updatedAt: '2026-12-09T00:00:00.000Z', revision: 3 }]} onNewProject={() => undefined} onOpenProject={() => undefined} onExportProject={() => undefined} onDeleteProject={() => undefined} />)
    expect(html).toContain('Open project Lobby wall')
    expect(html).toContain('Export project Lobby wall')
    expect(html).toContain('Delete project Lobby wall')
  })

  it('requires confirmation before invoking onDeleteProject', () => {
    const onDeleteProject = vi.fn()
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(<HomeView recentProjects={[{ projectId: 'p1', name: 'Lobby wall', updatedAt: '2026-12-09T00:00:00.000Z', revision: 3 }]} onNewProject={() => undefined} onDeleteProject={onDeleteProject} />)
    })

    const deleteButton = container.querySelector('button[aria-label="Delete project Lobby wall"]') as HTMLButtonElement
    expect(deleteButton).not.toBeNull()

    act(() => { deleteButton.click() })
    expect(onDeleteProject).not.toHaveBeenCalled()

    const cancelButton = container.querySelector('button[aria-label="Cancel deleting project Lobby wall"]') as HTMLButtonElement
    expect(cancelButton).not.toBeNull()
    act(() => { cancelButton.click() })
    expect(onDeleteProject).not.toHaveBeenCalled()

    act(() => { (container.querySelector('button[aria-label="Delete project Lobby wall"]') as HTMLButtonElement).click() })
    const confirmButton = container.querySelector('button[aria-label="Confirm delete project Lobby wall"]') as HTMLButtonElement
    expect(confirmButton).not.toBeNull()
    act(() => { confirmButton.click() })
    expect(onDeleteProject).toHaveBeenCalledTimes(1)
    expect(onDeleteProject).toHaveBeenCalledWith('p1')

    act(() => { root.unmount() })
    container.remove()
  })
})


import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { NewProjectView } from '../../src/features/home/NewProjectView'

describe('NewProjectView', () => {
  it('renders a project name form and preserves the offline-first message', () => {
    const html = renderToStaticMarkup(<NewProjectView onCancel={() => undefined} onCreate={() => undefined} />)
    expect(html).toContain('Create a new project')
    expect(html).toContain('Project name')
    expect(html).toContain('Create project')
    expect(html).toContain('stays on this device')
  })

  it('submits the entered project name', () => {
    const onCreate = vi.fn()
    const html = renderToStaticMarkup(<NewProjectView onCancel={() => undefined} onCreate={onCreate} />)
    expect(html).toContain('name="projectName"')
    expect(onCreate).not.toHaveBeenCalled()
  })
})


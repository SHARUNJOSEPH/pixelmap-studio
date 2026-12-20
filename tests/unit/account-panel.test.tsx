import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { AccountPanel } from '../../src/features/account/AccountPanel'

describe('AccountPanel', () => {
  it('makes the offline and external-connection boundaries explicit', () => {
    const html = renderToStaticMarkup(<AccountPanel onClose={() => undefined} />)
    expect(html).toContain('Offline mode is active')
    expect(html).toContain('no AI provider or MCP connection is contacted')
    expect(html).toContain('Not connected')
  })
})

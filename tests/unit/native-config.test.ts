import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('native shell configuration', () => {
  it('keeps the desktop CSP free of eval and broad network access', () => {
    const config = JSON.parse(readFileSync(resolve(process.cwd(), 'src-tauri/tauri.conf.json'), 'utf8')) as { app: { security: { csp: string } } }
    expect(config.app.security.csp).not.toContain("'unsafe-eval'")
    expect(config.app.security.csp).toContain("connect-src 'self'")
    expect(config.app.security.csp).not.toContain("connect-src 'self' https:")
    expect(config.app.security.csp).not.toContain('http://localhost:*')
    expect(config.app.security.csp).not.toContain('http://127.0.0.1:*')
  })

  it('keeps native capabilities to the minimal app set', () => {
    const capabilities = JSON.parse(readFileSync(resolve(process.cwd(), 'src-tauri/capabilities/default.json'), 'utf8')) as { permissions: string[] }
    expect(capabilities.permissions).toEqual(['core:default', 'aptabase:allow-track-event'])
  })
})

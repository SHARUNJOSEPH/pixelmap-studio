import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildExternalAppSetupSnippet,
  connectExternalAiApp,
  detectExternalAiApps,
  disconnectExternalAiApp,
  getExternalAppSetupNote,
  isTauriDesktop,
  setTauriInvokeForTesting,
  type ExternalAiDetectionReport,
  type ExternalAppActionResult,
} from '../../src/infrastructure/platform/tauri-bridge'

describe('tauri-bridge', () => {
  afterEach(() => {
    setTauriInvokeForTesting(null)
    delete (globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__
    vi.restoreAllMocks()
  })

  it('reports browser runtime cleanly and rejects native IPC calls without throwing synchronously', async () => {
    delete (globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__
    expect(isTauriDesktop()).toBe(false)

    await expect(detectExternalAiApps()).rejects.toThrow(/unavailable in browser mode/i)
    await expect(connectExternalAiApp('claude')).rejects.toThrow(/unavailable in browser mode/i)
    await expect(disconnectExternalAiApp('cursor')).rejects.toThrow(/unavailable in browser mode/i)
  })

  it('builds valid MCP JSON and CLI setup snippets across all 5 external apps', () => {
    const serverPath = 'C:/apps/pixelmap/mcp-server/pixelmap-mcp-server.mjs'

    for (const appId of ['antigravity', 'claude', 'cursor'] as const) {
      const snippet = buildExternalAppSetupSnippet(appId, serverPath)
      const parsed = JSON.parse(snippet) as {
        mcpServers: Record<string, { command: string; args: string[] }>
      }
      expect(parsed.mcpServers['pixelmap-studio']).toEqual({
        command: 'node',
        args: [serverPath],
      })
      expect(getExternalAppSetupNote(appId, serverPath)).toContain('http://localhost:3001/mcp')
    }

    const defaultCursor = JSON.parse(buildExternalAppSetupSnippet('cursor')) as {
      mcpServers: { 'pixelmap-studio': { command: string; args: string[] } }
    }
    expect(defaultCursor.mcpServers['pixelmap-studio'].args[0]).toContain('pixelmap-mcp-server.mjs')

    const chatgptSnippet = buildExternalAppSetupSnippet('chatgpt', serverPath)
    expect(chatgptSnippet).toContain('--http --port 3001')
    expect(chatgptSnippet).toContain('http://localhost:3001/mcp')
    expect(chatgptSnippet).toContain(serverPath)
    expect(getExternalAppSetupNote('chatgpt')).toContain('http://localhost:3001/mcp')

    const ollamaSnippet = buildExternalAppSetupSnippet('ollama')
    expect(ollamaSnippet).toContain('OLLAMA_ORIGINS="*" ollama serve')
    expect(ollamaSnippet).toContain('http://localhost:11434/v1')
    expect(getExternalAppSetupNote('ollama')).toContain('OLLAMA_ORIGINS="*"')
  })

  it('invokes exact Tauri command names and camelCase payloads via __TAURI_INTERNALS__.invoke', async () => {
    const sampleReport: ExternalAiDetectionReport = {
      serverPath: 'C:/Program Files/PixelMap Studio/mcp-server/pixelmap-mcp-server.mjs',
      nodeAvailable: true,
      apps: [
        {
          id: 'antigravity',
          name: 'Antigravity',
          installed: true,
          connected: false,
          configPath: 'C:/Users/demo/.gemini/antigravity/mcp_config.json',
          configExists: true,
          backupPath: null,
          detail: 'Installed',
        },
      ],
    }
    const connectResult: ExternalAppActionResult = {
      appId: 'antigravity',
      connected: true,
      configPath: 'C:/Users/demo/.gemini/antigravity/mcp_config.json',
      backupPath: 'C:/Users/demo/.gemini/antigravity/mcp_config.json.pixelmap-backup.json',
      serverPath: 'C:/Program Files/PixelMap Studio/mcp-server/pixelmap-mcp-server.mjs',
      message: 'Connected Antigravity',
    }
    const disconnectResult: ExternalAppActionResult = {
      appId: 'cursor',
      connected: false,
      configPath: 'C:/Users/demo/.cursor/mcp.json',
      backupPath: 'C:/Users/demo/.cursor/mcp.json.pixelmap-backup.json',
      serverPath: 'C:/Program Files/PixelMap Studio/mcp-server/pixelmap-mcp-server.mjs',
      message: 'Disconnected Cursor',
    }

    const invokeMock = vi.fn(async (command: string) => {
      if (command === 'detect_external_ai_apps') return sampleReport
      if (command === 'connect_external_ai_app') return connectResult
      if (command === 'disconnect_external_ai_app') return disconnectResult
      throw new Error(`Unexpected command ${command}`)
    })

    ;(globalThis as { __TAURI_INTERNALS__?: { invoke: typeof invokeMock } }).__TAURI_INTERNALS__ = {
      invoke: invokeMock,
    }

    expect(isTauriDesktop()).toBe(true)

    const report = await detectExternalAiApps()
    expect(report).toEqual(sampleReport)
    expect(invokeMock).toHaveBeenNthCalledWith(1, 'detect_external_ai_apps', {})

    const connected = await connectExternalAiApp('antigravity', 'C:/Projects/arena.pixl.json')
    expect(connected).toEqual(connectResult)
    expect(invokeMock).toHaveBeenNthCalledWith(2, 'connect_external_ai_app', {
      appId: 'antigravity',
      projectPath: 'C:/Projects/arena.pixl.json',
    })

    const connectedNoPath = await connectExternalAiApp('claude')
    expect(connectedNoPath).toEqual(connectResult)
    expect(invokeMock).toHaveBeenNthCalledWith(3, 'connect_external_ai_app', {
      appId: 'claude',
      projectPath: undefined,
    })

    const disconnected = await disconnectExternalAiApp('cursor')
    expect(disconnected).toEqual(disconnectResult)
    expect(invokeMock).toHaveBeenNthCalledWith(4, 'disconnect_external_ai_app', {
      appId: 'cursor',
    })
  })

  it('supports setTauriInvokeForTesting seam cleanly', async () => {
    const invokeMock = vi.fn(async () => ({
      serverPath: null,
      nodeAvailable: false,
      apps: [],
    }))
    setTauriInvokeForTesting(invokeMock)

    expect(isTauriDesktop()).toBe(true)
    const report = await detectExternalAiApps()
    expect(report.nodeAvailable).toBe(false)
    expect(invokeMock).toHaveBeenCalledWith('detect_external_ai_apps', {})
  })
})

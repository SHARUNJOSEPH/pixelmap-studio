// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AccountPanel } from '../../src/features/account/AccountPanel'
import { AiAssistantView } from '../../src/features/ai/AiAssistantView'
import { createEmptyProject, type ProjectDocument } from '../../src/domain/project/project-commands'
import {
  setTauriInvokeForTesting,
  type ExternalAiDetectionReport,
  type ExternalAppActionResult,
} from '../../src/infrastructure/platform/tauri-bridge'
import {
  clearAiProviderConfig,
  clearMcpConfig,
  getAiConnectionStatus,
  getMcpConnectionStatus,
  loadAiProviderConfig,
  loadMcpConfig,
  loadStudioProfile,
} from '../../src/features/account/account-store'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function setInputValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
  setter?.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.dispatchEvent(new Event('change', { bubbles: true }))
}

describe('AccountPanel', () => {
  afterEach(() => {
    setTauriInvokeForTesting(null)
    delete (globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    localStorage.clear()
    document.body.innerHTML = ''
  })

  it('makes the offline and external-connection boundaries explicit without exposing private or prefilled company presets publicly', () => {
    const html = renderToStaticMarkup(<AccountPanel onClose={() => undefined} />)
    expect(html).toContain('Offline mode is active')
    expect(html).toContain('no AI provider or MCP connection is contacted')
    expect(html).toContain('Not connected')
    expect(html).not.toContain('Studio Neutral')
    expect(html).not.toContain('mediaPro Preset')
    expect(html).not.toContain('mediaproav.com')
    expect(loadStudioProfile().brandingPreset).toBe('custom')
    expect(loadStudioProfile().companyName).toBe('')
  })

  it('opens the creator About popover from the "!" button in the account header', async () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(<AccountPanel onClose={() => undefined} />)
    })

    const aboutBtn = container.querySelector('.account-about-btn') as HTMLButtonElement
    expect(aboutBtn).not.toBeNull()
    expect(aboutBtn.textContent).toBe('!')
    expect(container.querySelector('.account-about-popover')).toBeNull()

    act(() => {
      aboutBtn.click()
    })
    const popover = container.querySelector('.account-about-popover') as HTMLElement
    expect(popover).not.toBeNull()
    expect(popover.textContent).toContain('PixelMap Studio')
    expect(popover.textContent).toContain('0.1.0')
    expect(popover.textContent).toContain('SHARUNJOSEPH')

    act(() => {
      aboutBtn.click()
    })
    expect(container.querySelector('.account-about-popover')).toBeNull()

    act(() => {
      root.unmount()
    })
  })

  it('unlocks mediaPro branding only for @mediaproav.com email and persists studio & AI settings locally', async () => {
    const onStudioProfileChange = vi.fn()
    const onAiConfigChange = vi.fn()
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(
        <AccountPanel
          onClose={() => undefined}
          onStudioProfileChange={onStudioProfileChange}
          onAiConfigChange={onAiConfigChange}
        />,
      )
    })

    // Public user with gmail does NOT see mediaPro Preset
    const emailInput = Array.from(container.querySelectorAll('label.account-field')).find((l) =>
      l.textContent?.includes('Contact / Validation Email'),
    )?.querySelector('input') as HTMLInputElement
    act(() => {
      setInputValue(emailInput, 'designer@gmail.com')
    })
    expect(container.textContent).not.toContain('mediaPro Preset')

    // Entering an @mediaproav.com email unlocks mediaPro Preset cleanly
    act(() => {
      setInputValue(emailInput, 'engineer@mediaproav.com')
    })
    const mediaproBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'mediaPro Preset') as HTMLButtonElement
    expect(mediaproBtn).toBeDefined()
    act(() => {
      mediaproBtn.click()
    })

    const displayNameInput = Array.from(container.querySelectorAll('label.account-field')).find((l) =>
      l.textContent?.includes('Display Name'),
    )?.querySelector('input') as HTMLInputElement
    act(() => {
      setInputValue(displayNameInput, 'A. Engineer')
    })

    const saveProfileBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Save Studio Profile') as HTMLButtonElement
    act(() => {
      saveProfileBtn.click()
    })
    expect(onStudioProfileChange).toHaveBeenCalledTimes(1)
    expect(loadStudioProfile().brandingPreset).toBe('mediapro')
    expect(loadStudioProfile().displayName).toBe('A. Engineer')

    // Switching back to non-company email automatically clears company preset back to blank Custom
    act(() => {
      setInputValue(emailInput, 'freelance@example.com')
    })
    expect(container.textContent).not.toContain('mediaPro Preset')
    expect(container.textContent).not.toContain('Studio Neutral')
    act(() => {
      saveProfileBtn.click()
    })
    expect(loadStudioProfile().brandingPreset).toBe('custom')
    expect(loadStudioProfile().companyName).toBe('')

    // Switch to AI Provider tab, configure Gemini key locally, verify status, then clear
    const aiTab = Array.from(container.querySelectorAll('[role="tab"]')).find((b) => b.textContent === 'AI Provider') as HTMLButtonElement
    act(() => {
      aiTab.click()
    })
    const geminiCard = Array.from(container.querySelectorAll('.account-provider-card')).find((b) =>
      b.textContent?.includes('Google Gemini API'),
    ) as HTMLButtonElement
    act(() => {
      geminiCard.click()
    })

    const keyInput = container.querySelector('input[type="password"]') as HTMLInputElement
    act(() => {
      setInputValue(keyInput, 'AIza-test-local-key-1234')
    })
    const saveAiBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.includes('Save & Connect')) as HTMLButtonElement
    act(() => {
      saveAiBtn.click()
    })

    expect(onAiConfigChange).toHaveBeenCalled()
    expect(getAiConnectionStatus(loadAiProviderConfig())).toMatchObject({
      isConnected: true,
      headerLabel: 'Connected · Gemini',
    })

    clearAiProviderConfig()
    expect(getAiConnectionStatus(loadAiProviderConfig())).toMatchObject({
      isConnected: false,
      headerLabel: 'Working offline',
    })

    // Configure Studio Local Tools in AI Provider tab: connecting grants full tool access with no checkbox gating
    const studioMcpBtn = Array.from(container.querySelectorAll('.account-provider-card')).find((b) =>
      b.textContent?.includes('Studio Local Tools'),
    ) as HTMLButtonElement
    act(() => {
      studioMcpBtn.click()
    })
    expect(container.querySelector('.account-mcp-tool-list')).toBeNull()

    const saveMcpBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Save & Enable MCP') as HTMLButtonElement
    act(() => {
      saveMcpBtn.click()
    })
    const savedMcp = loadMcpConfig()
    expect(savedMcp.enabled).toBe(true)
    expect(savedMcp.mode).toBe('local-tools')
    expect(getMcpConnectionStatus(savedMcp)).toMatchObject({
      isConnected: true,
      enabledToolCount: 5,
    })

    act(() => {
      root.unmount()
    })

    // Verify AiAssistantView runs the allowed MCP tool and emits a reviewable diff without auto-applying
    const assistantContainer = document.createElement('div')
    document.body.appendChild(assistantContainer)
    const assistantRoot = createRoot(assistantContainer)
    const project = createEmptyProject('MCP CHECK')
    project.screens.push({
      id: 'scr-1',
      name: '  main wall  ',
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
    })
    const onApply = vi.fn<(next: ProjectDocument) => Promise<void>>(async () => undefined)

    act(() => {
      assistantRoot.render(
        <AiAssistantView
          project={project}
          aiConfig={loadAiProviderConfig()}
          mcpConfig={savedMcp}
          onApply={onApply}
          onClose={() => undefined}
        />,
      )
    })

    const toolSelect = assistantContainer.querySelector('select[aria-label="Select MCP tool"]') as HTMLSelectElement
    act(() => {
      setInputValue(toolSelect, 'normalize_screen_labels')
    })
    const runToolBtn = Array.from(assistantContainer.querySelectorAll('button')).find((b) => b.textContent === 'Run MCP Tool') as HTMLButtonElement
    await act(async () => {
      runToolBtn.click()
    })
    expect(onApply).not.toHaveBeenCalled()
    expect(assistantContainer.textContent).toContain('Standardize primary screen label')

    const applyBtn = Array.from(assistantContainer.querySelectorAll('button')).find((b) => b.textContent === 'Apply change') as HTMLButtonElement
    await act(async () => {
      applyBtn.click()
    })
    expect(onApply).toHaveBeenCalledTimes(1)
    expect(onApply.mock.calls[0][0].screens[0].name).toBe('MAIN WALL')

    clearMcpConfig()
    expect(getMcpConnectionStatus(loadMcpConfig()).isConnected).toBe(false)

    act(() => {
      assistantRoot.unmount()
    })
  })

  it('makes zero localhost or external probes on initial mount across all tabs', () => {
    const fetchMock = vi.fn(async () => {
      throw new Error('Unexpected network call on mount')
    })
    vi.stubGlobal('fetch', fetchMock)

    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(<AccountPanel onClose={() => undefined} />)
    })
    expect(fetchMock).not.toHaveBeenCalled()

    const aiTab = Array.from(container.querySelectorAll('[role="tab"]')).find((b) => b.textContent === 'AI Provider') as HTMLButtonElement
    act(() => {
      aiTab.click()
    })
    expect(fetchMock).not.toHaveBeenCalled()

    const workspaceTab = Array.from(container.querySelectorAll('[role="tab"]')).find((b) => b.textContent === 'Workspace') as HTMLButtonElement
    act(() => {
      workspaceTab.click()
    })
    expect(fetchMock).not.toHaveBeenCalled()

    act(() => {
      root.unmount()
    })
  })

  it('scans local AI & MCP ports on demand, connects 1-click, and updates browser External Connect tiles with clipboard copy', async () => {
    const writeTextMock = vi.fn(async () => undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    })

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url === 'http://127.0.0.1:11434/api/tags') {
        return new Response(JSON.stringify({ models: [{ name: 'qwen2.5-coder:7b' }] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }
      if (url === 'http://127.0.0.1:3001/mcp') {
        const body = JSON.parse(String(init?.body ?? '{}')) as { id?: number; method: string }
        if (body.method === 'initialize') {
          return new Response(
            JSON.stringify({ jsonrpc: '2.0', id: body.id, result: { serverInfo: { title: 'PixelMap Studio MCP' } } }),
            { status: 200, headers: { 'content-type': 'application/json', 'mcp-session-id': 'sess-ui-1' } },
          )
        }
        if (body.method === 'notifications/initialized') {
          return new Response(null, { status: 202 })
        }
        if (body.method === 'tools/list') {
          return new Response(
            JSON.stringify({
              jsonrpc: '2.0',
              id: body.id,
              result: {
                tools: [{ name: 'inspect_project', description: 'Inspect project', annotations: { readOnlyHint: true } }],
              },
            }),
            { status: 200, headers: { 'content-type': 'application/json', 'mcp-session-id': 'sess-ui-1' } },
          )
        }
      }
      throw new TypeError(`Refused ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const onAiConfigChange = vi.fn()
    const onMcpConfigChange = vi.fn()
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    act(() => {
      root.render(
        <AccountPanel
          onClose={() => undefined}
          onAiConfigChange={onAiConfigChange}
          onMcpConfigChange={onMcpConfigChange}
        />,
      )
    })

    const aiTab = Array.from(container.querySelectorAll('[role="tab"]')).find((b) => b.textContent === 'AI Provider') as HTMLButtonElement
    act(() => {
      aiTab.click()
    })

    // Browser mode shows all 5 external tiles with exact "Browser copy mode" before scanning
    for (const appId of ['antigravity', 'claude', 'cursor', 'chatgpt', 'ollama']) {
      const tile = container.querySelector(`[data-external-app="${appId}"]`) as HTMLElement
      expect(tile).not.toBeNull()
      expect(tile.querySelector('.account-external-badge')?.textContent).toBe('Browser copy mode')
    }

    // Trigger on-demand local scan
    const scanBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Scan Local AI & MCP') as HTMLButtonElement
    await act(async () => {
      scanBtn.click()
    })

    const probedUrls = fetchMock.mock.calls.map(([u]) => String(u))
    expect(probedUrls.some((u) => u.includes(':11434/'))).toBe(true)
    expect(probedUrls.some((u) => u.includes(':1234/'))).toBe(true)
    expect(probedUrls.some((u) => u.includes(':3001/mcp'))).toBe(true)

    const ollamaRow = container.querySelector('[data-scan-target="ollama"]') as HTMLElement
    const lmStudioRow = container.querySelector('[data-scan-target="lm-studio"]') as HTMLElement
    const mcpRow = container.querySelector('[data-scan-target="local-mcp"]') as HTMLElement
    expect(ollamaRow.textContent).toContain('Found')
    expect(lmStudioRow.textContent).toContain('Not detected')
    expect(mcpRow.textContent).toContain('Found')

    // Ollama External App tile updates to "Detected" while others stay "Browser copy mode"
    expect(
      container.querySelector('[data-external-app="ollama"] .account-external-badge')?.textContent,
    ).toBe('Detected')
    expect(
      container.querySelector('[data-external-app="antigravity"] .account-external-badge')?.textContent,
    ).toBe('Browser copy mode')

    // 1-click Connect on Ollama and Local MCP
    const ollamaConnectBtn = Array.from(ollamaRow.querySelectorAll('button')).find((b) => b.textContent === 'Connect') as HTMLButtonElement
    act(() => {
      ollamaConnectBtn.click()
    })
    expect(onAiConfigChange).toHaveBeenCalledTimes(1)
    expect(loadAiProviderConfig()).toMatchObject({
      providerId: 'ollama',
      enabled: true,
      baseUrl: 'http://127.0.0.1:11434/v1',
      model: 'qwen2.5-coder:7b',
    })

    const mcpConnectBtn = Array.from(mcpRow.querySelectorAll('button')).find((b) => b.textContent === 'Connect') as HTMLButtonElement
    act(() => {
      mcpConnectBtn.click()
    })
    expect(onMcpConfigChange).toHaveBeenCalledTimes(1)
    expect(loadMcpConfig()).toMatchObject({
      mode: 'http',
      enabled: true,
      endpointUrl: 'http://127.0.0.1:3001/mcp',
      sessionId: 'sess-ui-1',
    })
    expect(loadMcpConfig().discoveredTools.map((t) => t.id)).toEqual(['inspect_project'])

    // Copy Setup writes clipboard snippet and shows transient "Copied" feedback
    const antigravityTile = container.querySelector('[data-external-app="antigravity"]') as HTMLElement
    const copyBtn = Array.from(antigravityTile.querySelectorAll('button')).find((b) => b.textContent === 'Copy Setup') as HTMLButtonElement
    await act(async () => {
      copyBtn.click()
    })
    expect(writeTextMock).toHaveBeenCalledTimes(1)
    expect(writeTextMock.mock.calls[0][0]).toContain('"pixelmap-studio"')
    expect(copyBtn.textContent).toBe('Copied')

    act(() => {
      root.unmount()
    })
  })

  it('renders Tauri desktop detection badges and triggers 1-click Connect and Disconnect', async () => {
    const appState = {
      antigravityConnected: false,
      claudeConnected: true,
    }

    const buildReport = (): ExternalAiDetectionReport => ({
      serverPath: 'C:/Program Files/PixelMap Studio/mcp-server/pixelmap-mcp-server.mjs',
      nodeAvailable: true,
      apps: [
        {
          id: 'antigravity',
          name: 'Antigravity',
          installed: true,
          connected: appState.antigravityConnected,
          configPath: 'C:/Users/demo/.gemini/antigravity/mcp_config.json',
          configExists: true,
          backupPath: null,
          detail: 'Installed',
        },
        {
          id: 'claude',
          name: 'Claude',
          installed: true,
          connected: appState.claudeConnected,
          configPath: 'C:/Users/demo/AppData/Roaming/Claude/claude_desktop_config.json',
          configExists: true,
          backupPath: null,
          detail: 'Installed',
        },
        {
          id: 'cursor',
          name: 'Cursor',
          installed: false,
          connected: false,
          configPath: 'C:/Users/demo/.cursor/mcp.json',
          configExists: false,
          backupPath: null,
          detail: 'Not detected',
        },
      ],
    })

    const invokeMock = vi.fn(async (command: string, args?: Record<string, unknown>) => {
      if (command === 'detect_external_ai_apps') {
        return buildReport()
      }
      if (command === 'connect_external_ai_app') {
        if (args?.appId === 'antigravity') appState.antigravityConnected = true
        const res: ExternalAppActionResult = {
          appId: 'antigravity',
          connected: true,
          configPath: 'C:/Users/demo/.gemini/antigravity/mcp_config.json',
          backupPath: 'C:/Users/demo/.gemini/antigravity/mcp_config.json.pixelmap-backup.json',
          serverPath: 'C:/Program Files/PixelMap Studio/mcp-server/pixelmap-mcp-server.mjs',
          message: 'Connected Antigravity',
        }
        return res
      }
      if (command === 'disconnect_external_ai_app') {
        if (args?.appId === 'claude') appState.claudeConnected = false
        const res: ExternalAppActionResult = {
          appId: 'claude',
          connected: false,
          configPath: 'C:/Users/demo/AppData/Roaming/Claude/claude_desktop_config.json',
          backupPath: 'C:/Users/demo/AppData/Roaming/Claude/claude_desktop_config.json.pixelmap-backup.json',
          serverPath: 'C:/Program Files/PixelMap Studio/mcp-server/pixelmap-mcp-server.mjs',
          message: 'Disconnected Claude',
        }
        return res
      }
      throw new Error(`Unexpected command ${command}`)
    })
    setTauriInvokeForTesting(invokeMock)

    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    await act(async () => {
      root.render(<AccountPanel onClose={() => undefined} />)
    })

    const aiTab = Array.from(container.querySelectorAll('[role="tab"]')).find((b) => b.textContent === 'AI Provider') as HTMLButtonElement
    await act(async () => {
      aiTab.click()
    })

    expect(
      container.querySelector('[data-external-app="antigravity"] .account-external-badge')?.textContent,
    ).toBe('Detected')
    expect(
      container.querySelector('[data-external-app="claude"] .account-external-badge')?.textContent,
    ).toBe('Connected')
    expect(
      container.querySelector('[data-external-app="cursor"] .account-external-badge')?.textContent,
    ).toBe('Not detected')
    expect(
      container.querySelector('[data-external-app="chatgpt"] .account-external-badge')?.textContent,
    ).toBe('Browser copy mode')
    expect(
      container.querySelector('[data-external-app="ollama"] .account-external-badge')?.textContent,
    ).toBe('Not detected')

    // Click Connect on Antigravity
    const antigravityTile = container.querySelector('[data-external-app="antigravity"]') as HTMLElement
    const connectBtn = Array.from(antigravityTile.querySelectorAll('button')).find((b) => b.textContent === 'Connect') as HTMLButtonElement
    await act(async () => {
      connectBtn.click()
    })
    expect(invokeMock).toHaveBeenCalledWith('connect_external_ai_app', {
      appId: 'antigravity',
      projectPath: undefined,
    })
    expect(
      container.querySelector('[data-external-app="antigravity"] .account-external-badge')?.textContent,
    ).toBe('Connected')

    // Click Disconnect on Claude
    const claudeTile = container.querySelector('[data-external-app="claude"]') as HTMLElement
    const disconnectBtn = Array.from(claudeTile.querySelectorAll('button')).find((b) => b.textContent === 'Disconnect') as HTMLButtonElement
    await act(async () => {
      disconnectBtn.click()
    })
    expect(invokeMock).toHaveBeenCalledWith('disconnect_external_ai_app', {
      appId: 'claude',
    })
    expect(
      container.querySelector('[data-external-app="claude"] .account-external-badge')?.textContent,
    ).toBe('Detected')

    act(() => {
      root.unmount()
    })
  })

  it('renders ExternalConnectSection only in the AI Provider tab and defers Tauri detection until AI Provider is active', async () => {
    const invokeMock = vi.fn(async (command: string): Promise<ExternalAiDetectionReport> => {
      if (command === 'detect_external_ai_apps') {
        return {
          serverPath: 'C:/Program Files/PixelMap Studio/mcp-server/pixelmap-mcp-server.mjs',
          nodeAvailable: true,
          apps: [
            {
              id: 'antigravity',
              name: 'Antigravity',
              installed: true,
              connected: false,
              configPath: 'C:/Users/demo/.gemini/antigravity/mcp_config.json',
              configExists: false,
              backupPath: null,
              detail: 'Detected',
            },
          ],
        }
      }
      throw new Error(`Unexpected command ${command}`)
    })
    setTauriInvokeForTesting(invokeMock)

    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    await act(async () => {
      root.render(<AccountPanel onClose={() => undefined} />)
    })

    // Studio Profile tab must NOT render Connect External App tiles or probe desktop filesystem on mount
    expect(container.querySelector('[data-external-app]')).toBeNull()
    expect(invokeMock).not.toHaveBeenCalled()

    const aiTab = Array.from(container.querySelectorAll('[role="tab"]')).find(
      (b) => b.textContent === 'AI Provider',
    ) as HTMLButtonElement
    await act(async () => {
      aiTab.click()
    })

    expect(invokeMock).toHaveBeenCalledTimes(1)
    expect(invokeMock).toHaveBeenCalledWith('detect_external_ai_apps', {})
    expect(container.querySelector('[data-external-app="antigravity"]')).not.toBeNull()

    act(() => {
      root.unmount()
    })
  })
})

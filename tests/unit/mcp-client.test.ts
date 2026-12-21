// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createEmptyProject } from '../../src/domain/project/project-commands'
import { discoverHttpMcpTools, executeMcpTool } from '../../src/domain/ai/mcp-client'
import {
  clearMcpConfig,
  createDefaultMcpConfig,
  getMcpConnectionStatus,
  loadMcpConfig,
  saveMcpConfig,
} from '../../src/features/account/account-store'

function makeSampleProject() {
  const project = createEmptyProject('TEST STAGE')
  project.screens.push({
    id: 'scr-1',
    name: '  main   wall ',
    geometry: 'rectangular',
    widthM: 12,
    heightM: 5,
    pitchMm: 3.9,
    cabinetColumns: 24,
    cabinetRows: 10,
    cabinetWidthM: 0.5,
    cabinetHeightM: 0.5,
    cabinetPixelWidth: 128,
    cabinetPixelHeight: 128,
  })
  project.pixelMaps['scr-1'] = {
    pattern: 'serpentine-row',
    disabledPanels: [],
    panelsPerChain: 60, // Exceeds MCTRL4K 39 panels/port @ 60 Hz / 8-bit
    dataPorts: 10,
    sparePorts: 0,
    cableStandardLengthM: 10,
    serviceLoopM: 2,
    powerCablePerPanelM: 1.5,
    powerBasis: 'unknown',
    powerConfidence: 'unverified',
    powerMaximum: 0,
    powerTypical: 0,
    powerVoltageV: 230,
    powerDesignMargin: 0.15,
    supportPanelWeightKg: 0,
    supportStructureWeightKg: 0,
    supportSafetyFactor: 1.25,
    supportConfidence: 'unverified',
    processorModel: 'NovaStar MCTRL4K',
    processorMaximumPixels: 8_800_000,
    processorMaximumPixelsPerPort: 650_000,
    processorOutputPorts: 16,
    processorSparePorts: 0,
    processorConfidence: 'confirmed',
    processorRefreshRateHz: 60,
    processorBitDepth: 8,
    cabinetPixelWidth: 128,
    cabinetPixelHeight: 128,
  }
  return project
}

describe('MCP client & local studio tools', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('starts disabled by default and grants full tool access once enabled', async () => {
    const project = makeSampleProject()
    const defaults = loadMcpConfig()
    expect(defaults.mode).toBe('off')
    expect(defaults.enabled).toBe(false)
    expect(getMcpConnectionStatus(defaults)).toEqual({
      isConnected: false,
      badgeLabel: 'Not connected',
      shortLabel: 'Not connected',
      enabledToolCount: 0,
    })

    await expect(executeMcpTool(defaults, project, 'inspect_led_system')).rejects.toThrow('MCP Tools are not enabled')

    const enabledLocal = saveMcpConfig({
      ...createDefaultMcpConfig(),
      mode: 'local-tools',
      enabled: true,
    })
    expect(getMcpConnectionStatus(enabledLocal)).toMatchObject({
      isConnected: true,
      enabledToolCount: 5,
    })

    clearMcpConfig()
  })

  it('runs local audit and non-destructive diff proposals across project screens without mutating source', async () => {
    const project = makeSampleProject()
    const beforeSnapshot = JSON.stringify(project)

    const config = saveMcpConfig({
      ...createDefaultMcpConfig(),
      mode: 'local-tools',
      enabled: true,
    })

    const audit = await executeMcpTool(config, project, 'inspect_led_system')
    expect(audit.readOnly).toBe(true)
    expect(audit.summary).toContain('12m × 5m')
    expect(audit.details.join(' ')).toContain('3,932,160')

    const labelRun = await executeMcpTool(config, project, 'normalize_screen_labels')
    expect(labelRun.proposal?.changes[0]).toEqual({
      path: 'screens[0].name',
      before: '  main   wall ',
      after: 'MAIN WALL',
    })
    expect(JSON.stringify(project)).toBe(beforeSnapshot)

    const appliedLabel = labelRun.proposal!.apply(project)
    expect(appliedLabel.screens[0].name).toBe('MAIN WALL')

    const balanceRun = await executeMcpTool(config, project, 'balance_processor_chains')
    expect(balanceRun.proposal).toBeDefined()
    const chainChange = balanceRun.proposal!.changes.find((c) => c.path.endsWith('.panelsPerChain'))
    expect(chainChange).toEqual({
      path: 'pixelMaps.scr-1.panelsPerChain',
      before: '60',
      after: '39',
    })
    const balancedProject = balanceRun.proposal!.apply(project)
    expect(balancedProject.pixelMaps['scr-1'].panelsPerChain).toBe(39)
    expect(balancedProject.pixelMaps['scr-1'].dataPorts).toBe(16)
  })

  it('supports MCP Streamable HTTP initialize, SSE tools/list, and tools/call with session + bearer headers', async () => {
    const project = makeSampleProject()
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const payload = JSON.parse(String(init?.body ?? '{}')) as { id?: number; method: string; params?: Record<string, unknown> }
      if (payload.method === 'initialize') {
        return new Response(
          JSON.stringify({
            jsonrpc: '2.0',
            id: payload.id,
            result: { serverInfo: { name: 'novastar-mcp', title: 'NovaStar Helper MCP' } },
          }),
          {
            status: 200,
            headers: {
              'content-type': 'application/json',
              'mcp-session-id': 'sess-abc-123',
            },
          },
        )
      }
      if (payload.method === 'notifications/initialized') {
        return new Response(null, { status: 202 })
      }
      if (payload.method === 'tools/list') {
        const sse = [
          'event: message',
          `data: ${JSON.stringify({
            jsonrpc: '2.0',
            id: payload.id,
            result: {
              tools: [
                {
                  name: 'validate_cabinet_power',
                  title: 'Validate Cabinet Power',
                  description: 'Reads PSU limits from remote inventory.',
                  annotations: { readOnlyHint: true },
                },
                {
                  name: 'rename_main_wall',
                  description: 'Suggests a venue-specific wall name.',
                },
              ],
            },
          })}`,
        ].join('\n')
        return new Response(sse, {
          status: 200,
          headers: { 'content-type': 'text/event-stream' },
        })
      }
      if (payload.method === 'tools/call') {
        expect((init?.headers as Record<string, string>)['mcp-session-id']).toBe('sess-abc-123')
        expect((init?.headers as Record<string, string>).authorization).toBe('Bearer secret-mcp-tok')
        return new Response(
          JSON.stringify({
            jsonrpc: '2.0',
            id: payload.id,
            result: {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify({
                    summary: 'Power check OK and proposed venue label.',
                    suggestedScreenName: 'FOH LED WALL',
                  }),
                },
              ],
            },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )
      }
      return new Response('Unknown', { status: 404 })
    })

    vi.stubGlobal('fetch', fetchMock)

    const baseConfig = {
      ...createDefaultMcpConfig(),
      mode: 'http' as const,
      enabled: true,
      endpointUrl: 'http://localhost:3001/mcp',
      authToken: 'secret-mcp-tok',
    }
    const discovery = await discoverHttpMcpTools(baseConfig)
    expect(discovery.ok).toBe(true)
    expect(discovery.sessionId).toBe('sess-abc-123')
    expect(discovery.serverName).toBe('NovaStar Helper MCP')
    expect(discovery.tools.map((t) => [t.id, t.readOnly])).toEqual([
      ['validate_cabinet_power', true],
      ['rename_main_wall', false],
    ])

    const enabledConfig = saveMcpConfig({
      ...baseConfig,
      sessionId: discovery.sessionId,
      serverName: discovery.serverName ?? '',
      discoveredTools: discovery.tools,
    })

    const callResult = await executeMcpTool(enabledConfig, project, 'rename_main_wall', '{"venue":"Arena"}')
    expect(callResult.summary).toBe('Power check OK and proposed venue label.')
    expect(callResult.proposal?.changes[0]?.after).toBe('FOH LED WALL')
  })
})

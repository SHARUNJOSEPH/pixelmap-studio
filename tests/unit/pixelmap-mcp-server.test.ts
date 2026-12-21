// @vitest-environment node
import { spawn } from 'node:child_process'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { afterEach, describe, expect, it } from 'vitest'
import {
  createStdioProcessor,
  startHttpServer,
} from '../../mcp-server/pixelmap-mcp-server.mjs'
import {
  PROJECT_TOOL_DEFINITIONS,
  diffLedWalls,
  diffProjects,
  inspectLedWall,
  inspectProject,
  listWorkspaceProjects,
} from '../../mcp-server/project-tools.mjs'
import { discoverHttpMcpTools, executeMcpTool } from '../../src/domain/ai/mcp-client'
import type { StoredMcpConfig } from '../../src/features/account/account-store'

function makeSampleProject(overrides: {
  name?: string
  revision?: number
  updatedAt?: string
  screens?: Array<Record<string, unknown>>
  pixelMaps?: Record<string, Record<string, unknown>>
  documents?: Record<string, unknown>
} = {}) {
  const screen1 = {
    id: 'scr-main',
    name: 'Main Stage Wall',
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
  }
  const defaultPixelMap = {
    pattern: 'serpentine-row',
    disabledPanels: [],
    panelsPerChain: 12,
    dataPorts: 16,
    sparePorts: 0,
    cableStandardLengthM: 10,
    serviceLoopM: 2,
    powerCablePerPanelM: 1.5,
    powerBasis: 'watts-per-panel',
    powerConfidence: 'confirmed',
    powerMaximum: 180,
    powerTypical: 75,
    powerVoltageV: 230,
    powerDesignMargin: 0.15,
    supportPanelWeightKg: 8.5,
    supportStructureWeightKg: 120,
    supportSafetyFactor: 1.25,
    supportConfidence: 'confirmed',
    processorModel: 'NovaStar MCTRL4K',
    processorMaximumPixels: 8_800_000,
    processorMaximumPixelsPerPort: 650_000,
    processorOutputPorts: 16,
    processorSparePorts: 0,
    processorConfidence: 'confirmed',
    processorRefreshRateHz: 60,
    processorBitDepth: 8,
    smartTopologyMode: 'auto-port',
    cabinetPixelWidth: 128,
    cabinetPixelHeight: 128,
  }

  return {
    schemaVersion: 1,
    revision: overrides.revision ?? 3,
    metadata: {
      name: overrides.name ?? 'Arena Tour 2026',
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: overrides.updatedAt ?? '2026-12-10T12:00:00.000Z',
    },
    screens: overrides.screens ?? [screen1],
    profileSnapshots: [],
    sourceEvidence: [],
    pixelMaps: overrides.pixelMaps ?? { 'scr-main': defaultPixelMap },
    documents: overrides.documents ?? {},
  }
}

function makeEnvelope(project: Record<string, unknown>) {
  return {
    format: 'pixelmap-studio-project',
    formatVersion: 1,
    exportedAt: '2026-12-10T12:05:00.000Z',
    project,
  }
}

const tempDirs: string[] = []
const activeServers: Array<{ close: (cb: () => void) => void }> = []

async function createTempDir() {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'pixelmap-mcp-test-'))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  while (activeServers.length > 0) {
    const server = activeServers.pop()!
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    await rm(dir, { recursive: true, force: true })
  }
})

describe('PixelMap MCP project tools', () => {
  it('lists .pixl.json projects up to depth 2 and skips build/dependency directories', async () => {
    const root = await createTempDir()
    await mkdir(path.join(root, 'shows', 'arena'), { recursive: true })
    await mkdir(path.join(root, 'shows', 'arena', 'too-deep'), { recursive: true })
    await mkdir(path.join(root, 'node_modules', 'pkg'), { recursive: true })
    await mkdir(path.join(root, 'dist'), { recursive: true })

    await writeFile(
      path.join(root, 'root-show.pixl.json'),
      JSON.stringify(makeEnvelope(makeSampleProject({ name: 'Root Show', revision: 1 }))),
      'utf8',
    )
    await writeFile(
      path.join(root, 'shows', 'arena', 'arena-bare.pixl.json'),
      JSON.stringify(makeSampleProject({ name: 'Arena Bare', revision: 7 })),
      'utf8',
    )
    await writeFile(
      path.join(root, 'shows', 'arena', 'too-deep', 'ignored.pixl.json'),
      JSON.stringify(makeEnvelope(makeSampleProject({ name: 'Too Deep' }))),
      'utf8',
    )
    await writeFile(
      path.join(root, 'node_modules', 'pkg', 'ignored.pixl.json'),
      JSON.stringify(makeEnvelope(makeSampleProject({ name: 'Node Modules' }))),
      'utf8',
    )
    await writeFile(
      path.join(root, 'dist', 'ignored.pixl.json'),
      JSON.stringify(makeEnvelope(makeSampleProject({ name: 'Dist' }))),
      'utf8',
    )

    const result = await listWorkspaceProjects({}, { workspaceDir: root })
    expect(result.count).toBe(2)
    expect(result.projects.map((p) => p.projectName).sort()).toEqual(['Arena Bare', 'Root Show'])
    expect(result.summary).toContain('Found 2 PixelMap project files')
  })

  it('inspects both envelope and bare ProjectDocument payloads with validation and pack readiness', async () => {
    const project = makeSampleProject({
      screens: [
        {
          id: 'scr-1',
          name: 'FOH Wall',
          geometry: 'rectangular',
          widthM: 8,
          heightM: 4,
          pitchMm: 0, // invalid pitch to verify validationIssues
          cabinetColumns: 16,
          cabinetRows: 8,
          cabinetPixelWidth: 128,
          cabinetPixelHeight: 128,
        },
      ],
      pixelMaps: {
        'scr-1': {
          processorModel: 'NovaStar MCTRL4K',
          processorRefreshRateHz: 60,
          processorBitDepth: 8,
          dataPorts: 16,
          sparePorts: 0,
          panelsPerChain: 12,
          disabledPanels: [],
        },
      },
      documents: {
        pack: {
          pageSize: 'a3-landscape',
          titleBlock: {
            companyName: 'StageCo',
            jobNo: 'J-42',
            client: '',
            venue: 'O2',
            fileName: 'StageCo-FOH',
          },
          pages: [
            { id: 'p1', kind: 'overview', enabled: true },
            { id: 'p2', kind: 'screen-spec', enabled: false },
          ],
        },
      },
    })

    const bareInspect = await inspectProject({ projectJson: project })
    expect(bareInspect.projectName).toBe('Arena Tour 2026')
    expect(bareInspect.totalPixels).toBe(2_097_152)
    expect(bareInspect.validationIssues).toHaveLength(1)
    expect(bareInspect.validationIssues[0]?.code).toBe('screen.pitch.invalid')
    expect(bareInspect.documentPackReadiness).toMatchObject({
      hasPack: true,
      activeSheets: 1,
      missingTitleBlockFields: ['Client'],
      ready: false,
    })

    const dir = await createTempDir()
    const filePath = path.join(dir, 'show.pixl.json')
    await writeFile(filePath, JSON.stringify(makeEnvelope(project)), 'utf8')
    const fileInspect = await inspectProject({ projectPath: filePath }, { workspaceDir: dir })
    expect(fileInspect.projectName).toBe('Arena Tour 2026')
    expect(fileInspect.screenCount).toBe(1)

    // Path traversal outside the configured workspace must be rejected
    await expect(inspectProject({ projectPath: path.join(dir, '..', 'outside.pixl.json') }, { workspaceDir: dir })).rejects.toThrow(
      /outside the allowed workspace/i,
    )
  })

  it('inspects LED wall dimensions, Hz/bit-depth processor budgets, chains, power, and rigging', async () => {
    const project = makeSampleProject({
      pixelMaps: {
        'scr-main': {
          pattern: 'serpentine-row',
          disabledPanels: ['0:0', '0:1'],
          panelsPerChain: 12,
          dataPorts: 16,
          sparePorts: 2,
          powerBasis: 'watts-per-panel',
          powerConfidence: 'confirmed',
          powerMaximum: 200,
          powerTypical: 80,
          powerVoltageV: 230,
          powerDesignMargin: 0.15,
          supportPanelWeightKg: 10,
          supportStructureWeightKg: 100,
          supportSafetyFactor: 1.25,
          supportConfidence: 'confirmed',
          processorModel: 'NovaStar MCTRL4K',
          processorMaximumPixels: 8_800_000,
          processorMaximumPixelsPerPort: 650_000,
          processorOutputPorts: 16,
          processorSparePorts: 2,
          processorRefreshRateHz: 120,
          processorBitDepth: 10,
          cabinetPixelWidth: 128,
          cabinetPixelHeight: 128,
        },
      },
    })

    const wall = await inspectLedWall({ projectJson: project, screenName: 'main stage wall' })
    expect(wall.screenId).toBe('scr-main')
    expect(wall.widthM).toBe(12)
    expect(wall.heightM).toBe(5)
    expect(wall.areaM2).toBe(60)
    expect(wall.disabledPanelsCount).toBe(2)
    expect(wall.activePanels).toBe(238)
    expect(wall.widthPx).toBe(3072)
    expect(wall.heightPx).toBe(1280)
    expect(wall.totalPixels).toBe(3_932_160)
    // 650,000 * (60 / 120) * 0.5 = 162,500 px/port at 120Hz 10-bit
    expect(wall.effectivePixelsPerPort).toBe(162_500)
    expect(wall.portsRequired).toBe(25)
    expect(wall.activePorts).toBe(14)
    expect(wall.requiredChains).toBe(20)
    expect(wall.portPlanStatus).toBe('blocked')
    expect(wall.powerStatus).toBe('planning')
    expect(wall.powerMaximumW).toBe(238 * 200)
    expect(wall.supportStatus).toBe('planning')
    expect(wall.displayWeightKg).toBe(238 * 10 + 100)
    expect(wall.designWeightKg).toBe((238 * 10 + 100) * 1.25)
  })

  it('diffs two projects and two LED walls across revisions', async () => {
    const leftProject = makeSampleProject({
      name: 'Tour V1',
      revision: 1,
      updatedAt: '2026-12-01T00:00:00.000Z',
      screens: [
        {
          id: 'scr-main',
          name: 'Main Wall',
          geometry: 'rectangular',
          widthM: 10,
          heightM: 5,
          pitchMm: 3.9,
          cabinetColumns: 20,
          cabinetRows: 10,
          cabinetPixelWidth: 128,
          cabinetPixelHeight: 128,
        },
        {
          id: 'scr-left',
          name: 'IMAG Left',
          geometry: 'rectangular',
          widthM: 4,
          heightM: 3,
          pitchMm: 3.9,
          cabinetColumns: 8,
          cabinetRows: 6,
          cabinetPixelWidth: 128,
          cabinetPixelHeight: 128,
        },
      ],
      pixelMaps: {
        'scr-main': {
          pattern: 'serpentine-row',
          panelsPerChain: 12,
          dataPorts: 16,
          sparePorts: 0,
          disabledPanels: [],
          processorModel: 'NovaStar MCTRL4K',
          processorRefreshRateHz: 60,
          processorBitDepth: 8,
          powerMaximum: 180,
          powerBasis: 'watts-per-panel',
          supportPanelWeightKg: 8.5,
          smartTopologyMode: 'auto-port',
        },
      },
      documents: {
        pack: {
          pageSize: 'a3-landscape',
          titleBlock: { companyName: 'StageCo', jobNo: 'J1', client: 'Tour', venue: 'Arena' },
          pages: [{ id: 'p1', kind: 'overview', sheetTitleOverride: 'OVERVIEW', enabled: true }],
        },
      },
    })

    const rightProject = makeSampleProject({
      name: 'Tour V2',
      revision: 2,
      updatedAt: '2026-12-02T00:00:00.000Z',
      screens: [
        {
          id: 'scr-main',
          name: 'Main Wall',
          geometry: 'rectangular',
          widthM: 12,
          heightM: 6,
          pitchMm: 2.6,
          cabinetColumns: 24,
          cabinetRows: 12,
          cabinetPixelWidth: 192,
          cabinetPixelHeight: 192,
        },
        {
          id: 'scr-dj',
          name: 'DJ Booth',
          geometry: 'custom',
          widthM: 4,
          heightM: 2,
          pitchMm: 2.6,
          cabinetColumns: 8,
          cabinetRows: 4,
          cabinetPixelWidth: 192,
          cabinetPixelHeight: 192,
        },
      ],
      pixelMaps: {
        'scr-main': {
          pattern: 'row-major',
          panelsPerChain: 10,
          dataPorts: 16,
          sparePorts: 2,
          disabledPanels: ['0:0'],
          processorModel: 'NovaStar MX40 Pro',
          processorRefreshRateHz: 120,
          processorBitDepth: 10,
          powerMaximum: 220,
          powerBasis: 'watts-per-panel',
          supportPanelWeightKg: 9.5,
          smartTopologyMode: 'row-per-port',
        },
      },
      documents: {
        pack: {
          pageSize: 'a4-landscape',
          titleBlock: { companyName: 'StageCo', jobNo: 'J2', client: 'Tour', venue: 'Stadium' },
          pages: [
            { id: 'p1', kind: 'overview', sheetTitleOverride: 'OVERVIEW', enabled: true },
            { id: 'p2', kind: 'screen-spec', sheetTitleOverride: 'WIRING', enabled: true },
          ],
        },
      },
    })

    const projDiff = await diffProjects({ leftProject, rightProject })
    expect(projDiff.metadata.changed.revision).toEqual({ before: 1, after: 2 })
    expect(projDiff.screens.added.map((s) => s.id)).toEqual(['scr-dj'])
    expect(projDiff.screens.removed.map((s) => s.id)).toEqual(['scr-left'])
    expect(projDiff.screens.modified[0]?.id).toBe('scr-main')
    expect(projDiff.pixelMaps[0]?.changes.some((c) => c.field === 'processorModel')).toBe(true)
    expect(projDiff.documentPack.changed).toBe(true)
    expect(projDiff.documentPack.activeSheetChanges.added).toEqual(['WIRING'])

    const wallDiffSameProj = await diffLedWalls({
      projectJson: leftProject,
      leftScreenId: 'scr-main',
      rightScreenId: 'scr-left',
    })
    expect(wallDiffSameProj.deltas.deltaWidthM).toBe(-6)
    expect(wallDiffSameProj.deltas.deltaAreaM2).toBe(-38)

    const wallDiffCrossRev = await diffLedWalls({
      projectJson: leftProject,
      compareProjectJson: rightProject,
      leftScreenId: 'scr-main',
      rightScreenId: 'scr-main',
    })
    expect(wallDiffCrossRev.deltas.deltaWidthM).toBe(2)
    expect(wallDiffCrossRev.deltas.deltaHeightM).toBe(1)
    expect(wallDiffCrossRev.deltas.deltaAreaM2).toBe(22)
    expect(wallDiffCrossRev.deltas.deltaPowerMaximum).toBe(40)
    expect(wallDiffCrossRev.deltas.deltaPanelWeightKg).toBe(1)
    expect(wallDiffCrossRev.pixelMapChanges.some((c) => c.field === 'processorRefreshRateHz')).toBe(true)
  })

  it('uses selected processorModel profile specs when partial pixelMaps omit explicit port/pixel fields', async () => {
    const project = makeSampleProject({
      screens: [
        {
          id: 'scr-1',
          name: 'HD Wall',
          geometry: 'rectangular',
          widthM: 4,
          heightM: 2,
          pitchMm: 2.6,
          cabinetColumns: 8,
          cabinetRows: 4,
          cabinetWidthM: 0.5,
          cabinetHeightM: 0.5,
          cabinetPixelWidth: 192,
          cabinetPixelHeight: 192,
        },
      ],
      pixelMaps: {
        'scr-1': {
          processorModel: 'Brompton Tessera M2',
          processorRefreshRateHz: 60,
          processorBitDepth: 8,
        },
      },
    })

    const wall = await inspectLedWall({ projectJson: project, screenId: 'scr-1' })
    expect(wall.processorModel).toBe('Brompton Tessera M2')
    expect(wall.effectiveMaximumPixels).toBe(2_100_000)
    expect(wall.effectivePixelsPerPort).toBe(525_000)
    expect(wall.activePorts).toBe(4)
    expect(wall.portsRequired).toBe(3)
  })
})

describe('PixelMap MCP stdio & CLI', () => {
  it('prints usage and exits 0 with --help', async () => {
    const child = spawn(process.execPath, ['mcp-server/pixelmap-mcp-server.mjs', '--help'], {
      cwd: process.cwd(),
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (d) => {
      stdout += d.toString('utf8')
    })
    child.stderr.on('data', (d) => {
      stderr += d.toString('utf8')
    })
    const code = await new Promise<number | null>((resolve) => child.on('close', resolve))
    expect(code).toBe(0)
    expect(stderr).toBe('')
    expect(stdout).toContain('--http')
    expect(stdout).toContain('--project')
  })

  it('handles chunked CRLF stdio JSON-RPC messages, notifications, and error codes', async () => {
    const input = new PassThrough()
    const output = new PassThrough()
    const errStream = new PassThrough()

    const responses: Array<Record<string, unknown>> = []
    let outBuf = ''
    output.on('data', (chunk) => {
      outBuf += chunk.toString('utf8')
      const lines = outBuf.split(/\r?\n/)
      outBuf = lines.pop() ?? ''
      for (const line of lines) {
        if (line.trim()) responses.push(JSON.parse(line) as Record<string, unknown>)
      }
    })

    const processor = createStdioProcessor({
      input,
      output,
      error: errStream,
      context: { workspaceDir: process.cwd() },
    })

    const req1 = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } })
    const notif = JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })
    const req2 = JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} })
    const badJson = '{broken json'
    const unknownMethod = JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'resources/list', params: {} })
    const missingProjectCall = JSON.stringify({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'inspect_project', arguments: {} },
    })

    const payload = `${req1}\r\n${notif}\r\n${req2}\r\n${badJson}\n${unknownMethod}\r\n${missingProjectCall}\r\n`
    // Split at arbitrary mid-JSON offsets to verify chunk buffering
    input.write(payload.slice(0, 27))
    input.write(payload.slice(27, 93))
    input.write(payload.slice(93))
    input.end()

    await processor.flush()
    await new Promise((r) => setTimeout(r, 20))

    expect(responses).toHaveLength(5) // notification emits no response
    expect(responses[0]).toMatchObject({
      jsonrpc: '2.0',
      id: 1,
      result: { serverInfo: { name: 'pixelmap-studio-mcp' } },
    })
    const toolsResult = responses[1]?.result as { tools: typeof PROJECT_TOOL_DEFINITIONS }
    expect(toolsResult.tools.map((t) => t.name)).toEqual([
      'list_workspace_projects',
      'inspect_project',
      'inspect_led_wall',
      'diff_projects',
      'diff_led_walls',
    ])
    expect(toolsResult.tools.every((t) => t.annotations.readOnlyHint === true)).toBe(true)

    expect(responses[2]).toMatchObject({ id: null, error: { code: -32700 } })
    expect(responses[3]).toMatchObject({ id: 3, error: { code: -32601 } })
    expect(responses[4]).toMatchObject({ id: 4, error: { code: -32602 } })
    expect(String((responses[4]?.error as { message: string }).message)).toContain('projectPath')
  })
})

describe('PixelMap MCP Streamable HTTP (:0 ephemeral port)', () => {
  it('supports CORS, /health, initialize, tools/list, tools/call, stale session recovery, mcp-client integration, and 413 body cap', async () => {
    const dir = await createTempDir()
    const projectFile = path.join(dir, 'stage.pixl.json')
    const sample = makeSampleProject()
    await writeFile(projectFile, JSON.stringify(makeEnvelope(sample)), 'utf8')

    const server = await startHttpServer({ port: 0, workspaceDir: dir })
    activeServers.push(server)
    const addr = server.address() as { address: string; port: number }
    expect(addr.address).toBe('127.0.0.1')
    const baseUrl = `http://127.0.0.1:${addr.port}`

    // OPTIONS preflight
    const optRes = await fetch(`${baseUrl}/mcp`, { method: 'OPTIONS' })
    expect(optRes.status).toBe(204)
    expect(optRes.headers.get('access-control-allow-origin')).toBe('*')
    expect(optRes.headers.get('access-control-expose-headers')).toContain('mcp-session-id')

    // GET /health
    const healthRes = await fetch(`${baseUrl}/health`)
    expect(healthRes.status).toBe(200)
    expect(await healthRes.json()).toEqual({ ok: true, server: 'pixelmap-studio-mcp', version: '0.1.0' })

    // Permissive stale session ID handling (from restarted app/browser session)
    const staleRes = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'mcp-session-id': 'stale-session-from-previous-run',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'ping', params: {} }),
    })
    expect(staleRes.status).toBe(200)
    expect(staleRes.headers.get('mcp-session-id')).toBe('stale-session-from-previous-run')
    expect(await staleRes.json()).toEqual({ jsonrpc: '2.0', id: 9, result: {} })

    // Real mcp-client.ts integration: discoverHttpMcpTools + executeMcpTool
    const baseConfig: StoredMcpConfig = {
      mode: 'http',
      enabled: true,
      endpointUrl: `${baseUrl}/mcp`,
      authToken: '',
      serverName: '',
      sessionId: '',
      discoveredTools: [],
      lastTestedAt: '',
      lastTestStatus: 'idle',
      lastTestMessage: '',
    }

    const discovered = await discoverHttpMcpTools(baseConfig)
    expect(discovered.ok).toBe(true)
    expect(discovered.serverName).toBe('PixelMap Studio MCP')
    expect(discovered.sessionId).toBeTruthy()
    expect(discovered.tools).toHaveLength(5)

    const connectedConfig: StoredMcpConfig = {
      ...baseConfig,
      sessionId: discovered.sessionId,
      serverName: discovered.serverName ?? '',
      discoveredTools: discovered.tools,
    }

    const runResult = await executeMcpTool(
      connectedConfig,
      sample as unknown as Parameters<typeof executeMcpTool>[1],
      'inspect_led_wall',
      JSON.stringify({ projectPath: projectFile }),
    )
    expect(runResult.isError).toBe(false)
    expect(runResult.summary).toContain('Main Stage Wall: 12m × 5m')

    // 413 body limit (> 2 MiB)
    const oversizedPayload = 'x'.repeat(2 * 1024 * 1024 + 128)
    const bigRes = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: oversizedPayload,
    })
    expect(bigRes.status).toBe(413)
  })
})

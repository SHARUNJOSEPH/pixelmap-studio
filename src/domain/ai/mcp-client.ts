import {
  buildWiringEngineeringSnapshotFromProject,
  formatCompactNumber,
} from '../documents/wiring-engineering'
import type { PixelMapSettings, ProjectDocument } from '../project/project-commands'
import type { AiProposal } from './assistant-contract'
import { parseAiJsonReply } from './connected-ai-client'
import type { StoredMcpConfig, StoredMcpTool } from '../../features/account/account-store'

export const STUDIO_MCP_TOOLS: readonly StoredMcpTool[] = [
  {
    id: 'inspect_led_system',
    label: 'Inspect LED System & Load',
    description: 'Audits wall dimensions, cabinet grid, total pixel load, power profile, and rigging readiness.',
    readOnly: true,
  },
  {
    id: 'check_processor_ports',
    label: 'Check Processor Ports & Chains',
    description: 'Verifies Hz/bit-depth port pixel limits, active vs. required ports, and chain balance.',
    readOnly: true,
  },
  {
    id: 'audit_documents_readiness',
    label: 'Audit Document Pack Readiness',
    description: 'Checks Title Block company branding, Job No, Client, and active CAD sheets before export.',
    readOnly: true,
  },
  {
    id: 'normalize_screen_labels',
    label: 'Normalize Screen Labels',
    description: 'Trims and standardizes primary screen naming via a reviewable diff before applying.',
    readOnly: false,
  },
  {
    id: 'balance_processor_chains',
    label: 'Balance Chains Within Port Limit',
    description: 'Computes max panels per port for active Hz/bit depth and proposes balanced PixelMap chain sizing.',
    readOnly: false,
  },
]

export type McpDiscoveryResult = {
  ok: boolean
  message: string
  sessionId?: string
  serverName?: string
  tools: StoredMcpTool[]
}

export type McpToolRunResult = {
  toolId: string
  label: string
  readOnly: boolean
  isError?: boolean
  summary: string
  details: string[]
  proposal?: AiProposal
}

export function getAvailableMcpTools(config: StoredMcpConfig): StoredMcpTool[] {
  if (config.mode === 'local-tools') return [...STUDIO_MCP_TOOLS]
  if (config.mode === 'http') return [...config.discoveredTools]
  return []
}

export function getEnabledMcpTools(config: StoredMcpConfig): StoredMcpTool[] {
  if (!config.enabled || config.mode === 'off') return []
  return getAvailableMcpTools(config)
}

function validateHttpUrl(rawUrl: string): URL | undefined {
  try {
    const parsed = new URL(rawUrl.trim())
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed
    return undefined
  } catch {
    return undefined
  }
}

type JsonRpcEnvelope = {
  jsonrpc?: string
  id?: number | string | null
  result?: unknown
  error?: { code?: number; message?: string }
}

function parseSseEnvelopes(text: string): JsonRpcEnvelope[] {
  const envelopes: JsonRpcEnvelope[] = []
  let dataLines: string[] = []
  const flush = () => {
    if (dataLines.length === 0) return
    const payload = dataLines.join('\n').trim()
    dataLines = []
    if (!payload || payload === '[DONE]') return
    try {
      envelopes.push(JSON.parse(payload) as JsonRpcEnvelope)
    } catch {
      // Skip non-JSON SSE heartbeats
    }
  }
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trim())
    } else if (line === '') {
      flush()
    }
  }
  flush()
  return envelopes
}

async function parseJsonRpcBody(res: Response, requestId: number): Promise<JsonRpcEnvelope> {
  const text = await res.text()
  if (!text.trim()) return {}

  const contentType = res.headers.get('content-type') ?? ''
  if (contentType.includes('text/event-stream') || text.includes('\ndata:') || text.startsWith('data:')) {
    const envelopes = parseSseEnvelopes(text)
    return (
      envelopes.find((item) => item.id === requestId) ??
      envelopes[envelopes.length - 1] ??
      {}
    )
  }

  return JSON.parse(text) as JsonRpcEnvelope
}

const MCP_REQUEST_TIMEOUT_MS = 15_000

function createRequestSignal(): AbortSignal | undefined {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(MCP_REQUEST_TIMEOUT_MS)
  }
  return undefined
}

async function mcpRpcRequest(
  endpointUrl: string,
  authToken: string,
  sessionId: string | undefined,
  method: string,
  params: Record<string, unknown>,
  requestId: number,
): Promise<{ result: unknown; sessionId?: string }> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
  }
  if (authToken.trim()) headers.authorization = `Bearer ${authToken.trim()}`
  if (sessionId?.trim()) headers['mcp-session-id'] = sessionId.trim()

  const res = await fetch(endpointUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: requestId,
      method,
      params,
    }),
    signal: createRequestSignal(),
  })

  const nextSessionId = res.headers.get('mcp-session-id') ?? res.headers.get('Mcp-Session-Id') ?? sessionId
  if (!res.ok) {
    throw new Error(`MCP server responded HTTP ${res.status} on ${method}.`)
  }
  if (res.status === 202 || res.status === 204) {
    return { result: undefined, sessionId: nextSessionId }
  }

  const envelope = await parseJsonRpcBody(res, requestId)
  if (envelope.error) {
    throw new Error(envelope.error.message || `MCP error (${envelope.error.code ?? -32000}).`)
  }
  return { result: envelope.result, sessionId: nextSessionId }
}

async function sendInitializedNotification(
  endpointUrl: string,
  authToken: string,
  sessionId: string | undefined,
): Promise<void> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
  }
  if (authToken.trim()) headers.authorization = `Bearer ${authToken.trim()}`
  if (sessionId?.trim()) headers['mcp-session-id'] = sessionId.trim()

  try {
    await fetch(endpointUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        jsonrpc: '2.0',
        method: 'notifications/initialized',
      }),
      signal: createRequestSignal(),
    })
  } catch {
    // Best-effort notification per MCP Streamable HTTP lifecycle
  }
}

export async function discoverHttpMcpTools(config: StoredMcpConfig): Promise<McpDiscoveryResult> {
  const parsedUrl = validateHttpUrl(config.endpointUrl)
  if (!parsedUrl) {
    return {
      ok: false,
      message: 'Enter a valid http:// or https:// MCP endpoint URL.',
      tools: [],
    }
  }

  const endpointUrl = parsedUrl.toString()
  try {
    const init = await mcpRpcRequest(
      endpointUrl,
      config.authToken,
      undefined,
      'initialize',
      {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'pixelmap-studio', version: '0.1.0' },
      },
      1,
    )

    const initResult = (init.result ?? {}) as {
      serverInfo?: { name?: string; title?: string }
    }
    await sendInitializedNotification(endpointUrl, config.authToken, init.sessionId)

    const listRes = await mcpRpcRequest(
      endpointUrl,
      config.authToken,
      init.sessionId,
      'tools/list',
      {},
      2,
    )
    const listResult = (listRes.result ?? {}) as {
      tools?: Array<{
        name?: string
        title?: string
        description?: string
        inputSchema?: Record<string, unknown>
        annotations?: { readOnlyHint?: boolean }
      }>
    }

    const tools: StoredMcpTool[] = (listResult.tools ?? [])
      .filter((t): t is NonNullable<typeof t> & { name: string } => typeof t.name === 'string' && t.name.length > 0)
      .map((t) => ({
        id: t.name,
        label: t.title?.trim() || t.name,
        description: t.description?.trim() || 'External MCP server tool',
        readOnly: Boolean(t.annotations?.readOnlyHint),
        inputSchema: t.inputSchema,
      }))

    return {
      ok: true,
      sessionId: listRes.sessionId ?? init.sessionId,
      serverName: initResult.serverInfo?.title || initResult.serverInfo?.name,
      tools,
      message: `Connected (${tools.length} tool${tools.length === 1 ? '' : 's'} discovered).`,
    }
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Unable to reach MCP endpoint.',
      tools: [],
    }
  }
}

function runLocalStudioTool(project: ProjectDocument, tool: StoredMcpTool): McpToolRunResult {
  const screen = project.screens[0]
  const snapshot = buildWiringEngineeringSnapshotFromProject(project)

  if (tool.id === 'inspect_led_system') {
    if (project.screens.length === 0) {
      return {
        toolId: tool.id,
        label: tool.label,
        readOnly: true,
        summary: 'Project currently has 0 defined LED screens.',
        details: ['Create or add an LED wall in PixelMap before exporting wiring or CAD packs.'],
      }
    }
    const wallSummaries = project.screens.map(
      (s, i) => `Screen ${i + 1}: ${s.name} — ${s.widthM}m × ${s.heightM}m (${s.cabinetColumns}×${s.cabinetRows} cabinets @ P${s.pitchMm})`,
    )
    return {
      toolId: tool.id,
      label: tool.label,
      readOnly: true,
      summary:
        project.screens.length === 1
          ? `${screen.name}: ${screen.widthM}m × ${screen.heightM}m (${screen.cabinetColumns}×${screen.cabinetRows} cabinets @ P${screen.pitchMm})`
          : `${project.screens.length} LED screens defined in "${project.metadata.name}".`,
      details: [
        ...(project.screens.length > 1 ? wallSummaries : []),
        `Total pixel load: ${formatCompactNumber(snapshot.pixelLoad)} px (${snapshot.utilizationPct}% of ${snapshot.processorModel})`,
        `Power status: ${snapshot.powerStatus} (${snapshot.powerBasisLabel}, max ${snapshot.powerMaxW} W)`,
        `Rigging status: ${snapshot.supportStatus}`,
      ],
    }
  }

  if (tool.id === 'check_processor_ports') {
    const details = [
      `Processor: ${snapshot.processorModel} @ ${snapshot.refreshRateHz} Hz / ${snapshot.bitDepth}-bit`,
      `Per-port budget: ${formatCompactNumber(snapshot.effectivePixelsPerPort)} px/port`,
      `Ports required / active: ${snapshot.portsRequired} / ${snapshot.activePorts} (chains: ${snapshot.requiredChains})`,
      ...snapshot.processorWarnings,
      ...snapshot.portPlanWarnings,
    ]
    return {
      toolId: tool.id,
      label: tool.label,
      readOnly: true,
      isError: snapshot.portPlanStatus === 'blocked',
      summary:
        snapshot.portPlanStatus === 'blocked'
          ? `Port allocation warning: ${snapshot.requiredChains} chains exceed ${snapshot.availableActivePorts} active ports.`
          : `Port check OK: ${snapshot.portsRequired} ports needed within ${snapshot.activePorts} active ports.`,
      details,
    }
  }

  if (tool.id === 'audit_documents_readiness') {
    const pack = project.documents?.pack
    if (!pack) {
      return {
        toolId: tool.id,
        label: tool.label,
        readOnly: true,
        summary: 'No Document Session pack saved yet — open Documents to generate sheets.',
        details: ['Company Title Block fields remain blank until filled in Account or Title Block.'],
      }
    }
    const missing: string[] = []
    if (!pack.titleBlock.companyName.trim()) missing.push('Company Name')
    if (!pack.titleBlock.jobNo.trim()) missing.push('Job No')
    if (!pack.titleBlock.client.trim()) missing.push('Client')
    if (!pack.titleBlock.venue.trim()) missing.push('Venue')
    const activePages = pack.pages.filter((p) => p.enabled).length
    return {
      toolId: tool.id,
      label: tool.label,
      readOnly: true,
      summary:
        missing.length === 0
          ? `Document pack ready (${activePages} enabled sheet${activePages === 1 ? '' : 's'}).`
          : `Document pack has ${activePages} active sheet(s); unfilled metadata: ${missing.join(', ')}.`,
      details: [
        `Export filename: ${pack.titleBlock.fileName || '(unset)'}.pdf`,
        `Page size: ${pack.pageSize}`,
      ],
    }
  }

  if (tool.id === 'normalize_screen_labels') {
    if (project.screens.length === 0) {
      return {
        toolId: tool.id,
        label: tool.label,
        readOnly: false,
        summary: 'No screens defined to rename.',
        details: [],
      }
    }
    const updates = project.screens
      .map((s, index) => {
        const collapsed = s.name.trim().replace(/\s+/g, ' ')
        const normalized = collapsed ? collapsed.toUpperCase() : `LED SCREEN ${index + 1}`
        return { index, before: s.name, after: normalized }
      })
      .filter((item) => item.before !== item.after)

    if (updates.length === 0) {
      return {
        toolId: tool.id,
        label: tool.label,
        readOnly: false,
        summary: `All ${project.screens.length} screen label(s) are already normalized.`,
        details: ['No project edits proposed.'],
      }
    }
    const changes = updates.map((u) => ({
      path: `screens[${u.index}].name`,
      before: u.before,
      after: u.after,
    }))
    return {
      toolId: tool.id,
      label: tool.label,
      readOnly: false,
      summary:
        updates.length === 1
          ? `Proposed clean screen label "${updates[0].after}" for review.`
          : `Proposed clean labels for ${updates.length} screens for review.`,
      details: changes.map((c) => `${c.path}: "${c.before}" -> "${c.after}"`),
      proposal: {
        id: 'mcp-normalize-screen-' + Date.now(),
        title: updates.length === 1 ? 'Standardize primary screen label' : 'Standardize screen labels',
        explanation: 'Trims extra whitespace and standardizes casing for CAD title block consistency.',
        changes,
        apply(source) {
          const next = structuredClone(source)
          for (const u of updates) {
            if (next.screens[u.index]) {
              next.screens[u.index] = { ...next.screens[u.index], name: u.after }
            }
          }
          next.revision += 1
          next.metadata.updatedAt = new Date().toISOString()
          return next
        },
      },
    }
  }

  // balance_processor_chains
  if (!screen) {
    return {
      toolId: tool.id,
      label: tool.label,
      readOnly: false,
      summary: 'No primary screen found to balance processor chains.',
      details: [],
    }
  }
  const settings = project.pixelMaps[screen.id]
  if (!settings) {
    return {
      toolId: tool.id,
      label: tool.label,
      readOnly: false,
      summary: 'Primary screen has no PixelMap configuration yet.',
      details: [],
    }
  }
  const cabPxW = Math.max(1, screen.cabinetPixelWidth ?? settings.cabinetPixelWidth ?? 128)
  const cabPxH = Math.max(1, screen.cabinetPixelHeight ?? settings.cabinetPixelHeight ?? 128)
  const maxPanelsPerPort = Math.max(1, Math.floor(snapshot.effectivePixelsPerPort / (cabPxW * cabPxH)))
  const targetDataPorts = snapshot.activePorts
  const nextPanelsPerChain = Math.min(Math.max(1, settings.panelsPerChain), maxPanelsPerPort)

  const changes: Array<{ path: string; before: string; after: string }> = []
  if (nextPanelsPerChain !== settings.panelsPerChain) {
    changes.push({
      path: `pixelMaps.${screen.id}.panelsPerChain`,
      before: String(settings.panelsPerChain),
      after: String(nextPanelsPerChain),
    })
  }
  if (targetDataPorts !== settings.dataPorts) {
    changes.push({
      path: `pixelMaps.${screen.id}.dataPorts`,
      before: String(settings.dataPorts),
      after: String(targetDataPorts),
    })
  }

  if (changes.length === 0) {
    return {
      toolId: tool.id,
      label: tool.label,
      readOnly: false,
      summary: `Chains (${settings.panelsPerChain}/chain) and active ports (${settings.dataPorts}) are already balanced for ${snapshot.processorModel} @ ${snapshot.refreshRateHz} Hz / ${snapshot.bitDepth}-bit.`,
      details: [`Port ceiling: ${maxPanelsPerPort} panels/port (${formatCompactNumber(snapshot.effectivePixelsPerPort)} px/port)`],
    }
  }

  return {
    toolId: tool.id,
    label: tool.label,
    readOnly: false,
    summary: `Proposed chain & active-port update to fit ${snapshot.processorModel} @ ${snapshot.refreshRateHz} Hz / ${snapshot.bitDepth}-bit.`,
    details: changes.map((c) => `${c.path}: ${c.before} -> ${c.after}`),
    proposal: {
      id: 'mcp-balance-ports-' + Date.now(),
      title: 'Align PixelMap chains & active processor ports',
      explanation: `Caps panels per chain at ${maxPanelsPerPort} (${formatCompactNumber(snapshot.effectivePixelsPerPort)} px/port limit) and syncs active ports to ${targetDataPorts}.`,
      changes,
      apply(source) {
        const next = structuredClone(source)
        const current = next.pixelMaps[screen.id]
        if (current) {
          const updated: PixelMapSettings = {
            ...current,
            panelsPerChain: nextPanelsPerChain,
            dataPorts: targetDataPorts,
          }
          next.pixelMaps[screen.id] = updated
        }
        next.revision += 1
        next.metadata.updatedAt = new Date().toISOString()
        return next
      },
    },
  }
}

export async function executeMcpTool(
  config: StoredMcpConfig,
  project: ProjectDocument,
  toolId: string,
  argsJson?: string,
): Promise<McpToolRunResult> {
  if (!config.enabled || config.mode === 'off') {
    throw new Error('MCP Tools are not enabled. Configure and enable them in Account -> AI Provider.')
  }
  const availableTools = getEnabledMcpTools(config)

  if (config.mode === 'local-tools') {
    const tool = availableTools.find((item) => item.id === toolId)
    if (!tool) {
      throw new Error(`Unknown Studio MCP tool "${toolId}".`)
    }
    return runLocalStudioTool(project, tool)
  }

  const tool = availableTools.find((item) => item.id === toolId)
  if (!tool) {
    throw new Error(
      `Tool "${toolId}" is not in the discovered tool list. Run Test & Discover Tools in Account -> AI Provider first.`,
    )
  }

  const parsedUrl = validateHttpUrl(config.endpointUrl)
  if (!parsedUrl) {
    throw new Error('Invalid MCP endpoint URL. Check Account -> AI Provider settings.')
  }

  let parsedArgs: Record<string, unknown> = {}
  const trimmedArgs = argsJson?.trim()
  if (trimmedArgs && trimmedArgs !== '{}') {
    try {
      const candidate = JSON.parse(trimmedArgs) as unknown
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
        throw new Error('Arguments must be a JSON object.')
      }
      parsedArgs = candidate as Record<string, unknown>
    } catch (err) {
      throw new Error(
        err instanceof Error ? `Invalid tool JSON arguments: ${err.message}` : 'Invalid tool JSON arguments.',
        { cause: err },
      )
    }
  }

  const callRes = await mcpRpcRequest(
    parsedUrl.toString(),
    config.authToken,
    config.sessionId,
    'tools/call',
    { name: tool.id, arguments: parsedArgs },
    Date.now(),
  )

  const payload = (callRes.result ?? {}) as {
    isError?: boolean
    content?: Array<{ type?: string; text?: string }>
  }
  const rawText = (payload.content ?? [])
    .filter((block) => typeof block.text === 'string' && block.text.trim())
    .map((block) => block.text!.trim())
    .join('\n')

  const parsedReply = rawText ? parseAiJsonReply(rawText, project) : { summary: 'Tool completed with no text output.' }
  return {
    toolId: tool.id,
    label: tool.label,
    readOnly: tool.readOnly,
    isError: Boolean(payload.isError),
    summary: parsedReply.summary,
    details: rawText && rawText !== parsedReply.summary ? rawText.split('\n') : [],
    proposal: parsedReply.proposal,
  }
}

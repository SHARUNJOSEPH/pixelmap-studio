import type { StoredMcpTool } from '../../features/account/account-store'

export type LocalTargetId = 'ollama' | 'lm-studio' | 'local-mcp'

export type LocalProbeResult = {
  id: LocalTargetId
  label: string
  status: 'found' | 'unavailable'
  endpointUrl: string
  models?: string[]
  recommendedModel?: string
  serverName?: string
  sessionId?: string
  tools?: StoredMcpTool[]
  detail: string
  error?: string
}

export type LocalScanSummary = {
  scannedAt: string
  ollama: LocalProbeResult
  lmStudio: LocalProbeResult
  localMcp: LocalProbeResult
}

export type LocalScanOptions = {
  timeoutMs?: number
  fetchImpl?: typeof fetch
}

type JsonRpcEnvelope = {
  jsonrpc?: string
  id?: number | string | null
  result?: unknown
  error?: { code?: number; message?: string }
}

const DEFAULT_TIMEOUT_MS = 1800

async function fetchWithSignal(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  signal: AbortSignal,
): Promise<Response> {
  if (signal.aborted) {
    throw signal.reason instanceof Error ? signal.reason : new Error('Aborted')
  }
  return await new Promise<Response>((resolve, reject) => {
    const onAbort = () => {
      reject(signal.reason instanceof Error ? signal.reason : new Error('Aborted'))
    }
    signal.addEventListener('abort', onAbort, { once: true })
    let pending: Promise<Response>
    try {
      pending = Promise.resolve(fetchImpl(url, { ...init, signal }))
    } catch (err) {
      signal.removeEventListener('abort', onAbort)
      reject(err)
      return
    }
    pending
      .then(resolve, reject)
      .finally(() => {
        signal.removeEventListener('abort', onAbort)
      })
  })
}

async function probeLoopbackOrigins<T>(
  port: number,
  timeoutMs: number,
  attemptOrigin: (origin: string, signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const origins = [`http://127.0.0.1:${port}`, `http://localhost:${port}`]
  const controllers = origins.map(() => new AbortController())
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    for (const ctrl of controllers) {
      ctrl.abort(new Error(`Timed out after ${timeoutMs} ms`))
    }
  }, timeoutMs)

  try {
    return await Promise.any(
      origins.map((origin, index) =>
        attemptOrigin(origin, controllers[index].signal).then((value) => {
          controllers.forEach((ctrl, siblingIndex) => {
            if (siblingIndex !== index) {
              ctrl.abort()
            }
          })
          return value
        }),
      ),
    )
  } catch (error) {
    if (timedOut) {
      throw new Error(`Timed out after ${timeoutMs} ms`, { cause: error })
    }
    if (typeof AggregateError !== 'undefined' && error instanceof AggregateError && error.errors.length > 0) {
      const firstErr = error.errors[0]
      throw firstErr instanceof Error ? firstErr : new Error(String(firstErr), { cause: error })
    }
    throw error instanceof Error ? error : new Error('Local endpoint unavailable', { cause: error })
  } finally {
    clearTimeout(timer)
  }
}

function uniqueStrings(values: Array<string | undefined>): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const val of values) {
    const trimmed = val?.trim()
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed)
      out.push(trimmed)
    }
  }
  return out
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
      // Ignore non-JSON SSE heartbeats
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
    return envelopes.find((item) => item.id === requestId) ?? envelopes[envelopes.length - 1] ?? {}
  }

  return JSON.parse(text) as JsonRpcEnvelope
}

async function probeOllama(fetchImpl: typeof fetch, timeoutMs: number): Promise<LocalProbeResult> {
  const label = 'Ollama (:11434)'
  const fallbackEndpoint = 'http://localhost:11434/v1'
  try {
    return await probeLoopbackOrigins<LocalProbeResult>(11434, timeoutMs, async (origin, signal) => {
      const tagsRes = await fetchWithSignal(fetchImpl, `${origin}/api/tags`, { method: 'GET' }, signal)
      let models: string[]
      if (tagsRes.ok) {
        const data = (await tagsRes.json()) as {
          models?: Array<{ name?: string; model?: string }>
        }
        models = uniqueStrings((data.models ?? []).map((entry) => entry.name ?? entry.model))
      } else {
        const modelsRes = await fetchWithSignal(fetchImpl, `${origin}/v1/models`, { method: 'GET' }, signal)
        if (!modelsRes.ok) {
          throw new Error(`HTTP ${modelsRes.status}`)
        }
        const data = (await modelsRes.json()) as {
          data?: Array<{ id?: string }>
        }
        models = uniqueStrings((data.data ?? []).map((entry) => entry.id))
      }

      const recommendedModel = models[0] ?? 'llama3.1'
      return {
        id: 'ollama',
        label,
        status: 'found',
        endpointUrl: `${origin}/v1`,
        models,
        recommendedModel,
        detail:
          models.length > 0
            ? `Detected on ${origin} (${models.length} model${models.length === 1 ? '' : 's'})`
            : `Detected on ${origin}`,
      }
    })
  } catch (error) {
    return {
      id: 'ollama',
      label,
      status: 'unavailable',
      endpointUrl: fallbackEndpoint,
      detail: 'Not detected on :11434',
      error: error instanceof Error ? error.message : 'Unable to reach Ollama on :11434',
    }
  }
}

async function probeLmStudio(fetchImpl: typeof fetch, timeoutMs: number): Promise<LocalProbeResult> {
  const label = 'LM Studio (:1234)'
  const fallbackEndpoint = 'http://localhost:1234/v1'
  try {
    return await probeLoopbackOrigins<LocalProbeResult>(1234, timeoutMs, async (origin, signal) => {
      const res = await fetchWithSignal(fetchImpl, `${origin}/v1/models`, { method: 'GET' }, signal)
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`)
      }
      const data = (await res.json()) as {
        data?: Array<{ id?: string }>
      }
      const models = uniqueStrings((data.data ?? []).map((entry) => entry.id))
      const recommendedModel = models[0] ?? 'local-model'
      return {
        id: 'lm-studio',
        label,
        status: 'found',
        endpointUrl: `${origin}/v1`,
        models,
        recommendedModel,
        detail:
          models.length > 0
            ? `Detected on ${origin} (${models.length} model${models.length === 1 ? '' : 's'})`
            : `Detected on ${origin}`,
      }
    })
  } catch (error) {
    return {
      id: 'lm-studio',
      label,
      status: 'unavailable',
      endpointUrl: fallbackEndpoint,
      detail: 'Not detected on :1234',
      error: error instanceof Error ? error.message : 'Unable to reach LM Studio on :1234',
    }
  }
}

async function mcpPost(
  fetchImpl: typeof fetch,
  endpointUrl: string,
  sessionId: string | undefined,
  body: Record<string, unknown>,
  signal: AbortSignal,
): Promise<Response> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
  }
  if (sessionId?.trim()) {
    headers['mcp-session-id'] = sessionId.trim()
  }
  return fetchWithSignal(
    fetchImpl,
    endpointUrl,
    {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    },
    signal,
  )
}

async function probeLocalMcp(fetchImpl: typeof fetch, timeoutMs: number): Promise<LocalProbeResult> {
  const label = 'Local MCP HTTP (:3001)'
  const fallbackEndpoint = 'http://localhost:3001/mcp'
  try {
    return await probeLoopbackOrigins<LocalProbeResult>(3001, timeoutMs, async (origin, signal) => {
      const endpointUrl = `${origin}/mcp`
      const initRes = await mcpPost(
        fetchImpl,
        endpointUrl,
        undefined,
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2025-03-26',
            capabilities: {},
            clientInfo: { name: 'pixelmap-studio', version: '0.1.0' },
          },
        },
        signal,
      )
      if (!initRes.ok) {
        throw new Error(`HTTP ${initRes.status} on initialize`)
      }
      const initSessionId =
        initRes.headers.get('mcp-session-id') ?? initRes.headers.get('Mcp-Session-Id') ?? undefined
      const initEnvelope = await parseJsonRpcBody(initRes, 1)
      if (initEnvelope.error) {
        throw new Error(initEnvelope.error.message || 'MCP initialize failed')
      }
      if (!initEnvelope.result || typeof initEnvelope.result !== 'object' || Array.isArray(initEnvelope.result)) {
        throw new Error('Invalid MCP initialize response')
      }
      const initResult = initEnvelope.result as {
        serverInfo?: { name?: string; title?: string }
      }
      const serverName =
        initResult.serverInfo?.title?.trim() || initResult.serverInfo?.name?.trim() || 'PixelMap Studio MCP'

      try {
        await mcpPost(
          fetchImpl,
          endpointUrl,
          initSessionId,
          {
            jsonrpc: '2.0',
            method: 'notifications/initialized',
          },
          signal,
        )
      } catch {
        // Best-effort notification per MCP Streamable HTTP spec
      }

      const listRes = await mcpPost(
        fetchImpl,
        endpointUrl,
        initSessionId,
        {
          jsonrpc: '2.0',
          id: 2,
          method: 'tools/list',
          params: {},
        },
        signal,
      )
      if (!listRes.ok) {
        throw new Error(`HTTP ${listRes.status} on tools/list`)
      }
      const listSessionId =
        listRes.headers.get('mcp-session-id') ?? listRes.headers.get('Mcp-Session-Id') ?? initSessionId
      const listEnvelope = await parseJsonRpcBody(listRes, 2)
      if (listEnvelope.error) {
        throw new Error(listEnvelope.error.message || 'MCP tools/list failed')
      }
      if (!listEnvelope.result || typeof listEnvelope.result !== 'object' || Array.isArray(listEnvelope.result)) {
        throw new Error('Invalid MCP tools/list response')
      }

      const listResult = listEnvelope.result as {
        tools?: Array<{
          name?: string
          title?: string
          description?: string
          inputSchema?: Record<string, unknown>
          annotations?: { readOnlyHint?: boolean }
        }>
      }
      if (!Array.isArray(listResult.tools)) {
        throw new Error('Invalid MCP tools/list response: missing tools array')
      }

      const tools: StoredMcpTool[] = listResult.tools
        .filter((t): t is NonNullable<typeof t> & { name: string } => typeof t.name === 'string' && t.name.length > 0)
        .map((t) => ({
          id: t.name,
          label: t.title?.trim() || t.name,
          description: t.description?.trim() || 'External MCP server tool',
          readOnly: Boolean(t.annotations?.readOnlyHint),
          inputSchema: t.inputSchema,
        }))

      return {
        id: 'local-mcp',
        label,
        status: 'found',
        endpointUrl,
        serverName,
        sessionId: listSessionId,
        tools,
        detail: `Detected on ${origin} (${tools.length} tool${tools.length === 1 ? '' : 's'})`,
      }
    })
  } catch (error) {
    return {
      id: 'local-mcp',
      label,
      status: 'unavailable',
      endpointUrl: fallbackEndpoint,
      detail: 'Not detected on :3001',
      error: error instanceof Error ? error.message : 'Unable to reach local MCP on :3001',
    }
  }
}

export async function scanLocalAiAndMcp(options: LocalScanOptions = {}): Promise<LocalScanSummary> {
  const timeoutMs = typeof options.timeoutMs === 'number' && options.timeoutMs > 0 ? options.timeoutMs : DEFAULT_TIMEOUT_MS
  const fetchImpl = options.fetchImpl ?? globalThis.fetch

  if (typeof fetchImpl !== 'function') {
    const scannedAt = new Date().toISOString()
    return {
      scannedAt,
      ollama: {
        id: 'ollama',
        label: 'Ollama (:11434)',
        status: 'unavailable',
        endpointUrl: 'http://localhost:11434/v1',
        detail: 'Not detected on :11434',
        error: 'Fetch API unavailable',
      },
      lmStudio: {
        id: 'lm-studio',
        label: 'LM Studio (:1234)',
        status: 'unavailable',
        endpointUrl: 'http://localhost:1234/v1',
        detail: 'Not detected on :1234',
        error: 'Fetch API unavailable',
      },
      localMcp: {
        id: 'local-mcp',
        label: 'Local MCP HTTP (:3001)',
        status: 'unavailable',
        endpointUrl: 'http://localhost:3001/mcp',
        detail: 'Not detected on :3001',
        error: 'Fetch API unavailable',
      },
    }
  }

  const [ollama, lmStudio, localMcp] = await Promise.all([
    probeOllama(fetchImpl, timeoutMs),
    probeLmStudio(fetchImpl, timeoutMs),
    probeLocalMcp(fetchImpl, timeoutMs),
  ])

  return {
    scannedAt: new Date().toISOString(),
    ollama,
    lmStudio,
    localMcp,
  }
}

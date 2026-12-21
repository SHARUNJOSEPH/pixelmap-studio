import { afterEach, describe, expect, it, vi } from 'vitest'
import { scanLocalAiAndMcp } from '../../src/domain/ai/local-discovery'

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
      ...headers,
    },
  })
}

describe('local AI & MCP discovery (scanLocalAiAndMcp)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('discovers Ollama (:11434/api/tags), LM Studio (:1234/v1/models), and Local MCP (:3001/mcp)', async () => {
    const mcpMethods: string[] = []
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url === 'http://127.0.0.1:11434/api/tags') {
        return jsonResponse({
          models: [{ name: 'qwen2.5-coder:7b' }, { model: 'llama3.1:8b' }, { name: 'qwen2.5-coder:7b' }],
        })
      }
      if (url === 'http://127.0.0.1:1234/v1/models') {
        return jsonResponse({
          data: [{ id: 'lmstudio-community/Meta-Llama-3.1-8B-Instruct-GGUF' }],
        })
      }
      if (url === 'http://127.0.0.1:3001/mcp') {
        const body = JSON.parse(String(init?.body ?? '{}')) as { id?: number; method: string }
        mcpMethods.push(body.method)
        if (body.method === 'initialize') {
          return jsonResponse(
            {
              jsonrpc: '2.0',
              id: body.id,
              result: { serverInfo: { name: 'pixelmap-studio-mcp', title: 'PixelMap Studio MCP' } },
            },
            200,
            { 'mcp-session-id': 'sess-local-1' },
          )
        }
        if (body.method === 'notifications/initialized') {
          const headers = (init?.headers ?? {}) as Record<string, string>
          expect(headers['mcp-session-id']).toBe('sess-local-1')
          return new Response(null, { status: 202 })
        }
        if (body.method === 'tools/list') {
          const headers = (init?.headers ?? {}) as Record<string, string>
          expect(headers['mcp-session-id']).toBe('sess-local-1')
          return jsonResponse(
            {
              jsonrpc: '2.0',
              id: body.id,
              result: {
                tools: [
                  {
                    name: 'inspect_project',
                    title: 'Inspect Project',
                    description: 'Inspects exported .pixl.json project',
                    annotations: { readOnlyHint: true },
                    inputSchema: { type: 'object' },
                  },
                  {
                    name: 'diff_led_walls',
                    description: 'Compares two LED walls',
                  },
                ],
              },
            },
            200,
            { 'mcp-session-id': 'sess-local-1' },
          )
        }
      }
      throw new TypeError(`Connection refused for ${url}`)
    }) as unknown as typeof fetch

    const summary = await scanLocalAiAndMcp({ fetchImpl: fetchMock, timeoutMs: 500 })

    expect(Date.parse(summary.scannedAt)).not.toBeNaN()

    expect(summary.ollama).toMatchObject({
      id: 'ollama',
      status: 'found',
      endpointUrl: 'http://127.0.0.1:11434/v1',
      models: ['qwen2.5-coder:7b', 'llama3.1:8b'],
      recommendedModel: 'qwen2.5-coder:7b',
    })
    expect(summary.ollama.detail).toContain('2 models')

    expect(summary.lmStudio).toMatchObject({
      id: 'lm-studio',
      status: 'found',
      endpointUrl: 'http://127.0.0.1:1234/v1',
      models: ['lmstudio-community/Meta-Llama-3.1-8B-Instruct-GGUF'],
      recommendedModel: 'lmstudio-community/Meta-Llama-3.1-8B-Instruct-GGUF',
    })

    expect(summary.localMcp).toMatchObject({
      id: 'local-mcp',
      status: 'found',
      endpointUrl: 'http://127.0.0.1:3001/mcp',
      serverName: 'PixelMap Studio MCP',
      sessionId: 'sess-local-1',
    })
    expect(summary.localMcp.tools).toEqual([
      {
        id: 'inspect_project',
        label: 'Inspect Project',
        description: 'Inspects exported .pixl.json project',
        readOnly: true,
        inputSchema: { type: 'object' },
      },
      {
        id: 'diff_led_walls',
        label: 'diff_led_walls',
        description: 'Compares two LED walls',
        readOnly: false,
        inputSchema: undefined,
      },
    ])
    expect(mcpMethods).toEqual(['initialize', 'notifications/initialized', 'tools/list'])
  })

  it('falls back to /v1/models for Ollama when /api/tags returns non-2xx and supports SSE MCP tools/list', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url === 'http://localhost:11434/api/tags') {
        return new Response('Not Found', { status: 404 })
      }
      if (url === 'http://localhost:11434/v1/models') {
        return jsonResponse({ data: [{ id: 'gemma3:12b' }] })
      }
      if (url === 'http://localhost:3001/mcp') {
        const body = JSON.parse(String(init?.body ?? '{}')) as { id?: number; method: string }
        if (body.method === 'initialize') {
          return jsonResponse({ jsonrpc: '2.0', id: body.id, result: { serverInfo: { name: 'sse-mcp' } } })
        }
        if (body.method === 'notifications/initialized') {
          return new Response(null, { status: 202 })
        }
        if (body.method === 'tools/list') {
          const sse = [
            'event: message',
            `data: ${JSON.stringify({
              jsonrpc: '2.0',
              id: body.id,
              result: { tools: [{ name: 'list_workspace_projects', annotations: { readOnlyHint: true } }] },
            })}`,
          ].join('\n')
          return new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream' } })
        }
      }
      throw new TypeError('Connection refused')
    }) as unknown as typeof fetch

    const summary = await scanLocalAiAndMcp({ fetchImpl: fetchMock, timeoutMs: 500 })

    expect(summary.ollama).toMatchObject({
      status: 'found',
      endpointUrl: 'http://localhost:11434/v1',
      models: ['gemma3:12b'],
      recommendedModel: 'gemma3:12b',
    })
    expect(summary.lmStudio.status).toBe('unavailable')
    expect(summary.localMcp).toMatchObject({
      status: 'found',
      endpointUrl: 'http://localhost:3001/mcp',
      serverName: 'sse-mcp',
    })
    expect(summary.localMcp.tools?.map((t) => t.id)).toEqual(['list_workspace_projects'])
  })

  it('resolves immediately when 127.0.0.1 succeeds while localhost stalls and aborts the stalled sibling probe', async () => {
    let localhostSignal: AbortSignal | undefined
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.startsWith('http://127.0.0.1:11434/api/tags')) {
        return Promise.resolve(jsonResponse({ models: [{ name: 'llama3.1' }] }))
      }
      if (url.startsWith('http://localhost:11434/api/tags')) {
        localhostSignal = init?.signal
        return new Promise<Response>(() => {
          // Simulates Windows IPv6 ::1 stall that never resolves on its own
        })
      }
      return Promise.reject(new TypeError('ECONNREFUSED'))
    }) as unknown as typeof fetch

    const summary = await scanLocalAiAndMcp({ fetchImpl: fetchMock, timeoutMs: 300 })

    expect(summary.ollama.status).toBe('found')
    expect(summary.ollama.endpointUrl).toBe('http://127.0.0.1:11434/v1')
    expect(localhostSignal?.aborted).toBe(true)
    expect(summary.lmStudio.status).toBe('unavailable')
    expect(summary.localMcp.status).toBe('unavailable')
  })

  it('resolves via localhost when 127.0.0.1 rejects and aborts sibling when timeout triggers', async () => {
    let stalledSignal: AbortSignal | undefined
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url === 'http://127.0.0.1:1234/v1/models') {
        return Promise.reject(new TypeError('ECONNREFUSED'))
      }
      if (url === 'http://localhost:1234/v1/models') {
        return Promise.resolve(jsonResponse({ data: [] }))
      }
      if (url === 'http://127.0.0.1:3001/mcp' || url === 'http://localhost:3001/mcp') {
        stalledSignal = init?.signal
        return new Promise<Response>(() => {
          // Never resolves -> hits bounded timeoutMs
        })
      }
      return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'))
    }) as unknown as typeof fetch

    const summary = await scanLocalAiAndMcp({ fetchImpl: fetchMock, timeoutMs: 40 })

    expect(summary.lmStudio).toMatchObject({
      status: 'found',
      endpointUrl: 'http://localhost:1234/v1',
      models: [],
      recommendedModel: 'local-model',
    })
    expect(summary.ollama).toMatchObject({
      status: 'unavailable',
      endpointUrl: 'http://localhost:11434/v1',
      detail: 'Not detected on :11434',
    })
    expect(summary.localMcp).toMatchObject({
      status: 'unavailable',
      endpointUrl: 'http://localhost:3001/mcp',
      detail: 'Not detected on :3001',
    })
    expect(summary.localMcp.error).toContain('Timed out after 40 ms')
    expect(stalledSignal?.aborted).toBe(true)
  })

  it('never throws when fetch is missing or all targets return HTTP/JSON-RPC errors', async () => {
    vi.stubGlobal('fetch', undefined)
    const missingFetchSummary = await scanLocalAiAndMcp()
    expect(missingFetchSummary.ollama.status).toBe('unavailable')
    expect(missingFetchSummary.ollama.error).toBe('Fetch API unavailable')
    expect(missingFetchSummary.lmStudio.status).toBe('unavailable')
    expect(missingFetchSummary.localMcp.status).toBe('unavailable')

    const failingFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/mcp')) {
        return jsonResponse({ jsonrpc: '2.0', id: 1, error: { code: -32600, message: 'Bad MCP request' } })
      }
      return new Response('Service Unavailable', { status: 503 })
    }) as unknown as typeof fetch

    const errorSummary = await scanLocalAiAndMcp({ fetchImpl: failingFetch, timeoutMs: 200 })
    expect(errorSummary.ollama.status).toBe('unavailable')
    expect(errorSummary.lmStudio.status).toBe('unavailable')
    expect(errorSummary.localMcp.status).toBe('unavailable')
    expect(errorSummary.localMcp.error).toContain('Bad MCP request')
  })
})

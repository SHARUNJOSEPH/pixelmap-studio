import { Buffer } from 'node:buffer'
import { randomUUID } from 'node:crypto'
import http from 'node:http'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath, URL } from 'node:url'

/* global setTimeout, clearTimeout */
import {
  PROJECT_TOOL_DEFINITIONS,
  ProjectToolError,
  callProjectTool,
} from './project-tools.mjs'

export const SERVER_INFO = {
  name: 'pixelmap-studio-mcp',
  title: 'PixelMap Studio MCP',
  version: '0.1.0',
}

export const SUPPORTED_PROTOCOL_VERSION = '2025-03-26'
export const MAX_HTTP_BODY_BYTES = 2 * 1024 * 1024 // 2 MiB

export function formatUsage() {
  return [
    'PixelMap Studio MCP Server (zero external dependencies)',
    '',
    'Usage:',
    '  node mcp-server/pixelmap-mcp-server.mjs [options]',
    '',
    'Options:',
    '  --http                 Run localhost Streamable HTTP MCP server (default: stdio)',
    '  --port <port>          HTTP port to bind on 127.0.0.1 (default: 3001, env: PIXELMAP_MCP_PORT)',
    '  --project <path>       Default .pixl.json file path (env: PIXELMAP_PROJECT_PATH)',
    '  --workspace <dir>      Default workspace directory for list_workspace_projects (env: PIXELMAP_WORKSPACE_DIR)',
    '  -h, --help             Show this help message and exit',
    '',
    'Endpoints (in --http mode):',
    '  GET  /health           Health check JSON',
    '  POST /mcp              MCP JSON-RPC 2.0 Streamable HTTP endpoint',
    '  OPTIONS /mcp           CORS preflight',
  ].join('\n')
}

export function parseCliArgs(argv = process.argv.slice(2), env = process.env) {
  const options = {
    help: false,
    http: false,
    port: env.PIXELMAP_MCP_PORT ? Number(env.PIXELMAP_MCP_PORT) : 3001,
    defaultProjectPath: env.PIXELMAP_PROJECT_PATH || '',
    workspaceDir: env.PIXELMAP_WORKSPACE_DIR || process.cwd(),
  }

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--help' || arg === '-h') {
      options.help = true
    } else if (arg === '--http') {
      options.http = true
    } else if (arg === '--port' || arg.startsWith('--port=')) {
      const raw = arg === '--port' ? argv[++i] : arg.slice('--port='.length)
      const parsed = Number(raw)
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
        throw new Error(`Invalid --port value "${raw}". Expected an integer between 0 and 65535.`)
      }
      options.port = parsed
    } else if (arg === '--project' || arg.startsWith('--project=')) {
      const raw = arg === '--project' ? argv[++i] : arg.slice('--project='.length)
      if (!raw) throw new Error('Missing value for --project.')
      options.defaultProjectPath = raw
    } else if (arg === '--workspace' || arg.startsWith('--workspace=')) {
      const raw = arg === '--workspace' ? argv[++i] : arg.slice('--workspace='.length)
      if (!raw) throw new Error('Missing value for --workspace.')
      options.workspaceDir = raw
    } else {
      throw new Error(`Unknown CLI argument "${arg}". Run with --help for usage.`)
    }
  }

  if (!Number.isInteger(options.port) || options.port < 0 || options.port > 65535) {
    throw new Error(`Invalid port "${options.port}". Expected an integer between 0 and 65535.`)
  }

  return options
}

function makeJsonRpcError(id, code, message) {
  return {
    jsonrpc: '2.0',
    id: id === undefined ? null : id,
    error: { code, message },
  }
}

function makeJsonRpcResult(id, result) {
  return {
    jsonrpc: '2.0',
    id,
    result,
  }
}

export async function handleJsonRpcMessage(message, context = {}) {
  if (!message || typeof message !== 'object' || Array.isArray(message)) {
    return { response: makeJsonRpcError(null, -32600, 'Invalid Request'), isNotification: false }
  }

  const hasId = Object.prototype.hasOwnProperty.call(message, 'id') && message.id !== undefined
  const id = hasId ? message.id : undefined

  if (message.jsonrpc !== undefined && message.jsonrpc !== '2.0') {
    return { response: makeJsonRpcError(id ?? null, -32600, 'Invalid Request: jsonrpc must be "2.0".'), isNotification: false }
  }

  if (typeof message.method !== 'string' || !message.method.trim()) {
    return { response: makeJsonRpcError(id ?? null, -32600, 'Invalid Request: missing method.'), isNotification: false }
  }

  const method = message.method
  const params = message.params

  if (method === 'notifications/initialized' || (!hasId && method.startsWith('notifications/'))) {
    return { response: null, isNotification: true, method }
  }

  // Notifications without id must not emit JSON-RPC responses
  if (!hasId) {
    return { response: null, isNotification: true, method }
  }

  if (method === 'initialize') {
    const requestedVersion =
      params && typeof params === 'object' && typeof params.protocolVersion === 'string'
        ? params.protocolVersion
        : SUPPORTED_PROTOCOL_VERSION
    return {
      isNotification: false,
      method,
      response: makeJsonRpcResult(id, {
        protocolVersion: requestedVersion || SUPPORTED_PROTOCOL_VERSION,
        capabilities: {
          tools: { listChanged: false },
        },
        serverInfo: SERVER_INFO,
      }),
    }
  }

  if (method === 'ping') {
    return {
      isNotification: false,
      method,
      response: makeJsonRpcResult(id, {}),
    }
  }

  if (method === 'tools/list') {
    return {
      isNotification: false,
      method,
      response: makeJsonRpcResult(id, {
        tools: PROJECT_TOOL_DEFINITIONS,
      }),
    }
  }

  if (method === 'tools/call') {
    if (!params || typeof params !== 'object' || Array.isArray(params) || typeof params.name !== 'string' || !params.name.trim()) {
      return {
        isNotification: false,
        method,
        response: makeJsonRpcError(id, -32602, 'Invalid params: tools/call requires { name: string, arguments?: object }.'),
      }
    }
    if (params.arguments !== undefined && (!params.arguments || typeof params.arguments !== 'object' || Array.isArray(params.arguments))) {
      return {
        isNotification: false,
        method,
        response: makeJsonRpcError(id, -32602, 'Invalid params: tools/call arguments must be an object.'),
      }
    }

    try {
      const data = await callProjectTool(params.name, params.arguments ?? {}, context)
      return {
        isNotification: false,
        method,
        response: makeJsonRpcResult(id, {
          content: [{ type: 'text', text: JSON.stringify(data) }],
        }),
      }
    } catch (err) {
      if (err instanceof ProjectToolError && err.code === -32602) {
        return {
          isNotification: false,
          method,
          response: makeJsonRpcError(id, -32602, err.message),
        }
      }
      const messageText = err instanceof Error ? err.message : String(err)
      return {
        isNotification: false,
        method,
        response: makeJsonRpcResult(id, {
          isError: true,
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                summary: messageText,
                error: messageText,
              }),
            },
          ],
        }),
      }
    }
  }

  return {
    isNotification: false,
    method,
    response: makeJsonRpcError(id, -32601, `Method not found: ${method}`),
  }
}

export function createStdioProcessor({ input = process.stdin, output = process.stdout, error = process.stderr, context = {} } = {}) {
  let buffer = ''
  let queue = Promise.resolve()

  function writeLine(payload) {
    output.write(`${JSON.stringify(payload)}\n`)
  }

  async function processLine(rawLine) {
    const trimmed = rawLine.trim()
    if (!trimmed) return

    let parsed
    try {
      parsed = JSON.parse(trimmed)
    } catch {
      writeLine(makeJsonRpcError(null, -32700, 'Parse error'))
      return
    }

    const { response } = await handleJsonRpcMessage(parsed, context)
    if (response) {
      writeLine(response)
    }
  }

  function enqueueLine(line) {
    queue = queue.then(() => processLine(line)).catch((err) => {
      error.write(`[pixelmap-mcp] stdio error: ${err instanceof Error ? err.message : String(err)}\n`)
    })
  }

  function onData(chunk) {
    buffer += typeof chunk === 'string' ? chunk : chunk.toString('utf8')
    const lines = buffer.split(/\r?\n/)
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      enqueueLine(line)
    }
  }

  function onEnd() {
    if (buffer.trim()) {
      enqueueLine(buffer)
      buffer = ''
    }
  }

  input.setEncoding?.('utf8')
  input.on('data', onData)
  input.on('end', onEnd)

  return {
    flush: () => queue,
    dispose: () => {
      input.off?.('data', onData)
      input.off?.('end', onEnd)
    },
  }
}

const LOOPBACK_ORIGIN_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i
const TAURI_ORIGIN_PATTERN = /^(tauri|asset|http):\/\/localhost$/i

function isAllowedBrowserOrigin(origin) {
  return LOOPBACK_ORIGIN_PATTERN.test(origin) || TAURI_ORIGIN_PATTERN.test(origin)
}

function buildCorsHeaders(req, extra = {}) {
  const rawOrigin = req?.headers?.origin
  const origin = Array.isArray(rawOrigin) ? rawOrigin[0] : rawOrigin

  // Non-browser callers (curl, stdio bridge, tests) send no Origin; keep permissive.
  // Browser callers only get CORS for loopback / Tauri app origins so an arbitrary
  // website open in the user's browser cannot read local MCP responses (localhost CSRF).
  let allowOrigin = '*'
  if (typeof origin === 'string' && origin.trim()) {
    allowOrigin = isAllowedBrowserOrigin(origin.trim()) ? origin.trim() : null
  }

  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type, authorization, mcp-session-id',
    'Access-Control-Expose-Headers': 'mcp-session-id',
    ...extra,
  }
  if (allowOrigin) {
    headers['Access-Control-Allow-Origin'] = allowOrigin
    headers['Vary'] = 'Origin'
  }
  return headers
}

function readLimitedJsonBody(req, maxBytes = MAX_HTTP_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const rawContentLength = req.headers['content-length']
    const declared = rawContentLength !== undefined ? Number(rawContentLength) : NaN
    let totalBytes = 0
    let exceeded = Number.isFinite(declared) && declared > maxBytes
    const chunks = []

    const rejectTooLarge = () => {
      const err = new Error(`Request body exceeds ${maxBytes} bytes limit.`)
      err.statusCode = 413
      reject(err)
    }

    if (exceeded) {
      // Drain incoming body without buffering so localhost HTTP clients (e.g. fetch/undici)
      // read the 413 response cleanly without triggering TCP ECONNRESET on Windows.
      let settled = false
      const finish = () => {
        if (settled) return
        settled = true
        clearTimeout(drainTimer)
        rejectTooLarge()
      }
      const drainTimer = setTimeout(finish, 250)
      req.on('end', finish)
      req.on('error', finish)
      req.resume()
      return
    }

    req.on('data', (chunk) => {
      if (exceeded) return
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      totalBytes += buf.length
      if (totalBytes > maxBytes) {
        exceeded = true
        chunks.length = 0
        return
      }
      chunks.push(buf)
    })

    req.on('end', () => {
      if (exceeded) {
        rejectTooLarge()
        return
      }
      resolve(Buffer.concat(chunks).toString('utf8'))
    })

    req.on('error', (err) => {
      if (!exceeded) reject(err)
    })
  })
}

export function createMcpHttpServer(context = {}) {
  function resolveSessionId(req, method) {
    const rawHeader = req.headers['mcp-session-id']
    const incoming = Array.isArray(rawHeader) ? rawHeader[0]?.trim() : rawHeader?.trim()
    if (method === 'initialize') {
      return randomUUID()
    }
    if (incoming) {
      return incoming
    }
    return randomUUID()
  }

  return http.createServer(async (req, res) => {
    let reqUrl
    try {
      reqUrl = new URL(req.url || '/', 'http://127.0.0.1')
    } catch {
      res.writeHead(
        400,
        buildCorsHeaders(req, {
          'content-type': 'application/json',
        }),
      )
      res.end(JSON.stringify({ error: 'Bad request URL' }))
      return
    }

    if (req.method === 'OPTIONS' && reqUrl.pathname === '/mcp') {
      res.writeHead(204, buildCorsHeaders(req))
      res.end()
      return
    }

    if (req.method === 'GET' && reqUrl.pathname === '/health') {
      const body = JSON.stringify({
        ok: true,
        server: SERVER_INFO.name,
        version: SERVER_INFO.version,
      })
      res.writeHead(
        200,
        buildCorsHeaders(req, {
          'content-type': 'application/json',
        }),
      )
      res.end(body)
      return
    }

    if (req.method === 'POST' && reqUrl.pathname === '/mcp') {
      let rawBody
      try {
        rawBody = await readLimitedJsonBody(req, MAX_HTTP_BODY_BYTES)
      } catch (err) {
        const statusCode = err?.statusCode === 413 ? 413 : 400
        const msg = err instanceof Error ? err.message : 'Unable to read request body.'
        res.writeHead(
          statusCode,
          buildCorsHeaders(req, {
            'content-type': 'application/json',
          }),
        )
        res.end(JSON.stringify(makeJsonRpcError(null, statusCode === 413 ? -32000 : -32700, msg)))
        return
      }

      let parsed
      try {
        parsed = JSON.parse(rawBody)
      } catch {
        res.writeHead(
          400,
          buildCorsHeaders(req, {
            'content-type': 'application/json',
          }),
        )
        res.end(JSON.stringify(makeJsonRpcError(null, -32700, 'Parse error')))
        return
      }

      const method = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed.method : undefined
      const sessionId = resolveSessionId(req, method)
      const { response, isNotification } = await handleJsonRpcMessage(parsed, context)

      if (isNotification && !response) {
        res.writeHead(
          202,
          buildCorsHeaders(req, {
            'mcp-session-id': sessionId,
          }),
        )
        res.end()
        return
      }

      res.writeHead(
        200,
        buildCorsHeaders(req, {
          'content-type': 'application/json',
          'mcp-session-id': sessionId,
        }),
      )
      res.end(JSON.stringify(response))
      return
    }

    res.writeHead(
      404,
      buildCorsHeaders(req, {
        'content-type': 'application/json',
      }),
    )
    res.end(JSON.stringify({ error: 'Not found' }))
  })
}

export async function startHttpServer(options = {}) {
  const port = options.port ?? 3001
  const context = {
    defaultProjectPath: options.defaultProjectPath || '',
    workspaceDir: options.workspaceDir || process.cwd(),
  }
  const server = createMcpHttpServer(context)
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject)
      resolve()
    })
  })
  return server
}

async function main() {
  let options
  try {
    options = parseCliArgs(process.argv.slice(2), process.env)
  } catch (err) {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`)
    process.exit(1)
  }

  if (options.help) {
    process.stdout.write(`${formatUsage()}\n`)
    process.exit(0)
  }

  const context = {
    defaultProjectPath: options.defaultProjectPath,
    workspaceDir: options.workspaceDir,
  }

  if (options.http) {
    const server = await startHttpServer(options)
    const address = server.address()
    const boundPort = typeof address === 'object' && address ? address.port : options.port
    process.stderr.write(`[pixelmap-mcp] HTTP listening on http://127.0.0.1:${boundPort}/mcp\n`)
    const shutdown = () => {
      server.close(() => process.exit(0))
    }
    process.on('SIGINT', shutdown)
    process.on('SIGTERM', shutdown)
    return
  }

  const processor = createStdioProcessor({ context })
  process.stdin.on('end', () => {
    processor.flush().finally(() => process.exit(0))
  })
  process.stdin.resume()
}

const isMainEntry =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))

if (isMainEntry) {
  main().catch((err) => {
    process.stderr.write(`[pixelmap-mcp] fatal: ${err instanceof Error ? err.message : String(err)}\n`)
    process.exit(1)
  })
}

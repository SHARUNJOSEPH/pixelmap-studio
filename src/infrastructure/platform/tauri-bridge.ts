import { detectRuntime } from './runtime-capabilities'

export type ExternalAiAppId = 'antigravity' | 'claude' | 'cursor'
export type ExternalConnectAppId = ExternalAiAppId | 'chatgpt' | 'ollama'

export type ExternalAiAppStatus = {
  id: ExternalAiAppId
  name: string
  installed: boolean
  connected: boolean
  configPath: string
  configExists: boolean
  backupPath: string | null
  detail: string
  error?: string | null
}

export type ExternalAiDetectionReport = {
  serverPath: string | null
  nodeAvailable: boolean
  apps: ExternalAiAppStatus[]
}

export type ExternalAppActionResult = {
  appId: ExternalAiAppId
  connected: boolean
  configPath: string
  backupPath: string | null
  serverPath: string
  message: string
}

export type TauriInvokeFn = <T>(command: string, args?: Record<string, unknown>) => Promise<T>

type TauriInternalsLike = {
  invoke?: TauriInvokeFn
}

let customInvokeForTesting: TauriInvokeFn | null = null

export function setTauriInvokeForTesting(invokeFn: TauriInvokeFn | null): void {
  customInvokeForTesting = invokeFn
}

function getTauriInternalsInvoke(): TauriInvokeFn | undefined {
  const internals = (globalThis as { __TAURI_INTERNALS__?: TauriInternalsLike }).__TAURI_INTERNALS__
  return typeof internals?.invoke === 'function' ? internals.invoke : undefined
}

export function isTauriDesktop(): boolean {
  if (customInvokeForTesting) return true
  return detectRuntime().runtime === 'tauri'
}

async function invokeTauri<T>(command: string, args: Record<string, unknown> = {}): Promise<T> {
  const invokeFn = customInvokeForTesting ?? getTauriInternalsInvoke()
  if (typeof invokeFn !== 'function') {
    throw new Error('Tauri desktop bridge is unavailable in browser mode.')
  }
  return invokeFn<T>(command, args)
}

export async function detectExternalAiApps(): Promise<ExternalAiDetectionReport> {
  return invokeTauri<ExternalAiDetectionReport>('detect_external_ai_apps', {})
}

export async function connectExternalAiApp(
  appId: ExternalAiAppId,
  projectPath?: string,
): Promise<ExternalAppActionResult> {
  return invokeTauri<ExternalAppActionResult>('connect_external_ai_app', {
    appId,
    projectPath,
  })
}

export async function disconnectExternalAiApp(appId: ExternalAiAppId): Promise<ExternalAppActionResult> {
  return invokeTauri<ExternalAppActionResult>('disconnect_external_ai_app', {
    appId,
  })
}

export function buildExternalAppSetupSnippet(
  appId: ExternalConnectAppId,
  serverPath?: string | null,
): string {
  const resolvedPath = serverPath?.trim() || '<path-to-pixelmap-studio>/mcp-server/pixelmap-mcp-server.mjs'

  if (appId === 'antigravity' || appId === 'claude' || appId === 'cursor') {
    return JSON.stringify(
      {
        mcpServers: {
          'pixelmap-studio': {
            command: 'node',
            args: [resolvedPath],
          },
        },
      },
      null,
      2,
    )
  }

  if (appId === 'chatgpt') {
    return [
      '# ChatGPT / OpenAI Setup for PixelMap Studio',
      '1) OpenAI BYOK (AI Provider tab): https://api.openai.com/v1',
      '2) Local Streamable HTTP MCP server:',
      `   node "${resolvedPath}" --http --port 3001 --project "<path-to-.pixl.json>"`,
      '   MCP URL: http://localhost:3001/mcp',
    ].join('\n')
  }

  return [
    '# Ollama Local AI Setup (enable browser CORS for PixelMap Studio)',
    'OLLAMA_ORIGINS="*" ollama serve',
    'OpenAI-compatible Base URL: http://localhost:11434/v1',
  ].join('\n')
}

export function getExternalAppSetupNote(
  appId: ExternalConnectAppId,
  serverPath?: string | null,
): string {
  const resolvedPath = serverPath?.trim() || '<path-to-pixelmap-studio>/mcp-server/pixelmap-mcp-server.mjs'
  if (appId === 'antigravity' || appId === 'claude' || appId === 'cursor') {
    return `Optional HTTP mode: node "${resolvedPath}" --http (http://localhost:3001/mcp). Pass --project <path-to-.pixl.json> or pass projectPath / projectJson in tool calls.`
  }
  if (appId === 'chatgpt') {
    return 'Connect via OpenAI API key above or run the built-in MCP server with --http at http://localhost:3001/mcp.'
  }
  return 'Start with OLLAMA_ORIGINS="*" ollama serve so browser/WebView requests to http://localhost:11434/v1 are permitted.'
}

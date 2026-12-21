import { useCallback, useEffect, useRef, useState } from 'react'
import {
  buildExternalAppSetupSnippet,
  connectExternalAiApp,
  detectExternalAiApps,
  disconnectExternalAiApp,
  getExternalAppSetupNote,
  isTauriDesktop,
  type ExternalAiAppId,
  type ExternalAiAppStatus,
  type ExternalAiDetectionReport,
  type ExternalConnectAppId,
} from '../../infrastructure/platform/tauri-bridge'

type ExternalConnectSectionProps = {
  ollamaDetected?: boolean
  activeProjectName?: string
}

type TileStatusBadge = 'Connected' | 'Detected' | 'Not detected' | 'Browser copy mode'

type ExternalTileMeta = {
  id: ExternalConnectAppId
  name: string
  description: string
}

const EXTERNAL_TILES: readonly ExternalTileMeta[] = [
  {
    id: 'antigravity',
    name: 'Antigravity',
    description: 'Registers PixelMap Studio read-only LED & project MCP tools in ~/.gemini/antigravity/mcp_config.json.',
  },
  {
    id: 'claude',
    name: 'Claude',
    description: 'Connects Claude Desktop or Claude Code to PixelMap Studio MCP tools with automatic config backup.',
  },
  {
    id: 'cursor',
    name: 'Cursor',
    description: 'Registers PixelMap Studio MCP server in ~/.cursor/mcp.json for LED project inspection and diffs.',
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    description: 'Uses OpenAI API BYOK or local Streamable HTTP MCP endpoint on http://localhost:3001/mcp.',
  },
  {
    id: 'ollama',
    name: 'Ollama',
    description: 'Connects to local Ollama models on http://localhost:11434/v1 with no cloud account needed.',
  },
] as const

async function copyTextWithFallback(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fall back to execCommand below
  }

  if (typeof document === 'undefined') return false
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.left = '-9999px'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const copied = typeof document.execCommand === 'function' ? document.execCommand('copy') : false
    document.body.removeChild(textarea)
    return copied
  } catch {
    return false
  }
}

function isStdioAppId(id: ExternalConnectAppId): id is ExternalAiAppId {
  return id === 'antigravity' || id === 'claude' || id === 'cursor'
}

function badgeClassName(badge: TileStatusBadge): string {
  if (badge === 'Connected') return 'account-external-badge is-connected'
  if (badge === 'Detected') return 'account-external-badge is-detected'
  if (badge === 'Browser copy mode') return 'account-external-badge is-browser'
  return 'account-external-badge is-missing'
}

export function ExternalConnectSection({
  ollamaDetected = false,
  activeProjectName,
}: ExternalConnectSectionProps) {
  const desktopRuntime = isTauriDesktop()
  const [report, setReport] = useState<ExternalAiDetectionReport | null>(null)
  const [loadingReport, setLoadingReport] = useState(false)
  const [busyAppId, setBusyAppId] = useState<ExternalAiAppId | null>(null)
  const [copiedAppId, setCopiedAppId] = useState<ExternalConnectAppId | null>(null)
  const [actionNotice, setActionNotice] = useState<{ kind: 'ok' | 'error'; text: string } | undefined>()
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const refreshDetection = useCallback(async () => {
    if (!desktopRuntime) return
    setLoadingReport(true)
    try {
      const next = await detectExternalAiApps()
      setReport(next)
    } catch (error) {
      setActionNotice({
        kind: 'error',
        text: error instanceof Error ? error.message : 'Unable to inspect installed external AI apps.',
      })
    } finally {
      setLoadingReport(false)
    }
  }, [desktopRuntime])

  useEffect(() => {
    if (desktopRuntime) {
      void refreshDetection()
    }
  }, [desktopRuntime, refreshDetection])

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  function getAppStatus(id: ExternalAiAppId): ExternalAiAppStatus | undefined {
    return report?.apps.find((app) => app.id === id)
  }

  function resolveBadge(id: ExternalConnectAppId): TileStatusBadge {
    if (!desktopRuntime) {
      if (id === 'ollama' && ollamaDetected) return 'Detected'
      return 'Browser copy mode'
    }
    if (id === 'ollama') {
      return ollamaDetected ? 'Detected' : 'Not detected'
    }
    if (id === 'chatgpt') {
      return 'Browser copy mode'
    }
    const status = getAppStatus(id)
    if (!status) return 'Not detected'
    if (status.connected) return 'Connected'
    if (status.installed) return 'Detected'
    return 'Not detected'
  }

  async function handleCopySetup(appId: ExternalConnectAppId) {
    const snippet = buildExternalAppSetupSnippet(appId, report?.serverPath)
    const ok = await copyTextWithFallback(snippet)
    if (!ok) {
      setActionNotice({
        kind: 'error',
        text: 'Clipboard copy is blocked in this context. Use manual setup from the generated snippet.',
      })
      return
    }
    setCopiedAppId(appId)
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current)
    }
    copyTimerRef.current = setTimeout(() => {
      setCopiedAppId((current) => (current === appId ? null : current))
    }, 2000)
  }

  async function handleConnectApp(appId: ExternalAiAppId) {
    setBusyAppId(appId)
    setActionNotice(undefined)
    try {
      const result = await connectExternalAiApp(appId)
      const backupNote = result.backupPath ? ` Backup saved to ${result.backupPath}.` : ''
      setActionNotice({ kind: 'ok', text: `${result.message}${backupNote}` })
      await refreshDetection()
    } catch (error) {
      setActionNotice({
        kind: 'error',
        text: error instanceof Error ? error.message : `Failed to connect ${appId}.`,
      })
    } finally {
      setBusyAppId(null)
    }
  }

  async function handleDisconnectApp(appId: ExternalAiAppId) {
    setBusyAppId(appId)
    setActionNotice(undefined)
    try {
      const result = await disconnectExternalAiApp(appId)
      const backupNote = result.backupPath ? ` Backup saved to ${result.backupPath}.` : ''
      setActionNotice({ kind: 'ok', text: `${result.message}${backupNote}` })
      await refreshDetection()
    } catch (error) {
      setActionNotice({
        kind: 'error',
        text: error instanceof Error ? error.message : `Failed to disconnect ${appId}.`,
      })
    } finally {
      setBusyAppId(null)
    }
  }

  return (
    <section className="account-card" aria-label="Connect external AI applications">
      <div className="account-card-head">
        <h3>Connect External App</h3>
        {desktopRuntime ? (
          <button
            type="button"
            className="account-btn-secondary"
            disabled={loadingReport}
            onClick={() => void refreshDetection()}
          >
            {loadingReport ? 'Checking…' : 'Refresh Detection'}
          </button>
        ) : (
          <span className="confidence">Browser mode</span>
        )}
      </div>

      <p className="ai-safety-note" style={{ margin: 0 }}>
        Projects stay in local IndexedDB until you export a <code>.pixl.json</code> file from Home
        {activeProjectName ? ` (active: "${activeProjectName}")` : ''}. One-click Connect registers the built-in MCP server without requiring a fixed project path; pass <code>projectPath</code>, <code>projectJson</code>, or <code>directory</code> in tool calls after exporting.
      </p>

      {desktopRuntime && report && !report.nodeAvailable && (
        <p className="account-notice is-error" role="status">
          Node.js was not found on your desktop PATH. Install Node.js (v18+) or ensure <code>node</code> is on PATH so external stdio MCP clients can launch PixelMap MCP.
        </p>
      )}

      {actionNotice && (
        <p className={`account-notice${actionNotice.kind === 'error' ? ' is-error' : ''}`} role="status">
          {actionNotice.text}
        </p>
      )}

      <div className="account-external-list">
        {EXTERNAL_TILES.map((tile) => {
          const badge = resolveBadge(tile.id)
          const stdioId = isStdioAppId(tile.id) ? tile.id : null
          const stdioStatus = stdioId ? getAppStatus(stdioId) : undefined
          const isBusy = stdioId !== null && busyAppId === stdioId
          const canConnect =
            desktopRuntime && stdioId !== null && Boolean(stdioStatus?.installed) && !stdioStatus?.connected
          const canDisconnect =
            desktopRuntime && stdioId !== null && Boolean(stdioStatus?.connected)
          const setupNote = getExternalAppSetupNote(tile.id, report?.serverPath)

          return (
            <article key={tile.id} className="account-external-tile" data-external-app={tile.id}>
              <div className="account-external-head">
                <div>
                  <strong>{tile.name}</strong>
                  <small>{tile.description}</small>
                </div>
                <span className={badgeClassName(badge)}>{badge}</span>
              </div>

              {stdioStatus && (
                <p className="account-external-path">
                  Config: <code>{stdioStatus.configPath}</code>
                  {stdioStatus.detail ? ` · ${stdioStatus.detail}` : ''}
                </p>
              )}

              <p className="account-external-note">{setupNote}</p>

              <div className="account-external-actions">
                {stdioId && canConnect && (
                  <button
                    type="button"
                    className="account-btn-primary"
                    disabled={isBusy}
                    onClick={() => void handleConnectApp(stdioId)}
                  >
                    {isBusy ? 'Connecting…' : 'Connect'}
                  </button>
                )}
                {stdioId && canDisconnect && (
                  <button
                    type="button"
                    className="account-btn-danger"
                    disabled={isBusy}
                    onClick={() => void handleDisconnectApp(stdioId)}
                  >
                    {isBusy ? 'Disconnecting…' : 'Disconnect'}
                  </button>
                )}
                <button
                  type="button"
                  className="account-btn-secondary"
                  disabled={desktopRuntime && !report}
                  onClick={() => void handleCopySetup(tile.id)}
                >
                  {copiedAppId === tile.id ? 'Copied' : 'Copy Setup'}
                </button>
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}

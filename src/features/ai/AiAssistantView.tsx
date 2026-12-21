import { useMemo, useState } from 'react'
import { createOfflineAssistant, type AiProposal } from '../../domain/ai/assistant-contract'
import { queryConnectedAiAssistant } from '../../domain/ai/connected-ai-client'
import { executeMcpTool, getEnabledMcpTools, type McpToolRunResult } from '../../domain/ai/mcp-client'
import type { ProjectDocument } from '../../domain/project/project-commands'
import {
  getAiConnectionStatus,
  getMcpConnectionStatus,
  type StoredAiProviderConfig,
  type StoredMcpConfig,
} from '../account/account-store'

type AiAssistantViewProps = {
  project: ProjectDocument
  aiConfig?: StoredAiProviderConfig
  mcpConfig?: StoredMcpConfig
  onApply: (project: ProjectDocument) => Promise<void>
  onClose: () => void
  onOpenAccount?: () => void
}

export function AiAssistantView({ project, aiConfig, mcpConfig, onApply, onClose, onOpenAccount }: AiAssistantViewProps) {
  const [proposal, setProposal] = useState<AiProposal | undefined>()
  const [connectedSummary, setConnectedSummary] = useState<string | undefined>()
  const [toolResult, setToolResult] = useState<McpToolRunResult | undefined>()
  const [selectedToolId, setSelectedToolId] = useState('')
  const [toolArgsJson, setToolArgsJson] = useState('{}')
  const [instruction, setInstruction] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [state, setState] = useState<'idle' | 'asking' | 'running-tool' | 'applying' | 'applied'>('idle')

  const aiStatus = aiConfig ? getAiConnectionStatus(aiConfig) : undefined
  const isConnected = Boolean(aiStatus?.isConnected && aiConfig)
  const mcpStatus = mcpConfig ? getMcpConnectionStatus(mcpConfig) : undefined
  const enabledMcpTools = useMemo(() => (mcpConfig ? getEnabledMcpTools(mcpConfig) : []), [mcpConfig])
  const effectiveToolId = enabledMcpTools.some((t) => t.id === selectedToolId)
    ? selectedToolId
    : (enabledMcpTools[0]?.id ?? '')
  const activeMcpTool = enabledMcpTools.find((t) => t.id === effectiveToolId)

  function suggestOffline() {
    setError(undefined)
    setConnectedSummary(undefined)
    setToolResult(undefined)
    setProposal(createOfflineAssistant().suggest(project))
    setState('idle')
  }

  async function askConnected() {
    if (!aiConfig || !isConnected) return
    setError(undefined)
    setState('asking')
    try {
      const response = await queryConnectedAiAssistant(
        aiConfig,
        project,
        instruction,
        enabledMcpTools.length > 0 || toolResult
          ? {
              enabledTools: enabledMcpTools.map((t) => ({
                id: t.id,
                label: t.label,
                readOnly: t.readOnly,
              })),
              lastToolOutput: toolResult ? `${toolResult.summary} ${toolResult.details.join(' ')}`.trim() : undefined,
            }
          : undefined,
      )
      setConnectedSummary(response.summary)
      setProposal(response.proposal)
      setState('idle')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connected AI request failed.')
      setState('idle')
    }
  }

  async function runSelectedMcpTool() {
    if (!mcpConfig || !effectiveToolId) return
    setError(undefined)
    setConnectedSummary(undefined)
    setState('running-tool')
    try {
      const result = await executeMcpTool(mcpConfig, project, effectiveToolId, toolArgsJson)
      setToolResult(result)
      setProposal(result.proposal)
      setState('idle')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'MCP tool execution failed.')
      setState('idle')
    }
  }

  async function apply() {
    if (!proposal) return
    setState('applying')
    await onApply(proposal.apply(project))
    setState('applied')
  }

  return (
    <aside className="ai-panel" aria-labelledby="ai-title">
      <div className="ai-panel-heading">
        <div>
          <p className="app-kicker">
            {isConnected ? `Connected assistant · ${aiStatus?.providerLabel}` : 'Optional assistant · offline'}
          </p>
          <h2 id="ai-title">AI workspace helper</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Close AI assistant">×</button>
      </div>

      <p className="ai-safety-note">
        {isConnected || mcpStatus?.isConnected
          ? 'Connected requests and MCP tools send summarized screen & power parameters only (never keys/tokens). Project edits wait for your approval.'
          : 'Nothing is sent anywhere. Suggestions are shown as a diff and never change the project until you approve them.'}
      </p>

      {isConnected ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 10 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
            <span>Ask {aiStatus?.providerLabel}</span>
            <textarea
              rows={2}
              placeholder="e.g. Check processor port load and suggest clean screen labeling..."
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
            />
          </label>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button className="primary-action" type="button" disabled={state === 'asking'} onClick={askConnected}>
              {state === 'asking' ? 'Analyzing…' : 'Analyze with AI'}
            </button>
            <button type="button" onClick={suggestOffline}>
              Offline check
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
          <button className="primary-action" type="button" onClick={suggestOffline}>Suggest a safe cleanup</button>
          {onOpenAccount && (
            <button type="button" onClick={onOpenAccount}>Connect AI / MCP in Account</button>
          )}
        </div>
      )}

      {mcpConfig && enabledMcpTools.length > 0 && (
        <section className="ai-mcp-box" aria-label="MCP tool actions">
          <div className="ai-mcp-head">
            <strong>MCP Tools · {mcpStatus?.shortLabel}</strong>
            {activeMcpTool && (
              <span className={`confidence${activeMcpTool.readOnly ? '' : ' unverified'}`}>
                {activeMcpTool.readOnly ? 'Read-only' : 'Proposes diff'}
              </span>
            )}
          </div>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
            <span>Tool for this action</span>
            <select
              aria-label="Select MCP tool"
              value={effectiveToolId}
              onChange={(e) => setSelectedToolId(e.target.value)}
            >
              {enabledMcpTools.map((tool) => (
                <option key={tool.id} value={tool.id}>
                  {tool.label} ({tool.readOnly ? 'Read-only' : 'Diff'})
                </option>
              ))}
            </select>
          </label>
          {activeMcpTool && <small className="style-hint">{activeMcpTool.description}</small>}
          {mcpConfig.mode === 'http' && (
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
              <span>Tool arguments (JSON)</span>
              <textarea
                rows={2}
                aria-label="MCP tool arguments JSON"
                value={toolArgsJson}
                onChange={(e) => setToolArgsJson(e.target.value)}
              />
            </label>
          )}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="primary-action"
              disabled={state === 'running-tool'}
              onClick={runSelectedMcpTool}
            >
              {state === 'running-tool' ? 'Running tool…' : 'Run MCP Tool'}
            </button>
            {onOpenAccount && (
              <button type="button" onClick={onOpenAccount}>Manage MCP Tools</button>
            )}
          </div>
        </section>
      )}

      {mcpConfig?.enabled && enabledMcpTools.length === 0 && (
        <section className="ai-mcp-box" aria-label="MCP tool actions">
          <small className="style-hint">
            External MCP server enabled — run Test &amp; Discover Tools in Account → AI Provider → MCP Tools to load its tool list.
          </small>
          {onOpenAccount && (
            <button type="button" onClick={onOpenAccount}>Open MCP Settings</button>
          )}
        </section>
      )}

      {error && (
        <p role="alert" className="project-error" style={{ marginTop: 6 }}>{error}</p>
      )}

      {toolResult && (
        <section className={`ai-mcp-output${toolResult.isError ? ' is-error' : ''}`} aria-live="polite">
          <h3>MCP · {toolResult.label}</h3>
          <p style={{ margin: 0 }}>{toolResult.summary}</p>
          {toolResult.details.length > 0 && (
            <ul>
              {toolResult.details.map((line, idx) => (
                <li key={idx}>{line}</li>
              ))}
            </ul>
          )}
        </section>
      )}

      {connectedSummary && !proposal && (
        <section className="ai-proposal" aria-live="polite">
          <h3>Engineering review</h3>
          <p>{connectedSummary}</p>
        </section>
      )}

      {proposal ? (
        <section className="ai-proposal" aria-live="polite">
          <h3>{proposal.title}</h3>
          <p>{proposal.explanation}</p>
          <ul>
            {proposal.changes.map((change) => (
              <li key={change.path}>
                <code>{change.path}</code>
                <span>{change.before || '(empty)'} → {change.after}</span>
              </li>
            ))}
          </ul>
          <div className="document-actions">
            <button
              className="primary-action"
              type="button"
              onClick={apply}
              disabled={state === 'applying' || state === 'applied'}
            >
              {state === 'applying' ? 'Applying…' : state === 'applied' ? 'Applied' : 'Apply change'}
            </button>
            <button type="button" onClick={() => setProposal(undefined)}>Dismiss</button>
          </div>
        </section>
      ) : !connectedSummary && !toolResult ? (
        <p className="ai-empty">Ask for a suggestion to review a local, non-destructive proposal.</p>
      ) : null}
    </aside>
  )
}

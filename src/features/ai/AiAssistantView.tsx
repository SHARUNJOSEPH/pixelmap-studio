import { useState } from 'react'
import { createOfflineAssistant, type AiProposal } from '../../domain/ai/assistant-contract'
import type { ProjectDocument } from '../../domain/project/project-commands'

type AiAssistantViewProps = { project: ProjectDocument; onApply: (project: ProjectDocument) => Promise<void>; onClose: () => void }

export function AiAssistantView({ project, onApply, onClose }: AiAssistantViewProps) {
  const [proposal, setProposal] = useState<AiProposal | undefined>()
  const [state, setState] = useState<'idle' | 'applying' | 'applied'>('idle')
  function suggest() { setProposal(createOfflineAssistant().suggest(project)); setState('idle') }
  async function apply() { if (!proposal) return; setState('applying'); await onApply(proposal.apply(project)); setState('applied') }
  return <aside className="ai-panel" aria-labelledby="ai-title"><div className="ai-panel-heading"><div><p className="app-kicker">Optional assistant · offline</p><h2 id="ai-title">AI workspace helper</h2></div><button type="button" onClick={onClose} aria-label="Close AI assistant">×</button></div><p className="ai-safety-note">Nothing is sent anywhere. Suggestions are shown as a diff and never change the project until you approve them.</p><button className="primary-action" type="button" onClick={suggest}>Suggest a safe cleanup</button>{proposal ? <section className="ai-proposal" aria-live="polite"><h3>{proposal.title}</h3><p>{proposal.explanation}</p><ul>{proposal.changes.map((change) => <li key={change.path}><code>{change.path}</code><span>{change.before || '(empty)'} → {change.after}</span></li>)}</ul><div className="document-actions"><button className="primary-action" type="button" onClick={apply} disabled={state === 'applying' || state === 'applied'}>{state === 'applying' ? 'Applying…' : state === 'applied' ? 'Applied' : 'Apply change'}</button><button type="button" onClick={() => setProposal(undefined)}>Dismiss</button></div></section> : <p className="ai-empty">Ask for a suggestion to review a local, non-destructive proposal.</p>}</aside>
}

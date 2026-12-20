import type { ProjectDocument, ProjectScreen } from '../project/project-commands'

export type AiProposal = {
  id: string
  title: string
  explanation: string
  changes: Array<{ path: string; before: string; after: string }>
  apply: (project: ProjectDocument) => ProjectDocument
}

export type AiAssistant = {
  mode: 'offline' | 'connected'
  suggest: (project: ProjectDocument) => AiProposal | undefined
}

export function createOfflineAssistant(): AiAssistant {
  return {
    mode: 'offline',
    suggest(project) {
      const screen = project.screens[0]
      if (!screen) return undefined
      const proposalScreen: ProjectScreen = { ...screen, name: screen.name.trim() || 'Main wall' }
      if (proposalScreen.name === screen.name) return undefined
      return {
        id: 'normalize-screen-name',
        title: 'Normalize screen name',
        explanation: 'The offline assistant found a blank or padded screen name and proposes a safe local cleanup.',
        changes: [{ path: 'screens[0].name', before: screen.name, after: proposalScreen.name }],
        apply(source) {
          const next = structuredClone(source)
          next.screens[0] = proposalScreen
          next.revision += 1
          next.metadata.updatedAt = new Date().toISOString()
          return next
        },
      }
    },
  }
}

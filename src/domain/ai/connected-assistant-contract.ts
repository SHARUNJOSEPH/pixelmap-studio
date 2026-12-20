import type { AiProposal } from './assistant-contract'
import type { ProjectDocument } from '../project/project-commands'

export type AiProviderKind = 'hosted' | 'local' | 'mcp'

export type AiProviderDescriptor = {
  id: string
  label: string
  kind: AiProviderKind
  requiresSignIn: boolean
  supportsOffline: boolean
}

export type McpToolDescriptor = {
  id: string
  label: string
  description: string
  readOnly: boolean
}

export type AiConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error'

export type AiConnection = {
  provider: AiProviderDescriptor
  state: AiConnectionState
  selectedTools: McpToolDescriptor[]
}

export type ConnectedAssistant = {
  connection: AiConnection
  suggest: (project: ProjectDocument, instruction: string) => Promise<AiProposal | undefined>
  disconnect: () => Promise<void>
}

export type ConnectedAssistantFactory = {
  connect: (provider: AiProviderDescriptor, tools?: McpToolDescriptor[]) => Promise<ConnectedAssistant>
}

export const offlineProvider: AiProviderDescriptor = {
  id: 'offline-local',
  label: 'Local offline assistant',
  kind: 'local',
  requiresSignIn: false,
  supportsOffline: true,
}

export function createUnavailableConnectedFactory(): ConnectedAssistantFactory {
  return {
    async connect(provider) {
      throw new Error('No connected provider is configured for ' + provider.label + '.')
    },
  }
}

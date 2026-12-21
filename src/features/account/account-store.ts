import type { McpToolDescriptor } from '../../domain/ai/connected-assistant-contract'
import {
  applyBrandingPreset,
  createDefaultTitleBlock,
  getBrandingPresetValues,
  isMediaProEmail,
  loadStudioTitleBlockDefaults,
  saveStudioTitleBlockDefaults,
  type BrandingPreset,
  type ProjectDrawingPack,
} from '../../domain/documents/drawing-pack'
import type { ProjectDocument } from '../../domain/project/project-commands'
import type { LengthUnit } from '../pixel-map/pixel-map-appearance'

export type StudioProfile = {
  displayName: string
  role: string
  email: string
  drawnBy: string
  designer: string
  sales: string
  defaultLengthUnit: LengthUnit
  titleBlockUnit: string
  brandingPreset: BrandingPreset
  companyName: string
  companySubtitle: string
  addressLines: string[]
  logoDataUrl?: string
  copyrightTitle: string
  copyrightText: string
  notificationTitle: string
  notificationText: string
}

export type ExternalAiProviderId = 'offline-local' | 'gemini' | 'openai' | 'anthropic' | 'ollama'

export type AiProviderPresetMeta = {
  id: ExternalAiProviderId
  label: string
  shortLabel: string
  description: string
  requiresApiKey: boolean
  defaultModel: string
  suggestedModels: string[]
  defaultBaseUrl: string
}

export type StoredAiProviderConfig = {
  providerId: ExternalAiProviderId
  enabled: boolean
  apiKey: string
  model: string
  baseUrl: string
  lastTestedAt?: string
  lastTestStatus?: 'untested' | 'ok' | 'error'
  lastTestMessage?: string
}

const STUDIO_PROFILE_KEY = 'pixelmap-studio.studio-profile.v1'
const AI_PROVIDER_KEY = 'pixelmap-studio.ai-provider.v1'
const MCP_CONFIG_KEY = 'pixelmap-studio.mcp-config.v1'
const STUDIO_DEFAULTS_EXTRA_KEY = 'pixelmap-studio.studio-email.v1'

export type McpTransportMode = 'off' | 'local-tools' | 'http'

export type StoredMcpTool = McpToolDescriptor & {
  inputSchema?: Record<string, unknown>
}

export type StoredMcpConfig = {
  mode: McpTransportMode
  enabled: boolean
  serverName: string
  endpointUrl: string
  authToken: string
  sessionId?: string
  discoveredTools: StoredMcpTool[]
  lastTestedAt?: string
  lastTestStatus?: 'untested' | 'ok' | 'error'
  lastTestMessage?: string
}

export const AI_PROVIDER_PRESETS: readonly AiProviderPresetMeta[] = [
  {
    id: 'offline-local',
    label: 'Local Offline Assistant',
    shortLabel: 'Offline',
    description: 'Runs completely offline on this device with zero network requests.',
    requiresApiKey: false,
    defaultModel: 'local-heuristic-v1',
    suggestedModels: ['local-heuristic-v1'],
    defaultBaseUrl: '',
  },
  {
    id: 'gemini',
    label: 'Google Gemini API',
    shortLabel: 'Gemini',
    description: 'Uses your own Gemini API key stored locally outside project files.',
    requiresApiKey: true,
    defaultModel: 'gemini-2.5-flash',
    suggestedModels: ['gemini-2.5-flash', 'gemini-2.5-pro'],
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
  },
  {
    id: 'openai',
    label: 'OpenAI API',
    shortLabel: 'OpenAI',
    description: 'Connects directly using your personal OpenAI API key.',
    requiresApiKey: true,
    defaultModel: 'gpt-4.1-mini',
    suggestedModels: ['gpt-4.1-mini', 'gpt-4.1', 'gpt-4o-mini'],
    defaultBaseUrl: 'https://api.openai.com/v1',
  },
  {
    id: 'anthropic',
    label: 'Anthropic Claude',
    shortLabel: 'Claude',
    description: 'Connects directly using your Anthropic API key stored locally.',
    requiresApiKey: true,
    defaultModel: 'claude-3-7-sonnet-latest',
    suggestedModels: ['claude-3-7-sonnet-latest', 'claude-3-5-haiku-latest'],
    defaultBaseUrl: 'https://api.anthropic.com/v1',
  },
  {
    id: 'ollama',
    label: 'Local Ollama / OpenAI-Compatible',
    shortLabel: 'Ollama',
    description: 'Connects to a local model server on localhost (no cloud account needed).',
    requiresApiKey: false,
    defaultModel: 'llama3.1',
    suggestedModels: ['llama3.1', 'qwen2.5-coder', 'gemma3'],
    defaultBaseUrl: 'http://localhost:11434/v1',
  },
] as const

export function getAiProviderPreset(id: ExternalAiProviderId): AiProviderPresetMeta {
  return AI_PROVIDER_PRESETS.find((item) => item.id === id) ?? AI_PROVIDER_PRESETS[0]
}

export function createDefaultStudioProfile(): StudioProfile {
  const custom = getBrandingPresetValues('custom')
  return {
    displayName: '',
    role: 'LED Systems Engineer',
    email: '',
    drawnBy: '',
    designer: '',
    sales: '',
    defaultLengthUnit: 'meter',
    titleBlockUnit: 'mm / m',
    brandingPreset: 'custom',
    companyName: custom.companyName,
    companySubtitle: custom.companySubtitle,
    addressLines: [...custom.addressLines],
    copyrightTitle: custom.copyrightTitle,
    copyrightText: custom.copyrightText,
    notificationTitle: custom.notificationTitle,
    notificationText: custom.notificationText,
  }
}

export function loadStudioProfile(): StudioProfile {
  const base = createDefaultStudioProfile()
  const tbDefaults = loadStudioTitleBlockDefaults()
  let extra: Partial<StudioProfile> = {}
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(STUDIO_PROFILE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StudioProfile>
        if (parsed && typeof parsed === 'object') extra = parsed
      }
    }
  } catch {
    extra = {}
  }

  const tbPresetString = tbDefaults.brandingPreset as string | undefined
  const extraPresetString = extra.brandingPreset as string | undefined
  const rawPresetString = tbPresetString ?? extraPresetString
  const rawPreset: BrandingPreset = rawPresetString === 'mediapro' ? 'mediapro' : 'custom'

  const email = extra.email ?? ''
  const unlocked = isMediaProEmail(email)
  const preset: BrandingPreset = rawPreset === 'mediapro' && !unlocked ? 'custom' : rawPreset
  const clearRestrictedCompanyFields =
    (rawPreset === 'mediapro' && !unlocked) || rawPresetString === 'neutral'

  const designer = tbDefaults.designer ?? extra.designer ?? extra.displayName ?? ''
  const drawnBy = tbDefaults.drawnBy ?? extra.drawnBy ?? designer
  const unitCandidate = extra.defaultLengthUnit
  const defaultLengthUnit: LengthUnit =
    unitCandidate === 'cm' || unitCandidate === 'mm' || unitCandidate === 'feet' ? unitCandidate : 'meter'

  return {
    ...base,
    ...extra,
    displayName: extra.displayName || designer || '',
    role: extra.role ?? base.role,
    email,
    designer,
    drawnBy,
    sales: tbDefaults.sales ?? extra.sales ?? '',
    defaultLengthUnit,
    titleBlockUnit: tbDefaults.unit ?? extra.titleBlockUnit ?? base.titleBlockUnit,
    brandingPreset: preset,
    companyName: clearRestrictedCompanyFields ? base.companyName : (tbDefaults.companyName ?? extra.companyName ?? base.companyName),
    companySubtitle: clearRestrictedCompanyFields ? base.companySubtitle : (tbDefaults.companySubtitle ?? extra.companySubtitle ?? base.companySubtitle),
    addressLines: clearRestrictedCompanyFields
      ? base.addressLines
      : Array.isArray(tbDefaults.addressLines)
        ? [...tbDefaults.addressLines]
        : Array.isArray(extra.addressLines)
          ? [...extra.addressLines]
          : base.addressLines,
    logoDataUrl: clearRestrictedCompanyFields ? undefined : (tbDefaults.logoDataUrl ?? extra.logoDataUrl),
    copyrightTitle: clearRestrictedCompanyFields ? base.copyrightTitle : (tbDefaults.copyrightTitle ?? extra.copyrightTitle ?? base.copyrightTitle),
    copyrightText: clearRestrictedCompanyFields ? base.copyrightText : (tbDefaults.copyrightText ?? extra.copyrightText ?? base.copyrightText),
    notificationTitle: clearRestrictedCompanyFields ? base.notificationTitle : (tbDefaults.notificationTitle ?? extra.notificationTitle ?? base.notificationTitle),
    notificationText: clearRestrictedCompanyFields ? base.notificationText : (tbDefaults.notificationText ?? extra.notificationText ?? base.notificationText),
  }
}

export function saveStudioProfile(profile: StudioProfile): void {
  const normalizedDesigner = profile.designer.trim() || profile.displayName.trim()
  const normalizedDrawnBy = profile.drawnBy.trim() || normalizedDesigner
  const cleanEmail = profile.email.trim()
  const unlocked = isMediaProEmail(cleanEmail)
  const blank = getBrandingPresetValues('custom')
  const sanitizeRestricted = profile.brandingPreset === 'mediapro' && !unlocked

  const nextProfile: StudioProfile = {
    ...profile,
    displayName: profile.displayName.trim() || normalizedDesigner,
    designer: normalizedDesigner,
    drawnBy: normalizedDrawnBy,
    sales: profile.sales.trim(),
    email: cleanEmail,
    role: profile.role.trim() || 'LED Systems Engineer',
    brandingPreset: sanitizeRestricted ? 'custom' : profile.brandingPreset,
    ...(sanitizeRestricted
      ? {
          companyName: blank.companyName,
          companySubtitle: blank.companySubtitle,
          addressLines: [...blank.addressLines],
          copyrightTitle: blank.copyrightTitle,
          copyrightText: blank.copyrightText,
          notificationTitle: blank.notificationTitle,
          notificationText: blank.notificationText,
          logoDataUrl: undefined,
        }
      : {}),
  }

  saveStudioTitleBlockDefaults({
    brandingPreset: nextProfile.brandingPreset,
    companyName: nextProfile.companyName,
    companySubtitle: nextProfile.companySubtitle,
    addressLines: [...nextProfile.addressLines],
    logoDataUrl: nextProfile.logoDataUrl,
    copyrightTitle: nextProfile.copyrightTitle,
    copyrightText: nextProfile.copyrightText,
    notificationTitle: nextProfile.notificationTitle,
    notificationText: nextProfile.notificationText,
    drawnBy: nextProfile.drawnBy,
    designer: nextProfile.designer,
    sales: nextProfile.sales,
    unit: nextProfile.titleBlockUnit || 'mm / m',
    jobNo: '',
    projectName: '',
    projectDate: '',
    venue: '',
    client: '',
    defaultSheetTitle: '',
    issueDate: '',
    version: '',
    fileName: '',
  })

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STUDIO_PROFILE_KEY, JSON.stringify(nextProfile))
      if (nextProfile.email) {
        localStorage.setItem(STUDIO_DEFAULTS_EXTRA_KEY, nextProfile.email)
      } else {
        localStorage.removeItem(STUDIO_DEFAULTS_EXTRA_KEY)
      }
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function resetStudioProfile(): StudioProfile {
  const defaults = createDefaultStudioProfile()
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(STUDIO_PROFILE_KEY)
      localStorage.removeItem('pixelmap-studio.document-defaults.v1')
      localStorage.removeItem(STUDIO_DEFAULTS_EXTRA_KEY)
    }
  } catch {
    // Ignore storage access errors
  }
  return defaults
}

export function applyStudioProfileToPack(
  pack: ProjectDrawingPack,
  profile: StudioProfile,
): ProjectDrawingPack {
  const allowMediaPro = isMediaProEmail(profile.email)
  const effectivePreset: BrandingPreset =
    profile.brandingPreset === 'mediapro' && !allowMediaPro ? 'custom' : profile.brandingPreset
  const baseTb =
    effectivePreset === 'custom'
      ? { ...pack.titleBlock, brandingPreset: 'custom' as const }
      : applyBrandingPreset(pack.titleBlock, effectivePreset, allowMediaPro)
  const blank = getBrandingPresetValues('custom')
  const sanitizeRestricted = profile.brandingPreset === 'mediapro' && !allowMediaPro

  return {
    ...pack,
    titleBlock: {
      ...baseTb,
      companyName: sanitizeRestricted ? blank.companyName : profile.companyName,
      companySubtitle: sanitizeRestricted ? blank.companySubtitle : profile.companySubtitle,
      addressLines: sanitizeRestricted ? [...blank.addressLines] : [...profile.addressLines],
      ...(sanitizeRestricted ? { logoDataUrl: undefined } : profile.logoDataUrl ? { logoDataUrl: profile.logoDataUrl } : { logoDataUrl: undefined }),
      copyrightTitle: sanitizeRestricted ? blank.copyrightTitle : profile.copyrightTitle,
      copyrightText: sanitizeRestricted ? blank.copyrightText : profile.copyrightText,
      notificationTitle: sanitizeRestricted ? blank.notificationTitle : profile.notificationTitle,
      notificationText: sanitizeRestricted ? blank.notificationText : profile.notificationText,
      drawnBy: profile.drawnBy || profile.displayName || baseTb.drawnBy,
      designer: profile.designer || profile.displayName || baseTb.designer,
      sales: profile.sales || baseTb.sales,
      unit: profile.titleBlockUnit || baseTb.unit,
    },
    pages: pack.pages.map((page) => {
      if (page.kind === 'media-delivery' && !page.validationEmail.trim() && profile.email.trim()) {
        return { ...page, validationEmail: profile.email.trim() }
      }
      return page
    }),
  }
}

export function applyStudioProfileToTitleBlockProject(
  project: ProjectDocument,
  profile: StudioProfile,
  existingPack?: ProjectDrawingPack,
): ProjectDrawingPack {
  const basePack: ProjectDrawingPack = existingPack
    ? structuredClone(existingPack)
    : {
        schemaVersion: 1,
        pageSize: 'a3-landscape',
        showPageNumbers: true,
        activePageId: '',
        titleBlock: createDefaultTitleBlock(project),
        pages: [],
      }
  return applyStudioProfileToPack(basePack, profile)
}

export function getStudioInitials(profile: StudioProfile): string {
  const source = (profile.displayName || profile.designer || profile.drawnBy || profile.companyName || '').trim()
  if (!source) return 'PM'
  const words = source.split(/\s+/).filter(Boolean)
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase()
  return source.slice(0, 2).toUpperCase()
}

export function createDefaultAiProviderConfig(): StoredAiProviderConfig {
  return {
    providerId: 'offline-local',
    enabled: false,
    apiKey: '',
    model: 'local-heuristic-v1',
    baseUrl: '',
    lastTestStatus: 'untested',
  }
}

export function loadAiProviderConfig(): StoredAiProviderConfig {
  const fallback = createDefaultAiProviderConfig()
  try {
    if (typeof localStorage === 'undefined') return fallback
    const raw = localStorage.getItem(AI_PROVIDER_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<StoredAiProviderConfig>
    if (!parsed || typeof parsed !== 'object') return fallback
    const preset = getAiProviderPreset((parsed.providerId as ExternalAiProviderId) ?? 'offline-local')
    return {
      providerId: preset.id,
      enabled: Boolean(parsed.enabled) && preset.id !== 'offline-local',
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      model: typeof parsed.model === 'string' && parsed.model.trim() ? parsed.model : preset.defaultModel,
      baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl : preset.defaultBaseUrl,
      lastTestedAt: typeof parsed.lastTestedAt === 'string' ? parsed.lastTestedAt : undefined,
      lastTestStatus: parsed.lastTestStatus,
      lastTestMessage: typeof parsed.lastTestMessage === 'string' ? parsed.lastTestMessage : undefined,
    }
  } catch {
    return fallback
  }
}

export function saveAiProviderConfig(config: StoredAiProviderConfig): StoredAiProviderConfig {
  const preset = getAiProviderPreset(config.providerId)
  const normalized: StoredAiProviderConfig = {
    ...config,
    providerId: preset.id,
    enabled: preset.id !== 'offline-local' && Boolean(config.enabled),
    model: config.model.trim() || preset.defaultModel,
    baseUrl: config.baseUrl.trim() || preset.defaultBaseUrl,
    apiKey: config.apiKey.trim(),
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AI_PROVIDER_KEY, JSON.stringify(normalized))
    }
  } catch {
    // Ignore storage quota errors
  }
  return normalized
}

export function clearAiProviderConfig(): StoredAiProviderConfig {
  const cleared = createDefaultAiProviderConfig()
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(AI_PROVIDER_KEY)
    }
  } catch {
    // Ignore storage access errors
  }
  return cleared
}

export function getAiConnectionStatus(config: StoredAiProviderConfig): {
  isConnected: boolean
  headerLabel: string
  providerLabel: string
  needsKey: boolean
} {
  const preset = getAiProviderPreset(config.providerId)
  if (!config.enabled || preset.id === 'offline-local') {
    return {
      isConnected: false,
      headerLabel: 'Working offline',
      providerLabel: 'Offline',
      needsKey: false,
    }
  }
  if (preset.requiresApiKey && !config.apiKey.trim()) {
    return {
      isConnected: false,
      headerLabel: 'Working offline',
      providerLabel: `${preset.shortLabel} (API key missing)`,
      needsKey: true,
    }
  }
  return {
    isConnected: true,
    headerLabel: `Connected · ${preset.shortLabel}`,
    providerLabel: `${preset.shortLabel} (${config.model || preset.defaultModel})`,
    needsKey: false,
  }
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim()
  if (!trimmed) return 'None saved'
  if (trimmed.length <= 8) return '••••••••'
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`
}

export type LocalWorkspaceDiagnostics = {
  sentScreenKeys: number
  advancedWiringKeys: number
  maskSessionKeys: number
  stageSceneKeys: number
  hasStudioDefaults: boolean
  hasAiCredentials: boolean
  hasMcpCredentials: boolean
  mcpEnabledTools: number
}

export function createDefaultMcpConfig(): StoredMcpConfig {
  return {
    mode: 'off',
    enabled: false,
    serverName: '',
    endpointUrl: '',
    authToken: '',
    discoveredTools: [],
    lastTestStatus: 'untested',
  }
}

export function loadMcpConfig(): StoredMcpConfig {
  const fallback = createDefaultMcpConfig()
  try {
    if (typeof localStorage === 'undefined') return fallback
    const raw = localStorage.getItem(MCP_CONFIG_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<StoredMcpConfig>
    if (!parsed || typeof parsed !== 'object') return fallback
    const mode: McpTransportMode =
      parsed.mode === 'local-tools' || parsed.mode === 'http' ? parsed.mode : 'off'
    return {
      mode,
      enabled: mode !== 'off' && Boolean(parsed.enabled),
      serverName: typeof parsed.serverName === 'string' ? parsed.serverName : '',
      endpointUrl: typeof parsed.endpointUrl === 'string' ? parsed.endpointUrl : '',
      authToken: typeof parsed.authToken === 'string' ? parsed.authToken : '',
      sessionId: typeof parsed.sessionId === 'string' ? parsed.sessionId : undefined,
      discoveredTools: Array.isArray(parsed.discoveredTools)
        ? parsed.discoveredTools.filter(
            (t): t is StoredMcpTool =>
              Boolean(t && typeof t === 'object' && typeof t.id === 'string' && typeof t.label === 'string'),
          )
        : [],
      lastTestedAt: typeof parsed.lastTestedAt === 'string' ? parsed.lastTestedAt : undefined,
      lastTestStatus: parsed.lastTestStatus,
      lastTestMessage: typeof parsed.lastTestMessage === 'string' ? parsed.lastTestMessage : undefined,
    }
  } catch {
    return fallback
  }
}

export function saveMcpConfig(config: StoredMcpConfig): StoredMcpConfig {
  const mode: McpTransportMode =
    config.mode === 'local-tools' || config.mode === 'http' ? config.mode : 'off'
  const normalized: StoredMcpConfig = {
    ...config,
    mode,
    enabled: mode !== 'off' && Boolean(config.enabled),
    serverName: config.serverName.trim(),
    endpointUrl: config.endpointUrl.trim(),
    authToken: config.authToken.trim(),
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(MCP_CONFIG_KEY, JSON.stringify(normalized))
    }
  } catch {
    // Ignore storage quota errors
  }
  return normalized
}

export function clearMcpConfig(): StoredMcpConfig {
  const cleared = createDefaultMcpConfig()
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(MCP_CONFIG_KEY)
    }
  } catch {
    // Ignore storage access errors
  }
  return cleared
}

export function getMcpConnectionStatus(config: StoredMcpConfig): {
  isConnected: boolean
  badgeLabel: string
  shortLabel: string
  enabledToolCount: number
} {
  if (!config.enabled || config.mode === 'off') {
    return {
      isConnected: false,
      badgeLabel: 'Not connected',
      shortLabel: 'Not connected',
      enabledToolCount: 0,
    }
  }
  if (config.mode === 'local-tools') {
    return {
      isConnected: true,
      badgeLabel: 'Studio Tools',
      shortLabel: 'Studio · Full access (5 tools)',
      enabledToolCount: 5,
    }
  }
  if (!config.endpointUrl.trim()) {
    return {
      isConnected: false,
      badgeLabel: 'URL missing',
      shortLabel: 'Endpoint URL missing',
      enabledToolCount: 0,
    }
  }
  const count = config.discoveredTools.length
  const labelPrefix = config.serverName.trim() || 'HTTP MCP'
  return {
    isConnected: true,
    badgeLabel: 'Connected',
    shortLabel:
      count > 0
        ? `${labelPrefix} · Full access (${count} tool${count === 1 ? '' : 's'})`
        : `${labelPrefix} · Full access`,
    enabledToolCount: count,
  }
}

export function inspectLocalWorkspaceDiagnostics(): LocalWorkspaceDiagnostics {
  const result: LocalWorkspaceDiagnostics = {
    sentScreenKeys: 0,
    advancedWiringKeys: 0,
    maskSessionKeys: 0,
    stageSceneKeys: 0,
    hasStudioDefaults: false,
    hasAiCredentials: false,
    hasMcpCredentials: false,
    mcpEnabledTools: 0,
  }
  try {
    if (typeof localStorage === 'undefined') return result
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i) ?? ''
      if (k.startsWith('pixelMap.sentScreens.v1:')) result.sentScreenKeys += 1
      else if (k.startsWith('pixelMap.advancedScreens.v1:')) result.advancedWiringKeys += 1
      else if (k.startsWith('pixelMap.savedMasks.v1:')) result.maskSessionKeys += 1
      else if (k.startsWith('pixelMap.savedStages.v1:')) result.stageSceneKeys += 1
    }
    result.hasStudioDefaults = Boolean(
      localStorage.getItem('pixelmap-studio.document-defaults.v1') ||
        localStorage.getItem(STUDIO_PROFILE_KEY),
    )
    const ai = loadAiProviderConfig()
    result.hasAiCredentials = Boolean(ai.apiKey.trim())
    const mcp = loadMcpConfig()
    result.hasMcpCredentials = Boolean(mcp.authToken.trim())
    result.mcpEnabledTools = getMcpConnectionStatus(mcp).enabledToolCount
  } catch {
    return result
  }
  return result
}

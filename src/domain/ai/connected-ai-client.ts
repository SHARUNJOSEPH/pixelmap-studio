import type { ProjectDocument } from '../project/project-commands'
import type { AiProposal } from './assistant-contract'
import {
  getAiConnectionStatus,
  getAiProviderPreset,
  type StoredAiProviderConfig,
} from '../../features/account/account-store'

export type ConnectedAiResponse = {
  summary: string
  proposal?: AiProposal
}

function summarizeProjectForAi(project: ProjectDocument) {
  const screen = project.screens[0]
  const settings = screen ? project.pixelMaps[screen.id] : undefined
  return {
    projectName: project.metadata.name,
    screenCount: project.screens.length,
    primaryScreen: screen
      ? {
          name: screen.name,
          widthM: screen.widthM,
          heightM: screen.heightM,
          pitchMm: screen.pitchMm,
          cabinets: `${screen.cabinetColumns}x${screen.cabinetRows}`,
          pixelResolution: `${(screen.cabinetColumns * (screen.cabinetPixelWidth ?? settings?.cabinetPixelWidth ?? 128))}x${(screen.cabinetRows * (screen.cabinetPixelHeight ?? settings?.cabinetPixelHeight ?? 128))}`,
        }
      : null,
    processorModel: settings?.processorModel,
    refreshRateHz: settings?.processorRefreshRateHz ?? 60,
    bitDepth: settings?.processorBitDepth ?? 8,
    powerBasis: settings?.powerBasis,
    powerMax: settings?.powerMaximum,
    supportPanelWeightKg: settings?.supportPanelWeightKg,
  }
}

function buildSystemPrompt(): string {
  return [
    'You are the PixelMap Studio technical planning assistant for LED wall engineering.',
    'Keep advice concise, engineering-accurate, and focused on pixel count, processor port budget, cabling, rigging weight, and power distribution.',
    'Respond ONLY with a valid JSON object matching:',
    '{"summary":"concise 2-4 sentence technical review", "suggestedScreenName":"optional clean trimmed string or null"}',
  ].join(' ')
}

export function parseAiJsonReply(rawText: string, project: ProjectDocument): ConnectedAiResponse {
  const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim()
  try {
    const parsed = JSON.parse(cleaned) as { summary?: string; suggestedScreenName?: string | null }
    const summary = typeof parsed.summary === 'string' && parsed.summary.trim() ? parsed.summary.trim() : rawText.trim()
    const screen = project.screens[0]
    const nextName = typeof parsed.suggestedScreenName === 'string' ? parsed.suggestedScreenName.trim() : ''
    if (screen && nextName && nextName !== screen.name) {
      return {
        summary,
        proposal: {
          id: 'ai-screen-name-' + Date.now(),
          title: 'Update primary screen label',
          explanation: summary,
          changes: [{ path: 'screens[0].name', before: screen.name, after: nextName }],
          apply(source) {
            const next = structuredClone(source)
            if (next.screens[0]) next.screens[0] = { ...next.screens[0], name: nextName }
            next.revision += 1
            next.metadata.updatedAt = new Date().toISOString()
            return next
          },
        },
      }
    }
    return { summary }
  } catch {
    return { summary: rawText.trim() || 'Connected AI provider returned an empty response.' }
  }
}

export async function testAiProviderConnection(
  config: StoredAiProviderConfig,
): Promise<{ ok: boolean; message: string }> {
  const preset = getAiProviderPreset(config.providerId)
  if (preset.id === 'offline-local') {
    return { ok: true, message: 'Offline mode runs locally and needs no external network test.' }
  }
  if (preset.requiresApiKey && !config.apiKey.trim()) {
    return { ok: false, message: 'Enter an API key before testing connection.' }
  }
  const baseUrl = (config.baseUrl.trim() || preset.defaultBaseUrl).replace(/\/+$/, '')

  try {
    if (preset.id === 'gemini') {
      const res = await fetch(`${baseUrl}/models`, {
        headers: { 'x-goog-api-key': config.apiKey.trim() },
      })
      if (!res.ok) return { ok: false, message: `Gemini responded HTTP ${res.status}. Check API key.` }
      return { ok: true, message: 'Gemini API key verified.' }
    }
    if (preset.id === 'anthropic') {
      const res = await fetch(`${baseUrl}/messages`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': config.apiKey.trim(),
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: config.model.trim() || preset.defaultModel,
          max_tokens: 8,
          messages: [{ role: 'user', content: 'Respond with OK' }],
        }),
      })
      if (!res.ok) return { ok: false, message: `Claude responded HTTP ${res.status}. Check key or CORS.` }
      return { ok: true, message: 'Anthropic API connection verified.' }
    }
    const headers: Record<string, string> = {}
    if (config.apiKey.trim()) headers.authorization = `Bearer ${config.apiKey.trim()}`
    const res = await fetch(`${baseUrl}/models`, { headers })
    if (!res.ok) return { ok: false, message: `${preset.shortLabel} responded HTTP ${res.status}.` }
    return { ok: true, message: `${preset.shortLabel} endpoint reachable.` }
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? `Network error: ${error.message}` : 'Unable to reach provider endpoint.',
    }
  }
}

export async function queryConnectedAiAssistant(
  config: StoredAiProviderConfig,
  project: ProjectDocument,
  instruction: string,
  mcpContext?: { enabledTools?: Array<{ id: string; label: string; readOnly: boolean }>; lastToolOutput?: string },
): Promise<ConnectedAiResponse> {
  const status = getAiConnectionStatus(config)
  if (!status.isConnected) {
    throw new Error('No active external AI provider is configured. Connect one in Account first.')
  }
  const preset = getAiProviderPreset(config.providerId)
  const baseUrl = (config.baseUrl.trim() || preset.defaultBaseUrl).replace(/\/+$/, '')
  const model = config.model.trim() || preset.defaultModel
  const userMessage = JSON.stringify({
    instruction: instruction.trim() || 'Review this LED wall setup and summarize key engineering checks.',
    project: summarizeProjectForAi(project),
    ...(mcpContext?.enabledTools?.length || mcpContext?.lastToolOutput ? { mcpContext } : {}),
  })

  if (preset.id === 'gemini') {
    const res = await fetch(
      `${baseUrl}/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': config.apiKey.trim(),
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: buildSystemPrompt() }] },
          contents: [{ role: 'user', parts: [{ text: userMessage }] }],
        }),
      },
    )
    if (!res.ok) throw new Error(`Gemini request failed (HTTP ${res.status}).`)
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
    }
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('\n') ?? ''
    return parseAiJsonReply(text, project)
  }

  if (preset.id === 'anthropic') {
    const res = await fetch(`${baseUrl}/messages`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': config.apiKey.trim(),
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model,
        max_tokens: 400,
        system: buildSystemPrompt(),
        messages: [{ role: 'user', content: userMessage }],
      }),
    })
    if (!res.ok) throw new Error(`Claude request failed (HTTP ${res.status}).`)
    const data = (await res.json()) as { content?: Array<{ text?: string }> }
    const text = data.content?.map((c) => c.text ?? '').join('\n') ?? ''
    return parseAiJsonReply(text, project)
  }

  // OpenAI & Local Ollama / OpenAI-compatible chat completions
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (config.apiKey.trim()) headers.authorization = `Bearer ${config.apiKey.trim()}`
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: buildSystemPrompt() },
        { role: 'user', content: userMessage },
      ],
    }),
  })
  if (!res.ok) throw new Error(`${preset.shortLabel} request failed (HTTP ${res.status}).`)
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>
  }
  const text = data.choices?.[0]?.message?.content ?? ''
  return parseAiJsonReply(text, project)
}

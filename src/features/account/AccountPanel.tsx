import { useEffect, useMemo, useRef, useState } from 'react'
import { getBrandingPresetValues, isMediaProEmail, type BrandingPreset } from '../../domain/documents/drawing-pack'
import { testAiProviderConnection } from '../../domain/ai/connected-ai-client'
import { scanLocalAiAndMcp, type LocalProbeResult, type LocalScanSummary } from '../../domain/ai/local-discovery'
import { discoverHttpMcpTools } from '../../domain/ai/mcp-client'
import type { ProjectDocument } from '../../domain/project/project-commands'
import { readImageFileAsDataUrl } from '../documents/document-asset-helpers'
import type { LengthUnit } from '../pixel-map/pixel-map-appearance'
import { PIXELMAP_APP_VERSION } from '../../infrastructure/platform/analytics'
import { ExternalConnectSection } from './ExternalConnectSection'
import {
  AI_PROVIDER_PRESETS,
  clearAiProviderConfig,
  clearMcpConfig,
  getAiConnectionStatus,
  getAiProviderPreset,
  getMcpConnectionStatus,
  getStudioInitials,
  inspectLocalWorkspaceDiagnostics,
  loadAiProviderConfig,
  loadMcpConfig,
  loadStudioProfile,
  maskApiKey,
  resetStudioProfile,
  saveAiProviderConfig,
  saveMcpConfig,
  saveStudioProfile,
  type ExternalAiProviderId,
  type McpTransportMode,
  type StoredAiProviderConfig,
  type StoredMcpConfig,
  type StudioProfile,
} from './account-store'
import '../../styles/account.css'

type AccountTab = 'profile' | 'ai' | 'workspace'

type AccountPanelProps = {
  onClose: () => void
  activeProject?: { projectId: string; project: ProjectDocument }
  studioProfile?: StudioProfile
  aiConfig?: StoredAiProviderConfig
  mcpConfig?: StoredMcpConfig
  onStudioProfileChange?: (next: StudioProfile) => void
  onAiConfigChange?: (next: StoredAiProviderConfig) => void
  onMcpConfigChange?: (next: StoredMcpConfig) => void
  onApplyProfileToProject?: (profile: StudioProfile) => Promise<void> | void
}

export function AccountPanel({
  onClose,
  activeProject,
  studioProfile: controlledProfile,
  aiConfig: controlledAiConfig,
  mcpConfig: controlledMcpConfig,
  onStudioProfileChange,
  onAiConfigChange,
  onMcpConfigChange,
  onApplyProfileToProject,
}: AccountPanelProps) {
  const [tab, setTab] = useState<AccountTab>('profile')
  const [draftProfile, setDraftProfile] = useState<StudioProfile>(() => controlledProfile ?? loadStudioProfile())
  const [draftAi, setDraftAi] = useState<StoredAiProviderConfig>(() => controlledAiConfig ?? loadAiProviderConfig())
  const [draftMcp, setDraftMcp] = useState<StoredMcpConfig>(() => controlledMcpConfig ?? loadMcpConfig())
  const [showKey, setShowKey] = useState(false)
  const [showMcpToken, setShowMcpToken] = useState(false)
  const [profileNotice, setProfileNotice] = useState<{ kind: 'ok' | 'error'; text: string } | undefined>()
  const [aiNotice, setAiNotice] = useState<{ kind: 'ok' | 'error'; text: string } | undefined>()
  const [mcpNotice, setMcpNotice] = useState<{ kind: 'ok' | 'error'; text: string } | undefined>()
  const [testingAi, setTestingAi] = useState(false)
  const [testingMcp, setTestingMcp] = useState(false)
  const [scanningLocal, setScanningLocal] = useState(false)
  const [scanSummary, setScanSummary] = useState<LocalScanSummary | undefined>()
  const [applyingProject, setApplyingProject] = useState(false)
  const [showAbout, setShowAbout] = useState(false)
  const logoInputRef = useRef<HTMLInputElement>(null)
  const aboutRef = useRef<HTMLDivElement>(null)

  const aiStatus = getAiConnectionStatus(draftAi)
  const mcpStatus = getMcpConnectionStatus(draftMcp)
  const activePreset = getAiProviderPreset(draftAi.providerId)
  const diagnostics = useMemo(
    () => inspectLocalWorkspaceDiagnostics(),
    [tab, draftAi, draftMcp],
  )
  const initials = getStudioInitials(draftProfile)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (showAbout) {
        setShowAbout(false)
        return
      }
      onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, showAbout])

  useEffect(() => {
    if (!showAbout) return
    const onPointerDown = (event: MouseEvent) => {
      if (aboutRef.current && !aboutRef.current.contains(event.target as Node)) {
        setShowAbout(false)
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [showAbout])

  function updateProfileField<K extends keyof StudioProfile>(key: K, value: StudioProfile[K]) {
    setProfileNotice(undefined)
    setDraftProfile((current) => ({ ...current, [key]: value }))
  }

  function handleSelectBrandingPreset(preset: BrandingPreset) {
    setProfileNotice(undefined)
    if (preset === 'mediapro' && !isMediaProEmail(draftProfile.email)) return
    if (preset === 'custom') {
      if (draftProfile.brandingPreset !== 'mediapro') {
        setDraftProfile((current) => ({ ...current, brandingPreset: 'custom' }))
        return
      }
      const blank = getBrandingPresetValues('custom')
      setDraftProfile((current) => ({
        ...current,
        brandingPreset: 'custom',
        companyName: blank.companyName,
        companySubtitle: blank.companySubtitle,
        addressLines: [...blank.addressLines],
        copyrightTitle: blank.copyrightTitle,
        copyrightText: blank.copyrightText,
        notificationTitle: blank.notificationTitle,
        notificationText: blank.notificationText,
        logoDataUrl: undefined,
      }))
      return
    }
    const values = getBrandingPresetValues(preset)
    setDraftProfile((current) => ({
      ...current,
      brandingPreset: preset,
      companyName: values.companyName,
      companySubtitle: values.companySubtitle,
      addressLines: [...values.addressLines],
      copyrightTitle: values.copyrightTitle,
      copyrightText: values.copyrightText,
      notificationTitle: values.notificationTitle,
      notificationText: values.notificationText,
    }))
  }

  function handleEmailChange(nextEmail: string) {
    setProfileNotice(undefined)
    setDraftProfile((current) => {
      const unlocked = isMediaProEmail(nextEmail)
      if (!unlocked && current.brandingPreset === 'mediapro') {
        const blank = getBrandingPresetValues('custom')
        return {
          ...current,
          email: nextEmail,
          brandingPreset: 'custom',
          companyName: blank.companyName,
          companySubtitle: blank.companySubtitle,
          addressLines: [...blank.addressLines],
          copyrightTitle: blank.copyrightTitle,
          copyrightText: blank.copyrightText,
          notificationTitle: blank.notificationTitle,
          notificationText: blank.notificationText,
          logoDataUrl: undefined,
        }
      }
      return { ...current, email: nextEmail }
    })
  }

  async function handleLogoUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    try {
      const dataUrl = await readImageFileAsDataUrl(file)
      setDraftProfile((current) => ({ ...current, brandingPreset: 'custom', logoDataUrl: dataUrl }))
      setProfileNotice(undefined)
    } catch {
      setProfileNotice({ kind: 'error', text: 'Unable to read logo image file.' })
    }
  }

  function handleSaveStudioProfile() {
    saveStudioProfile(draftProfile)
    const persisted = loadStudioProfile()
    setDraftProfile(persisted)
    onStudioProfileChange?.(persisted)
    setProfileNotice({ kind: 'ok', text: 'Studio profile saved locally and set as default for new Drawing Packs.' })
  }

  async function handleApplyToProject() {
    if (!onApplyProfileToProject) return
    setApplyingProject(true)
    try {
      saveStudioProfile(draftProfile)
      const persisted = loadStudioProfile()
      setDraftProfile(persisted)
      onStudioProfileChange?.(persisted)
      await onApplyProfileToProject(persisted)
      setProfileNotice({ kind: 'ok', text: `Applied branding & author defaults to "${activeProject?.project.metadata.name ?? 'active project'}".` })
    } catch {
      setProfileNotice({ kind: 'error', text: 'Failed to update active project documents.' })
    } finally {
      setApplyingProject(false)
    }
  }

  function handleSelectProvider(providerId: ExternalAiProviderId) {
    setAiNotice(undefined)
    const meta = getAiProviderPreset(providerId)
    setDraftAi((current) => ({
      ...current,
      providerId,
      enabled: providerId === 'offline-local' ? false : current.enabled,
      model: current.providerId === providerId && current.model ? current.model : meta.defaultModel,
      baseUrl: current.providerId === providerId && current.baseUrl ? current.baseUrl : meta.defaultBaseUrl,
      lastTestStatus: 'untested',
      lastTestMessage: undefined,
    }))
  }

  function handleSaveAi(connectNow: boolean) {
    if (connectNow && activePreset.requiresApiKey && !draftAi.apiKey.trim()) {
      setAiNotice({ kind: 'error', text: `Enter your ${activePreset.shortLabel} API key before enabling.` })
      return
    }
    const saved = saveAiProviderConfig({
      ...draftAi,
      enabled: connectNow && draftAi.providerId !== 'offline-local',
    })
    setDraftAi(saved)
    onAiConfigChange?.(saved)
    setAiNotice({
      kind: 'ok',
      text: saved.enabled
        ? `${activePreset.label} enabled. Credentials stay in browser storage outside project files.`
        : 'Saved. Offline mode remains active.',
    })
  }

  async function handleTestAiConnection() {
    setTestingAi(true)
    setAiNotice(undefined)
    const res = await testAiProviderConnection(draftAi)
    const updated = saveAiProviderConfig({
      ...draftAi,
      lastTestedAt: new Date().toISOString(),
      lastTestStatus: res.ok ? 'ok' : 'error',
      lastTestMessage: res.message,
    })
    setDraftAi(updated)
    onAiConfigChange?.(updated)
    setAiNotice({ kind: res.ok ? 'ok' : 'error', text: res.message })
    setTestingAi(false)
  }

  function handleClearAiCredentials() {
    const cleared = clearAiProviderConfig()
    setDraftAi(cleared)
    onAiConfigChange?.(cleared)
    setAiNotice({ kind: 'ok', text: 'Saved AI credentials removed. Offline mode is active.' })
  }

  function handleSelectMcpMode(mode: McpTransportMode) {
    setMcpNotice(undefined)
    setDraftMcp((current) => {
      if (mode === 'off') {
        return { ...current, mode: 'off', enabled: false }
      }
      if (mode === 'local-tools') {
        return { ...current, mode: 'local-tools' }
      }
      return {
        ...current,
        mode: 'http',
      }
    })
  }

  function handleSaveMcp(enableNow: boolean) {
    if (enableNow && draftMcp.mode === 'http' && !draftMcp.endpointUrl.trim()) {
      setMcpNotice({ kind: 'error', text: 'Enter an MCP endpoint URL (http:// or https://) before enabling.' })
      return
    }
    const saved = saveMcpConfig({
      ...draftMcp,
      enabled: enableNow && draftMcp.mode !== 'off',
    })
    setDraftMcp(saved)
    onMcpConfigChange?.(saved)
    setMcpNotice({
      kind: 'ok',
      text: saved.enabled
        ? saved.mode === 'http'
          ? 'External MCP connected with full tool access. Run Test & Discover Tools if needed.'
          : 'Studio Local Tools enabled with full access. Project edits still wait for diff approval.'
        : 'MCP tools disabled.',
    })
  }

  async function handleTestAndDiscoverMcp() {
    setTestingMcp(true)
    setMcpNotice(undefined)
    const res = await discoverHttpMcpTools(draftMcp)
    const updated = saveMcpConfig({
      ...draftMcp,
      mode: 'http',
      serverName: res.serverName?.trim() || draftMcp.serverName.trim() || '',
      sessionId: res.ok ? res.sessionId : undefined,
      discoveredTools: res.ok ? res.tools : draftMcp.discoveredTools,
      lastTestedAt: new Date().toISOString(),
      lastTestStatus: res.ok ? 'ok' : 'error',
      lastTestMessage: res.message,
    })
    setDraftMcp(updated)
    onMcpConfigChange?.(updated)
    setMcpNotice({ kind: res.ok ? 'ok' : 'error', text: res.message })
    setTestingMcp(false)
  }

  function handleClearMcp() {
    const cleared = clearMcpConfig()
    setDraftMcp(cleared)
    onMcpConfigChange?.(cleared)
    setMcpNotice({ kind: 'ok', text: 'Saved MCP server settings and bearer token cleared.' })
  }

  async function handleScanLocalServices() {
    setScanningLocal(true)
    try {
      const summary = await scanLocalAiAndMcp()
      setScanSummary(summary)
    } finally {
      setScanningLocal(false)
    }
  }

  function handleConnectLocalProbe(probe: LocalProbeResult) {
    if (probe.status !== 'found') return
    const now = new Date().toISOString()
    if (probe.id === 'local-mcp') {
      const saved = saveMcpConfig({
        ...draftMcp,
        mode: 'http',
        enabled: true,
        endpointUrl: probe.endpointUrl,
        serverName: probe.serverName || 'PixelMap Studio MCP',
        sessionId: probe.sessionId,
        discoveredTools: probe.tools ?? [],
        lastTestedAt: now,
        lastTestStatus: 'ok',
        lastTestMessage: probe.detail,
      })
      setDraftMcp(saved)
      onMcpConfigChange?.(saved)
      setMcpNotice({
        kind: 'ok',
        text: `Connected to ${saved.serverName || 'Local MCP HTTP'} (${saved.discoveredTools.length} tool${saved.discoveredTools.length === 1 ? '' : 's'}).`,
      })
      return
    }

    const fallbackModel = probe.id === 'lm-studio' ? 'local-model' : 'llama3.1'
    const saved = saveAiProviderConfig({
      ...draftAi,
      providerId: 'ollama',
      enabled: true,
      apiKey: draftAi.providerId === 'ollama' ? draftAi.apiKey : '',
      baseUrl: probe.endpointUrl,
      model: probe.recommendedModel || fallbackModel,
      lastTestedAt: now,
      lastTestStatus: 'ok',
      lastTestMessage: probe.detail,
    })
    setDraftAi(saved)
    onAiConfigChange?.(saved)
    setAiNotice({
      kind: 'ok',
      text: `Connected to ${probe.label} using model "${saved.model}".`,
    })
  }

  function handleExportProfileJson() {
    if (typeof document === 'undefined') return
    const payload = JSON.stringify({ schemaVersion: 1, exportedAt: new Date().toISOString(), studioProfile: draftProfile }, null, 2)
    const blob = new Blob([payload], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'pixelmap-studio-profile.json'
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div
      className="account-drawer-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <aside
        className="account-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-title"
      >
        <div className="account-drawer-header">
          <div className="account-identity-summary">
            <span className="account-avatar-badge" aria-hidden="true">{initials}</span>
            <div>
              <p className="app-kicker">Local account · Optional connection</p>
              <h2 id="account-title">Account and AI access</h2>
            </div>
          </div>
          <div className="account-drawer-header-actions" ref={aboutRef}>
            <button
              type="button"
              className="account-about-btn"
              aria-label="About PixelMap Studio"
              aria-expanded={showAbout}
              aria-haspopup="dialog"
              onClick={() => setShowAbout((open) => !open)}
            >
              !
            </button>
            <button
              type="button"
              className="account-drawer-close"
              onClick={onClose}
              aria-label="Close account panel"
            >
              ×
            </button>
            {showAbout && (
              <div className="account-about-popover" role="dialog" aria-label="About PixelMap Studio">
                <p className="account-about-kicker">About</p>
                <strong className="account-about-name">PixelMap Studio</strong>
                <dl className="account-about-facts">
                  <div>
                    <dt>Version</dt>
                    <dd>{PIXELMAP_APP_VERSION}</dd>
                  </div>
                  <div>
                    <dt>Creator</dt>
                    <dd>SHARUNJOSEPH</dd>
                  </div>
                  <div>
                    <dt>Source</dt>
                    <dd>
                      <a href="https://github.com/SHARUNJOSEPH/pixelmap-studio" target="_blank" rel="noreferrer">
                        SHARUNJOSEPH/pixelmap-studio
                      </a>
                    </dd>
                  </div>
                </dl>
                <p className="account-about-note">Local-first LED planning workspace. Projects stay on this device.</p>
              </div>
            )}
          </div>
        </div>

        <div className="account-status-banner">
          <p className={`account-status${aiStatus.isConnected ? ' is-connected' : ''}`}>
            <span aria-hidden="true">●</span>
            {aiStatus.isConnected ? `Connected to ${aiStatus.providerLabel}` : 'Offline mode is active'}
          </p>
          <p className="ai-safety-note" style={{ margin: 0 }}>
            PixelMap Studio works without an account. Your projects stay on this device, and no AI provider or MCP connection is contacted unless you explicitly connect one.
          </p>
          <div className="account-chip-row">
            <span className="account-meta-chip">Local workspace <strong>Active</strong></span>
            <span className="account-meta-chip">AI provider <strong>{aiStatus.providerLabel}</strong></span>
            <span className="account-meta-chip">MCP tools <strong>{mcpStatus.shortLabel}</strong></span>
          </div>
        </div>

        <div className="account-tabs" role="tablist" aria-label="Account sections">
          <button
            type="button"
            role="tab"
            className="account-tab-btn"
            aria-selected={tab === 'profile'}
            onClick={() => setTab('profile')}
          >
            Studio Profile
          </button>
          <button
            type="button"
            role="tab"
            className="account-tab-btn"
            aria-selected={tab === 'ai'}
            onClick={() => setTab('ai')}
          >
            AI Provider
          </button>
          <button
            type="button"
            role="tab"
            className="account-tab-btn"
            aria-selected={tab === 'workspace'}
            onClick={() => setTab('workspace')}
          >
            Workspace
          </button>
        </div>

        <div className="account-drawer-body">
          {tab === 'profile' && (
            <>
              <section className="account-card" aria-label="Engineer and studio identity">
                <div className="account-card-head">
                  <h3>Designer &amp; Operator Identity</h3>
                </div>
                <div className="account-field-grid">
                  <label className="account-field">
                    <span>Display Name</span>
                    <input
                      type="text"
                      placeholder="e.g. Alex Morgan"
                      value={draftProfile.displayName}
                      onChange={(e) => updateProfileField('displayName', e.target.value)}
                    />
                  </label>
                  <label className="account-field">
                    <span>Role / Title</span>
                    <input
                      type="text"
                      value={draftProfile.role}
                      onChange={(e) => updateProfileField('role', e.target.value)}
                    />
                  </label>
                  <label className="account-field">
                    <span>Title Block · Drawn By</span>
                    <input
                      type="text"
                      placeholder="Auto-fills Document Drawn By"
                      value={draftProfile.drawnBy}
                      onChange={(e) => updateProfileField('drawnBy', e.target.value)}
                    />
                  </label>
                  <label className="account-field">
                    <span>Title Block · Designer</span>
                    <input
                      type="text"
                      placeholder="Auto-fills Document Designer"
                      value={draftProfile.designer}
                      onChange={(e) => updateProfileField('designer', e.target.value)}
                    />
                  </label>
                  <label className="account-field">
                    <span>Default Sales Contact</span>
                    <input
                      type="text"
                      value={draftProfile.sales}
                      onChange={(e) => updateProfileField('sales', e.target.value)}
                    />
                  </label>
                  <label className="account-field">
                    <span>Contact / Validation Email</span>
                    <input
                      type="email"
                      placeholder="name@company.com"
                      value={draftProfile.email}
                      onChange={(e) => handleEmailChange(e.target.value)}
                    />
                  </label>
                </div>

                <div className="account-field-grid">
                  <label className="account-field">
                    <span>Default PixelMap Unit</span>
                    <select
                      value={draftProfile.defaultLengthUnit}
                      onChange={(e) => updateProfileField('defaultLengthUnit', e.target.value as LengthUnit)}
                    >
                      <option value="meter">Meters (m)</option>
                      <option value="cm">Centimeters (cm)</option>
                      <option value="mm">Millimeters (mm)</option>
                      <option value="feet">Feet (ft)</option>
                    </select>
                  </label>
                  <label className="account-field">
                    <span>Title Block · Unit Label</span>
                    <input
                      type="text"
                      value={draftProfile.titleBlockUnit}
                      onChange={(e) => updateProfileField('titleBlockUnit', e.target.value)}
                    />
                  </label>
                </div>
              </section>

              <section className="account-card" aria-label="Studio branding defaults">
                <div className="account-card-head">
                  <h3>Company Branding &amp; CAD Defaults</h3>
                </div>

                {isMediaProEmail(draftProfile.email) ? (
                  <div
                    className="account-preset-pills"
                    role="group"
                    aria-label="Studio branding preset"
                    style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}
                  >
                    <button
                      type="button"
                      className="account-pill-btn"
                      aria-pressed={draftProfile.brandingPreset === 'custom'}
                      onClick={() => handleSelectBrandingPreset('custom')}
                    >
                      Custom
                    </button>
                    <button
                      type="button"
                      className="account-pill-btn"
                      aria-pressed={draftProfile.brandingPreset === 'mediapro'}
                      onClick={() => handleSelectBrandingPreset('mediapro')}
                    >
                      mediaPro Preset
                    </button>
                  </div>
                ) : (
                  <p className="style-hint">
                    Custom company profile — left blank by default so unedited company details never appear on CAD drawings.
                  </p>
                )}

                <div className="account-logo-row">
                  {draftProfile.logoDataUrl && (
                    <img src={draftProfile.logoDataUrl} alt="Studio logo" className="account-logo-thumb" />
                  )}
                  <button
                    type="button"
                    className="account-btn-secondary"
                    onClick={() => logoInputRef.current?.click()}
                  >
                    {draftProfile.logoDataUrl ? 'Replace logo' : 'Upload logo'}
                  </button>
                  {draftProfile.logoDataUrl && (
                    <button
                      type="button"
                      className="account-btn-danger"
                      onClick={() => updateProfileField('logoDataUrl', undefined)}
                    >
                      Remove logo
                    </button>
                  )}
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    className="visually-hidden"
                    aria-label="Upload studio logo"
                    onChange={handleLogoUpload}
                  />
                </div>

                <div className="account-field-grid">
                  <label className="account-field">
                    <span>Company Name</span>
                    <input
                      type="text"
                      placeholder="Your company or studio name"
                      value={draftProfile.companyName}
                      onChange={(e) => {
                        setDraftProfile((cur) => ({ ...cur, brandingPreset: 'custom', companyName: e.target.value }))
                        setProfileNotice(undefined)
                      }}
                    />
                  </label>
                  <label className="account-field">
                    <span>Company Subtitle</span>
                    <input
                      type="text"
                      placeholder="Division or tagline (optional)"
                      value={draftProfile.companySubtitle}
                      onChange={(e) => {
                        setDraftProfile((cur) => ({ ...cur, brandingPreset: 'custom', companySubtitle: e.target.value }))
                        setProfileNotice(undefined)
                      }}
                    />
                  </label>
                </div>

                <label className="account-field">
                  <span>Address &amp; Contact Lines (one per line)</span>
                  <textarea
                    rows={3}
                    placeholder={'Street / City / Country\nPhone · Email · Website'}
                    value={draftProfile.addressLines.join('\n')}
                    onChange={(e) => {
                      setDraftProfile((cur) => ({
                        ...cur,
                        brandingPreset: 'custom',
                        addressLines: e.target.value.split('\n'),
                      }))
                      setProfileNotice(undefined)
                    }}
                  />
                </label>

                {profileNotice && (
                  <p className={`account-notice${profileNotice.kind === 'error' ? ' is-error' : ''}`} role="status">
                    {profileNotice.text}
                  </p>
                )}

                <div className="account-btn-row">
                  <button type="button" className="account-btn-primary" onClick={handleSaveStudioProfile}>
                    Save Studio Profile
                  </button>
                  {activeProject && onApplyProfileToProject && (
                    <button
                      type="button"
                      className="account-btn-secondary"
                      disabled={applyingProject}
                      onClick={handleApplyToProject}
                    >
                      {applyingProject ? 'Applying…' : 'Apply to Open Project Docs'}
                    </button>
                  )}
                </div>
              </section>
            </>
          )}

          {tab === 'ai' && (
            <>
              <section className="account-card" aria-label="Local AI and MCP discovery">
                <div className="account-card-head">
                  <h3>Local AI &amp; MCP Discovery</h3>
                  <button
                    type="button"
                    className="account-btn-secondary"
                    disabled={scanningLocal}
                    onClick={() => void handleScanLocalServices()}
                  >
                    {scanningLocal ? 'Scanning…' : 'Scan Local AI & MCP'}
                  </button>
                </div>
                <p className="ai-safety-note" style={{ margin: 0 }}>
                  On-demand only — localhost ports are never probed automatically on startup. Click Scan to check Ollama (:11434), LM Studio (:1234), and PixelMap Local MCP (:3001).
                </p>

                {scanSummary && (
                  <div className="account-scan-list">
                    {[scanSummary.ollama, scanSummary.lmStudio, scanSummary.localMcp].map((probe) => (
                      <div key={probe.id} className="account-scan-row" data-scan-target={probe.id}>
                        <div className="account-scan-meta">
                          <div className="account-scan-title-row">
                            <strong>{probe.label}</strong>
                            <span
                              className={`account-scan-badge${probe.status === 'found' ? ' is-found' : ' is-unavailable'}`}
                            >
                              {probe.status === 'found' ? 'Found' : 'Not detected'}
                            </span>
                          </div>
                          <small>{probe.detail}</small>
                        </div>
                        {probe.status === 'found' && (
                          <button
                            type="button"
                            className="account-btn-primary"
                            onClick={() => handleConnectLocalProbe(probe)}
                          >
                            Connect
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="account-card" aria-label="AI provider selection">
                <div className="account-card-head">
                  <h3>Connected AI Provider</h3>
                  <span className="confidence">{aiStatus.isConnected ? 'Connected' : 'Offline'}</span>
                </div>
                <p className="ai-safety-note" style={{ margin: 0 }}>
                  API keys stay strictly in local browser/app storage and are never saved inside `.pixl.json` project exports.
                </p>

                <div className="account-provider-list" role="group" aria-label="Select AI provider">
                  {AI_PROVIDER_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className="account-provider-card"
                      aria-pressed={draftAi.providerId === preset.id}
                      onClick={() => handleSelectProvider(preset.id)}
                    >
                      <div>
                        <strong>{preset.label}</strong>
                        <small>{preset.description}</small>
                      </div>
                      <span className="confidence">
                        {draftAi.providerId === preset.id
                          ? draftAi.enabled && preset.id !== 'offline-local'
                            ? 'Enabled'
                            : 'Selected'
                          : preset.requiresApiKey
                            ? 'BYOK'
                            : 'Local'}
                      </span>
                    </button>
                  ))}
                </div>

                {draftAi.providerId !== 'offline-local' ? (
                  <>
                    <label className="account-field">
                      <span>{activePreset.requiresApiKey ? `${activePreset.shortLabel} API Key` : 'Bearer Token (Optional)'}</span>
                      <div className="account-key-row">
                        <input
                          type={showKey ? 'text' : 'password'}
                          autoComplete="off"
                          placeholder={activePreset.requiresApiKey ? 'Paste your API key...' : 'Optional local server token'}
                          value={draftAi.apiKey}
                          onChange={(e) => setDraftAi((cur) => ({ ...cur, apiKey: e.target.value }))}
                        />
                        <button
                          type="button"
                          className="account-btn-secondary"
                          onClick={() => setShowKey((s) => !s)}
                        >
                          {showKey ? 'Hide' : 'Show'}
                        </button>
                      </div>
                    </label>

                    <div className="account-field-grid">
                      <label className="account-field">
                        <span>Model</span>
                        <input
                          type="text"
                          value={draftAi.model}
                          onChange={(e) => setDraftAi((cur) => ({ ...cur, model: e.target.value }))}
                        />
                      </label>
                      <label className="account-field">
                        <span>Endpoint Base URL</span>
                        <input
                          type="url"
                          value={draftAi.baseUrl}
                          onChange={(e) => setDraftAi((cur) => ({ ...cur, baseUrl: e.target.value }))}
                        />
                      </label>
                    </div>

                    <div className="account-chip-row" aria-label="Suggested model presets">
                      {activePreset.suggestedModels.map((modelName) => (
                        <button
                          key={modelName}
                          type="button"
                          className="account-pill-btn"
                          aria-pressed={draftAi.model === modelName}
                          onClick={() => setDraftAi((cur) => ({ ...cur, model: modelName }))}
                        >
                          {modelName}
                        </button>
                      ))}
                    </div>

                    {aiNotice && (
                      <p className={`account-notice${aiNotice.kind === 'error' ? ' is-error' : ''}`} role="status">
                        {aiNotice.text}
                      </p>
                    )}

                    <div className="account-btn-row">
                      <button
                        type="button"
                        className="account-btn-primary"
                        onClick={() => handleSaveAi(true)}
                      >
                        Save &amp; Connect
                      </button>
                      <button
                        type="button"
                        className="account-btn-secondary"
                        disabled={testingAi}
                        onClick={handleTestAiConnection}
                      >
                        {testingAi ? 'Testing…' : 'Test Connection'}
                      </button>
                      {draftAi.enabled && (
                        <button
                          type="button"
                          className="account-btn-secondary"
                          onClick={() => handleSaveAi(false)}
                        >
                          Disconnect
                        </button>
                      )}
                      {draftAi.apiKey.trim() && (
                        <button
                          type="button"
                          className="account-btn-danger"
                          onClick={handleClearAiCredentials}
                        >
                          Clear Key
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    {aiNotice && <p className="account-notice" role="status">{aiNotice.text}</p>}
                    <div className="account-btn-row">
                      <button
                        type="button"
                        className="account-btn-primary"
                        onClick={() => handleSaveAi(false)}
                      >
                        Keep Offline Mode
                      </button>
                    </div>
                  </>
                )}
              </section>

              <section className="account-card" aria-label="MCP tools safety boundary">
                <div className="account-card-head">
                  <h3>MCP Tools</h3>
                  <span className={`confidence${mcpStatus.isConnected ? ' is-active-badge' : ' unverified'}`}>
                    {mcpStatus.badgeLabel}
                  </span>
                </div>
                <p className="ai-safety-note" style={{ margin: 0 }}>
                  Once connected, MCP gets full tool access inside AI Assistant while keeping project edits behind a reviewable diff. MCP tokens stay strictly in local device storage and never enter `.pixl.json` exports.
                </p>

                <div className="account-provider-list" role="group" aria-label="Select MCP mode">
                  <button
                    type="button"
                    className="account-provider-card"
                    aria-pressed={draftMcp.mode === 'off'}
                    onClick={() => handleSelectMcpMode('off')}
                  >
                    <div>
                      <strong>Disabled (Offline Default)</strong>
                      <small>No external MCP endpoint is contacted and no automated tools run.</small>
                    </div>
                    <span className="confidence">{draftMcp.mode === 'off' ? 'Selected' : 'Off'}</span>
                  </button>
                  <button
                    type="button"
                    className="account-provider-card"
                    aria-pressed={draftMcp.mode === 'local-tools'}
                    onClick={() => handleSelectMcpMode('local-tools')}
                  >
                    <div>
                      <strong>Studio Local Tools</strong>
                      <small>Full access to all 5 built-in LED audit, processor port, document, and diff tools.</small>
                    </div>
                    <span className="confidence">
                      {draftMcp.mode === 'local-tools' ? (draftMcp.enabled ? 'Enabled' : 'Selected') : 'Local'}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="account-provider-card"
                    aria-pressed={draftMcp.mode === 'http'}
                    onClick={() => handleSelectMcpMode('http')}
                  >
                    <div>
                      <strong>External MCP Server (HTTP)</strong>
                      <small>Connects via Streamable HTTP (`initialize`, `tools/list`, `tools/call`) with full server tool access.</small>
                    </div>
                    <span className="confidence">
                      {draftMcp.mode === 'http' ? (draftMcp.enabled ? 'Enabled' : 'Selected') : 'HTTP'}
                    </span>
                  </button>
                </div>

                {draftMcp.mode === 'local-tools' && (
                  <p className="style-hint">
                    Full local access included: LED system &amp; power audit, processor port check, CAD document audit, screen label normalization, and chain balancing.
                  </p>
                )}

                {draftMcp.mode === 'http' && draftMcp.discoveredTools.length > 0 && (
                  <p className="style-hint">
                    Discovered {draftMcp.discoveredTools.length} server tool{draftMcp.discoveredTools.length === 1 ? '' : 's'}:{' '}
                    {draftMcp.discoveredTools.map((t) => t.id).join(', ')}
                  </p>
                )}

                {draftMcp.mode === 'http' && (
                  <>
                    <div className="account-field-grid">
                      <label className="account-field">
                        <span>MCP Server Name</span>
                        <input
                          type="text"
                          placeholder="e.g. Local LED MCP"
                          value={draftMcp.serverName}
                          onChange={(e) => setDraftMcp((cur) => ({ ...cur, serverName: e.target.value }))}
                        />
                      </label>
                      <label className="account-field">
                        <span>MCP Endpoint URL</span>
                        <input
                          type="url"
                          placeholder="http://localhost:3001/mcp"
                          value={draftMcp.endpointUrl}
                          onChange={(e) => setDraftMcp((cur) => ({ ...cur, endpointUrl: e.target.value }))}
                        />
                      </label>
                    </div>

                    <label className="account-field">
                      <span>MCP Bearer Token (Optional)</span>
                      <div className="account-key-row">
                        <input
                          type={showMcpToken ? 'text' : 'password'}
                          autoComplete="off"
                          placeholder="Optional bearer token..."
                          value={draftMcp.authToken}
                          onChange={(e) => setDraftMcp((cur) => ({ ...cur, authToken: e.target.value }))}
                        />
                        <button
                          type="button"
                          className="account-btn-secondary"
                          onClick={() => setShowMcpToken((s) => !s)}
                        >
                          {showMcpToken ? 'Hide' : 'Show'}
                        </button>
                      </div>
                    </label>
                  </>
                )}

                {mcpNotice && (
                  <p className={`account-notice${mcpNotice.kind === 'error' ? ' is-error' : ''}`} role="status">
                    {mcpNotice.text}
                  </p>
                )}

                <div className="account-btn-row">
                  {draftMcp.mode === 'off' ? (
                    <button
                      type="button"
                      className="account-btn-primary"
                      onClick={() => handleSaveMcp(false)}
                    >
                      Keep MCP Disabled
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="account-btn-primary"
                        onClick={() => handleSaveMcp(true)}
                      >
                        Save &amp; Enable MCP
                      </button>
                      {draftMcp.mode === 'http' && (
                        <button
                          type="button"
                          className="account-btn-secondary"
                          disabled={testingMcp}
                          onClick={handleTestAndDiscoverMcp}
                        >
                          {testingMcp ? 'Discovering…' : 'Test & Discover Tools'}
                        </button>
                      )}
                      {draftMcp.enabled && (
                        <button
                          type="button"
                          className="account-btn-secondary"
                          onClick={() => handleSaveMcp(false)}
                        >
                          Disconnect MCP
                        </button>
                      )}
                      {(draftMcp.endpointUrl.trim() || draftMcp.authToken.trim() || draftMcp.discoveredTools.length > 0 || draftMcp.enabled) && (
                        <button
                          type="button"
                          className="account-btn-danger"
                          onClick={handleClearMcp}
                        >
                          Clear MCP
                        </button>
                      )}
                    </>
                  )}
                </div>
              </section>

              <ExternalConnectSection
                ollamaDetected={scanSummary?.ollama.status === 'found'}
                activeProjectName={activeProject?.project.metadata.name}
              />
            </>
          )}

          {tab === 'workspace' && (
            <section className="account-card" aria-label="Local workspace storage and credentials">
              <div className="account-card-head">
                <h3>Local-First Storage &amp; Privacy</h3>
                <span className="confidence">Active</span>
              </div>
              <p style={{ margin: 0, fontSize: 12.5, color: '#b5c9ce', lineHeight: 1.45 }}>
                All project files, PixelMaps, masks, 3D stages, and CAD packs remain locally on this device (`IndexedDB` / `localStorage`).
              </p>

              <div className="account-diagnostics-grid">
                <div className="account-stat-box">
                  <span>Saved Screen Lists</span>
                  <strong>{diagnostics.sentScreenKeys} project sets</strong>
                </div>
                <div className="account-stat-box">
                  <span>Saved Wiring Diagrams</span>
                  <strong>{diagnostics.advancedWiringKeys} project sets</strong>
                </div>
                <div className="account-stat-box">
                  <span>Saved Mask Sets</span>
                  <strong>{diagnostics.maskSessionKeys} project sets</strong>
                </div>
                <div className="account-stat-box">
                  <span>Saved AI Credential</span>
                  <strong>{diagnostics.hasAiCredentials ? maskApiKey(draftAi.apiKey) : 'None saved'}</strong>
                </div>
                <div className="account-stat-box">
                  <span>MCP Tool Access</span>
                  <strong>{mcpStatus.shortLabel}</strong>
                </div>
                <div className="account-stat-box">
                  <span>Saved MCP Token</span>
                  <strong>{diagnostics.hasMcpCredentials ? maskApiKey(draftMcp.authToken) : 'None saved'}</strong>
                </div>
              </div>

              {profileNotice && (
                <p className={`account-notice${profileNotice.kind === 'error' ? ' is-error' : ''}`} role="status">
                  {profileNotice.text}
                </p>
              )}

              <div className="account-btn-row">
                <button type="button" className="account-btn-secondary" onClick={handleExportProfileJson}>
                  Export Studio Profile JSON
                </button>
                <button
                  type="button"
                  className="account-btn-danger"
                  onClick={() => {
                    const reset = resetStudioProfile()
                    setDraftProfile(reset)
                    onStudioProfileChange?.(reset)
                    setProfileNotice({ kind: 'ok', text: 'Studio profile reset to factory defaults.' })
                  }}
                >
                  Reset Studio Profile
                </button>
                <button
                  type="button"
                  className="account-btn-danger"
                  disabled={!diagnostics.hasAiCredentials && !draftAi.enabled}
                  onClick={handleClearAiCredentials}
                >
                  Clear AI Key &amp; Disconnect
                </button>
                <button
                  type="button"
                  className="account-btn-danger"
                  disabled={!diagnostics.hasMcpCredentials && !draftMcp.enabled && !draftMcp.endpointUrl.trim()}
                  onClick={handleClearMcp}
                >
                  Clear MCP Config
                </button>
              </div>
            </section>
          )}
        </div>
      </aside>
    </div>
  )
}

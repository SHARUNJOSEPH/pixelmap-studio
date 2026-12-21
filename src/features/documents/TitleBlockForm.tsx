import { useRef, useState } from 'react'
import {
  applyBrandingPreset,
  hasUnlockedMediaProBranding,
  saveStudioTitleBlockDefaults,
  type BrandingPreset,
  type TitleBlockConfig,
} from '../../domain/documents/drawing-pack'
import { readImageFileAsDataUrl } from './document-asset-helpers'

type Props = {
  titleBlock: TitleBlockConfig
  studioEmail?: string
  highlighted?: boolean
  onChange: (next: TitleBlockConfig) => void
}

export function TitleBlockForm({ titleBlock, studioEmail, highlighted, onChange }: Props) {
  const logoInputRef = useRef<HTMLInputElement>(null)
  const [defaultSavedNote, setDefaultSavedNote] = useState<string | undefined>()
  const canUseMediaPro = hasUnlockedMediaProBranding(studioEmail)

  function updateField<K extends keyof TitleBlockConfig>(key: K, value: TitleBlockConfig[K]) {
    setDefaultSavedNote(undefined)
    onChange({ ...titleBlock, [key]: value })
  }

  function handlePresetSelect(preset: BrandingPreset) {
    setDefaultSavedNote(undefined)
    onChange(applyBrandingPreset(titleBlock, preset, canUseMediaPro))
  }

  async function handleLogoUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    try {
      const dataUrl = await readImageFileAsDataUrl(file)
      onChange({ ...titleBlock, brandingPreset: 'custom', logoDataUrl: dataUrl })
    } catch {
      // Ignore unreadable file
    }
  }

  function handleSaveDefaults() {
    saveStudioTitleBlockDefaults(titleBlock)
    setDefaultSavedNote('Saved as default for new projects')
  }

  return (
    <div className="doc-card-stack">
      <section className={`doc-card${highlighted ? ' is-highlighted' : ''}`} aria-label="Shared drawing metadata">
        <div className="doc-card-head">
          <h3>Project Title Block</h3>
          <span className="doc-status-pill">Applies to all pages</span>
        </div>

        <div className="doc-field-grid">
          <label className="doc-field">
            <span>Job No</span>
            <input type="text" value={titleBlock.jobNo} onChange={(e) => updateField('jobNo', e.target.value)} />
          </label>
          <label className="doc-field">
            <span>Project name</span>
            <input type="text" value={titleBlock.projectName} onChange={(e) => updateField('projectName', e.target.value)} />
          </label>
          <label className="doc-field">
            <span>Project Date</span>
            <input type="text" value={titleBlock.projectDate} onChange={(e) => updateField('projectDate', e.target.value)} placeholder="DD/MM/YYYY" />
          </label>
          <label className="doc-field">
            <span>Venue</span>
            <input type="text" value={titleBlock.venue} onChange={(e) => updateField('venue', e.target.value)} />
          </label>
          <label className="doc-field">
            <span>Sales</span>
            <input type="text" value={titleBlock.sales} onChange={(e) => updateField('sales', e.target.value)} />
          </label>
          <label className="doc-field">
            <span>Client</span>
            <input type="text" value={titleBlock.client} onChange={(e) => updateField('client', e.target.value)} />
          </label>
          <label className="doc-field">
            <span>Default Sheet Title</span>
            <input type="text" value={titleBlock.defaultSheetTitle} onChange={(e) => updateField('defaultSheetTitle', e.target.value)} />
          </label>
          <label className="doc-field">
            <span>Issue Date</span>
            <input type="text" value={titleBlock.issueDate} onChange={(e) => updateField('issueDate', e.target.value)} />
          </label>
          <label className="doc-field">
            <span>Unit</span>
            <input type="text" value={titleBlock.unit} onChange={(e) => updateField('unit', e.target.value)} />
          </label>
          <label className="doc-field">
            <span>Drawn By</span>
            <input type="text" value={titleBlock.drawnBy} onChange={(e) => updateField('drawnBy', e.target.value)} />
          </label>
          <label className="doc-field">
            <span>Designer</span>
            <input type="text" value={titleBlock.designer} onChange={(e) => updateField('designer', e.target.value)} />
          </label>
          <label className="doc-field">
            <span>Version</span>
            <input type="text" value={titleBlock.version} onChange={(e) => updateField('version', e.target.value)} />
          </label>
        </div>

        <label className="doc-field">
          <span>File Name (also used for PDF export)</span>
          <input type="text" value={titleBlock.fileName} onChange={(e) => updateField('fileName', e.target.value)} />
        </label>
      </section>

      <section className={`doc-card${highlighted ? ' is-highlighted' : ''}`} aria-label="Company branding and legal notices">
        <div className="doc-card-head">
          <h3>Company Branding &amp; Notices</h3>
          <button type="button" className="doc-btn-small" onClick={handleSaveDefaults}>
            Save as default
          </button>
        </div>
        {defaultSavedNote && <span className="doc-status-pill is-saved">{defaultSavedNote}</span>}

        {canUseMediaPro ? (
          <div
            className="doc-preset-pills"
            role="group"
            aria-label="Branding template"
            style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}
          >
            <button
              type="button"
              className="doc-preset-pill"
              aria-pressed={titleBlock.brandingPreset === 'custom'}
              onClick={() => handlePresetSelect('custom')}
            >
              Custom
            </button>
            <button
              type="button"
              className="doc-preset-pill"
              aria-pressed={titleBlock.brandingPreset === 'mediapro'}
              onClick={() => handlePresetSelect('mediapro')}
            >
              mediaPro Preset
            </button>
          </div>
        ) : (
          <p className="style-hint">
            Custom company profile — enter your company name, subtitle, and notices below (left blank by default).
          </p>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <button type="button" className="doc-btn-small" onClick={() => logoInputRef.current?.click()}>
            {titleBlock.logoDataUrl ? 'Replace logo' : 'Upload logo'}
          </button>
          {titleBlock.logoDataUrl && (
            <button
              type="button"
              className="doc-btn-danger"
              onClick={() => onChange({ ...titleBlock, logoDataUrl: undefined })}
            >
              Remove logo
            </button>
          )}
          <input
            ref={logoInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            className="visually-hidden"
            aria-label="Upload title block logo"
            onChange={handleLogoUpload}
          />
        </div>

        <div className="doc-field-grid">
          <label className="doc-field">
            <span>Company Name</span>
            <input
              type="text"
              placeholder="Your company or studio name"
              value={titleBlock.companyName}
              onChange={(e) => onChange({ ...titleBlock, brandingPreset: 'custom', companyName: e.target.value })}
            />
          </label>
          <label className="doc-field">
            <span>Company Subtitle</span>
            <input
              type="text"
              placeholder="Division or tagline (optional)"
              value={titleBlock.companySubtitle}
              onChange={(e) => onChange({ ...titleBlock, brandingPreset: 'custom', companySubtitle: e.target.value })}
            />
          </label>
        </div>

        <label className="doc-field">
          <span>Address &amp; Contact Lines (one per line)</span>
          <textarea
            rows={4}
            placeholder={'Street / City / Country\nPhone · Email · Website'}
            value={titleBlock.addressLines.join('\n')}
            onChange={(e) =>
              onChange({
                ...titleBlock,
                brandingPreset: 'custom',
                addressLines: e.target.value.split('\n'),
              })
            }
          />
        </label>

        <label className="doc-field">
          <span>Copyright Notice</span>
          <textarea
            rows={3}
            placeholder="Optional copyright or confidentiality notice"
            value={titleBlock.copyrightText}
            onChange={(e) => onChange({ ...titleBlock, brandingPreset: 'custom', copyrightText: e.target.value })}
          />
        </label>

        <label className="doc-field">
          <span>Engineering Notification</span>
          <textarea
            rows={4}
            placeholder="Optional rigging, electrical, or site verification notice"
            value={titleBlock.notificationText}
            onChange={(e) => onChange({ ...titleBlock, brandingPreset: 'custom', notificationText: e.target.value })}
          />
        </label>
      </section>
    </div>
  )
}

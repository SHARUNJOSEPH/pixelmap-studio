import { useState } from 'react'
import {
  PIXEL_MAP_COLOR_PROFILES,
  deriveCompanionTileColor,
  type NumberingFormat,
  type NumberingPosition,
  type PixelMapAppearance,
  type PixelMapColorProfile,
} from './pixel-map-appearance'
export type { DrawingToolSettings } from './PixelMapTopologyTools'

type AccordionSection = 'effects' | 'colors' | 'text'

type PixelMapStylePanelProps = {
  appearance: PixelMapAppearance
  onChange: (next: PixelMapAppearance) => void
  maxWidthPx: number
  maxHeightPx: number
}

export function PixelMapStylePanel({
  appearance,
  onChange,
  maxWidthPx,
  maxHeightPx,
}: PixelMapStylePanelProps) {
  const [openSection, setOpenSection] = useState<AccordionSection | null>(null)
  const toggleSection = (section: AccordionSection) => setOpenSection((current) => (current === section ? null : section))
  const patch = (partial: Partial<PixelMapAppearance>) => onChange({ ...appearance, ...partial })

  function setColor1(color1: string) {
    if (appearance.isColor2Brighter) {
      patch({ color1, color2: deriveCompanionTileColor(color1) })
    } else {
      patch({ color1 })
    }
  }

  function applyColorProfile(profile: PixelMapColorProfile) {
    patch({
      color1: profile.color1,
      color2: profile.color2,
      isColor2Brighter: false,
      outlineColor: profile.outlineColor,
      numberingColor: profile.numberingColor,
      circleEffectColor: profile.guideColor,
      crossLineColor: profile.guideColor,
    })
  }

  return (
    <aside className="pixel-map-style-panel" aria-label="PixelMap appearance tools">
      <div className="style-accordion-item">
        <button type="button" className="style-accordion-header" aria-expanded={openSection === 'effects'} onClick={() => toggleSection('effects')}>
          <span>Effects Menu</span>
          <span aria-hidden="true">{openSection === 'effects' ? '−' : '+'}</span>
        </button>
        {openSection === 'effects' && (
          <div className="style-accordion-body">
            <div className="style-group">
              <div className="style-row-head">
                <strong>Outline Effects</strong>
                <button type="button" className={appearance.outlineEnabled ? 'toggle-pill is-on' : 'toggle-pill'} onClick={() => patch({ outlineEnabled: !appearance.outlineEnabled })}>{appearance.outlineEnabled ? 'On' : 'Off'}</button>
              </div>
              <div className="style-two-col">
                <label>Color<input type="color" value={appearance.outlineColor} onChange={(event) => patch({ outlineColor: event.target.value })} /></label>
                <label>Size (px)<input type="number" min="1" value={appearance.outlineSize} onChange={(event) => patch({ outlineSize: Math.max(1, Number(event.target.value) || 1) })} /></label>
              </div>
            </div>

            <div className="style-group">
              <div className="style-row-head">
                <strong>Raster Effects</strong>
                <button type="button" className={appearance.rasterEnabled ? 'toggle-pill is-on' : 'toggle-pill'} onClick={() => patch({ rasterEnabled: !appearance.rasterEnabled })}>{appearance.rasterEnabled ? 'On' : 'Off'}</button>
              </div>
              <div className="style-two-col">
                <label>Color<input type="color" value={appearance.rasterColor} onChange={(event) => patch({ rasterColor: event.target.value })} /></label>
                <label>Size (px)<input type="number" min="1" value={appearance.rasterSize} onChange={(event) => patch({ rasterSize: Math.max(1, Number(event.target.value) || 1) })} /></label>
              </div>
            </div>

            <div className="style-group">
              <div className="style-row-head">
                <strong>Circle Effect</strong>
                <button type="button" className={appearance.circleEffectEnabled ? 'toggle-pill is-on' : 'toggle-pill'} onClick={() => patch({ circleEffectEnabled: !appearance.circleEffectEnabled })}>{appearance.circleEffectEnabled ? 'On' : 'Off'}</button>
              </div>
              <div className="style-two-col">
                <label>Color<input type="color" value={appearance.circleEffectColor} onChange={(event) => patch({ circleEffectColor: event.target.value })} /></label>
                <label>Thickness (px)<input type="number" min="1" value={appearance.circleEffectThickness} onChange={(event) => patch({ circleEffectThickness: Math.max(1, Number(event.target.value) || 1) })} /></label>
              </div>
              <label>Radius (px): {appearance.circleEffectSize}<input type="range" min="1" max={Math.max(1000, Math.round(Math.max(maxWidthPx, maxHeightPx) / 2))} value={appearance.circleEffectSize} onChange={(event) => patch({ circleEffectSize: Number(event.target.value) })} /></label>
            </div>

            <div className="style-group">
              <div className="style-row-head">
                <strong>Cross Line Effect</strong>
                <button type="button" className={appearance.crossLineEffectEnabled ? 'toggle-pill is-on' : 'toggle-pill'} onClick={() => patch({ crossLineEffectEnabled: !appearance.crossLineEffectEnabled })}>{appearance.crossLineEffectEnabled ? 'On' : 'Off'}</button>
              </div>
              <div className="style-two-col">
                <label>Color<input type="color" value={appearance.crossLineColor} onChange={(event) => patch({ crossLineColor: event.target.value })} /></label>
                <label>Size (px)<input type="number" min="1" value={appearance.crossLineSize} onChange={(event) => patch({ crossLineSize: Math.max(1, Number(event.target.value) || 1) })} /></label>
              </div>
            </div>

            <div className="style-group style-two-col">
              <button type="button" className={appearance.invertColorsEnabled ? 'toggle-pill is-on' : 'toggle-pill'} onClick={() => patch({ invertColorsEnabled: !appearance.invertColorsEnabled })}>Invert: {appearance.invertColorsEnabled ? 'On' : 'Off'}</button>
              <button type="button" className={appearance.grayscaleEnabled ? 'toggle-pill is-on' : 'toggle-pill'} onClick={() => patch({ grayscaleEnabled: !appearance.grayscaleEnabled })}>Grayscale: {appearance.grayscaleEnabled ? 'On' : 'Off'}</button>
            </div>
          </div>
        )}
      </div>

      <div className="style-accordion-item">
        <button type="button" className="style-accordion-header" aria-expanded={openSection === 'colors'} onClick={() => toggleSection('colors')}>
          <span>Color Settings</span>
          <span aria-hidden="true">{openSection === 'colors' ? '−' : '+'}</span>
        </button>
        {openSection === 'colors' && (
          <div className="style-accordion-body">
            <div className="style-group">
              <label>Color Profile Presets</label>
              <div className="palette-grid" aria-label="Color palette">
                {PIXEL_MAP_COLOR_PROFILES.map((profile) => {
                  const isActive =
                    appearance.color1.toLowerCase() === profile.color1.toLowerCase() &&
                    (appearance.isColor2Brighter ? deriveCompanionTileColor(appearance.color1) : appearance.color2).toLowerCase() === profile.color2.toLowerCase()
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      className={isActive ? 'color-swatch is-active' : 'color-swatch'}
                      style={{ background: `linear-gradient(135deg, ${profile.color1} 52%, ${profile.color2} 52%)` }}
                      title={profile.name}
                      aria-label={`Select color profile ${profile.name} (${profile.color1})`}
                      onClick={() => applyColorProfile(profile)}
                    />
                  )
                })}
              </div>
              <label>Color 1 (Odd rows/panels)<input type="color" value={appearance.color1} onChange={(event) => setColor1(event.target.value)} /></label>
            </div>

            <div className="style-group">
              <label>Color 2 (Even rows/panels)<input type="color" disabled={appearance.isColor2Brighter} value={appearance.isColor2Brighter ? deriveCompanionTileColor(appearance.color1) : appearance.color2} onChange={(event) => patch({ color2: event.target.value })} /></label>
              <label className="style-checkbox">
                <input type="checkbox" checked={appearance.isColor2Brighter} onChange={(event) => {
                  const isColor2Brighter = event.target.checked
                  patch({ isColor2Brighter, color2: isColor2Brighter ? deriveCompanionTileColor(appearance.color1) : appearance.color2 })
                }} />
                <span>Auto companion Color 2</span>
              </label>
              <label className="style-checkbox">
                <input type="checkbox" checked={appearance.autoContrast !== false} onChange={(event) => patch({ autoContrast: event.target.checked })} />
                <span>Auto contrast labels &amp; lines</span>
              </label>
            </div>
          </div>
        )}
      </div>

      <div className="style-accordion-item">
        <button type="button" className="style-accordion-header" aria-expanded={openSection === 'text'} onClick={() => toggleSection('text')}>
          <span>Text &amp; Numbering Settings</span>
          <span aria-hidden="true">{openSection === 'text' ? '−' : '+'}</span>
        </button>
        {openSection === 'text' && (
          <div className="style-accordion-body">
            <div className="style-group">
              <div className="style-row-head">
                <strong>Custom Text</strong>
                <button type="button" className={appearance.customTextEnabled ? 'toggle-pill is-on' : 'toggle-pill'} onClick={() => patch({ customTextEnabled: !appearance.customTextEnabled })}>{appearance.customTextEnabled ? 'On' : 'Off'}</button>
              </div>
              <label>Text<input value={appearance.customText} onChange={(event) => patch({ customText: event.target.value })} /></label>
              <div className="style-two-col">
                <label>Size (px)<input type="number" min="6" value={appearance.customTextSize} onChange={(event) => patch({ customTextSize: Math.max(6, Number(event.target.value) || 6) })} /></label>
                <label>Color<input type="color" value={appearance.customTextColor} onChange={(event) => patch({ customTextColor: event.target.value })} /></label>
              </div>
              <div className="style-two-col">
                <label>Background<input type="color" value={appearance.customTextBgColor} onChange={(event) => patch({ customTextBgColor: event.target.value })} /></label>
                <button type="button" className={appearance.customTextBgEnabled ? 'toggle-pill is-on' : 'toggle-pill'} onClick={() => patch({ customTextBgEnabled: !appearance.customTextBgEnabled })}>{appearance.customTextBgEnabled ? 'BG On' : 'BG Off'}</button>
              </div>
              <label>Background Opacity: {appearance.customTextBgOpacity}%<input type="range" min="0" max="100" value={appearance.customTextBgOpacity} onChange={(event) => patch({ customTextBgOpacity: Number(event.target.value) })} /></label>
              <label>X Pos (px): {appearance.customTextX ?? Math.round(maxWidthPx / 2)}<input type="range" min="0" max={Math.max(100, maxWidthPx)} value={appearance.customTextX ?? Math.round(maxWidthPx / 2)} onChange={(event) => patch({ customTextX: Number(event.target.value) })} /></label>
              <label>Y Pos (px): {appearance.customTextY ?? Math.round(maxHeightPx / 2)}<input type="range" min="0" max={Math.max(100, maxHeightPx)} value={appearance.customTextY ?? Math.round(maxHeightPx / 2)} onChange={(event) => patch({ customTextY: Number(event.target.value) })} /></label>
            </div>

            <div className="style-group">
              <div className="style-row-head">
                <strong>Panel Numbering</strong>
                <button type="button" className={appearance.numberingEnabled ? 'toggle-pill is-on' : 'toggle-pill'} onClick={() => patch({ numberingEnabled: !appearance.numberingEnabled })}>{appearance.numberingEnabled ? 'On' : 'Off'}</button>
              </div>
              <label>Format<select value={appearance.numberingFormat} onChange={(event) => patch({ numberingFormat: event.target.value as NumberingFormat })}><option value="1,1">1,1</option><option value="1,A">1,A</option><option value="1,2,3,4">1,2,3,4</option></select></label>
              <label>Position<select value={appearance.numberingPosition} onChange={(event) => patch({ numberingPosition: event.target.value as NumberingPosition })}><option value="top-left">Top Left</option><option value="center">Center</option><option value="top-right">Top Right</option></select></label>
              <div className="style-two-col">
                <label>Size (px)<input type="number" min="6" value={appearance.numberingSize} onChange={(event) => patch({ numberingSize: Math.max(6, Number(event.target.value) || 6) })} /></label>
                <label>Color<input type="color" value={appearance.numberingColor} onChange={(event) => patch({ numberingColor: event.target.value })} /></label>
              </div>
            </div>

            <div className="style-group">
              <div className="style-row-head">
                <strong>Show Specification</strong>
                <button type="button" className={appearance.specificationEnabled ? 'toggle-pill is-on' : 'toggle-pill'} onClick={() => patch({ specificationEnabled: !appearance.specificationEnabled })}>{appearance.specificationEnabled ? 'On' : 'Off'}</button>
              </div>
              <button type="button" className="toggle-pill" onClick={() => patch({ specificationFormat: appearance.specificationFormat === 'single-line' ? 'multi-line' : 'single-line' })}>{appearance.specificationFormat === 'single-line' ? 'Single-line' : 'Multi-line'}</button>
              <label>One Line Text<input value={appearance.oneLineText} onChange={(event) => patch({ oneLineText: event.target.value })} placeholder="Optional label prefix" /></label>
              <div className="style-two-col">
                <label>Text Background<input type="color" value={appearance.specificationBgColor} onChange={(event) => patch({ specificationBgColor: event.target.value })} /></label>
                <button type="button" className={appearance.specificationBgEnabled ? 'toggle-pill is-on' : 'toggle-pill'} onClick={() => patch({ specificationBgEnabled: !appearance.specificationBgEnabled })}>{appearance.specificationBgEnabled ? 'BG On' : 'BG Off'}</button>
              </div>
              <div className="style-two-col">
                <label>Size (px)<input type="number" min="8" value={appearance.specificationSize} onChange={(event) => patch({ specificationSize: Math.max(8, Number(event.target.value) || 8) })} /></label>
                <label>Color<input type="color" value={appearance.specificationColor} onChange={(event) => patch({ specificationColor: event.target.value })} /></label>
              </div>
              <label>X Pos (px): {appearance.specificationX}<input type="range" min="0" max={Math.max(100, maxWidthPx)} value={appearance.specificationX} onChange={(event) => patch({ specificationX: Number(event.target.value) })} /></label>
              <label>Y Pos (px): {appearance.specificationY ?? Math.max(20, maxHeightPx - 10)}<input type="range" min="10" max={Math.max(100, maxHeightPx)} value={appearance.specificationY ?? Math.max(20, maxHeightPx - 10)} onChange={(event) => patch({ specificationY: Number(event.target.value) })} /></label>
            </div>
          </div>
        )}
      </div>

    </aside>
  )
}

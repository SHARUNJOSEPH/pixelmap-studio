import { useEffect, useRef, useState } from 'react'
import { calculateScreenAsync } from '../../domain/led/screen-calculation-async'
import type { ScreenCalculation } from '../../domain/led/screen-calculation'
import { buildProjectScreen, screenToBuilderInputs } from './screen-builder-model'
import type { ProjectScreen } from '../../domain/project/project-commands'
import { DEFAULT_PIXELS_BY_PITCH, ProductProfilePicker } from '../product-library/ProductProfilePicker'
import type { HardwareProfile } from '../../domain/led/profile-types'
import { measureNextFrame } from '../../infrastructure/platform/performance-monitor'
import { UNIT_SUFFIX, formatUnitValue, metersToUnit, unitToMeters, type LengthUnit } from '../pixel-map/pixel-map-appearance'

type ScreenInputs = {
  widthM: number
  heightM: number
  pitchMm: number
  cabinetWidthM: number
  cabinetHeightM: number
  cabinetPixelWidth: number
  cabinetPixelHeight: number
  roundingMode: 'round-up' | 'exact' | 'manual'
  manualCabinetColumns: number
  manualCabinetRows: number
}

const initialInputs: ScreenInputs = {
  widthM: 6,
  heightM: 3,
  pitchMm: 3.9,
  cabinetWidthM: 0.5,
  cabinetHeightM: 0.5,
  cabinetPixelWidth: 128,
  cabinetPixelHeight: 128,
  roundingMode: 'round-up',
  manualCabinetColumns: 12,
  manualCabinetRows: 6,
}

export function computeCabinetPixels(pitchMm: number, sizeMeters: number): number {
  const base500 = DEFAULT_PIXELS_BY_PITCH[String(pitchMm)] ?? Math.max(1, Math.round(500 / pitchMm))
  return Math.max(1, Math.round(base500 * (sizeMeters / 0.5)))
}

type ScreenBuilderProps = {
  projectId?: string
  projectName?: string
  screen?: ProjectScreen
  screenName?: string
  embedded?: boolean
  unit?: LengthUnit
  onUnitChange?: (unit: LengthUnit) => void
  onResetAll?: () => void
  onSave?: (screen: ReturnType<typeof buildProjectScreen>, profile?: HardwareProfile) => Promise<void>
  onDraftChange?: (screen: ReturnType<typeof buildProjectScreen>) => void
  onProfileSelect?: (profile: HardwareProfile) => void
  onCalculationChange?: (screen: ReturnType<typeof buildProjectScreen>, calculation: ScreenCalculation) => void
}

export function ScreenBuilder({
  screen,
  screenName: externalScreenName,
  embedded = false,
  unit: controlledUnit,
  onUnitChange,
  onResetAll,
  onSave,
  onDraftChange,
  onProfileSelect,
  onCalculationChange,
}: ScreenBuilderProps) {
  const [inputs, setInputs] = useState<ScreenInputs>(() => screen ? screenToBuilderInputs(screen) : initialInputs)
  const [localUnit, setLocalUnit] = useState<LengthUnit>(controlledUnit ?? 'meter')
  const [result, setResult] = useState<ScreenCalculation | null>(null)
  const [calculating, setCalculating] = useState(false)
  const [screenName, setScreenName] = useState(externalScreenName ?? screen?.name ?? 'Main wall')
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [selectedProfile, setSelectedProfile] = useState<HardwareProfile>()
  const hasEditedRef = useRef(false)
  const screenNameRef = useRef(screenName)
  const screenIdRef = useRef(screen?.id)
  const onCalculationChangeRef = useRef(onCalculationChange)
  const lastHydratedScreenRef = useRef<string | undefined>(screen ? JSON.stringify(screenToBuilderInputs(screen)) : undefined)

  useEffect(() => {
    screenNameRef.current = screenName
    screenIdRef.current = screen?.id
    onCalculationChangeRef.current = onCalculationChange
  })

  const activeUnit = controlledUnit ?? localUnit
  const unitLabel = UNIT_SUFFIX[activeUnit]
  const isPanelCountMode = inputs.roundingMode === 'manual'

  useEffect(() => {
    if (!screen) return
    const nextInputs = screenToBuilderInputs(screen)
    const serialized = JSON.stringify(nextInputs)
    if (serialized === lastHydratedScreenRef.current) return
    lastHydratedScreenRef.current = serialized
    setInputs(nextInputs)
    setScreenName(externalScreenName ?? screen.name)
    setSaveState('idle')
  }, [screen, externalScreenName])

  useEffect(() => {
    if (externalScreenName !== undefined) setScreenName(externalScreenName)
  }, [externalScreenName])

  function selectProfile(profile: HardwareProfile) {
    hasEditedRef.current = true
    setSelectedProfile(profile)
    onProfileSelect?.(profile)
  }

  useEffect(() => {
    let current = true
    setCalculating(true)
    calculateScreenAsync(inputs).then((next) => {
      if (current) {
        setResult(next)
        setCalculating(false)
        if (hasEditedRef.current) {
          onCalculationChangeRef.current?.(buildProjectScreen({ id: screenIdRef.current ?? 'screen-1', name: screenNameRef.current, ...inputs }, next), next)
        }
      }
    }).catch(() => current && setCalculating(false))
    return () => { current = false }
  }, [inputs])

  useEffect(() => {
    if (!result || !onDraftChange || !hasEditedRef.current) return
    onDraftChange(buildProjectScreen({ id: 'screen-draft', name: screenName, ...inputs }, result))
    // The parent owns debouncing and persistence; this effect never blocks input.
  }, [result, screenName, inputs])

  function update(field: keyof ScreenInputs, value: string) {
    const numeric = Number(value)
    if (Number.isFinite(numeric) && numeric > 0) {
      hasEditedRef.current = true
      measureNextFrame()
      if (field === 'pitchMm') {
        setInputs((previous) => ({
          ...previous,
          pitchMm: numeric,
          cabinetPixelWidth: computeCabinetPixels(numeric, previous.cabinetWidthM),
          cabinetPixelHeight: computeCabinetPixels(numeric, previous.cabinetHeightM),
        }))
        return
      }
      setInputs((previous) => ({ ...previous, [field]: numeric }))
    }
  }

  function updateLength(field: 'widthM' | 'heightM' | 'cabinetWidthM' | 'cabinetHeightM', value: string) {
    const numeric = Number(value)
    if (Number.isFinite(numeric) && numeric > 0) {
      hasEditedRef.current = true
      measureNextFrame()
      const meters = unitToMeters(numeric, activeUnit)
      setInputs((previous) => ({
        ...previous,
        [field]: meters,
        ...(field === 'cabinetWidthM' ? { cabinetPixelWidth: computeCabinetPixels(previous.pitchMm, meters) } : {}),
        ...(field === 'cabinetHeightM' ? { cabinetPixelHeight: computeCabinetPixels(previous.pitchMm, meters) } : {}),
      }))
    }
  }

  function changeUnit(nextUnit: LengthUnit) {
    setLocalUnit(nextUnit)
    onUnitChange?.(nextUnit)
  }

  function toggleSizingMode() {
    hasEditedRef.current = true
    setInputs((previous) => ({
      ...previous,
      roundingMode: previous.roundingMode === 'manual' ? 'round-up' : 'manual',
    }))
  }

  function applyPanelPreset(value: string) {
    if (!value) return
    const [w, h] = value.split(',').map(Number)
    if (w > 0 && h > 0) {
      hasEditedRef.current = true
      setInputs((previous) => ({
        ...previous,
        cabinetWidthM: w,
        cabinetHeightM: h,
        cabinetPixelWidth: computeCabinetPixels(previous.pitchMm, w),
        cabinetPixelHeight: computeCabinetPixels(previous.pitchMm, h),
      }))
    }
  }

  const presetKey = `${inputs.cabinetWidthM},${inputs.cabinetHeightM}`
  const activePreset = ['0.5,0.5', '0.5,1', '1,0.5', '1,1'].includes(presetKey) ? presetKey : ''

  function resetAll() {
    hasEditedRef.current = true
    setInputs(initialInputs)
    setSelectedProfile(undefined)
    setSaveState('idle')
    changeUnit('meter')
    onResetAll?.()
  }

  async function saveScreen() {
    if (!result || !onSave) return
    setSaveState('saving')
    try {
      await onSave(buildProjectScreen({ id: screen?.id ?? 'screen-1', name: screenName, ...inputs }, result), selectedProfile)
      setSaveState('saved')
    } catch {
      setSaveState('error')
    }
  }

  const formContent = (
    <div className="builder-grid">
      <form className="builder-form" onSubmit={(event) => event.preventDefault()}>
        <ProductProfilePicker
          pitchMm={inputs.pitchMm}
          onSelect={selectProfile}
          onPitchChange={(pitchMm) => {
            hasEditedRef.current = true
            setInputs((previous) => ({
              ...previous,
              pitchMm,
              cabinetPixelWidth: computeCabinetPixels(pitchMm, previous.cabinetWidthM),
              cabinetPixelHeight: computeCabinetPixels(pitchMm, previous.cabinetHeightM),
            }))
          }}
        />
        {selectedProfile && <p className="calculation-note" role="status">Using {selectedProfile.manufacturer} {selectedProfile.model}; power: {selectedProfile.power?.maximumWatts !== undefined ? selectedProfile.power.maximumWatts + ' ' + selectedProfile.power.basis : 'not supplied'}; confidence: {selectedProfile.power?.reviewState ?? 'unverified'}.</p>}
        <fieldset><legend>Screen dimensions</legend>
          {isPanelCountMode ? (
            <span className="split-input">
              <label>Panel Columns<input type="number" min="1" value={inputs.manualCabinetColumns} onChange={(event) => update('manualCabinetColumns', event.target.value)} /></label>
              <label>Panel Rows<input type="number" min="1" value={inputs.manualCabinetRows} onChange={(event) => update('manualCabinetRows', event.target.value)} /></label>
            </span>
          ) : (
            <>
              <label>Width ({unitLabel})<input type="number" min="0.01" step="0.01" value={formatUnitValue(metersToUnit(inputs.widthM, activeUnit))} onChange={(event) => updateLength('widthM', event.target.value)} /></label>
              <label>Height ({unitLabel})<input type="number" min="0.01" step="0.01" value={formatUnitValue(metersToUnit(inputs.heightM, activeUnit))} onChange={(event) => updateLength('heightM', event.target.value)} /></label>
            </>
          )}
          <label>Pixel pitch (mm)<input type="number" min="0.1" step="0.1" value={inputs.pitchMm} onChange={(event) => update('pitchMm', event.target.value)} /></label>
        </fieldset>
        <fieldset><legend>Unit &amp; sizing mode</legend>
          <label>Unit
            <select aria-label="Unit" value={activeUnit} onChange={(event) => changeUnit(event.target.value as LengthUnit)}>
              <option value="meter">Meter (m)</option>
              <option value="cm">Centimeter (cm)</option>
              <option value="mm">Millimeter (mm)</option>
              <option value="feet">Feet (ft)</option>
            </select>
          </label>
          <button type="button" className="builder-mode-toggle" onClick={toggleSizingMode}>
            {isPanelCountMode ? 'Use Physical Dimensions' : 'Use Panel Count'}
          </button>
        </fieldset>
        {!isPanelCountMode && (
          <fieldset><legend>Cabinet rounding</legend>
            <label>Geometry policy<select value={inputs.roundingMode} onChange={(event) => { hasEditedRef.current = true; setInputs((previous) => ({ ...previous, roundingMode: event.target.value as ScreenInputs['roundingMode'] })) }}><option value="round-up">Round up for procurement</option><option value="exact">Exact when divisible</option><option value="manual">Manual cabinet count</option></select></label>
            {result?.roundingWarning && <p className="pixel-map-warning" role="status">{result.roundingWarning}</p>}
          </fieldset>
        )}
        <fieldset><legend>Cabinet profile</legend>
          <label>Quick preset<select aria-label="Quick panel preset" value={activePreset} onChange={(event) => applyPanelPreset(event.target.value)}><option value="">Quick preset (optional)</option><option value="0.5,0.5">0.5 m × 0.5 m</option><option value="0.5,1">0.5 m × 1.0 m</option><option value="1,0.5">1.0 m × 0.5 m</option><option value="1,1">1.0 m × 1.0 m</option></select></label>
          <label>Cabinet width ({unitLabel})<input type="number" min="0.01" step="0.01" value={formatUnitValue(metersToUnit(inputs.cabinetWidthM, activeUnit))} onChange={(event) => updateLength('cabinetWidthM', event.target.value)} /></label>
          <label>Cabinet height ({unitLabel})<input type="number" min="0.01" step="0.01" value={formatUnitValue(metersToUnit(inputs.cabinetHeightM, activeUnit))} onChange={(event) => updateLength('cabinetHeightM', event.target.value)} /></label>
          <label>Pixels per cabinet (W × H)<span className="split-input"><input aria-label="Cabinet pixel width" type="number" min="1" value={inputs.cabinetPixelWidth} onChange={(event) => update('cabinetPixelWidth', event.target.value)} /><input aria-label="Cabinet pixel height" type="number" min="1" value={inputs.cabinetPixelHeight} onChange={(event) => update('cabinetPixelHeight', event.target.value)} /></span></label>
        </fieldset>
        {(onSave || embedded) && (
          <div className="builder-form-actions">
            {onSave && (
              <button className="primary-action builder-save" type="button" onClick={saveScreen} disabled={calculating || saveState === 'saving'}>{saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved locally' : saveState === 'error' ? 'Retry save' : 'Save screen to project'}</button>
            )}
            {embedded && (
              <button type="button" className="builder-reset-btn" onClick={resetAll}>Reset All</button>
            )}
          </div>
        )}
      </form>
    </div>
  )

  if (embedded) return formContent

  return (
    <section className="builder-view" aria-labelledby="screen-builder-title">
      <div className="view-heading">
        <div><p className="app-kicker">Define screen · local calculation</p><h2 id="screen-builder-title">Define the LED wall</h2></div>
        <span className="calculation-status">{calculating ? 'Calculating…' : 'Ready'}</span>
      </div>
      {formContent}
    </section>
  )
}

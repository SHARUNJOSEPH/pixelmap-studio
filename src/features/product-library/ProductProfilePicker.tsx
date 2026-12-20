import type { HardwareProfile } from '../../domain/led/profile-types'
import { reviewedProductProfiles } from '../../domain/led/reviewed-product-profiles'

export const PIXEL_PITCH_OPTIONS = ['1.9', '2.0', '2.6', '2.9', '3.9', '4.0', '4.8', '5.9', '6.6', '8.0', '10.0'] as const
export const DEFAULT_PIXELS_BY_PITCH: Record<string, number> = { '1.9': 256, '2.0': 256, '2.6': 192, '2.9': 168, '3.9': 128, '4.0': 128, '4.8': 104, '5.9': 84, '6.6': 76, '8.0': 64, '10.0': 48 }

type ProductProfilePickerProps = { profiles?: HardwareProfile[]; pitchMm?: number; onSelect: (profile: HardwareProfile) => void; onPitchChange?: (pitchMm: number) => void }

export function ProductProfilePicker({ profiles, pitchMm, onSelect, onPitchChange }: ProductProfilePickerProps) {
  const availableProfiles = profiles && profiles.length > 0 ? profiles : reviewedProductProfiles
  const matchedOption = pitchMm !== undefined ? (PIXEL_PITCH_OPTIONS.find((opt) => Number(opt) === pitchMm) ?? 'custom') : undefined
  function choosePitch(value: string) {
    const pitch = Number(value)
    if (!Number.isFinite(pitch)) return
    onPitchChange?.(pitch)
    const normalized = value.replace('.0', '')
    const match = availableProfiles.find((profile) => profile.model.toLowerCase().includes(normalized))
    if (match) onSelect(match)
  }
  return <section className="profile-picker" aria-labelledby="profile-picker-title"><p className="app-kicker">Hardware starting point</p><h3 id="profile-picker-title">Pixel pitch</h3><label className="pitch-selector-label">Select a pitch<select aria-label="Pixel pitch" {...(matchedOption !== undefined ? { value: matchedOption } : { defaultValue: '3.9' })} onChange={(event) => choosePitch(event.target.value)}><option value="">Choose pitch</option>{PIXEL_PITCH_OPTIONS.map((pitch) => <option key={pitch} value={pitch}>P{pitch}</option>)}<option value="custom">Custom</option></select></label></section>
}


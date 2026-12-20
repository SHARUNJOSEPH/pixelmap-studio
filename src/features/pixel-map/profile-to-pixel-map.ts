import type { HardwareProfile } from '../../domain/led/profile-types'
import type { PixelMapSettings } from '../../domain/project/project-commands'

export function applyHardwareProfileToPixelMap(settings: PixelMapSettings, profile: HardwareProfile): PixelMapSettings {
  const power = profile.power
  const support = profile.support
  const processor = profile.processor
  return {
    ...settings,
    ...(profile.cabinetPixelWidth !== undefined ? { cabinetPixelWidth: profile.cabinetPixelWidth } : {}),
    ...(profile.cabinetPixelHeight !== undefined ? { cabinetPixelHeight: profile.cabinetPixelHeight } : {}),
    ...(power ? { powerBasis: power.basis, powerConfidence: power.reviewState, powerMaximum: power.maximumWatts ?? 0, powerTypical: power.typicalWatts ?? 0, ...(power.voltageV !== undefined ? { powerVoltageV: power.voltageV } : {}) } : {}),
    ...(support ? { supportPanelWeightKg: support.panelWeightKg ?? settings.supportPanelWeightKg, supportConfidence: support.reviewState } : {}),
    ...(processor ? { processorModel: processor.model, processorMaximumPixels: processor.maximumPixels, processorMaximumPixelsPerPort: processor.maximumPixelsPerPort, processorOutputPorts: processor.outputPorts, processorSparePorts: processor.sparePortsRecommended, processorConfidence: processor.reviewState } : {}),
  }
}

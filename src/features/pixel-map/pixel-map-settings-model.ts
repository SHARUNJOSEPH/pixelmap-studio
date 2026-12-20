import type { MergedPanelSpan, PixelMapSettings } from '../../domain/project/project-commands'

function normalizeMergedList(list?: MergedPanelSpan[]): MergedPanelSpan[] | undefined {
  if (!list || list.length === 0) return undefined
  const occupied = new Set<string>()
  const clean: MergedPanelSpan[] = []
  for (const item of list) {
    const col = Math.floor(item.col)
    const row = Math.floor(item.row)
    const isHorizontal = item.colSpan === 2 && item.rowSpan === 1
    const isVertical = item.colSpan === 1 && item.rowSpan === 2
    if (col < 0 || row < 0 || (!isHorizontal && !isVertical)) continue
    const k1 = `${col},${row}`
    const k2 = isHorizontal ? `${col + 1},${row}` : `${col},${row + 1}`
    if (occupied.has(k1) || occupied.has(k2)) continue
    occupied.add(k1)
    occupied.add(k2)
    clean.push({ col, row, colSpan: item.colSpan, rowSpan: item.rowSpan })
  }
  return clean.length > 0 ? clean : undefined
}

export function createDefaultPixelMapSettings(): PixelMapSettings {
  return { pattern: 'row-major', disabledPanels: [], panelsPerChain: 12, dataPorts: 8, sparePorts: 1, cableStandardLengthM: 10, serviceLoopM: 0.5, powerCablePerPanelM: 0.8, powerBasis: 'unknown', powerConfidence: 'unverified', powerMaximum: 0, powerTypical: 0, powerVoltageV: 230, powerDesignMargin: 0.2, supportPanelWeightKg: 0, supportStructureWeightKg: 0, supportSafetyFactor: 1.5, supportConfidence: 'unverified', circuitAmps: 32, circuitUtilizationLimit: 0.8 }
}

export function normalizePixelMapSettings(input: PixelMapSettings): PixelMapSettings {
  const mergedPanels = normalizeMergedList(input.mergedPanels)
  return {
    pattern: input.pattern,
    disabledPanels: [...new Set(input.disabledPanels)],
    ...(mergedPanels ? { mergedPanels } : {}),
    panelsPerChain: Math.max(1, Math.floor(input.panelsPerChain || 1)),
    dataPorts: Math.max(1, Math.floor(input.dataPorts || 1)),
    sparePorts: Math.max(0, Math.min(Math.floor(input.sparePorts || 0), Math.max(0, Math.floor(input.dataPorts || 1) - 1))),
    cableStandardLengthM: Math.max(1, input.cableStandardLengthM || 1),
    serviceLoopM: Math.max(0, input.serviceLoopM || 0),
    powerCablePerPanelM: Math.max(0, input.powerCablePerPanelM || 0),
    powerBasis: input.powerBasis ?? 'unknown',
    powerConfidence: input.powerConfidence ?? 'unverified',
    powerMaximum: Math.max(0, input.powerMaximum || 0),
    powerTypical: Math.max(0, input.powerTypical || 0),
    powerVoltageV: Math.max(1, input.powerVoltageV || 230),
    powerDesignMargin: Math.max(0, input.powerDesignMargin || 0.2),
    supportPanelWeightKg: Math.max(0, input.supportPanelWeightKg || 0),
    supportStructureWeightKg: Math.max(0, input.supportStructureWeightKg || 0),
    supportSafetyFactor: Math.max(1, input.supportSafetyFactor || 1.5),
    supportConfidence: input.supportConfidence ?? 'unverified',
    circuitAmps: Math.max(1, input.circuitAmps || 32),
    circuitUtilizationLimit: Math.min(1, Math.max(0.1, input.circuitUtilizationLimit || 0.8)),
    ...(input.cabinetPixelWidth !== undefined ? { cabinetPixelWidth: Math.max(1, Math.floor(input.cabinetPixelWidth || 1)) } : {}),
    ...(input.cabinetPixelHeight !== undefined ? { cabinetPixelHeight: Math.max(1, Math.floor(input.cabinetPixelHeight || 1)) } : {}),
    ...(input.processorModel !== undefined ? { processorModel: input.processorModel } : {}),
    ...(input.processorMaximumPixels !== undefined ? { processorMaximumPixels: Math.max(1, input.processorMaximumPixels || 1) } : {}),
    ...(input.processorMaximumPixelsPerPort !== undefined ? { processorMaximumPixelsPerPort: Math.max(1, input.processorMaximumPixelsPerPort || 1) } : {}),
    ...(input.processorOutputPorts !== undefined ? { processorOutputPorts: Math.max(1, Math.floor(input.processorOutputPorts || 1)) } : {}),
    ...(input.processorSparePorts !== undefined ? { processorSparePorts: Math.max(0, Math.floor(input.processorSparePorts || 0)) } : {}),
    ...(input.processorConfidence !== undefined ? { processorConfidence: input.processorConfidence } : {}),
    ...(input.processorRefreshRateHz !== undefined ? { processorRefreshRateHz: Math.max(24, Math.min(240, Math.floor(input.processorRefreshRateHz || 60))) } : {}),
    ...(input.processorBitDepth !== undefined ? { processorBitDepth: input.processorBitDepth } : {}),
    ...(input.smartTopologyMode !== undefined ? { smartTopologyMode: input.smartTopologyMode } : {}),
    ...(input.processorZoneSplitMode !== undefined ? { processorZoneSplitMode: input.processorZoneSplitMode } : {}),
  }
}


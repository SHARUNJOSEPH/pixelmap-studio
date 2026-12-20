export type ProcessorLoadInput = {
  widthPixels: number
  heightPixels: number
  maximumPixels: number
  maximumPixelsPerPort?: number
  outputPorts: number
  sparePortsRecommended?: number
  maxWidthPx?: number
  maxHeightPx?: number
  minWidthPx?: number
  minHeightPx?: number
}

export type ProcessorLoad = {
  status: 'planning' | 'blocked'
  totalPixels: number
  utilization: number
  portsRequired: number
  portsAvailable: number
  warnings: string[]
  notices?: string[]
}

export function calculateProcessorLoad(input: ProcessorLoadInput): ProcessorLoad {
  const totalPixels = input.widthPixels * input.heightPixels
  const warnings: string[] = []
  const notices: string[] = []
  if (totalPixels <= 0 || input.maximumPixels <= 0 || input.outputPorts <= 0) {
    return {
      status: 'blocked',
      totalPixels,
      utilization: 0,
      portsRequired: 0,
      portsAvailable: 0,
      warnings: ['Processor capacity is not configured or contains invalid values; select a verified processor profile or enter manufacturer data before relying on this check.'],
    }
  }
  const portCapacity = input.maximumPixelsPerPort ?? input.maximumPixels
  const portsRequired = Math.ceil(totalPixels / portCapacity)
  const portsAvailable = Math.max(0, input.outputPorts - (input.sparePortsRecommended ?? 0))
  const utilization = totalPixels / input.maximumPixels
  if (totalPixels > input.maximumPixels) warnings.push('Screen exceeds the processor pixel capacity.')
  if (portsRequired > portsAvailable) warnings.push('Screen requires more active ports than the processor plan allows.')
  if (input.maxWidthPx && input.widthPixels > input.maxWidthPx) {
    warnings.push(`Screen width (${input.widthPixels} px) exceeds processor maximum width (${input.maxWidthPx} px).`)
  }
  if (input.maxHeightPx && input.heightPixels > input.maxHeightPx) {
    warnings.push(`Screen height (${input.heightPixels} px) exceeds processor maximum height (${input.maxHeightPx} px).`)
  }
  if ((input.minWidthPx && input.widthPixels < input.minWidthPx) || (input.minHeightPx && input.heightPixels < input.minHeightPx)) {
    notices.push(`Screen is below native input minimum (${input.minWidthPx ?? 0}×${input.minHeightPx ?? 0} px); use larger input timing or canvas padding when patching.`)
  }
  return {
    status: warnings.length ? 'blocked' : 'planning',
    totalPixels,
    utilization,
    portsRequired,
    portsAvailable,
    warnings,
    ...(notices.length ? { notices } : {}),
  }
}

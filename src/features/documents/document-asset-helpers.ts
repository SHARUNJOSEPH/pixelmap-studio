import type { DocumentProjectAssets, ScreenSlotSourceType, ScreenVisualSlot } from '../../domain/documents/drawing-pack'
import {
  createSlotFromCanvas,
  createSlotFromPixelMap,
  createSlotFromProjectScreen,
  createSlotFromStage,
  makeId,
} from '../../domain/documents/drawing-pack'
import type { ProjectDocument } from '../../domain/project/project-commands'

export type AssignableAssetOption = {
  key: string
  group: string
  label: string
  sourceType: ScreenSlotSourceType
  refId: string
}

export function readImageFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('Failed to read image file.'))
    }
    reader.onerror = () => reject(reader.error ?? new Error('Unable to read image file.'))
    reader.readAsDataURL(file)
  })
}

export function listAssignableAssets(project: ProjectDocument, assets: DocumentProjectAssets): AssignableAssetOption[] {
  const options: AssignableAssetOption[] = []
  for (const item of assets.sentPixelMaps) {
    options.push({
      key: `sent-pixel-map:${item.id}`,
      group: 'PixelMap Screens',
      label: `${item.label} (${item.widthPx}×${item.heightPx})`,
      sourceType: 'sent-pixel-map',
      refId: item.id,
    })
  }
  for (const item of assets.advancedScreens) {
    options.push({
      key: `advanced-wiring:${item.id}`,
      group: 'Advanced Wiring Diagrams',
      label: `${item.label} (${item.widthPx}×${item.heightPx})`,
      sourceType: 'advanced-wiring',
      refId: item.id,
    })
  }
  for (const canvas of assets.savedCanvases) {
    options.push({
      key: `saved-canvas:${canvas.id}`,
      group: 'Saved CanvasMaps',
      label: `${canvas.name} (${canvas.logicalWidth}×${canvas.logicalHeight})`,
      sourceType: 'saved-canvas',
      refId: canvas.id,
    })
  }
  for (const stage of assets.savedStages) {
    options.push({
      key: `saved-stage:${stage.id}`,
      group: 'Saved 3D Stages',
      label: `${stage.name} (${stage.objects.length} screens)`,
      sourceType: 'saved-stage',
      refId: stage.id,
    })
  }
  for (const screen of project.screens) {
    options.push({
      key: `project-screen:${screen.id}`,
      group: 'Project Screen Definitions',
      label: `${screen.name} (${screen.widthM}×${screen.heightM} m)`,
      sourceType: 'project-screen',
      refId: screen.id,
    })
  }
  return options
}

export function createSlotFromOptionKey(
  key: string,
  project: ProjectDocument,
  assets: DocumentProjectAssets,
): ScreenVisualSlot | null {
  const [sourceType, ...rest] = key.split(':')
  const refId = rest.join(':')
  const fallbackPitch = project.screens[0]?.pitchMm
  if (sourceType === 'sent-pixel-map') {
    const found = assets.sentPixelMaps.find((item) => item.id === refId)
    return found ? createSlotFromPixelMap(found, 'sent-pixel-map', fallbackPitch) : null
  }
  if (sourceType === 'advanced-wiring') {
    const found = assets.advancedScreens.find((item) => item.id === refId)
    return found ? createSlotFromPixelMap(found, 'advanced-wiring', fallbackPitch) : null
  }
  if (sourceType === 'saved-canvas') {
    const found = assets.savedCanvases.find((item) => item.id === refId)
    return found ? createSlotFromCanvas(found) : null
  }
  if (sourceType === 'saved-stage') {
    const found = assets.savedStages.find((item) => item.id === refId)
    return found ? createSlotFromStage(found) : null
  }
  if (sourceType === 'project-screen') {
    const found = project.screens.find((screen) => screen.id === refId)
    return found ? createSlotFromProjectScreen(found, project) : null
  }
  return null
}

export function createUploadedImageSlot(label: string, imageDataUrl: string): ScreenVisualSlot {
  return {
    id: makeId('slot'),
    sourceType: 'upload',
    label,
    imageDataUrl,
    maskDisplayMode: 'original',
  }
}
